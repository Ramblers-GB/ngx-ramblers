import { keys, uniq } from "es-toolkit/compat";

const ROLE_FIELDS = ["senderRole", "replyToRole"] as const;
const ROLE_LIST_FIELDS = ["signOffRoles", "bccRoles", "ccRoles"] as const;

function replacedRole(value: string | null | undefined, replacements: Map<string, string>): string | null | undefined {
  if (!value?.trim()) {
    return value;
  } else {
    return replacements.get(value) ?? value;
  }
}

export function notificationConfigWithReplacedRoles(config: Record<string, any>, replacements: Map<string, string>): Record<string, any> | null {
  const singleFields = ROLE_FIELDS
    .map(field => [field, replacedRole(config[field], replacements)] as const)
    .filter(([field, next]) => next !== config[field]);
  const listFields = ROLE_LIST_FIELDS
    .map(field => {
      const values: string[] = config[field] ?? [];
      return [field, values, values.map(value => replacedRole(value, replacements))] as const;
    })
    .filter(([, values, next]) => next.some((value, index) => value !== values[index]))
    .map(([field, , next]) => [field, uniq(next)] as const);
  const update = Object.fromEntries([...singleFields, ...listFields]);
  return keys(update).length > 0 ? update : null;
}
