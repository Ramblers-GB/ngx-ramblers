import { describe, expect, it, vi } from "vitest";
import { convertToParamMap } from "@angular/router";
import { EmailComposer } from "./email-composer";
import { BrandingMode } from "../../models/mail.model";

describe("adding the signature to a new email", () => {
  const quoted = "> On 19 Dec, Sam wrote:\n>\n> Hello";
  const record = {emailSignatures: [{id: "s1", name: "Usual", markdown: "Pat Walker", addToNewEmails: true}]};

  function composer(introMarkdown: string, loggedInMemberRecord: object | null = record): any {
    const instance = Object.create(EmailComposer.prototype);
    return Object.assign(instance, {
      signatureOffered: false,
      replyQuotedMarkdown: null,
      pendingDraftLoad: false,
      sender: {loggedInMemberRecord},
      route: {snapshot: {queryParamMap: convertToParamMap({})}},
      changeDetector: {markForCheck: vi.fn()},
      session: {
        inboxReplyContext: null,
        currentDraftId: null,
        contentChanged: {next: vi.fn()},
        state: {brandingMode: BrandingMode.UNBRANDED, introMarkdown}
      }
    });
  }

  it("waits for the member's record, then adds it", () => {
    const instance = composer("", null);
    instance.addSignatureToNewMessage();
    expect(instance.session.state.introMarkdown).toBe("");
    instance.sender.loggedInMemberRecord = record;
    instance.addSignatureToNewMessage();
    expect(instance.session.state.introMarkdown.trim()).toBe("Pat Walker");
  });

  it("does not come back once it has been removed", () => {
    const instance = composer("");
    instance.addSignatureToNewMessage();
    instance.session.state.introMarkdown = "";
    instance.addSignatureToNewMessage();
    expect(instance.session.state.introMarkdown).toBe("");
  });

  it("goes above the quote once in a reply, however late the record arrives", () => {
    const instance = composer(quoted, null);
    instance.session.inboxReplyContext = {threadId: "thread-1"};
    instance.addSignatureToNewMessage();
    instance.sender.loggedInMemberRecord = record;
    instance.addSignatureToNewMessage();
    instance.addSignatureToNewMessage();
    expect(instance.session.state.introMarkdown).toBe(`Pat Walker\n\n${quoted}`);
  });

  it("leaves saved drafts alone", () => {
    const instance = composer("");
    instance.session.currentDraftId = "draft-1";
    instance.addSignatureToNewMessage();
    expect(instance.session.state.introMarkdown).toBe("");
  });

  it("is taken out when switching to a branded email, unless something else was written", () => {
    const untouched = composer("\n\nPat Walker");
    untouched.removeUntouchedSignature();
    expect(untouched.session.state.introMarkdown).toBe("");
    const written = composer("Hello\n\nPat Walker");
    written.removeUntouchedSignature();
    expect(written.session.state.introMarkdown).toBe("Hello\n\nPat Walker");
  });
});
