import { Component, inject, Input, OnDestroy, OnInit } from "@angular/core";
import { ActivatedRoute, Router } from "@angular/router";
import { NgxLoggerLevel } from "ngx-logger";
import { Subscription } from "rxjs";
import { AlbumView, FocalPointTarget, PageContent, PageContentRow } from "../../../models/content-text.model";
import { FocalPoint } from "../focal-point-picker/focal-point-picker";
import { Logger, LoggerFactory } from "../../../services/logger-factory.service";
import { PageContentActionsService } from "../../../services/page-content-actions.service";
import { UrlService } from "../../../services/url.service";
import { ContentMetadataService } from "../../../services/content-metadata.service";
import { AlbumEditRole, ContentMetadata, draftFiles, LazyLoadingMetadata } from "../../../models/content-metadata.model";
import { MarkdownComponent } from "ngx-markdown";
import { CardImageComponent } from "../card/image/card-image";
import { AlbumComponent } from "../../../album/view/album";
import { DisplayDayPipe } from "../../../pipes/display-day.pipe";
import { SocialShareAlbumComponent } from "../../../carousel/edit/social-share-album/social-share-album";
import { SocialPostLinksComponent } from "../../../album/view/social-post-links";
import { RootFolder } from "../../../models/system.model";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faChevronDown, faChevronUp, faImages, faShareNodes } from "@fortawesome/free-solid-svg-icons";
import { BroadcastService } from "../../../services/broadcast-service";
import { EventSlugResolverService } from "../../../services/walks-and-events/event-slug-resolver.service";
import { NamedEventType } from "../../../models/broadcast.model";
import { SocialPublishService } from "../../../services/social/social-publish.service";
import { CreateWalkAlbumService } from "../../../services/walks/create-walk-album.service";
import { StoredValue } from "../../../models/ui-actions.model";
import { WalkAlbumWorkflow } from "./walk-album-workflow";
import { AlbumDraftsAlert } from "./album-drafts-alert";
import { encodedQueryParams, QUERY_BOOLEAN, QueryParamSpecs, queryValueFrom } from "../../../functions/query-params";

const QUERY_SPECS: QueryParamSpecs = {
  [StoredValue.ALBUM_SHARE]: QUERY_BOOLEAN,
  [StoredValue.ALBUM_WORKFLOW]: QUERY_BOOLEAN
};

