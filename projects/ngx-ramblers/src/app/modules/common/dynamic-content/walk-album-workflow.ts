import { Location } from "@angular/common";
import { Component, inject, Input, OnInit } from "@angular/core";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faArrowLeft, faChevronDown, faChevronUp, faCircleCheck, faImages, faPersonWalking } from "@fortawesome/free-solid-svg-icons";
import { NgxLoggerLevel } from "ngx-logger";
import { AlbumContributor, AlbumEditRole, ContentMetadata, contributorOwnsItem, draftFiles, publishedFiles, WalkAlbumWorkflowStage } from "../../../models/content-metadata.model";
import { FormsModule } from "@angular/forms";
import { MemberLoginService } from "../../../services/member/member-login.service";
import { ContentText, PageContent, PageContentRow, View } from "../../../models/content-text.model";
import { SystemConfig } from "../../../models/system.model";
import { socialPublishingEnabled } from "../../../functions/social-publishing";
import { Logger, LoggerFactory } from "../../../services/logger-factory.service";
import { PageContentService } from "../../../services/page-content.service";
import { ContentMetadataService } from "../../../services/content-metadata.service";
import { SystemConfigService } from "../../../services/system/system-config.service";
import { CreateWalkAlbumService } from "../../../services/walks/create-walk-album.service";
import { SiteEditService } from "../../../site-edit/site-edit.service";
import { ContentTextEditor } from "../tiptap-editor/content-text-editor";
import { ImageListEditComponent } from "../../../carousel/edit/image-list-edit/image-list-edit";
import { SocialShareAlbumComponent } from "../../../carousel/edit/social-share-album/social-share-album";

