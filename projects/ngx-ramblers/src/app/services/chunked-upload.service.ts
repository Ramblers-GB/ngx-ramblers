import { HttpClient, HttpErrorResponse, HttpEvent, HttpEventType, HttpResponse } from "@angular/common/http";
import { inject, Injectable } from "@angular/core";
import { range } from "es-toolkit/compat";
import { NgxLoggerLevel } from "ngx-logger";
import { filter, firstValueFrom, retry, Subject, takeUntil, tap, throwError, timer } from "rxjs";
import {
  AwsFileUploadResponse,
  CHUNKED_UPLOAD_CHUNK_BYTES,
  ChunkedUploadCompleteRequest,
  ChunkedUploadPart,
  ChunkedUploadStart,
  ChunkedUploadStartRequest
} from "../models/aws-object.model";
import { S3_BASE_URL } from "../models/content-metadata.model";
import { Logger, LoggerFactory } from "./logger-factory.service";

@Injectable({
  providedIn: "root"
})
export class ChunkedUploadService {
  private logger: Logger = inject(LoggerFactory).createLogger("ChunkedUploadService", NgxLoggerLevel.ERROR);
  private http = inject(HttpClient);
  private readonly BASE_URL = `${S3_BASE_URL}/chunked-upload`;
  private readonly RETRIES = 4;

  needsChunks(fileName: string, size: number): boolean {
    return size > CHUNKED_UPLOAD_CHUNK_BYTES && !fileName.toLowerCase().endsWith(".gpx");
  }

  async upload(rootFolder: string, file: Blob, fileName: string, cancelled: Subject<void>, onProgress: (percent: number) => void): Promise<AwsFileUploadResponse> {
    const startRequest: ChunkedUploadStartRequest = {rootFolder, fileName, size: file.size};
    const started = await firstValueFrom(this.http.post<ChunkedUploadStart>(`${this.BASE_URL}/start`, startRequest).pipe(this.retryWhenInterrupted(), takeUntil(cancelled)));
    try {
      const parts = await range(Math.ceil(file.size / started.chunkBytes)).reduce(async (previous: Promise<ChunkedUploadPart[]>, index: number) => {
        const completed = await previous;
        return completed.concat(await this.uploadPart(started, file, index, cancelled, onProgress));
      }, Promise.resolve([] as ChunkedUploadPart[]));
      const completeRequest: ChunkedUploadCompleteRequest = {
        rootFolder, awsFileName: started.awsFileName, uploadId: started.uploadId, fileName, size: file.size, parts
      };
      return await firstValueFrom(this.http.post<AwsFileUploadResponse>(`${this.BASE_URL}/complete`, completeRequest).pipe(this.retryWhenInterrupted(), takeUntil(cancelled)));
    } catch (error) {
      this.discard(started);
      throw error;
    }
  }

  failureMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const serverMessage = error.error?.errors?.[0]?.responseData?.message || error.error?.error;
      return serverMessage || (error.status === 0
        ? "The connection was lost before the upload finished. Please check your internet connection and try again."
        : `The server could not accept the upload (error ${error.status}). Please try again in a few minutes.`);
    } else {
      return "The upload did not finish. Please try again.";
    }
  }

  private uploadPart(started: ChunkedUploadStart, file: Blob, index: number, cancelled: Subject<void>, onProgress: (percent: number) => void): Promise<ChunkedUploadPart> {
    const from = index * started.chunkBytes;
    const chunk = file.slice(from, from + started.chunkBytes, "application/octet-stream");
    const params = {
      rootFolder: started.rootFolder, awsFileName: started.awsFileName, uploadId: started.uploadId, partNumber: index + 1
    };
    return firstValueFrom(this.http.post<ChunkedUploadPart>(`${this.BASE_URL}/part`, chunk, {
      params, headers: {"Content-Type": "application/octet-stream"}, reportProgress: true, observe: "events"
    }).pipe(
      tap(event => {
        if (event.type === HttpEventType.UploadProgress) {
          onProgress(Math.floor((from + Math.min(event.loaded, chunk.size)) * 100 / file.size));
        }
      }),
      filter((event: HttpEvent<ChunkedUploadPart>): event is HttpResponse<ChunkedUploadPart> => event.type === HttpEventType.Response),
      this.retryWhenInterrupted(),
      takeUntil(cancelled)
    )).then(response => response.body);
  }

  private retryWhenInterrupted<T>() {
    return retry<T>({
      count: this.RETRIES,
      delay: (error: HttpErrorResponse, attempt: number) => error.status === 0 || error.status === 408 || error.status === 429 || error.status >= 500
        ? timer(1000 * 2 ** (attempt - 1))
        : throwError(() => error)
    });
  }

  private discard(started: ChunkedUploadStart): void {
    const params = {rootFolder: started.rootFolder, awsFileName: started.awsFileName, uploadId: started.uploadId};
    this.http.delete(this.BASE_URL, {params}).subscribe({
      error: error => this.logger.error("failed to discard unfinished upload", error)
    });
  }
}
