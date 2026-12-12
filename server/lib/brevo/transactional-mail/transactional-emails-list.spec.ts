import expect from "expect";
import sinon from "sinon";
import { afterEach, beforeEach, describe, it } from "mocha";
import { Request, Response } from "express";
import * as brevoConfig from "../brevo-config";
import * as rateLimiting from "../common/rate-limiting";
import * as bounceDiagnostics from "../contacts/bounce-diagnostics";
import * as origins from "./enrich-transactional-origins";
import { clearTransactionalEventReports, EVENT_REPORT_LIMIT } from "./transactional-event-report";
import { transactionalEmailsList } from "./transactional-emails-list";
import { BrevoEventType, MailTransactionalDeliveryStatus } from "../../../../projects/ngx-ramblers/src/app/models/mail.model";

const sandbox = sinon.createSandbox();
const RANGE = {startDate: "2026-10-01", endDate: "2026-10-07", limit: "100"};

function item(event: BrevoEventType, messageId: string, email = "alex.reed@example.com") {
  return {event, messageId, email, subject: "Walk news", date: "2026-10-05T12:00:00.000Z"};
}

function stubbedReport(events: ReturnType<typeof item>[]) {
  const getEmailEventReport = sandbox.stub().callsFake(async request => ({
    events: events.filter(event => !request.event || event.event === request.event).slice(request.offset, request.offset + request.limit)
  }));
  sandbox.stub(brevoConfig, "brevoClient").resolves({transactionalEmails: {getEmailEventReport}} as any);
  return getEmailEventReport;
}

async function list(query: Record<string, string>) {
  const response = {status: sandbox.stub(), json: sandbox.stub()};
  response.status.returns(response);
  await transactionalEmailsList({query} as unknown as Request, response as unknown as Response);
  return response.json.firstCall.args[0].response;
}

describe("transactional emails list", () => {
  beforeEach(() => {
    clearTransactionalEventReports();
    sandbox.stub(rateLimiting, "scheduleBrevoEvents").callsFake(async task => task());
    sandbox.stub(origins, "enrichTransactionalEmailOrigins").callsFake(async emails => emails);
    sandbox.stub(bounceDiagnostics, "diagnosticsForEmails").resolves([]);
    sandbox.stub(bounceDiagnostics, "diagnosticsBetween").resolves([]);
  });
  afterEach(() => {
    sandbox.restore();
    clearTransactionalEventReports();
  });

  it("works out every delivery result from one Brevo request", async () => {
    const report = stubbedReport([
      item(BrevoEventType.OPENED, "one"),
      item(BrevoEventType.DELIVERED, "one"),
      item(BrevoEventType.HARD_BOUNCES, "two"),
      item(BrevoEventType.REQUESTS, "one"),
      item(BrevoEventType.REQUESTS, "two"),
      item(BrevoEventType.REQUESTS, "three")
    ]);
    const body = await list({...RANGE, event: BrevoEventType.REQUESTS});

    expect(report.callCount).toBe(1);
    expect(body.transactionalEmails.map(email => email.deliveryStatus)).toEqual([
      MailTransactionalDeliveryStatus.DELIVERED,
      MailTransactionalDeliveryStatus.HARD_BOUNCE,
      MailTransactionalDeliveryStatus.SENT
    ]);
    expect(body.deliveryResultsIncomplete).toBe(false);
  });

  it("reuses the same request when switching between event types", async () => {
    const report = stubbedReport([item(BrevoEventType.OPENED, "one"), item(BrevoEventType.SOFT_BOUNCES, "two"), item(BrevoEventType.REQUESTS, "one")]);
    await list({...RANGE, event: BrevoEventType.REQUESTS});
    const opens = await list({...RANGE, event: BrevoEventType.OPENED});
    const bounces = await list({...RANGE, event: BrevoEventType.SOFT_BOUNCES});

    expect(report.callCount).toBe(1);
    expect(opens.transactionalEmails.map(email => email.messageId)).toEqual(["one"]);
    expect(bounces.transactionalEmails.map(email => email.messageId)).toEqual(["two"]);
  });

  it("asks Brevo again for a different date range", async () => {
    const report = stubbedReport([item(BrevoEventType.REQUESTS, "one")]);
    await list({...RANGE, event: BrevoEventType.REQUESTS});
    await list({...RANGE, startDate: "2026-09-01", event: BrevoEventType.REQUESTS});

    expect(report.callCount).toBe(2);
  });

  it("still lists sends beyond a full report and says delivery results are incomplete", async () => {
    const opens = Array.from({length: EVENT_REPORT_LIMIT}, (_, index) => item(BrevoEventType.OPENED, `open-${index}`));
    const report = stubbedReport([...opens, item(BrevoEventType.REQUESTS, "older")]);
    const body = await list({...RANGE, event: BrevoEventType.REQUESTS});

    expect(report.callCount).toBe(2);
    expect(body.transactionalEmails.map(email => email.messageId)).toEqual(["older"]);
    expect(body.deliveryResultsIncomplete).toBe(true);
  });
});
