import { ThumbnailHeadingFrameComponent } from "../thumbnail-heading-frame/thumbnail-heading-frame";
import { MemberResourcesReferenceDataService } from "../../../services/member/member-resources-reference-data.service";
import { Component, inject, Input, OnDestroy, OnInit } from "@angular/core";
import { ActivatedRoute, Params, Router } from "@angular/router";
import { NgxLoggerLevel } from "ngx-logger";
import { Subscription } from "rxjs";
import { first, last } from "es-toolkit/compat";
import { faAdd, faEdit, faEnvelope, faTrash, faCheck, faBan, faDownload, faUpRightFromSquare, faFileImport, faPrint, faEye, faCalendarDays, faLinkSlash } from "@fortawesome/free-solid-svg-icons";
import { AuthService } from "../../../auth/auth.service";
import { CommitteeDocumentEditMode, CommitteeFileAction, CommitteeFile, CommitteeFileEmailAction } from "../../../models/committee.model";
import { ButtonDropdownComponent } from "../button-dropdown/button-dropdown";
import { ButtonDropdownItemType, ButtonDropdownItem } from "../../../models/button-dropdown.model";
import { NamedEventType } from "../../../models/broadcast.model";
import { CommitteeDocumentsData, PageContent, PageContentRow, PathSegment } from "../../../models/content-text.model";
import { SortDirection } from "../../../models/sort.model";
import { FALLBACK_MEDIA } from "../../../models/walk.model";
import { ConfirmType, StoredValue } from "../../../models/ui-actions.model";
import { encodedQueryParams, QUERY_DATE, QUERY_ID, QUERY_TEXT, queryEnum, QueryParamSpecs, queryValueFrom } from "../../../functions/query-params";
import { AdminPath } from "../../../models/admin-route-paths.model";
import { AlertTarget } from "../../../models/alert-target.model";
import { CommitteeFileService } from "../../../services/committee/committee-file.service";
import { DocumentConversionService } from "../../../services/committee/document-conversion.service";
import { Logger, LoggerFactory } from "../../../services/logger-factory.service";
import { MemberLoginService } from "../../../services/member/member-login.service";
import { PageContentActionsService } from "../../../services/page-content-actions.service";
import { PageContentService } from "../../../services/page-content.service";
import { PageService } from "../../../services/page.service";
import { UrlService } from "../../../services/url.service";
import { AppShellService } from "../../../services/maps/app-shell.service";
import { BroadcastService } from "../../../services/broadcast-service";
import { CommitteeDisplayService } from "../../../pages/committee/committee-display.service";
import { AlertInstance, NotifierService } from "../../../services/notifier.service";
import { sortBy } from "../../../functions/arrays";
import { CommitteeFileEditor } from "../../../pages/committee/edit/committee-file-editor";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { DateUtilsService } from "../../../services/date-utils.service";
import { UIDateFormat } from "../../../models/date-format.model";

const QUERY_SPECS: QueryParamSpecs = {
  [StoredValue.CALENDAR_DATE]: QUERY_DATE,
  [StoredValue.COMMITTEE_FILE]: QUERY_ID,
  [StoredValue.COMMITTEE_FILE_ID]: QUERY_ID,
  [StoredValue.DOCUMENT_EDIT]: QUERY_ID,
  [StoredValue.DOCUMENT_MODE]: queryEnum(CommitteeDocumentEditMode),
  [StoredValue.MEETING_TYPE]: QUERY_TEXT,
  [StoredValue.PLAN_DATE]: QUERY_DATE,
  [StoredValue.SOURCE_PAGE]: QUERY_TEXT
};

