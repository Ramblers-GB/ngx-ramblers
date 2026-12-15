import { WRITE_DATA_RULE_DESCRIPTIONS, WriteDataRule, WriteDataType } from "../models/member.model";
import {
  effectiveSyncMode,
  effectiveWriteDataRule,
  MemberSyncFieldChoice,
  MemberSyncPolicy,
  MemberSyncPolicyMode
} from "../models/member-sync-policy.model";
import { AuditField } from "../models/ramblers-insight-hub.model";

const ALWAYS_HEAD_OFFICE: MemberSyncFieldChoice = {key: MemberSyncPolicyMode.ALWAYS_APPLY_HEAD_OFFICE, label: "Always Head Office value", mode: MemberSyncPolicyMode.ALWAYS_APPLY_HEAD_OFFICE, rule: null};
const ALWAYS_OURS: MemberSyncFieldChoice = {key: MemberSyncPolicyMode.SKIP, label: "Always our value", mode: MemberSyncPolicyMode.SKIP, rule: null};

function ruleChoice(rule: WriteDataRule): MemberSyncFieldChoice {
  return {key: `rule:${rule}`, label: WRITE_DATA_RULE_DESCRIPTIONS[rule], mode: MemberSyncPolicyMode.USE_LEGACY_RULES, rule};
}

export const MEMBER_SYNC_FIELD_CHOICES: MemberSyncFieldChoice[] = [
  ALWAYS_HEAD_OFFICE,
  ruleChoice(WriteDataRule.CHANGED),
  ruleChoice(WriteDataRule.TRANSITION_TO_TRUE_NEW_VALUE),
  ruleChoice(WriteDataRule.NO_OLD_VALUE),
  ALWAYS_OURS
];

const BOOLEAN_ONLY_RULES: WriteDataRule[] = [WriteDataRule.TRANSITION_TO_TRUE_NEW_VALUE];
const NOT_FOR_BOOLEAN_RULES: WriteDataRule[] = [WriteDataRule.NO_OLD_VALUE];

function choiceSuitsField(choice: MemberSyncFieldChoice, field: AuditField): boolean {
  const booleanField = field.type === WriteDataType.BOOLEAN;
  return !choice.rule || (booleanField ? !NOT_FOR_BOOLEAN_RULES.includes(choice.rule) : !BOOLEAN_ONLY_RULES.includes(choice.rule));
}

export function memberSyncFieldChoices(policy: MemberSyncPolicy, field: AuditField): MemberSyncFieldChoice[] {
  const current = memberSyncFieldChoice(policy, field);
  return MEMBER_SYNC_FIELD_CHOICES.filter(choice => choice.key === current.key || choiceSuitsField(choice, field));
}

export const MEMBER_SYNC_DEFAULT_CHOICES: MemberSyncFieldChoice[] = [
  ALWAYS_HEAD_OFFICE,
  {key: MemberSyncPolicyMode.USE_LEGACY_RULES, label: "Legacy rule for each field", mode: MemberSyncPolicyMode.USE_LEGACY_RULES, rule: null},
  ALWAYS_OURS
];

function choiceFor(mode: MemberSyncPolicyMode, rule: WriteDataRule): MemberSyncFieldChoice {
  return mode === MemberSyncPolicyMode.USE_LEGACY_RULES
    ? MEMBER_SYNC_FIELD_CHOICES.find(choice => choice.rule === rule)
    : MEMBER_SYNC_FIELD_CHOICES.find(choice => choice.mode === mode);
}

export function memberSyncFieldChoice(policy: MemberSyncPolicy, field: AuditField): MemberSyncFieldChoice {
  return choiceFor(effectiveSyncMode(policy, field.fieldName), effectiveWriteDataRule(policy, field));
}

export function memberSyncPolicyWithFieldChoice(policy: MemberSyncPolicy, field: AuditField, choice: MemberSyncFieldChoice): MemberSyncPolicy {
  const overrides = {...(policy.overrides ?? {})};
  const rules = {...(policy.rules ?? {})};
  delete overrides[field.fieldName];
  delete rules[field.fieldName];
  const standard = choiceFor(policy.defaultMode, field.writeDataIf);
  if (choice.key !== standard.key) {
    if (choice.mode !== policy.defaultMode) {
      overrides[field.fieldName] = choice.mode;
    }
    if (choice.rule && choice.rule !== field.writeDataIf) {
      rules[field.fieldName] = choice.rule;
    }
  }
  return {...policy, overrides, rules};
}
