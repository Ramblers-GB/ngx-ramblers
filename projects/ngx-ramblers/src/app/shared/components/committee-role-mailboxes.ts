import { afterNextRender, Component, ElementRef, EventEmitter, HostListener, inject, Injector, Input, Output } from "@angular/core";
import { RouterLink } from "@angular/router";
import { FormsModule } from "@angular/forms";
import { coerceBooleanProperty } from "@angular/cdk/coercion";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faEnvelope, faRightLeft, faTimes, faTrash, faTriangleExclamation } from "@fortawesome/free-solid-svg-icons";
import { TooltipDirective } from "ngx-bootstrap/tooltip";
import {
  CommitteeAssignedMailboxGroup,
  CommitteeMailboxAddress,
  CommitteeMailboxDefaultChange,
  CommitteeMailboxKind,
  CommitteeMailboxMove,
  CommitteeMailboxMoveTarget,
  CommitteeMailboxRename
} from "../../models/committee.model";
import { AlertTarget } from "../../models/alert-target.model";
import { committeeOutboundEmailQueryParams } from "../../functions/committee-members";
import { addressOnDomain, EMAIL_LOCAL_PART_MAX_LENGTH, emailDomain, emailIsOnDomain, emailListed, emailLocalPart, extractErrorMessage, sanitiseEmailLocalPart, validEmailLocalPart } from "../../functions/strings";
import { AdminSettingsPath } from "../../models/admin-route-paths.model";
import { CopyIconComponent } from "../../modules/common/copy-icon/copy-icon";
import { CommitteeConfigService } from "../../services/committee/commitee-config.service";
import { MemberLoginService } from "../../services/member/member-login.service";
import { AlertInstance, NotifierService } from "../../services/notifier.service";

