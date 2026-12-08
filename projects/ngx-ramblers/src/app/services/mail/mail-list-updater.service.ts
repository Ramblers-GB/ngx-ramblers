import { inject, Injectable } from "@angular/core";
import { applyAutoSubscribeDefaults, initialiseSubscriptionsFromLists, mailContextFrom, marketingConsentBlocksSubscribeToList, setSelectionSubscription, setSubscription, subscriptionFor, unsubscribeFromAllLists } from "../../functions/mail-subscription-defaults";
import { MemberApplyMailContext } from "../../models/member-bulk-apply.model";
import { fullyUnsubscribedAt, listUnsubscribedAt, memberSubscribedToAnyList, memberSubscribedToList } from "../../functions/member-send-eligibility";
import { HttpClient } from "@angular/common/http";
import { NgxLoggerLevel } from "ngx-logger";
import { firstValueFrom } from "rxjs";
import { Member } from "../../models/member.model";
import { ApiResponse } from "../../models/api-response.model";
import { downloadBlob } from "../../functions/file-download";
import {
  APPLIED_OUTCOMES,
  ListSubscriptionChangeCount,
  ListSubscriptionExportRequest,
  ListSubscriptionImportSummary,
  ListSubscriptionOutcome,
  ListSubscriptionParseResponse,
  ListSubscriptionResult,
  ListSubscriptionRow,
  RetrospectiveApplyChange,
  RetrospectiveApplyPreview,
  SUBSCRIBED_NO,
  SUBSCRIBED_YES
} from "../../models/mail-list-subscription.model";
import { CommonDataService } from "../common-data-service";
import { DateUtilsService } from "../date-utils.service";
import { LoggerFactory } from "../logger-factory.service";
import { AlertInstance } from "../notifier.service";
import { StringUtilsService } from "../string-utils.service";
import {
  Contact,
  ContactCreatedResponse,
  ContactIdToListId,
  ContactsAddOrRemoveRequest,
  ContactsListResponse,
  ContactToMember,
  CreateContactRequest,
  CreateContactRequestWithAttributes,
  CreateContactRequestWithObjectAttributes,
  LIST_MEMBER_SELECTIONS,
  ListInfo,
  ListSetting,
  MailListAudit,
  MailMessagingConfig,
  MailSubscription,
  NumberOrString,
  StatusMappedResponseSingleInput
} from "../../models/mail.model";
import { MailService } from "./mail.service";
import { MemberService } from "../member/member.service";
import { groupBy } from "es-toolkit/compat";
import { isNumber } from "es-toolkit/compat";
import { booleanOf } from "../../functions/strings";
import { map } from "es-toolkit/compat";
import { values } from "es-toolkit/compat";
import { MailProviderStats } from "../../models/system.model";
import { MailListAuditService } from "./mail-list-audit.service";
import { AuditStatus } from "../../models/audit.model";
import { omit } from "es-toolkit/compat";
import { first } from "es-toolkit/compat";
import { MailMessagingService } from "./mail-messaging.service";
import { BroadcastService } from "../broadcast-service";
import { NamedEvent, NamedEventType } from "../../models/broadcast.model";
import { MessageType, ProgressResponse } from "../../models/websocket.model";
import { WebSocketClientService } from "../websockets/websocket-client.service";
import { EmailComposerAudienceService } from "../email-composer/email-composer-audience.service";
import { Subscription } from "rxjs";


const AFFIRMATIVE_VALUES = ["yes", "y", "true", "1", "subscribed"];
const NEGATIVE_VALUES = ["no", "n", "false", "0", "unsubscribed"];
const BREVO_ALREADY_IN_SYNC = "Brevo contacts already in sync, no changes needed";

@Injectable({
  providedIn: "root"
})
export class MailListUpdaterService {
  private readonly SUBSCRIPTIONS_URL = "api/mail/lists/subscriptions";
  private http: HttpClient = inject(HttpClient);
  private commonDataService: CommonDataService = inject(CommonDataService);
  private dateUtils: DateUtilsService = inject(DateUtilsService);
  private performUpdates = true;
  public pendingMailListAudits: MailListAudit[] = [];
  public mailMessagingConfig: MailMessagingConfig;
  public mailMessagingService: MailMessagingService = inject(MailMessagingService);
  private mailService: MailService = inject(MailService);
  private memberService: MemberService = inject(MemberService);
  private broadcastService: BroadcastService<any> = inject(BroadcastService);
  private mailListAuditService: MailListAuditService = inject(MailListAuditService);
  private stringUtils: StringUtilsService = inject(StringUtilsService);
  private webSocketClientService = inject(WebSocketClientService);
  private emailComposerAudienceService = inject(EmailComposerAudienceService);
  loggerFactory: LoggerFactory = inject(LoggerFactory);
  private logger = this.loggerFactory.createLogger("MailListUpdaterService", NgxLoggerLevel.ERROR);


  constructor() {
    this.mailMessagingService.events().subscribe(mailMessagingConfig => {
      this.mailMessagingConfig = mailMessagingConfig;
    });
  }