@Component({
  selector: "app-walk-album-workflow",
  template: `
    <div class="walk-album-workflow">
      @if (stage === WalkAlbumWorkflowStage.PHOTOS) {
        <div class="alert alert-warning walk-album-workflow-intro mb-3">
          <fa-icon [icon]="faImages" class="flex-shrink-0 mt-1"/>
          <div class="ms-2 min-w-0">
            <strong class="d-block">{{ isDropBox() ? "Send files to the committee" : "Walk photo album" }}</strong>
            @if (curator() && !isDropBox()) {
              <span class="d-none d-md-inline">Check the walk report, then add photos. Save when you finish and you can share the album straight away.</span>
              <span class="d-md-none">Review the report, add photos, then save.</span>
            } @else if (curator()) {
              <span>Review the files people have sent in, then copy or move them into an album.</span>
            } @else if (!isDropBox()) {
              <span>Add your photos, then save. They will appear on the site once the walk leader or an administrator has approved them.</span>
            } @else {
              <span>Add your photos, documents or other files, then save. Only the committee can see them until a committee member puts them in an album.</span>
            }
          </div>
        </div>
        @if (needsContributorDetails()) {
          <section class="thumbnail-heading-frame thumbnail-heading-frame-compact mb-3">
            <div class="p-2">
              <p class="fw-semibold mb-2">Before you add {{ uploads() }}, tell us who you are</p>
              <div class="row g-2">
                <div class="col-md-6">
                  <label for="contributor-name">Your name</label>
                  <input id="contributor-name" type="text" class="form-control input-sm" [(ngModel)]="contributorName" autocomplete="name">
                </div>
                <div class="col-md-6">
                  <label for="contributor-email">Your email address</label>
                  <input id="contributor-email" type="email" class="form-control input-sm" [(ngModel)]="contributorEmail" autocomplete="email">
                </div>
              </div>
              <small class="text-muted d-block mt-2">Your name and email address are recorded against the {{ uploads() }} so the {{ isDropBox() ? "committee" : "walk leader" }} knows who sent them.</small>
              <button type="button" class="btn btn-primary btn-sm mt-3" [disabled]="!contributorDetailsValid()" (click)="confirmContributorDetails()">
                <fa-icon [icon]="faImages" class="me-2"/>Continue to add {{ uploads() }}
              </button>
            </div>
          </section>
        } @else {
          @if (!curator() && isDropBox()) {
            <section class="thumbnail-heading-frame thumbnail-heading-frame-compact mb-3">
              <label class="thumbnail-heading" for="contributor-note">A note for the committee (optional)</label>
              <textarea id="contributor-note" rows="2" class="form-control input-sm" [(ngModel)]="note"
                        placeholder="For example, which walk or event these are from"></textarea>
            </section>
          }
          <section class="walk-album-workflow-photos">
            <app-image-list-edit [name]="row?.carousel?.name"
                                 [workflowMode]="true"
                                 [dropBox]="isDropBox()"
                                 [role]="role"
                                 [contributorIdentity]="contributor"
                                 [uploadNote]="note"
                                 (exit)="onWorkflowImageExit($event)">
              @if (curator() && !isDropBox()) {
                <button albumControls type="button" class="btn btn-quiet w-100 d-inline-flex align-items-center justify-content-center gap-2"
                        [attr.aria-expanded]="workflowReportExpanded" [attr.title]="workflowReportToggleHint()"
                        (click)="toggleWorkflowReport()">
                  <fa-icon [icon]="workflowReportExpanded ? faChevronUp : faChevronDown"/>
                  Walk report
                </button>
              }
              <div albumReport>
                @if (curator() && !isDropBox() && workflowReportExpanded) {
                  <section class="thumbnail-heading-frame thumbnail-heading-frame-compact mb-3">
                    <div class="thumbnail-heading">Walk report</div>
                    <p class="text-muted small">Edit the suggested text below, or replace it with your own report.</p>
                    <app-content-text-editor [initialView]="View.EDIT" [autoFocus]="true" description="walk report"
                                             [text]="row.carousel.preAlbumText" name="walk report"
                                             (changed)="onWorkflowPreAlbumTextChanged($event)"/>
                  </section>
                }
              </div>
            </app-image-list-edit>
          </section>
        }
      } @else if (stage === WalkAlbumWorkflowStage.CONFIRMED) {
        <div class="alert alert-success walk-album-workflow-intro mb-3">
          <fa-icon [icon]="faCircleCheck" class="flex-shrink-0 mt-1"/>
          <div class="ms-2 min-w-0">
            <strong class="d-block">The committee has your files</strong>
            <span>Thank you{{ contributor?.name ? ", " + contributor.name : "" }}. You sent {{ confirmedCount === 1 ? "1 file" : confirmedCount + " files" }}. A committee member will look at them and may add them to one of the group's albums.</span>
          </div>
        </div>
        <button type="button" class="btn btn-quiet" (click)="finish()">
          <fa-icon [icon]="faArrowLeft" class="me-2"/>Back
        </button>
      } @else {
        <div class="alert alert-success walk-album-workflow-intro mb-3">
          <fa-icon [icon]="faCircleCheck" class="flex-shrink-0 mt-1"/>
          <div class="ms-2 min-w-0">
            <strong class="d-block">Photos saved</strong>
          </div>
        </div>
        <app-social-share-album [contentMetadata]="savedAlbum"
                                [caption]="shareCaption()"
                                [eventDate]="row?.carousel?.eventDate"
                                [walkTitle]="row?.carousel?.subtitle"
                                (done)="finish()"/>
        <button type="button" class="btn btn-quiet mt-3" (click)="finish()">
          <fa-icon [icon]="faPersonWalking" class="me-2"/>Back to the walk
        </button>
      }
    </div>`,
  styles: [`
    .walk-album-workflow
      padding-bottom: 0

    .walk-album-workflow-intro
      display: flex
      align-items: flex-start
      margin-bottom: 0.75rem
      padding: 0.75rem 0.85rem
  `],
  imports: [FontAwesomeModule, FormsModule, ContentTextEditor, ImageListEditComponent, SocialShareAlbumComponent]
})
export class WalkAlbumWorkflow implements OnInit {

  private logger: Logger = inject(LoggerFactory).createLogger("WalkAlbumWorkflow", NgxLoggerLevel.ERROR);
  private location: Location = inject(Location);
  private pageContentService = inject(PageContentService);
  private contentMetadataService = inject(ContentMetadataService);
  private createWalkAlbumService = inject(CreateWalkAlbumService);
  private siteEditService = inject(SiteEditService);
  private systemConfigService = inject(SystemConfigService);
  private memberLoginService = inject(MemberLoginService);
  private config: SystemConfig;
  @Input() row: PageContentRow;
  @Input() pageContent: PageContent;
  @Input() role: AlbumEditRole = AlbumEditRole.CURATOR;
  public workflowReportExpanded = true;
  public stage: WalkAlbumWorkflowStage = WalkAlbumWorkflowStage.PHOTOS;
  public savedAlbum: ContentMetadata | null = null;
  public contributor: AlbumContributor | null = null;
  public contributorName = "";
  public contributorEmail = "";
  public note = "";
  public confirmedCount = 0;
  protected readonly View = View;
  protected readonly faArrowLeft = faArrowLeft;
  protected readonly WalkAlbumWorkflowStage = WalkAlbumWorkflowStage;
  protected readonly faImages = faImages;
  protected readonly faChevronUp = faChevronUp;
  protected readonly faChevronDown = faChevronDown;
  protected readonly faCircleCheck = faCircleCheck;
  protected readonly faPersonWalking = faPersonWalking;

  constructor() {
    this.systemConfigService.events().subscribe(config => this.config = config);
  }

