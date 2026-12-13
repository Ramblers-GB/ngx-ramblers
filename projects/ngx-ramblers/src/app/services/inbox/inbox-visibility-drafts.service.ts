import { inject, Injectable } from "@angular/core";
import { InboxFolderVisibilityDraft, InboxPrivacyMode, InboxUserFolderView, SPECIAL_INBOX_TYPES } from "../../models/inbox.model";
import { InboxRoleVisibility, SystemConfig } from "../../models/system.model";
import { inboxFolderAccessFor } from "../../functions/inbox-folder-tree";
import { extractErrorMessage } from "../../functions/strings";
import { CommitteeConfigService } from "../committee/commitee-config.service";
import { SystemConfigService } from "../system/system-config.service";
import { InboxService } from "./inbox.service";

@Injectable()
export class InboxVisibilityDraftsService {
  private inboxService = inject(InboxService);
  private committeeConfigService = inject(CommitteeConfigService);
  private systemConfigService = inject(SystemConfigService);
  private inboxes = new Map<string, InboxRoleVisibility>();
  private folders = new Map<string, InboxFolderVisibilityDraft>();
  privacyMode: InboxPrivacyMode | null = null;

  hasChanges(): boolean {
    return this.inboxes.size > 0 || this.folders.size > 0 || this.privacyMode !== null;
  }

  inbox(roleType: string): InboxRoleVisibility | null {
    return this.inboxes.get(roleType) ?? null;
  }

  folder(folderId: string): InboxFolderVisibilityDraft | null {
    return this.folders.get(folderId) ?? null;
  }

  changeInbox(roleType: string, visibility: InboxRoleVisibility): void {
    this.inboxes.set(roleType, visibility);
  }

  changeFolder(draft: InboxFolderVisibilityDraft): void {
    this.folders.set(draft.folder.id, draft);
  }

  discard(): void {
    this.inboxes.clear();
    this.folders.clear();
    this.privacyMode = null;
  }

  async save(systemConfig: SystemConfig): Promise<void> {
    const withoutRoles = [...this.folders.values()].filter(draft => !draft.visibleToAll && draft.roleTypes.length === 0).map(draft => draft.folder.name);
    if (withoutRoles.length > 0) {
      throw new Error(`Nothing was saved. Tick at least one role, or All role-holders, for: ${withoutRoles.join(", ")}`);
    }
    await this.saveRoles();
    await this.saveSystem(systemConfig);
    await [...this.folders.values()].reduce<Promise<void>>((previous, draft) => previous.then(() => this.saveFolder(draft)), Promise.resolve());
  }

  private async saveRoles(): Promise<void> {
    const changes = new Map([...this.inboxes].filter(([roleType]) => !SPECIAL_INBOX_TYPES.includes(roleType)));
    if (changes.size > 0) {
      await this.committeeConfigService.saveInboxVisibility(changes);
      this.clearSaved(changes);
    }
  }

  private async saveSystem(systemConfig: SystemConfig): Promise<void> {
    const changes = new Map([...this.inboxes].filter(([roleType]) => SPECIAL_INBOX_TYPES.includes(roleType)));
    const privacyMode = this.privacyMode;
    if (systemConfig && (changes.size > 0 || privacyMode !== null)) {
      const inbox = systemConfig.inbox;
      await this.systemConfigService.saveConfig({
        ...systemConfig,
        inbox: {
          ...inbox,
          privacyMode: privacyMode ?? inbox?.privacyMode,
          specialVisibility: {...inbox?.specialVisibility, ...Object.fromEntries(changes)}
        }
      });
      this.clearSaved(changes);
      this.privacyMode = this.privacyMode === privacyMode ? null : this.privacyMode;
    }
  }

  private async saveFolder(draft: InboxFolderVisibilityDraft): Promise<void> {
    try {
      await this.inboxService.setFolderRoles(draft.folder.id, draft.roleTypes);
    } catch (error) {
      throw new Error(`The ${draft.folder.name} folder was not changed. ${extractErrorMessage(error)}`);
    }
    Object.assign(draft.folder, inboxFolderAccessFor(draft.roleTypes, draft.folder.roleType));
    if (this.folders.get(draft.folder.id) === draft) {
      this.folders.delete(draft.folder.id);
    }
  }

  private clearSaved(saved: Map<string, InboxRoleVisibility>): void {
    saved.forEach((visibility, roleType) => {
      if (this.inboxes.get(roleType) === visibility) {
        this.inboxes.delete(roleType);
      }
    });
  }
}
