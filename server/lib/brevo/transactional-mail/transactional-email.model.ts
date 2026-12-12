import * as http from "http";
import { Brevo } from "@getbrevo/brevo";
import { SortDirection } from "../../../../projects/ngx-ramblers/src/app/models/sort.model";

export interface SendTransactionalEmailResult {
  response: http.IncomingMessage | null;
  body: Brevo.SendTransacEmailResponse;
  renderedHtmlContent: string;
}

export interface TransactionalEventQuery {
  event: string;
  limit: number;
  offset: number;
  startDate?: string;
  endDate?: string;
  days?: number;
  sort: SortDirection;
}

export interface TransactionalEventSelection {
  events: Brevo.GetEmailEventReportResponse.Events.Item[];
  allEvents: Brevo.GetEmailEventReportResponse.Events.Item[];
  deliveryResultsIncomplete: boolean;
}
