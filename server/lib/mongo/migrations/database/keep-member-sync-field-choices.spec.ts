import expect from "expect";
import { describe, it } from "mocha";
import sinon from "sinon";
import { HEAD_OFFICE_ALWAYS_LOCKED_FIELDS, MemberSyncPolicyMode } from "../../../../../projects/ngx-ramblers/src/app/models/member-sync-policy.model";
import { WriteDataRule } from "../../../../../projects/ngx-ramblers/src/app/models/member.model";
import { AUDIT_FIELDS } from "../../../../../projects/ngx-ramblers/src/app/models/ramblers-insight-hub.model";
import { overridesKeepingFieldChoices, up } from "./20261217100000-keep-member-sync-field-choices";

describe("keeping each field's member sync choice", () => {
  it("keeps our value for every field on a site that always kept its own value", () => {
    const overrides = overridesKeepingFieldChoices({defaultMode: MemberSyncPolicyMode.SKIP, overrides: {mobileNumber: MemberSyncPolicyMode.ALWAYS_APPLY_HEAD_OFFICE}});
    expect(Object.keys(overrides).sort()).toEqual(AUDIT_FIELDS.map(field => field.fieldName).filter(fieldName => !HEAD_OFFICE_ALWAYS_LOCKED_FIELDS.includes(fieldName)).sort());
    expect(overrides.email).toEqual(MemberSyncPolicyMode.SKIP);
    expect(overrides.mobileNumber).toEqual(MemberSyncPolicyMode.ALWAYS_APPLY_HEAD_OFFICE);
  });

  it("keeps a rule chosen for a field on a site that used the legacy rules, and lets the other fields take Head office's value", () => {
    expect(overridesKeepingFieldChoices({defaultMode: MemberSyncPolicyMode.USE_LEGACY_RULES, overrides: {}, rules: {email: WriteDataRule.CHANGED}}))
      .toEqual({email: MemberSyncPolicyMode.USE_LEGACY_RULES});
  });

  it("needs no field choices on a site that already took Head office's value", () => {
    expect(overridesKeepingFieldChoices({defaultMode: MemberSyncPolicyMode.ALWAYS_APPLY_HEAD_OFFICE, overrides: {}})).toEqual({});
  });

  it("removes the overall setting once the field choices are stored", async () => {
    const updateOne = sinon.stub().resolves({});
    const db = {collection: () => ({findOne: async () => ({value: {defaultMode: MemberSyncPolicyMode.ALWAYS_APPLY_HEAD_OFFICE, overrides: {}}}), updateOne})};
    await up(db as any, null);
    expect(updateOne.firstCall.args[1]).toEqual({$set: {"value.overrides": {}}, $unset: {"value.defaultMode": ""}});
  });
});
