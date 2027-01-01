import { booleanAttribute, Component, effect, inject, input, output, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faArrowRight } from "@fortawesome/free-solid-svg-icons";
import { NgxLoggerLevel } from "ngx-logger";
import { meetingPageFrom } from "../../functions/annual-review";
import { googleDrivingDirectionsUrl, osMapsUrl } from "../../functions/locate";
import { AnnualReviewVenueMap } from "../../models/annual-review.model";
import { PageContent, PageContentRow, PageContentType } from "../../models/content-text.model";
import { MapProvider } from "../../models/map.model";
import { AddressQueryService } from "../../services/walks/address-query.service";
import { Logger, LoggerFactory } from "../../services/logger-factory.service";
import { PageContentService } from "../../services/page-content.service";
import { DirectionsDropdown } from "../../shared/components/directions-dropdown";
import { DynamicContentViewMap } from "../../modules/common/dynamic-content/dynamic-content-view-map";

const VENUE_ZOOM = 7.8;
const VENUE_MAP_HEIGHT = 460;

@Component({
  selector: "app-annual-review-venue",
  template: `
    @if (venue() && printing()) {
      @if (code()) {
        <div class="venue-code">
          <img [src]="code()" alt=""/>
          <span>Scan for driving directions</span>
        </div>
      }
    } @else if (venue(); as found) {
      <div class="venue">
        <app-dynamic-content-view-map [row]="found.row" [pageContent]="found.page" [showSteps]="false"/>
        <div class="venue-actions">
          <app-directions-dropdown [latitude]="found.latitude" [longitude]="found.longitude" [label]="found.description" prompt="Directions in"/>
          <a class="btn btn-quiet" [href]="osMapsUrl(found.latitude, found.longitude)" target="_blank" rel="noopener">
            <img class="venue-app" src="/assets/images/local/ordnance-survey.png" alt=""/> Open in OS Maps</a>
          @if (found.page) {
            <a class="btn btn-quiet" [routerLink]="'/' + found.page.path"><fa-icon [icon]="faArrowRight"/> Meeting page</a>
          }
        </div>
      </div>
    }
  `,
  styles: [`
    .venue
      width: min(100% - 2.5rem, var(--content-width, 56rem))
      margin: 2rem auto 0

    .venue-actions
      display: flex
      flex-wrap: wrap
      gap: .75rem
      margin-top: 1rem

    .venue-app
      height: 1.25rem

    .venue-code
      display: flex
      align-items: center
      gap: 4mm
      margin-bottom: 3mm
      font-size: 9pt
      font-weight: 700
      break-inside: avoid
      img
        width: 24mm
        height: 24mm
  `],
  host: {"[attr.data-settling]": "printing() && !settled() ? '' : null"},
  imports: [FontAwesomeModule, DirectionsDropdown, DynamicContentViewMap, RouterLink]
})
export class AnnualReviewVenueComponent {
  private readonly logger: Logger = inject(LoggerFactory).createLogger("AnnualReviewVenueComponent", NgxLoggerLevel.ERROR);
  private readonly pageContentService = inject(PageContentService);
  private readonly addressQueryService = inject(AddressQueryService);
  readonly postcode = input.required<string>();
  readonly wording = input.required<string>();
  readonly printing = input(false, {transform: booleanAttribute});
  readonly missing = output<void>();
  readonly code = signal<string | null>(null);
  readonly settled = signal(false);
  protected readonly osMapsUrl = osMapsUrl;
  protected readonly faArrowRight = faArrowRight;
  readonly venue = signal<AnnualReviewVenueMap | null>(null);

  constructor() {
    effect(() => void this.find(this.postcode(), this.wording()));
  }

  private async find(postcode: string, wording: string): Promise<void> {
    const venue = await this.fromMeetingPage(postcode, wording)
      .then(found => found || this.fromPostcode(postcode))
      .catch(error => {
        this.logger.warn("venue not found for", postcode, error);
        return null;
      });
    if (venue) {
      if (this.printing()) {
        await this.createCode(venue);
      }
      this.venue.set(venue);
    } else {
      this.missing.emit();
    }
    this.settled.set(true);
  }

  private async createCode(venue: AnnualReviewVenueMap): Promise<void> {
    try {
      const {toDataURL} = await import("qrcode");
      this.code.set(await toDataURL(googleDrivingDirectionsUrl(venue.latitude, venue.longitude), {margin: 0, width: 600}));
    } catch (error) {
      this.logger.warn("directions code not created:", error);
    }
  }

  private async fromMeetingPage(postcode: string, wording: string): Promise<AnnualReviewVenueMap | null> {
    const pages = await this.pageContentService.all({criteria: {"rows.location.start.postcode": postcode}, sort: {path: -1}});
    const page = meetingPageFrom(pages.filter(candidate => this.mapRow(candidate) && candidate.rows.some(row => row.location?.start?.latitude)), wording);
    const start = page?.rows.find(row => row.location?.start?.latitude)?.location.start;
    return page ? {latitude: start.latitude, longitude: start.longitude, description: start.description || postcode, row: this.mapRow(page), page} : null;
  }

  private mapRow(page: PageContent): PageContentRow | undefined {
    return page.rows?.find(row => row.type === PageContentType.MAP && row.map);
  }

  private async fromPostcode(postcode: string): Promise<AnnualReviewVenueMap | null> {
    const found = await this.addressQueryService.gridReferenceLookup(postcode);
    if (found?.latlng) {
      const {lat: latitude, lng: longitude} = found.latlng;
      const map = {mapCenter: [latitude, longitude] as [number, number], mapZoom: VENUE_ZOOM, mapHeight: VENUE_MAP_HEIGHT, provider: MapProvider.OS, showControlsDefault: false, allowControlsToggle: false, showWaypointsDefault: true, allowWaypointsToggle: false, autoFitBounds: false, routes: [], markers: [{latitude, longitude, label: postcode}]};
      return {latitude, longitude, description: postcode, row: {type: PageContentType.MAP, maxColumns: 1, showSwiper: false, columns: [], map}, page: null};
    } else {
      return null;
    }
  }
}
