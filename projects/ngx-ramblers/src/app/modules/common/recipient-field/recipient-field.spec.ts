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

describe("adding several addresses at once", () => {
  function added(text: string): ComposerExternalRecipient[] {
    const instance = Object.create(RecipientFieldComponent.prototype);
    const emitted: ComposerExternalRecipient[][] = [];
    Object.assign(instance, {
      draft: {to: text}, knownOnly: false, nameDirectory: () => [],
      valueFor: () => [], entryFor: (item: {email: string; name?: string}) => ({email: item.email, name: item.name}),
      emit: (_field: string, value: ComposerExternalRecipient[]) => emitted.push(value), setError: () => undefined
    });
    instance.add("to");
    return emitted[0];
  }

  it("treats a pasted list of addresses as a bulk add, so marketing consent still applies", () => {
    expect(added("alex.reed@example.com, sam@example.com").map(recipient => recipient.fromBulkAudience)).toEqual([true, true]);
  });

  it("treats a single address as added by name", () => {
    expect(added("alex.reed@example.com")[0].fromBulkAudience).toBeUndefined();
  });
});

describe("choosing someone marked Do Not Email", () => {
  it("adds them as a chip so the composer can block the step", () => {
    const instance = Object.create(RecipientFieldComponent.prototype);
    const chosen: ComposerExternalRecipient = {email: "alex.reed@example.com", name: "Alex Reed", memberId: "alex"};
    const problem = {emit: vi.fn(), observed: true};
    Object.assign(instance, {
      to: [], cc: [], bcc: [], savedRecipients: [], cachedMemberEntries: [], searchedMemberEntries: [],
      draft: {to: "alex"}, error: {to: null, cc: null, bcc: null}, problem, respectDoNotEmail: true,
      memberFor: () => ({doNotEmail: true}), toChange: {emit: vi.fn()},
      changeDetector: {markForCheck: vi.fn()}, fitSuggestionsToViewport: vi.fn()
    });
    instance.chooseSuggestion("to", chosen);
    expect(instance.to.map((recipient: ComposerExternalRecipient) => recipient.memberId)).toEqual(["alex"]);
    expect(problem.emit).not.toHaveBeenCalled();
  });

  it("passes a problem up to the composer and clears it on the next keystroke", () => {
    const instance = Object.create(RecipientFieldComponent.prototype);
    const problem = {emit: vi.fn(), observed: true};
    Object.assign(instance, {error: {to: null, cc: null, bcc: null}, problem, draft: {to: ""}, refreshVisibleSuggestions: vi.fn(), fitSuggestionsToViewport: vi.fn(), nameDirectory: () => []});
    instance.add("to");
    expect(problem.emit).toHaveBeenLastCalledWith("Enter an email address");
    instance.onDraftChange("to", "a");
    expect(problem.emit).toHaveBeenLastCalledWith(null);
  });
});

describe("suggestions from the member search", () => {
  const roleHolder: ComposerExternalRecipient = {email: "alex.reed@example.com", name: "Alex Reed", memberId: "alex", committeeRoleLabel: "Footpaths"};
  const searchedHolder: ComposerExternalRecipient = {email: "alex.reed@example.com", name: "Alex Reed", memberId: "alex"};
  const searchedMember: ComposerExternalRecipient = {email: "alex.blake@example.com", name: "Alex Blake", memberId: "blake"};

  function suggestionsFor(cachedMemberEntries: ComposerExternalRecipient[], searchedMemberEntries: ComposerExternalRecipient[], respectDoNotEmail = false, overrides = {}) {
    const instance = Object.create(RecipientFieldComponent.prototype);
    Object.assign(instance, {
      activeField: "to",
      draft: {to: "alex"},
      to: [],
      cc: [],
      bcc: [],
      savedRecipients: [],
      committeeAddresses: [],
      memberSearch: vi.fn(),
      respectDoNotEmail,
      memberFor: () => ({doNotEmail: true}),
      cachedMemberEntries,
      searchedMemberEntries,
      ...overrides
    });
    instance.refreshVisibleSuggestions();
    return instance;
  }

  it("lists a committee member once, with their role", () => {
    expect(suggestionsFor([roleHolder], [searchedHolder, searchedMember]).visibleMemberSuggestions).toEqual([roleHolder, searchedMember]);
  });

  it("lists a committee member marked Do Not Email once", () => {
    expect(suggestionsFor([roleHolder], [searchedHolder], true).visibleDoNotEmailSuggestions).toEqual([roleHolder]);
  });

  it("shows the role of a committee member whose record has not been loaded", () => {
    const roleAddress: ComposerExternalRecipient = {email: "footpaths@example.com", name: "Footpaths", memberId: "alex", committeeRoleType: "footpaths"};
    expect(suggestionsFor([], [searchedHolder, searchedMember], false, {committeeAddresses: [roleAddress]}).visibleMemberSuggestions)
      .toEqual([{...searchedHolder, committeeRoleLabel: "Footpaths"}, searchedMember]);
  });

  it("finds a committee role by typing the role", () => {
    const roleAddress: ComposerExternalRecipient = {email: "footpaths@example.com", name: "Footpaths", committeeRoleType: "footpaths"};
    expect(suggestionsFor([roleAddress], [], false, {draft: {to: "footp"}}).visibleMemberSuggestions).toEqual([roleAddress]);
  });

  it("finds a committee member by typing their role", () => {
    expect(suggestionsFor([roleHolder], [], false, {draft: {to: "footp"}}).visibleMemberSuggestions).toEqual([roleHolder]);
  });

  it("keeps two members who share a name", () => {
    const namesake = {...searchedHolder, email: "other.alex@example.com", memberId: "other"};
    expect(suggestionsFor([roleHolder], [searchedHolder, namesake]).visibleMemberSuggestions).toEqual([roleHolder, namesake]);
  });
});