@Component({
  selector: "app-committee-documents-row",
  template: `
    <div [class]="actions.rowClasses(row)">
      <div class="col-sm-12">
        <div class="card mb-3">
          @if (imageSource) {
            <div class="wrapper w-100 position-relative">
              <img class="h-100 w-100 position-absolute"
                   role="presentation"
                   [src]="resolvedImageSource()">
            </div>
          }
          <div class="card-body">
            <div class="card-title mb-4 d-flex align-items-center justify-content-between">
              <h4 class="mb-0">{{ headingText }}</h4>
              @if (display.allowAddCommitteeFile() && committeeDocumentsConfig?.showFileActions && !editingFile) {
                <button (click)="addCommitteeFile()" class="btn btn-primary btn-sm" type="button">
                  <fa-icon [icon]="faAdd" class="me-2"/>Add file
                </button>
              }
            </div>
            @if (notifyTarget.showAlert) {
              <div class="alert {{ notifyTarget.alert.class }} mb-3">
                <fa-icon [icon]="notifyTarget.alert.icon"></fa-icon>
                <strong>{{ notifyTarget.alertTitle || "Committee documents" }}: </strong>
                {{ notifyTarget.alertMessage }}
              </div>
            }
            @if (editingFile) {
              <app-thumbnail-heading-frame [heading]="(editingFileIsNew ? 'Add' : 'Edit') + ' committee file'" class="mb-3">
                  <app-committee-file-editor
                    [committeeFile]="editingFile"
                    [previewing]="previewingDocument"
                    (previewingChange)="previewingDocumentChanged($event)"
                    (saved)="onFileSaved($event)"
                    (cancelled)="cancelEdit()"/>
              </app-thumbnail-heading-frame>
            }
            @for (committeeFile of committeeFiles; track committeeFile.id) {
              <div class="file-item"
                   (mouseover)="selectCommitteeFile(committeeFile)">
                @if (committeeFile.fileNameData || committeeFile.document) {
                  <div class="file-download">
                    <img [alt]="display.iconFile(committeeFile)"
                         [src]="'assets/images/ramblers/' + display.iconFile(committeeFile)" class="icon"/>
                    <app-button-dropdown compact plain buttonClass="btn btn-sm" container="body" placement="bottom right"
                                         menuClass="file-actions-menu"
                                         ariaLabel="Document actions" [items]="fileActionItems(committeeFile)"
                                         (itemSelect)="onFileAction($event, committeeFile)"/>
                  </div>
                }
                <div class="file-detail">
                  <h6>{{ committeeFile.fileType }}</h6>
                  <p>{{ display.fileTitle(committeeFile) }}</p>
                  @if (memberLoginService.allowCommittee() && isActive(committeeFile) && committeeDocumentsConfig?.showFileActions && !editingFile) {
                    @if (display.confirm.deleteConfirmOutstanding()) {
                      <div class="d-flex gap-2 flex-wrap mt-2">
                        <button (click)="confirmDeleteCommitteeFile(committeeFile)"
                                class="btn btn-danger btn-sm">
                          <fa-icon [icon]="faCheck" class="me-1"></fa-icon>Confirm Delete
                        </button>
                        <button (click)="display.confirm.clear();"
                                class="btn btn-secondary btn-sm">
                          <fa-icon [icon]="faBan" class="me-1"></fa-icon>Cancel
                        </button>
                      </div>
                    } @else {
                      <div class="d-none d-sm-flex gap-2 flex-wrap mt-2">
                        @if (display.canViewInBrowser(committeeFile)) {
                          <button (click)="viewInThisTab(committeeFile)"
                                  class="btn btn-secondary btn-sm">
                            <fa-icon [icon]="faEye" class="me-1"></fa-icon>Preview
                          </button>
                        }
                        @if (display.allowEditCommitteeFile(committeeFile)) {
                          <button (click)="editCommitteeFile(committeeFile)"
                                  class="btn btn-success btn-sm">
                            <fa-icon [icon]="faEdit" class="me-1"></fa-icon>Edit
                          </button>
                        }
                        @if (display.allowEditCommitteeFile(committeeFile) && canSendMeetingInvite(committeeFile)) {
                          <app-button-dropdown compact
                                               label="Send Email"
                                               [icon]="faEnvelope"
                                               buttonClass="btn btn-primary btn-sm"
                                               [items]="sendEmailItems(committeeFile)"
                                               (itemSelect)="onSendEmailAction($event, committeeFile)"/>
                        } @else if (display.allowEditCommitteeFile(committeeFile)) {
                          <button (click)="sendNotification(committeeFile)"
                                  class="btn btn-primary btn-sm">
                            <fa-icon [icon]="faEnvelope" class="me-1"></fa-icon>Send Email
                          </button>
                        }
                        @if (display.allowEditCommitteeFile(committeeFile) && display.canConvertToComposedDocument(committeeFile)) {
                          <button (click)="convertToComposedDocument(committeeFile)"
                                  [disabled]="notifyTarget.busy"
                                  title="Create an editable, re-themeable document from this file"
                                  class="btn btn-sunset btn-sm">
                            <fa-icon [icon]="faFileImport" class="me-1"></fa-icon>Convert to editable document
                          </button>
                        }
                        @if (display.allowDeleteCommitteeFile(committeeFile)) {
                          <button (click)="deleteCommitteeFile()"
                                  class="btn btn-danger btn-sm">
                            <fa-icon [icon]="faTrash" class="me-1"></fa-icon>Delete
                          </button>
                        }
                      </div>
                    }
                  }
                </div>
              </div>
            }
            @if (committeeFiles?.length === 0 && !editingFile) {
              <p class="text-muted">No documents available.</p>
            }
          </div>
        </div>
      </div>
    </div>`,
  styleUrls: ["./committee-documents-row.sass"],
  imports: [ThumbnailHeadingFrameComponent, CommitteeFileEditor, FontAwesomeModule, ButtonDropdownComponent]
})
export class CommitteeDocumentsRow implements OnInit, OnDestroy {

