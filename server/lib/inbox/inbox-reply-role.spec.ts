import expect from "expect";
import { afterEach, beforeEach, describe, it } from "mocha";
import sinon from "sinon";
import { ConfigKey } from "../../../projects/ngx-ramblers/src/app/models/config.model";
import { CommitteeMember } from "../../../projects/ngx-ramblers/src/app/models/committee.model";
import * as config from "../mongo/controllers/config";
import * as systemConfiguration from "../config/system-config";
import { inboxMailboxConnection } from "../mongo/models/inbox-mailbox-connection";
import { inboxMessage } from "../mongo/models/inbox-message";
import { inboxFolder } from "../mongo/models/inbox-folder";
import { inboxThread } from "../mongo/models/inbox-thread";
import * as aliases from "./inbox-aliases";
import { inboxAccessForMember } from "./inbox-access";
import { InboxPrivacyMode, InboxThread } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { readableReplyRoleType, sharedFolderReplyRole, withStoredReplyHeaders } from "./inbox-reply-role";

describe("which role a reply can be sent from", () => {
  const sandbox = sinon.createSandbox();
  const threadId = "aaaaaaaaaaaaaaaaaaaaaaaa";
  const footpaths = {type: "footpaths", email: "paths@group.example.org.uk", inboxVisibleToAllRoles: false, inboxVisibleToRoleTypes: ["paths-officer"]};
  const roles = [
    footpaths,
    {type: "paths-officer", memberId: "reader-id", email: "officer@group.example.org.uk", inboxVisibleToAllRoles: false},
    {type: "treasurer", memberId: "other-id", email: "treasurer@group.example.org.uk", inboxVisibleToAllRoles: false}
  ] as CommitteeMember[];

  beforeEach(() => {
    sandbox.stub(config, "queryKey").callsFake(async key => ({value: key === ConfigKey.COMMITTEE ? {roles} : {}}) as any);
    sandbox.stub(systemConfiguration, "systemConfig").resolves({} as any);
    sandbox.stub(aliases, "collaborativeRoleTypes").resolves([]);
    sandbox.stub(inboxMailboxConnection, "find").returns({select: () => ({lean: async () => []})} as any);
    sandbox.stub(inboxFolder, "find").returns({select: () => ({lean: async () => [{_id: "shared"}]})} as any);
    sandbox.stub(inboxFolder, "findOne").returns({select: () => ({lean: async () => ({roleType: "footpaths", sharedRoleTypes: ["treasurer"]})})} as any);
    sandbox.stub(inboxThread, "findOne").returns({lean: async () => ({roleType: "footpaths"})} as any);
  });

  afterEach(() => sandbox.restore());

  it("is the conversation's role for someone that inbox is shared with", async () => {
    expect(await readableReplyRoleType(threadId, "reader-id")).toBe("footpaths");
  });

  it("is nothing for someone who can't read that inbox", async () => {
    expect(await readableReplyRoleType(threadId, "other-id")).toBeNull();
    expect(await readableReplyRoleType(threadId, null)).toBeNull();
  });

  it("is the person's own role, never the inbox's, when they only have the folder", async () => {
    const thread = {roleType: "footpaths", userFolderId: "shared"} as InboxThread;
    (inboxThread.findOne as sinon.SinonStub).returns({lean: async () => thread} as any);
    expect(await readableReplyRoleType(threadId, "other-id")).toBeNull();
    expect((await sharedFolderReplyRole(thread, "other-id", roles)).role.type).toBe("treasurer");
    expect(await sharedFolderReplyRole(thread, "reader-id", roles)).toBeNull();
  });

  it("is the role the folder is shared with, when the person holds more than one", async () => {
    const thread = {roleType: "footpaths", userFolderId: "shared"} as InboxThread;
    const social = {type: "social", memberId: "other-id", email: "social@group.example.org.uk", inboxVisibleToAllRoles: false} as CommitteeMember;
    const bothRoles = [social, ...roles];
    (config.queryKey as unknown as sinon.SinonStub).callsFake(async (key: ConfigKey) => ({value: key === ConfigKey.COMMITTEE ? {roles: bothRoles} : {}}));
    expect((await sharedFolderReplyRole(thread, "other-id", bothRoles)).role.type).toBe("treasurer");
  });

  it("finds folders shared with the person's roles, and none when every inbox is private", async () => {
    expect((await inboxAccessForMember({memberId: "other-id"})).sharedFolderIds).toEqual(["shared"]);
    expect((inboxFolder.find as sinon.SinonStub).firstCall.args[0].$or).toEqual([{roleType: {$in: ["treasurer"]}}, {sharedRoleTypes: {$in: ["treasurer"]}}]);
    (systemConfiguration.systemConfig as sinon.SinonStub).resolves({inbox: {privacyMode: InboxPrivacyMode.PRIVATE}} as any);
    expect((await inboxAccessForMember({memberId: "other-id"})).sharedFolderIds).toEqual([]);
  });

  it("answers the stored email, whatever headers were supplied", async () => {
    const find = sandbox.stub(inboxMessage, "findOne").returns({select: () => ({lean: async () => ({messageId: "<original@example.org>", references: ["<first@example.org>"], subject: "Stile"})})} as any);
    const request = {inboxReplyContext: {threadId, inboxMessageId: "<original@example.org>", inReplyTo: "<forged@example.org>", references: ["<forged@example.org>"]}} as any;
    const {inboxReplyContext} = await withStoredReplyHeaders(request);
    expect(find.firstCall.args[0]).toEqual({threadId, messageId: "<original@example.org>"});
    expect(inboxReplyContext).toMatchObject({inReplyTo: "<original@example.org>", references: ["<first@example.org>", "<original@example.org>"]});
  });

  it("is not treated as a reply when the original is not in that conversation", async () => {
    sandbox.stub(inboxMessage, "findOne").returns({select: () => ({lean: async () => null})} as any);
    const request = {subject: "Stile", inboxReplyContext: {threadId, inboxMessageId: "<elsewhere@example.org>", inReplyTo: "<elsewhere@example.org>", references: []}} as any;
    expect(await withStoredReplyHeaders(request)).toEqual({subject: "Stile"});
  });

  it("is nothing for an email that isn't a reply", async () => {
    expect(await readableReplyRoleType(null, "reader-id")).toBeNull();
    expect(await readableReplyRoleType("not-a-conversation", "reader-id")).toBeNull();
  });
});
