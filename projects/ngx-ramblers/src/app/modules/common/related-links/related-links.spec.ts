import { TestBed } from "@angular/core/testing";
import { of } from "rxjs";
import { provideNoopAnimations } from "@angular/platform-browser/animations";
import { RelatedLinksComponent } from "./related-links";
import { DisplayedWalk } from "../../../models/walk.model";
import { WalksConfig } from "../../../models/walks-config.model";
import { AppInstallPlatform } from "../../../models/route-follow.model";
import { WalkDisplayService } from "../../../pages/walks/walk-display.service";
import { LoggerFactory } from "../../../services/logger-factory.service";
import { GoogleMapsService } from "../../../services/google-maps.service";
import { MeetupService } from "../../../services/meetup.service";
import { LinksService } from "../../../services/links.service";
import { VenueService } from "../../../services/venue/venue.service";
import { WalksConfigService } from "../../../services/system/walks-config.service";
import { UrlService } from "../../../services/url.service";
import { AppShellService } from "../../../services/maps/app-shell.service";
import { MemberLoginService } from "../../../services/member/member-login.service";
import { UiActionsService } from "../../../services/ui-actions.service";
import { StoredValue } from "../../../models/ui-actions.model";
import { By } from "@angular/platform-browser";
import { DirectionsDropdown } from "../../../shared/components/directions-dropdown";
import { DirectionsApp } from "../../../models/locate.model";

describe("Walk directions action", () => {
  const stored = new Map<string, string>();
  const uiActions = {
    initialValueFor: (parameter: string, defaultValue: string) => stored.get(parameter) ?? defaultValue,
    saveValueFor: (parameter: string, value: string) => stored.set(parameter, value)
  };

  function renderedWalk() {
    const fixture = TestBed.createComponent(RelatedLinksComponent);
    fixture.componentRef.setInput("displayedWalk", {walk: {fields: {}, groupEvent: {start_location: {latitude: 51.5012345, longitude: -0.1023456}}}} as DisplayedWalk);
    fixture.componentRef.setInput("walksConfigOverride", {
      relatedLinkShowDirections: true, relatedLinkShowCalendar: false, relatedLinkShowWhat3words: false
    } as WalksConfig);
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    stored.clear();
    TestBed.configureTestingModule({providers: [
      provideNoopAnimations(),
      {provide: LoggerFactory, useValue: {createLogger: () => ({info: vi.fn()})}},
      {provide: LinksService, useValue: {linksFrom: () => ({})}},
      {provide: WalkDisplayService, useValue: {locationGridReferenceLink: () => null}},
      {provide: WalksConfigService, useValue: {events: () => of({})}},
      {provide: AppShellService, useValue: {platform: () => AppInstallPlatform.ANDROID, mobilePlatform: () => true}},
      {provide: MemberLoginService, useValue: {memberLoggedIn: () => false}},
      {provide: UiActionsService, useValue: uiActions},
      ...[GoogleMapsService, MeetupService, VenueService, UrlService].map(provide => ({provide, useValue: {}}))
    ]});
  });

  it("offers one Drive to the start dropdown that opens Google Maps by default, with Waze as the alternative", () => {
    const fixture = renderedWalk();
    const dropdowns = fixture.nativeElement.querySelectorAll("app-contact-action-dropdown");
    expect(dropdowns.length).toBe(1);
    expect(dropdowns[0].textContent).toContain("Drive to the start in Google Maps");
    const link = dropdowns[0].querySelector("a.tooltip-link");
    expect(link.getAttribute("href")).toBe("https://www.google.com/maps/dir/?api=1&destination=51.5012345,-0.1023456&travelmode=driving&dir_action=navigate");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.hasAttribute("dropdownToggle")).toBe(false);
    const menuToggle = dropdowns[0].querySelector("button[dropdownToggle]");
    expect(menuToggle.getAttribute("aria-label")).toBe("Choose another app for directions to the start");
    const actions = fixture.debugElement.query(By.directive(DirectionsDropdown)).componentInstance.actions();
    expect(actions.map(action => action.label)).toEqual(["Google Maps", "Waze"]);
    expect(actions[1].href).toBe("https://waze.com/ul?ll=51.501235,-0.102346&navigate=yes");
    fixture.destroy();
  });

  it("remembers the app last chosen and opens that one next time", () => {
    const first = renderedWalk();
    first.debugElement.query(By.directive(DirectionsDropdown)).componentInstance.actions()[1].onSelect();
    expect(stored.get(StoredValue.DIRECTIONS_APP)).toBe("Waze");
    first.destroy();
    const next = renderedWalk();
    const link = next.nativeElement.querySelector("app-contact-action-dropdown a.tooltip-link");
    expect(next.nativeElement.textContent).toContain("Drive to the start in Waze");
    expect(link.getAttribute("href")).toBe("https://waze.com/ul?ll=51.501235,-0.102346&navigate=yes");
    next.destroy();
  });

  it("shows directions inside the page for apps that can be shown there, and remembers that choice too", () => {
    const fixture = TestBed.createComponent(DirectionsDropdown);
    fixture.componentRef.setInput("latitude", 51.5012345);
    fixture.componentRef.setInput("longitude", -0.1023456);
    fixture.componentRef.setInput("inlineApps", [DirectionsApp.GOOGLE_MAPS, DirectionsApp.WAZE]);
    fixture.detectChanges();
    const shown: DirectionsApp[] = [];
    fixture.componentInstance.show.subscribe((app: DirectionsApp) => shown.push(app));
    const label = fixture.nativeElement.querySelector("button.tooltip-link");
    expect(label.getAttribute("type")).toBe("button");
    label.click();
    expect(shown).toEqual([DirectionsApp.GOOGLE_MAPS]);
    shown.length = 0;
    expect(fixture.nativeElement.querySelector("button[dropdownToggle]")).not.toBeNull();
    const waze = fixture.componentInstance.actions()[1];
    expect(waze.href).toBeUndefined();
    waze.onClick();
    expect(shown).toEqual([DirectionsApp.WAZE]);
    expect(stored.get(StoredValue.DIRECTIONS_APP)).toBe("Waze");
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain("Directions in Waze");
    fixture.destroy();
  });
});