  async updateMailLists(notify: AlertInstance, members: Member[]): Promise<string> {
    notify.setBusy();
    this.pendingMailListAudits = [];
    this.logger.info("updateMailLists:members:", members);
    if (this.mailMessagingConfig?.mailConfig?.allowSendCampaign) {
      await this.bringSelectionListsUpToDate(notify, members);
      const membersRequiringSync: Member[] = members.filter(member => this.memberRequiresBrevoSync(member));
      this.logger.info("updateMailLists:", this.stringUtils.pluraliseWithCount(membersRequiringSync.length, "member"), "with changed local data; reconciling Brevo against the NGX database");
      notify.progress({
        title: "Brevo updates",
        message: `Querying Brevo contacts (${this.stringUtils.pluraliseWithCount(members.length, "local member")} to reconcile)`
      }, true);
      const contactsListResponse: ContactsListResponse = await this.mailService.queryContacts();
      const contactsToMembers: ContactToMember[] = contactsListResponse.contacts.map((contact) => {
        const member: Member = members.find((member) => this.matchMemberToContact(member, contact));
        return {
          contact,
          member,
          memberUpdateRequired: this.updateMemberWithContactIdentifiersRequired({contact, member}),
          listIdsToRemoveFromContact: this.listIdsToRemoveFromContact({contact, member})
        };
      });
      notify.progress({
        title: "Brevo updates",
        message: `Matched ${this.stringUtils.pluraliseWithCount(contactsListResponse.contacts?.length || 0, "Brevo contact")} to local members`
      }, true);
      this.logger.info("contactsListResponse", contactsListResponse, "contactsToMembers:", contactsToMembers);
      const createAllRequests: Member[] = contactsToMembers.filter(item => item.memberUpdateRequired).map((contactToMember) => {
        this.prepareUpdateOfMemberWithContactIdentifiers(contactToMember);
        return contactToMember.member;
      });
      if (createAllRequests.length > 0) {
        notify.progress({
          title: "Brevo updates",
          message: `Saving Brevo ids on ${this.stringUtils.pluraliseWithCount(createAllRequests.length, "local member")}`
        }, true);
      }
      const updatedMemberResponse = createAllRequests.length > 0 ? await this.memberService.createOrUpdateAll(createAllRequests) : [];
      this.logger.info("updatedMemberResponse fields from contact details", this.stringUtils.pluraliseWithCount(updatedMemberResponse.length, "member"), updatedMemberResponse);
      const existingMemberIds = contactsToMembers.filter(item => item.member).map(item => item.member.id);
      const createContactRequests: CreateContactRequest[] = members
        .filter(member => !existingMemberIds.includes(member.id) && this.brevoEligibleForAnyList(member))
        .map((member: Member) => this.toCreateContactRequest(member));
      this.logger.info("prepared", this.stringUtils.pluraliseWithCount(createContactRequests.length, "create contact request"), createContactRequests);

      const matchedMembers: Member[] = Array.from(new Set(contactsToMembers.filter(item => item.member).map(item => item.member)));
      const failedEmailChangeMembers: Member[] = this.performUpdates ? await this.processContactEmailChanges(matchedMembers, notify) : [];

      const updateContactRequests: CreateContactRequestWithObjectAttributes[] = contactsToMembers
        .filter((contactToMember: ContactToMember) => contactToMember.member && this.brevoEligibleForAnyList(contactToMember.member) && this.memberToContactMismatch(contactToMember))
        .map((contactToMember: ContactToMember) => this.toCreateContactRequestWithObjectAttributes(contactToMember.member));
      this.logger.info("prepared", this.stringUtils.pluraliseWithCount(updateContactRequests.length, "update contact request"), updateContactRequests);

      const deleteContactIds: NumberOrString[] = contactsToMembers
        .filter((contactToMember: ContactToMember) => (contactToMember.member && !this.brevoEligibleForAnyList(contactToMember.member)) || !contactToMember.member)
        .map((contactToMember: ContactToMember) => {
          this.logger.info("preparing to delete contact", contactToMember.contact);
          return this.toNumberOrString(contactToMember.contact);
        });
      this.logger.info("prepared", this.stringUtils.pluraliseWithCount(deleteContactIds.length, "delete contact id"), deleteContactIds, "contacts:", contactsToMembers.filter(contactsToMember => deleteContactIds.includes(contactsToMember.contact.id)));

      const contactRemoveFromListRequest = groupBy(contactsToMembers.filter((contactToMember: ContactToMember) => (contactToMember.listIdsToRemoveFromContact.length > 0))
        .map((contactToMember: ContactToMember) => contactToMember.listIdsToRemoveFromContact.map(listId => ({
          contactId: contactToMember.contact.id, listId
        }))).flat(2), "listId");
      this.logger.info("contactRemoveFromListRequest", contactRemoveFromListRequest);
      const contactRemoveRequests: ContactsAddOrRemoveRequest[] = map(contactRemoveFromListRequest, ((contactIdToListIds: ContactIdToListId[]) => ({
        ids: contactIdToListIds.map(contactIdToListId => contactIdToListId.contactId),
        listId: contactIdToListIds[0].listId
      })));
      this.logger.info("contactRemoveRequests", contactRemoveRequests);
      this.logger.info("prepared", this.stringUtils.pluraliseWithCount(contactRemoveRequests.length, "contact remove from list request"), contactRemoveRequests);
      const pendingChanges = createAllRequests.length + createContactRequests.length + updateContactRequests.length + deleteContactIds.length + contactRemoveRequests.length;
      if (pendingChanges === 0) {
        this.logger.info("updateMailLists: Brevo already matches the NGX database - no changes to apply");
        notify.success({title: "Brevo updates", message: BREVO_ALREADY_IN_SYNC});
        notify.clearBusy();
        return BREVO_ALREADY_IN_SYNC;
      } else {
        notify.progress({
          title: "Brevo updates",
          message: this.brevoPendingChangesSummary(createContactRequests.length, updateContactRequests.length, deleteContactIds.length, contactRemoveRequests.length)
        }, true);
        if (this.performUpdates) {
          await this.processCreateContactRequests(createContactRequests, members, notify);
          await this.processDeleteContactsRequests(deleteContactIds, members, notify);
          await this.processUpdateContactRequests(updateContactRequests, notify);
          await this.processContactRemoveRequests(contactRemoveRequests, notify);
          await this.processMailListAuditing(notify);
          await this.stampBrevoSyncStateFor(membersRequiringSync.filter(member => !failedEmailChangeMembers.includes(member)), notify);
        } else {
          this.logger.info("Not performing updates as performUpdates is false");
        }
        const summary = this.brevoSyncCompleteSummary(createContactRequests.length, updateContactRequests.length, deleteContactIds.length, contactRemoveRequests.length, this.performUpdates);
        notify.success({title: "Brevo updates", message: summary});
        notify.clearBusy();
        return summary;
      }
    } else {
      this.notifyIntegrationNotEnabled(notify);
      return "";
    }
  }

  private brevoPendingChangesSummary(createCount: number, updateCount: number, deleteCount: number, removeFromListCount: number): string {
    const parts = [
      createCount > 0 ? `${createCount} to create` : null,
      updateCount > 0 ? `${updateCount} to update` : null,
      deleteCount > 0 ? `${deleteCount} to delete` : null,
      removeFromListCount > 0 ? `${removeFromListCount} list ${removeFromListCount === 1 ? "removal" : "removals"}` : null
    ].filter(Boolean);
    return parts.length > 0
      ? `Applying changes: ${parts.join(", ")}`
      : "Applying Brevo contact and list changes";
  }