  private logger: Logger = inject(LoggerFactory).createLogger("CommitteeDocumentsRow", NgxLoggerLevel.ERROR);
  faEdit = faEdit;
  faEnvelope = faEnvelope;
  faTrash = faTrash;
  faCheck = faCheck;
  faBan = faBan;
  faEye = faEye;
  protected readonly faAdd = faAdd;
  faFileImport = faFileImport;
  private memberResourcesReferenceData = inject(MemberResourcesReferenceDataService);
  memberLoginService = inject(MemberLoginService);
  display = inject(CommitteeDisplayService);
  private authService = inject(AuthService);
  actions = inject(PageContentActionsService);
  private committeeFileService = inject(CommitteeFileService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private dateUtils = inject(DateUtilsService);
  private documentConversionService = inject(DocumentConversionService);
  private pageContentService = inject(PageContentService);
  private pageService = inject(PageService);
  urlService = inject(UrlService);
  private appShell = inject(AppShellService);
  private broadcastService = inject<BroadcastService<any>>(BroadcastService);
  private notifierService = inject(NotifierService);
  private subscriptions: Subscription[] = [];
  public selectedCommitteeFile: CommitteeFile;
  public committeeFiles: CommitteeFile[] = [];
  public notify: AlertInstance;
  public notifyTarget: AlertTarget = {};
  public imageSource: string;
  public pageTitle: string;
  public headingText: string;
  public editingFile: CommitteeFile;
  public documentsSourcePath: string;
  public editingFileIsNew = false;
  public previewingDocument = false;
  private requestedDocumentEditSlug: string | null = null;
  private requestedDocumentMode = CommitteeDocumentEditMode.EDIT;

  public row: PageContentRow;
  @Input() rowIndex: number;
  private initialised = false;

  @Input("row") set rowValue(row: PageContentRow) {
    this.row = row;
    this.logger.info("row set:", row?.type, "committeeDocuments:", row?.committeeDocuments);
    if (this.initialised && row?.committeeDocuments) {
      this.applyRowData();
    }
  }

  get committeeDocumentsConfig(): CommitteeDocumentsData {
    return this.row?.committeeDocuments;
  }

  ngOnInit() {
    this.notify = this.notifierService.createAlertInstance(this.notifyTarget);
    this.subscriptions.push(this.memberResourcesReferenceData.platformAdminEnabledChanges().subscribe(() => this.loadFiles()));
    this.initialised = true;
    this.applyRowData();
    this.subscriptions.push(this.authService.authResponse().subscribe(() => this.loadFiles()));
    this.subscriptions.push(this.broadcastService.on(NamedEventType.REFRESH, () => {
      this.logger.info("REFRESH event received — reloading files");
      this.loadFiles();
    }));
    this.subscriptions.push(this.route.queryParamMap.subscribe(queryParamMap => {
      this.requestedDocumentEditSlug = queryValueFrom(queryParamMap, StoredValue.DOCUMENT_EDIT, QUERY_SPECS[StoredValue.DOCUMENT_EDIT]);
      this.requestedDocumentMode = queryValueFrom(queryParamMap, StoredValue.DOCUMENT_MODE, QUERY_SPECS[StoredValue.DOCUMENT_MODE]) === CommitteeDocumentEditMode.PREVIEW
        ? CommitteeDocumentEditMode.PREVIEW
        : CommitteeDocumentEditMode.EDIT;
      this.restoreDocumentEditState();
    }));
  }

  private applyRowData(): void {
    this.pageTitle = this.pageService.pageSubtitle();
    this.documentsSourcePath = this.urlService.urlPath();
    this.imageSource = this.committeeDocumentsConfig?.imageSource;
    this.refreshHeading();
    this.loadFiles();
  }

  private refreshHeading(): void {
    const override = this.committeeDocumentsConfig?.pageTitle?.trim();
    this.headingText = override || `Committee events for ${this.pageTitle}`;
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
  }

  private loadFiles(): void {
    this.logger.info("loadFiles:autoFromFirstActionButton:", this.committeeDocumentsConfig?.autoFromFirstActionButton, "fileIds:", this.committeeDocumentsConfig?.fileIds);
    if (this.committeeDocumentsConfig?.autoFromFirstActionButton) {
      this.loadFilesFromFirstActionButton();
    } else {
      this.loadFilesForPath(this.documentsSourcePath || this.urlService.urlPath(), this.committeeDocumentsConfig?.fileIds);
    }
  }

  private yearFromPath(path: string): string | null {
    const match = (path || "").match(/(?:^|\/)(\d{4})$/);
    return match ? match[1] : null;
  }

  private loadFilesForPath(path: string, fileIds: string[]): void {
    const year = this.yearFromPath(path);
    if (fileIds?.length > 0 || !year) {
      this.loadFilesByIds(fileIds);
    } else {
      this.loadFilesForYear(year);
    }
  }

  private async loadFilesForYear(year: string): Promise<void> {
    const yearDate = this.dateUtils.asDateTime(year, UIDateFormat.YEAR);
    const byYear = await this.committeeFileService.filesInDateRange(
      yearDate.startOf("year").toMillis(),
      yearDate.endOf("year").toMillis()
    );
    this.applyVisibleFiles(byYear);
  }

  private loadFilesByIds(fileIds: string[]): void {
    if (fileIds?.length > 0) {
      this.committeeFileService.all({criteria: {_id: {$in: fileIds}}})
        .then(files => this.applyVisibleFiles(files));
    } else {
      this.committeeFiles = [];
    }
  }

  private applyVisibleFiles(files: CommitteeFile[]): void {
    const sortPrefix = this.committeeDocumentsConfig?.sortDirection === SortDirection.ASC ? "" : "-";
    this.committeeFiles = files
      .filter(file => this.display.committeeReferenceData?.isVisible(file.fileType, this.memberResourcesReferenceData.platformAdminOn()))
      .sort(sortBy(`${sortPrefix}eventDate`, `${sortPrefix}createdDate`));
    this.logger.info("loadFiles:loaded", this.committeeFiles.length, "visible files of", files.length, "total");
    this.restoreDocumentEditState();
  }

  private async loadFilesFromFirstActionButton(): Promise<void> {
    const currentPath = this.urlService.urlPath();
    this.logger.info("loadFilesFromFirstActionButton:currentPath:", currentPath);
    const childPages: PageContent[] = await this.pageContentService.all({
      criteria: {path: {$regex: `^${currentPath}/[^/]+$`}},
      sort: {path: -1}
    });
    this.logger.info("loadFilesFromFirstActionButton:found", childPages.length, "child pages");
    const targetPage = first(childPages);
    if (!targetPage?.rows) {
      this.logger.info("loadFilesFromFirstActionButton:no child pages found for:", currentPath, "- falling back to this page fileIds");
      this.loadFilesForPath(currentPath, this.committeeDocumentsConfig?.fileIds);
    } else {
      this.pageTitle = last(targetPage.path.split("/"));
      this.documentsSourcePath = targetPage.path;
      this.refreshHeading();
      this.logger.info("loadFilesFromFirstActionButton:using most recent child page:", targetPage.path);
      const committeeDocsRow = targetPage.rows.find(row => this.actions.isCommitteeDocuments(row));
      if (committeeDocsRow?.committeeDocuments) {
        if (committeeDocsRow.committeeDocuments.imageSource) {
          this.imageSource = committeeDocsRow.committeeDocuments.imageSource;
          this.logger.info("loadFilesFromFirstActionButton:resolved imageSource from target page:", this.imageSource);
        }
        this.logger.info("loadFilesFromFirstActionButton:loading events for", targetPage.path);
        this.loadFilesForPath(targetPage.path, committeeDocsRow.committeeDocuments.fileIds);
      } else {
        this.logger.info("loadFilesFromFirstActionButton:child page has no committee documents row - falling back to this page fileIds");
        this.loadFilesForPath(currentPath, this.committeeDocumentsConfig?.fileIds);
      }
    }
  }

  resolvedImageSource(): string {
    if (this.imageSource) {
      return this.urlService.imageSource(this.imageSource);
    }
    return this.urlService.imageSource(FALLBACK_MEDIA.url);
  }

  selectCommitteeFile(committeeFile: CommitteeFile) {
    if (this.display.confirm.noneOutstanding()) {
      this.selectedCommitteeFile = committeeFile;
    }
  }

  isActive(committeeFile: CommitteeFile): boolean {
    return committeeFile === this.selectedCommitteeFile;
  }

  allowFileActions(committeeFile: CommitteeFile): boolean {
    return Boolean(this.memberLoginService.allowCommittee() && this.committeeDocumentsConfig?.showFileActions && !this.editingFile
      && (this.display.allowEditCommitteeFile(committeeFile) || this.display.allowDeleteCommitteeFile(committeeFile)));
  }

  requestDeleteCommitteeFile(committeeFile: CommitteeFile) {
    this.selectedCommitteeFile = committeeFile;
    this.deleteCommitteeFile();
  }

  addCommitteeFile() {
    this.display.confirm.as(ConfirmType.CREATE_NEW);
    this.editingFile = this.display.defaultCommitteeFile();
    this.editingFileIsNew = true;
  }

  editCommitteeFile(committeeFile: CommitteeFile) {
    this.beginEditingCommitteeFile(committeeFile);
    void this.updateDocumentEditQueryParams(
      this.display.committeeFileSlug(committeeFile),
      CommitteeDocumentEditMode.EDIT
    );
  }

  private beginEditingCommitteeFile(committeeFile: CommitteeFile): void {
    this.editingFile = {
      ...committeeFile,
      fileNameData: committeeFile.fileNameData ? {...committeeFile.fileNameData} : null,
      document: committeeFile.document ? {...committeeFile.document} : null
    };
    this.editingFileIsNew = false;
    this.previewingDocument = this.requestedDocumentMode === CommitteeDocumentEditMode.PREVIEW;
  }

  viewInThisTab(committeeFile: CommitteeFile): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: this.display.documentQueryParams(committeeFile),
      queryParamsHandling: "merge"
    });
  }

  async convertToComposedDocument(committeeFile: CommitteeFile): Promise<void> {
    this.notify.setBusy();
    this.notify.progress({title: "Document conversion", message: `converting ${committeeFile.fileNameData?.originalFileName || "file"} - please wait...`});
    try {
      const conversion = await this.documentConversionService.convertCommitteeFile(committeeFile.id);
      this.notify.hide();
      this.display.confirm.as(ConfirmType.CREATE_NEW);
      this.editingFile = {
        ...this.display.defaultCommitteeFile(),
        eventDate: committeeFile.eventDate,
        fileType: committeeFile.fileType,
        postcode: committeeFile.postcode,
        document: {
          title: committeeFile.fileNameData?.title || conversion.suggestedTitle || "",
          markdown: conversion.markdown
        }
      };
      this.editingFileIsNew = true;
    } catch (error) {
      this.logger.error("convertToComposedDocument failed:", error);
      this.notify.error({title: "Conversion failed", message: error?.error?.error || error?.message || "An unexpected error occurred"});
    } finally {
      this.notify.clearBusy();
    }
  }

  cancelEdit() {
    this.editingFile = null;
    this.editingFileIsNew = false;
    this.previewingDocument = false;
    this.display.confirm.clear();
    void this.clearDocumentEditQueryParams();
  }

  async onFileSaved(savedFile: CommitteeFile): Promise<void> {
    this.logger.info("onFileSaved:", savedFile);
    if (this.editingFileIsNew && savedFile?.id) {
      await this.addFileIdToPageContent(savedFile.id);
    }
    this.editingFile = null;
    this.editingFileIsNew = false;
    this.previewingDocument = false;
    this.display.confirm.clear();
    await this.clearDocumentEditQueryParams();
    this.loadFiles();
  }

  previewingDocumentChanged(previewing: boolean): void {
    this.previewingDocument = previewing;
    const slug = this.editingFileIsNew ? null : this.display.committeeFileSlug(this.editingFile);
    if (slug) {
      const mode = previewing ? CommitteeDocumentEditMode.PREVIEW : CommitteeDocumentEditMode.EDIT;
      void this.updateDocumentEditQueryParams(slug, mode);
    }
  }

  private restoreDocumentEditState(): void {
    const requestedFile = this.display.committeeFileMatchingSlug(this.committeeFiles, this.requestedDocumentEditSlug);
    const editingId = this.editingFileIsNew ? null : this.editingFile?.id;
    if (requestedFile && this.display.allowEditCommitteeFile(requestedFile)) {
      if (editingId !== requestedFile.id) {
        this.beginEditingCommitteeFile(requestedFile);
      } else {
        this.previewingDocument = this.requestedDocumentMode === CommitteeDocumentEditMode.PREVIEW;
      }
    } else if (editingId) {
      this.editingFile = null;
      this.editingFileIsNew = false;
      this.previewingDocument = false;
    }
  }

  private updateDocumentEditQueryParams(slug: string, mode: CommitteeDocumentEditMode): Promise<boolean> {
    return this.router.navigate([], {
      relativeTo: this.route,
      queryParams: encodedQueryParams({
        [StoredValue.DOCUMENT_EDIT]: slug,
        [StoredValue.DOCUMENT_MODE]: mode
      }, QUERY_SPECS),
      queryParamsHandling: "merge"
    });
  }

  private clearDocumentEditQueryParams(): Promise<boolean> {
    return this.router.navigate([], {
      relativeTo: this.route,
      queryParams: encodedQueryParams({
        [StoredValue.DOCUMENT_EDIT]: null,
        [StoredValue.DOCUMENT_MODE]: null
      }, QUERY_SPECS),
      queryParamsHandling: "merge"
    });
  }

  private async addFileIdToPageContent(fileId: string): Promise<void> {
    const pageContent = await this.resolveTargetPageContent();
    if (!pageContent) {
      this.logger.info("addFileIdToPageContent:no target page content found");
    } else {
      await this.committeeFileService.addFileIdToPage(pageContent, fileId);
      const ids = pageContent.rows?.find(row => this.actions.isCommitteeDocuments(row))?.committeeDocuments?.fileIds || [];
      this.syncRowFileIds(ids);
    }
  }

  private syncRowFileIds(fileIds: string[]): void {
    if (!this.committeeDocumentsConfig?.autoFromFirstActionButton && this.row?.committeeDocuments) {
      this.row.committeeDocuments.fileIds = [...fileIds];
    }
  }

  private async resolveTargetPageContent(): Promise<PageContent> {
    const currentPath = this.urlService.urlPath();
    if (this.committeeDocumentsConfig?.autoFromFirstActionButton) {
      const childPages: PageContent[] = await this.pageContentService.all({
        criteria: {path: {$regex: `^${currentPath}/[^/]+$`}},
        sort: {path: -1}
      });
      const targetPage = first(childPages);
      if (targetPage) {
        this.logger.info("resolveTargetPageContent:auto-populate mode — resolved to child page:", targetPage.path);
        return targetPage;
      }
      this.logger.info("resolveTargetPageContent:auto-populate mode — no child pages found, falling back to current path:", currentPath);
    }
    return this.pageContentService.findByPath(currentPath);
  }

  confirmDeleteCommitteeFile(committeeFile: CommitteeFile) {
    this.display.confirmDeleteCommitteeFile(this.notify, committeeFile)
      .then(() => this.removeFileIdFromPageContent(committeeFile.id))
      .then(() => this.loadFiles());
  }

  private async removeFileIdFromPageContent(fileId: string): Promise<void> {
    const pageContent = await this.resolveTargetPageContent();
    if (!pageContent) {
      return;
    }
    const committeeDocsRow = pageContent.rows?.find(row => this.actions.isCommitteeDocuments(row));
    if (committeeDocsRow?.committeeDocuments?.fileIds) {
      committeeDocsRow.committeeDocuments.fileIds = committeeDocsRow.committeeDocuments.fileIds.filter(id => id !== fileId);
      await this.pageContentService.createOrUpdate(pageContent);
      this.syncRowFileIds(committeeDocsRow.committeeDocuments.fileIds);
      this.logger.info("removeFileIdFromPageContent:removed fileId:", fileId, "from page:", pageContent.path);
    }
  }

  sendNotification(committeeFile: CommitteeFile) {
    const slug = this.display.committeeFileSlug(committeeFile);
    this.urlService.navigateTo([...this.urlService.pathSegments(), PathSegment.EMAIL_COMPOSER], encodedQueryParams({
      [StoredValue.COMMITTEE_FILE]: slug,
      [StoredValue.SOURCE_PAGE]: this.urlService.urlPath()
    }, QUERY_SPECS));
  }

  canSendMeetingInvite(committeeFile: CommitteeFile): boolean {
    return !!(committeeFile?.id && committeeFile?.eventDate && committeeFile?.meeting);
  }

  fileActionItems(file: CommitteeFile): ButtonDropdownItem[] {
    return [
      {id: CommitteeFileAction.HEADING, label: file.fileType, extraLabel: this.display.fileTitle(file), type: ButtonDropdownItemType.HEADER},
      {id: CommitteeFileAction.HEADING_DIVIDER, type: ButtonDropdownItemType.DIVIDER},
      {id: CommitteeFileAction.PREVIEW, label: "Preview", icon: faEye, hidden: !this.display.canViewInBrowser(file)},
      {id: CommitteeFileAction.NEW_TAB, label: "View in new tab", icon: faUpRightFromSquare, href: this.display.viewUrl(file, this.documentsSourcePath), target: "_blank", rel: "noopener", hidden: !this.display.canViewInBrowser(file) || this.appShell.installed()},
      {id: CommitteeFileAction.PRINT, label: "Print / A4", icon: faPrint, href: this.display.composedDocumentPrintUrl(file, this.documentsSourcePath), target: "_blank", rel: "noopener", hidden: !this.display.isComposedDocument(file)},
      {id: CommitteeFileAction.DOWNLOAD, label: "Download", icon: faDownload, hidden: this.display.isComposedDocument(file)},
      {id: CommitteeFileAction.CONVERT_DIVIDER, type: ButtonDropdownItemType.DIVIDER, hidden: !this.display.allowEditCommitteeFile(file) || !this.display.canConvertToComposedDocument(file)},
      {id: CommitteeFileAction.CONVERT, label: "Convert to editable document", icon: faFileImport, disabled: this.notifyTarget.busy, hidden: !this.display.allowEditCommitteeFile(file) || !this.display.canConvertToComposedDocument(file)},
      {id: CommitteeFileAction.ADMIN_DIVIDER, type: ButtonDropdownItemType.DIVIDER, itemClass: "d-sm-none", hidden: !this.allowFileActions(file)},
      {id: CommitteeFileAction.EDIT, label: "Edit", icon: faEdit, itemClass: "d-sm-none", hidden: !this.allowFileActions(file) || !this.display.allowEditCommitteeFile(file)},
      {id: CommitteeFileAction.SEND_EMAIL, label: this.canSendMeetingInvite(file) ? "Write an email" : "Send Email", icon: faEnvelope, itemClass: "d-sm-none", hidden: !this.allowFileActions(file) || !this.display.allowEditCommitteeFile(file)},
      {id: CommitteeFileAction.SEND_INVITE, label: "Send a meeting invite", icon: faCalendarDays, itemClass: "d-sm-none", hidden: !this.allowFileActions(file) || !this.display.allowEditCommitteeFile(file) || !this.canSendMeetingInvite(file)},
      {id: CommitteeFileAction.REVOKE_EMAILED_ACCESS, label: "Switch off emailed links", icon: faLinkSlash, hidden: !this.allowFileActions(file) || !this.display.allowEditCommitteeFile(file) || !this.display.fileUrlOpensDocumentPage(file)},
      {id: CommitteeFileAction.DELETE, label: "Delete", icon: faTrash, danger: true, itemClass: "d-sm-none", hidden: !this.allowFileActions(file) || !this.display.allowDeleteCommitteeFile(file)}
    ];
  }

  onFileAction(action: string, file: CommitteeFile): void {
    if (action === CommitteeFileAction.PREVIEW) {
      this.viewInThisTab(file);
    } else if (action === CommitteeFileAction.DOWNLOAD) {
      this.committeeFileService.downloadAttachment(file).catch(error => {
        this.logger.error("could not download document", error);
        this.notify.error({title: "Download unavailable", message: "The document could not be downloaded. Please try again."});
      });
    } else if (action === CommitteeFileAction.CONVERT) {
      this.convertToComposedDocument(file);
    } else if (action === CommitteeFileAction.EDIT) {
      this.editCommitteeFile(file);
    } else if (action === CommitteeFileAction.SEND_EMAIL) {
      this.sendNotification(file);
    } else if (action === CommitteeFileAction.SEND_INVITE) {
      this.sendMeetingInvite(file);
    } else if (action === CommitteeFileAction.REVOKE_EMAILED_ACCESS) {
      this.revokeEmailedAccess(file);
    } else if (action === CommitteeFileAction.DELETE) {
      this.requestDeleteCommitteeFile(file);
    }
  }

  private revokeEmailedAccess(file: CommitteeFile): void {
    this.committeeFileService.revokeEmailedAccess(file)
      .then(() => this.notify.success({title: "Emailed links switched off", message: `Links already emailed for ${this.display.fileTitle(file)} no longer open it for people who are not logged in.`}))
      .catch(error => {
        this.logger.error("could not switch off emailed links", error);
        this.notify.error({title: "Emailed links not switched off", message: error?.error?.error || error?.message || "An unexpected error occurred"});
      });
  }

  private meetingInviteQueryParams(committeeFile: CommitteeFile): Params {
    const date = this.dateUtils.yearMonthDayWithDashes(committeeFile.eventDate);
    return encodedQueryParams({
      [StoredValue.PLAN_DATE]: date,
      [StoredValue.CALENDAR_DATE]: date,
      [StoredValue.MEETING_TYPE]: this.display.fileTitle(committeeFile),
      [StoredValue.COMMITTEE_FILE_ID]: committeeFile.id
    }, QUERY_SPECS);
  }

  sendEmailItems(committeeFile: CommitteeFile): ButtonDropdownItem[] {
    return [
      {
        id: CommitteeFileEmailAction.WRITE_EMAIL,
        label: "Write an email",
        icon: faEnvelope
      },
      {
        id: CommitteeFileEmailAction.MEETING_INVITE,
        label: "Send a meeting invite",
        icon: faCalendarDays,
        routerLink: "/" + AdminPath.MEETING_PLAN,
        queryParams: this.meetingInviteQueryParams(committeeFile)
      }
    ];
  }

  onSendEmailAction(action: string, committeeFile: CommitteeFile): void {
    if (action === CommitteeFileEmailAction.WRITE_EMAIL) {
      this.sendNotification(committeeFile);
    }
  }

  sendMeetingInvite(committeeFile: CommitteeFile) {
    this.router.navigate(["/" + AdminPath.MEETING_PLAN], {queryParams: this.meetingInviteQueryParams(committeeFile)});
  }

  deleteCommitteeFile() {
    this.display.confirm.as(ConfirmType.DELETE);
  }
}
