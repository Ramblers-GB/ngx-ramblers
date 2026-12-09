import { Component, inject, OnDestroy, OnInit } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { Subscription } from "rxjs";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import {
  faArrowRotateRight,
  faCircleExclamation,
  faClipboardCheck,
  faFolder,
  faInbox,
  faPlay,
  faSpinner,
  faStop,
  faTrash,
  faXmark
} from "@fortawesome/free-solid-svg-icons";
import { NgxLoggerLevel } from "ngx-logger";
import { keys, values } from "es-toolkit/compat";
import { StringUtilsService } from "../../../services/string-utils.service";
import { PageComponent } from "../../../page/page.component";
import { ThumbnailHeadingFrameComponent } from "../../../modules/common/thumbnail-heading-frame/thumbnail-heading-frame";
import { InboxService } from "../../../services/inbox/inbox.service";
import { DateUtilsService } from "../../../services/date-utils.service";
import { Logger, LoggerFactory } from "../../../services/logger-factory.service";
import { AdminPath } from "../../../models/admin-route-paths.model";
import { InboxAliasConfigView } from "../../../models/inbox.model";
import {
  INBOX_IMPORT_ACTIVE_STATUSES,
  INBOX_IMPORT_DEFAULT_PORT,
  InboxImportDetectionSource,
  InboxImportHostDetection,
  InboxImportSignIn,
  InboxImport,
  InboxImportFolderAction,
  InboxImportFolderPlan,
  InboxImportFolderSortField,
  InboxImportStatus
} from "../../../models/inbox-import.model";
import { aliasMailboxHeading } from "../../../functions/inbox-thread";
import { humanFileSize } from "../../../functions/file-utils";
import { inboxFolderPathSegments } from "../../../functions/inbox-folder-tree";
import { StoredValue } from "../../../models/ui-actions.model";
import { ASCENDING, DESCENDING } from "../../../models/table-filtering.model";
import { SortableTableComponent } from "../../../modules/common/sortable-table/sortable-table.component";
import { SortableTableCellDirective } from "../../../modules/common/sortable-table/sortable-table-cell.directive";
import { SortableTableAlignment, SortableTableColumn, SortableTableSortState } from "../../../modules/common/sortable-table/sortable-table.model";
import { encodedQueryParams, QUERY_KEBAB, queryEnum, QueryParamSpecs, queryValueFrom } from "../../../functions/query-params";
import { sortDirectionFromParam, sortDirectionParam } from "../../../functions/sort-direction";

const POLL_INTERVAL_MS = 3000;

const QUERY_SPECS: QueryParamSpecs = {
  [StoredValue.INBOX_IMPORT_FOLDER_SORT]: queryEnum(InboxImportFolderSortField),
  [StoredValue.INBOX_IMPORT_FOLDER_SORT_ORDER]: QUERY_KEBAB
};

const STATUS_LABELS: Record<InboxImportStatus, string> = {
  [InboxImportStatus.REHEARSING]: "Rehearsing",
  [InboxImportStatus.REHEARSED]: "Rehearsed, nothing copied yet",
  [InboxImportStatus.RUNNING]: "Copying",
  [InboxImportStatus.STOPPING]: "Stopping",
  [InboxImportStatus.STOPPED]: "Stopped",
  [InboxImportStatus.COMPLETED]: "Finished",
  [InboxImportStatus.FAILED]: "Needs attention",
  [InboxImportStatus.REMOVING]: "Removing what was copied",
  [InboxImportStatus.REMOVED]: "Copied mail removed"
};

const ACTION_LABELS: Record<InboxImportFolderAction, string> = {
  [InboxImportFolderAction.INBOX]: "Inbox",
  [InboxImportFolderAction.SENT]: "Sent",
  [InboxImportFolderAction.DRAFTS]: "Drafts",
  [InboxImportFolderAction.FOLDER]: "Folder",
  [InboxImportFolderAction.SKIP]: "Leave behind"
};

const DETECTION_SOURCE_LABELS: Record<InboxImportDetectionSource, string> = {
  [InboxImportDetectionSource.KNOWN_ADDRESS]: "recognised from the email address",
  [InboxImportDetectionSource.MAIL_SERVERS]: "worked out from where the domain's mail is delivered",
  [InboxImportDetectionSource.SERVICE_RECORD]: "published by the domain itself",
  [InboxImportDetectionSource.MAIL_DIRECTORY]: "found in the public mail settings directory"
};