  ngOnInit(): void {
    if (this.row?.carousel && this.curator()) {
      this.row.carousel.showPreAlbumText = true;
    }
    const member = this.memberLoginService.memberLoggedIn() ? this.memberLoginService.loggedInMember() : null;
    if (member) {
      this.contributor = {memberId: member.memberId, name: [member.firstName, member.lastName].filter(Boolean).join(" ")};
    }
  }

  needsContributorDetails(): boolean {
    return !this.curator() && !this.contributor;
  }

  contributorDetailsValid(): boolean {
    return this.contributorName.trim().length > 1 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.contributorEmail.trim());
  }

  confirmContributorDetails(): void {
    if (this.contributorDetailsValid()) {
      this.contributor = {name: this.contributorName.trim(), email: this.contributorEmail.trim()};
    }
  }

  curator(): boolean {
    return this.role === AlbumEditRole.CURATOR;
  }

  uploads(): string {
    return this.isDropBox() ? "files" : "photos";
  }

  isDropBox(): boolean {
    return this.createWalkAlbumService.isPhotoDropBoxAlbum(this.row?.carousel?.name);
  }

  toggleWorkflowReport(): void {
    this.workflowReportExpanded = !this.workflowReportExpanded;
  }

  workflowReportToggleHint(): string {
    const text = this.row?.carousel?.preAlbumText || "";
    if (this.workflowReportExpanded) {
      return "Edit the report below; tap here to hide it while adding photos";
    } else if (!text.trim()) {
      return "No report yet - tap to write one";
    } else {
      return "Tap to review or edit the walk report";
    }
  }

  shareCaption(): string {
    return this.row?.carousel?.preAlbumText || this.row?.carousel?.introductoryText || "";
  }

  onWorkflowPreAlbumTextChanged(event: ContentText): void {
    if (this.row?.carousel) {
      this.row.carousel.preAlbumText = event?.text || "";
      this.row.carousel.showPreAlbumText = true;
      this.saveWorkflowPageContent();
    }
  }

  async onWorkflowImageExit(saved?: ContentMetadata | null): Promise<void> {
    const albumName = this.row?.carousel?.name;
    if (saved) {
      if (this.curator() && !this.isDropBox()) {
        await this.saveWorkflowPageContent();
      }
      this.createWalkAlbumService.clearPendingAlbum(saved.name || albumName);
      const sentCount = this.notifyCuratorsOfNewDrafts(saved);
      if (!this.curator() && this.isDropBox()) {
        this.confirmedCount = sentCount;
        this.stage = WalkAlbumWorkflowStage.CONFIRMED;
      } else if (this.shareAvailable(saved)) {
        this.savedAlbum = this.contentMetadataService.withoutDrafts(saved);
        this.stage = WalkAlbumWorkflowStage.SHARE;
      } else {
        await this.finish();
      }
    } else {
      await this.finish();
    }
  }

  async finish(): Promise<void> {
    const albumName = this.row?.carousel?.name;
    const returnedToWalk = await this.createWalkAlbumService.navigateBackToWalkIfNeeded(albumName);
    if (!returnedToWalk) {
      if (this.siteEditService.active()) {
        this.siteEditService.toggle(false);
      }
      this.location.back();
    }
  }

  private notifyCuratorsOfNewDrafts(saved: ContentMetadata): number {
    const eventId = this.row?.carousel?.eventId;
    const myDrafts = draftFiles(saved?.files).filter(file => contributorOwnsItem(this.contributor, file));
    if (!this.curator() && (eventId || this.isDropBox()) && myDrafts.length > 0) {
      this.createWalkAlbumService.notifyPhotosAdded({
        walkId: eventId || undefined,
        albumPath: this.pageContent?.path || saved?.name,
        photoCount: myDrafts.length,
        contributorName: this.contributor?.name,
        contributorEmail: this.contributor?.email,
        note: this.note?.trim() || undefined
      })
        .then(response => this.logger.info("photo notification sent:", response.sent, "to", response.recipients.length, "recipients"))
        .catch(error => this.logger.warn("photo notification failed", error));
    }
    return myDrafts.length;
  }

  private shareAvailable(saved: ContentMetadata): boolean {
    return this.curator()
      && this.row?.carousel?.allowSocialShare !== false
      && socialPublishingEnabled(this.config)
      && publishedFiles(saved?.files).some(file => !!file?.image);
  }

  private async saveWorkflowPageContent(): Promise<void> {
    if (this.pageContent?.path) {
      try {
        await this.pageContentService.createOrUpdate(this.pageContent);
        this.logger.info("saved walk report page content for", this.pageContent.path);
      } catch (error) {
        this.logger.warn("failed to save walk report page content", error);
      }
    }
  }
}
