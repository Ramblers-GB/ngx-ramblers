import { TestBed } from "@angular/core/testing";
import { ActivatedRoute, convertToParamMap } from "@angular/router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CommitteeMember, RoleType } from "../../../../models/committee.model";
import { FullNamePipe } from "../../../../pipes/full-name.pipe";
import { CloudflareEmailRoutingService } from "../../../../services/cloudflare/cloudflare-email-routing.service";
import { CommitteeConfigService } from "../../../../services/committee/commitee-config.service";
import { CommitteeQueryService } from "../../../../services/committee/committee-query.service";
import { InboxService } from "../../../../services/inbox/inbox.service";
import { LoggerFactory } from "../../../../services/logger-factory.service";
import { MailService } from "../../../../services/mail/mail.service";
import { MemberNamingService } from "../../../../services/member/member-naming.service";
import { StringUtilsService } from "../../../../services/string-utils.service";
import { SystemConfigService } from "../../../../services/system/system-config.service";
import { UrlService } from "../../../../services/url.service";
import { CommitteeMemberEditor } from "./committee-member";

const DOMAIN = "group.example.org.uk";

function roleOf(type: string): CommitteeMember {
  return {type, description: "Paths", email: `paths@${DOMAIN}`, fullName: null, memberId: null, nameAndDescription: "Paths", roleType: RoleType.SYSTEM_ROLE};
}

describe("adding an address to a committee role", () => {
  const committeeConfigService = {addRoleMailbox: vi.fn(), replaceRoleAndSave: vi.fn(), nameAndDescriptionFrom: () => "Paths"};
  const mailService = {querySenders: vi.fn(), createSender: vi.fn()};

  beforeEach(() => {
    vi.resetAllMocks();
    committeeConfigService.addRoleMailbox.mockResolvedValue(undefined);
    mailService.querySenders.mockResolvedValue({senders: []});
    TestBed.configureTestingModule({providers: [
      {provide: CommitteeConfigService, useValue: committeeConfigService},
      {provide: MailService, useValue: mailService},
      {provide: LoggerFactory, useValue: {createLogger: () => ({info: vi.fn(), error: vi.fn()})}},
      {provide: ActivatedRoute, useValue: {snapshot: {queryParamMap: convertToParamMap({})}}},
      ...[StringUtilsService, FullNamePipe, UrlService, MemberNamingService, CloudflareEmailRoutingService, CommitteeQueryService, InboxService, SystemConfigService]
        .map(provide => ({provide, useValue: {}}))
    ]});
  });

  function editorFor(role: CommitteeMember): CommitteeMemberEditor {
    const editor = TestBed.runInInjectionContext(() => new CommitteeMemberEditor());
    editor.baseDomain = DOMAIN;
    editor.committeeMemberValue = role;
    editor.newMailboxAddress = "footpaths";
    return editor;
  }

  it("keeps the address on a role that isn't saved yet, without trying to save it", () => {
    const editor = editorFor(roleOf(null));
    editor.committeeMember.type = "paths";
    editor.addMailboxAddress();
    expect(editor.committeeMember.additionalEmails).toEqual([`footpaths@${DOMAIN}`]);
    expect(editor.mailboxSaving).toBe(false);
    expect(committeeConfigService.addRoleMailbox).not.toHaveBeenCalled();
    editor.renameMailboxAddress(`footpaths@${DOMAIN}`, `lanes@${DOMAIN}`);
    expect(editor.mailboxAddresses).toContain(`lanes@${DOMAIN}`);
    expect(committeeConfigService.replaceRoleAndSave).not.toHaveBeenCalled();
  });

  it("saves and registers the address straight away on a saved role", async () => {
    editorFor(roleOf("paths")).addMailboxAddress();
    expect(committeeConfigService.addRoleMailbox).toHaveBeenCalledWith("paths", `footpaths@${DOMAIN}`, DOMAIN);
    await vi.waitFor(() => expect(mailService.createSender).toHaveBeenCalledWith(expect.objectContaining({email: `footpaths@${DOMAIN}`})));
  });
});