  private brevoSyncCompleteSummary(createCount: number, updateCount: number, deleteCount: number, removeFromListCount: number, performUpdates: boolean): string {
    const parts = [
      createCount > 0 ? `${createCount} created` : null,
      updateCount > 0 ? `${updateCount} updated` : null,
      deleteCount > 0 ? `${deleteCount} deleted` : null,
      removeFromListCount > 0 ? `${removeFromListCount} list ${removeFromListCount === 1 ? "removal" : "removals"}` : null
    ].filter(Boolean);
    if (!performUpdates) {
      return "Brevo synchronisation complete (updates skipped as performUpdates is false)";
    } else if (parts.length > 0) {
      return `Brevo synchronisation complete: ${parts.join(", ")}`;
    } else {
      return "Brevo synchronisation complete";
    }
  }

  private async processMailListAuditing(notify: AlertInstance) {
    if (this.pendingMailListAudits.length > 0) {
      notify.progress({title: "Brevo updates", message: `Saving ${this.stringUtils.pluraliseWithCount(this.pendingMailListAudits.length, "email list audit record")}`}, true);
    }
    this.logger.info("saving", this.pendingMailListAudits.length, "pendingMailListAudits:", this.pendingMailListAudits);
    const response = await this.mailListAuditService.createOrUpdateAll(this.pendingMailListAudits);
    this.logger.info("saved", response?.length, "pendingMailListAudits:", response);
  }

  public respectHeadOfficeConsent(): boolean {
    return booleanOf(this.mailMessagingConfig?.mailConfig?.respectHeadOfficeConsent, true);
  }

  public brevoConsentWithheld(member: Member): boolean {
    return this.respectHeadOfficeConsent() && !booleanOf(member?.emailMarketingConsent);
  }

  private brevoEligibleListIds(member: Member): number[] {
    return this.subscribedListIds(member);
  }

  private brevoEligibleForAnyList(member: Member): boolean {
    return this.memberSubscribedToAnyList(member);
  }

  public brevoContactSignature(member: Member): string {
    const memberMergeFields = this.mailMessagingService.toMemberMergeVariables(member);
    const subscribedListIds = [...this.brevoEligibleListIds(member)].sort((left, right) => left - right);
    return JSON.stringify({
      mailEmail: this.cleanEmail(member?.mail?.email),
      email: this.cleanEmail(member?.email),
      firstName: member?.firstName ?? "",
      lastName: member?.lastName ?? "",
      memberNumber: memberMergeFields.MEMBER_NUM ?? "",
      memberExpiry: memberMergeFields.MEMBER_EXP ?? "",
      userName: memberMergeFields.USERNAME ?? "",
      consentWithheld: this.brevoConsentWithheld(member),
      subscribedListIds
    });
  }

  public memberRequiresBrevoSync(member: Member): boolean {
    return this.brevoContactSignature(member) !== member?.mail?.lastSyncedSignature;
  }

  private stampBrevoSyncState(member: Member): void {
    if (!member?.mail) {
      return;
    }
    member.mail.lastSyncedSignature = this.brevoContactSignature(member);
    member.mail.lastSyncedListIds = [...this.brevoEligibleListIds(member)].sort((left, right) => left - right);
  }

  private async stampBrevoSyncStateFor(members: Member[], notify: AlertInstance): Promise<void> {
    if (members.length === 0) {
      return;
    }
    notify.progress({title: "Brevo updates", message: `Recording Brevo sync on ${this.stringUtils.pluraliseWithCount(members.length, "member")}`}, true);
    members.forEach(member => this.stampBrevoSyncState(member));
    const response = await this.memberService.createOrUpdateAll(members);
    this.logger.info("stamped Brevo sync signature on", this.stringUtils.pluraliseWithCount(members.length, "member"), response?.length, "members");
  }

  private buildListRemovalRequests(members: Member[]): ContactsAddOrRemoveRequest[] {
    const removals: ContactIdToListId[] = members
      .filter(member => isNumber(member?.mail?.id))
      .flatMap(member => {
        const eligibleListIds = this.brevoEligibleListIds(member);
        const previouslySyncedListIds = member.mail.lastSyncedListIds ?? [];
        return previouslySyncedListIds
          .filter(listId => !eligibleListIds.includes(listId))
          .map(listId => ({contactId: member.mail.id, listId}));
      });
    return values(groupBy(removals, (removal: ContactIdToListId) => removal.listId))
      .map((group: ContactIdToListId[]) => ({listId: group[0].listId, ids: group.map(removal => removal.contactId)}));
  }

  async syncChangedMembersToBrevo(notify: AlertInstance, members: Member[]): Promise<void> {
    if (!this.mailMessagingConfig?.mailConfig?.allowSendCampaign) {
      return;
    }
    this.pendingMailListAudits = [];
    const changedMembers: Member[] = members.filter(member => this.memberRequiresBrevoSync(member));
    if (changedMembers.length === 0) {
      this.logger.info("syncChangedMembersToBrevo: no members require Brevo sync");
      return;
    }
    notify.success({title: "Brevo updates", message: `Synchronising ${this.stringUtils.pluraliseWithCount(changedMembers.length, "member")} with Brevo`}, true);
    if (this.performUpdates) {
      const failedEmailChangeMembers: Member[] = await this.processContactEmailChanges(changedMembers, notify);
      const createContactRequests: CreateContactRequest[] = changedMembers
        .filter(member => !isNumber(member?.mail?.id) && this.brevoEligibleForAnyList(member))
        .map(member => this.toCreateContactRequest(member));
      const updateContactRequests: CreateContactRequestWithObjectAttributes[] = changedMembers
        .filter(member => isNumber(member?.mail?.id) && this.brevoEligibleForAnyList(member))
        .map(member => this.toCreateContactRequestWithObjectAttributes(member));
      const deletableMembers: Member[] = changedMembers
        .filter(member => isNumber(member?.mail?.id) && !this.brevoEligibleForAnyList(member));
      const deleteContactIds: NumberOrString[] = deletableMembers.map(member => member.mail.id);
      const contactRemoveRequests: ContactsAddOrRemoveRequest[] = this.buildListRemovalRequests(
        changedMembers.filter(member => !deletableMembers.includes(member)));
      await this.processCreateContactRequests(createContactRequests, members, notify);
      await this.processUpdateContactRequests(updateContactRequests, notify);
      await this.processDeleteContactsRequests(deleteContactIds, members, notify);
      await this.processContactRemoveRequests(contactRemoveRequests, notify);
      await this.processMailListAuditing(notify);
      await this.stampBrevoSyncStateFor(changedMembers.filter(member => !failedEmailChangeMembers.includes(member)), notify);
    }
    notify.success({title: "Brevo updates", message: "Member Brevo sync complete"});
    notify.clearBusy();
    this.broadcastService.broadcast(NamedEvent.withData(NamedEventType.MAIL_SUBSCRIPTION_CHANGED, changedMembers));
  }

