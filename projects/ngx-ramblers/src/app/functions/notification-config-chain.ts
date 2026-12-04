import { NotificationConfig } from "../models/mail.model";

export const NO_SUBJECT_LABEL = "(no subject)";

function subjectText(config: NotificationConfig | null): string {
  return config?.subject?.text || NO_SUBJECT_LABEL;
}

export function calledNotificationConfigIds(configs: NotificationConfig[]): string[] {
  return (configs ?? [])
    .map(config => config.nextNotificationConfigId && config.nextNotificationConfigId !== config.id ? config.nextNotificationConfigId : null)
    .filter(id => !!id);
}

export function notificationConfigChain(config: NotificationConfig, configs: NotificationConfig[]): NotificationConfig[] {
  const byId = new Map((configs ?? []).filter(candidate => !!candidate?.id).map(candidate => [candidate.id, candidate]));
  const follow = (chain: NotificationConfig[]): NotificationConfig[] => {
    const next = byId.get(chain[chain.length - 1]?.nextNotificationConfigId);
    return next && !chain.some(item => item.id === next.id) ? follow([...chain, next]) : chain;
  };
  return config ? follow([config]) : [];
}

export function notificationConfigLabel(config: NotificationConfig, configs: NotificationConfig[]): string {
  return notificationConfigChain(config, configs).map(subjectText).join(" → ") || NO_SUBJECT_LABEL;
}

export function selectableNotificationConfigs(choices: NotificationConfig[], allConfigs: NotificationConfig[], selectedIds: string[]): NotificationConfig[] {
  const called = calledNotificationConfigIds(allConfigs);
  return (choices ?? []).filter(config => !called.includes(config.id) || selectedIds.includes(config.id));
}