const SIGN_IN_ADVICE: Partial<Record<InboxImportSignIn, string>> = {
  [InboxImportSignIn.APP_PASSWORD]: "If two-step verification is turned on, the normal password will be refused. Create an app password in the account's security settings and enter that instead.",
  [InboxImportSignIn.PASSWORD_REFUSED]: "Microsoft has switched off password sign-in for mail programs, so the rehearsal is likely to be refused for this mailbox."
};

@Component({
  selector: "app-mailbox-import",
  imports: [FontAwesomeModule, FormsModule, PageComponent, RouterLink, SortableTableComponent, SortableTableCellDirective, ThumbnailHeadingFrameComponent],
  template: `
    <app-page autoTitle>
      <p>Copy a whole mailbox from another mail provider into a committee role's mail, keeping its folders, dates and read state.
        Rehearse first: it reads the old mailbox and reports what it would copy, without changing anything. The old mailbox is never changed.</p>
      @if (error) {
        <div class="alert alert-warning d-flex align-items-start">
          <fa-icon [icon]="faCircleExclamation" class="me-2 mt-1"/>
          <div><strong>Mailbox import</strong><div>{{ error }}</div></div>
        </div>
      }
      <app-thumbnail-heading-frame heading="New import">
        <div class="row g-2">
          <div class="col-md-4">
            <label class="form-label" for="mailbox-import-role">Copy into</label>
            <select id="mailbox-import-role" class="form-select" [(ngModel)]="roleType" name="mailbox-import-role">
              @for (alias of aliases; track alias.roleType) {
                <option [ngValue]="alias.roleType">{{ roleLabel(alias.roleType) }}</option>
              }
            </select>
          </div>
          <div class="col-md-4">
            <label class="form-label" for="mailbox-import-username">Old email address</label>
            <input id="mailbox-import-username" class="form-control" [(ngModel)]="username" name="mailbox-import-username"
                   (change)="detectHost()" placeholder="secretary@example.org.uk" autocomplete="off" autocapitalize="off" spellcheck="false">
          </div>
          <div class="col-md-4">
            <label class="form-label" for="mailbox-import-password">Old mailbox password</label>
            <input id="mailbox-import-password" class="form-control" type="password" [(ngModel)]="password" name="mailbox-import-password" autocomplete="new-password">
          </div>
          <div class="col-md-3">
            <label class="form-label" for="mailbox-import-host">Mail server</label>
            <input id="mailbox-import-host" class="form-control" [(ngModel)]="host" (ngModelChange)="hostEdited = !!$event?.trim()" name="mailbox-import-host"
                   placeholder="found from the email address" autocomplete="off" autocapitalize="off" spellcheck="false">
          </div>
          <div class="col-md-1">
            <label class="form-label" for="mailbox-import-port">Port</label>
            <input id="mailbox-import-port" class="form-control" type="number" [(ngModel)]="port" (ngModelChange)="portEdited = true" name="mailbox-import-port">
          </div>
          <div class="col-md-4 d-flex align-items-end">
            <button type="button" class="btn btn-primary" [disabled]="!canCreate || busy" (click)="createImport()">
              <fa-icon [icon]="busy ? faSpinner : faClipboardCheck" [animation]="busy ? 'spin' : null"/> Rehearse
            </button>
          </div>
        </div>
        @if (detecting) {
          <div class="form-text mt-2"><fa-icon [icon]="faSpinner" animation="spin" class="me-1"/>Looking up the mail server for this address</div>
        } @else if (detection) {
          <div class="form-text mt-2">{{ detectionSummary }}</div>
        }
        @if (signInAdvice) {
          <div class="alert alert-warning d-flex align-items-start mt-2 mb-0">
            <fa-icon [icon]="faCircleExclamation" class="me-2 mt-1"/>
            <div><strong>Signing in to {{ detection.provider }}</strong><div>{{ signInAdvice }}</div></div>
          </div>
        }
        <div class="form-text mt-2">The password is kept encrypted only until the copy finishes, then removed. Running the import again later asks for it again.</div>
      </app-thumbnail-heading-frame>

      @for (item of imports; track item.id) {
        <app-thumbnail-heading-frame [heading]="roleLabel(item.roleType) + ' from ' + item.source.username">
          <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
            <span class="badge import-status" [class.import-status-working]="active(item)" [class.import-status-attention]="item.status === InboxImportStatus.FAILED">
              @if (active(item)) {
                <fa-icon [icon]="faSpinner" animation="spin" class="me-1"/>
              }
              {{ statusLabel(item) }}
            </span>
            <span class="text-muted small">{{ item.source.host }} · {{ summaryLine(item) }}</span>
          </div>
          @if (item.currentFolderPath && active(item)) {
            <div class="small mb-1">Working on {{ item.currentFolderPath }}</div>
          }
          @if (item.status === InboxImportStatus.RUNNING || item.status === InboxImportStatus.STOPPING || item.totals.copied > 0) {
            <div class="progress mb-2" role="progressbar" [attr.aria-valuenow]="percentDone(item)" aria-valuemin="0" aria-valuemax="100">
              <div class="progress-bar" [style.width.%]="percentDone(item)">{{ percentDone(item) }}%</div>
            </div>
          }
          @if (item.error) {
            <div class="alert alert-warning d-flex align-items-start">
              <fa-icon [icon]="faCircleExclamation" class="me-2 mt-1"/>
              <div><strong>{{ statusLabel(item) }}</strong><div>{{ item.error }}</div></div>
            </div>
          }
          @if (item.lastErrors?.length) {
            <details class="mb-2 small">
              <summary>{{ problemsLabel(item) }}</summary>
              <ul class="mb-0">
                @for (problem of item.lastErrors; track $index) {
                  <li>{{ problem }}</li>
                }
              </ul>
            </details>
          }
          @if (item.folders.length > 0) {
            <app-sortable-table class="import-folders" [columns]="folderColumns" [rows]="item.folders" [defaultSortKey]="folderSortKey"
              [defaultSortDirection]="folderSortDirection" emptyMessage="No folders found in the old mailbox" [trackBy]="trackFolder"
              (sortChange)="folderSortChanged($event)">
              <ng-template appSortableTableCell="path" let-folder>
                <span class="import-folder-name" [class.text-muted]="skipped(item, folder)" [style.--folder-depth]="folderDepth(folder)">
                  <fa-icon [icon]="folder.path.toUpperCase() === 'INBOX' ? faInbox : faFolder" class="me-1"/>{{ folderName(folder) }}
                </span>
              </ng-template>
              <ng-template appSortableTableCell="action" let-folder>
                @if (folder.noSelect) {
                  <span class="small">Holds folders only</span>
                } @else {
                  <select class="form-select form-select-sm" [disabled]="active(item)"
                          [ngModel]="actionFor(item, folder)" (ngModelChange)="chooseAction(item, folder, $event)" [name]="'action-' + item.id + folder.path">
                    @for (action of actions; track action) {
                      <option [ngValue]="action">{{ actionLabel(action) }}</option>
                    }
                  </select>
                  @if (actionFor(item, folder) === InboxImportFolderAction.FOLDER) {
                    <div class="small text-muted">{{ folder.destinationPath || folder.path }}</div>
                  }
                }
              </ng-template>
              <ng-template appSortableTableCell="copied" let-folder>
                {{ folder.copied || "" }}
                @if (folder.failed) {
                  <span class="text-danger"> · {{ folder.failed }} failed</span>
                }
              </ng-template>
            </app-sortable-table>
          }
          <div class="d-flex flex-wrap align-items-end gap-2">
            @if (!active(item) && !item.hasPassword) {
              <div>
                <label class="form-label small mb-0" [for]="'password-' + item.id">Old mailbox password</label>
                <input [id]="'password-' + item.id" class="form-control form-control-sm" type="password" autocomplete="new-password"
                       [(ngModel)]="passwords[item.id]" [name]="'password-' + item.id">
              </div>
            }
            @if (!active(item)) {
              <button type="button" class="btn btn-sm btn-primary" [disabled]="busy || item.folders.length === 0 || !passwordReady(item)" (click)="startImport(item)">
                <fa-icon [icon]="faPlay"/> {{ item.totals.copied > 0 || item.status === InboxImportStatus.COMPLETED ? "Copy anything new" : "Start copying" }}
              </button>
              <button type="button" class="btn btn-sm btn-secondary" [disabled]="busy || !passwordReady(item)" (click)="rehearse(item)">
                <fa-icon [icon]="faArrowRotateRight"/> Rehearse again
              </button>
            }
            @if (item.status === InboxImportStatus.RUNNING) {
              <button type="button" class="btn btn-sm btn-secondary" [disabled]="busy" (click)="stopImport(item)">
                <fa-icon [icon]="faStop"/> Stop
              </button>
            }
            @if (!active(item) && item.totals.copied > 0) {
              @if (confirmingRemoveId === item.id) {
                <span class="small">Remove the {{ item.totals.copied }} messages this import copied?</span>
                <button type="button" class="btn btn-sm btn-danger" [disabled]="busy" (click)="removeImport(item)">
                  <fa-icon [icon]="faTrash"/> Remove them
                </button>
                <button type="button" class="btn btn-sm btn-secondary" (click)="confirmingRemoveId = null">
                  <fa-icon [icon]="faXmark"/> Cancel
                </button>
              } @else {
                <button type="button" class="btn btn-sm btn-secondary" [disabled]="busy" (click)="confirmingRemoveId = item.id">
                  <fa-icon [icon]="faTrash"/> Remove what this import copied
                </button>
              }
            }
            <a class="btn btn-sm btn-secondary" [routerLink]="['/' + AdminPath.INBOX]">
              <fa-icon [icon]="faInbox"/> Open mail
            </a>
          </div>
        </app-thumbnail-heading-frame>
      }
    </app-page>`,
  styles: [`
    app-thumbnail-heading-frame
      display: block
      margin-bottom: 1rem
    .import-status
      background-color: var(--ramblers-colour-mintcake)
      color: var(--ramblers-colour-black)
      font-weight: 600
    .import-status-working
      background-color: var(--ramblers-colour-sunrise)
    .import-status-attention
      background-color: var(--ramblers-colour-sunset)
      color: white
    .import-folder-name
      display: inline-block
      padding-left: calc(var(--folder-depth, 0) * 1.1rem)
      white-space: nowrap
    .import-folders select
      min-width: 8rem
  `]
})
export class MailboxImportComponent implements OnInit, OnDestroy {
  private logger: Logger = inject(LoggerFactory).createLogger("MailboxImportComponent", NgxLoggerLevel.ERROR);
  private inboxService = inject(InboxService);
  protected dateUtils = inject(DateUtilsService);
  private stringUtils = inject(StringUtilsService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private subscriptions: Subscription[] = [];
  protected readonly faArrowRotateRight = faArrowRotateRight;
  protected readonly faCircleExclamation = faCircleExclamation;
  protected readonly faClipboardCheck = faClipboardCheck;
  protected readonly faFolder = faFolder;
  protected readonly faInbox = faInbox;
  protected readonly faPlay = faPlay;
  protected readonly faSpinner = faSpinner;
  protected readonly faStop = faStop;
  protected readonly faTrash = faTrash;
  protected readonly faXmark = faXmark;
  protected readonly AdminPath = AdminPath;
  protected readonly InboxImportStatus = InboxImportStatus;
  protected readonly InboxImportFolderAction = InboxImportFolderAction;
  protected readonly actions = [InboxImportFolderAction.INBOX, InboxImportFolderAction.SENT, InboxImportFolderAction.DRAFTS, InboxImportFolderAction.FOLDER, InboxImportFolderAction.SKIP];
  public aliases: InboxAliasConfigView[] = [];
  public imports: InboxImport[] = [];
  public roleType: string | null = null;
  public host = "";
  public hostEdited = false;
  public portEdited = false;
  public detection: InboxImportHostDetection | null = null;
  public detecting = false;
  public port = INBOX_IMPORT_DEFAULT_PORT;
  public username = "";
  public password = "";
  public passwords: Record<string, string> = {};
  public chosenActions: Record<string, Record<string, InboxImportFolderAction>> = {};
  public confirmingRemoveId: string | null = null;
  public busy = false;
  public error: string | null = null;
  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;
  public folderSortKey: InboxImportFolderSortField = InboxImportFolderSortField.PATH;
  public folderSortDirection = ASCENDING;
  protected readonly folderColumns: SortableTableColumn<InboxImportFolderPlan>[] = [
    {key: "path", label: "Old folder", sortKey: InboxImportFolderSortField.PATH},
    {key: "messageCount", label: "Messages", sortKey: InboxImportFolderSortField.MESSAGES, align: SortableTableAlignment.RIGHT, cellGetter: folder => folder.messageCount},
    {key: "sizeBytes", label: "Size", sortKey: InboxImportFolderSortField.SIZE, align: SortableTableAlignment.RIGHT, cellGetter: folder => folder.sizeBytes ? this.fileSize(folder.sizeBytes) : ""},
    {key: "alreadyInNgx", label: "Already here", sortKey: InboxImportFolderSortField.ALREADY_HERE, align: SortableTableAlignment.RIGHT, cellGetter: folder => folder.alreadyInNgx || ""},
    {key: "action", label: "Copy to", sortKey: InboxImportFolderSortField.ACTION},
    {key: "copied", label: "Copied", sortKey: InboxImportFolderSortField.COPIED, align: SortableTableAlignment.RIGHT}
  ];
  readonly trackFolder = (_index: number, folder: InboxImportFolderPlan) => folder.path;

  async ngOnInit(): Promise<void> {
    this.subscriptions.push(this.route.queryParamMap.subscribe(params => {
      const key = queryValueFrom(params, StoredValue.INBOX_IMPORT_FOLDER_SORT, QUERY_SPECS[StoredValue.INBOX_IMPORT_FOLDER_SORT]) as InboxImportFolderSortField;
      this.folderSortKey = values(InboxImportFolderSortField).includes(key) ? key : InboxImportFolderSortField.PATH;
      this.folderSortDirection = sortDirectionFromParam(queryValueFrom(params, StoredValue.INBOX_IMPORT_FOLDER_SORT_ORDER, QUERY_SPECS[StoredValue.INBOX_IMPORT_FOLDER_SORT_ORDER]), ASCENDING);
    }));
    try {
      this.aliases = (await this.inboxService.listAliases()).filter(alias => !!alias.roleEmail);
      this.roleType = this.aliases[0]?.roleType ?? null;
      await this.refresh();
    } catch (error) {
      this.error = (error as Error).message;
      this.logger.error("mailbox import failed to load", error);
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
    this.clearPoll();
  }

  get canCreate(): boolean {
    return !!this.roleType && !!this.host.trim() && !!this.username.trim() && !!this.password;
  }

  get detectionSummary(): string {
    const detection = this.detection;
    if (!detection?.host) {
      return `Could not find the mail server for ${detection?.domain}. Enter it from the old provider's mail settings page.`;
    } else {
      const found = DETECTION_SOURCE_LABELS[detection.source] ?? "found";
      return detection.provider
        ? `${detection.provider} mail server ${found}.`
        : `Mail server ${found}.`;
    }
  }

  get signInAdvice(): string | null {
    return this.detection?.provider ? SIGN_IN_ADVICE[this.detection.signIn] ?? null : null;
  }

  async detectHost(): Promise<void> {
    const email = this.username.trim();
    if (email.includes("@") && !this.hostEdited) {
      this.detecting = true;
      try {
        const detection = await this.inboxService.detectImportHost(email.split("@").pop());
        if (!this.hostEdited && this.username.trim() === email) {
          this.detection = detection;
          this.host = detection?.host ?? "";
          this.port = this.portEdited ? this.port : detection?.port ?? INBOX_IMPORT_DEFAULT_PORT;
        }
      } catch (error) {
        this.logger.error("mail server lookup failed", error);
        this.detection = null;
      } finally {
        this.detecting = false;
      }
    }
  }

  roleLabel(roleType: string): string {
    const alias = this.aliases.find(item => item.roleType === roleType);
    return alias ? aliasMailboxHeading(alias) : roleType;
  }

  statusLabel(item: InboxImport): string {
    return STATUS_LABELS[item.status] ?? item.status;
  }

  actionLabel(action: InboxImportFolderAction): string {
    return ACTION_LABELS[action];
  }

  active(item: InboxImport): boolean {
    return INBOX_IMPORT_ACTIVE_STATUSES.includes(item.status);
  }

  passwordReady(item: InboxImport): boolean {
    return !!item.hasPassword || !!this.passwords[item.id];
  }

  fileSize(bytes: number): string {
    return humanFileSize(bytes);
  }

  folderDepth(folder: InboxImportFolderPlan): number {
    return Math.max(0, inboxFolderPathSegments(folder.path, folder.delimiter || "/").length - 1);
  }

  folderName(folder: InboxImportFolderPlan): string {
    const segments = inboxFolderPathSegments(folder.path, folder.delimiter || "/");
    return segments[segments.length - 1] ?? folder.path;
  }

  skipped(item: InboxImport, folder: InboxImportFolderPlan): boolean {
    return this.actionFor(item, folder) === InboxImportFolderAction.SKIP;
  }

  folderSortChanged(state: SortableTableSortState): void {
    this.folderSortKey = values(InboxImportFolderSortField).includes(state.key as InboxImportFolderSortField) ? state.key as InboxImportFolderSortField : InboxImportFolderSortField.PATH;
    this.folderSortDirection = state.direction === DESCENDING ? DESCENDING : ASCENDING;
    this.router.navigate([], {relativeTo: this.route, queryParams: encodedQueryParams({
      [StoredValue.INBOX_IMPORT_FOLDER_SORT]: this.folderSortKey,
      [StoredValue.INBOX_IMPORT_FOLDER_SORT_ORDER]: sortDirectionParam(this.folderSortDirection)
    }, QUERY_SPECS), queryParamsHandling: "merge"});
  }

  actionFor(item: InboxImport, folder: InboxImportFolderPlan): InboxImportFolderAction {
    return this.chosenActions[item.id]?.[folder.path] ?? folder.action;
  }

  chooseAction(item: InboxImport, folder: InboxImportFolderPlan, action: InboxImportFolderAction): void {
    this.chosenActions = {...this.chosenActions, [item.id]: {...(this.chosenActions[item.id] ?? {}), [folder.path]: action}};
  }

  summaryLine(item: InboxImport): string {
    const totals = item.totals;
    const parts = [
      `${totals.messages} messages in ${item.folders.length} folders`,
      totals.alreadyInNgx ? `${totals.alreadyInNgx} already here` : null,
      totals.sizeBytes ? `${humanFileSize(totals.sizeBytes)} to copy` : null,
      totals.copied ? `${totals.copied} copied` : null,
      totals.failed ? `${totals.failed} failed` : null,
      item.rehearsedAt ? `rehearsed ${this.dateUtils.displayDateAndTime(item.rehearsedAt)}` : null
    ];
    return parts.filter(Boolean).join(" · ");
  }

  problemsLabel(item: InboxImport): string {
    return `${this.stringUtils.pluraliseWithCount(item.lastErrors.length, "message")} could not be copied`;
  }

  percentDone(item: InboxImport): number {
    const target = Math.max(1, item.totals.toCopy);
    const done = item.totals.copied + item.totals.skipped + item.totals.failed;
    return Math.min(100, Math.round((done / target) * 100));
  }

  async createImport(): Promise<void> {
    await this.perform(async () => {
      await this.inboxService.createImport({
        roleType: this.roleType,
        host: this.host.trim(),
        port: Number(this.port) || INBOX_IMPORT_DEFAULT_PORT,
        secure: true,
        username: this.username.trim(),
        password: this.password
      });
      this.password = "";
    });
  }

  async rehearse(item: InboxImport): Promise<void> {
    await this.perform(async () => {
      await this.inboxService.rehearseImport(item.id, this.passwords[item.id] || null);
      this.passwords = {...this.passwords, [item.id]: ""};
    });
  }

  async startImport(item: InboxImport): Promise<void> {
    await this.perform(async () => {
      const chosen = this.chosenActions[item.id] ?? {};
      await this.inboxService.startImport(item.id, {
        folders: keys(chosen).map(path => ({path, action: chosen[path]})),
        password: this.passwords[item.id] || null
      });
      this.passwords = {...this.passwords, [item.id]: ""};
    });
  }

  async stopImport(item: InboxImport): Promise<void> {
    await this.perform(() => this.inboxService.stopImport(item.id));
  }

  async removeImport(item: InboxImport): Promise<void> {
    this.confirmingRemoveId = null;
    await this.perform(() => this.inboxService.removeImport(item.id));
  }

  private async perform(action: () => Promise<unknown>): Promise<void> {
    this.busy = true;
    this.error = null;
    try {
      await action();
      await this.refresh();
    } catch (error) {
      this.error = (error as Error).message;
    } finally {
      this.busy = false;
    }
  }

  private async refresh(): Promise<void> {
    this.clearPoll();
    this.imports = await this.inboxService.listImports();
    if (!this.destroyed && this.imports.some(item => this.active(item))) {
      this.pollTimer = setTimeout(() => this.refresh().catch(error => this.logger.warn("mailbox import refresh failed", error)), POLL_INTERVAL_MS);
    }
  }

  private clearPoll(): void {
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  }
}
