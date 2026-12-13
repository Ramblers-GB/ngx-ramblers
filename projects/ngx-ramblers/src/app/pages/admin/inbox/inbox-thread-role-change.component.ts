import { Component, EventEmitter, inject, Input, OnChanges, Output } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faCircleCheck, faIdBadge, faSpinner, faTriangleExclamation, faXmark } from "@fortawesome/free-solid-svg-icons";
import { InboxThreadRoleChangeTarget, InboxThreadRoleOption, InboxThreadRolePreview } from "../../../models/inbox.model";
import { extractErrorMessage, pluraliseWithCount } from "../../../functions/strings";
import { InboxService } from "../../../services/inbox/inbox.service";

@Component({
  selector: "app-inbox-thread-role-change",
  imports: [FormsModule, FontAwesomeModule],
  template: `
    @if (doneMessage) {
      <div class="alert alert-success inbox-alert d-flex align-items-start gap-2">
        <fa-icon [icon]="faCircleCheck" class="mt-1"/>
        <div class="flex-grow-1"><strong class="d-block">Emails changed</strong>{{ doneMessage }}</div>
        <button type="button" class="btn btn-sm btn-secondary" (click)="closed.emit()"><fa-icon [icon]="faXmark" class="me-1"/>Close</button>
      </div>
    } @else {
      <div class="alert alert-warning inbox-alert d-flex align-items-start gap-2">
        <fa-icon [icon]="busy ? faSpinner : faTriangleExclamation" [animation]="busy ? 'spin' : undefined" class="mt-1"/>
        <div class="flex-grow-1">
          <strong class="d-block">{{ heading() }}</strong>
          @if (failure) {
            <div>{{ failure }}</div>
          }
          @if (preview?.total) {
            <div>{{ currentOwners() }}</div>
            <select class="form-select form-select-sm my-2" aria-label="Role these emails should belong to"
                    [(ngModel)]="targetRoleType" [disabled]="busy">
              <option [ngValue]="null" disabled>Choose a role</option>
              @for (option of options(); track option.roleType) {
                <option [ngValue]="option.roleType">{{ option.label }}</option>
              }
            </select>
            @if (chosen(); as option) {
              <div>{{ readersMessage(option) }}</div>
              @if (!option.readableByYou) {
                <div><strong>You won't be able to read them.</strong></div>
              }
            }
          }
          <div class="d-flex flex-wrap gap-2 mt-2">
            @if (preview?.total) {
              <button type="button" class="btn btn-sm btn-primary" [disabled]="busy || !chosen()" (click)="confirm()">
                <fa-icon [icon]="faIdBadge" class="me-1"/>Change {{ conversations(preview.total) }}
              </button>
            }
            <button type="button" class="btn btn-sm btn-secondary" [disabled]="changing" (click)="closed.emit()">
              <fa-icon [icon]="faXmark" class="me-1"/>Cancel
            </button>
          </div>
        </div>
      </div>
    }`,
  styles: [`
    select
      max-width: 32rem
  `]
})
export class InboxThreadRoleChangeComponent implements OnChanges {
  @Input() target: InboxThreadRoleChangeTarget;
  @Output() changed = new EventEmitter<void>();
  @Output() closed = new EventEmitter<void>();
  private inboxService = inject(InboxService);
  protected readonly faCircleCheck = faCircleCheck;
  protected readonly faIdBadge = faIdBadge;
  protected readonly faSpinner = faSpinner;
  protected readonly faTriangleExclamation = faTriangleExclamation;
  protected readonly faXmark = faXmark;
  preview: InboxThreadRolePreview | null = null;
  targetRoleType: string | null = null;
  failure: string | null = null;
  doneMessage: string | null = null;
  busy = false;
  changing = false;

  async ngOnChanges(): Promise<void> {
    const target = this.target;
    Object.assign(this, {preview: null, targetRoleType: null, failure: null, doneMessage: null, busy: true});
    try {
      const preview = await this.inboxService.previewThreadRoleChange(target.selection);
      this.preview = target === this.target ? preview : this.preview;
    } catch (error) {
      this.failure = target === this.target ? extractErrorMessage(error) : this.failure;
    } finally {
      this.busy = target === this.target ? false : this.busy;
    }
  }

  conversations(count: number): string {
    return pluraliseWithCount(count, "conversation");
  }

  heading(): string {
    const where = this.target.folderName ? ` in ${this.target.folderName} and the folders inside it` : "";
    if (this.preview?.total === 0) {
      return `There are no conversations${where} to change`;
    } else {
      return `Change who ${this.preview ? this.conversations(this.preview.total) : "the conversations"}${where} ${this.preview?.total === 1 ? "belongs" : "belong"} to`;
    }
  }

  currentOwners(): string {
    const owners = this.preview.current;
    return `Now: ${owners.map(owner => owners.length > 1 ? `${owner.label} (${owner.count})` : owner.label).join(", ")}`;
  }

  options(): InboxThreadRoleOption[] {
    const owners = this.preview?.current ?? [];
    return (this.preview?.options ?? []).filter(option => owners.length !== 1 || owners[0].roleType !== option.roleType);
  }

  chosen(): InboxThreadRoleOption | null {
    return this.options().find(option => option.roleType === this.targetRoleType) ?? null;
  }

  readersMessage(option: InboxThreadRoleOption): string {
    return option.readers.length > 0 ? `Can then be read by: ${option.readers.join(", ")}` : "Nobody will be able to read them.";
  }

  async confirm(): Promise<void> {
    const option = this.chosen();
    if (option && !this.busy) {
      Object.assign(this, {busy: true, changing: true, failure: null});
      try {
        const result = await this.inboxService.changeThreadRole({...this.target.selection, targetRoleType: option.roleType, version: this.preview.version});
        this.doneMessage = `${this.conversations(result.matched)} now ${result.matched === 1 ? "belongs" : "belong"} to ${option.label}.`;
        this.changed.emit();
      } catch (error) {
        this.failure = extractErrorMessage(error);
      } finally {
        Object.assign(this, {busy: false, changing: false});
      }
    }
  }
}
