import {describe, expect, it, vi} from "vitest";
import {RecipientFieldComponent} from "./recipient-field";
import {ComposerExternalRecipient} from "../../../models/email-composer.model";

describe("recipient chip identity", () => {
  it("keeps member qualification when a role address replaces their personal address", () => {
    const member = {id: "member-one", email: "alex@example.com"};
    const instance = Object.create(RecipientFieldComponent.prototype);
    Object.assign(instance, {
      qualifierByEmail: new Map(),
      memberById: new Map([[member.id, member]]),
      memberByEmail: new Map([[member.email, member]]),
      committeeAddresses: [],
      expandableSet: () => false,
      qualifierForMember: vi.fn(() => "with Head Office consent")
    });
    const recipient: ComposerExternalRecipient = {email: "chair@group.example.org.uk", memberId: member.id, name: "Alex Reed", saveForReuse: false};
    expect(instance.chipQualifier(recipient)).toBe("with Head Office consent");
    expect(instance.qualifierForMember).toHaveBeenCalledWith(member);
    expect(instance.chipQualifier({...recipient, memberId: null})).toBe("external");
  });

  it("shows the committee role on a member chip when the typeahead supplied one", () => {
    const member = {id: "member-one", email: "alex.reed@example.com"};
    const instance = Object.create(RecipientFieldComponent.prototype);
    Object.assign(instance, {
      qualifierByEmail: new Map(),
      memberById: new Map([[member.id, member]]),
      memberByEmail: new Map([[member.email, member]]),
      committeeAddresses: [],
      expandableSet: () => false,
      qualifierForMember: vi.fn(() => "with Head Office consent")
    });
    expect(instance.chipQualifier({
      email: member.email,
      memberId: member.id,
      name: "Alex Reed",
      committeeRoleLabel: "Treasurer",
      saveForReuse: false
    })).toBe("Treasurer");
  });

  it("locks name and email for members, lists and roles, and allows edits for typed-in addresses", () => {
    const member = {id: "member-one", email: "alex.reed@example.com"};
    const instance = Object.create(RecipientFieldComponent.prototype);
    Object.assign(instance, {
      pending: null,
      memberById: new Map([[member.id, member]]),
      memberByEmail: new Map([[member.email, member]]),
      memberFor: (recipient: ComposerExternalRecipient) => recipient.memberId ? member : null
    });
    expect(instance.canEditRecipientAddress({email: member.email, memberId: member.id, name: "Alex Reed"})).toBe(false);
    expect(instance.canEditRecipientAddress({email: "committee@group.example.org.uk", listId: 12, name: "Committee"})).toBe(false);
    expect(instance.canEditRecipientAddress({email: "chair@group.example.org.uk", committeeRoleType: "chair", name: "Chair"})).toBe(false);
    expect(instance.canEditRecipientAddress({email: "guest@example.com", name: "Guest"})).toBe(true);
    instance.pending = {field: "to", name: "New", email: "", saveForReuse: true};
    expect(instance.canEditRecipientAddress({email: "", name: "New"})).toBe(true);
  });
});


describe("recipient set expansion warning", () => {
  it("emits the large-set warning without adding an error below the field", () => {
    const instance = Object.create(RecipientFieldComponent.prototype);
    const warning = {emit: vi.fn()};
    Object.assign(instance, {
      warning,
      error: {to: null},
      setCanExpand: () => false,
      expandableSet: () => true
    });
    instance.onChipClick("to", {name: "Recent members", listCount: 3500}, 0);
    expect(warning.emit).toHaveBeenCalledWith("Recent members has 3500 people, too many to list one by one. Choose a smaller mailing list or member filter to remove individuals.");
    expect(instance.error.to).toBeNull();
  });
});

describe("pasting into a recipient field", () => {
  function pasteEvent(text: string) {
    return {clipboardData: {getData: () => text}, preventDefault: vi.fn()} as unknown as ClipboardEvent;
  }

  function fieldInstance() {
    const instance = Object.create(RecipientFieldComponent.prototype);
    Object.assign(instance, {draft: {to: ""}, nameDirectory: () => [], add: vi.fn()});
    return instance;
  }

  it("lets a pasted name through as typing so the member search runs", () => {
    const instance = fieldInstance();
    const event = pasteEvent("Alex Reed");
    instance.onPaste("to", event);
    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(instance.add).not.toHaveBeenCalled();
  });

  it("adds pasted email addresses straight away", () => {
    const instance = fieldInstance();
    const event = pasteEvent("Alex Reed <alex.reed@example.com>, sam@example.com");
    instance.onPaste("to", event);
    expect(event.preventDefault).toHaveBeenCalled();
    expect(instance.add).toHaveBeenCalledWith("to");
  });
});