@Component({
  selector: "app-committee-role-mailboxes",
  imports: [FontAwesomeModule, TooltipDirective, RouterLink, FormsModule, CopyIconComponent],
  styles: [`
    button.mailbox-chip
      cursor: pointer
      line-height: inherit
    button.mailbox-address
      cursor: pointer
      font-weight: 400
      line-height: inherit
      background: none
      border: 0
      padding: 0
      color: inherit
    button.mailbox-remove
      width: 24px
      min-width: 24px
      height: 24px
      min-height: 24px
      padding: 0
      border-radius: 50%
      font-size: 0.7rem
  `],
  template: `
    @for (group of groups; track group.roleType) {
      <div [class.mb-3]="!$last">
        @if (showRoleHeading) {
          <div class="d-flex align-items-baseline flex-wrap gap-2">
            <div class="fw-semibold">{{ group.roleDescription }}</div>
            @if (canChangeDefault()) {
              <a [routerLink]="'/' + committeeSettingsPath"
                 [queryParams]="outboundQueryParams(group.roleType)">Maintain email addresses</a>
            }
          </div>
        }
        <ul class="list-unstyled mb-0">
          @for (item of group.addresses; track item.email) {
            <li class="d-flex align-items-center flex-nowrap gap-2 pt-2">
              <app-copy-icon [icon]="faEnvelope" [value]="item.email"
                             iconClass="fa-fw colour-mintcake"
                             elementName="email address"/>
              @if (editable && editingEmail === item.email) {
                <input type="text" class="form-control form-control-sm mailbox-rename-input"
                       [(ngModel)]="editingLocalPart"
                       [ngModelOptions]="{standalone: true}"
                       [disabled]="selectionDisabled || saving"
                       [attr.autofocus]="true"
                       [attr.maxlength]="localPartMaxLength"
                       spellcheck="false"
                       (ngModelChange)="onRenameLocalPartChange($event)"
                       (keydown.escape)="cancelRename(); $event.stopPropagation()"
                       (keyup.enter)="commitRename(item)">
              } @else if (editable) {
                <button type="button" class="mailbox-address text-start"
                        [class.text-danger]="addressOffDomain(item)"
                        (click)="startRename(item)"
                        [disabled]="selectionDisabled || saving"
                        tooltip="Edit address" container="body">{{ item.email }}</button>
              } @else {
                <span [class.text-danger]="addressOffDomain(item)">{{ item.email }}</span>
              }
              @if (addressOffDomain(item)) {
                <span class="text-nowrap badge bg-danger">Not on group domain</span>
              }
              @if (canChangeDefault() && item.kind !== defaultKind && !addressOffDomain(item)) {
                <button type="button" class="mailbox-chip text-nowrap badge-cloudy"
                        [disabled]="saving || selectionDisabled"
                        (click)="chooseDefault(group, item)">{{ caption(item) }}</button>
              } @else if (!addressOffDomain(item)) {
                <span class="text-nowrap"
                      [class.badge-mintcake]="item.kind === defaultKind"
                      [class.badge-cloudy]="item.kind !== defaultKind">{{ caption(item) }}</span>
              }
              @if (canMove(group, item)) {
                <button type="button" class="btn btn-quiet mailbox-remove"
                        tooltip="Move to another role" container="body"
                        [attr.aria-label]="'Move ' + item.email + ' to another role'"
                        (click)="toggleMoving(item)"
                        [disabled]="selectionDisabled">
                  <fa-icon [icon]="faRightLeft"/>
                </button>
              }
              @if (removable) {
                <button type="button" class="btn btn-quiet mailbox-remove"
                        tooltip="Delete address" container="body"
                        [attr.aria-label]="'Delete ' + item.email"
                        (click)="toggleRemoving(item)"
                        [disabled]="selectionDisabled">
                  <fa-icon [icon]="faTimes"/>
                </button>
              }
            </li>
            @if (removingEmail === item.email) {
              <li class="pt-2">
                <div class="alert alert-warning mb-0">
                  <div class="d-flex align-items-start">
                    <fa-icon [icon]="faTriangleExclamation" class="me-2 mt-1"/>
                    @if (group.addresses.length > 1) {
                      <div><strong class="d-block">Delete {{ item.email }}?</strong>New mail to it won't reach this role. Mail already received stays where it is.</div>
                    } @else {
                      <div><strong class="d-block">This is the role's only address</strong>Add another one first, then delete this.</div>
                    }
                  </div>
                  <div class="d-flex gap-2 mt-2">
                    @if (group.addresses.length > 1) {
                      <button type="button" class="btn btn-danger d-inline-flex align-items-center gap-2" [disabled]="selectionDisabled" (click)="removeAddress(group, item)">
                        <fa-icon [icon]="faTrash"/>Delete address
                      </button>
                    }
                    <button type="button" class="btn btn-quiet d-inline-flex align-items-center gap-2" (click)="removingEmail = null">
                      <fa-icon [icon]="faTimes"/>Cancel
                    </button>
                  </div>
                </div>
              </li>
            }
            @if (movingEmail === item.email && canMove(group, item)) {
              <li class="pt-2 ps-4">
                <label class="form-label mb-1" [for]="'move-' + item.email">Move {{ item.email }} to</label>
                <div class="d-flex align-items-center gap-2">
                  <select class="form-select" [id]="'move-' + item.email" [disabled]="selectionDisabled"
                          (change)="moveAddress(group, item, $any($event.target).value)">
                    <option value="" disabled selected>Choose a role</option>
                    @for (target of moveTargets; track target.roleType) {
                      <option [value]="target.roleType">{{ target.label }}</option>
                    }
                  </select>
                  <button type="button" class="btn btn-quiet d-inline-flex align-items-center gap-2 flex-shrink-0" (click)="movingEmail = null">
                    <fa-icon [icon]="faTimes"/>Cancel
                  </button>
                </div>
                <small class="text-muted">New mail goes to the role you choose. Mail already received stays where it is.</small>
              </li>
            }
          }
        </ul>
      </div>
    }
    @if (notifyTarget.showAlert) {
      <div class="alert {{notifyTarget.alertClass}} d-flex align-items-start mt-2 mb-0" role="alert">
        <fa-icon [icon]="notifyTarget.alert.icon" class="me-2 mt-1"/>
        <div>
          @if (notifyTarget.alertTitle) {
            <strong class="d-block">{{ notifyTarget.alertTitle }}</strong>
          }
          {{ notifyTarget.alertMessage }}
        </div>
      </div>
    }
  `,
  standalone: true
})
export class CommitteeRoleMailboxesComponent {
  @Input() groups: CommitteeAssignedMailboxGroup[] = [];
  @Output() defaultChange = new EventEmitter<CommitteeMailboxDefaultChange>();
  @Output() addressRemove = new EventEmitter<string>();
  @Output() addressRename = new EventEmitter<CommitteeMailboxRename>();
  @Output() addressMove = new EventEmitter<CommitteeMailboxMove>();
  @Input() moveTargets: CommitteeMailboxMoveTarget[] = [];
  protected movingEmail: string | null = null;
  protected removingEmail: string | null = null;
  protected readonly faTrash = faTrash;
  protected readonly faTriangleExclamation = faTriangleExclamation;
  protected readonly faRightLeft = faRightLeft;
  protected readonly faEnvelope = faEnvelope;
  protected readonly faTimes = faTimes;
  protected readonly defaultKind = CommitteeMailboxKind.DEFAULT_SENDER;
  protected saving = false;
  protected persistChanges = true;
  protected showRoleHeading = true;
  protected removable = false;
  protected editable = false;
  protected selectionDisabled = false;
  protected editingEmail: string = null;
  protected editingLocalPart = "";
  protected readonly localPartMaxLength = EMAIL_LOCAL_PART_MAX_LENGTH;
  @Input() domain = "";
  public notifyTarget: AlertTarget = {};
  private notify: AlertInstance = inject(NotifierService).createAlertInstance(this.notifyTarget);
  private committeeConfigService = inject(CommitteeConfigService);
  private memberLoginService = inject(MemberLoginService);
  private host = inject(ElementRef);
  private injector = inject(Injector);
  protected readonly committeeSettingsPath = AdminSettingsPath.COMMITTEE_SETTINGS;
  protected readonly outboundQueryParams = committeeOutboundEmailQueryParams;

  @Input()
  set persist(value: boolean) {
    this.persistChanges = coerceBooleanProperty(value);
  }

