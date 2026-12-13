import { HttpClient } from "@angular/common/http";
import { InboxImport, InboxImportFolderActionChange, InboxImportHostDetection, InboxImportRequest, InboxImportsResponse, InboxImportStartRequest } from "../../models/inbox-import.model";
import { inject, Injectable } from "@angular/core";
import { NgxLoggerLevel } from "ngx-logger";
import { ApiResponse } from "../../models/api-response.model";
import {
  GoogleCloudSetupStatusView,
  InboxAliasConfigView,
  InboxAliasSummary,
  InboxJunkAccess,
  InboxJunkSweepPreview,
  InboxJunkSweepRequest,
  InboxJunkSweepResult,
  InboxJunkSweepUndoResult,
  InboxMarkJunkRequest,
  InboxMarkJunkResult,
  InboxSenderRuleScope,
  InboxSenderRuleTarget,
  InboxRoleNotificationSetting,
  InboxAccessMode,
  InboxImportAllResponse,
  InboxMailboxConnectionView,
  InboxRescanGeneralResponse,
  InboxPushConfigResponse,
  InboxReplyComposeRequest,
  InboxReplyComposeResponse,
  InboxSyncMode,
  InboxThreadFolder,
  InboxThreadListResponse,
  InboxMessage,
  InboxThreadMessagesResponse,
  InboxUnreadCountsResponse,
  InboxViewScope,
  InboxCalendarReplyRequest,
  InboxCalendarReplyResponse,
  InboxProviderSwitchResult,
  InboxReaderProvider,
  InboxFolderRoleCount,
  InboxFolderRoleCountsResponse,
  InboxThreadRemapRequest,
  InboxThreadRoleChangeRequest,
  InboxThreadRolePreview,
  InboxThreadRoleSelection,
  InboxThreadRemapResponse,
  InboxThreadUpdateResult,
  InboxFolderDeleteContents,
  InboxThreadMoveRequest,
  InboxUserFolderView,
  InboxUserFoldersResponse,
  InboxRoleTypeRenameRequest,
  InboxRoleTypeRenameResponse,
  InboxRoleTypeRenamesResponse,
  InboxThreadCountsByRoleResponse,
  OrphanedInboxThreadsResponse
} from "../../models/inbox.model";
import { Logger, LoggerFactory } from "../logger-factory.service";
import { CommonDataService } from "../common-data-service";
import { UnassignedCommitteeRolesResponse } from "../../models/committee.model";

@Injectable({
  providedIn: "root"
})
export class InboxService {

  private logger: Logger = inject(LoggerFactory).createLogger("InboxService", NgxLoggerLevel.ERROR);
  private http = inject(HttpClient);
  private commonDataService = inject(CommonDataService);
  private BASE_URL = "api/inbox";

