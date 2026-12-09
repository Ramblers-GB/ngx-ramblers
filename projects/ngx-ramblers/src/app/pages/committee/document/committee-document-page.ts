import { officeViewerEmbedUrl, officeViewerUrl } from "../../../functions/office-viewer";
import { AuthService } from "../../../auth/auth.service";
import { MemberResourcesReferenceDataService } from "../../../services/member/member-resources-reference-data.service";
import { EmailedAccessService } from "../../../services/committee/emailed-access.service";
import { Component, inject, NgZone, OnDestroy, OnInit, Renderer2, ViewChild } from "@angular/core";
import { DOCUMENT } from "@angular/common";
import { ActivatedRoute, Router } from "@angular/router";
import { DomSanitizer, SafeResourceUrl } from "@angular/platform-browser";
import { NgxLoggerLevel } from "ngx-logger";
import { Subscription } from "rxjs";
import { faArrowLeft, faDownload, faFileLines, faUpRightFromSquare } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { CommitteeFile } from "../../../models/committee.model";
import { StoredValue } from "../../../models/ui-actions.model";
import { CommitteeFileService } from "../../../services/committee/committee-file.service";
import { Logger, LoggerFactory } from "../../../services/logger-factory.service";
import { COMMITTEE_DOCUMENT_QUERY_SPECS, CommitteeDisplayService } from "../committee-display.service";
import { encodedQueryParams, queryValueFrom } from "../../../functions/query-params";
import { CommitteeReferenceData } from "../../../services/committee/committee-reference-data";
import { CommitteeDocumentEditor } from "./committee-document-editor";
import { PageComponent } from "../../../page/page.component";
import { AlertPanelComponent } from "../../../modules/common/alert-panel/alert-panel";
import { VideoMeetingsService } from "../../../services/video-meetings/video-meetings.service";
import { MEETING_MINUTES_TEMPLATE_ID } from "../../../models/video-meeting.model";
import { ThumbnailHeadingFrameComponent } from "../../../modules/common/thumbnail-heading-frame/thumbnail-heading-frame";

const PRINT_MODE_BODY_CLASS = "committee-document-print-mode";

@Component({
  selector: "app-committee-document-page",
  template: `
    <app-page includeLastSegment [pageTitle]="pageTitle()">
      @if (committeeFile && allowViewing) {
        @if (display.isComposedDocument(committeeFile)) {
          <app-committee-document-editor [committeeFile]="committeeFile" [editable]="false">
            <button type="button" class="btn btn-quiet" (click)="navigateBack()">
              <fa-icon [icon]="faArrowLeft" class="me-1"/>
              Back
            </button>
          </app-committee-document-editor>
          @if (hasCallTranscript) {
            <div class="mt-4 d-print-none">
              <button type="button" class="btn btn-quiet mb-3" (click)="toggleTranscript()">
                <fa-icon [icon]="faFileLines" class="me-2"/>
                {{ showTranscript ? "Hide call transcript" : "Show call transcript" }}
              </button>
              @if (showTranscript) {
                <app-thumbnail-heading-frame heading="Call transcript">
                  @if (transcriptLoading) {
                    <p>Loading…</p>
                  } @else if (transcript) {
                    <pre class="committee-call-transcript mb-0">{{ transcript }}</pre>
                  } @else {
                    <p class="text-muted mb-0">Nothing was recorded for this meeting.</p>
                  }
                </app-thumbnail-heading-frame>
              }
            </div>
          }
        } @else {
          <div class="d-flex justify-content-between gap-2 mb-3">
            <button type="button" class="btn btn-quiet btn-sm" (click)="navigateBack()">
              <fa-icon [icon]="faArrowLeft" class="me-1"/>
              Back
            </button>
            <button class="btn btn-primary btn-sm" type="button" (click)="downloadAttachment()">
              <fa-icon [icon]="faDownload" class="me-1"/>
              Download
            </button>
          </div>
          @if (attachmentError) {
            <app-alert-panel title="Download unavailable">{{ attachmentError }}</app-alert-panel>
          }
          @if (attachmentLoading) {
            <p>Loading document…</p>
          } @else if (embedUrl) {
            @if (mobileViewport && display.isOfficeViewable(committeeFile)) {
              <p>This document is best viewed full screen on a phone.</p>
              <a class="btn btn-primary" target="_blank" rel="noopener"
                 [href]="fullScreenUrl">
                <fa-icon [icon]="faUpRightFromSquare" class="me-1"/>
                View document
              </a>
            } @else {
              <iframe class="committee-document-embed" [src]="embedUrl"
                      [title]="pageTitle()"></iframe>
            }
          } @else {
            <app-alert-panel title="Preview not available">
              This file type cannot be shown in the browser - use the Download button above to open it.
            </app-alert-panel>
          }
        }
      } @else if (notFound) {
        <app-alert-panel title="Document not available">
          This document does not exist or you do not have access to view it.
        </app-alert-panel>
      }
    </app-page>`,
  imports: [PageComponent, CommitteeDocumentEditor, FontAwesomeModule, AlertPanelComponent, ThumbnailHeadingFrameComponent],
  styles: [`
    .committee-call-transcript
      white-space: pre-wrap
      font-family: inherit
      font-size: 0.95rem
      line-height: 1.5
  `]
})
export class CommitteeDocumentPage implements OnInit, OnDestroy {