@Component({
  selector: "app-dynamic-content-view-album",
  styles: [`
    :host
      display: block

    .share-toggle-bar
      position: sticky
      top: 0
      z-index: 40
      display: flex
      flex-wrap: wrap
      align-items: center
      gap: 12px
      margin: 0 0 1rem
      padding: 0.5rem 0
      background: linear-gradient(180deg, rgba(255, 255, 255, 0.97) 70%, rgba(255, 255, 255, 0.88) 100%)
      backdrop-filter: blur(8px)

    .share-panel-shell
      margin-bottom: 1.25rem

    @media (max-width: 767.98px)
      .share-toggle-bar
        align-items: stretch
        gap: 8px

      .gold-pill-btn
        width: 100%
  `],
  template: `
    @if (actions.isAlbum(row) && albumWorkflow && role && walkAlbum()) {
      <div [class]="actions.rowClasses(row)">
        <div class="col-sm-12">
          <app-walk-album-workflow [row]="row" [pageContent]="pageContent" [role]="role"/>
        </div>
      </div>
    } @else if (actions.isAlbum(row)) {
      <div [class]="actions.rowClasses(row)">
        @if (walkAlbum() && role === AlbumEditRole.CURATOR && pendingDraftCount > 0) {
          <div class="col-sm-12">
            <app-album-drafts-alert
              [title]="pendingDraftCount + (pendingDraftCount === 1 ? ' photo is' : ' photos are') + ' awaiting approval'"
              message="Members have added photos to this album. They stay hidden from visitors until you approve them."
              buttonLabel="Review photos"
              (review)="openWorkflow()"/>
          </div>
        }
        @if (row.carousel.showTitle && row.carousel.albumView !== AlbumView.BACKGROUNDS) {
          <div class="col-sm-12">
            <h1>{{ row.carousel.title }}</h1>
            <h3>{{ row.carousel.eventDate | displayDay }}
              @if (row.carousel.subtitle) {
                @if (row.carousel.eventId) {
                  <span> - <a delay="500"
                              [href]="urlService.linkUrl({area: row.carousel.eventType, id: eventLinkId() })">
                  {{ row.carousel.subtitle }}</a></span>
                }
                @if (!row.carousel.eventId) {
                  <span>{{ row.carousel.subtitle }}</span>
                }
              }
            </h3>
          </div>
        }
        @if (shareBarVisible() || contributeButtonVisible()) {
          <div class="col-sm-12">
            <div class="share-toggle-bar">
              @if (contributeButtonVisible()) {
                <button type="button" class="gold-pill-btn" (click)="openWorkflow()">
                  <span class="gold-pill-icon" aria-hidden="true">
                    <fa-icon [icon]="faImages"/>
                  </span>
                  {{ contributeButtonCaption() }}
                </button>
              }
              @if (canShareAlbum) {
                <button type="button"
                        class="gold-pill-btn"
                        [class.open]="shareExpanded"
                        [attr.aria-expanded]="shareExpanded"
                        (click)="toggleShare()">
                  <span class="gold-pill-icon" aria-hidden="true">
                    <fa-icon [icon]="faShareNodes"/>
                  </span>
                  {{ shareExpanded ? "Hide social sharing" : "Share to social" }}
                  <fa-icon [icon]="shareExpanded ? faChevronUp : faChevronDown"/>
                </button>
              }
              @if (hasSocialPostLinks && !shareExpanded) {
                <app-social-post-links [albumName]="row.carousel?.name"/>
              }
            </div>
            @if (canShareAlbum && shareExpanded) {
              <div class="share-panel-shell">
                <app-social-share-album [contentMetadata]="shareAlbumContentMetadata"
                                        [caption]="shareAlbumCaption()"
                                        [eventDate]="row.carousel?.eventDate"
                                        [walkTitle]="row.carousel?.subtitle"
                                        (done)="collapseShare()"/>
              </div>
            }
          </div>
        }
        @if (row.carousel?.showCoverImageAndText && row.carousel?.albumView !== AlbumView.BACKGROUNDS) {
          <div class="col-sm-12 mb-2">
            <div markdown [data]="row.carousel?.introductoryText"></div>
            @if (lazyLoadingMetadata?.contentMetadata?.coverImage) {
              <app-card-image
                [height]="row.carousel?.coverImageHeight"
                [borderRadius]="row.carousel?.coverImageBorderRadius"
                [focalPoint]="coverImageFocalPoint()"
                [imageSource]="urlService.imageSourceFor({image:lazyLoadingMetadata.contentMetadata?.coverImage},
                                  lazyLoadingMetadata.contentMetadata)">
              </app-card-image>
            }
          </div>
        }
        @if (row.carousel?.showPreAlbumText) {
          <div markdown [data]="row.carousel.preAlbumText" class="col-sm-12 mt-2"></div>
        }
        <div class="col-sm-12">
          <app-album (lazyLoadingMetadataChange)="onLazyLoadingMetadataChange($event)"
                     [album]="row.carousel" [index]="index"
                     [emptyAlbumActionLabel]="contributeButtonVisible() ? contributeButtonCaption() : null"/>
        </div>
      </div>
    }`,
  imports: [MarkdownComponent, CardImageComponent, AlbumComponent, DisplayDayPipe, SocialShareAlbumComponent, SocialPostLinksComponent, FontAwesomeModule, WalkAlbumWorkflow, AlbumDraftsAlert]
})
export class DynamicContentViewAlbum implements OnInit, OnDestroy {
  protected readonly AlbumView = AlbumView;
  protected readonly faShareNodes = faShareNodes;
  protected readonly faChevronDown = faChevronDown;
  protected readonly faChevronUp = faChevronUp;
  protected readonly faImages = faImages;
  protected readonly AlbumEditRole = AlbumEditRole;
  public role: AlbumEditRole | null = null;
  public albumWorkflow = false;
  public pendingDraftCount = 0;
  private shareRequested = false;
  public lazyLoadingMetadata: LazyLoadingMetadata;
  public shareAlbumContentMetadata: ContentMetadata = null;
  public canShareAlbum = false;
  public shareExpanded = false;
  public hasSocialPostLinks = false;
  public contentMetadataService: ContentMetadataService = inject(ContentMetadataService);
  public actions: PageContentActionsService = inject(PageContentActionsService);
  public urlService: UrlService = inject(UrlService);
  private createWalkAlbumService = inject(CreateWalkAlbumService);
  private activatedRoute = inject(ActivatedRoute);
  private router = inject(Router);
  private socialPublishService = inject(SocialPublishService);
  private eventSlugResolver = inject(EventSlugResolverService);
  private broadcastService = inject(BroadcastService);
  private loggerFactory: LoggerFactory = inject(LoggerFactory);
  private logger: Logger = this.loggerFactory.createLogger("DynamicContentViewAlbumComponent", NgxLoggerLevel.ERROR);
  private subscriptions: Subscription[] = [];

