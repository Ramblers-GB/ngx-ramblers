import {TestBed} from "@angular/core/testing";
import {beforeEach, describe, expect, it} from "vitest";
import {InboxMessageRenderingService} from "./inbox-message-rendering.service";
import {StringUtilsService} from "../string-utils.service";
import {UrlService} from "../url.service";
import {contactUsMessageId} from "../../functions/contact-us-delivery";
import {InboxMessage, InboxMessageDirection} from "../../models/inbox.model";

describe("inbox message rendering", () => {
  beforeEach(() => TestBed.configureTestingModule({providers: [
    InboxMessageRenderingService,
    {provide: StringUtilsService, useValue: {htmlToPlainText: (value: string) => value.replace(/<[^>]*>/g, " ")}},
    {provide: UrlService, useValue: {resourceRelativePathForAWSFileName: (key: string) => `/attachments/${key}`}}
  ]}));

  it("renders inline images while retaining downloadable attachments", () => {
    const service = TestBed.inject(InboxMessageRenderingService);
    const message = {messageId: "message-1", bodyHtml: '<p>Hello</p><img src="cid:PHOTO">', attachments: [
      {contentId: "photo", s3Key: "photo.png"},
      {s3Key: "document.pdf"},
      {contentId: "unused", s3Key: "unused.png"}
    ]} as InboxMessage;
    service.prepare([message]);
    expect(service.renderableBody(message)).toContain('src="/attachments/photo.png"');
    expect(service.visibleAttachments(message)).toEqual(message.attachments.slice(1));
    expect(service.messagePreview(message)).toBe("Hello");
    expect(message.bodyHtml).toContain("cid:PHOTO");
    expect(message.attachments).toHaveLength(3);
  });

  it("leaves the view in browser link out of a Contact Us message saved straight to the inbox, and never hides it on an email that was sent", () => {
    const service = TestBed.inject(InboxMessageRenderingService);
    const bodyHtml = `<a href="{{ mirror }}">View this email in your browser</a><p>Hello</p>`;
    const received = {messageId: contactUsMessageId("1"), direction: InboxMessageDirection.INBOUND, bodyHtml} as InboxMessage;
    const emailed = {messageId: "<emailed@mail.example.org>", direction: InboxMessageDirection.INBOUND, bodyHtml} as InboxMessage;
    const sent = {messageId: "sent", direction: InboxMessageDirection.OUTBOUND, bodyHtml} as InboxMessage;
    service.prepare([received, emailed, sent]);
    expect(service.renderableBody(received)).toBe("<p>Hello</p>");
    expect(service.messagePreview(received)).toBe("Hello");
    expect(service.renderableBody(emailed)).toContain("{{ mirror }}");
    expect(service.renderableBody(sent)).toContain("{{ mirror }}");
  });

  it("previews deferred HTML from body text", () => {
    const service = TestBed.inject(InboxMessageRenderingService);
    const message = {messageId: "message-1", bodyHtml: null, bodyHtmlDeferred: true, bodyText: "Quoted screenshot thread"} as InboxMessage;
    service.prepare([message]);
    expect(service.messagePreview(message)).toBe("Quoted screenshot thread");
    expect(service.renderableBody(message)).toBe("<pre>Quoted screenshot thread</pre>");
  });

  it("rebuilds cached content when a fetched message replaces the previous content", () => {
    const service = TestBed.inject(InboxMessageRenderingService);
    const first = {messageId: "message-1", bodyText: "First", attachments: []} as InboxMessage;
    service.prepare([first]);
    expect(service.renderableBody(first)).toBe("<pre>First</pre>");
    const updated = {...first, bodyText: "Updated"};
    service.prepare([updated]);
    expect(service.messagePreview(updated)).toBe("Updated");
    expect(service.renderableBody(updated)).toBe("<pre>Updated</pre>");
  });

  it("updates one message after the full HTML arrives", () => {
    const service = TestBed.inject(InboxMessageRenderingService);
    const message = {messageId: "message-1", bodyHtml: null, bodyHtmlDeferred: true, bodyText: "Preview"} as InboxMessage;
    service.prepare([message]);
    const full = {...message, bodyHtml: "<p>Full</p>", bodyHtmlDeferred: false};
    service.prepareMessage(full);
    expect(service.renderableBody(full)).toBe("<p>Full</p>");
  });
});