  private logger: Logger = inject(LoggerFactory).createLogger("CommitteeDocumentPage", NgxLoggerLevel.ERROR);
  private authService = inject(AuthService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private fileLoadSequence = 0;
  private renderer = inject(Renderer2);
  private documentRef = inject(DOCUMENT);
  private sanitizer = inject(DomSanitizer);
  private committeeFileService = inject(CommitteeFileService);
  private memberResourcesReferenceData = inject(MemberResourcesReferenceDataService);
  private emailedAccess = inject(EmailedAccessService);
  private videoMeetingsService = inject(VideoMeetingsService);
  display = inject(CommitteeDisplayService);
  private subscriptions: Subscription[] = [];
  private committeeReferenceData: CommitteeReferenceData;
  @ViewChild(CommitteeDocumentEditor) private documentEditor: CommitteeDocumentEditor;
  public committeeFile: CommitteeFile;
  public embedUrl: SafeResourceUrl;
  protected fullScreenUrl: string = null;
  protected attachmentLoading = false;
  protected attachmentError: string = null;
  private attachmentObjectUrl: string = null;
  public allowViewing = false;
  public notFound = false;
  private autoPrintTriggered = false;
  protected mobileViewport = false;
  private zone = inject(NgZone);
  private mobileViewportQuery = window.matchMedia("(max-width: 767.98px)");
  private mobileViewportListener = (event: MediaQueryListEvent) => this.zone.run(() => this.mobileViewport = event.matches);
  public showTranscript = false;
  public transcript = "";
  public transcriptLoading = false;
  protected readonly faDownload = faDownload;
  protected readonly faArrowLeft = faArrowLeft;
  protected readonly faUpRightFromSquare = faUpRightFromSquare;
  protected readonly faFileLines = faFileLines;

  get hasCallTranscript(): boolean {
    return this.committeeFile?.document?.templateId === MEETING_MINUTES_TEMPLATE_ID
      && !!this.committeeFile?.meeting?.room;
  }

  toggleTranscript(): void {
    this.showTranscript = !this.showTranscript;
    if (this.showTranscript && !this.transcript && !this.transcriptLoading) {
      void this.loadTranscript();
    }
  }

  private async loadTranscript(): Promise<void> {
    const room = this.committeeFile?.meeting?.room;
    if (!room) {
      this.transcript = "";
    } else {
      this.transcriptLoading = true;
      try {
        const response = await this.videoMeetingsService.transcriptForRoom(room);
        this.transcript = response?.transcript || "";
      } catch (error) {
        this.logger.error("failed to load call transcript", room, error);
        this.transcript = "";
      }
      this.transcriptLoading = false;
    }
  }

  ngOnInit(): void {
    this.subscriptions.push(this.memberResourcesReferenceData.platformAdminEnabledChanges().subscribe(() => this.refreshVisibility()));
    this.mobileViewport = this.mobileViewportQuery.matches;
    this.mobileViewportQuery.addEventListener("change", this.mobileViewportListener);
    this.renderer.addClass(this.documentRef.body, PRINT_MODE_BODY_CLASS);
    this.subscriptions.push(this.display.configEvents().subscribe(data => {
      this.committeeReferenceData = data;
      this.refreshVisibility();
    }));
    this.subscriptions.push(this.authService.authResponse().subscribe(() => {
      const queryParamMap = this.route.snapshot.queryParamMap;
      const documentSlug = queryValueFrom(queryParamMap, StoredValue.DOCUMENT, COMMITTEE_DOCUMENT_QUERY_SPECS[StoredValue.DOCUMENT]);
      const slug = documentSlug || queryValueFrom(queryParamMap, StoredValue.FILE, COMMITTEE_DOCUMENT_QUERY_SPECS[StoredValue.FILE]);
      if (slug) {
        this.loadCommitteeFile(slug, !!documentSlug);
      }
    }));
    this.subscriptions.push(this.route.queryParamMap.subscribe(queryParamMap => {
      const documentSlug = queryValueFrom(queryParamMap, StoredValue.DOCUMENT, COMMITTEE_DOCUMENT_QUERY_SPECS[StoredValue.DOCUMENT]);
      const fileSlug = queryValueFrom(queryParamMap, StoredValue.FILE, COMMITTEE_DOCUMENT_QUERY_SPECS[StoredValue.FILE]);
      const slug = documentSlug || fileSlug;
      this.logger.info("loading committee file for slug:", slug, "expectComposed:", !!documentSlug);
      if (slug) {
        this.loadCommitteeFile(slug, !!documentSlug);
      }
    }));
  }

  ngOnDestroy(): void {
    this.fileLoadSequence++;
    this.releaseAttachment();
    this.mobileViewportQuery.removeEventListener("change", this.mobileViewportListener);
    this.renderer.removeClass(this.documentRef.body, PRINT_MODE_BODY_CLASS);
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
  }

  pageTitle(): string {
    return this.committeeFile?.document?.title || this.committeeFile?.fileNameData?.title || this.committeeFile?.fileType;
  }

  private loadCommitteeFile(slug: string, expectComposed: boolean): void {
    this.emailedAccess.captureKeyFromAddress();
    const sequence = ++this.fileLoadSequence;
    this.committeeFile = null;
    this.allowViewing = false;
    this.notFound = false;
    this.releaseAttachment();
    this.embedUrl = null;
    this.attachmentLoading = false;
    this.attachmentError = null;
    Promise.all([this.committeeFileService.all(), this.committeeFileService.loadReferenceFiles()])
      .then(([committeeFiles]) => {
        if (sequence === this.fileLoadSequence) {
          const committeeFile = this.display.committeeFileMatchingSlug(
            committeeFiles.filter(candidate => this.display.isComposedDocument(candidate) === expectComposed), slug);
          if (committeeFile) {
            this.committeeFile = committeeFile;
            this.showTranscript = false;
            this.transcript = "";
            if (!expectComposed && this.display.canViewInBrowser(committeeFile)) {
              void this.loadAttachment(committeeFile, sequence);
            }
            this.refreshVisibility();
          } else {
            this.notFound = true;
          }
        }
      })
      .catch(error => {
        this.logger.error("failed to load committee file for slug:", slug, error);
        if (sequence === this.fileLoadSequence) {
          this.notFound = true;
        }
      });
  }

  protected async downloadAttachment(): Promise<void> {
    try {
      await this.committeeFileService.downloadAttachment(this.committeeFile);
      this.attachmentError = null;
    } catch (error) {
      this.logger.error("could not download document", error);
      this.attachmentError = "The document could not be downloaded. Please try again.";
    }
  }

  private releaseAttachment(): void {
    if (this.attachmentObjectUrl) {
      URL.revokeObjectURL(this.attachmentObjectUrl);
      this.attachmentObjectUrl = null;
    }
  }

  private async loadAttachment(file: CommitteeFile, sequence: number): Promise<void> {
    this.attachmentLoading = true;
    try {
      if (this.display.isOfficeViewable(file)) {
        const path = await this.committeeFileService.attachmentLink(file);
        if (sequence === this.fileLoadSequence) {
          const url = new URL(path, window.location.origin).href;
          this.fullScreenUrl = officeViewerUrl(url);
          this.embedUrl = this.sanitizer.bypassSecurityTrustResourceUrl(officeViewerEmbedUrl(url));
        }
      } else {
        const blob = await this.committeeFileService.attachment(file);
        if (sequence === this.fileLoadSequence) {
          this.attachmentObjectUrl = URL.createObjectURL(blob);
          this.fullScreenUrl = this.attachmentObjectUrl;
          this.embedUrl = this.sanitizer.bypassSecurityTrustResourceUrl(this.attachmentObjectUrl);
        }
      }
    } catch (error) {
      this.logger.error("could not preview document", error);
    } finally {
      if (sequence === this.fileLoadSequence) {
        this.attachmentLoading = false;
      }
    }
  }

  private refreshVisibility(): void {
    if (this.committeeFile && this.committeeReferenceData) {
      this.allowViewing = this.committeeReferenceData.isVisible(this.committeeFile.fileType, this.memberResourcesReferenceData.platformAdminOn())
        || this.emailedAccess.grantsFile(this.committeeFile.id);
      this.notFound = !this.allowViewing;
      if (this.allowViewing && !this.autoPrintTriggered
        && this.display.isComposedDocument(this.committeeFile)
        && queryValueFrom(this.route.snapshot.queryParamMap, StoredValue.PRINT, COMMITTEE_DOCUMENT_QUERY_SPECS[StoredValue.PRINT]) === "true") {
        this.autoPrintTriggered = true;
        setTimeout(() => this.print(), 500);
      }
    }
  }

  print(): void {
    void this.documentEditor?.print();
  }

  navigateBack(): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: encodedQueryParams({[StoredValue.DOCUMENT]: null, [StoredValue.FILE]: null, [StoredValue.ACCESS]: null, [StoredValue.PRINT]: null}, COMMITTEE_DOCUMENT_QUERY_SPECS),
      queryParamsHandling: "merge"
    });
  }
}