  private async processContactEmailChanges(changedMembers: Member[], notify: AlertInstance): Promise<Member[]> {
    const emailChangedMembers: Member[] = changedMembers.filter(member => isNumber(member?.mail?.id)
      && this.brevoEligibleForAnyList(member)
      && !!member?.email
      && this.cleanEmail(member.mail.email) !== this.cleanEmail(member.email));
    if (emailChangedMembers.length === 0) {
      return [];
    }
    notify.success({title: "Brevo updates", message: `Updating email address for ${this.stringUtils.pluraliseWithCount(emailChangedMembers.length, "changed contact")}`}, true);
    const failedMembers: Member[] = [];
    await emailChangedMembers.reduce<Promise<void>>(async (previous, member) => {
      await previous;
      const previousEmail = this.cleanEmail(member.mail.email) ?? "(not previously recorded)";
      const newEmail = this.cleanEmail(member.email);
      try {
        await this.mailService.updateContact({id: member.mail.id, email: newEmail, extId: member.id, attributes: this.toCreateContactRequestWithObjectAttributes(member).attributes});
        member.mail.email = newEmail;
        this.pendingMailListAudits.push(this.mailListAuditService.createMailListAudit(
          `Contact email updated in Brevo from ${previousEmail} to ${newEmail}`, AuditStatus.info, member.id, first(this.subscribedListIds(member))));
      } catch (error) {
        failedMembers.push(member);
        this.logger.warn("updateContactEmail failed for contact", member.mail.id, "from", previousEmail, "to", newEmail, error);
        notify.warning({
          title: "Brevo updates",
          message: `The email address change from ${previousEmail} to ${newEmail} could not be applied in Brevo - it will be retried on the next save`
        });
        this.pendingMailListAudits.push(this.mailListAuditService.createMailListAudit(
          `Contact email update in Brevo from ${previousEmail} to ${newEmail} failed: ${this.stringUtils.stringifyObject(error)}`, AuditStatus.error, member.id, first(this.subscribedListIds(member))));
      }
    }, Promise.resolve());
    return failedMembers;
  }

  public memberSubscribed(member: Member, listId: number): boolean {
    return memberSubscribedToList(member, listId);
  }

  public memberSubscribedToAnyList(member: Member): boolean {
    return memberSubscribedToAnyList(member);
  }

  public listUnsubscribedAt(member: Member, listId: number): number | null {
    return listUnsubscribedAt(member, listId);
  }

  public fullyUnsubscribedAt(member: Member): number | null {
    return fullyUnsubscribedAt(member);
  }

  private async withBrevoProgress<T>(notify: AlertInstance, action: () => Promise<T>): Promise<T> {
    await this.webSocketClientService.connect();
    const progressSubscription: Subscription = this.webSocketClientService
      .receiveMessages<ProgressResponse>(MessageType.MEMBER_SYNC_PROGRESS)
      .subscribe(progress => {
        if (progress) {
          notify.progress({
            title: "Brevo updates",
            message: progress.message,
            percent: progress.percent,
            completed: progress.completed,
            total: progress.total
          }, true);
        }
      });
    try {
      return await action();
    } finally {
      progressSubscription.unsubscribe();
    }
  }

  private async processContactRemoveRequests(contactRemoveRequests: ContactsAddOrRemoveRequest[], notify: AlertInstance) {
    if (contactRemoveRequests.length === 0) {
      return;
    }
    notify.progress({
      title: "Brevo updates",
      message: "Processing " + this.stringUtils.pluraliseWithCount(contactRemoveRequests.length, "contact remove request")
    }, true);
    const contactAddOrRemoveResponse = await this.mailService.contactsRemoveFromList(contactRemoveRequests);
    this.logger.info("contactAddOrRemoveResponse:", contactAddOrRemoveResponse);
  }

  private async processUpdateContactRequests(updateContactRequests: CreateContactRequestWithObjectAttributes[], notify: AlertInstance) {
    if (updateContactRequests.length === 0) {
      return;
    }
    notify.progress({
      title: "Brevo updates",
      message: `Updating 0 of ${this.stringUtils.pluraliseWithCount(updateContactRequests.length, "contact")}`,
      completed: 0,
      total: updateContactRequests.length
    }, true);
    await this.withBrevoProgress(notify, async () => {
      const updateContactResponse = await this.mailService.contactsBatchUpdate(updateContactRequests);
      this.logger.info("updateContactResponse:", updateContactResponse);
      const mailListAudits = updateContactRequests.map((contactRequest) => this.mailListAuditService.createMailListAudit(`Contact Updated in Brevo: ${this.contactDetails(contactRequest)}`, AuditStatus.info, contactRequest.extId, first(contactRequest.listIds)));
      this.pendingMailListAudits.push(...mailListAudits);
      return updateContactResponse;
    });
  }

  private contactDetails(contactRequest: CreateContactRequest) {
    return this.stringUtils.stringifyObject(omit(contactRequest, "extId"));
  }

  private async processDeleteContactsRequests(deleteContactIds: NumberOrString[], members: Member[], notify: AlertInstance) {
    if (deleteContactIds.length === 0) {
      return;
    }
    notify.progress({
      title: "Brevo updates",
      message: `Deleting 0 of ${this.stringUtils.pluraliseWithCount(deleteContactIds.length, "contact")}`,
      completed: 0,
      total: deleteContactIds.length
    }, true);
    await this.withBrevoProgress(notify, async () => {
      const deleteContactResponse: StatusMappedResponseSingleInput[] = await this.mailService.deleteContacts({ids: deleteContactIds});
      this.logger.info("deleteContactResponse:", deleteContactResponse);
      if (deleteContactResponse?.length > 0) {
        const updatedMembers = deleteContactResponse.map((contactDeleteResponse) => {
          const member = members.find((member) => member?.mail?.id === contactDeleteResponse.id);
          if (member) {
            this.pendingMailListAudits.push(this.mailListAuditService.createMailListAudit("Contact deleted from Brevo", AuditStatus.info, member.id, null));
            member.mail.id = null;
            return member;
          }
        }).filter(member => member);
        const updatedMembersResponse = updatedMembers.length > 0 ? await this.memberService.createOrUpdateAll(updatedMembers) : [];
        this.logger.info("updatedMembers from delete contact requests:", updatedMembersResponse);
      }
      return deleteContactResponse;
    });
  }