  @Input()
  public row: PageContentRow;
  @Input()
  public index: number;
  @Input()
  public pageContent: PageContent;

  ngOnInit() {
    this.logger.info("ngOnInit for", this.row.carousel?.name);
    this.refreshShareAccess();
    this.loadSocialPostLinkPresence();
    this.subscriptions.push(
      this.broadcastService.on(NamedEventType.MEMBER_LOGIN_COMPLETE, () => this.refreshShareAccess()),
      this.broadcastService.on(NamedEventType.MEMBER_LOGOUT_COMPLETE, () => this.refreshShareAccess()),
      this.activatedRoute.queryParamMap.subscribe(params => {
        this.albumWorkflow = queryValueFrom(params, StoredValue.ALBUM_WORKFLOW, QUERY_SPECS[StoredValue.ALBUM_WORKFLOW]) === "true";
        this.shareRequested = queryValueFrom(params, StoredValue.ALBUM_SHARE, QUERY_SPECS[StoredValue.ALBUM_SHARE]) === "true";
        if (!this.albumWorkflow) {
          this.refreshPendingDraftCount();
        }
        this.expandShareIfRequested();
      })
    );
  }

  walkAlbum(): boolean {
    return !!this.row?.carousel?.eventId;
  }

  openWorkflow(): void {
    void this.router.navigate([], {
      relativeTo: this.activatedRoute,
      queryParams: encodedQueryParams({[StoredValue.ALBUM_WORKFLOW]: true}, QUERY_SPECS),
      queryParamsHandling: "merge"
    });
  }

  private expandShareIfRequested(): void {
    if (this.shareRequested && this.canShareAlbum && !this.shareExpanded) {
      this.expandShare();
    }
  }

