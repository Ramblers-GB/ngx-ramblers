import { Component, Input } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { SystemConfig } from "../../../../models/system.model";
import { ThumbnailHeadingFrameComponent } from "../../../../modules/common/thumbnail-heading-frame/thumbnail-heading-frame";

@Component({
  selector: "app-system-search-engines-settings",
  imports: [FormsModule, ThumbnailHeadingFrameComponent],
  template: `
    <app-thumbnail-heading-frame heading="Search Engines">
      @if (systemConfig?.searchEngines) {
        <p>Turn this on for a demo or test site that shouldn't appear in Google and other search engines.</p>
        <div class="form-check mb-3">
          <input class="form-check-input" type="checkbox" id="search-engines-hidden"
                 [(ngModel)]="systemConfig.searchEngines.hidden">
          <label class="form-check-label" for="search-engines-hidden">Hide this site from search engines</label>
        </div>
        <p>People with the address can still visit. Search engines still call, and drop pages as they next read them, which can take weeks.</p>
      }
    </app-thumbnail-heading-frame>`
})
export class SystemSearchEnginesSettings {
  protected systemConfig: SystemConfig;

  @Input({required: true}) set config(config: SystemConfig) {
    this.systemConfig = config;
    if (config && !config.searchEngines) {
      config.searchEngines = {hidden: false};
    }
  }
}
