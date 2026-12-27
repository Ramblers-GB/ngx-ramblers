import { TestBed } from "@angular/core/testing";
import { HttpClient, HttpErrorResponse, HttpEventType, HttpResponse, provideHttpClient } from "@angular/common/http";
import { provideHttpClientTesting } from "@angular/common/http/testing";
import { FileItem } from "ng2-file-upload";
import { LoggerTestingModule } from "ngx-logger/testing";
import { defer, NEVER, of, Subject, throwError } from "rxjs";
import { AuthService } from "../auth/auth.service";
import { FileUtilsService } from "../file-utils.service";
import { ChunkedUploadService } from "./chunked-upload.service";
import { CommonDataService } from "./common-data-service";
import { DateUtilsService } from "./date-utils.service";
import { FileUploadService } from "./file-upload.service";
import { StringUtilsService } from "./string-utils.service";
import { UrlService } from "./url.service";

const MB = 1024 * 1024;

describe("ChunkedUploadService", () => {
  const started = {rootFolder: "committeeFiles", awsFileName: "abc.pdf", uploadId: "upload-1", chunkBytes: 8 * MB};
  const finished = {responses: [{fileNameData: {originalFileName: "Map.pdf"}}], errors: []};

  function setup(partResult: (partNumber: number, attempt: number) => any, completeResult: () => any = () => of(finished)) {
    const attempts = new Map<number, number>();
    const post = vi.fn((url: string, body: any, options?: any) => {
      if (url.endsWith("/start")) {
        return of(started);
      } else if (url.endsWith("/part")) {
        const partNumber = options.params.partNumber;
        return defer(() => {
          attempts.set(partNumber, (attempts.get(partNumber) || 0) + 1);
          return partResult(partNumber, attempts.get(partNumber));
        });
      } else {
        return defer(completeResult);
      }
    });
    const remove = vi.fn(() => of({}));
    TestBed.configureTestingModule({
      imports: [LoggerTestingModule],
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        {provide: HttpClient, useValue: {post, delete: remove}},
        {provide: AuthService, useValue: {authToken: () => "token"}},
        ...[CommonDataService, DateUtilsService, StringUtilsService, FileUtilsService, UrlService].map(provide => ({provide, useValue: {}}))
      ]
    });
    return {post, remove, attempts};
  }

  const accepted = (partNumber: number) => of(
    {type: HttpEventType.UploadProgress, loaded: 8 * MB},
    new HttpResponse({body: {partNumber, etag: `etag-${partNumber}`}}));
  const file = () => new File([new Uint8Array(20 * MB)], "Map.pdf");

  afterEach(() => vi.useRealTimers());

  it("sends a file in order as 8 MB parts and reports progress to 100%", async () => {
    const {post} = setup(accepted);
    const progress: number[] = [];
    const response = await TestBed.inject(ChunkedUploadService).upload("committeeFiles", file(), "Map.pdf", new Subject<void>(), percent => progress.push(percent));
    const partCalls = post.mock.calls.filter(call => call[0].endsWith("/part"));
    expect(partCalls.map(call => call[1].size)).toEqual([8 * MB, 8 * MB, 4 * MB]);
    expect(progress).toEqual([40, 80, 100]);
    expect(post.mock.calls.at(-1)[1].parts.map((part: any) => part.etag)).toEqual(["etag-1", "etag-2", "etag-3"]);
    expect(response).toEqual(finished);
  });

  it("resends only the part that was interrupted", async () => {
    vi.useFakeTimers();
    const {attempts} = setup((partNumber, attempt) => partNumber === 2 && attempt === 1
      ? throwError(() => new HttpErrorResponse({status: 0})) : accepted(partNumber));
    const upload = TestBed.inject(ChunkedUploadService).upload("committeeFiles", file(), "Map.pdf", new Subject<void>(), () => null);
    await vi.advanceTimersByTimeAsync(2000);
    await upload;
    expect([...attempts.entries()]).toEqual([[1, 1], [2, 2], [3, 1]]);
  });

  it("retries the final step without sending the parts again", async () => {
    vi.useFakeTimers();
    const outcomes = [throwError(() => new HttpErrorResponse({status: 0})), of(finished)];
    const {attempts, remove} = setup(accepted, () => outcomes.shift());
    const upload = TestBed.inject(ChunkedUploadService).upload("committeeFiles", file(), "Map.pdf", new Subject<void>(), () => null);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await upload).toEqual(finished);
    expect([...attempts.values()]).toEqual([1, 1, 1]);
    expect(remove).not.toHaveBeenCalled();
  });

  it("does not retry a refusal, discards the unfinished upload and gives the server's reason", async () => {
    const {remove, attempts} = setup(() => throwError(() => new HttpErrorResponse({status: 400, error: {errors: [{responseData: {message: "Refused"}}]}})));
    const service = TestBed.inject(ChunkedUploadService);
    const error = await service.upload("committeeFiles", file(), "Map.pdf", new Subject<void>(), () => null).catch(failure => failure);
    expect(attempts.get(1)).toBe(1);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(service.failureMessage(error)).toBe("Refused");
  });

  it("leaves small files and GPX routes on the single upload", () => {
    setup(accepted);
    const service = TestBed.inject(ChunkedUploadService);
    expect(service.needsChunks("Map.pdf", 8 * MB)).toBe(false);
    expect(service.needsChunks("Map.pdf", 8 * MB + 1)).toBe(true);
    expect(service.needsChunks("Route.GPX", 20 * MB)).toBe(false);
  });

  it("completes through the normal uploader", async () => {
    setup(accepted);
    const uploader = TestBed.inject(FileUploadService).createUploaderFor("committeeFiles");
    const responses: string[] = [];
    uploader.response.subscribe(response => responses.push(response));
    uploader.addToQueue([file()]);
    await vi.waitFor(() => expect(uploader.isUploading).toBe(false));
    expect(responses).toEqual([JSON.stringify(finished)]);
    expect(uploader.queue.map((item: FileItem) => item.isSuccess)).toEqual([true]);
    expect(uploader.progress).toBe(100);
  });

  it("cancels an upload in progress and discards it", async () => {
    const {remove, post} = setup(() => NEVER);
    const uploader = TestBed.inject(FileUploadService).createUploaderFor("committeeFiles");
    uploader.addToQueue([file()]);
    await vi.waitFor(() => expect(post.mock.calls.some(call => call[0].endsWith("/part"))).toBe(true));
    uploader.queue[0].cancel();
    await vi.waitFor(() => expect(uploader.queue[0].isCancel).toBe(true));
    expect(remove).toHaveBeenCalledTimes(1);
  });
});
