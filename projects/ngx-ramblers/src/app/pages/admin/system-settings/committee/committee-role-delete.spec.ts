import { describe, expect, it, vi } from "vitest";
import { CommitteeSettingsComponent } from "./committee-settings";

describe("deleting a committee role", () => {
  const chair = {type: "chair", description: "Chair"};
  const secretary = {type: "secretary", description: "Secretary"};

  function settings(): any {
    const instance = Object.create(CommitteeSettingsComponent.prototype);
    return Object.assign(instance, {
      committeeConfig: {roles: [chair, secretary]}, editingRoleOriginal: null, editingRoleDraft: null, pendingDeleteRole: null,
      updateQueryParams: vi.fn(), save: vi.fn(), committeeConfigService: {emptyCommitteeMember: () => ({})}
    });
  }

  it("forgets a delete that was not confirmed when another role is opened", async () => {
    const instance = settings();
    instance.confirmDeleteRole(chair);
    instance.editRole(secretary);
    expect(instance.pendingDeleteRole).toBeNull();
    await instance.executeDeleteRole();
    expect(instance.committeeConfig.roles).toEqual([chair, secretary]);
    expect(instance.save).not.toHaveBeenCalled();
  });

  it("only ever deletes the role that was confirmed", async () => {
    const instance = settings();
    Object.assign(instance, {pendingDeleteRole: chair, editingRoleOriginal: secretary, editingRoleDraft: {...secretary}});
    await instance.executeDeleteRole();
    expect(instance.committeeConfig.roles).toEqual([secretary]);
  });

  it("saves straight away when the role being edited is deleted", async () => {
    const instance = settings();
    instance.editRole(secretary);
    instance.confirmDeleteRole(instance.editingRoleOriginal);
    await instance.executeDeleteRole();
    expect(instance.committeeConfig.roles).toEqual([chair]);
    expect(instance.save).toHaveBeenCalledTimes(1);
  });
});
