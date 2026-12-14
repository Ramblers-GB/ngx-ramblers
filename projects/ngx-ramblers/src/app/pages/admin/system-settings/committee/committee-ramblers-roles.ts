import { Component, EventEmitter, inject, Input, OnChanges, OnDestroy, OnInit, Output } from "@angular/core";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faCheckDouble, faEye, faEyeSlash, faIdBadge, faRotateLeft } from "@fortawesome/free-solid-svg-icons";
import { NgxLoggerLevel } from "ngx-logger";
import { Subscription } from "rxjs";
import { isEqual } from "es-toolkit/compat";
import { CommitteeMember, CommitteeRoleChange, RejectedRamblersRole } from "../../../../models/committee.model";
import { Member } from "../../../../models/member.model";
import { SystemConfig } from "../../../../models/system.model";
import { committeeRoleChanges, committeeRolesWithChanges, ramblersCommitteeRoles, vacantRoleTypesNotListed } from "../../../../functions/committee-ramblers-roles";
import { areaSite } from "../../../../functions/site-membership";
import { LoggerFactory } from "../../../../services/logger-factory.service";
import { MemberService } from "../../../../services/member/member.service";
import { SystemConfigService } from "../../../../services/system/system-config.service";
import { SalesforceConfigService } from "../../../../services/salesforce/salesforce-config.service";
import { StringUtilsService } from "../../../../services/string-utils.service";
import { DateUtilsService } from "../../../../services/date-utils.service";

@Component({
  selector: "app-committee-ramblers-roles",
  imports: [FontAwesomeModule],
  template: `
    @if (hidable() || (rejections?.length ?? 0) > 0) {
      <div class="alert alert-warning d-flex align-items-start gap-2 mb-3">
        <fa-icon [icon]="faIdBadge" class="flex-shrink-0 mt-1"/>
        <div class="flex-grow-1 min-w-0">
          @if (changes.length > 0) {
            <strong class="d-block">{{ stringUtils.pluraliseWithCount(changes.length, "suggestion") }} from the Ramblers roles</strong>
          } @else {
            <strong class="d-block">No suggestions left from the Ramblers roles</strong>
          }
          @if (hidable()) {
            @if (suggestionsHidden) {
              <span>Hidden, so the list below shows only your committee settings.</span>
            } @else if (changes.length > 0) {
              <span>{{ loadedDescription() }}. Accept or reject each one under its role, then Save.{{ afterLoadDescription() }}</span>
            }
          }
          @if ((rejections?.length ?? 0) > 0) {
            <span class="ms-1">{{ stringUtils.pluraliseWithCount(rejections.length, "suggestion") }} rejected.</span>
          }
        </div>
        @if (hidable()) {
          <button type="button" class="btn btn-sm btn-quiet text-nowrap" (click)="suggestionsHiddenChange.emit(!suggestionsHidden)">
            <fa-icon [icon]="suggestionsHidden ? faEye : faEyeSlash" class="me-1"/>{{ suggestionsHidden ? "Show suggestions" : "Hide suggestions" }}
          </button>
        }
        @if ((rejections?.length ?? 0) > 0 && !(suggestionsHidden && hidable())) {
          <button type="button" class="btn btn-sm btn-quiet text-nowrap" (click)="restoreRejected()">
            <fa-icon [icon]="faRotateLeft" class="me-1"/>Restore rejected
          </button>
        }
        @if (changes.length > 0 && !suggestionsHidden) {
          <button type="button" class="btn btn-sm btn-primary text-nowrap" (click)="applyAll()">
            <fa-icon [icon]="faCheckDouble" class="me-1"/>Accept all
          </button>
        }
      </div>
    }`
})
export class CommitteeRamblersRolesComponent implements OnInit, OnChanges, OnDestroy {

  @Input() roles: CommitteeMember[] = [];
  @Input() baseDomain: string | null = null;
  @Input() rejections: RejectedRamblersRole[] | null = [];
  @Input() suggestionsHidden = false;
  @Output() suggestionsHiddenChange = new EventEmitter<boolean>();
  @Output() membersChange = new EventEmitter<Member[]>();
  @Output() rolesChange = new EventEmitter<CommitteeMember[]>();
  @Output() changesChange = new EventEmitter<CommitteeRoleChange[]>();
  @Output() vacantRoleTypesNotListedChange = new EventEmitter<string[]>();
  @Output() rejectionsChange = new EventEmitter<RejectedRamblersRole[]>();

  protected readonly faEye = faEye;
  protected readonly faEyeSlash = faEyeSlash;
  protected readonly faIdBadge = faIdBadge;
  protected readonly faRotateLeft = faRotateLeft;
  protected readonly faCheckDouble = faCheckDouble;
  protected changes: CommitteeRoleChange[] = [];
  protected stringUtils = inject(StringUtilsService);
  private dateUtils = inject(DateUtilsService);
  private memberService = inject(MemberService);
  private systemConfigService = inject(SystemConfigService);
  private salesforceConfigService = inject(SalesforceConfigService);
  private logger = inject(LoggerFactory).createLogger("CommitteeRamblersRolesComponent", NgxLoggerLevel.ERROR);
  private members: Member[] = [];
  private notListed: string[] = [];
  private systemConfig: SystemConfig | null = null;
  private lastLoadedAt: number | null = null;
  private subscriptions: Subscription[] = [];

  async ngOnInit(): Promise<void> {
    this.subscriptions.push(this.systemConfigService.events().subscribe(config => {
      this.systemConfig = config;
      this.refreshChanges();
    }));
    try {
      const [members, salesforceConfig] = await Promise.all([this.memberService.all(), this.salesforceConfigService.refresh()]);
      this.members = members;
      this.membersChange.emit(members);
      this.lastLoadedAt = salesforceConfig?.lastSyncedAt ?? null;
      this.refreshChanges();
    } catch (error) {
      this.logger.info("Ramblers roles unavailable (likely not a member administrator):", error);
      this.members = [];
      this.refreshChanges();
    }
  }

  ngOnChanges(): void {
    this.refreshChanges();
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
  }

  private refreshChanges(): void {
    const groupSite = this.systemConfig ? !areaSite(this.systemConfig) : true;
    const ramblersRoles = ramblersCommitteeRoles(this.members, this.systemConfig?.volunteers, groupSite);
    const changes = committeeRoleChanges(this.roles ?? [], this.members, ramblersRoles, this.rejections ?? []);
    if (!isEqual(changes, this.changes)) {
      this.changes = changes;
      Promise.resolve().then(() => this.changesChange.emit(changes));
    }
    const notListed = vacantRoleTypesNotListed(this.roles ?? [], this.members, groupSite);
    if (!isEqual(notListed, this.notListed)) {
      this.notListed = notListed;
      Promise.resolve().then(() => this.vacantRoleTypesNotListedChange.emit(notListed));
    }
  }

  protected hidable(): boolean {
    return this.changes.length > 0 || this.notListed.length > 0;
  }

  loadedDescription(): string {
    if (this.lastLoadedAt) {
      return `Loaded ${this.dateUtils.displayDateAndTime(this.lastLoadedAt)}`;
    } else {
      return "Made from the last load";
    }
  }

  afterLoadDescription(): string {
    if (this.systemConfig?.volunteers?.applyCommitteeRolesAfterLoad) {
      return " They are also made automatically after each Ramblers Team Emails load.";
    } else {
      return "";
    }
  }

  restoreRejected(): void {
    this.rejectionsChange.emit([]);
  }

  applyAll(): void {
    this.rolesChange.emit(committeeRolesWithChanges(this.roles ?? [], this.changes, this.baseDomain || null));
  }
}
