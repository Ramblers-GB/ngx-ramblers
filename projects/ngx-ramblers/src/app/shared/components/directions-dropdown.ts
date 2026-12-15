import { Component, EventEmitter, inject, Input, Output, signal } from "@angular/core";
import { faApple, faGoogle, faWaze } from "@fortawesome/free-brands-svg-icons";
import { AppShellService } from "../../services/maps/app-shell.service";
import { UiActionsService } from "../../services/ui-actions.service";
import { directionsLinks } from "../../functions/locate";
import { DirectionsApp, DirectionsLink } from "../../models/locate.model";
import { StoredValue } from "../../models/ui-actions.model";
import { ContactAction, ContactActionDropdownComponent } from "../../modules/common/contact-action-dropdown/contact-action-dropdown";

@Component({
  selector: "app-directions-dropdown",
  imports: [ContactActionDropdownComponent],
  template: `
    @if (primary(); as first) {
      <div class="d-flex flex-wrap align-items-center gap-2" role="group" [attr.aria-label]="'Directions to ' + label">
        <app-contact-action-dropdown split [menuLabel]="'Choose another app for directions to ' + label" [actions]="actions()" [href]="inline(first.app) ? null : first.url" (labelClick)="choose(first.app)">{{ prompt }} {{ first.app }}</app-contact-action-dropdown>
        <ng-content select="[directions-extra]"/>
      </div>
    }
    <ng-content select="[driving-origin]"/>`
})
export class DirectionsDropdown {
  @Input() latitude: number;
  @Input() longitude: number;
  @Input() label = "this point";
  @Input() prompt = "Directions in";
  @Input() inlineApps: DirectionsApp[] = [];
  @Input() shownApp: DirectionsApp | null = null;
  @Output() show = new EventEmitter<DirectionsApp>();
  private appShell = inject(AppShellService);
  private uiActions = inject(UiActionsService);
  private readonly preferredApp = signal<string>(this.uiActions.initialValueFor(StoredValue.DIRECTIONS_APP, DirectionsApp.GOOGLE_MAPS));
  private readonly appIcons = {[DirectionsApp.GOOGLE_MAPS]: faGoogle, [DirectionsApp.APPLE_MAPS]: faApple, [DirectionsApp.WAZE]: faWaze};

  links(): DirectionsLink[] {
    const all = Number.isFinite(this.latitude) && Number.isFinite(this.longitude) ? directionsLinks(this.latitude, this.longitude, this.appShell.platform()) : [];
    const preferred = this.shownApp ?? this.preferredApp();
    return [...all.filter(link => link.app === preferred), ...all.filter(link => link.app !== preferred)];
  }

  primary(): DirectionsLink | null {
    return this.links()[0] ?? null;
  }

  inline(app: DirectionsApp): boolean {
    return this.inlineApps.includes(app);
  }

  actions(): ContactAction[] {
    return this.links().map(link => this.inline(link.app)
      ? {label: link.app, icon: this.appIcons[link.app], tooltip: `Show directions in ${link.app} here`, onClick: () => this.choose(link.app)}
      : {label: link.app, icon: this.appIcons[link.app], tooltip: `Directions to ${this.label} in ${link.app}, from where you are now`, href: link.url, target: "_blank", onSelect: () => this.choose(link.app)});
  }

  choose(app: DirectionsApp): void {
    this.preferredApp.set(app);
    this.uiActions.saveValueFor(StoredValue.DIRECTIONS_APP, app);
    if (this.inline(app)) {
      this.show.emit(app);
    }
  }
}
