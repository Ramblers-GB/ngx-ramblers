import { Component, inject, Input, OnDestroy, OnInit } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { NgxLoggerLevel } from "ngx-logger";
import { Subscription } from "rxjs";
import { DEFAULT_PHOTO_DROP_BOX_ALBUM_NAME, SystemConfig } from "../../../../models/system.model";
import { ACCESS_LEVEL_LABELS, AccessLevel, generalAccessLevels } from "../../../../models/member-resource.model";
import { LoggerFactory } from "../../../../services/logger-factory.service";
import { CommitteeConfigService } from "../../../../services/committee/commitee-config.service";
import { CommitteeReferenceData } from "../../../../services/committee/committee-reference-data";

@Component({
  selector: "app-system-photo-drop-box-settings",
  template: `
    <div class="row thumbnail-heading-frame">
      <div class="thumbnail-heading">Photo drop box</div>
      @if (systemConfigInternal?.photoDropBox) {
        <div class="col-sm-12">
          <p>A "Send photos to the committee" page row lets people send photos that are not tied to a walk.
            They wait as drafts in one album until a committee member reviews them and moves them into the right album.</p>
        </div>
        <div class="col-md-4">
          <div class="form-group mb-3">
            <label for="photo-drop-box-album-name">Drop box album name</label>
            <input id="photo-drop-box-album-name" type="text" class="form-control input-sm"
                   [(ngModel)]="systemConfigInternal.photoDropBox.albumName"
                   [placeholder]="defaultPhotoDropBoxAlbumName">
            <small class="form-text text-muted">The album is created the first time someone sends photos.</small>
          </div>
        </div>
        <div class="col-md-4">
          <div class="form-group mb-3">
            <label for="photo-drop-box-notify-role">Committee role to notify</label>
            <select id="photo-drop-box-notify-role" class="form-control input-sm"
                    [(ngModel)]="systemConfigInternal.photoDropBox.notifyRoleType">
              <option [ngValue]="undefined">The role that sends photo upload emails</option>
              @for (role of committeeReferenceData?.committeeMembers() || []; track role.type) {
                <option [ngValue]="role.type">{{ role.description || role.type }}</option>
              }
            </select>
            <small class="form-text text-muted">Receives an email each time photos are sent, with a link to review them.</small>
          </div>
        </div>
        <div class="col-md-4">
          <div class="form-group mb-3">
            <label for="photo-drop-box-access-level">Who can send photos</label>
            <select id="photo-drop-box-access-level" class="form-control input-sm"
                    [(ngModel)]="systemConfigInternal.photoDropBox.accessLevel">
              <option [ngValue]="undefined">Same as walk photo contributions</option>
              @for (level of accessLevels; track level) {
                <option [ngValue]="level">{{ accessLevelDescriptions[level] }}</option>
              }
            </select>
            <small class="form-text text-muted">Logged-in members are not asked for their name or email address.</small>
          </div>
        </div>
      }
    </div>`,
  imports: [FormsModule]
})
export class SystemPhotoDropBoxSettings implements OnInit, OnDestroy {
  protected systemConfigInternal: SystemConfig;
  protected committeeReferenceData: CommitteeReferenceData;
  protected readonly defaultPhotoDropBoxAlbumName = DEFAULT_PHOTO_DROP_BOX_ALBUM_NAME;
  protected readonly accessLevels: AccessLevel[] = generalAccessLevels();
  protected readonly accessLevelDescriptions = ACCESS_LEVEL_LABELS;
  private committeeConfigService = inject(CommitteeConfigService);
  private logger = inject(LoggerFactory).createLogger("SystemPhotoDropBoxSettings", NgxLoggerLevel.ERROR);
  private subscriptions: Subscription[] = [];

  @Input({alias: "config", required: true}) set configValue(systemConfig: SystemConfig) {
    this.handleConfigChange(systemConfig);
  }

  ngOnInit() {
    this.logger.info("constructed:", this.systemConfigInternal?.photoDropBox);
    this.subscriptions.push(this.committeeConfigService.committeeReferenceDataEvents().subscribe(data => this.committeeReferenceData = data));
  }

  ngOnDestroy() {
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
  }

  handleConfigChange(systemConfig: SystemConfig) {
    this.systemConfigInternal = systemConfig;
    if (this.systemConfigInternal && !this.systemConfigInternal.photoDropBox) {
      this.systemConfigInternal.photoDropBox = {};
    }
  }
}
