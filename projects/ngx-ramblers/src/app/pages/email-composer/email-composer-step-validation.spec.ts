import {describe, expect, it, vi} from "vitest";
import {Member} from "../../models/member.model";
import {EmailComposer} from "./email-composer";
import {defaultEmailComposerState} from "../../functions/email-composer";
import {BrandingMode} from "../../models/mail.model";
import {EmailComposerStepKey, EventInclusionMode, ProgrammeEventFormat, RecipientMode} from "../../models/email-composer.model";

describe("composer step validation", () => {
  it("allows an edited programme saved with the draft even if the original events are no longer selected", () => {
    const instance = Object.create(EmailComposer.prototype);
    const state = defaultEmailComposerState();
    state.eventInclusion = EventInclusionMode.AUTO_INCLUDE;
    Object.assign(instance, {session: {state}, events: {selectedGroupEventCount: () => 0}});
    expect(instance.eventsStepErrors()).toHaveLength(1);
    state.programme = {format: ProgrammeEventFormat.LISTING, customTemplate: "", eventFormats: {}, markdown: "Reviewed programme"};
    expect(instance.eventsStepErrors()).toEqual([]);
  });
  it("blocks later steps and direct tab changes until the automatic subject is changed", () => {
    const state = defaultEmailComposerState();
    state.subject = "Automatic heading";
    const context = {
      session: {state},
      composeStepOmitted: () => false,
      eventsStepOmitted: () => false,
      templateStepValid: () => true,
      recipientsStepValid: () => true,
      subjectStartsWithCopyOf: () => false,
      subjectUnchangedFromDefault: () => state.subject === "Automatic heading",
      composeStepErrors: () => EmailComposer.prototype.composeStepErrors.call(context as unknown as EmailComposer),
      composeStepValid: () => EmailComposer.prototype.composeStepValid.call(context as unknown as EmailComposer),
      canAccessStep: (key: EmailComposerStepKey) => EmailComposer.prototype.canAccessStep.call(context as unknown as EmailComposer, key),
      stepperActiveTab: EmailComposerStepKey.COMPOSE,
      stepperRef: {value: {set: vi.fn()}},
      setActiveStepperTab: vi.fn()
    };
    const laterSteps = [EmailComposerStepKey.EVENTS, EmailComposerStepKey.REVIEW, EmailComposerStepKey.SEND];
    expect(laterSteps.map(key => context.canAccessStep(key))).toEqual([false, false, false]);
    EmailComposer.prototype.onStepperValueChange.call(context as unknown as EmailComposer, EmailComposerStepKey.SEND);
    expect(context.setActiveStepperTab).not.toHaveBeenCalled();
    expect(context.stepperRef.value.set).toHaveBeenCalledWith(EmailComposerStepKey.COMPOSE);
    state.subject = "Upcoming group activities";
    expect(laterSteps.map(key => context.canAccessStep(key))).toEqual([true, true, true]);
  });
  it("identifies each unavailable recipient and their reason", () => {
    const state = defaultEmailComposerState();
    state.recipientMode = RecipientMode.SELECTED_MEMBERS;
    state.selectedMemberIds = ["alex", "sam"];
    state.externalRecipients = [
      {email: "alex@example.com", name: "Alex", memberId: "alex"},
      {email: "sam@example.com", name: "Sam", memberId: "sam"}
    ];
    const instance = Object.create(EmailComposer.prototype);
    Object.assign(instance, {
      session: {state},
      recipientSources: {workflowRemovesRecipients: () => false, respectsBlocks: () => true, respectsDoNotEmail: () => true, respectsHeadOfficeConsent: () => true, unsubscribeReferenceListId: () => null},
      recipientResolution: {uniqueSendEntries: () => []},
      recipients: {committeeCcEmails: () => [], committeeRoleEmails: () => []},
      blockedSelectedMembers: () => [
        {member: {id: "alex", firstName: "Alex", email: "alex@example.com"}, reason: "has not given consent"},
        {member: {id: "sam", firstName: "Sam", email: "sam@example.com"}, reason: "has unsubscribed"}
      ],
      memberFullName: (member: Member) => member.firstName
    });
    expect(instance.unavailableRecipientReasons()).toEqual({
      "alex@example.com": "has not given consent",
      "sam@example.com": "has unsubscribed"
    });
    expect(instance.recipientsStepErrors()).toEqual([
      "Alex has not given consent and cannot be emailed — remove this member from the recipients to continue",
      "Sam has unsubscribed and cannot be emailed — remove this member from the recipients to continue"
    ]);
  });

  it("groups recipients blocked for the same reason into one message", () => {
    const state = defaultEmailComposerState();
    state.recipientMode = RecipientMode.SELECTED_MEMBERS;
    state.externalRecipients = [{email: "alice@example.com", name: "Alice"}];
    const instance = Object.create(EmailComposer.prototype);
    Object.assign(instance, {
      session: {state},
      recipientSources: {workflowRemovesRecipients: () => false},
      unavailableSelectedMembers: () => [
        {member: {firstName: "Alice Roberts"}, reason: "is marked Do Not Email by Head office"},
        {member: {firstName: "Alice Taylor"}, reason: "is marked Do Not Email by Head office"},
        {member: {firstName: "Alice Thomas"}, reason: "is marked Do Not Email by Head office"},
        {member: {firstName: "Bob"}, reason: "is blocked from email"}
      ],
      memberFullName: (member: Member) => member.firstName
    });
    expect(instance.recipientsStepErrors()).toEqual([
      "Alice Roberts, Alice Taylor, Alice Thomas are marked Do Not Email by Head office and cannot be emailed — remove these members from the recipients to continue",
      "Bob is blocked from email and cannot be emailed — remove this member from the recipients to continue"
    ]);
  });

  it("lets a member without Head office marketing consent be emailed when picked by name, but not when they came from an audience", () => {
    const jo = {id: "jo", firstName: "Jo", email: "jo@example.com", emailMarketingConsent: false} as Member;
    const errorsFor = (external: object) => {
      const state = {...defaultEmailComposerState(), brandingMode: BrandingMode.BRANDED, recipientMode: RecipientMode.SELECTED_MEMBERS, externalRecipients: [external]};
      const instance = Object.create(EmailComposer.prototype);
      Object.assign(instance, {
        session: {state},
        recipientSources: {
          workflowRemovesRecipients: () => false, respectsBlocks: () => false, respectsDoNotEmail: () => true, respectsHeadOfficeConsent: () => true, unsubscribeReferenceListId: () => null,
          sendRules: () => ({respectEmailBlocks: false, respectDoNotEmail: true, respectHeadOfficeConsent: true, referenceListId: null})
        },
        recipientResolution: {uniqueSendEntries: () => [{name: "Jo", member: jo, external}], uniqueEntriesFrom: () => [], unbrandedListsAllowed: () => true},
        recipients: {committeeCcEmails: () => [], committeeRoleEmails: () => []},
        templateStepValid: () => true, eventsStepOmitted: () => false, composeStepOmitted: () => false
      });
      return instance.recipientsStepErrors();
    };
    expect(errorsFor({email: "jo@example.com", name: "Jo", memberId: "jo"})).toEqual([]);
    expect(errorsFor({email: "jo@example.com", name: "Jo", memberId: "jo", fromBulkAudience: true})).toEqual([
      "Jo has not given Head office marketing consent and cannot be emailed — remove this member from the recipients to continue"
    ]);
  });

  describe("committee member marked Do Not Email", () => {
    const alex = {id: "alex", firstName: "Alex", email: "alex@example.com", doNotEmail: true} as Member;

    function composerFor(brandingMode: BrandingMode, to: object[], cc: object[] = [], bcc: object[] = []) {
      const state = {...defaultEmailComposerState(), brandingMode, recipientMode: RecipientMode.SELECTED_MEMBERS, externalRecipients: to, ccRecipients: cc, bccRecipients: bcc};
      const instance = Object.create(EmailComposer.prototype);
      const entriesFor = (list: {email: string}[]) => list.map(external => ({name: "Alex", member: alex, external}));
      Object.assign(instance, {
        session: {state},
        recipientSources: {
          workflowRemovesRecipients: () => false, respectsBlocks: () => false, respectsDoNotEmail: () => true, respectsHeadOfficeConsent: () => true, unsubscribeReferenceListId: () => null,
          sendRules: () => ({respectEmailBlocks: false, respectDoNotEmail: true, respectHeadOfficeConsent: true, referenceListId: null})
        },
        recipientResolution: {uniqueSendEntries: () => entriesFor(state.externalRecipients as {email: string}[]), uniqueEntriesFrom: entriesFor, unbrandedListsAllowed: () => true},
        recipients: {committeeCcEmails: () => ["alex@example.com", "footpaths@example.com"], committeeRoleEmails: () => ["footpaths@example.com"]},
        templateStepValid: () => true, eventsStepOmitted: () => false, composeStepOmitted: () => false
      });
      return instance;
    }

    const chosen = {email: "alex@example.com", name: "Alex", memberId: "alex"};

    it.each([BrandingMode.BRANDED, BrandingMode.UNBRANDED])("blocks the next step until they are removed in %s mode", brandingMode => {
      const instance = composerFor(brandingMode, [chosen]);
      expect(instance.recipientsStepErrors()).toEqual(["Alex is marked Do Not Email by Head office and cannot be emailed — remove this member from the recipients to continue"]);
      expect(instance.canAccessStep(EmailComposerStepKey.COMPOSE)).toBe(false);
      instance.session.state.externalRecipients = [{email: "sam@elsewhere.example", name: "Sam"}];
      instance.recipientResolution.uniqueSendEntries = () => [];
      expect(instance.canAccessStep(EmailComposerStepKey.COMPOSE)).toBe(true);
    });

    it("marks the chip when it uses their role address", () => {
      const instance = composerFor(BrandingMode.BRANDED, [{...chosen, email: "footpaths@example.com"}]);
      expect(Object.keys(instance.unavailableRecipientReasons())).toEqual(["alex@example.com", "footpaths@example.com"]);
    });

    it("blocks them on Cc", () => {
      const instance = composerFor(BrandingMode.BRANDED, [], [chosen]);
      expect(instance.canAccessStep(EmailComposerStepKey.COMPOSE)).toBe(false);
      expect(Object.keys(instance.unavailableRecipientReasons())).toEqual(["alex@example.com"]);
    });

    it("blocks their address pasted into Bcc, as it would on To", () => {
      const instance = composerFor(BrandingMode.BRANDED, [], [], [{email: "alex.personal@example.com", exactAddress: true}]);
      expect(instance.canAccessStep(EmailComposerStepKey.COMPOSE)).toBe(false);
      expect(Object.keys(instance.unavailableRecipientReasons()).sort()).toEqual(["alex.personal@example.com", "alex@example.com"]);
    });

    it("marks both chips when the same person is on To by role address and on Bcc by their own", () => {
      const instance = composerFor(BrandingMode.BRANDED, [{...chosen, email: "footpaths@example.com"}], [], [{email: "alex.personal@example.com", exactAddress: true}]);
      expect(instance.recipientsStepErrors()).toHaveLength(1);
      expect(Object.keys(instance.unavailableRecipientReasons()).sort()).toEqual(["alex.personal@example.com", "alex@example.com", "footpaths@example.com"]);
    });

    it("blocks a lapsed committee member typed by their own address, but not their role inbox", () => {
      const lapsed = {id: "alex", firstName: "Alex", email: "alex@example.com", teamEmailsIgnoredReason: "Membership lapsed"} as Member;
      const instance = composerFor(BrandingMode.BRANDED, [{email: "alex@example.com", exactAddress: true}]);
      instance.recipientResolution.uniqueSendEntries = () => [{name: "Alex", member: lapsed, external: {email: "alex@example.com", exactAddress: true}}];
      expect(Object.keys(instance.unavailableRecipientReasons())).toEqual(["alex@example.com"]);
      instance.recipientResolution.uniqueSendEntries = () => [{name: "Alex", member: lapsed, external: {email: "footpaths@example.com", exactAddress: true}}];
      expect(instance.unavailableRecipientReasons()).toEqual({});
    });

    it("leaves role inboxes and unbranded typed addresses alone", () => {
      expect(composerFor(BrandingMode.BRANDED, [{email: "footpaths@example.com", committeeRoleType: "footpaths"}]).recipientsStepErrors()).toEqual([]);
      expect(composerFor(BrandingMode.UNBRANDED, [{email: "alex@example.com", exactAddress: true}]).recipientsStepErrors()).toEqual([]);
    });
  });

  it("does not treat Bcc-only as a valid recipient step", () => {
    const state = defaultEmailComposerState();
    state.recipientMode = RecipientMode.SELECTED_MEMBERS;
    state.selectedMemberIds = [];
    state.externalRecipients = [];
    state.bccRecipients = [
      {email: "membership@group.example.org.uk", name: "Membership Co-ordinator", memberId: "tim"}
    ];
    const instance = Object.create(EmailComposer.prototype);
    Object.assign(instance, {
      session: {state},
      recipientSources: {
        workflowRemovesRecipients: () => false,
        nonEmptyLists: () => []
      },
      unavailableSelectedMembers: () => [],
      memberFullName: (member: Member) => member.firstName
    });
    expect(instance.recipientsStepErrors()).toEqual(["Add at least one To recipient"]);
    expect(instance.recipientsStepValid()).toBe(false);
  });
});