  private async processCreateContactRequests(createContactRequests: CreateContactRequest[], members: Member[], notify: AlertInstance) {
    if (createContactRequests.length === 0) {
      return;
    }
    notify.progress({
      title: "Brevo updates",
      message: `Creating 0 of ${this.stringUtils.pluraliseWithCount(createContactRequests.length, "contact")}`,
      completed: 0,
      total: createContactRequests.length
    }, true);
    try {
      const createContactResponse = await this.withBrevoProgress(notify, () => this.mailService.createContacts(createContactRequests));
      this.logger.info("createContactResponse:", createContactResponse);
      const failedCreates = (createContactResponse || []).filter(contactCreatedResponse => contactCreatedResponse && contactCreatedResponse.success === false);
      if (failedCreates.length > 0) {
        notify.error({
          title: "Brevo updates",
          message: `${this.stringUtils.pluraliseWithCount(failedCreates.length, "contact creation")} failed: ${failedCreates.map(item => {
            const responseBody: any = (item as any).responseBody;
            const contactId = item.id || responseBody?.id || "unknown";
            const errorMessage = item.message || responseBody?.message || "unknown error";
            return `${contactId} (${item.status} ${errorMessage})`;
          }).join("; ")}`
        });
        await this.handleDuplicateCreates(failedCreates, members, notify);
      }
      if (createContactResponse?.length > 0) {
        const updatedMembers = createContactResponse.map((contactCreatedResponse: ContactCreatedResponse) => {
          const member = members.find((member) => this.cleanEmail(member?.email) === this.cleanEmail(contactCreatedResponse?.id));
          if (member && contactCreatedResponse?.responseBody?.id) {
            member.mail.id = contactCreatedResponse.responseBody.id;
            member.mail.email = this.cleanEmail(member.email);
            const matchingRequest = createContactRequests.find(request => request.extId === member.id);
            const auditMessage = matchingRequest
              ? `Contact created in Brevo: ${this.contactDetails(matchingRequest)}`
              : "Contact created in Brevo";
            const auditListId = matchingRequest ? first(matchingRequest.listIds) : null;
            this.pendingMailListAudits.push(this.mailListAuditService.createMailListAudit(auditMessage, AuditStatus.info, member.id, auditListId));
            return member;
          }
        }).filter(member => member);
        const updatedMembersResponse = updatedMembers.length > 0 ? await this.memberService.createOrUpdateAll(updatedMembers) : [];
        this.logger.info("updatedMembers from create contact requests:", updatedMembersResponse);
      }
    } catch (error) {
      this.logger.warn("createContactResponse error:", error);
      const duplicateUpdates = this.fallbackDuplicateUpdates(createContactRequests, members, error);
      if (duplicateUpdates?.length) {
        notify.warning({
          title: "Brevo updates",
          message: `${this.stringUtils.pluraliseWithCount(duplicateUpdates.length, "duplicate contact")} being updated instead of created`
        });
        const updateResponse = await this.mailService.contactsBatchUpdate(duplicateUpdates);
        this.logger.info("contactsBatchUpdate after duplicate extId create failure:", updateResponse);
      } else {
        notify.error({
          title: "Error updating Brevo lists",
          message: error
        });
        throw error;
      }
    }
  }

  private fallbackDuplicateUpdates(createContactRequests: CreateContactRequest[], members: Member[], error: any): CreateContactRequestWithObjectAttributes[] {
    const errorMessage = this.stringUtils.stringifyObject(error || "").toLowerCase();
    const duplicateError = errorMessage.includes("duplicate_parameter") || errorMessage.includes("ext_id");
    if (!duplicateError) {
      return [];
    }
    return createContactRequests.map(request => {
      const member = members.find(m => m.id === request.extId || this.cleanEmail(m.email) === this.cleanEmail(request.email) || this.cleanEmail(m.mail?.email) === this.cleanEmail(request.email));
      return member ? this.toCreateContactRequestWithObjectAttributes(member) : null;
    }).filter(item => item);
  }

  private async handleDuplicateCreates(failedCreates: ContactCreatedResponse[], members: Member[], notify: AlertInstance) {
    const duplicateCreates = failedCreates.filter(item => {
      const responseBody: any = (item as any).responseBody;
      const errorMessage = (item.message || responseBody?.message || "").toString().toLowerCase();
      return errorMessage.includes("duplicate_parameter") || errorMessage.includes("ext_id");
    });
    if (duplicateCreates.length === 0) {
      return;
    }
    const updateRequests: CreateContactRequestWithObjectAttributes[] = duplicateCreates.map(item => {
      const member = members.find(m => this.cleanEmail(m.email) === this.cleanEmail(item.id as any) || this.cleanEmail(m.mail?.email) === this.cleanEmail(item.id as any) || m.id === item.id);
      return member ? this.toCreateContactRequestWithObjectAttributes(member) : null;
    }).filter(item => item);
    if (updateRequests.length > 0) {
      notify.warning({
        title: "Brevo updates",
        message: `${this.stringUtils.pluraliseWithCount(updateRequests.length, "duplicate contact")} being updated instead of created`
      });
      const updateResponse = await this.mailService.contactsBatchUpdate(updateRequests);
      this.logger.info("contactsBatchUpdate after duplicate extId create failure:", updateResponse);
    }
  }

  private matchMemberToContact(member: Member, contact: Contact): boolean {
    this.logger.off("matchMemberToContact:member", member, "contact:", contact);
    const extIdMatch = contact?.extId === member?.id;
    const match = extIdMatch || (member?.mail?.id && member?.mail?.id === contact.id) || (member?.mail?.email && this.cleanEmail(member?.mail?.email) === this.cleanEmail(contact?.email)) || (member?.email && this.cleanEmail(member.email) === this.cleanEmail(contact?.email));
    this.logger.off("matchMemberToContact:member", member, "contact:", contact, "match:", match);
    return match;
  }

  public subscribedMembers(members: Member[], listId: number): Member[] {
    return (members ?? []).filter(member => this.memberSubscribed(member, listId));
  }

  public subscriptionFor(member: Member, listId: number): MailSubscription {
    return subscriptionFor(member, listId);
  }

  public subscribedToList(member: Member, listId: number): boolean {
    return !!this.subscriptionFor(member, listId)?.subscribed;
  }

  public marketingConsentBlocksSubscribe(member: Member): boolean {
    return this.respectHeadOfficeConsent() && member?.emailMarketingConsent === false;
  }

