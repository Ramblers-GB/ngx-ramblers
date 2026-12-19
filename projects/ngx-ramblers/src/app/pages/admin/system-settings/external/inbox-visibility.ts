import { Component, inject, Input, OnInit } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faCircleExclamation, faCopy, faPaste } from "@fortawesome/free-solid-svg-icons";
import { TooltipDirective } from "ngx-bootstrap/tooltip";
import { NgxLoggerLevel } from "ngx-logger";
import { CommitteeMember, RoleType } from "../../../../models/committee.model";
import { uniqueCommitteeMembersByType } from "../../../../functions/committee-members";
import { LoggerFactory } from "../../../../services/logger-factory.service";
import { groupBy, sumBy, toPairs, uniq } from "es-toolkit/compat";
import { CopiedInboxVisibility, InboxFolderRoleCount, InboxPrivacyMode, InboxRoleCount, InboxUserFolderView, InboxVisibilityRow, InboxVisibilitySection, SPECIAL_INBOX_TYPES } from "../../../../models/inbox.model";
import { compareInboxFolderNames, inboxFolderAccessFor, inboxFolderDescendantIds, inboxFolderRoleTypes } from "../../../../functions/inbox-folder-tree";
import { inboxNamesSummary, inboxUnreadableMail } from "../../../../functions/inbox-readership";
import { InboxService } from "../../../../services/inbox/inbox.service";
import { InboxVisibilityDraftsService } from "../../../../services/inbox/inbox-visibility-drafts.service";
import { extractErrorMessage } from "../../../../functions/strings";
import { AlertTarget } from "../../../../models/alert-target.model";
import { AlertInstance, NotifierService } from "../../../../services/notifier.service";
import { AlertTargetMessageComponent } from "../../../../modules/common/alert-panel/alert-target-message";

