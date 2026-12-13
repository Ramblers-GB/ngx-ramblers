import { Component, inject, OnDestroy, OnInit } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { Subscription } from "rxjs";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { IconDefinition } from "@fortawesome/fontawesome-svg-core";
import {
  faCircleCheck,
  faCircleExclamation,
  faClipboardCheck,
  faClock,
  faFolder,
  faInbox,
  faPlay,
  faPlus,
  faSpinner,
  faStop,
  faTrash,
  faXmark
} from "@fortawesome/free-solid-svg-icons";
import { NgxLoggerLevel } from "ngx-logger";
import { keys, sortBy, values } from "es-toolkit/compat";
import { StringUtilsService } from "../../../services/string-utils.service";
import { PageComponent } from "../../../page/page.component";
import { ThumbnailHeadingFrameComponent } from "../../../modules/common/thumbnail-heading-frame/thumbnail-heading-frame";
import { InboxService } from "../../../services/inbox/inbox.service";
import { DateUtilsService } from "../../../services/date-utils.service";
import { Logger, LoggerFactory } from "../../../services/logger-factory.service";
import { AdminPath } from "../../../models/admin-route-paths.model";
import { InboxAliasConfigView, InboxFolderTreeRow, InboxUserFolderView } from "../../../models/inbox.model";
import {
  INBOX_IMPORT_ACTIVE_STATUSES,
  INBOX_IMPORT_DEFAULT_PORT,
  InboxImportDetectionSource,
  InboxImportHostDetection,
  InboxImportSignIn,
  InboxImport,
  InboxImportFolderAction,
  InboxImportFolderActionChange,
  InboxImportFolderPlan,
  InboxImportFolderRow,
  FolderCopyState,
  InboxImportFolderSortField,
  InboxImportStatus
} from "../../../models/inbox-import.model";
import { aliasMailboxHeading } from "../../../functions/inbox-thread";
import { humanFileSize } from "../../../functions/file-utils";
import { inboxFolderPathNames, inboxFolderPathSegments, inboxFolderTreeRows, inboxFolderVisibleToRoles } from "../../../functions/inbox-folder-tree";
import { importDestinationSegments } from "../../../functions/inbox-import";
import { StoredValue } from "../../../models/ui-actions.model";
import { ASCENDING, DESCENDING } from "../../../models/table-filtering.model";
import { SortableTableComponent } from "../../../modules/common/sortable-table/sortable-table.component";
import { SortableTableCellDirective, SortableTableHeaderCellDirective } from "../../../modules/common/sortable-table/sortable-table-cell.directive";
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
  imports: [FontAwesomeModule, FormsModule, PageComponent, RouterLink, SortableTableComponent, SortableTableCellDirective, SortableTableHeaderCellDirective, ThumbnailHeadingFrameComponent],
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
      <div class="import-controls mb-3">
        @if (imports.length > 0) {
          <button type="button" class="btn btn-sm btn-secondary" (click)="showNewImport = !showNewImport">
            <fa-icon [icon]="showNewImport ? faXmark : faPlus"/> {{ showNewImport ? "Close new import" : "New import" }}
          </button>
        }
        <a class="btn btn-sm btn-secondary" [routerLink]="['/' + AdminPath.INBOX]">
          <fa-icon [icon]="faInbox"/> Open mail
        </a>
      </div>
      @if (imports.length === 0 || showNewImport) {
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
          <div class="col-md-4">
            <label class="form-label" for="mailbox-import-host">Mail server</label>
            <input id="mailbox-import-host" class="form-control" [(ngModel)]="host" (ngModelChange)="hostEdited = !!$event?.trim()" name="mailbox-import-host"
                   placeholder="found from the email address" autocomplete="off" autocapitalize="off" spellcheck="false">
          </div>
          <div class="col-md-4">
            <label class="form-label" for="mailbox-import-port">Port</label>
            <input id="mailbox-import-port" class="form-control" type="number" [(ngModel)]="port" (ngModelChange)="portEdited = true" name="mailbox-import-port">
          </div>
          <div class="col-md-4 d-flex align-items-end">
            <button type="button" class="btn btn-primary w-100" [disabled]="!canCreate || busy" (click)="createImport()">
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
        <div class="form-text mt-2">The password is kept encrypted until the import is removed, so a stopped import or a later batch carries on without asking again.</div>
      </app-thumbnail-heading-frame>
      }

      @for (item of imports; track item.id) {
        <app-thumbnail-heading-frame [heading]="item.source.username + ' into ' + roleLabel(item.roleType)">
          <div class="import-body">
            <div class="import-header">
              <span class="import-status" [class.import-status-working]="active(item)" [class.import-status-attention]="item.status === InboxImportStatus.FAILED">
                <fa-icon [icon]="statusIcon(item)" [animation]="active(item) ? 'spin' : null" [fixedWidth]="true"/>
                {{ statusLabel(item) }}
              </span>
              <span class="text-muted">{{ item.source.host }} · {{ summaryLine(item) }}</span>
            </div>
            @if (item.error) {
              <div class="alert alert-warning d-flex align-items-start mb-0">
                <fa-icon [icon]="faCircleExclamation" class="me-2 mt-1"/>
                <div><strong>{{ statusLabel(item) }}</strong><div>{{ item.error }}</div></div>
              </div>
            }
            @if (item.status === InboxImportStatus.RUNNING || item.status === InboxImportStatus.STOPPING || item.totals.copied > 0) {
              <div>
                <div class="d-flex flex-wrap justify-content-between gap-2 mb-1">
                  <strong>{{ progressLabel(item) }}</strong>
                  <span>{{ item.currentFolderPath && active(item) ? "Working on " + item.currentFolderPath : "" }}</span>
                </div>
                @if (active(item)) {
                  <div class="folder-tally mb-2">
                    <span class="folder-state folder-state-done"><fa-icon [icon]="faCircleCheck"/>{{ foldersInState(item, FolderCopyState.DONE) }} done</span>
                    <span class="folder-state folder-state-current"><fa-icon [icon]="faSpinner" animation="spin"/>{{ foldersInState(item, FolderCopyState.CURRENT) }} copying now</span>
                    <span class="folder-state folder-state-waiting"><fa-icon [icon]="faClock"/>{{ foldersInState(item, FolderCopyState.WAITING) }} waiting</span>
                  </div>
                }
                <div class="progress import-progress" role="progressbar" [attr.aria-valuenow]="percentDone(item)" aria-valuemin="0" aria-valuemax="100">
                  <div class="progress-bar" [style.width.%]="percentDone(item)"></div>
                </div>
              </div>
            } @else if (item.currentFolderPath && active(item)) {
              <div>Reading {{ item.currentFolderPath }}</div>
            }
            @if (item.lastErrors?.length) {
              <details>
                <summary>{{ problemsLabel(item) }}</summary>
                <ul class="mb-0">
                  @for (problem of item.lastErrors; track $index) {
                    <li>{{ problem }}</li>
                  }
                </ul>
              </details>
            }
            @if (!active(item)) {
              <div class="import-form">
                <label class="import-form-label" [for]="'password-' + item.id">Old mailbox password</label>
                <div class="import-form-field">
                  <input [id]="'password-' + item.id" class="form-control import-input" type="password" autocomplete="new-password"
                         [class.is-invalid]="passwordNeeded(item)" [placeholder]="passwordPlaceholder(item)"
                         [(ngModel)]="passwords[item.id]" [name]="'password-' + item.id">
                </div>
                @if (item.id === selectedImport?.id) {
                  <label class="import-form-label" [for]="'root-' + item.id">Put copied folders inside</label>
                  <div class="import-form-field">
                    @if (newFolderImportId === item.id) {
                      <input class="form-control import-input" [placeholder]="newFolderPlaceholder(item)" autocomplete="off"
                             [(ngModel)]="newFolderName" name="mailbox-import-new-folder"
                             (keydown.enter)="createRootFolder(item); $event.preventDefault()" (keydown.escape)="cancelNewFolder()">
                      <button type="button" class="btn btn-primary" [disabled]="busy || !newFolderName.trim()" (click)="createRootFolder(item)">
                        <fa-icon [icon]="faPlus"/> Create
                      </button>
                      <button type="button" class="btn btn-secondary" (click)="cancelNewFolder()">
                        <fa-icon [icon]="faXmark"/> Cancel
                      </button>
                    } @else {
                      <select [id]="'root-' + item.id" class="form-select import-input"
                              [ngModel]="rootFor(item)" (ngModelChange)="chooseRoot(item, $event)" [name]="'root-' + item.id">
                        <option value="">Top level of the mail</option>
                        @for (row of rootFolderRows(item); track row.folder.id) {
                          <option [value]="row.folder.id">{{ rootFolderLabel(row) }}</option>
                        }
                      </select>
                      <button type="button" class="btn btn-secondary" (click)="startNewFolder(item)">
                        <fa-icon [icon]="faPlus"/> New folder
                      </button>
                    }
                  </div>
                  <span class="import-form-label">Folders to copy</span>
                  <div class="import-form-field"><strong>{{ selectionLabel(item) }}</strong></div>
                  <label class="import-form-label" [for]="'rehearse-' + item.id">Rehearse only</label>
                  <div class="import-form-field form-check mb-0">
                    <input [id]="'rehearse-' + item.id" class="form-check-input" type="checkbox"
                           [(ngModel)]="rehearseOnly[item.id]" [name]="'rehearse-' + item.id">
                    <label class="form-check-label" [for]="'rehearse-' + item.id">Count what would be copied, copy nothing</label>
                  </div>
                }
              </div>
            }
            <div class="import-actions">
              <div class="import-actions-group">
                @if (item.status === InboxImportStatus.RUNNING || item.status === InboxImportStatus.REHEARSING) {
                  <button type="button" class="btn btn-primary" [disabled]="busy" (click)="stopImport(item)">
                    <fa-icon [icon]="faStop"/> Stop
                  </button>
                } @else if (!active(item)) {
                  @if (item.id === selectedImport?.id) {
                    <button type="button" class="btn btn-primary" [disabled]="busy || selectedFolders(item).length === 0 || !passwordReady(item)" (click)="go(item)">
                      <fa-icon [icon]="faPlay"/> Start
                    </button>
                  } @else if (item.folders.length > 0) {
                    <button type="button" class="btn btn-primary" (click)="selectedImportId = item.id">
                      <fa-icon [icon]="faFolder"/> Show its folders
                    </button>
                  } @else {
                    <button type="button" class="btn btn-primary" [disabled]="busy || !passwordReady(item)" (click)="rehearse(item)">
                      <fa-icon [icon]="faPlay"/> Rehearse
                    </button>
                  }
                }
              </div>
              @if (!active(item)) {
                <div class="import-actions-group">
                  @if (item.totals.copied > 0 && confirmingRemoveId === item.id) {
                    <span>Remove the {{ item.totals.copied }} copied messages?</span>
                    <button type="button" class="btn btn-danger" [disabled]="busy" (click)="removeImport(item)">
                      <fa-icon [icon]="faTrash"/> Remove them
                    </button>
                    <button type="button" class="btn btn-secondary" (click)="confirmingRemoveId = null">
                      <fa-icon [icon]="faXmark"/> Cancel
                    </button>
                  } @else if (item.totals.copied > 0) {
                    <button type="button" class="btn btn-secondary" [disabled]="busy" (click)="confirmingRemoveId = item.id">
                      <fa-icon [icon]="faTrash"/> Remove copied mail
                    </button>
                  } @else {
                    <button type="button" class="btn btn-secondary" [disabled]="busy" (click)="removeImport(item)">
                      <fa-icon [icon]="faTrash"/> Remove this import
                    </button>
                  }
                </div>
              }
            </div>
          </div>
        </app-thumbnail-heading-frame>
      }
      @if (selectedImport; as item) {
        <app-thumbnail-heading-frame [heading]="'Folders in ' + item.source.username">
          <app-sortable-table class="import-folders" [columns]="folderColumns" [rows]="folderRows(item)" [defaultSortKey]="active(item) ? InboxImportFolderSortField.ACTIVITY : folderSortKey"
            [defaultSortDirection]="active(item) ? ASCENDING : folderSortDirection" emptyMessage="No folders found in the old mailbox" [trackBy]="trackFolder"
            (sortChange)="folderSortChanged($event)">
            <ng-template appSortableTableHeaderCell="path">
              <label class="import-folder-name" (click)="$event.stopPropagation()">
                <input type="checkbox" class="form-check-input me-2" [disabled]="active(item)" aria-label="Tick every folder"
                       [checked]="allTicked(item)" [indeterminate]="!allTicked(item) && selectedFolders(item).length > 0"
                       (change)="selectAll(item, $any($event.target).checked)">Old folder
              </label>
            </ng-template>
            <ng-template appSortableTableCell="path" let-folder>
              <label class="import-folder-name" [class.text-muted]="skipped(item, folder)" [style.--folder-depth]="folderDepth(folder)">
                <input type="checkbox" class="form-check-input me-2" [disabled]="active(item)" [checked]="folderTicked(item, folder)" [indeterminate]="folderPartlyTicked(item, folder)"
                       (change)="toggleFolder(item, folder, $any($event.target).checked)">
                <fa-icon [icon]="folder.path.toUpperCase() === 'INBOX' ? faInbox : faFolder" class="me-1"/><span [class.fw-bold]="folderState(item, folder) === FolderCopyState.CURRENT">{{ folderName(folder) }}</span>
                @switch (folderState(item, folder)) {
                  @case (FolderCopyState.DONE) {
                    <span class="folder-state folder-state-done ms-2"><fa-icon [icon]="faCircleCheck"/>Done</span>
                  }
                  @case (FolderCopyState.CURRENT) {
                    <span class="folder-state folder-state-current ms-2"><fa-icon [icon]="faSpinner" animation="spin"/>Copying {{ folderProcessed(folder) }} of {{ folder.messageCount }}</span>
                  }
                  @case (FolderCopyState.WAITING) {
                    <span class="folder-state folder-state-waiting ms-2"><fa-icon [icon]="faClock"/>{{ folderProcessed(folder) > 0 ? folderProcessed(folder) + " of " + folder.messageCount : "Waiting" }}</span>
                  }
                }
              </label>
            </ng-template>
            <ng-template appSortableTableCell="action" let-folder>
              @if (folder.noSelect) {
                <span class="small text-muted">Holds folders only</span>
              } @else if (skipped(item, folder)) {
                <span class="small text-muted">Not copied</span>
              } @else if (active(item)) {
                <span class="small">{{ actionFor(item, folder) === InboxImportFolderAction.FOLDER ? destinationLabel(item, folder) : actionLabel(actionFor(item, folder)) }}</span>
              } @else {
                <select class="form-select form-select-sm"
                        [ngModel]="actionFor(item, folder)" (ngModelChange)="chooseAction(item, folder, $event)" [name]="'action-' + item.id + folder.path">
                  @for (action of actions; track action) {
                    <option [ngValue]="action">{{ actionLabel(action) }}</option>
                  }
                </select>
                @if (actionFor(item, folder) === InboxImportFolderAction.FOLDER) {
                  <div class="small text-muted">{{ destinationLabel(item, folder) }}</div>
                }
              }
            </ng-template>
            <ng-template appSortableTableCell="copied" let-folder>
              @if (skipped(item, folder) || folder.noSelect || folder.messageCount === 0) {
                {{ folder.copied || "" }}
              } @else if (folderCurrent(item, folder)) {
                <div class="folder-progress">
                  <span class="text-nowrap">{{ folderPercent(folder) }}%</span>
                  <div class="progress folder-progress-bar"><div class="progress-bar" [style.width.%]="folderPercent(folder)"></div></div>
                </div>
              } @else {
                {{ folder.copied || "" }}
              }
              @if (folder.failed) {
                <span class="text-danger text-nowrap"> · {{ folder.failed }} failed</span>
              }
            </ng-template>
          </app-sortable-table>
        </app-thumbnail-heading-frame>
      }
    </app-page>`,
  styles: [`
    app-thumbnail-heading-frame
      display: block
      margin-bottom: 1rem
    .import-body
      display: flex
      flex-direction: column
      gap: 0.75rem
    .import-controls
      display: flex
      flex-wrap: wrap
      align-items: center
      gap: 0.5rem
    .import-progress
      height: 1.5rem
    .folder-tally
      display: flex
      flex-wrap: wrap
      gap: 0.5rem
    .folder-state
      display: inline-flex
      align-items: center
      gap: 0.35rem
      padding: 0.15rem 0.6rem
      border-radius: 1rem
      font-size: 0.85rem
      font-weight: 600
      white-space: nowrap
    .folder-state-done
      background-color: var(--ramblers-colour-mintcake)
      color: var(--ramblers-colour-black)
    .folder-state-current
      background-color: var(--ramblers-colour-sunrise)
      color: var(--ramblers-colour-black)
    .folder-state-waiting
      background-color: var(--ramblers-colour-grey-light, #eeeeee)
      color: var(--ramblers-colour-granite, #404040)
    .folder-progress
      display: inline-flex
      flex-direction: column
      align-items: flex-end
      gap: 0.25rem
    .folder-progress-bar
      width: 7rem
      height: 0.4rem
    .import-status
      display: inline-flex
      align-items: center
      gap: 0.5rem
      padding: 0.45rem 0.85rem
      border-radius: 0.375rem
      font-size: 0.95rem
      line-height: 1.2
      background-color: var(--ramblers-colour-mintcake)
      color: var(--ramblers-colour-black)
      font-weight: 600
    .import-status-working
      background-color: var(--ramblers-colour-sunrise)
    .import-status-attention
      background-color: var(--ramblers-colour-sunset)
      color: white
    .import-header
      display: flex
      flex-wrap: wrap
      align-items: center
      gap: 0.75rem
    .import-form
      display: grid
      grid-template-columns: 14rem minmax(0, 1fr)
      align-items: center
      gap: 0.75rem 1rem
      @media (max-width: 767px)
        grid-template-columns: minmax(0, 1fr)
    .import-form-label
      margin-bottom: 0
      font-weight: 600
    .import-form-field
      display: flex
      flex-wrap: wrap
      align-items: center
      gap: 0.5rem
    .import-input
      width: 22rem
      max-width: 100%
    .import-actions
      display: flex
      flex-wrap: wrap
      justify-content: space-between
      gap: 0.5rem
      padding-top: 0.75rem
      border-top: 1px solid var(--ramblers-colour-grey, #e5e5e5)
    .import-actions-group
      display: flex
      flex-wrap: wrap
      align-items: center
      gap: 0.5rem
    .import-folder-name
      display: inline-flex
      align-items: center
      margin-bottom: 0
      cursor: pointer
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
  protected readonly faCircleExclamation = faCircleExclamation;
  protected readonly faClipboardCheck = faClipboardCheck;
  protected readonly faFolder = faFolder;
  protected readonly faInbox = faInbox;
  protected readonly faPlay = faPlay;
  protected readonly faPlus = faPlus;
  protected readonly faSpinner = faSpinner;
  protected readonly faCircleCheck = faCircleCheck;
  protected readonly faClock = faClock;
  protected readonly FolderCopyState = FolderCopyState;
  protected readonly InboxImportFolderSortField = InboxImportFolderSortField;
  protected readonly ASCENDING = ASCENDING;
  protected readonly faStop = faStop;
  protected readonly faTrash = faTrash;
  protected readonly faXmark = faXmark;
  protected readonly AdminPath = AdminPath;
  protected readonly InboxImportStatus = InboxImportStatus;
  protected readonly InboxImportFolderAction = InboxImportFolderAction;
  protected readonly actions = [InboxImportFolderAction.INBOX, InboxImportFolderAction.DRAFTS, InboxImportFolderAction.FOLDER];
  public showNewImport = false;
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
  public destinationFolderIds: Record<string, string> = {};
  public mailFolders: InboxUserFolderView[] = [];
  public newFolderImportId: string | null = null;
  public newFolderName = "";
  public rehearseOnly: Record<string, boolean> = {};
  public chosenActions: Record<string, Record<string, InboxImportFolderAction>> = {};
  public confirmingRemoveId: string | null = null;
  public selectedImportId: string | null = null;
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
    {key: "copied", label: "Copied", sortKey: InboxImportFolderSortField.ACTIVITY, align: SortableTableAlignment.RIGHT}
  ];
  private folderRowCache = new Map<string, {updatedAt: number; active: boolean; rows: InboxImportFolderRow[]}>();

  folderRows(item: InboxImport): InboxImportFolderRow[] {
    const active = this.active(item);
    const cached = this.folderRowCache.get(item.id);
    if (cached && cached.updatedAt === item.updatedAt && cached.active === active && cached.rows.length === item.folders.length) {
      return cached.rows;
    } else {
      const count = item.folders.length;
      const rows = item.folders.map((folder, index) => ({...folder, activityRank: this.activityRank(item, folder, index, count)}));
      this.folderRowCache.set(item.id, {updatedAt: item.updatedAt, active, rows});
      return rows;
    }
  }

  private activityRank(item: InboxImport, folder: InboxImportFolderPlan, index: number, count: number): number {
    const state = this.folderState(item, folder);
    if (state === FolderCopyState.CURRENT) {
      return 0;
    } else if (state === FolderCopyState.DONE) {
      return 1 + count - index;
    } else if (state === FolderCopyState.WAITING) {
      return 2 * count + index;
    } else {
      return 3 * count + index;
    }
  }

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
      this.mailFolders = (await this.inboxService.listFolders()).folders;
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

  get selectedImport(): InboxImport | null {
    const withFolders = this.imports.filter(item => item.folders.length > 0);
    return withFolders.find(item => item.id === this.selectedImportId) ?? withFolders[0] ?? null;
  }

  statusIcon(item: InboxImport): IconDefinition {
    if (this.active(item)) {
      return faSpinner;
    } else if (item.status === InboxImportStatus.FAILED) {
      return faCircleExclamation;
    } else {
      return faClipboardCheck;
    }
  }

  statusLabel(item: InboxImport): string {
    return item.status === InboxImportStatus.REHEARSED && item.totals.copied > 0 ? "Rehearsed" : STATUS_LABELS[item.status] ?? item.status;
  }

  actionLabel(action: InboxImportFolderAction): string {
    return ACTION_LABELS[action];
  }

  active(item: InboxImport): boolean {
    return INBOX_IMPORT_ACTIVE_STATUSES.includes(item.status);
  }

  passwordReady(item: InboxImport): boolean {
    return !this.passwordNeeded(item) || !!this.passwords[item.id];
  }

  passwordNeeded(item: InboxImport): boolean {
    return !item.hasPassword || item.status === InboxImportStatus.FAILED;
  }

  passwordPlaceholder(item: InboxImport): string {
    if (!item.hasPassword) {
      return "Old mailbox password";
    } else if (item.status === InboxImportStatus.FAILED) {
      return "Enter the old mailbox password again";
    } else {
      return "••••••••  saved";
    }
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

  folderProcessed(folder: InboxImportFolderPlan): number {
    return Math.min(folder.messageCount, folder.copied + folder.skipped + folder.failed);
  }

  folderPercent(folder: InboxImportFolderPlan): number {
    return folder.messageCount > 0 ? Math.round(this.folderProcessed(folder) * 100 / folder.messageCount) : 0;
  }

  folderDone(folder: InboxImportFolderPlan): boolean {
    return folder.messageCount > 0 && this.folderProcessed(folder) >= folder.messageCount;
  }

  folderState(item: InboxImport, folder: InboxImportFolderPlan): FolderCopyState | null {
    if (!this.active(item) || this.skipped(item, folder) || folder.noSelect || folder.messageCount === 0) {
      return null;
    } else if (this.folderCurrent(item, folder)) {
      return FolderCopyState.CURRENT;
    } else if (this.folderDone(folder)) {
      return FolderCopyState.DONE;
    } else {
      return FolderCopyState.WAITING;
    }
  }

  foldersInState(item: InboxImport, state: FolderCopyState): number {
    return item.folders.filter(folder => this.folderState(item, folder) === state).length;
  }

  folderCurrent(item: InboxImport, folder: InboxImportFolderPlan): boolean {
    return this.active(item) && item.currentFolderPath === folder.path;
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
    this.chooseActions(item, [folder], () => action);
  }

  toggleFolder(item: InboxImport, folder: InboxImportFolderPlan, copy: boolean): void {
    this.chooseActions(item, this.withChildren(item, folder), candidate => copy ? this.copyActionFor(candidate) : InboxImportFolderAction.SKIP);
  }

  selectAll(item: InboxImport, copy: boolean): void {
    this.chooseActions(item, item.folders, candidate => copy ? this.copyActionFor(candidate) : InboxImportFolderAction.SKIP);
  }

  rootFor(item: InboxImport): string {
    return this.destinationFolderIds[item.id] ?? item.destinationFolderId ?? "";
  }

  rootFolderRows(item: InboxImport): InboxFolderTreeRow<InboxUserFolderView>[] {
    const visible = this.mailFolders.filter(folder => inboxFolderVisibleToRoles(folder, [item.roleType]));
    return inboxFolderTreeRows(visible, new Set(visible.map(folder => folder.id)));
  }

  rootFolderLabel(row: InboxFolderTreeRow<InboxUserFolderView>): string {
    return "\u00a0\u00a0\u00a0".repeat(row.depth) + row.folder.name;
  }

  startNewFolder(item: InboxImport): void {
    this.newFolderImportId = item.id;
    this.newFolderName = "";
  }

  cancelNewFolder(): void {
    this.newFolderImportId = null;
    this.newFolderName = "";
  }

  newFolderPlaceholder(item: InboxImport): string {
    const parent = this.rootSegments(item);
    return parent.length > 0 ? `New folder inside ${parent.join("/")}` : "New folder at the top level";
  }

  async createRootFolder(item: InboxImport): Promise<void> {
    const name = this.newFolderName.trim();
    if (name) {
      await this.perform(async () => {
        const created = await this.inboxService.createFolder(name, this.rootFor(item) || null, item.roleType);
        this.mailFolders = (await this.inboxService.listFolders()).folders;
        this.chooseRoot(item, created.id);
        this.cancelNewFolder();
      });
    }
  }

  private rootSegments(item: InboxImport): string[] {
    const root = this.mailFolders.find(folder => folder.id === this.rootFor(item));
    return root ? inboxFolderPathNames(root, this.mailFolders) : [];
  }

  chooseRoot(item: InboxImport, root: string): void {
    this.destinationFolderIds = {...this.destinationFolderIds, [item.id]: root};
  }

  destinationLabel(item: InboxImport, folder: InboxImportFolderPlan): string {
    return importDestinationSegments(this.rootSegments(item), folder).join("/");
  }

  folderTicked(item: InboxImport, folder: InboxImportFolderPlan): boolean {
    return this.withChildren(item, folder).some(candidate => !this.skipped(item, candidate));
  }

  folderPartlyTicked(item: InboxImport, folder: InboxImportFolderPlan): boolean {
    const family = this.withChildren(item, folder);
    const ticked = family.filter(candidate => !this.skipped(item, candidate)).length;
    return ticked > 0 && ticked < family.length;
  }

  allTicked(item: InboxImport): boolean {
    return item.folders.every(folder => folder.noSelect || !this.skipped(item, folder));
  }

  private withChildren(item: InboxImport, folder: InboxImportFolderPlan): InboxImportFolderPlan[] {
    const delimiter = folder.delimiter || "/";
    return item.folders.filter(candidate => candidate.path === folder.path || candidate.path.startsWith(folder.path + delimiter));
  }

  selectedFolders(item: InboxImport): InboxImportFolderPlan[] {
    return item.folders.filter(folder => !folder.noSelect && !this.skipped(item, folder));
  }

  selectionLabel(item: InboxImport): string {
    const selected = this.selectedFolders(item);
    const remaining = selected.reduce((sum, folder) => sum + Math.max(0, folder.messageCount - folder.alreadyInNgx - folder.copied), 0);
    const folderCount = selected.length === item.folders.filter(folder => !folder.noSelect).length
      ? "all folders"
      : this.stringUtils.pluraliseWithCount(selected.length, "folder");
    return `${folderCount} ticked, ${remaining.toLocaleString()} messages left to copy`;
  }

  private copyActionFor(folder: InboxImportFolderPlan): InboxImportFolderAction {
    return folder.action === InboxImportFolderAction.SKIP ? InboxImportFolderAction.FOLDER : folder.action;
  }

  private chooseActions(item: InboxImport, folders: InboxImportFolderPlan[], actionFor: (folder: InboxImportFolderPlan) => InboxImportFolderAction): void {
    const changes = Object.fromEntries(folders.map(folder => [folder.path, actionFor(folder)]));
    this.chosenActions = {...this.chosenActions, [item.id]: {...(this.chosenActions[item.id] ?? {}), ...changes}};
  }

  summaryLine(item: InboxImport): string {
    const totals = item.totals;
    const parts = [
      `${totals.messages} messages in ${item.folders.length} folders`,
      totals.sizeBytes ? `${humanFileSize(totals.sizeBytes)} to copy` : null,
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
    return Math.min(100, Math.round((this.processed(item) / target) * 100));
  }

  progressLabel(item: InboxImport): string {
    return `${this.processed(item).toLocaleString()} of ${item.totals.toCopy.toLocaleString()} copied (${this.percentDone(item)}%)`;
  }

  private processed(item: InboxImport): number {
    return item.folders
      .filter(folder => folder.action !== InboxImportFolderAction.SKIP && !folder.noSelect)
      .reduce((sum, folder) => sum + folder.copied + folder.skipped + folder.failed, 0);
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
      await this.inboxService.rehearseImport(item.id, this.passwords[item.id] || null, this.chosenChanges(item));
      this.passwords = {...this.passwords, [item.id]: ""};
    });
  }

  private chosenChanges(item: InboxImport): InboxImportFolderActionChange[] {
    const chosen = this.chosenActions[item.id] ?? {};
    return keys(chosen).map(path => ({path, action: chosen[path]}));
  }

  async go(item: InboxImport): Promise<void> {
    if (this.rehearseOnly[item.id]) {
      await this.rehearse(item);
    } else {
      await this.startImport(item);
    }
  }

  async startImport(item: InboxImport): Promise<void> {
    await this.perform(async () => {
      await this.inboxService.startImport(item.id, {
        folders: this.chosenChanges(item),
        destinationFolderId: this.rootFor(item) || null,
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
    try {
      this.imports = sortBy(await this.inboxService.listImports(), item => item.folders.length > 0 ? 1 : 0);
    } finally {
      if (!this.destroyed && this.imports.some(item => this.active(item))) {
        this.pollTimer = setTimeout(() => this.refresh().catch(error => this.logger.warn("mailbox import refresh failed", error)), POLL_INTERVAL_MS);
      }
    }
  }

  private clearPoll(): void {
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  }
}
