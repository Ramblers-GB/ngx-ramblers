import { Component, inject, Input, OnDestroy, OnInit } from "@angular/core";
import { ActivatedRoute, Router } from "@angular/router";
import { Subscription } from "rxjs";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faCircleExclamation } from "@fortawesome/free-solid-svg-icons";
import { PageContent, PageContentRow, PageContentType } from "../../../models/content-text.model";
import { AlbumEditRole, draftFiles } from "../../../models/content-metadata.model";
import { RootFolder } from "../../../models/system.model";
import { StoredValue } from "../../../models/ui-actions.model";
import { ContentMetadataService } from "../../../services/content-metadata.service";
import { Logger, LoggerFactory } from "../../../services/logger-factory.service";
import { NgxLoggerLevel } from "ngx-logger";
import { PageContentActionsService } from "../../../services/page-content-actions.service";
import { CreateWalkAlbumService } from "../../../services/walks/create-walk-album.service";
import { WalksConfigService } from "../../../services/system/walks-config.service";
import { BroadcastService } from "../../../services/broadcast-service";
import { NamedEventType } from "../../../models/broadcast.model";
import { WalkAlbumWorkflow } from "./walk-album-workflow";
import { AlbumDraftsAlert } from "./album-drafts-alert";
import { encodedQueryParams, QUERY_BOOLEAN, QueryParamSpecs, queryValueFrom } from "../../../functions/query-params";

const QUERY_SPECS: QueryParamSpecs = {
  [StoredValue.ALBUM_WORKFLOW]: QUERY_BOOLEAN
};

@Component({
  selector: "app-dynamic-content-view-photo-drop-box",
  template: `
    <div [class]="actions.rowClasses(row)">
      <div class="col-sm-12">
        @if (albumRow && role) {
          @if (curator() && !reviewing && pendingDraftCount > 0) {
            <app-album-drafts-alert
              [title]="pendingDraftCount + (pendingDraftCount === 1 ? ' file is' : ' files are') + ' waiting for review'"
              message="People have sent these to the committee. Only committee members can see them until they are moved into an album."
              buttonLabel="Review files"
              (review)="openReview()"/>
          }
          @if (reviewing) {
            <app-walk-album-workflow [row]="albumRow" [pageContent]="pageContent" [role]="AlbumEditRole.CURATOR"/>
          } @else {
            <app-walk-album-workflow [row]="albumRow" [pageContent]="pageContent" [role]="AlbumEditRole.CONTRIBUTOR"/>
          }
        } @else if (loaded && !role) {
          <div class="alert alert-warning">
            <fa-icon [icon]="faCircleExclamation"/>
            <strong class="ms-2">Send files to the committee</strong>
            <div>Please log in to send files to the committee.</div>
          </div>
        }
      </div>
    </div>
  `,
  imports: [WalkAlbumWorkflow, AlbumDraftsAlert, FontAwesomeModule]
})
export class DynamicContentViewPhotoDropBox implements OnInit, OnDestroy {
  actions = inject(PageContentActionsService);
  private createWalkAlbumService = inject(CreateWalkAlbumService);
  private walksConfigService = inject(WalksConfigService);
  private broadcastService = inject(BroadcastService);
  private contentMetadataService = inject(ContentMetadataService);
  private activatedRoute = inject(ActivatedRoute);
  private router = inject(Router);
  private logger: Logger = inject(LoggerFactory).createLogger("DynamicContentViewPhotoDropBox", NgxLoggerLevel.ERROR);
  private subscriptions: Subscription[] = [];
  protected readonly faCircleExclamation = faCircleExclamation;
  protected readonly AlbumEditRole = AlbumEditRole;
  albumRow: PageContentRow | null = null;
  role: AlbumEditRole | null = null;
  reviewRequested = false;
  reviewing = false;
  pendingDraftCount = 0;
  loaded = false;

  @Input() row: PageContentRow;
  @Input() pageContent: PageContent;

  async ngOnInit(): Promise<void> {
    this.subscriptions.push(this.broadcastService.on(NamedEventType.MEMBER_LOGIN_COMPLETE, () => this.refresh()));
    this.subscriptions.push(this.broadcastService.on(NamedEventType.MEMBER_LOGOUT_COMPLETE, () => this.refresh()));
    this.subscriptions.push(this.walksConfigService.events().subscribe(() => this.refresh()));
    this.subscriptions.push(this.activatedRoute.queryParamMap.subscribe(params => {
      this.reviewRequested = queryValueFrom(params, StoredValue.ALBUM_WORKFLOW, QUERY_SPECS[StoredValue.ALBUM_WORKFLOW]) === "true";
      this.refreshReviewState();
    }));
    await this.walksConfigService.walksConfigLoaded();
    await this.refresh();
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
  }

  curator(): boolean {
    return this.role === AlbumEditRole.CURATOR;
  }

  openReview(): void {
    void this.router.navigate([], {
      relativeTo: this.activatedRoute,
      queryParams: encodedQueryParams({[StoredValue.ALBUM_WORKFLOW]: true}, QUERY_SPECS),
      queryParamsHandling: "merge"
    });
  }

  private refreshReviewState(): void {
    this.reviewing = this.curator() && this.reviewRequested;
    this.refreshPendingDraftCount();
  }

  private refreshPendingDraftCount(): void {
    const albumName = this.albumRow?.carousel?.name;
    if (this.curator() && !this.reviewing && albumName) {
      this.contentMetadataService.items(RootFolder.carousels, albumName, true)
        .then(contentMetadata => this.pendingDraftCount = draftFiles(contentMetadata?.files).length)
        .catch(error => {
          this.logger.warn("refreshPendingDraftCount failed for", albumName, error);
          this.pendingDraftCount = 0;
        });
    } else {
      this.pendingDraftCount = 0;
    }
  }

  private async refresh(): Promise<void> {
    this.role = this.createWalkAlbumService.photoDropBoxRole();
    const albumName = await this.createWalkAlbumService.ensurePhotoDropBoxAlbum();
    if (this.albumRow?.carousel?.name !== albumName) {
      this.albumRow = {...this.row, type: PageContentType.ALBUM, carousel: this.actions.defaultAlbum(albumName)};
    }
    this.loaded = true;
    this.refreshReviewState();
  }
}