@Component({
  selector: "app-inbox-visibility",
  imports: [CommonModule, FormsModule, FontAwesomeModule, TooltipDirective, AlertTargetMessageComponent],
  styles: [`
    .inbox-visibility-matrix
      th, td
        white-space: nowrap
      thead th
        vertical-align: bottom
      thead th.reader-column
        position: relative
        padding: 0
      thead th.reader-column::before
        content: ""
        position: absolute
        right: 100%
        bottom: 0
        width: 800px
        height: 1px
        background-color: rgba(0, 0, 0, 0.28)
        transform: rotate(30deg)
        transform-origin: right bottom
      thead th.corner-cell
        position: relative
        width: 1px
      .reader-heading
        position: absolute
        right: calc(50% + 32px)
        bottom: 10px
        line-height: 1
        transform: rotate(30deg)
        transform-origin: right bottom
        white-space: nowrap
        font-weight: 600
        font-size: 0.72rem
        text-align: right
        max-width: 720px
        overflow: hidden
        text-overflow: ellipsis
      .anno-can-be-seen
        position: absolute
        right: calc(50% + 131px)
        bottom: 66px
        line-height: 1
        transform: rotate(30deg)
        transform-origin: right bottom
        color: #697273
        font-size: 0.82rem
        font-style: italic
        white-space: nowrap
        text-shadow: 0 0 3px rgb(228, 240, 232), 0 0 3px rgb(228, 240, 232), 0 0 5px rgb(228, 240, 232), 0 0 7px rgb(228, 240, 232)
      .anno-arrow
        display: inline-block
      .anno-this-role
        position: absolute
        bottom: 5px
        left: 8px
        font-size: 0.85rem
        font-style: italic
        opacity: 0.75
        white-space: nowrap
      tbody th.section-row
        padding: 14px 12px 8px
        font-weight: 700
        border-top: 1px solid rgba(0, 0, 0, 0.12)
      td.check-cell
        text-align: center
        padding: 8px 4px
        border-left: 1px solid rgba(0, 0, 0, 0.12)
      td.inbox-name
        width: 1px
        font-weight: 500
      td.inbox-name .name-label
        display: inline-block
        width: 300px
        white-space: normal
        overflow-wrap: break-word
        line-height: 1.3
      td.inbox-name .unreadable-mail
        width: 300px
        margin: 6px 0 0
        padding: 6px 8px
        white-space: normal
        font-size: 0.8rem
        font-weight: 400
        line-height: 1.3
      td.inbox-name .row-actions
        margin-top: 5px
        display: flex
        gap: 14px
      td.inbox-name .row-action
        cursor: pointer
        color: #9aa5a2
        font-size: 0.8rem
      td.inbox-name .row-action:hover
        color: rgb(99, 134, 110)
      td.inbox-name .row-action.active
        color: rgb(99, 134, 110)
      td.inbox-name .row-action.disabled
        opacity: 0.3
        pointer-events: none
  `],
  template: `
    @if (participatingRoles().length) {
      <p class="text-muted small mb-3">
        @if (showInboxes) {
          Each <strong>row</strong> is a role's inbox or a mail folder; each <strong>column</strong> is a role that could see it. Tick <strong>All role-holders</strong> to share a row with the whole committee, or click it again to untick everyone, then tick the roles you want. Use <strong>Copy</strong> and <strong>Paste</strong> to give another row the same choices. Whoever holds a role always sees their own inbox.
        } @else {
          Each <strong>row</strong> is a mail folder; each <strong>column</strong> is a role that could see it.
        }
        @if (folders.length) {
          A mail folder's row covers the folders inside it.
          @if (showInboxes) {
            Everyone whose role is ticked can read all the emails in the folder, but not the rest of the inbox they came to. With <strong>All role-holders</strong> ticked, each email is seen only by people who can read the inbox it came to.
          } @else {
            Each email is seen only by people who hold the role it came to.
          }
        }
      </p>
      <div class="ngx-data-table-card">
        <table class="ngx-data-table inbox-visibility-matrix">
          <thead>
            <tr>
              <th scope="col" class="corner-cell" [style.height.px]="headerHeightPx()">
                <span class="anno-this-role">{{ showInboxes ? "This role's emails" : "This folder" }} &darr;</span>
              </th>
              <th scope="col" class="reader-column first-reader" [style.height.px]="headerHeightPx()">
                <span class="anno-can-be-seen">Can be seen by <span class="anno-arrow">&rarr;</span></span>
                <span class="reader-heading">All role-holders</span>
              </th>
              @for (reader of readerRoles(); track reader.type) {
                <th scope="col" class="reader-column" [style.height.px]="headerHeightPx()"><span class="reader-heading" [tooltip]="roleLabel(reader)" container="body">{{ roleLabel(reader) }}</span></th>
              }
            </tr>
          </thead>
          <tbody>
            @for (section of sections(); track section.heading) {
              @if (section.heading) {
                <tr>
                  <th scope="rowgroup" class="section-row" [attr.colspan]="readerRoles().length + 2">{{ section.heading }}</th>
                </tr>
              }
              @for (row of section.rows; track row.key) {
                <tr>
                  <td class="inbox-name">
                    <span class="name-label">{{ row.label }}
                      @if (readersNote(row); as note) {
                        <span class="d-block text-muted small fw-normal">{{ note }}</span>
                      }
                    </span>
                    @if (stillSharedFolders(row); as shared) {
                      <div class="alert alert-warning d-flex align-items-start unreadable-mail">
                        <fa-icon [icon]="faCircleExclamation" class="me-2 mt-1"/>
                        <div>
                          <strong class="d-block">Some folders are still shared</strong>
                          @for (line of shared; track line) {
                            <div>{{ line }}</div>
                          }
                          <div>To stop that, untick them on those folders' rows too.</div>
                        </div>
                      </div>
                    }
                    @if (unreadableMail(row); as hidden) {
                      <div class="alert alert-warning d-flex align-items-start unreadable-mail">
                        <fa-icon [icon]="faCircleExclamation" class="me-2 mt-1"/>
                        <div>
                          <strong class="d-block">Some emails can't be read</strong>
                          @for (line of hidden; track line) {
                            <div>{{ line }}</div>
                          }
                          @if (showInboxes) {
                            <div>To share every email, untick All role-holders and tick the roles instead.</div>
                          }
                        </div>
                      </div>
                    }
                    <div class="row-actions">
                      <fa-icon [icon]="faCopy" class="row-action"
                        [class.active]="copied?.key === row.key"
                        tooltip="Copy who can see this" container="body" (click)="copyRow(row)"></fa-icon>
                      <fa-icon [icon]="faPaste" class="row-action"
                        [class.disabled]="!copied"
                        tooltip="Paste the copied choices here" container="body" (click)="pasteRow(row)"></fa-icon>
                    </div>
                  </td>
                  <td class="check-cell" [tooltip]="allBoxTooltip(row)" container="body">
                    <input type="checkbox" class="form-check-input"
                      [id]="'inbox-visible-all-' + row.key"
                      [attr.aria-label]="row.label + ' can be seen by all role-holders'"
                      [checked]="row.visibleToAll"
                      [indeterminate]="someRolesChosen(row)"
                      (change)="nextAllState(row, $event)">
                  </td>
                  @for (reader of readerRoles(); track reader.type) {
                    <td class="check-cell" [tooltip]="roleLabel(reader)" container="body">
                      <input type="checkbox" class="form-check-input"
                        [id]="'inbox-visible-' + row.key + '-' + reader.type"
                        [attr.aria-label]="row.label + ' can be seen by ' + roleLabel(reader)"
                        [checked]="canRead(row, reader)"
                        [disabled]="cellDisabled(row, reader)"
                        (change)="toggleReader(row, reader, $event)">
                    </td>
                  }
                </tr>
              }
            }
          </tbody>
        </table>
      </div>
      <app-alert-target-message class="d-block mt-2" [target]="notifyTarget"/>
    } @else {
      <div class="text-muted small">Add committee roles first, then set which roles can read each inbox here.</div>
    }`
})
export class InboxVisibilityComponent implements OnInit {
  private logger = inject(LoggerFactory).createLogger("InboxVisibilityComponent", NgxLoggerLevel.ERROR);
  private inboxService = inject(InboxService);
  protected drafts = inject(InboxVisibilityDraftsService);
  private notifierService = inject(NotifierService);
  @Input() roles: CommitteeMember[] = [];
  @Input() showInboxes = true;
  @Input() showFolders = false;
  protected readonly faCopy = faCopy;
  protected readonly faPaste = faPaste;
  protected readonly faCircleExclamation = faCircleExclamation;
  protected notifyTarget: AlertTarget = {};
  private notify: AlertInstance = this.notifierService.createAlertInstance(this.notifyTarget);
  folders: InboxUserFolderView[] = [];
  private nestedFolders = new Map<string, InboxUserFolderView[]>();
  private mailByFolder = new Map<string, InboxRoleCount[]>();
  copied: CopiedInboxVisibility | null = null;

