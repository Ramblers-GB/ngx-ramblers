import expect from "expect";
import {describe, it} from "mocha";
import {resolveSenderAddresses} from "./batch-transactional-send";
import {BatchTransactionalSendRequest} from "../../../../projects/ngx-ramblers/src/app/models/email-composer.model";
import {BrandingMode, NotificationConfig} from "../../../../projects/ngx-ramblers/src/app/models/mail.model";
import {CommitteeMember} from "../../../../projects/ngx-ramblers/src/app/models/committee.model";

describe("batch composer reply-to selection", () => {
  const roles = [
    {type: "chair", email: "chair@group.example.org.uk", fullName: "Alex Reed"},
    {type: "membership", email: "membership@group.example.org.uk", fullName: "Sam Taylor"}
  ] as CommitteeMember[];
  const config = {senderRole: "chair", replyToRole: "membership"} as NotificationConfig;

  it("omits reply-to when the composer explicitly clears the email type default", () => {
    const request = {brandingMode: BrandingMode.BRANDED, replyToRoleOverride: ""} as BatchTransactionalSendRequest;
    expect(resolveSenderAddresses(request, roles, config, null)).toMatchObject({
      sender: {email: "chair@group.example.org.uk"},
      replyTo: null
    });
  });

  it("preserves the configured reply-to when no override was supplied", () => {
    const request = {brandingMode: BrandingMode.BRANDED} as BatchTransactionalSendRequest;
    expect(resolveSenderAddresses(request, roles, config, null)).toMatchObject({
      replyTo: {email: "membership@group.example.org.uk"}
    });
  });

  it("treats a whitespace-only override as Same as sender", () => {
    const request = {brandingMode: BrandingMode.BRANDED, replyToRoleOverride: " "} as BatchTransactionalSendRequest;
    expect(resolveSenderAddresses(request, roles, config, null)).toMatchObject({replyTo: null});
  });

  it("uses an explicitly selected reply-to role", () => {
    const request = {brandingMode: BrandingMode.BRANDED, replyToRoleOverride: "chair"} as BatchTransactionalSendRequest;
    expect(resolveSenderAddresses(request, roles, config, null)).toMatchObject({
      replyTo: {email: "chair@group.example.org.uk"}
    });
  });
});

describe("batch composer sender name", () => {
  const roles = [
    {type: "secretary", description: "Area Secretary", email: "secretary@group.example.org.uk", fullName: "Alex Reed", memberId: "alex-id", inboxRecipients: [{memberId: "sam-id", email: null, notify: false}]}
  ] as CommitteeMember[];
  const config = {senderRole: "secretary"} as NotificationConfig;

  it("sends under the name chosen in the composer when it names the person sending", () => {
    const request = {brandingMode: BrandingMode.UNBRANDED, senderNameOverride: "Area Secretary (Sam Walks)"} as BatchTransactionalSendRequest;
    expect(resolveSenderAddresses(request, roles, config, "sam-id", "Sam Walks")).toMatchObject({
      sender: {name: "Area Secretary (Sam Walks)", email: "secretary@group.example.org.uk"}
    });
  });

  it("ignores a name that is neither the role holder nor the person sending", () => {
    const request = {brandingMode: BrandingMode.UNBRANDED, senderNameOverride: "Head office"} as BatchTransactionalSendRequest;
    expect(resolveSenderAddresses(request, roles, config, "sam-id", "Sam Walks")).toMatchObject({
      sender: {name: "Area Secretary (Alex Reed)"}
    });
  });

  it("lets someone who can read the inbox reply from it under their own name", () => {
    const request = {brandingMode: BrandingMode.UNBRANDED, unbrandedSenderRoleType: "secretary", senderNameOverride: "Area Secretary (Kim Hill)"} as BatchTransactionalSendRequest;
    expect(resolveSenderAddresses(request, roles, config, "kim-id", "Kim Hill", "secretary")).toMatchObject({
      sender: {name: "Area Secretary (Kim Hill)", email: "secretary@group.example.org.uk"}
    });
  });

  it("refuses the same role when it isn't a reply that person can read", () => {
    const request = {brandingMode: BrandingMode.UNBRANDED, unbrandedSenderRoleType: "secretary"} as BatchTransactionalSendRequest;
    expect(resolveSenderAddresses(request, roles, config, "kim-id", "Kim Hill")).toHaveProperty("error");
  });

  it("checks a branded name the same way", () => {
    const request = {brandingMode: BrandingMode.BRANDED, senderEmailOverride: "secretary@group.example.org.uk", senderNameOverride: "Someone Else"} as BatchTransactionalSendRequest;
    expect(resolveSenderAddresses(request, roles, config, "alex-id", "Alex Reed")).toMatchObject({
      sender: {name: "Area Secretary (Alex Reed)", email: "secretary@group.example.org.uk"}
    });
  });
});
