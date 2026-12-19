import { TestBed } from "@angular/core/testing";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CommitteeMember, RoleType } from "../../../../models/committee.model";
import { InboxUserFolderView } from "../../../../models/inbox.model";
import { InboxService } from "../../../../services/inbox/inbox.service";
import { LoggerFactory } from "../../../../services/logger-factory.service";
import { NotifierService } from "../../../../services/notifier.service";
import { SystemConfig } from "../../../../models/system.model";
import { InboxVisibilityDraftsService } from "../../../../services/inbox/inbox-visibility-drafts.service";
import { CommitteeConfigService } from "../../../../services/committee/commitee-config.service";
import { SystemConfigService } from "../../../../services/system/system-config.service";
import { InboxVisibilityComponent } from "./inbox-visibility";

function role(type: string, overrides: Partial<CommitteeMember> = {}): CommitteeMember {
  return {type, description: type, email: `${type}@group.example.org.uk`, fullName: null, memberId: null, nameAndDescription: null, roleType: RoleType.COMMITTEE_MEMBER, ...overrides};
}

function folder(overrides: Partial<InboxUserFolderView> = {}): InboxUserFolderView {
  return {id: "paths", name: "Paths", slug: "paths", sortIndex: 0, unreadCount: 0, parentId: null, roleType: null, sharedRoleTypes: [], ...overrides};
}

function ticked(checked: boolean): Event {
  return {target: {checked}} as unknown as Event;
}