  async ngOnInit(): Promise<void> {
    if (this.showFolders) {
      try {
        await this.loadFolders();
      } catch (error) {
        this.notify.error({title: "Mail folders could not be listed", message: extractErrorMessage(error), continue: true});
      }
    }
  }

  participatingRoles(): CommitteeMember[] {
    return uniqueCommitteeMembersByType((this.roles ?? []).filter(role => role.type && !role.vacant));
  }

  readerRoles(): CommitteeMember[] {
    return this.participatingRoles().filter(role => role.roleType !== RoleType.SYSTEM_ROLE);
  }

  sections(): InboxVisibilitySection[] {
    return [
      {heading: null, rows: this.showInboxes ? this.participatingRoles().map(role => this.inboxRow(role)) : []},
      {heading: "Mail folders", rows: this.folders.map(folder => this.folderRow(folder))}
    ].filter(section => section.rows.length > 0);
  }

  inboxRow(inboxRole: CommitteeMember): InboxVisibilityRow {
    const visibility = this.drafts.inbox(inboxRole.type) ?? inboxRole;
    return {
      key: inboxRole.type,
      label: this.rowLabel(inboxRole),
      ownRoleType: inboxRole.type,
      visibleToAll: visibility.inboxVisibleToAllRoles !== false,
      roleTypes: visibility.inboxVisibleToRoleTypes ?? [],
      folder: null
    };
  }

