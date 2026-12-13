import expect from "expect";
import { afterEach, describe, it } from "mocha";
import sinon from "sinon";
import { InboxAliasConfig } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { aliasesByRoleEmail, configuredRoleTypeSet, orphanedInboxThreads, proposedTargetFromInbound, remapCandidatesFrom, roleTypesStillConfigured } from "./inbox-orphaned-threads";
import { CommitteeMember } from "../../../projects/ngx-ramblers/src/app/models/committee.model";
import { inboxThread } from "../mongo/models/inbox-thread";
import { inboxMessage } from "../mongo/models/inbox-message";
import * as inboxAliases from "./inbox-aliases";
import { roleTypeRenamesProblem } from "./inbox-role-type-rename";

function alias(roleType: string, roleEmail: string, enabled = true): InboxAliasConfig {
  return {
    id: roleType,
    tenantSlug: "default",
    roleType,
    roleEmail,
    additionalEmails: [],
    mailboxConnectionId: "conn-1",
    enabled,
    inboxMessageNotifications: false,
    inboxNotificationEmail: null,
    memberId: null,
    recipients: [],
    recipientsFromRoleType: null
  };
}

const aliases: InboxAliasConfig[] = [
  alias("treasury", "treasury@example.org"),
  alias("walks-co-ordinator", "walks@example.org"),
  alias("_general_abc", "office@example.org"),
  alias("disabled-role", "disabled@example.org", false)
];

describe("configuredRoleTypeSet", () => {
  it("collects every alias role type", () => {
    const set = configuredRoleTypeSet(aliases);
    expect(set.has("treasury")).toBe(true);
    expect(set.has("_general_abc")).toBe(true);
    expect(set.has("support-representative")).toBe(false);
  });
});

describe("orphanedInboxThreads", () => {
  const sandbox = sinon.createSandbox();
  afterEach(() => sandbox.restore());

  const stubThreads = (threads: object[]) => {
    sandbox.stub(inboxAliases, "derivedAliases").resolves(aliases);
    return sandbox.stub(inboxThread, "find").returns({sort: () => ({lean: async () => threads})} as any);
  };

  it("asks the database only for conversations whose role has no mailbox", async () => {
    const find = stubThreads([]);
    const findMessages = sandbox.stub(inboxMessage, "find");
    expect(await orphanedInboxThreads()).toEqual([]);
    expect(find.firstCall.args[0]).toMatchObject({roleType: {$nin: aliases.map(item => item.roleType)}});
    expect(findMessages.called).toBe(false);
  });

  it("suggests the mailbox each one was sent to", async () => {
    stubThreads([{_id: "one", roleType: "old-treasurer"}]);
    sandbox.stub(inboxMessage, "find").returns({select: () => ({lean: async () => [{threadId: "one", to: [{name: null, email: "treasury@example.org"}]}]})} as any);
    const [orphaned] = await orphanedInboxThreads();
    expect(orphaned).toMatchObject({thread: {id: "one"}, proposedRoleType: "treasury"});
  });
});

describe("proposedTargetFromInbound", () => {
  const byEmail = aliasesByRoleEmail(aliases);

  it("proposes the mailbox the inbound message was addressed to", () => {
    const proposal = proposedTargetFromInbound([{to: [{name: null, email: "Treasury@example.org"}]}], byEmail);
    expect(proposal?.roleType).toEqual("treasury");
  });

  it("proposes the general mailbox when the message was addressed to the office catch-all", () => {
    const proposal = proposedTargetFromInbound([{to: [{name: null, email: "office@example.org"}]}], byEmail);
    expect(proposal?.roleType).toEqual("_general_abc");
  });

  it("returns null when no inbound recipient matches a configured mailbox", () => {
    const proposal = proposedTargetFromInbound([{to: [{name: null, email: "stranger@example.org"}]}], byEmail);
    expect(proposal).toBeNull();
  });

  it("returns null when there are no inbound messages to learn from", () => {
    expect(proposedTargetFromInbound([], byEmail)).toBeNull();
  });

  it("prefers the first matching recipient across messages", () => {
    const proposal = proposedTargetFromInbound([
      {to: [{name: null, email: "stranger@example.org"}]},
      {to: [{name: null, email: "walks@example.org"}]}
    ], byEmail);
    expect(proposal?.roleType).toEqual("walks-co-ordinator");
  });
});

describe("remapCandidatesFrom", () => {
  it("offers only enabled mailboxes as remap targets", () => {
    const candidates = remapCandidatesFrom(aliases);
    expect(candidates.map(candidate => candidate.roleType)).toEqual(["treasury", "walks-co-ordinator", "_general_abc"]);
  });
});

describe("orphaned role types that still have a committee role", () => {
  it("picks out the roles that exist but have lost their address", () => {
    const roles = [{type: "chairman"}, {type: "social"}] as CommitteeMember[];
    expect(roleTypesStillConfigured(["chairman", "treasurer"], roles)).toEqual(["chairman"]);
  });
});

describe("moving conversations to a renamed role", () => {
  it("only moves from a type that is gone to a type that exists", () => {
    expect(roleTypeRenamesProblem([{fromRoleType: "footpaths", toRoleType: "paths"}], ["paths"])).toBeNull();
    expect(roleTypeRenamesProblem([{fromRoleType: "footpaths", toRoleType: "paths"}], ["footpaths", "paths"])).toContain("still a committee role");
    expect(roleTypeRenamesProblem([{fromRoleType: "footpaths", toRoleType: "paths"}], ["chairman"])).toContain("not a committee role");
    expect(roleTypeRenamesProblem([{fromRoleType: "paths", toRoleType: "paths"}], ["paths"])).toContain("must differ");
    expect(roleTypeRenamesProblem([], ["paths"])).toContain("No role type changes");
  });

  it("accepts a chain of renames saved together, where one role takes another's old type", () => {
    expect(roleTypeRenamesProblem([
      {fromRoleType: "secretary", toRoleType: "minutes-secretary"},
      {fromRoleType: "chair", toRoleType: "secretary"}
    ], ["minutes-secretary", "secretary"])).toBeNull();
  });

  it("accepts two roles swapping types", () => {
    expect(roleTypeRenamesProblem([
      {fromRoleType: "chair", toRoleType: "secretary"},
      {fromRoleType: "secretary", toRoleType: "chair"}
    ], ["chair", "secretary"])).toBeNull();
  });

  it("accepts two roles combined into one that still exists", () => {
    expect(roleTypeRenamesProblem([
      {fromRoleType: "chair", toRoleType: "secretary"},
      {fromRoleType: "vice-chair", toRoleType: "secretary"}
    ], ["secretary"])).toBeNull();
  });

  it("refuses one role sent to two types", () => {
    expect(roleTypeRenamesProblem([
      {fromRoleType: "chair", toRoleType: "secretary"},
      {fromRoleType: "chair", toRoleType: "treasurer"}
    ], ["secretary", "treasurer"])).toContain("only be renamed once");
  });
});