  @Input()
  set showHeading(value: boolean) {
    this.showRoleHeading = coerceBooleanProperty(value);
  }

  @Input()
  set allowRemove(value: boolean) {
    this.removable = coerceBooleanProperty(value);
  }

  @Input()
  set allowEdit(value: boolean) {
    this.editable = coerceBooleanProperty(value);
  }

  @Input()
  set disabled(value: boolean) {
    this.selectionDisabled = coerceBooleanProperty(value);
  }

  protected caption(item: CommitteeMailboxAddress): string {
    return item.kind === this.defaultKind ? "Default" : "Alternative";
  }

  protected canChangeDefault(): boolean {
    return !this.selectionDisabled && this.memberLoginService.allowMemberAdminEdits();
  }

  protected addressOffDomain(item: CommitteeMailboxAddress): boolean {
    return Boolean(this.domain) && !emailIsOnDomain(item.email, this.domain);
  }

  protected chooseDefault(group: CommitteeAssignedMailboxGroup, item: CommitteeMailboxAddress): void {
    if (this.addressOffDomain(item)) {
      this.notify.error({
        title: "Committee emails",
        message: `${item.email} is not on ${this.domain}. Choose a group address as the default sender.`,
        continue: true
      });
    } else if (this.canChangeDefault() && item.kind !== this.defaultKind && !this.saving) {
      if (this.persistChanges) {
        this.saving = true;
        this.committeeConfigService.applyDefaultSender(group.roleType, item.email)
          .then(() => {
            this.notify.success({title: "Committee emails", message: `${item.email} is now the default sender`});
          })
          .catch(error => {
            this.notify.error({
              title: "Committee emails",
              message: extractErrorMessage(error),
              continue: true
            });
          })
          .finally(() => {
            this.saving = false;
          });
      } else {
        this.defaultChange.emit({roleType: group.roleType, email: item.email});
      }
    }
  }

  protected toggleRemoving(item: CommitteeMailboxAddress): void {
    this.movingEmail = null;
    this.removingEmail = this.removingEmail === item.email ? null : item.email;
  }

  protected toggleMoving(item: CommitteeMailboxAddress): void {
    this.removingEmail = null;
    this.movingEmail = this.movingEmail === item.email ? null : item.email;
  }

  protected removeAddress(group: CommitteeAssignedMailboxGroup, item: CommitteeMailboxAddress): void {
    if (this.removable && group.addresses.length > 1 && !this.selectionDisabled) {
      this.removingEmail = null;
      this.addressRemove.emit(item.email);
    }
  }

  protected canMove(group: CommitteeAssignedMailboxGroup, item: CommitteeMailboxAddress): boolean {
    return group.addresses.length > 1 && !this.addressOffDomain(item) && (this.moveTargets ?? []).length > 0 && this.canChangeDefault();
  }

  protected moveAddress(group: CommitteeAssignedMailboxGroup, item: CommitteeMailboxAddress, toRoleType: string): void {
    if (toRoleType && this.canMove(group, item)) {
      this.movingEmail = null;
      this.addressMove.emit({email: item.email, toRoleType});
    }
  }

  @HostListener("document:pointerdown", ["$event"])
  protected cancelRenameOnOutsidePointer(event: Event): void {
    const target = event.target as HTMLElement;
    if (this.editingEmail && !target?.closest(".mailbox-rename-input")) {
      this.cancelRename();
    }
  }

  protected onRenameLocalPartChange(value: string): void {
    this.editingLocalPart = sanitiseEmailLocalPart(value);
  }

  protected startRename(item: CommitteeMailboxAddress): void {
    if (this.editable && !this.selectionDisabled) {
      this.editingEmail = item.email;
      this.editingLocalPart = sanitiseEmailLocalPart(emailLocalPart(item.email));
      afterNextRender(() => {
        const input = this.host.nativeElement.querySelector(".mailbox-rename-input") as HTMLInputElement;
        input?.focus();
        input?.select();
      }, {injector: this.injector});
    }
  }

  protected cancelRename(): void {
    this.editingEmail = null;
    this.editingLocalPart = "";
  }

  protected commitRename(item: CommitteeMailboxAddress): void {
    const local = sanitiseEmailLocalPart(this.editingLocalPart);
    const renamed = addressOnDomain(local, this.domain || emailDomain(item.email));
    const listed = (this.groups ?? []).flatMap(group => group.addresses ?? []).map(entry => entry.email);
    if (!validEmailLocalPart(local) || !renamed) {
      this.notify.error({
        title: "Committee emails",
        message: "Use letters, numbers, dots, hyphens, plus or underscore only, with no spaces, and start and end with a letter or number.",
        continue: true
      });
    } else if (emailListed(listed.filter(address => address !== item.email), renamed)) {
      this.notify.error({
        title: "Committee emails",
        message: "That address is already in the list.",
        continue: true
      });
    } else {
      this.editingEmail = null;
      this.editingLocalPart = "";
      if (renamed !== item.email) {
        this.addressRename.emit({from: item.email, to: renamed});
      }
    }
  }
}