  public marketingConsentBlocksSubscribeToList(member: Member, listId: number): boolean {
    return marketingConsentBlocksSubscribeToList(member, listId, this.mailContext());
  }

  public setSubscription(member: Member, listId: number, subscribed: boolean): void {
    setSubscription(member, listId, subscribed, this.mailContext(), this.dateUtils.nowAsValue());
  }

  private mailContext(mailMessagingConfig: MailMessagingConfig = this.mailMessagingConfig): MemberApplyMailContext {
    return mailContextFrom(mailMessagingConfig, null);
  }

  public unsubscribeFromAllLists(member: Member): boolean {
    return unsubscribeFromAllLists(member, this.mailContext(), this.dateUtils.nowAsValue());
  }

  public applyAutoSubscribeDefaults(member: Member, mailMessagingConfig: MailMessagingConfig): boolean {
    return applyAutoSubscribeDefaults(member, this.mailContext(mailMessagingConfig), this.dateUtils.nowAsValue());
  }

  public rowsFrom(members: Member[], lists: ListInfo[]): ListSubscriptionRow[] {
    return members
      .filter(member => !!this.normalisedText(member.email))
      .flatMap(member => lists.map(list => ({
        email: member.email,
        listName: list.name,
        subscribed: this.subscribedToList(member, list.id) ? SUBSCRIBED_YES : SUBSCRIBED_NO
      })))
      .sort((left, right) => this.normalisedText(left.email).localeCompare(this.normalisedText(right.email))
        || left.listName.localeCompare(right.listName));
  }

  public async downloadSpreadsheet(members: Member[], lists: ListInfo[], fileName: string): Promise<number> {
    const request: ListSubscriptionExportRequest = {fileName, rows: this.rowsFrom(members, lists)};
    this.logger.info("downloading", request.rows.length, "rows as", fileName);
    const blob = await firstValueFrom(this.http.post(`${this.SUBSCRIPTIONS_URL}/export`, request, {responseType: "blob"}));
    downloadBlob(blob, fileName);
    return request.rows.length;
  }

  public async parseFile(file: File): Promise<ListSubscriptionRow[]> {
    const formData = new FormData();
    formData.append("file", file, file.name);
    const parseResponse: ListSubscriptionParseResponse =
      (await this.commonDataService.responseFrom(this.logger, this.http.post<ApiResponse>(`${this.SUBSCRIPTIONS_URL}/parse`, formData))).response;
    this.logger.info("parsed", parseResponse?.rows?.length, "rows from", file.name);
    return parseResponse?.rows || [];
  }

  public applyRows(rows: ListSubscriptionRow[], members: Member[], lists: ListInfo[]): ListSubscriptionImportSummary {
    const changedMembers = new Map<string, Member>();
    const results: ListSubscriptionResult[] = rows.map(row => this.resultForRow(row, members, lists, changedMembers));
    return {results, membersChanged: Array.from(changedMembers.values())};
  }

  private resultForRow(row: ListSubscriptionRow, members: Member[], lists: ListInfo[], changedMembers: Map<string, Member>): ListSubscriptionResult {
    if (!row.email) {
      return {row, outcome: ListSubscriptionOutcome.NO_EMAIL_ADDRESS};
    }
    const list = this.listMatching(row.listName, lists);
    if (!list) {
      return {row, outcome: ListSubscriptionOutcome.UNKNOWN_LIST};
    }
    const requested = this.requestedSubscription(row.subscribed);
    if (requested === null) {
      return {row, outcome: ListSubscriptionOutcome.UNRECOGNISED_SUBSCRIBED_VALUE};
    }
    const matches = this.membersMatching(row.email, members);
    if (matches.length === 0) {
      return {row, outcome: ListSubscriptionOutcome.NO_MATCHING_MEMBER};
    }
    if (matches.length > 1) {
      return {row, outcome: ListSubscriptionOutcome.AMBIGUOUS_MEMBER_MATCH};
    }
    const member = matches[0];
    if (this.subscribedToList(member, list.id) === requested) {
      return {row, outcome: ListSubscriptionOutcome.UNCHANGED};
    }
    this.setSubscription(member, list.id, requested);
    changedMembers.set(member.id, member);
    return {row, outcome: requested ? ListSubscriptionOutcome.SUBSCRIBED : ListSubscriptionOutcome.UNSUBSCRIBED};
  }

  public changeCountsByList(results: ListSubscriptionResult[], membersBefore: Member[], membersAfter: Member[], lists: ListInfo[]): ListSubscriptionChangeCount[] {
    const counts = results
      .filter(result => APPLIED_OUTCOMES.includes(result.outcome))
      .reduce((accumulator, result) => {
        const listName = result.row.listName || "";
        const existing = accumulator.get(listName)
          || {listName, subscribersBefore: 0, subscribing: 0, unsubscribing: 0, subscribersAfter: 0};
        const subscribing = result.outcome === ListSubscriptionOutcome.SUBSCRIBED;
        accumulator.set(listName, {
          ...existing,
          subscribing: existing.subscribing + (subscribing ? 1 : 0),
          unsubscribing: existing.unsubscribing + (subscribing ? 0 : 1)
        });
        return accumulator;
      }, new Map<string, ListSubscriptionChangeCount>());
    return Array.from(counts.values())
      .map(count => {
        const listId = this.listMatching(count.listName, lists)?.id;
        return {
          ...count,
          subscribersBefore: this.subscribedMembers(membersBefore, listId).length,
          subscribersAfter: this.subscribedMembers(membersAfter, listId).length
        };
      })
      .sort((left, right) => left.listName.localeCompare(right.listName));
  }

  public retrospectivePreview(list: ListInfo, listSetting: ListSetting, members: Member[]): RetrospectiveApplyPreview {
    const wanted: RetrospectiveApplyChange[] = members
      .map(member => this.retrospectiveChangeFor(member, list, listSetting))
      .filter(change => !!change);
    const changes: RetrospectiveApplyChange[] = wanted.filter(change => !this.keptUnsubscribed(change, list));
    this.logger.info("retrospectivePreview for list", list?.name, "produced", changes.length, "changes and kept",
      wanted.length - changes.length, "members unsubscribed");
    return {
      listId: list?.id,
      listName: list?.name,
      changes,
      subscribingCount: changes.filter(change => change.subscribed).length,
      unsubscribingCount: changes.filter(change => !change.subscribed).length,
      keptUnsubscribedCount: wanted.length - changes.length
    };
  }

