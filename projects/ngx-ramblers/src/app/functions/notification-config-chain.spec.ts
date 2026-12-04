import { NotificationConfig } from "../models/mail.model";
import {
  calledNotificationConfigIds,
  notificationConfigLabel,
  selectableNotificationConfigs
} from "./notification-config-chain";

function config(id: string, text: string, nextNotificationConfigId: string | null = null): NotificationConfig {
  return {id, subject: {text}, nextNotificationConfigId} as NotificationConfig;
}

describe("notification config chain", () => {
  const warning = config("warning", "Expired Members Warning", "expiry");
  const expiry = config("expiry", "Expired Membership");
  const welcome = config("welcome", "Welcome to The Group");
  const all = [warning, expiry, welcome];

  it("lists the configurations that another one calls", () => {
    expect(calledNotificationConfigIds(all)).toEqual(["expiry"]);
  });

  it("labels a configuration with the one it calls", () => {
    expect(notificationConfigLabel(warning, all)).toBe("Expired Members Warning → Expired Membership");
    expect(notificationConfigLabel(welcome, all)).toBe("Welcome to The Group");
  });

  it("follows a longer chain and stops at a loop", () => {
    const first = config("first", "First", "second");
    const second = config("second", "Second", "third");
    const third = config("third", "Third", "first");
    expect(notificationConfigLabel(first, [first, second, third])).toBe("First → Second → Third");
  });

  it("ignores a configuration that calls itself or a missing one", () => {
    expect(notificationConfigLabel(config("self", "Self", "self"), [config("self", "Self", "self")])).toBe("Self");
    expect(notificationConfigLabel(config("lost", "Lost", "missing"), [])).toBe("Lost");
  });

  it("hides a called configuration from the choices", () => {
    expect(selectableNotificationConfigs(all, all, []).map(item => item.id)).toEqual(["warning", "welcome"]);
  });

  it("keeps a called configuration that is already selected", () => {
    expect(selectableNotificationConfigs(all, all, ["expiry"]).map(item => item.id)).toEqual(["warning", "expiry", "welcome"]);
  });
});
