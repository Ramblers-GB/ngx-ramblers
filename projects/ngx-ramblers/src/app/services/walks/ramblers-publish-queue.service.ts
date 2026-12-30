import { HttpClient } from "@angular/common/http";
import { inject, Injectable } from "@angular/core";
import { NgxLoggerLevel } from "ngx-logger";
import { Observable } from "rxjs";
import {
  RamblersPublishQueueSummary,
  RamblersPublishQueueSummaryApiResponse,
  RamblersPublishWalkStatus,
  RamblersPublishWalkStatusApiResponse
} from "../../models/ramblers-publish-queue.model";
import { CommonDataService } from "../common-data-service";
import { Logger, LoggerFactory } from "../logger-factory.service";

@Injectable({
  providedIn: "root"
})
export class RamblersPublishQueueService {

  private logger: Logger = inject(LoggerFactory).createLogger("RamblersPublishQueueService", NgxLoggerLevel.ERROR);
  private http = inject(HttpClient);
  private commonDataService = inject(CommonDataService);
  private BASE_URL = "/api/ramblers/publish-queue";

  queue(): Promise<RamblersPublishQueueSummary> {
    return this.summaryFrom(this.http.get<RamblersPublishQueueSummaryApiResponse>(this.BASE_URL));
  }

  pause(paused: boolean): Promise<RamblersPublishQueueSummary> {
    return this.summaryFrom(this.http.post<RamblersPublishQueueSummaryApiResponse>(`${this.BASE_URL}/pause`, {paused}));
  }

  retry(id: string): Promise<RamblersPublishQueueSummary> {
    return this.summaryFrom(this.http.post<RamblersPublishQueueSummaryApiResponse>(`${this.BASE_URL}/${id}/retry`, {}));
  }

  remove(id: string): Promise<RamblersPublishQueueSummary> {
    return this.summaryFrom(this.http.delete<RamblersPublishQueueSummaryApiResponse>(`${this.BASE_URL}/${id}`));
  }

  async walkStatus(walkId: string): Promise<RamblersPublishWalkStatus> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.get<RamblersPublishWalkStatusApiResponse>(`${this.BASE_URL}/walk-status/${walkId}`));
    return response.response;
  }

  private async summaryFrom(request: Observable<RamblersPublishQueueSummaryApiResponse>): Promise<RamblersPublishQueueSummary> {
    const response = await this.commonDataService.responseFrom(this.logger, request);
    return response.response;
  }
}
