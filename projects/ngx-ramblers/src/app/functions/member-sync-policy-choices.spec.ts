import { describe, expect, it } from "vitest";
import { WriteDataRule } from "../models/member.model";
import { MemberSyncPolicy, MemberSyncPolicyMode } from "../models/member-sync-policy.model";
import { AUDIT_FIELDS } from "../models/ramblers-insight-hub.model";
import { MEMBER_SYNC_FIELD_CHOICES, memberSyncFieldChoice, memberSyncFieldChoices, memberSyncPolicyWithFieldChoice } from "./member-sync-policy-choices";

const email = AUDIT_FIELDS.find(field => field.fieldName === "email");
const choice = (label: string) => MEMBER_SYNC_FIELD_CHOICES.find(item => item.label === label);
const alwaysHeadOffice: MemberSyncPolicy = {overrides: {}, rules: {}};
const standardRules: MemberSyncPolicy = {overrides: {email: MemberSyncPolicyMode.USE_LEGACY_RULES, groupMember: MemberSyncPolicyMode.USE_LEGACY_RULES}, rules: {}};

describe("member sync policy choices", () => {
  it("shows what happens to a field, taking Head Office's value when it has no setting of its own", () => {
    expect(memberSyncFieldChoice(standardRules, email).label).toBe("Our value, unless we don't have a value");
    expect(memberSyncFieldChoice(alwaysHeadOffice, email).label).toBe("Always Head Office value");
  });

  it("stores a rule for one field", () => {
    const policy = memberSyncPolicyWithFieldChoice(alwaysHeadOffice, email, choice("Head Office's value, unless they send nothing"));
    expect(policy.overrides).toEqual({email: MemberSyncPolicyMode.USE_LEGACY_RULES});
    expect(policy.rules).toEqual({email: WriteDataRule.CHANGED});
    expect(memberSyncFieldChoice(policy, email).label).toBe("Head Office's value, unless they send nothing");
  });

  it("clears the field's own setting when it is put back to Head Office's value", () => {
    const changed = memberSyncPolicyWithFieldChoice(alwaysHeadOffice, email, choice("Always our value"));
    const restored = memberSyncPolicyWithFieldChoice(changed, email, choice("Always Head Office value"));
    expect(restored.overrides).toEqual({});
    expect(restored.rules).toEqual({});
  });

  it("only offers choices that make sense for the kind of field", () => {
    const groupMember = AUDIT_FIELDS.find(field => field.fieldName === "groupMember");
    expect(memberSyncFieldChoices(standardRules, email).map(item => item.label)).toEqual([
      "Always Head Office value", "Head Office's value, unless they send nothing", "Our value, unless we don't have a value", "Always our value"
    ]);
    expect(memberSyncFieldChoices(standardRules, groupMember).map(item => item.label)).toEqual([
      "Always Head Office value", "Head Office's value, unless they send nothing", "Head Office can only turn it on", "Always our value"
    ]);
  });
});