describe("who can see each inbox and mail folder", () => {
  const inboxService = {listFolders: vi.fn(), setFolderRoles: vi.fn(), folderRoleCounts: vi.fn()};
  const committeeConfigService = {saveInboxVisibility: vi.fn()};
  const systemConfigService = {saveConfig: vi.fn()};
  const systemConfig = {inbox: {specialVisibility: {other: {inboxVisibleToAllRoles: true, inboxVisibleToRoleTypes: []}}}} as unknown as SystemConfig;
  const notify = {error: vi.fn(), hide: vi.fn()};
  const chair = role("chair");
  const secretary = role("secretary");

  beforeEach(() => {
    vi.resetAllMocks();
    inboxService.setFolderRoles.mockResolvedValue({});
    inboxService.folderRoleCounts.mockResolvedValue([]);
    TestBed.configureTestingModule({providers: [
      InboxVisibilityDraftsService,
      {provide: CommitteeConfigService, useValue: committeeConfigService},
      {provide: SystemConfigService, useValue: systemConfigService},
      {provide: InboxService, useValue: inboxService},
      {provide: NotifierService, useValue: {createAlertInstance: () => notify}},
      {provide: LoggerFactory, useValue: {createLogger: () => ({info: vi.fn(), error: vi.fn()})}}
    ]});
  });

  async function componentWith(folders: InboxUserFolderView[]): Promise<InboxVisibilityComponent> {
    inboxService.listFolders.mockResolvedValue({folders});
    const component = TestBed.runInInjectionContext(() => new InboxVisibilityComponent());
    component.roles = [chair, secretary, role("publications", {roleType: RoleType.SYSTEM_ROLE})];
    component.showFolders = true;
    await component.ngOnInit();
    return component;
  }

  it("lists top-level folders under the inboxes, in the same grid", async () => {
    const component = await componentWith([folder(), folder({id: "archive", name: "Archive", parentId: "paths"})]);
    expect(component.sections().map(section => section.rows.map(row => row.label))).toEqual([["chair", "secretary", "publications"], ["Paths"]]);
    expect(inboxService.listFolders).toHaveBeenCalledWith(true);
  });

  it("warns when a folder open to all role-holders has emails some can't read, and stops once roles are ticked instead", async () => {
    inboxService.folderRoleCounts.mockResolvedValue([{folderId: "paths", roleType: "chair", count: 4}, {folderId: "archive", roleType: "chair", count: 150}]);
    const component = await componentWith([folder(), folder({id: "archive", name: "Archive", parentId: "paths"})]);
    component.roles = [role("chair", {memberId: "alex", fullName: "Alex Reed", inboxVisibleToAllRoles: false}), role("secretary", {memberId: "sam", fullName: "Sam Field", inboxVisibleToAllRoles: false})];
    const row = () => component.folderRow(component.folders[0]);
    expect(component.unreadableMail(row())).toEqual(["Sam Field can't read 154 of 154. They belong to chair."]);
    component.nextAllState(row(), ticked(false));
    component.toggleReader(row(), component.roles[0], ticked(true));
    component.toggleReader(row(), component.roles[1], ticked(true));
    expect(component.unreadableMail(row())).toBeNull();
  });

  it("names the folders still shared with a role that has just lost the inbox, until they are unticked too", async () => {
    inboxService.folderRoleCounts.mockResolvedValue([{folderId: "lanes", roleType: "chair", count: 2}]);
    const component = await componentWith([
      folder({roleType: "chair", sharedRoleTypes: ["secretary"]}),
      folder({id: "lanes", name: "Lanes", roleType: "secretary"}),
      folder({id: "events", name: "Events", roleType: "secretary"})
    ]);
    const owner = role("chair", {inboxVisibleToAllRoles: false, inboxVisibleToRoleTypes: ["secretary"]});
    component.roles = [owner, secretary];
    expect(component.stillSharedFolders(component.inboxRow(owner))).toBeNull();
    component.toggleReader(component.inboxRow(owner), secretary, ticked(false));
    expect(component.stillSharedFolders(component.inboxRow(owner))).toEqual(["secretary can still read this inbox's emails in Lanes, Paths."]);
    component.toggleReader(component.folderRow(component.folders.find(item => item.id === "paths")), secretary, ticked(false));
    expect(component.stillSharedFolders(component.inboxRow(owner))).toEqual(["secretary can still read this inbox's emails in Lanes."]);
  });

  it("shares a folder with more than one role", async () => {
    const component = await componentWith([folder({roleType: "chair"})]);
    component.toggleReader(component.folderRow(component.folders[0]), secretary, ticked(true));
    expect(component.folderRow(component.folders[0]).roleTypes).toEqual(["chair", "secretary"]);
  });

  it("lets every role be unticked, but won't save until one is chosen", async () => {
    const component = await componentWith([folder({roleType: "chair"})]);
    const drafts = TestBed.inject(InboxVisibilityDraftsService);
    const row = () => component.folderRow(component.folders[0]);
    expect(component.cellDisabled(row(), chair)).toBe(false);
    component.toggleReader(row(), chair, ticked(false));
    component.nextAllState(component.inboxRow(chair), ticked(false));
    expect(row().visibleToAll).toBe(false);
    expect(component.canRead(row(), chair)).toBe(false);
    await expect(drafts.save(systemConfig)).rejects.toThrow("Nothing was saved. Tick at least one role, or All role-holders, for: Paths");
    expect(inboxService.setFolderRoles).not.toHaveBeenCalled();
    expect(committeeConfigService.saveInboxVisibility).not.toHaveBeenCalled();
    component.nextAllState(row(), ticked(true));
    await drafts.save(systemConfig);
    expect(inboxService.setFolderRoles).toHaveBeenCalledWith("paths", []);
  });

  it("changes only the checkbox that was clicked", () => {
    const fixture = TestBed.createComponent(InboxVisibilityComponent);
    fixture.componentInstance.folders = [folder({roleType: "chair", sharedRoleTypes: ["secretary"]}), folder({id: "events", name: "Events"})];
    fixture.componentRef.setInput("roles", [chair, secretary, role("treasurer")]);
    fixture.componentRef.setInput("showInboxes", false);
    fixture.detectChanges();
    const boxes = (): HTMLInputElement[] => Array.from(fixture.nativeElement.querySelectorAll("input[type=checkbox]"));
    const before = boxes().map(box => ({id: box.id, checked: box.checked, disabled: box.disabled}));
    const clicked = boxes().find(box => box.id === "inbox-visible-folder-paths-treasurer");
    clicked.click();
    fixture.changeDetectorRef.detectChanges();
    expect(inboxService.setFolderRoles).not.toHaveBeenCalled();
    expect(boxes().map(box => ({id: box.id, checked: box.checked, disabled: box.disabled})))
      .toEqual(before.map(box => box.id === clicked.id ? {...box, checked: true} : box));
  });

  it("unticks every role in one click, and goes back to all in the next", () => {
    const fixture = TestBed.createComponent(InboxVisibilityComponent);
    fixture.componentInstance.folders = [folder()];
    fixture.componentRef.setInput("roles", [chair, secretary]);
    fixture.componentRef.setInput("showInboxes", false);
    fixture.detectChanges();
    const boxes = (): HTMLInputElement[] => Array.from(fixture.nativeElement.querySelectorAll("input[type=checkbox]"));
    const state = () => ({all: boxes()[0].checked, dash: boxes()[0].indeterminate, roles: boxes().slice(1).map(box => box.checked), locked: boxes()[1].disabled});
    const click = () => {
      boxes()[0].click();
      fixture.changeDetectorRef.detectChanges();
      return state();
    };
    const everyone = {all: true, dash: false, roles: [true, true], locked: true};
    expect(state()).toEqual(everyone);
    const nobody = {all: false, dash: false, roles: [false, false], locked: false};
    expect(click()).toEqual(nobody);
    expect(click()).toEqual(everyone);
    expect(click()).toEqual(nobody);
    boxes()[1].click();
    fixture.changeDetectorRef.detectChanges();
    expect(state()).toEqual({all: false, dash: true, roles: [true, false], locked: false});
    expect(click()).toEqual(nobody);
  });

  it("adds a note only where the ticks can't say who sees a folder", async () => {
    const component = await componentWith([folder({roleType: "publications", sharedRoleTypes: ["chair"]})]);
    const row = () => component.folderRow(component.folders[0]);
    expect(component.readersNote(row())).toBe("Also seen by publications");
    expect(component.readersNote({...row(), roleTypes: ["chair"]})).toBeNull();
    expect(component.readersNote({...row(), roleTypes: []})).toBe("Choose at least one role");
    expect(component.readersNote(component.inboxRow(role("chair", {inboxVisibleToAllRoles: false})))).toBeNull();
    const publications = (overrides: Partial<CommitteeMember>) => component.readersNote(component.inboxRow(role("publications", {roleType: RoleType.SYSTEM_ROLE, ...overrides})));
    expect(publications({inboxVisibleToAllRoles: false})).toBe("Choose at least one role");
    expect(publications({inboxVisibleToAllRoles: false, inboxVisibleToRoleTypes: ["chair"]})).toBeNull();
    expect(publications({})).toBeNull();
  });

  it("pastes an inbox's choices onto a folder, including the role whose inbox it is", async () => {
    const component = await componentWith([folder()]);
    component.copyRow(component.inboxRow(role("chair", {inboxVisibleToAllRoles: false, inboxVisibleToRoleTypes: ["secretary"]})));
    component.pasteRow(component.folderRow(component.folders[0]));
    expect(component.folderRow(component.folders[0]).roleTypes).toEqual(["chair", "secretary"]);
  });

  it("copies Junk's readers to a folder without Junk itself, or roles that have gone", async () => {
    const component = await componentWith([folder()]);
    const junk = role("junk", {roleType: RoleType.SYSTEM_ROLE, inboxVisibleToAllRoles: false, inboxVisibleToRoleTypes: ["secretary", "former-role"]});
    component.roles = [...component.roles, junk];
    component.copyRow(component.inboxRow(junk));
    component.pasteRow(component.folderRow(component.folders[0]));
    expect(component.folderRow(component.folders[0]).roleTypes).toEqual(["secretary"]);
  });

  it("saves nothing until Save, then saves inboxes, junk and folders together", async () => {
    const component = await componentWith([folder({roleType: "chair"})]);
    const drafts = TestBed.inject(InboxVisibilityDraftsService);
    component.toggleReader(component.folderRow(component.folders[0]), secretary, ticked(true));
    component.nextAllState(component.inboxRow(chair), ticked(false));
    component.nextAllState(component.inboxRow(role("junk", {roleType: RoleType.SYSTEM_ROLE, inboxVisibleToAllRoles: false})), ticked(true));
    expect(drafts.hasChanges()).toBe(true);
    expect(inboxService.setFolderRoles).not.toHaveBeenCalled();
    expect(committeeConfigService.saveInboxVisibility).not.toHaveBeenCalled();
    await drafts.save(systemConfig);
    expect(committeeConfigService.saveInboxVisibility).toHaveBeenCalledWith(new Map([["chair", {inboxVisibleToAllRoles: false, inboxVisibleToRoleTypes: []}]]));
    expect(systemConfigService.saveConfig.mock.calls[0][0].inbox.specialVisibility).toEqual({
      other: {inboxVisibleToAllRoles: true, inboxVisibleToRoleTypes: []},
      junk: {inboxVisibleToAllRoles: true, inboxVisibleToRoleTypes: []}
    });
    expect(inboxService.setFolderRoles).toHaveBeenCalledWith("paths", ["chair", "secretary"]);
    expect(drafts.hasChanges()).toBe(false);
    expect(component.folderRow(component.folders[0]).roleTypes).toEqual(["chair", "secretary"]);
  });

  it("puts every tick back on Undo", async () => {
    const component = await componentWith([folder({roleType: "chair"})]);
    component.nextAllState(component.folderRow(component.folders[0]), ticked(true));
    component.nextAllState(component.inboxRow(chair), ticked(false));
    TestBed.inject(InboxVisibilityDraftsService).discard();
    expect(component.folderRow(component.folders[0]).roleTypes).toEqual(["chair"]);
    expect(component.inboxRow(chair).visibleToAll).toBe(true);
    expect(inboxService.setFolderRoles).not.toHaveBeenCalled();
  });

  it("keeps a folder's change unsaved and names the folder when it can't be saved", async () => {
    const component = await componentWith([folder({roleType: "chair"})]);
    const drafts = TestBed.inject(InboxVisibilityDraftsService);
    inboxService.setFolderRoles.mockRejectedValue(new Error("Folders inside it belong to another role"));
    component.nextAllState(component.folderRow(component.folders[0]), ticked(false));
    component.nextAllState(component.folderRow(component.folders[0]), ticked(true));
    await expect(drafts.save(systemConfig)).rejects.toThrow("The Paths folder was not changed. Folders inside it belong to another role");
    expect(drafts.hasChanges()).toBe(true);
  });
});