  public selectionListSettings(): ListSetting[] {
    const brevoListIds: number[] = (this.mailMessagingConfig?.brevo?.lists?.lists ?? []).map(list => list.id);
    return (this.mailMessagingConfig?.mailConfig?.listSettings ?? [])
      .filter(listSetting => LIST_MEMBER_SELECTIONS.includes(listSetting?.memberSelection) && brevoListIds.includes(listSetting.id));
  }

  public listSelectionPreview(list: ListInfo, members: Member[], matchingMemberIds: string[]): RetrospectiveApplyPreview {
    const matching = new Set(matchingMemberIds);
    const wanted: RetrospectiveApplyChange[] = members
      .filter(member => matching.has(member.id) !== this.subscribedToList(member, list?.id))
      .map(member => ({member, subscribed: matching.has(member.id)}));
    const kept: RetrospectiveApplyChange[] = wanted.filter(change => this.keptUnsubscribed(change, list) || (change.subscribed && isNumber(fullyUnsubscribedAt(change.member))));
    const changes: RetrospectiveApplyChange[] = wanted
      .filter(change => !kept.includes(change))
      .filter(change => !change.subscribed || (!change.member.emailBlock && !this.marketingConsentBlocksSubscribeToList(change.member, list?.id)));
    this.logger.info("listSelectionPreview for list", list?.name, "produced", changes.length, "changes and kept", kept.length, "members unsubscribed");
    return {
      listId: list?.id,
      listName: list?.name,
      changes,
      subscribingCount: changes.filter(change => change.subscribed).length,
      unsubscribingCount: changes.filter(change => !change.subscribed).length,
      keptUnsubscribedCount: kept.length
    };
  }

  public applyListSelection(preview: RetrospectiveApplyPreview): Member[] {
    return preview.changes.map(change => {
      setSelectionSubscription(change.member, preview.listId, change.subscribed);
      return change.member;
    });
  }

  public async listSelectionPreviewFor(listSetting: ListSetting, members: Member[]): Promise<RetrospectiveApplyPreview> {
    const matchingMemberIds: string[] = await this.emailComposerAudienceService.listSelectionMemberIds(listSetting.memberSelection);
    return this.listSelectionPreview({id: listSetting.id, name: listSetting.name} as ListInfo, members, matchingMemberIds);
  }

  private async bringSelectionListsUpToDate(notify: AlertInstance, members: Member[]): Promise<void> {
    const listSettings: ListSetting[] = this.selectionListSettings();
    const changedMembers: Member[] = await listSettings.reduce<Promise<Member[]>>(async (previous, listSetting) => {
      const changedSoFar = await previous;
      notify.progress({title: "Brevo updates", message: `Finding members for ${listSetting.name || "list " + listSetting.id}`}, true);
      const preview = await this.listSelectionPreviewFor(listSetting, members);
      return [...changedSoFar, ...this.applyListSelection(preview)];
    }, Promise.resolve([]));
    const uniqueChangedMembers: Member[] = Array.from(new Set(changedMembers));
    if (uniqueChangedMembers.length > 0) {
      notify.progress({title: "Brevo updates", message: `Saving list changes for ${this.stringUtils.pluraliseWithCount(uniqueChangedMembers.length, "member")}`}, true);
      await this.memberService.createOrUpdateAll(uniqueChangedMembers);
    }
  }

  private keptUnsubscribed(change: RetrospectiveApplyChange, list: ListInfo): boolean {
    return change.subscribed && this.previouslyUnsubscribed(change.member, list?.id);
  }

  public applyRetrospective(preview: RetrospectiveApplyPreview): Member[] {
    return preview.changes.map(change => {
      this.setSubscription(change.member, preview.listId, change.subscribed);
      return change.member;
    });
  }

  public async saveAndSyncChanges(notify: AlertInstance, changedMembers: Member[], allMembers: Member[]): Promise<void> {
    if (changedMembers.length === 0) {
      return;
    }
    this.logger.info("saving", changedMembers.length, "changed members and syncing to the mail provider");
    await this.memberService.createOrUpdateAll(changedMembers);
    await this.syncChangedMembersToBrevo(notify, allMembers);
  }

  private retrospectiveChangeFor(member: Member, list: ListInfo, listSetting: ListSetting): RetrospectiveApplyChange {
    const subscribed = !!this.mailMessagingService.subscribed(listSetting, member);
    if (this.subscribedToList(member, list?.id) === subscribed) {
      return null;
    }
    return {member, subscribed};
  }

  private previouslyUnsubscribed(member: Member, listId: number): boolean {
    return isNumber(this.listUnsubscribedAt(member, listId));
  }

  private membersMatching(email: string, members: Member[]): Member[] {
    return members.filter(member => this.sameText(member.email, email));
  }

  private listMatching(listName: string, lists: ListInfo[]): ListInfo {
    return lists?.find(list => this.sameText(list.name, listName));
  }

  private requestedSubscription(value: string): boolean {
    const normalised = this.normalisedText(value);
    if (!normalised) {
      return false;
    }
    if (AFFIRMATIVE_VALUES.includes(normalised)) {
      return true;
    }
    if (NEGATIVE_VALUES.includes(normalised)) {
      return false;
    }
    return null;
  }

  private sameText(left: string, right: string): boolean {
    return !!left && !!right && this.normalisedText(left) === this.normalisedText(right);
  }

  private normalisedText(value: string): string {
    return value?.toLowerCase()?.trim();
  }

  private cleanEmail(email: string) {
    return this.normalisedText(email);
  }

  private notifyIntegrationNotEnabled(notify: AlertInstance) {
    notify.warning({
      title: "Brevo updates",
      message: "Mail Integration is not enabled so list updates have been skipped"
    });
    notify.clearBusy();
    return true;
  }

