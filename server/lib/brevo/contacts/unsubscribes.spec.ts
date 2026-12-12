import expect from "expect";
import sinon from "sinon";
import { afterEach, beforeEach, describe, it } from "mocha";
import * as rateLimiting from "../common/rate-limiting";
import { clearTransactionalEventReports, EVENT_REPORT_LIMIT } from "../transactional-mail/transactional-event-report";
import { enrichWithContactInfo } from "./unsubscribes";
import {
  BlockedContact,
  BlockedContactReasonCode,
  BrevoEventType
} from "../../../../projects/ngx-ramblers/src/app/models/mail.model";

const sandbox = sinon.createSandbox();

function item(event: BrevoEventType, email: string) {
  return {event, email, messageId: `${event}-${email}`, subject: "Walk news", from: "walks@group.example.org.uk", date: "2026-10-05T12:00:00.000Z"};
}

function blocked(email: string): BlockedContact {
  return {email, blockedAt: "2026-10-06T12:00:00.000Z", reason: {code: BlockedContactReasonCode.EMAIL_DENIED}} as BlockedContact;
}

function stubbedClient(getEmailEventReport: sinon.SinonStub): any {
  return {
    transactionalEmails: {getEmailEventReport},
    contacts: {
      getContactInfo: sandbox.stub().resolves({emailBlacklisted: true, listIds: []}),
      getContactStats: sandbox.stub().resolves({})
    }
  };
}

function reportOf(events: ReturnType<typeof item>[]): sinon.SinonStub {
  return sandbox.stub().callsFake(async request => ({
    events: events.filter(event => !request.event || event.event === request.event).slice(request.offset, request.offset + request.limit)
  }));
}

describe("blocked contact reasons", () => {
  beforeEach(() => {
    clearTransactionalEventReports();
    sandbox.stub(rateLimiting, "scheduleBrevo").callsFake(async task => task());
    sandbox.stub(rateLimiting, "scheduleBrevoEvents").callsFake(async task => task());
  });
  afterEach(() => {
    sandbox.restore();
    clearTransactionalEventReports();
  });

  it("makes one events request however many contacts are blocked, and gives each contact its own reason", async () => {
    const others = Array.from({length: 30}, (_, index) => blocked(`walker-${index}@example.com`));
    const report = reportOf([item(BrevoEventType.SPAM, "alex.reed@example.com"), item(BrevoEventType.HARD_BOUNCES, "sam.field@example.com")]);
    const contacts = await enrichWithContactInfo(stubbedClient(report), [blocked("Alex.Reed@example.com"), blocked("sam.field@example.com"), ...others]);

    expect(report.callCount).toBe(1);
    expect(contacts.slice(0, 3).map(contact => contact.reason.code)).toEqual([
      BlockedContactReasonCode.CONTACT_FLAGGED_AS_SPAM,
      BlockedContactReasonCode.HARD_BOUNCE,
      BlockedContactReasonCode.EMAIL_DENIED
    ]);
  });

  it("finds older reasons that a full report leaves out", async () => {
    const opens = Array.from({length: EVENT_REPORT_LIMIT}, (_, index) => item(BrevoEventType.OPENED, `walker-${index}@example.com`));
    const report = reportOf([...opens, item(BrevoEventType.UNSUBSCRIBED, "alex.reed@example.com")]);
    const contacts = await enrichWithContactInfo(stubbedClient(report), [blocked("alex.reed@example.com")]);

    expect(report.callCount).toBe(5);
    expect(contacts[0].reason.code).toBe(BlockedContactReasonCode.UNSUBSCRIBED_VIA_EMAIL);
  });

  it("finds a reason beyond the first page when one reason alone fills a report", async () => {
    const unsubscribes = Array.from({length: EVENT_REPORT_LIMIT}, (_, index) => item(BrevoEventType.UNSUBSCRIBED, `walker-${index}@example.com`));
    const report = reportOf([...unsubscribes, item(BrevoEventType.UNSUBSCRIBED, "alex.reed@example.com")]);
    const contacts = await enrichWithContactInfo(stubbedClient(report), [blocked("alex.reed@example.com")]);

    expect(contacts[0].reason.code).toBe(BlockedContactReasonCode.UNSUBSCRIBED_VIA_EMAIL);
    expect(report.callCount).toBe(6);
  });

  it("still lists contacts when the events report fails", async () => {
    const contacts = await enrichWithContactInfo(stubbedClient(sandbox.stub().rejects({statusCode: 429})), [blocked("alex.reed@example.com")]);

    expect(contacts.map(contact => contact.reason.code)).toEqual([BlockedContactReasonCode.EMAIL_DENIED]);
  });

  it("makes no request when nobody is blocked", async () => {
    const report = reportOf([]);
    expect(await enrichWithContactInfo(stubbedClient(report), [])).toEqual([]);
    expect(report.callCount).toBe(0);
  });
});
