import { TestBed } from "@angular/core/testing";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InboxService } from "../../../services/inbox/inbox.service";
import { InboxThreadRoleChangeComponent } from "./inbox-thread-role-change.component";

describe("changing who emails belong to", () => {
  const inboxService = {previewThreadRoleChange: vi.fn(), changeThreadRole: vi.fn()};
  const preview = {
    version: "previewed",
    total: 12,
    current: [{roleType: "chair", label: "Chair", count: 12}],
    options: [
      {roleType: "chair", label: "Chair", readers: ["Alex Reed"], readableByYou: false},
      {roleType: "footpaths", label: "Footpaths", readers: ["Alex Reed", "Sam Field"], readableByYou: true}
    ]
  };

  beforeEach(() => {
    vi.resetAllMocks();
    inboxService.previewThreadRoleChange.mockResolvedValue(preview);
    TestBed.configureTestingModule({imports: [InboxThreadRoleChangeComponent], providers: [{provide: InboxService, useValue: inboxService}]});
  });

  async function opened() {
    const fixture = TestBed.createComponent(InboxThreadRoleChangeComponent);
    fixture.componentInstance.target = {selection: {folderId: "paths"}, folderName: "Paths"};
    await fixture.componentInstance.ngOnChanges();
    fixture.detectChanges();
    return fixture;
  }

  it("shows how many will change and who will be able to read them, before anything is changed", async () => {
    const fixture = await opened();
    fixture.componentInstance.targetRoleType = "footpaths";
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent;
    expect(text).toContain("Change who 12 conversations in Paths and the folders inside it belong to");
    expect(text).toContain("Can then be read by: Alex Reed, Sam Field");
    expect(inboxService.changeThreadRole).not.toHaveBeenCalled();
  });

  it("leaves out the role they already belong to", async () => {
    const {componentInstance} = await opened();
    expect(componentInstance.options().map(option => option.roleType)).toEqual(["footpaths"]);
  });

  it("changes them once confirmed, and tells the inbox to reload", async () => {
    inboxService.changeThreadRole.mockResolvedValue({matched: 12, modified: 12, targetRoleType: "footpaths"});
    const {componentInstance} = await opened();
    const changed = vi.fn();
    componentInstance.changed.subscribe(changed);
    await componentInstance.confirm();
    expect(inboxService.changeThreadRole).not.toHaveBeenCalled();
    componentInstance.targetRoleType = "footpaths";
    await componentInstance.confirm();
    expect(inboxService.changeThreadRole).toHaveBeenCalledWith({folderId: "paths", targetRoleType: "footpaths", version: "previewed"});
    expect(changed).toHaveBeenCalledTimes(1);
    expect(componentInstance.doneMessage).toBe("12 conversations now belong to Footpaths.");
  });

  it("says why when the change fails", async () => {
    inboxService.changeThreadRole.mockRejectedValue({error: {error: "Not a configured mailbox"}});
    const {componentInstance} = await opened();
    componentInstance.targetRoleType = "footpaths";
    await componentInstance.confirm();
    expect(componentInstance.failure).toBe("Not a configured mailbox");
    expect(componentInstance.doneMessage).toBeNull();
  });
});