  private memberToContactMismatch(contactToMember: ContactToMember): boolean {
    const contact = contactToMember.contact;
    const member = contactToMember.member;
    const emailMatch = this.cleanEmail(contact.email) === this.cleanEmail(member?.mail?.email);
    const subscribedListIds = this.subscribedListIds(member);
    const listsIdMatch = subscribedListIds.length === 0 ? true : subscribedListIds.filter(item => !contact.listIds.includes(item)).length === 0;
    const memberEmailMatch = this.cleanEmail(contact.email) === this.cleanEmail(member.email);
    const idMatch = contact.id === member?.mail?.id;
    const firstNameMatch = contact.attributes.FIRSTNAME === member.firstName;
    const lastNameMatch = contact.attributes.LASTNAME === member.lastName;
    const memberMergeFields = this.mailMessagingService.toMemberMergeVariables(member);
    const memberNumberMatch = (contact.attributes.MEMBER_NUM ?? "") === memberMergeFields.MEMBER_NUM;
    const memberExpiryMatch = (contact.attributes.MEMBER_EXP ?? "") === memberMergeFields.MEMBER_EXP;
    const userNameMatch = (contact.attributes.USERNAME ?? "") === memberMergeFields.USERNAME;
    const misMatch = !(emailMatch && memberEmailMatch && idMatch && firstNameMatch && lastNameMatch && memberNumberMatch && memberExpiryMatch && userNameMatch && listsIdMatch);
    this.logger.off("memberToContactMismatch:emailMatch", emailMatch, "memberEmailMatch", memberEmailMatch, "idMatch", idMatch, "firstNameMatch", firstNameMatch, "lastNameMatch", lastNameMatch, "memberNumberMatch", memberNumberMatch, "memberExpiryMatch", memberExpiryMatch, "userNameMatch", userNameMatch, "listsIdMatch", listsIdMatch, "misMatch", misMatch, "contact:", contact, "member:", member);
    return misMatch;
  }

  private listIdsToRemoveFromContact(contactToMember: ContactToMember): number[] {
    const contact: Contact = contactToMember.contact;
    const member: Member = contactToMember.member;
    const subscribedListIds: number[] = this.subscribedListIds(member);
    return subscribedListIds.length > 0 ? contact.listIds.filter(item => !subscribedListIds.includes(item)) : [];
  }

  private updateMemberWithContactIdentifiersRequired(contactToMember: ContactToMember): boolean {
    if (contactToMember?.member) {
      const emailMatch = contactToMember?.member && this.cleanEmail(contactToMember?.contact?.email) === this.cleanEmail(contactToMember.member?.mail?.email);
      const idMatch = contactToMember?.member && contactToMember?.contact?.id === contactToMember.member?.mail?.id;
      return !(emailMatch && idMatch);
    } else {
      return false;
    }
  }

  private prepareUpdateOfMemberWithContactIdentifiers(contactToMember: ContactToMember): void {
    if (contactToMember?.member) {
      const subscriptions: MailSubscription[] = contactToMember.contact.listIds.map(id => this.mapIdToSubscription(id, true));
      const member = contactToMember.member;
      if (!member.mail) {
        this.initialiseMailSubscriptions(member, subscriptions);
      }
      const emailMatch = contactToMember?.member && this.cleanEmail(contactToMember?.contact?.email) === this.cleanEmail(member?.mail?.email);
      const idMatch = contactToMember?.member && contactToMember?.contact?.id === member?.mail?.id;
      if (!idMatch) {
        member.mail.id = contactToMember.contact?.id;
      }
      if (!emailMatch) {
        member.mail.email = contactToMember.contact?.email;
      }
    }
  }

  public mapIdToSubscription(id: number, subscribed: boolean): MailSubscription {
    return {id, subscribed};
  }

  public initialiseMailSubscriptions(member: Member, subscriptions: MailSubscription[]) {
    member.mail = {email: null, id: null, subscriptions};
  }

  public initialiseMailSubscriptionsFromListIds(member: Member, mailMessagingConfig: MailMessagingConfig) {
    initialiseSubscriptionsFromLists(member, this.mailContext(mailMessagingConfig));
  }

  public toCreateContactRequest(member: Member): CreateContactRequestWithAttributes {
    const memberMergeFields = this.mailMessagingService.toMemberMergeVariables(member);
    return {
      email: this.cleanEmail(member.email),
      extId: member.id,
      attributes: {
        FIRSTNAME: member.firstName ?? "",
        LASTNAME: member.lastName ?? "",
        MEMBER_NUM: memberMergeFields.MEMBER_NUM,
        MEMBER_EXP: memberMergeFields.MEMBER_EXP,
        USERNAME: memberMergeFields.USERNAME
      },
      listIds: this.subscribedListIds(member)
    };
  }

  public toCreateContactRequestWithObjectAttributes(member: Member): CreateContactRequestWithObjectAttributes {
    const memberMergeFields = this.mailMessagingService.toMemberMergeVariables(member);
    return {
      ...(isNumber(member.mail.id) ? {id: member.mail.id} : {}),
      email: this.cleanEmail(member.mail.email) ?? this.cleanEmail(member.email),
      extId: member.id,
      attributes: {
        EMAIL: this.cleanEmail(member.email) as any,
        FIRSTNAME: (member.firstName ?? "") as any,
        LASTNAME: (member.lastName ?? "") as any,
        MEMBER_NUM: memberMergeFields.MEMBER_NUM as any,
        MEMBER_EXP: memberMergeFields.MEMBER_EXP as any,
        USERNAME: memberMergeFields.USERNAME as any
      },
      listIds: this.subscribedListIds(member)
    };
  }

  private subscribedListIds(member: Member): number[] {
    return member?.mail?.subscriptions?.filter(item => item.subscribed)?.map(item => item.id)?.sort() || [];
  }

  public toNumberOrString(contact: Contact): NumberOrString {
    return contact.id || contact.email;
  }

  public mailProviderStats(groupMembers: Member[], listId: number): MailProviderStats {
    const hasMailSubscription = groupMembers.filter(member => this.memberSubscribed(member, listId));
    const pendingIds: number = hasMailSubscription.filter((member: Member) => !member?.mail.id)?.length;
    const validIds: number = hasMailSubscription.filter((member: Member) => {
      const subscribedMemberListIds = member?.mail.subscriptions.filter(item => item.subscribed && item?.id === listId).map(sub => sub.id);
      const invalidMemberIds = subscribedMemberListIds?.filter(item => item !== listId);
      const match = member?.mail.id && invalidMemberIds?.length === 0;
      this.logger.info("calculateMailProviderStats:member:", member, "listId:", listId, "subscribedMemberListIds:", subscribedMemberListIds, "invalidMemberIds:", invalidMemberIds, "match:", match);
      return match;
    })?.length;
    const invalidIds: number = hasMailSubscription.length - validIds - pendingIds;
    const hasNoMailSubscription = groupMembers.length - hasMailSubscription.length;
    return {
      hasMailSubscription: hasMailSubscription.length,
      pendingIds,
      validIds,
      invalidIds,
      hasNoMailSubscription
    };
  }
}
