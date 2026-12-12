import { Brevo, BrevoClient } from "@getbrevo/brevo";
import { scheduleBrevoEvents } from "../common/rate-limiting";
import { ttlCached } from "../../shared/ttl-cache";
import { TransactionalEventQuery, TransactionalEventSelection } from "./transactional-email.model";
import { BrevoEventType } from "../../../../projects/ngx-ramblers/src/app/models/mail.model";
import { SortDirection } from "../../../../projects/ngx-ramblers/src/app/models/sort.model";
import { normaliseEmail } from "../../../../projects/ngx-ramblers/src/app/functions/strings";
import { providerEventToBrevoEventType } from "../../../../projects/ngx-ramblers/src/app/functions/brevo-bounce-diagnostics";

export const EVENT_REPORT_LIMIT = 2500;
const EVENT_REPORT_TTL_MS = 60 * 1000;
const EVENT_REPORT_MAX_ENTRIES = 8;
const DENIAL_LOOKBACK_DAYS = 90;
const DENIAL_EVENTS: Brevo.GetEmailEventReportRequest["event"][] = [
  BrevoEventType.SPAM,
  BrevoEventType.HARD_BOUNCES,
  BrevoEventType.BLOCKED,
  BrevoEventType.UNSUBSCRIBED
];

const eventReports = ttlCached<Brevo.GetEmailEventReportResponse.Events.Item[]>(EVENT_REPORT_TTL_MS, EVENT_REPORT_MAX_ENTRIES);

export function clearTransactionalEventReports(): void {
  eventReports.clear();
}

function eventReport(client: BrevoClient, request: Brevo.GetEmailEventReportRequest): Promise<Brevo.GetEmailEventReportResponse.Events.Item[]> {
  return eventReports.get(JSON.stringify(request), async () => {
    const report = await scheduleBrevoEvents(() => client.transactionalEmails.getEmailEventReport(request, {maxRetries: 0}));
    return report.events ?? [];
  });
}

function matchesEvent(item: Brevo.GetEmailEventReportResponse.Events.Item, event: string): boolean {
  const bounceType = providerEventToBrevoEventType(item.event);
  return event === BrevoEventType.BOUNCES ? !!bounceType : (bounceType ?? item.event) === event;
}

export async function transactionalEventSelection(client: BrevoClient, query: TransactionalEventQuery): Promise<TransactionalEventSelection> {
  const {event, limit, offset, startDate, endDate, days, sort} = query;
  const range = {startDate, endDate, days, sort};
  const allEvents = await eventReport(client, {...range, limit: EVENT_REPORT_LIMIT, offset: 0});
  const matching = allEvents.filter(item => matchesEvent(item, event));
  const wholeRangeLoaded = allEvents.length < EVENT_REPORT_LIMIT;
  if (wholeRangeLoaded || matching.length >= offset + limit) {
    return {
      events: matching.slice(offset, offset + limit),
      allEvents,
      deliveryResultsIncomplete: !wholeRangeLoaded && sort === SortDirection.ASC
    };
  } else {
    return {
      events: await eventReport(client, {...range, event: event as Brevo.GetEmailEventReportRequest["event"], limit, offset}),
      allEvents,
      deliveryResultsIncomplete: true
    };
  }
}

async function eventReportPages(client: BrevoClient, request: Brevo.GetEmailEventReportRequest, offset = 0): Promise<Brevo.GetEmailEventReportResponse.Events.Item[]> {
  const page = await eventReport(client, {...request, limit: EVENT_REPORT_LIMIT, offset});
  return page.length < EVENT_REPORT_LIMIT ? page : [...page, ...await eventReportPages(client, request, offset + EVENT_REPORT_LIMIT)];
}

async function denialEvents(client: BrevoClient): Promise<Brevo.GetEmailEventReportResponse.Events.Item[]> {
  const request = {days: DENIAL_LOOKBACK_DAYS, sort: SortDirection.DESC};
  const allEvents = await eventReport(client, {...request, limit: EVENT_REPORT_LIMIT, offset: 0});
  if (allEvents.length < EVENT_REPORT_LIMIT) {
    return allEvents;
  } else {
    const reports = await Promise.all(DENIAL_EVENTS.map(event => eventReportPages(client, {...request, event})));
    return reports.flat();
  }
}

export async function denialEventsByEmail(client: BrevoClient): Promise<Map<string, Brevo.GetEmailEventReportResponse.Events.Item[]>> {
  const events = await denialEvents(client);
  return events.reduce((byEmail, event) => {
    const email = normaliseEmail(event.email);
    return email ? byEmail.set(email, [...(byEmail.get(email) ?? []), event]) : byEmail;
  }, new Map<string, Brevo.GetEmailEventReportResponse.Events.Item[]>());
}
