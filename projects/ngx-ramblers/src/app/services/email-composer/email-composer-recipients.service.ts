import { inject } from "@angular/core";
import { committeeRoleEmailDiffersFromPersonal, memberHoldsCommitteeRole } from "../../functions/committee-members";
import { isEqual, isNumber } from "es-toolkit/compat";
import { Member } from "../../models/member.model";
import { BrandingMode, ComposerExternalRecipient, RecipientAddressMode, RecipientField, RecipientMode, SendingChannel } from "../../models/email-composer.model";
import { COMPOSER_VISIBLE_RECIPIENT_CHIP_LIMIT, composerCcFieldAvailable, composerCommitteeRecipients, appendUniqueRecipients, composerEveryoneFilterToken, composerFilterToken, COMPOSER_EVERYONE_FILTER_EMAIL, composerListToken, composerRecipientFromMember, composerRecipientIsSamePerson, composerRecipientsForAddressMode, composerRecipientIsExpandableSet, composerRecipientSetCanExpand, syncedRecipientAddressMode } from "../../functions/email-composer";
import { ListInfo, MemberSelection, NotificationConfig } from "../../models/mail.model";
import { MailListUpdaterService } from "../mail/mail-list-updater.service";
import { ExternalRecipient } from "../../models/external-recipient.model";
import { StoredValue } from "../../models/ui-actions.model";
import { QUERY_NUMBER, queryEnum, QueryParamSpecs } from "../../functions/query-params";
import { Injectable } from "@angular/core";
import { EmailComposerSessionService } from "./email-composer-session.service";
import { EmailComposerRecipientSourcesService } from "./email-composer-recipient-sources.service";
import { EmailComposerRecipientResolutionService } from "./email-composer-recipient-resolution.service";
import { committeeRoleRecipientName } from "../../functions/committee-senders";
export const EMAIL_COMPOSER_RECIPIENT_QUERY_SPECS: QueryParamSpecs = {
  [StoredValue.EMAIL_TYPE]: queryEnum(RecipientMode),
  [StoredValue.LIST_ID]: QUERY_NUMBER,
  [StoredValue.PRE_FILTER]: queryEnum(MemberSelection)
};

