import { describe, expect, it, vi } from "vitest";
import { InboxComponent } from "./inbox.component";

function heading() {
  const header = document.createElement("div");
  header.className = "inbox-detail-header";
  const backdrop = document.createElement("div");
  backdrop.className = "inbox-detail-header-backdrop";
  const text = document.createElement("div");
  text.className = "inbox-detail-header-text";
  const subject = document.createElement("h5");
  subject.textContent = "Can Kent Ramblers help?";
  const address = document.createElement("small");
  address.textContent = "From robert@example.org";
  const button = document.createElement("button");
  text.append(subject, address);
  header.append(backdrop, text, button);
  return {header, backdrop, subject, address, button};
}

function doubleClick(instance: any, target: HTMLElement, panel: any) {
  const event = new MouseEvent("dblclick", {bubbles: true});
  Object.defineProperty(event, "target", {value: target});
  instance.maximiseConversationFromHeader(event, panel);
}

function setup(mobile = false, maximised = false) {
  const instance = Object.create(InboxComponent.prototype);
  instance.layout = {mobile};
  const panel = {maximised, toggle: vi.fn()};
  return {instance, panel, ...heading()};
}

describe("double-clicking the conversation heading", () => {
  it("maximises when the double-click lands on the empty space", () => {
    const {instance, panel, backdrop} = setup();
    doubleClick(instance, backdrop, panel);
    expect(panel.toggle).toHaveBeenCalledTimes(1);
  });

  it("leaves heading text, addresses and buttons alone so they can be selected and used", () => {
    const {instance, panel, subject, address, button} = setup();
    [subject, address, button].forEach(target => doubleClick(instance, target, panel));
    expect(panel.toggle).not.toHaveBeenCalled();
  });

  it("does nothing on mobile or when the conversation is already maximised", () => {
    const onMobile = setup(true);
    doubleClick(onMobile.instance, onMobile.backdrop, onMobile.panel);
    const maximised = setup(false, true);
    doubleClick(maximised.instance, maximised.backdrop, maximised.panel);
    expect(onMobile.panel.toggle).not.toHaveBeenCalled();
    expect(maximised.panel.toggle).not.toHaveBeenCalled();
  });
});
