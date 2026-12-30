import { Component, EventEmitter, inject, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges } from "@angular/core";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faCircleExclamation, faMapLocationDot, faMapPin } from "@fortawesome/free-solid-svg-icons";
import { ReplaySubject, Subscription } from "rxjs";
import { debounceTime, distinctUntilChanged, switchMap } from "rxjs/operators";
import { LocationDetails } from "../../models/ramblers-walks-manager.model";
import { PostcodeNavigationCheck, PostcodeNavigationStatus } from "../../models/postcode-navigation.model";
import { StoredValue } from "../../models/ui-actions.model";
import { DistanceUnit } from "../../models/walk.model";
import { encodedLocatePoints, locatePageUrl } from "../../functions/locate";
import { MemberLoginService } from "../../services/member/member-login.service";
import { PostcodeNavigationService } from "../../services/maps/postcode-navigation.service";
import { RouteFollowService } from "../../services/maps/route-follow.service";
import { UiActionsService } from "../../services/ui-actions.service";

@Component({
  selector: "app-postcode-navigation-check",
  imports: [FontAwesomeModule],
  template: `
    @if (result && warning) {
      <div class="alert alert-warning d-flex align-items-start gap-2 mt-2 mb-0" role="status">
        <fa-icon class="mt-1" [icon]="faCircleExclamation"/>
        <div>
          <strong class="d-block">{{ title }}</strong>
          {{ message }}
          @if (comparisonUrl) {
            <div class="mt-2">
              @if (!compareInPlace) {
                <a class="btn btn-sm btn-primary" [href]="comparisonUrl" target="_blank" rel="noopener"><fa-icon [icon]="faMapLocationDot" class="me-2"/>Compare pin and postcode</a>
              } @else if (comparisonActive) {
                <button type="button" class="btn btn-sm btn-primary" (click)="clearComparison.emit()"><fa-icon [icon]="faMapPin" class="me-2"/>Show walk pin only</button>
              } @else {
                <button type="button" class="btn btn-sm btn-primary" (click)="compare.emit(result)"><fa-icon [icon]="faMapLocationDot" class="me-2"/>Show both points on map</button>
              }
            </div>
          }
        </div>
      </div>
    }
  `
})
export class PostcodeNavigationCheckComponent implements OnInit, OnChanges, OnDestroy {
  @Input() latitude: number | null = null;
  @Input() longitude: number | null = null;
  @Input() postcode: string | null = null;
  @Input() compareInPlace = false;
  @Input() comparisonActive = false;
  @Input() paused = false;
  @Output() compare = new EventEmitter<PostcodeNavigationCheck>();
  @Output() clearComparison = new EventEmitter<void>();
  private navigation = inject(PostcodeNavigationService);
  private login = inject(MemberLoginService);
  private followService = inject(RouteFollowService);
  private uiActions = inject(UiActionsService);
  private locations = new ReplaySubject<LocationDetails>(1);
  private subscriptions: Subscription[] = [];
  result: PostcodeNavigationCheck | null = null;
  protected readonly faCircleExclamation = faCircleExclamation;
  protected readonly faMapLocationDot = faMapLocationDot;
  protected readonly faMapPin = faMapPin;

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.paused && (changes["latitude"] || changes["longitude"] || changes["postcode"] || changes["paused"])) {
      this.locations.next({latitude: this.latitude, longitude: this.longitude, postcode: this.postcode,
        description: null, grid_reference_6: null, grid_reference_8: null, grid_reference_10: null, w3w: null});
    }
  }

  ngOnInit(): void {
    this.subscriptions.push(this.locations.pipe(
      distinctUntilChanged((previous, current) => previous.latitude === current.latitude && previous.longitude === current.longitude && previous.postcode === current.postcode),
      debounceTime(400),
      switchMap(location => this.navigation.check(location, this.login.memberLoggedIn()))
    ).subscribe(result => {
      if (!result || (result.location.latitude === this.latitude && result.location.longitude === this.longitude && result.location.postcode === this.postcode)) {
        this.result = result;
      }
    }));
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
    this.locations.complete();
  }

  get warning(): boolean {
    return this.result?.status !== PostcodeNavigationStatus.CLOSE;
  }

  get title(): string {
    switch (this.result?.status) {
      case PostcodeNavigationStatus.DETOUR:
      case PostcodeNavigationStatus.SEPARATED: return "Postcode is away from the pin";
      case PostcodeNavigationStatus.INVALID: return "Postcode is not complete";
      case PostcodeNavigationStatus.MISSING: return "No postcode";
      default: return "Postcode could not be checked";
    }
  }

  get message(): string {
    switch (this.result?.status) {
      case PostcodeNavigationStatus.DETOUR: return `${this.result.postcode} is ${this.distance(this.result.drivingMetres)} from the pin by road.`;
      case PostcodeNavigationStatus.SEPARATED: return `${this.result.postcode} is ${this.distance(this.result.separationMetres)} from the pin.`;
      case PostcodeNavigationStatus.INVALID: return "Enter a full UK postcode.";
      case PostcodeNavigationStatus.MISSING: return "Add the nearest postcode to the pin.";
      default: return "Check that it is right for this pin.";
    }
  }

  distance(metres: number): string {
    const stored = this.uiActions.initialValueFor(StoredValue.DISTANCE_UNIT, DistanceUnit.MILES);
    const unit = stored === DistanceUnit.KILOMETRES ? DistanceUnit.KILOMETRES : DistanceUnit.MILES;
    return this.followService.formatDistance(metres, unit);
  }

  get comparisonUrl(): string | null {
    const point = this.result?.postcodePoint;
    const location = this.result?.location;
    return point && location && this.warning ? locatePageUrl({
      [StoredValue.LAT]: location.latitude,
      [StoredValue.LON]: location.longitude,
      [StoredValue.POSTCODE]: this.result.postcode,
      [StoredValue.LOCATE_MAXIMISE]: true,
      [StoredValue.LOCATE_POINTS]: encodedLocatePoints([
        {latitude: location.latitude, longitude: location.longitude, name: "Meeting point", number: 1},
        {latitude: point.lat, longitude: point.lng, name: `Postcode ${this.result.postcode}`, number: 2}
      ])
    }) : null;
  }
}