@Injectable()
export class EmailComposerRecipientsService {
    private session = inject(EmailComposerSessionService);
    pool = inject(EmailComposerRecipientSourcesService);
    resolver = inject(EmailComposerRecipientResolutionService);
    private mailListUpdaterService = inject(MailListUpdaterService);
    forcedMemberId: string | null = null;
    savedExternalRecipients: ExternalRecipient[] = [];
    newExternalSaveForReuse = true;
    replyCcSuggestion: ComposerExternalRecipient[] = [];
    recipientAddressModeTouched = false;
    userPickedRecipientMode = false;
    applyDefaultListIfNeeded(): void {
        if (this.session.state.recipientMode === RecipientMode.ENTIRE_LIST && this.pool.audienceFactsLoaded()) {
            this.session.state.preFilterKey = null;
            const lists = this.pool.nonEmptyLists();
            const selectionStillValid = this.session.state.selectedListId != null
                && lists.some(list => list.id === this.session.state.selectedListId);
            if (!selectionStillValid && lists.length > 0) {
                this.session.state.selectedListId = lists[0].id;
                this.recipientAddressModeTouched = false;
            }
            this.ensureSelectedListIsOnTo();
        }
    }
    ensureSelectedListIsOnTo(): void {
        const listId = this.session.state.recipientMode === RecipientMode.ENTIRE_LIST
            ? this.session.state.selectedListId
            : this.session.state.narrowListId;
        if (listId !== null && this.pool.audienceFactsLoaded()) {
            const lists = this.session.state.brandingMode === BrandingMode.UNBRANDED
                ? this.pool.unbrandedCommitteeLists()
                : this.pool.nonEmptyLists();
            const list = lists.find(item => item.id === listId);
            if (list) {
                this.onUnbrandedToChange([composerListToken(list.id, list.name, this.pool.subscribedMemberCount(list))]);
            }
        }
    }
    private cachedCommitteeListRecipients: ComposerExternalRecipient[] = [];
    unbrandedCommitteeListRecipients(): ComposerExternalRecipient[] {
        const recipients = this.session.state.brandingMode === BrandingMode.UNBRANDED
            ? this.pool.unbrandedCommitteeLists().map(list => composerListToken(list.id, list.name, this.unbrandedListDisplayCount(list)))
            : [];
        if (!isEqual(recipients, this.cachedCommitteeListRecipients)) {
            this.cachedCommitteeListRecipients = recipients;
        }
        return this.cachedCommitteeListRecipients;
    }
    unbrandedListDisplayCount(list: ListInfo): number {
        if (this.session.state.selectedListId === list.id && this.resolver.unbrandedListExpanded()) {
            return new Set(this.resolver.headerRecipients().map(recipient => recipient.email.toLowerCase())).size;
        }
        else {
            return this.pool.subscribedMemberCount(list);
        }
    }
    unbrandedSuggestionMembers(): Member[] {
        return this.pool.members();
    }
    unbrandedSuggestionSavedRecipients(): ExternalRecipient[] {
        if (this.session.state.brandingMode !== BrandingMode.UNBRANDED || this.resolver.unbrandedSelectedListId() !== null) {
            return [];
        }
        else {
            return this.savedExternalRecipients;
        }
    }
    onUnbrandedListIdChange(listId: number | null): void {
        const list = listId === null ? null : this.pool.unbrandedCommitteeLists().find(item => item.id === listId) ?? null;
        this.selectUnbrandedCommitteeList(list);
    }
    onSendListIdChange(listId: number | null): void {
        const list = this.pool.nonEmptyLists().find(item => item.id === listId);
        if (list) {
            this.selectList(list);
        }
    }
    selectUnbrandedCommitteeList(list: ListInfo | null): void {
        if (list?.id) {
            this.session.state.recipientMode = RecipientMode.ENTIRE_LIST;
            this.session.state.selectedListId = list.id;
            this.onUnbrandedToChange([composerListToken(list.id, list.name, this.pool.subscribedMemberCount(list))]);
            this.session.syncStateToUrl({
                [StoredValue.EMAIL_TYPE]: RecipientMode.ENTIRE_LIST,
                [StoredValue.LIST_ID]: list.id
            }, EMAIL_COMPOSER_RECIPIENT_QUERY_SPECS);
        }
        else {
            this.session.state.recipientMode = RecipientMode.SELECTED_MEMBERS;
            this.session.state.selectedListId = null;
            this.onUnbrandedToChange((this.session.state.externalRecipients ?? []).filter(recipient => !recipient.listId));
            this.session.syncStateToUrl({
                [StoredValue.EMAIL_TYPE]: RecipientMode.SELECTED_MEMBERS,
                [StoredValue.LIST_ID]: null
            }, EMAIL_COMPOSER_RECIPIENT_QUERY_SPECS);
        }
    }
    campaignRoleAddressMembers(): Member[] {
        const listId = this.resolver.campaignListId();
        const roles = this.pool.committeeReferenceData?.committeeMembers() ?? [];
        return listId === null
            ? []
            : this.pool.membersForIds(this.pool.knownListMemberIds(listId) ?? [])
                .filter(member => committeeRoleEmailDiffersFromPersonal(member, roles));
    }
    narrowMembersExpanded: boolean = false;
    recipientsPanelExpanded: boolean = true;
    syncingUnbrandedRecipients = false;
    unbrandedPopulateField: RecipientField = RecipientField.TO;
    syncedNotificationBccKey: string | null = null;
    externalRecipientsSummaryLabel(): string {
        const describe = (label: string, list: ComposerExternalRecipient[]): string | null => {
            if (list.length === 0) {
                return null;
            }
            else {
                const names = list.map(recipient => recipient.name || recipient.email);
                const shown = names.slice(0, 3).join(", ");
                const remainder = names.length > 3 ? ` +${names.length - 3} more` : "";
                return `${label}: ${shown}${remainder}`;
            }
        };
        const parts = [
            describe("To", this.session.state.externalRecipients ?? []),
            describe("Cc", this.session.state.ccRecipients ?? []),
            describe("Bcc", this.session.state.bccRecipients ?? [])
        ].filter((part): part is string => part !== null);
        return parts.length > 0 ? parts.join(" · ") : "No recipients chosen yet - expand to add.";
    }
    unbrandedPopulateFieldLabel(): string {
        if (this.unbrandedPopulateField === RecipientField.TO) {
            return "To";
        }
        else if (this.unbrandedPopulateField === RecipientField.CC) {
            return "Cc";
        }
        else {
            return "Bcc";
        }
    }
    recipientSelectionSummary(): string {
        if (this.session.state.recipientMode === RecipientMode.ENTIRE_LIST) {
            const list = this.pool.nonEmptyLists().find(item => item.id === this.session.state.selectedListId);
            if (list) {
                return `Whole list: ${this.pool.listNameAndCount(list)}. Expand to change.`;
            }
            else {
                return "No mailing list chosen. Expand to pick one.";
            }
        }
        else {
            const list = this.pool.nonEmptyLists().find(item => item.id === this.session.state.narrowListId);
            const selected = this.session.state.selectedMemberIds?.length ?? 0;
            const pool = this.pool.filterCandidateCount ?? 0;
            const selectedPhrase = `${selected} of ${pool} selected`;
            const key = this.session.state.preFilterKey;
            if (key) {
                const filterLabel = this.resolver.memberSelectionChipLabel(key);
                if (list) {
                    return `${filterLabel} from ${this.pool.listNameAndCount(list)}. ${selectedPhrase}. Expand to change.`;
                }
                else {
                    return `${filterLabel}. ${selectedPhrase}. Expand to change.`;
                }
            }
            else if (list) {
                return `From ${this.pool.listNameAndCount(list)}. ${selectedPhrase}. Expand to change.`;
            }
            else {
                return `${selectedPhrase}. Expand to limit to a list.`;
            }
        }
    }
    recipientBulkSourceName(): string | null {
        if (this.session.state.brandingMode === BrandingMode.UNBRANDED) {
            return null;
        }
        else {
            const listId = this.session.state.recipientMode === RecipientMode.ENTIRE_LIST
                ? this.session.state.selectedListId
                : this.session.state.narrowListId;
            const list = this.pool.nonEmptyLists().find(item => item.id === listId);
            if (list) {
                return list.name;
            }
            else if ((this.pool.filterCandidateCount ?? 0) > 0) {
                return "members";
            }
            else {
                return null;
            }
        }
    }
    async addAllFromSelectedList(field: RecipientField, replaceExisting = false): Promise<void> {
        const listId = this.session.state.recipientMode === RecipientMode.ENTIRE_LIST
            ? this.session.state.selectedListId
            : this.session.state.narrowListId;
        const list = this.pool.nonEmptyLists().find(item => item.id === listId);
        const memberIds = listId !== null ? await this.pool.listMemberIdsForList(listId) : await this.pool.everyoneMemberIds();
        const filterIds = this.session.state.preFilterKey ? this.session.state.selectedMemberIds : [];
        const filterToken = this.filterTokenForIds(filterIds);
        const listToken = !filterToken && !!list && (this.session.state.recipientMode === RecipientMode.ENTIRE_LIST
            || memberIds.length >= COMPOSER_VISIBLE_RECIPIENT_CHIP_LIMIT);
        const people = filterToken || listToken
            ? []
            : (await this.pool.loadRecordsFor(memberIds))
                .map(member => composerRecipientFromMember(member))
                .filter((recipient): recipient is ComposerExternalRecipient => !!recipient);
        if (memberIds.length > 0) {
            const addition = filterToken
                ? [filterToken]
                : (listToken && list
                    ? [composerListToken(list.id, list.name, memberIds.length)]
                    : people.map(person => ({...person, fromBulkAudience: true})));
            const existingRecipients = (recipients: ComposerExternalRecipient[]) => replaceExisting
                ? []
                : recipients.filter(item => !item.listId && !item.filterKey);
            if (field === RecipientField.TO) {
                this.onUnbrandedToChange(this.mergeRecipients(existingRecipients(this.session.state.externalRecipients ?? []), addition));
            }
            else if (field === RecipientField.CC) {
                this.onUnbrandedCcChange(this.mergeRecipients(existingRecipients(this.session.state.ccRecipients ?? []), addition));
            }
            else {
                this.onUnbrandedBccChange(this.mergeRecipients(existingRecipients(this.session.state.bccRecipients ?? []), addition));
            }
        }
    }
    mergeRecipients(existing: ComposerExternalRecipient[], addition: ComposerExternalRecipient[]): ComposerExternalRecipient[] {
        return addition.reduce((list, item) => {
            if (list.some(existingRecipient => composerRecipientIsSamePerson(existingRecipient, item))) {
                return list;
            }
            else {
                return [...list, item];
            }
        }, existing);
    }
    ccFieldAvailable(): boolean {
        return composerCcFieldAvailable({
            inboxReply: !!this.session.inboxReplyContext,
            committeeOnlyAudience: this.resolver.committeeOnlyAudience(),
            unbranded: this.session.state.brandingMode === BrandingMode.UNBRANDED
        });
    }
    clearCcWhenUnavailable(): void {
        if (!this.ccFieldAvailable()) {
            this.session.state.ccRecipients = [];
        }
    }
    async expandListToken(field: RecipientField, token: ComposerExternalRecipient): Promise<void> {
        if (composerRecipientSetCanExpand(token) && (token.filterKey || token.email === COMPOSER_EVERYONE_FILTER_EMAIL)) {
            if (token.filterKey) {
                this.expandedRecipientFilterKeys.add(token.filterKey);
            }
            else {
                this.expandedEveryoneSet = true;
            }
            await this.pool.ensureMembers(this.session.state.selectedMemberIds);
            const people = this.resolver.memberRecipientsForIds(this.session.state.selectedMemberIds)
                .map(person => ({...person, fromBulkAudience: true}));
            const replace = (list: ComposerExternalRecipient[]) => this.mergeRecipients(list.filter(item => item.email.toLowerCase() !== token.email.toLowerCase()), people);
            if (field === RecipientField.TO) {
                this.onUnbrandedToChange(replace(this.session.state.externalRecipients ?? []));
            }
            else if (field === RecipientField.CC) {
                this.onUnbrandedCcChange(replace(this.session.state.ccRecipients ?? []));
            }
            else {
                this.onUnbrandedBccChange(replace(this.session.state.bccRecipients ?? []));
            }
        }
        else if (composerRecipientSetCanExpand(token) && token.listId) {
            this.expandedRecipientListIds.add(token.listId);
            const people = (await this.pool.listMembers(token.listId))
                .filter(member => !!(member.email || "").trim())
                .map(member => composerRecipientFromMember(member))
                .filter((recipient): recipient is ComposerExternalRecipient => !!recipient)
                .map(person => ({...person, fromBulkAudience: true}));
            const replace = (list: ComposerExternalRecipient[]) => this.mergeRecipients(list.filter(item => item.email.toLowerCase() !== token.email.toLowerCase()), people);
            if (this.session.state.recipientMode === RecipientMode.ENTIRE_LIST) {
                await this.promoteEntireListToSpecificMembers(token.listId);
            }
            if (field === RecipientField.TO) {
                this.onUnbrandedToChange(replace(this.session.state.externalRecipients ?? []));
            }
            else if (field === RecipientField.CC) {
                this.onUnbrandedCcChange(replace(this.session.state.ccRecipients ?? []));
            }
            else {
                this.onUnbrandedBccChange(replace(this.session.state.bccRecipients ?? []));
            }
        }
    }
    async promoteEntireListToSpecificMembers(listId: number): Promise<void> {
        if (this.session.state.recipientMode === RecipientMode.ENTIRE_LIST) {
            const selectedMemberIds = await this.pool.listMemberIdsForList(listId);
            if (this.session.state.brandingMode === BrandingMode.UNBRANDED) {
                this.session.state.externalRecipients = this.expandListChipsWhenMixedWithPeople(this.session.state.externalRecipients ?? []);
                this.userPickedRecipientMode = true;
                this.setRecipientMode(RecipientMode.SELECTED_MEMBERS);
                this.session.state.selectedListId = null;
                this.session.syncStateToUrl({[StoredValue.LIST_ID]: null}, EMAIL_COMPOSER_RECIPIENT_QUERY_SPECS);
            } else {
                this.session.state.narrowListId = listId;
                this.session.state.selectedMemberIds = selectedMemberIds;
                this.userPickedRecipientMode = true;
                this.setRecipientMode(RecipientMode.SELECTED_MEMBERS);
                this.session.syncStateToUrl({[StoredValue.LIST_ID]: listId}, EMAIL_COMPOSER_RECIPIENT_QUERY_SPECS);
            }
        }
    }
    onUnbrandedActiveFieldChange(field: RecipientField | null): void {
        if (field) {
            this.unbrandedPopulateField = field;
        }
    }
    notificationConfigBccRecipients(): ComposerExternalRecipient[] {
        if (this.session.state.brandingMode === BrandingMode.UNBRANDED || !this.session.state.notificationConfig) {
            return [];
        }
        else {
            const types = this.session.state.notificationConfig.bccRoles?.length
                ? this.session.state.notificationConfig.bccRoles
                : (this.session.state.notificationConfig.ccRoles ?? []);
            const committee = this.pool.committeeReferenceData?.committeeMembers() ?? [];
            return types.reduce<ComposerExternalRecipient[]>((list, type) => {
                const role = committee.find(member => member.type === type);
                const email = (role?.email || "").trim();
                if (!role || !email || list.some(item => item.email.toLowerCase() === email.toLowerCase())) {
                    return list;
                }
                else {
                    return [...list, {
                            email,
                            name: committeeRoleRecipientName(role, email),
                            saveForReuse: false,
                            memberId: role.memberId || undefined,
                            committeeRoleType: role.type
                        }];
                }
            }, []);
        }
    }
    remainingNotificationBccRoleTypes(): string[] {
        this.syncNotificationConfigBccIntoBcc();
        const onBcc = new Set((this.session.state.bccRecipients ?? []).map(recipient => recipient.email.toLowerCase()));
        return this.notificationConfigBccRecipients()
            .filter(recipient => onBcc.has(recipient.email.toLowerCase()) && recipient.committeeRoleType)
            .map(recipient => recipient.committeeRoleType as string);
    }
    syncNotificationConfigBccIntoBcc(): void {
        if (this.session.state.brandingMode === BrandingMode.UNBRANDED) {
            this.syncedNotificationBccKey = null;
        }
        else {
            const fromConfig = this.notificationConfigBccRecipients();
            const key = fromConfig.map(recipient => recipient.email.toLowerCase()).sort().join("|");
            if (!(key === this.syncedNotificationBccKey)) {
                const previous = new Set((this.syncedNotificationBccKey || "").split("|").filter(Boolean));
                const next = new Set(fromConfig.map(recipient => recipient.email.toLowerCase()));
                this.session.state.bccRecipients = appendUniqueRecipients((this.session.state.bccRecipients ?? []).filter(recipient => {
                    const email = recipient.email.toLowerCase();
                    return !previous.has(email) || next.has(email);
                }), fromConfig);
                this.syncedNotificationBccKey = key;
            }
        }
    }
    onUnbrandedToChange(recipients: ComposerExternalRecipient[]): void {
        const normalised = this.expandListChipsWhenMixedWithPeople(recipients);
        this.session.state.externalRecipients = normalised;
        if (this.session.state.recipientMode === RecipientMode.ENTIRE_LIST && normalised.some(recipient => !recipient.listId)) {
            const listId = this.session.state.selectedListId;
            this.userPickedRecipientMode = true;
            this.setRecipientMode(RecipientMode.SELECTED_MEMBERS);
            this.session.state.selectedListId = null;
            this.session.state.narrowListId = listId;
            this.session.syncStateToUrl({
                [StoredValue.EMAIL_TYPE]: RecipientMode.SELECTED_MEMBERS,
                [StoredValue.LIST_ID]: listId ?? null
            }, EMAIL_COMPOSER_RECIPIENT_QUERY_SPECS);
        }
        this.syncRecipientAddressMode();
        this.syncSelectedMembersToHeaders();
        this.syncUnbrandedHeadersIntoPicker();
        this.syncSendingChannel();
    }
    expandListChipsWhenMixedWithPeople(recipients: ComposerExternalRecipient[]): ComposerExternalRecipient[] {
        const listChips = recipients.filter(recipient => isNumber(recipient.listId));
        const others = recipients.filter(recipient => !recipient.listId);
        const listIds = listChips.map(token => this.pool.knownListMemberIds(token.listId!));
        const listsReady = listIds.every(ids => !!ids && this.pool.hasAllIds(ids));
        if (listChips.length === 0 || others.length === 0) {
            return recipients;
        }
        else if (!listsReady) {
            void this.expandListChipsOnceLoaded(listChips);
            return recipients;
        }
        else {
            const fromLists = listIds.flatMap(ids => this.resolver.memberRecipientsForIds(ids ?? [])
                .map(person => ({...person, fromBulkAudience: true})));
            return this.mergeRecipients(fromLists, others);
        }
    }
    private async expandListChipsOnceLoaded(listChips: ComposerExternalRecipient[]): Promise<void> {
        await Promise.all(listChips.map(token => this.pool.listMembers(token.listId!)));
        const current = this.session.state.externalRecipients ?? [];
        if (listChips.some(token => current.some(recipient => recipient.listId === token.listId))) {
            this.onUnbrandedToChange(current);
        }
    }
    async maybePromoteEntireListAfterHeaderEdit(): Promise<void> {
        const recipients = this.session.state.externalRecipients ?? [];
        if (this.session.state.recipientMode === RecipientMode.ENTIRE_LIST
            && this.session.state.selectedListId !== null
            && recipients.some(recipient => !recipient.listId)
            && recipients.some(recipient => !!recipient.listId)) {
            await this.promoteEntireListToSpecificMembers(this.session.state.selectedListId);
        }
    }
    onUnbrandedCcChange(recipients: ComposerExternalRecipient[]): void {
        const allowed = this.session.inboxReplyContext || this.session.state.brandingMode === BrandingMode.UNBRANDED
            ? null
            : new Set(this.committeeCcEmails());
        const next = allowed === null
            ? recipients
            : recipients.filter(recipient => this.ccRecipientAllowed(recipient, allowed));
        if (this.ccFieldAvailable() || next.length > 0) {
            this.session.state.ccRecipients = next;
            this.syncRecipientAddressMode();
            this.syncUnbrandedHeadersIntoPicker();
        } else {
            this.session.state.ccRecipients = [];
            this.syncUnbrandedHeadersIntoPicker();
        }
    }
    ccRecipientAllowed(recipient: ComposerExternalRecipient, allowed: Set<string>): boolean {
        if (allowed.has((recipient.email || "").toLowerCase())) {
            return true;
        } else {
            const roles = this.pool.committeeReferenceData?.committeeMembers() ?? [];
            const member = this.resolver.memberMatchingHeader(recipient, roles);
            return !!member && (memberHoldsCommitteeRole(member, roles) || !!member.committee);
        }
    }
    committeeRoleEmails(): string[] {
        const roles = this.pool.committeeReferenceData?.committeeMembers() ?? [];
        return composerCommitteeRecipients(roles).map(recipient => recipient.email.toLowerCase());
    }
    committeeCcEmails(): string[] {
        const roles = this.pool.committeeReferenceData?.committeeMembers() ?? [];
        const roleEmails = this.committeeRoleEmails();
        const memberEmails = this.pool.members()
            .filter(member => member.committee || memberHoldsCommitteeRole(member, roles))
            .map(member => (member.email || "").toLowerCase())
            .filter(email => !!email);
        return [...new Set([...roleEmails, ...memberEmails])];
    }
    onUnbrandedBccChange(recipients: ComposerExternalRecipient[]): void {
        this.session.state.bccRecipients = recipients;
        this.syncRecipientAddressMode();
        this.syncUnbrandedHeadersIntoPicker();
    }
    memberIdsOnHeaders(): string[] {
        const headers = this.resolver.expandedHeaderRecipients(this.resolver.headerRecipients());
        const roles = this.pool.committeeReferenceData?.committeeMembers() ?? [];
        return [...new Set(headers
                .map(header => this.resolver.memberMatchingHeader(header, roles)?.id)
                .filter((id): id is string => !!id))];
    }
    syncSendingChannel(): void {
        this.session.state.sendingChannel = this.resolver.sendingAsCampaign()
            ? SendingChannel.CAMPAIGN
            : SendingChannel.TRANSACTIONAL_BATCH;
    }
    syncSelectedMembersToHeaders(): void {
        const to = this.session.state.externalRecipients ?? [];
        if (to.length > 0 && to.every(recipient => !composerRecipientIsExpandableSet(recipient))) {
            const ids = [...new Set(to.map(recipient => recipient.memberId).filter((id): id is string => !!id))];
            this.session.state.selectedMemberIds = ids;
        }
    }
    filterTokenForIds(ids: string[]): ComposerExternalRecipient | null {
        if (this.session.state.brandingMode === BrandingMode.UNBRANDED) {
            return null;
        }
        else {
            const key = this.session.state.preFilterKey;
            if (ids.length === 0 || ids.length < COMPOSER_VISIBLE_RECIPIENT_CHIP_LIMIT) {
                return null;
            }
            else if (key) {
                if (this.expandedRecipientFilterKeys.has(key)) {
                    return null;
                }
                else {
                    return composerFilterToken(key, this.resolver.memberSelectionChipLabel(key), ids.length);
                }
            }
            else if (this.expandedEveryoneSet) {
                return null;
            }
            else {
                return composerEveryoneFilterToken("Everyone with an email address", ids.length);
            }
        }
    }
    async applyPreFilterAudienceToTo(): Promise<void> {
        if (this.session.state.recipientMode === RecipientMode.ENTIRE_LIST) {
            this.applyDefaultListIfNeeded();
        }
        else if (this.session.state.brandingMode === BrandingMode.UNBRANDED) {
            this.clearUnsupportedUnbrandedBulkRecipients();
        }
        else {
            const key = this.session.state.preFilterKey;
            const token = ++this.preFilterAudienceToken;
            const selection = await this.pool.filterSelection({
                notificationConfigId: this.session.state.notificationConfig?.id ?? null,
                recipientMode: this.session.state.recipientMode,
                preFilterKey: key,
                narrowListId: this.session.state.narrowListId,
                includeAlreadySent: false,
                keepMemberIds: []
            });
            if (token === this.preFilterAudienceToken && key === this.session.state.preFilterKey) {
                if (key) {
                    this.expandedRecipientFilterKeys.delete(key);
                }
                else {
                    this.expandedEveryoneSet = false;
                }
                await this.onFilteredMemberIdsChange(selection.memberIds);
            }
        }
    }
    private preFilterAudienceToken = 0;
    clearRecipientSelection(): void {
        this.session.state.selectedListId = null;
        this.session.state.narrowListId = null;
        this.session.state.preFilterKey = null;
        this.session.state.selectedMemberIds = [];
        this.session.state.externalRecipients = [];
        this.session.state.ccRecipients = [];
        this.session.state.bccRecipients = [];
        this.expandedRecipientListIds.clear();
        this.expandedRecipientFilterKeys.clear();
        this.expandedEveryoneSet = false;
        this.recipientAddressModeTouched = false;
        this.userPickedRecipientMode = true;
        this.setRecipientMode(RecipientMode.SELECTED_MEMBERS);
        this.session.syncStateToUrl({[StoredValue.LIST_ID]: null}, EMAIL_COMPOSER_RECIPIENT_QUERY_SPECS);
    }
    keepListPeoplePrivate(): void {
        if (this.session.state.narrowListId !== null) {
            const marked = (list: ComposerExternalRecipient[] | null): ComposerExternalRecipient[] =>
                (list ?? []).map(recipient => ({...recipient, fromBulkAudience: true}));
            this.session.state.externalRecipients = marked(this.session.state.externalRecipients);
            this.session.state.ccRecipients = marked(this.session.state.ccRecipients);
            this.session.state.bccRecipients = marked(this.session.state.bccRecipients);
        }
    }
    clearUnsupportedUnbrandedBulkRecipients(): void {
        const allowedListIds = new Set(this.pool.unbrandedCommitteeLists().map(list => list.id));
        const strip = (list: ComposerExternalRecipient[] | null): ComposerExternalRecipient[] => (list ?? []).filter(recipient =>
            !composerRecipientIsExpandableSet(recipient) || (isNumber(recipient.listId) && allowedListIds.has(recipient.listId)));
        this.session.state.externalRecipients = strip(this.session.state.externalRecipients);
        this.session.state.ccRecipients = strip(this.session.state.ccRecipients);
        this.session.state.bccRecipients = strip(this.session.state.bccRecipients);
    }
    async applyUnbrandedListToBcc(): Promise<void> {
        if (this.session.state.narrowListId === null) {
            this.session.state.selectedMemberIds = this.resolver.membersInHeader([
                ...(this.session.state.externalRecipients ?? []),
                ...(this.session.state.ccRecipients ?? []),
                ...(this.session.state.bccRecipients ?? [])
            ]).map(member => member.id).filter((id): id is string => !!id);
        }
        else {
            const narrowListId = this.session.state.narrowListId;
            const subscribed = await this.pool.listMembers(narrowListId);
            const recipients = subscribed
                .map(member => composerRecipientFromMember(member))
                .filter((recipient): recipient is ComposerExternalRecipient => !!recipient);
            if (this.unbrandedPopulateField === RecipientField.TO) {
                this.session.state.externalRecipients = recipients;
            }
            else if (this.unbrandedPopulateField === RecipientField.CC) {
                this.session.state.ccRecipients = recipients;
            }
            else {
                this.session.state.bccRecipients = recipients;
            }
            this.session.state.selectedMemberIds = subscribed
                .map(member => member.id)
                .filter((id): id is string => !!id);
        }
    }
    syncUnbrandedHeadersIntoPicker(): void {
        if (this.session.state.brandingMode === BrandingMode.UNBRANDED && !this.syncingUnbrandedRecipients) {
            const emails = this.resolver.headerEmailSet();
            const ids = this.pool.members()
                .filter(member => member.id && member.email && emails.has(member.email.toLowerCase()))
                .map(member => member.id as string);
            const unchanged = ids.length === this.session.state.selectedMemberIds.length
                && ids.every((id, index) => id === this.session.state.selectedMemberIds[index]);
            if (!unchanged) {
                this.syncingUnbrandedRecipients = true;
                this.session.state.selectedMemberIds = ids;
                this.syncingUnbrandedRecipients = false;
                this.syncRecipientAddressMode();
            }
        }
    }
    async chooseMemberAudience(listId: number | null): Promise<void> {
        await this.setNarrowListId(listId);
        this.onPreFilterKeyChange(null);
    }
    async setNarrowListId(listId: number | null): Promise<void> {
        this.session.state.narrowListId = listId;
        this.expandedRecipientListIds.clear();
        const listMemberIds = listId === null ? null : new Set(await this.pool.listMemberIdsForList(listId));
        this.session.state.selectedMemberIds = listMemberIds === null
            ? this.session.state.selectedMemberIds
            : this.session.state.selectedMemberIds.filter(id => listMemberIds.has(id));
        if (this.session.state.recipientMode === RecipientMode.SELECTED_MEMBERS && listId !== null) {
            await this.addAllFromSelectedList(this.unbrandedPopulateField, true);
        }
        this.session.syncStateToUrl({ [StoredValue.LIST_ID]: listId ?? null }, EMAIL_COMPOSER_RECIPIENT_QUERY_SPECS);
    }
    expandedRecipientListIds = new Set<number>();
    expandedRecipientFilterKeys = new Set<MemberSelection>();
    expandedEveryoneSet = false;
    chooseRecipientMode(mode: RecipientMode): void {
        this.userPickedRecipientMode = true;
        this.setRecipientMode(mode);
    }
    setRecipientMode(mode: RecipientMode): void {
        this.session.state.recipientMode = mode;
        if (mode === RecipientMode.ENTIRE_LIST) {
            this.session.state.preFilterKey = null;
            this.recipientAddressModeTouched = false;
        }
        this.applyDefaultListIfNeeded();
        this.syncSendingChannel();
        this.syncRecipientAddressMode();
        this.session.syncStateToUrl({
            [StoredValue.EMAIL_TYPE]: mode,
            [StoredValue.PRE_FILTER]: mode === RecipientMode.SELECTED_MEMBERS ? this.session.state.preFilterKey ?? null : null
        }, EMAIL_COMPOSER_RECIPIENT_QUERY_SPECS);
    }
    onSendToCommitteeRoleAddressesChange(mode: RecipientAddressMode): void {
        this.recipientAddressModeTouched = true;
        this.session.state.recipientAddressMode = mode;
        this.applyChipSendAddresses();
    }
    syncRecipientAddressMode(): void {
        this.session.state.recipientAddressMode = syncedRecipientAddressMode({
            committeeRoleSendOffered: this.resolver.committeeRoleSendOffered(),
            preselectCommitteeRole: !this.recipientAddressModeTouched && !this.session.inboxReplyContext,
            current: this.session.state.recipientAddressMode
        });
        this.applyChipSendAddresses();
        this.clearCcWhenUnavailable();
    }
    applyChipSendAddresses(): void {
        const roles = this.pool.committeeReferenceData?.committeeMembers() ?? [];
        const mode = this.session.state.recipientAddressMode;
        this.session.state.externalRecipients = composerRecipientsForAddressMode(this.session.state.externalRecipients, this.pool.members(), roles, mode);
        this.session.state.ccRecipients = composerRecipientsForAddressMode(this.session.state.ccRecipients, this.pool.members(), roles, mode);
        this.session.state.bccRecipients = composerRecipientsForAddressMode(this.session.state.bccRecipients, this.pool.members(), roles, mode);
    }
    applyReplyCcSuggestion(single?: ComposerExternalRecipient): void {
        const toApply = single ? [single] : this.replyCcSuggestion;
        const merged = toApply.reduce<ComposerExternalRecipient[]>((recipients, suggestion) => recipients.some(existing => existing.email.toLowerCase() === suggestion.email.toLowerCase())
            ? recipients
            : [...recipients, suggestion], this.session.state.ccRecipients);
        this.session.state.ccRecipients = merged;
        if (single) {
            this.replyCcSuggestion = this.replyCcSuggestion.filter(r => r.email.toLowerCase() !== single.email.toLowerCase());
        }
        else {
            this.replyCcSuggestion = [];
        }
    }
    selectList(list: ListInfo): void {
        if (this.session.state.selectedListId !== list.id) {
            this.recipientAddressModeTouched = false;
        }
        this.session.state.selectedListId = list.id;
        this.syncRecipientAddressMode();
        this.syncSendingChannel();
        this.ensureSelectedListIsOnTo();
        this.session.syncStateToUrl({ [StoredValue.LIST_ID]: list.id ?? null }, EMAIL_COMPOSER_RECIPIENT_QUERY_SPECS);
    }
    onSelectedMemberIdsChange(ids: string[]): void {
        this.session.state.selectedMemberIds = ids;
        this.syncRecipientAddressMode();
    }
    private filteredIdsToken = 0;
    async onFilteredMemberIdsChange(ids: string[]): Promise<void> {
        const current = this.session.state.selectedMemberIds ?? [];
        const token = ++this.filteredIdsToken;
        const showsPeople = ids.length < COMPOSER_VISIBLE_RECIPIENT_CHIP_LIMIT;
        if (showsPeople) {
            await this.pool.ensureMembers(ids);
        }
        if (token === this.filteredIdsToken && !(ids.length === current.length && ids.every((id, index) => id === current[index]))) {
        const people = showsPeople ? this.resolver.memberRecipientsForIds(ids) : [];
        const recipients = this.session.state.brandingMode === BrandingMode.UNBRANDED ? people.map(person => ({...person, fromBulkAudience: true})) : people;
        const recipientCount = showsPeople ? recipients.length : ids.length;
        const listId = this.session.state.recipientMode === RecipientMode.ENTIRE_LIST
            ? this.session.state.selectedListId
            : this.session.state.narrowListId;
        const list = this.pool.nonEmptyLists().find(item => item.id === listId);
        const unbranded = this.session.state.brandingMode === BrandingMode.UNBRANDED;
        const listAllowed = !unbranded || (!!list && this.pool.unbrandedCommitteeLists().some(item => item.id === list.id));
        const existingHasAllowedToken = (this.session.state.externalRecipients ?? [])
            .some(recipient => !!recipient.listId && this.pool.unbrandedCommitteeLists().some(item => item.id === recipient.listId));
        const compactListSelected = listAllowed
            && this.session.state.preFilterKey === null
            && !!list
            && recipientCount >= COMPOSER_VISIBLE_RECIPIENT_CHIP_LIMIT
            && !this.expandedRecipientListIds.has(list.id);
        const filterToken = list && this.session.state.preFilterKey === null ? null : this.filterTokenForIds(ids);
        if (unbranded && !listAllowed) {
            this.session.state.selectedMemberIds = ids;
            this.syncRecipientAddressMode();
        }
        else if (unbranded && existingHasAllowedToken && !compactListSelected) {
            this.session.state.selectedMemberIds = ids;
            this.syncRecipientAddressMode();
        }
        else {
            const displayedRecipients = filterToken
                ? [filterToken]
                : (compactListSelected && list
                    ? [composerListToken(list.id, list.name, recipientCount)]
                    : recipients);
            if (this.unbrandedPopulateField === RecipientField.TO) {
                this.onUnbrandedToChange(displayedRecipients);
            }
            else if (this.unbrandedPopulateField === RecipientField.CC) {
                this.onUnbrandedCcChange(displayedRecipients);
            }
            else {
                this.onUnbrandedBccChange(displayedRecipients);
            }
            this.session.state.selectedMemberIds = ids;
            this.syncRecipientAddressMode();
        }
        }
    }
    onPreFilterKeyChange(key: MemberSelection | null): void {
        this.session.state.preFilterKey = key;
        void this.pool.loadMemberBulkLoadDateMapIfNeeded();
        if (key && this.session.state.narrowListId !== null) {
            this.session.state.narrowListId = null;
            this.session.syncStateToUrl({[StoredValue.LIST_ID]: null}, EMAIL_COMPOSER_RECIPIENT_QUERY_SPECS);
        }
        this.expandedRecipientFilterKeys.clear();
        this.expandedEveryoneSet = false;
        this.applyPreFilterAudienceToTo();
        this.session.syncStateToUrl({ [StoredValue.PRE_FILTER]: key ?? null }, EMAIL_COMPOSER_RECIPIENT_QUERY_SPECS);
    }
    applyRecipientDefaultsFrom(config: NotificationConfig | null, replaceExisting = false): void {
        if (config) {
            const hasList = this.session.state.selectedListId != null;
            const hasMembers = (this.session.state.selectedMemberIds ?? []).length > 0;
            const hasExternal = (this.session.state.externalRecipients ?? []).length > 0;
            const hasPreFilter = this.session.state.preFilterKey != null;
            const configWantsFilter = !!config.defaultMemberSelection
                && config.defaultMemberSelection !== MemberSelection.MAILING_LIST;
            const replaceDefaultListForFilter = configWantsFilter && !this.userPickedRecipientMode;
            if (replaceExisting || replaceDefaultListForFilter || !(hasList || hasMembers || hasExternal || hasPreFilter)) {
                if (replaceExisting) {
                    this.userPickedRecipientMode = false;
                    this.session.state.selectedListId = null;
                    this.session.state.narrowListId = null;
                    this.session.state.externalRecipients = [];
                    this.session.state.ccRecipients = [];
                    this.session.state.bccRecipients = [];
                }
                if (this.session.state.brandingMode === BrandingMode.UNBRANDED) {
                    this.session.state.recipientMode = RecipientMode.SELECTED_MEMBERS;
                    this.session.state.sendingChannel = SendingChannel.TRANSACTIONAL_BATCH;
                    this.session.state.preFilterKey = null;
                    this.session.state.selectedListId = null;
                    this.session.state.narrowListId = null;
                    this.session.state.selectedMemberIds = [];
                    this.expandedRecipientFilterKeys.clear();
                    this.expandedEveryoneSet = false;
                    this.clearUnsupportedUnbrandedBulkRecipients();
                }
                else if (config.defaultMemberSelection === MemberSelection.MAILING_LIST) {
                    this.session.state.recipientMode = RecipientMode.ENTIRE_LIST;
                    this.session.state.preFilterKey = null;
                    if (isNumber(config.defaultListId)) {
                        this.session.state.selectedListId = config.defaultListId;
                    }
                    this.session.state.selectedMemberIds = [];
                    this.applyDefaultListIfNeeded();
                    this.syncSendingChannel();
                }
                else {
                    this.session.state.recipientMode = RecipientMode.SELECTED_MEMBERS;
                    this.session.state.sendingChannel = SendingChannel.TRANSACTIONAL_BATCH;
                    this.session.state.preFilterKey = config.defaultMemberSelection ?? null;
                    this.session.state.selectedListId = null;
                    this.session.state.selectedMemberIds = [];
                    this.session.state.narrowListId = null;
                    this.expandedRecipientFilterKeys.clear();
                    this.expandedEveryoneSet = false;
                    this.applyPreFilterAudienceToTo();
                }
            }
            this.applyForcedMemberSelection();
            this.syncRecipientAddressMode();
        }
    }
    applyForcedMemberSelection(): void {
        if (!(!this.forcedMemberId)) {
            this.session.state.recipientMode = RecipientMode.SELECTED_MEMBERS;
            this.session.state.sendingChannel = SendingChannel.TRANSACTIONAL_BATCH;
            this.session.state.preFilterKey = null;
            this.session.state.selectedMemberIds = [this.forcedMemberId];
            void this.pool.ensureMembers([this.forcedMemberId]);
        }
    }
}