  folderRow(folder: InboxUserFolderView): InboxVisibilityRow {
    const draft = this.drafts.folder(folder.id);
    const roleTypes = draft?.roleTypes ?? inboxFolderRoleTypes(folder);
    return {
      key: `folder-${folder.id}`,
      label: folder.name,
      ownRoleType: null,
      visibleToAll: draft?.visibleToAll ?? roleTypes.length === 0,
      roleTypes,
      folder
    };
  }

  roleLabel(role: CommitteeMember): string {
    return role.description || role.fullName || role.type;
  }

  rowLabel(role: CommitteeMember): string {
    const description = role.description;
    const name = role.fullName;
    return description && name && description !== name ? `${description} (${name})` : (description || name || role.type);
  }

  headerHeightPx(): number {
    const charPx = 6.3;
    const maxWidthPx = 720;
    const riseFor = (text: string, bottomPx: number): number => bottomPx + Math.min(text.length * charPx, maxWidthPx) / 2;
    const labelRises = ["All role-holders", ...this.readerRoles().map(role => this.roleLabel(role))].map(text => riseFor(text, 10));
    return Math.round(Math.max(riseFor("Can be seen by →", 66), ...labelRises) + 24);
  }

  canRead(row: InboxVisibilityRow, reader: CommitteeMember): boolean {
    return row.ownRoleType === reader.type || row.visibleToAll || row.roleTypes.includes(reader.type);
  }

  readersNote(row: InboxVisibilityRow): string | null {
    const readerTypes = this.readerRoles().map(role => role.type);
    const withoutColumn = this.roles.filter(role => row.roleTypes.includes(role.type) && !readerTypes.includes(role.type)).map(role => this.roleLabel(role));
    const inboxHasReader = !row.folder && readerTypes.includes(row.ownRoleType);
    if (row.visibleToAll || inboxHasReader) {
      return null;
    } else if (row.roleTypes.length === 0) {
      return "Choose at least one role";
    } else if (!row.folder) {
      return null;
    } else {
      return withoutColumn.length > 0 ? `Also seen by ${withoutColumn.join(", ")}` : null;
    }
  }

  unreadableMail(row: InboxVisibilityRow): string[] | null {
    const owners = row.folder ? this.mailByFolder.get(row.folder.id) ?? [] : [];
    const chosen = row.visibleToAll || row.roleTypes.length > 0;
    const total = sumBy(owners, owner => owner.count);
    const privacyMode = this.showInboxes ? InboxPrivacyMode.CONFIGURABLE : InboxPrivacyMode.PRIVATE;
    const lines = chosen && total > 0
      ? inboxUnreadableMail(inboxFolderAccessFor(row.visibleToAll ? [] : row.roleTypes, row.folder.roleType), owners, this.rolesWithDrafts(), privacyMode)
        .map(hidden => `${inboxNamesSummary(hidden.names)} can't read ${hidden.count} of ${total}. They belong to ${this.roleLabels(hidden.ownerRoleTypes)}.`)
      : [];
    return lines.length > 0 ? lines : null;
  }

  stillSharedFolders(row: InboxVisibilityRow): string[] | null {
    const saved = this.roles.find(role => role.type === row.ownRoleType);
    const removed = !row.folder && saved && this.drafts.inbox(row.ownRoleType)
      ? this.readerRoles().filter(reader => this.canRead({...row, visibleToAll: saved.inboxVisibleToAllRoles !== false, roleTypes: saved.inboxVisibleToRoleTypes ?? []}, reader) && !this.canRead(row, reader))
      : [];
    const lines = removed
      .map(reader => ({reader, folders: this.folders.filter(folder => this.folderShares(folder, reader.type, row.ownRoleType)).map(folder => folder.name)}))
      .filter(item => item.folders.length > 0)
      .map(item => `${this.roleLabel(item.reader)} can still read this inbox's emails in ${item.folders.join(", ")}.`);
    return lines.length > 0 ? lines : null;
  }