  private refreshPendingDraftCount(): void {
    const albumName = this.row?.carousel?.name;
    if (this.walkAlbum() && this.role === AlbumEditRole.CURATOR && albumName) {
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

  ngOnDestroy(): void {
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
  }

  private async refreshShareAccess(): Promise<void> {
    const albumAllowsShare = !!this.row?.carousel?.allowSocialShare;
    this.role = await this.createWalkAlbumService.albumEditRoleForEventId(this.row?.carousel?.eventId);
    const allowed = albumAllowsShare && this.role === AlbumEditRole.CURATOR;
    this.canShareAlbum = allowed;
    if (allowed) {
      if (!this.shareAlbumContentMetadata) {
        this.loadShareAlbumContentMetadata();
      }
    } else {
      this.shareExpanded = false;
      this.shareAlbumContentMetadata = null;
    }
    this.refreshPendingDraftCount();
    this.expandShareIfRequested();
    this.logger.info("refreshShareAccess: canShareAlbum", allowed, "albumAllowsShare", albumAllowsShare, "role:", this.role);
  }

  toggleShare(): void {
    if (this.shareExpanded) {
      this.collapseShare();
    } else {
      this.expandShare();
    }
  }

  expandShare(): void {
    this.shareExpanded = true;
    if (this.canShareAlbum && !this.shareAlbumContentMetadata) {
      this.loadShareAlbumContentMetadata();
    }
  }

  collapseShare(): void {
    this.shareExpanded = false;
  }

  eventLinkId(): string {
    return this.eventSlugResolver.slugOrId(this.row?.carousel?.eventId);
  }

  shareBarVisible(): boolean {
    return this.canShareAlbum || this.hasSocialPostLinks;
  }

  contributeButtonCaption(): string {
    return this.createWalkAlbumService.albumActionCaption(false, this.role, this.row?.carousel?.name, 0);
  }

  contributeButtonVisible(): boolean {
    const reviewingDrafts = this.role === AlbumEditRole.CURATOR && this.pendingDraftCount > 0;
    return this.walkAlbum() && !!this.role && !reviewingDrafts;
  }

  showSocialPostLinksConfigured(): boolean {
    return !!this.row?.carousel?.name
      && this.row?.carousel?.albumView !== AlbumView.BACKGROUNDS
      && this.row?.carousel?.showSocialPostLinks !== false;
  }

  private loadSocialPostLinkPresence(): void {
    if (!this.showSocialPostLinksConfigured()) {
      this.hasSocialPostLinks = false;
    } else {
      const albumName = this.row?.carousel?.name;
      if (!albumName) {
        this.hasSocialPostLinks = false;
      } else {
        this.socialPublishService.publicationsForAlbum(albumName)
          .then(publications => {
            this.hasSocialPostLinks = (publications || []).some(publication => !!publication.permalink);
            this.logger.info("loadSocialPostLinkPresence:", albumName, "hasSocialPostLinks:", this.hasSocialPostLinks);
          })
          .catch(error => {
            this.hasSocialPostLinks = false;
            this.logger.error("loadSocialPostLinkPresence failed for", albumName, error);
          });
      }
    }
  }

  shareAlbumCaption(): string {
    return this.row?.carousel?.preAlbumText || this.row?.carousel?.introductoryText || "";
  }

  onLazyLoadingMetadataChange(metadata: LazyLoadingMetadata) {
    this.lazyLoadingMetadata = metadata;
    if (this.canShareAlbum && metadata?.contentMetadata?.files?.length) {
      this.shareAlbumContentMetadata = metadata.contentMetadata;
    }
  }

  private loadShareAlbumContentMetadata(): void {
    const albumName = this.row?.carousel?.name;
    if (!albumName) {
      this.shareAlbumContentMetadata = null;
    } else {
      this.contentMetadataService.items(RootFolder.carousels, albumName)
        .then(contentMetadata => {
          if (this.canShareAlbum) {
            this.shareAlbumContentMetadata = contentMetadata;
          }
        })
        .catch(error => {
          this.logger.error("could not load album content metadata for social share:", albumName, error);
          this.shareAlbumContentMetadata = null;
        });
    }
  }

  coverImageFocalPoint(): FocalPoint | null {
    const focalPointTarget = this.row?.carousel?.coverImageFocalPointTarget || FocalPointTarget.BOTH;
    const applyFocalPointToCover = [FocalPointTarget.COVER_IMAGE, FocalPointTarget.BOTH].includes(focalPointTarget);
    return applyFocalPointToCover ? this.row?.carousel?.coverImageFocalPoint : null;
  }

}