  async listImports(): Promise<InboxImport[]> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.get<ApiResponse>(`${this.BASE_URL}/imports`));
    return (response.response as InboxImportsResponse).imports;
  }

  async readImport(id: string): Promise<InboxImport> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.get<ApiResponse>(`${this.BASE_URL}/imports/${encodeURIComponent(id)}`));
    return response.response as InboxImport;
  }

  async detectImportHost(domain: string): Promise<InboxImportHostDetection | null> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.get<ApiResponse>(`${this.BASE_URL}/imports/detect-host`, {params: {domain}}));
    return response.response as InboxImportHostDetection | null;
  }

  async createImport(request: InboxImportRequest): Promise<InboxImport> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.post<ApiResponse>(`${this.BASE_URL}/imports`, request));
    return response.response as InboxImport;
  }

  async rehearseImport(id: string, password: string | null, folders: InboxImportFolderActionChange[] = []): Promise<InboxImport> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.post<ApiResponse>(`${this.BASE_URL}/imports/${encodeURIComponent(id)}/rehearse`, {password, folders}));
    return response.response as InboxImport;
  }

  async startImport(id: string, request: InboxImportStartRequest): Promise<InboxImport> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.post<ApiResponse>(`${this.BASE_URL}/imports/${encodeURIComponent(id)}/start`, request));
    return response.response as InboxImport;
  }

  async stopImport(id: string): Promise<InboxImport> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.post<ApiResponse>(`${this.BASE_URL}/imports/${encodeURIComponent(id)}/stop`, {}));
    return response.response as InboxImport;
  }

  async removeImport(id: string): Promise<InboxImport> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.post<ApiResponse>(`${this.BASE_URL}/imports/${encodeURIComponent(id)}/remove`, {}));
    return response.response as InboxImport;
  }

  async listAliases(): Promise<InboxAliasConfigView[]> {
    return (await this.aliasSummary()).aliases;
  }

  async aliasSummary(): Promise<InboxAliasSummary> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.get<ApiResponse & {configuredAliasCount?: number}>(`${this.BASE_URL}/aliases`)) as ApiResponse & {configuredAliasCount?: number};
    const aliases = (response.response as InboxAliasConfigView[]) ?? [];
    return {aliases, configuredAliasCount: response.configuredAliasCount ?? aliases.length};
  }

  async listAliasesForConfiguration(): Promise<InboxAliasConfigView[]> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.get<ApiResponse>(`${this.BASE_URL}/aliases`, {params: {forConfiguration: "true"}}));
    return response.response as InboxAliasConfigView[];
  }

  async listAliasesForMyAssignments(): Promise<InboxAliasConfigView[]> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.get<ApiResponse>(`${this.BASE_URL}/aliases`, {params: {forMyAssignments: "true"}}));
    return response.response as InboxAliasConfigView[];
  }

  async junkAccess(): Promise<InboxJunkAccess> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.get<ApiResponse>(`${this.BASE_URL}/junk-access`));
    return response.response as InboxJunkAccess;
  }

  async markThreadsJunk(threadIds: string[], scope: InboxSenderRuleScope): Promise<InboxMarkJunkResult> {
    const body: InboxMarkJunkRequest = {threadIds, scope};
    const response = await this.commonDataService.responseFrom(this.logger, this.http.post<ApiResponse>(`${this.BASE_URL}/threads/junk`, body));
    return response.response as InboxMarkJunkResult;
  }

  async previewJunkSweep(targets: InboxSenderRuleTarget[] | null): Promise<InboxJunkSweepPreview> {
    const body: InboxJunkSweepRequest = targets ? {targets} : {};
    const response = await this.commonDataService.responseFrom(this.logger, this.http.post<ApiResponse>(`${this.BASE_URL}/junk-sweep/preview`, body));
    return response.response as InboxJunkSweepPreview;
  }

  async runJunkSweep(targets: InboxSenderRuleTarget[] | null): Promise<InboxJunkSweepResult> {
    const body: InboxJunkSweepRequest = targets ? {targets} : {};
    const response = await this.commonDataService.responseFrom(this.logger, this.http.post<ApiResponse>(`${this.BASE_URL}/junk-sweep`, body));
    return response.response as InboxJunkSweepResult;
  }

  async undoJunkSweep(sweepId: string): Promise<InboxJunkSweepUndoResult> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.post<ApiResponse>(`${this.BASE_URL}/junk-sweep/${encodeURIComponent(sweepId)}/undo`, {}));
    return response.response as InboxJunkSweepUndoResult;
  }

  async setAliasNotifications(roleType: string, enabled: boolean): Promise<InboxAliasConfigView> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.put<ApiResponse>(`${this.BASE_URL}/aliases/${encodeURIComponent(roleType)}/notifications`, {enabled}));
    return response.response as InboxAliasConfigView;
  }

  async setAliasNotificationEmail(roleType: string, email: string | null): Promise<InboxAliasConfigView> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.put<ApiResponse>(`${this.BASE_URL}/aliases/${encodeURIComponent(roleType)}/notification-email`, {email}));
    return response.response as InboxAliasConfigView;
  }

  async setAliasNotificationsBulk(changes: InboxRoleNotificationSetting[]): Promise<void> {
    await this.commonDataService.responseFrom(this.logger, this.http.put<ApiResponse>(`${this.BASE_URL}/aliases/notifications`, {changes}));
  }

  async inboxProviderSwitchStatus(): Promise<InboxProviderSwitchResult> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.get<ApiResponse>(`${this.BASE_URL}/provider-switch`));
    return response.response as InboxProviderSwitchResult;
  }

  async applyInboxProviderSwitch(provider: InboxReaderProvider): Promise<InboxProviderSwitchResult> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.post<ApiResponse>(`${this.BASE_URL}/provider-switch`, {provider}));
    return response.response as InboxProviderSwitchResult;
  }

  async mailboxConnections(): Promise<InboxMailboxConnectionView[]> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.get<ApiResponse>(`${this.BASE_URL}/mailbox-connections`));
    return response.response as InboxMailboxConnectionView[];
  }

  async createMailboxConnection(): Promise<InboxMailboxConnectionView> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.post<ApiResponse>(`${this.BASE_URL}/mailbox-connections`, {}));
    return response.response as InboxMailboxConnectionView;
  }

  async deleteMailboxConnection(mailboxConnectionId: string): Promise<number> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.delete<ApiResponse>(`${this.BASE_URL}/mailbox-connections/${mailboxConnectionId}`));
    return (response.response as { deletedCount: number }).deletedCount;
  }

  async updateAccessMode(mailboxConnectionId: string, accessMode: InboxAccessMode): Promise<InboxMailboxConnectionView> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.put<ApiResponse>(`${this.BASE_URL}/mailbox-connections/${mailboxConnectionId}/access-mode`, {accessMode}));
    return response.response as InboxMailboxConnectionView;
  }

  async updateSyncMode(mailboxConnectionId: string, syncMode: InboxSyncMode, pubsubTopicName: string | null = null): Promise<InboxMailboxConnectionView> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.put<ApiResponse>(`${this.BASE_URL}/mailbox-connections/${mailboxConnectionId}/sync-mode`, {syncMode, pubsubTopicName}));
    return response.response as InboxMailboxConnectionView;
  }

  async updateImportAllMessages(mailboxConnectionId: string, importAllMessages: boolean): Promise<InboxImportAllResponse> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.put<ApiResponse>(`${this.BASE_URL}/mailbox-connections/${mailboxConnectionId}/import-all`, {importAllMessages}));
    return response.response as InboxImportAllResponse;
  }

  async rescanGeneralMailbox(mailboxConnectionId: string): Promise<InboxRescanGeneralResponse> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.post<ApiResponse>(`${this.BASE_URL}/mailbox-connections/${mailboxConnectionId}/rescan-general`, {}));
    return response.response as InboxRescanGeneralResponse;
  }

  async startGoogleCloudSetup(projectId: string, topicName: string, subscriptionName?: string): Promise<string> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.post<ApiResponse>(`${this.BASE_URL}/oauth/setup/start`, {projectId, topicName, subscriptionName}));
    return (response.response as {consentUrl: string}).consentUrl;
  }

  async googleCloudSetupStatus(): Promise<GoogleCloudSetupStatusView | null> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.get<ApiResponse>(`${this.BASE_URL}/oauth/setup/status`));
    return response.response as GoogleCloudSetupStatusView | null;
  }

  async pushConfig(): Promise<InboxPushConfigResponse> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.get<ApiResponse>(`${this.BASE_URL}/pubsub/push-config`));
    return response.response as InboxPushConfigResponse;
  }

  async unreadCounts(scope: InboxViewScope | null = null): Promise<InboxUnreadCountsResponse> {
    const url = scope ? `${this.BASE_URL}/unread-counts?scope=${encodeURIComponent(scope)}` : `${this.BASE_URL}/unread-counts`;
    const response = await this.commonDataService.responseFrom(this.logger, this.http.get<ApiResponse>(url));
    return response.response as InboxUnreadCountsResponse;
  }

  async startOauth(mailboxConnectionId: string): Promise<string> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.get<ApiResponse>(`${this.BASE_URL}/oauth/start?mailboxConnectionId=${encodeURIComponent(mailboxConnectionId)}`));
    return (response.response as { consentUrl: string }).consentUrl;
  }

  async syncConnection(mailboxConnectionId: string): Promise<number> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.post<ApiResponse>(`${this.BASE_URL}/mailbox-connections/${mailboxConnectionId}/sync`, {}));
    return (response.response as { importedCount: number }).importedCount;
  }

  async listFolders(allFolders = false): Promise<InboxUserFoldersResponse> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.get<ApiResponse>(`${this.BASE_URL}/folders`, {params: allFolders ? {allFolders: true} : {}}));
    return response.response as InboxUserFoldersResponse;
  }

  async createFolder(name: string, parentId: string | null = null, roleType: string | null = null): Promise<InboxUserFolderView> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.post<ApiResponse>(`${this.BASE_URL}/folders`, {name, parentId, roleType}));
    return response.response as InboxUserFolderView;
  }

  async renameFolder(folderId: string, name: string): Promise<InboxUserFolderView> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.put<ApiResponse>(`${this.BASE_URL}/folders/${encodeURIComponent(folderId)}`, {name}));
    return response.response as InboxUserFolderView;
  }

  async moveFolder(folderId: string, parentId: string | null): Promise<InboxUserFolderView> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.put<ApiResponse>(`${this.BASE_URL}/folders/${encodeURIComponent(folderId)}/parent`, {parentId}));
    return response.response as InboxUserFolderView;
  }

  async setFolderRoles(folderId: string, roleTypes: string[]): Promise<InboxUserFolderView> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.put<ApiResponse>(`${this.BASE_URL}/folders/${encodeURIComponent(folderId)}/role`, {roleTypes}));
    return response.response as InboxUserFolderView;
  }

  async deleteFolder(folderId: string, contents: InboxFolderDeleteContents): Promise<void> {
    await this.commonDataService.responseFrom(this.logger, this.http.delete<ApiResponse>(`${this.BASE_URL}/folders/${encodeURIComponent(folderId)}?contents=${encodeURIComponent(contents)}`));
  }

  async moveThreadsToFolder(threadIds: string[], userFolderId: string | null): Promise<InboxThreadUpdateResult> {
    const body: InboxThreadMoveRequest = {threadIds, userFolderId};
    const response = await this.commonDataService.responseFrom(this.logger, this.http.post<ApiResponse>(`${this.BASE_URL}/threads/move`, body));
    return response.response as InboxThreadUpdateResult;
  }

  async listThreads(roleType: string | null = null, scope: InboxViewScope | null = null, unreadOnly: boolean = false, limit: number | null = null, folder: InboxThreadFolder | null = null, offset: number | null = null, search: string | null = null, userFolderId: string | null = null, junkSweepId: string | null = null): Promise<InboxThreadListResponse> {
    const params: string[] = [];
    if (junkSweepId) {
      params.push(`junkSweepId=${encodeURIComponent(junkSweepId)}`);
    }
    if (search?.trim()) {
      params.push(`search=${encodeURIComponent(search.trim())}`);
    }
    if (folder) {
      params.push(`folder=${encodeURIComponent(folder)}`);
    }
    if (userFolderId) {
      params.push(`userFolderId=${encodeURIComponent(userFolderId)}`);
    }
    if (roleType) {
      params.push(`roleType=${encodeURIComponent(roleType)}`);
    }
    if (scope) {
      params.push(`scope=${encodeURIComponent(scope)}`);
    }
    if (unreadOnly) {
      params.push("unreadOnly=true");
    }
    if (limit) {
      params.push(`limit=${limit}`);
    }
    if (offset) {
      params.push(`offset=${offset}`);
    }
    const query = params.length > 0 ? `?${params.join("&")}` : "";
    const response = await this.commonDataService.responseFrom(this.logger, this.http.get<ApiResponse>(`${this.BASE_URL}/threads${query}`));
    return response.response as InboxThreadListResponse;
  }

  async orphanedThreads(): Promise<OrphanedInboxThreadsResponse> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.get<ApiResponse>(`${this.BASE_URL}/orphaned-threads`));
    return response.response as OrphanedInboxThreadsResponse;
  }

  async renameRoleTypes(renames: InboxRoleTypeRenameRequest[]): Promise<InboxRoleTypeRenameResponse[]> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.post<ApiResponse>(`${this.BASE_URL}/role-type-renamed`, {renames}));
    return (response.response as InboxRoleTypeRenamesResponse).renames;
  }

  async threadCountsByRole(): Promise<Record<string, number>> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.get<ApiResponse>(`${this.BASE_URL}/thread-counts-by-role`));
    return (response.response as InboxThreadCountsByRoleResponse).countsByRoleType ?? {};
  }

  async unassignedCommitteeRoles(): Promise<UnassignedCommitteeRolesResponse> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.get<ApiResponse>(`${this.BASE_URL}/unassigned-roles`));
    return response.response as UnassignedCommitteeRolesResponse;
  }

  async remapThreads(request: InboxThreadRemapRequest): Promise<InboxThreadRemapResponse> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.post<ApiResponse>(`${this.BASE_URL}/orphaned-threads/remap`, request));
    return response.response as InboxThreadRemapResponse;
  }

  async folderRoleCounts(): Promise<InboxFolderRoleCount[]> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.get<ApiResponse>(`${this.BASE_URL}/folder-role-counts`));
    return (response.response as InboxFolderRoleCountsResponse).counts ?? [];
  }

  async previewThreadRoleChange(selection: InboxThreadRoleSelection): Promise<InboxThreadRolePreview> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.post<ApiResponse>(`${this.BASE_URL}/threads/role/preview`, selection));
    return response.response as InboxThreadRolePreview;
  }

  async changeThreadRole(request: InboxThreadRoleChangeRequest): Promise<InboxThreadRemapResponse> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.post<ApiResponse>(`${this.BASE_URL}/threads/role`, request));
    return response.response as InboxThreadRemapResponse;
  }

  async restoreThreadsToInbox(threadIds: string[]): Promise<InboxThreadUpdateResult> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.post<ApiResponse>(`${this.BASE_URL}/orphaned-threads/restore-to-inbox`, {threadIds}));
    return response.response as InboxThreadUpdateResult;
  }

  async getThread(threadId: string, roleType: string | null = null): Promise<InboxThreadMessagesResponse> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.get<ApiResponse>(`${this.BASE_URL}/threads/${encodeURIComponent(threadId)}`, {params: roleType ? {roleType} : {}}));
    return response.response as InboxThreadMessagesResponse;
  }

  async getThreadMessage(threadId: string, messageId: string): Promise<InboxMessage> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.get<ApiResponse>(`${this.BASE_URL}/threads/${encodeURIComponent(threadId)}/messages/${encodeURIComponent(messageId)}`));
    return response.response as InboxMessage;
  }

  async viewInBrowserUrl(threadId: string, messageId: string): Promise<string | null> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.get<ApiResponse>(`${this.BASE_URL}/threads/${encodeURIComponent(threadId)}/messages/${encodeURIComponent(messageId)}/view-in-browser-url`));
    return (response.response as string | null) || null;
  }

  async markThreadRead(threadId: string): Promise<void> {
    await this.commonDataService.responseFrom(this.logger, this.http.post<ApiResponse>(`${this.BASE_URL}/threads/${threadId}/mark-read`, {}));
  }

  async markThreadUnread(threadId: string): Promise<void> {
    await this.commonDataService.responseFrom(this.logger, this.http.post<ApiResponse>(`${this.BASE_URL}/threads/${threadId}/mark-unread`, {}));
  }

  async deleteThread(threadId: string): Promise<void> {
    await this.commonDataService.responseFrom(this.logger, this.http.delete<ApiResponse>(`${this.BASE_URL}/threads/${threadId}`));
  }

  async permanentlyDeleteThreads(threadIds: string[]): Promise<InboxThreadUpdateResult> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.post<ApiResponse>(`${this.BASE_URL}/threads/delete`, {threadIds}));
    return response.response as InboxThreadUpdateResult;
  }

  async restoreThread(threadId: string): Promise<void> {
    await this.commonDataService.responseFrom(this.logger, this.http.post<ApiResponse>(`${this.BASE_URL}/threads/${threadId}/restore`, {}));
  }

  async moveThreadToInbox(threadId: string): Promise<void> {
    await this.commonDataService.responseFrom(this.logger, this.http.post<ApiResponse>(`${this.BASE_URL}/threads/${threadId}/move-to-inbox`, {}));
  }

  async composeReply(threadId: string, request: InboxReplyComposeRequest): Promise<InboxReplyComposeResponse> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.post<ApiResponse>(`${this.BASE_URL}/threads/${threadId}/compose-reply`, request));
    return response.response as InboxReplyComposeResponse;
  }

  async sendCalendarReply(threadId: string, request: InboxCalendarReplyRequest): Promise<InboxCalendarReplyResponse> {
    const response = await this.commonDataService.responseFrom(this.logger, this.http.post<ApiResponse>(`${this.BASE_URL}/threads/${threadId}/calendar-reply`, request));
    return response.response as InboxCalendarReplyResponse;
  }
}
