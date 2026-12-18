import { describe, expect, it } from "vitest";
import { WriteDataRule } from "../models/member.model";
import { effectiveSyncMode, headOfficeSyncableFields, MemberSyncPolicy, MemberSyncPolicyMode } from "../models/member-sync-policy.model";
import { AUDIT_FIELDS } from "../models/ramblers-insight-hub.model";
import { MEMBER_SYNC_FIELD_CHOICES, memberSyncFieldChoice, memberSyncFieldChoices, memberSyncPolicyWithFieldChoice } from "./member-sync-policy-choices";

const email = AUDIT_FIELDS.find(field => field.fieldName === "email");
const membershipExpiryDate = AUDIT_FIELDS.find(field => field.fieldName === "membershipExpiryDate");
const wellbeingWalker = AUDIT_FIELDS.find(field => field.fieldName === "wellbeingWalker");
const choice = (label: string) => MEMBER_SYNC_FIELD_CHOICES.find(item => item.label === label);
const noChoices: MemberSyncPolicy = {overrides: {}, rules: {}};

describe("member sync policy choices", () => {
  it("uses each field's own rule when the site has made no choice for it", () => {
    expect(memberSyncFieldChoice(noChoices, email).label).toBe("Our value, unless we don't have a value");
    expect(memberSyncFieldChoice(noChoices, membershipExpiryDate).label).toBe("Head Office's value, unless they send nothing");
  });

  it("stores Always Head Office value as the site's choice for that field", () => {
    const policy = memberSyncPolicyWithFieldChoice(noChoices, email, choice("Always Head Office value"));
    expect(policy.overrides).toEqual({email: MemberSyncPolicyMode.ALWAYS_APPLY_HEAD_OFFICE});
    expect(memberSyncFieldChoice(policy, email).label).toBe("Always Head Office value");
  });

  it("stores a rule for one field", () => {
    const policy = memberSyncPolicyWithFieldChoice(noChoices, email, choice("Head Office's value, unless they send nothing"));
    expect(policy.overrides).toEqual({});
    expect(policy.rules).toEqual({email: WriteDataRule.CHANGED});
    expect(memberSyncFieldChoice(policy, email).label).toBe("Head Office's value, unless they send nothing");
  });

  it("clears the field's own setting when it is put back to its usual rule", () => {
    const changed = memberSyncPolicyWithFieldChoice(noChoices, email, choice("Always our value"));
    const restored = memberSyncPolicyWithFieldChoice(changed, email, choice("Our value, unless we don't have a value"));
    expect(restored.overrides).toEqual({});
    expect(restored.rules).toEqual({});
  });

  it("does not offer a choice for fields we work out ourselves, and always works them out", () => {
    expect(headOfficeSyncableFields().map(field => field.fieldName)).not.toContain("groupMember");
    expect(effectiveSyncMode({overrides: {groupMember: MemberSyncPolicyMode.ALWAYS_APPLY_HEAD_OFFICE}}, "groupMember")).toBe(MemberSyncPolicyMode.USE_LEGACY_RULES);
  });

  it("only offers choices that make sense for the kind of field", () => {
    expect(memberSyncFieldChoices(noChoices, email).map(item => item.label)).toEqual([
      "Always Head Office value", "Head Office's value, unless they send nothing", "Our value, unless we don't have a value", "Always our value"
    ]);
    expect(memberSyncFieldChoices(noChoices, wellbeingWalker).map(item => item.label)).toEqual([
      "Always Head Office value", "Head Office's value, unless they send nothing", "Head Office can only turn it on", "Always our value"
    ]);
  });
});