  private folderShares(folder: InboxUserFolderView, readerType: string, ownerType: string): boolean {
    const draft = this.drafts.folder(folder.id);
    const roleTypes = draft
      ? [draft.visibleToAll ? [] : draft.roleTypes]
      : [folder, ...(this.nestedFolders.get(folder.id) ?? [])].map(item => inboxFolderRoleTypes(item));
    const holdsMail = (this.mailByFolder.get(folder.id) ?? []).some(owner => owner.roleType === ownerType && owner.count > 0);
    return roleTypes.some(types => types.includes(readerType) && (holdsMail || types.includes(ownerType)));
  }

  private rolesWithDrafts(): CommitteeMember[] {
    return this.roles.map(role => ({...role, ...this.drafts.inbox(role.type)}));
  }

  private roleLabels(roleTypes: string[]): string {
    return this.roles.filter(role => roleTypes.includes(role.type)).map(role => this.roleLabel(role)).join(", ");
  }

  cellDisabled(row: InboxVisibilityRow, reader: CommitteeMember): boolean {
    return row.ownRoleType === reader.type || row.visibleToAll;
  }

  someRolesChosen(row: InboxVisibilityRow): boolean {
    return !row.visibleToAll && row.roleTypes.length > 0;
  }

  allBoxTooltip(row: InboxVisibilityRow): string {
    if (row.visibleToAll) {
      return "All role-holders. Click to untick every role";
    } else {
      return this.someRolesChosen(row) ? "Chosen roles only. Click to untick every role" : "No roles ticked. Click for all role-holders";
    }
  }

  nextAllState(row: InboxVisibilityRow, event: Event): void {
    const box = event.target as HTMLInputElement;
    const everyone = !row.visibleToAll && !this.someRolesChosen(row);
    this.applyVisibility(row, everyone, []);
    box.checked = everyone;
    box.indeterminate = false;
  }

  toggleReader(row: InboxVisibilityRow, reader: CommitteeMember, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.applyVisibility(row, false, checked ? [...row.roleTypes, reader.type] : row.roleTypes.filter(type => type !== reader.type));
  }

  copyRow(row: InboxVisibilityRow): void {
    const committeeRoleTypes = (this.roles ?? []).map(role => role.type).filter(roleType => !SPECIAL_INBOX_TYPES.includes(roleType));
    this.copied = {key: row.key, all: row.visibleToAll, roleTypes: uniq([row.ownRoleType, ...row.roleTypes]).filter(roleType => committeeRoleTypes.includes(roleType))};
    this.logger.info("copyRow", this.copied);
  }

  pasteRow(row: InboxVisibilityRow): void {
    if (this.copied) {
      this.applyVisibility(row, this.copied.all, this.copied.all ? [] : this.copied.roleTypes);
    }
  }

  private applyVisibility(row: InboxVisibilityRow, everyone: boolean, roleTypes: string[]): void {
    const chosen = uniq(roleTypes).filter(type => type !== row.ownRoleType);
    if (row.folder) {
      this.drafts.changeFolder({folder: row.folder, visibleToAll: everyone, roleTypes: chosen});
    } else {
      this.drafts.changeInbox(row.ownRoleType, {inboxVisibleToAllRoles: everyone, inboxVisibleToRoleTypes: chosen});
    }
  }

  private async loadFolders(): Promise<void> {
    const folders = (await this.inboxService.listFolders(true)).folders;
    this.folders = folders.filter(folder => !folder.parentId).sort(compareInboxFolderNames);
    this.nestedFolders = new Map(this.folders.map(folder => [folder.id, folders.filter(item => inboxFolderDescendantIds(folder.id, folders).includes(item.id))]));
    const counts = await this.inboxService.folderRoleCounts();
    this.mailByFolder = new Map(this.folders.map(folder => [folder.id, this.mailWithin([folder.id, ...inboxFolderDescendantIds(folder.id, folders)], counts)]));
  }

  private mailWithin(folderIds: string[], counts: InboxFolderRoleCount[]): InboxRoleCount[] {
    const within = counts.filter(item => folderIds.includes(item.folderId));
    return toPairs(groupBy(within, item => item.roleType)).map(([roleType, items]) => ({roleType, count: sumBy(items, item => item.count)}));
  }
}
