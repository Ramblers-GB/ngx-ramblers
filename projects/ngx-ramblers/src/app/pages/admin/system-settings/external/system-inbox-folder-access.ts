import { Component, inject, OnDestroy, OnInit } from "@angular/core";
import { Subscription } from "rxjs";
import { FormsModule } from "@angular/forms";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faCircleNotch } from "@fortawesome/free-solid-svg-icons";
import { InboxService } from "../../../../services/inbox/inbox.service";
import { InboxAliasConfigView, InboxUserFolderView, isInboxGeneralRoleType } from "../../../../models/inbox.model";
import { compareInboxFolderNames } from "../../../../functions/inbox-folder-tree";
import { CommitteeConfigService } from "../../../../services/committee/commitee-config.service";
import { CommitteeReferenceData } from "../../../../services/committee/committee-reference-data";
import { StringUtilsService } from "../../../../services/string-utils.service";
import { AlertTarget } from "../../../../models/alert-target.model";
import { AlertInstance, NotifierService } from "../../../../services/notifier.service";
import { uniqBy } from "es-toolkit/compat";

const EVERYONE = "everyone";

@Component({
  selector: "app-system-inbox-folder-access",
  imports: [FormsModule, FontAwesomeModule],
  template: `
    <div class="mt-4">
      <hr>
      <h5 class="fw-bold mb-2">Mail folder access</h5>
      <span class="text-muted d-block mb-3">Choose who sees each top-level mail folder. The folders inside it follow the same choice.</span>
      @if (folders.length === 0) {
        <span class="text-muted">No mail folders yet.</span>
      } @else {
        <div class="folder-access-grid">
          @for (folder of folders; track folder.id) {
            <label class="form-label mb-0" [attr.for]="'folder-access-' + folder.id">{{ folder.name }}</label>
            <select [id]="'folder-access-' + folder.id" class="form-select"
                    [ngModel]="folder.roleType || EVERYONE"
                    (ngModelChange)="accessChanged(folder, $event)"
                    [disabled]="busy">
              <option [ngValue]="EVERYONE">Everyone with mail access</option>
              @for (alias of roleAliases; track alias.roleType) {
                <option [ngValue]="alias.roleType">{{ roleLabel(alias) }} only</option>
              }
            </select>
          }
        </div>
      }
      @if (busy) {
        <span class="text-muted d-block mt-2"><fa-icon [icon]="faCircleNotch" animation="spin" class="me-1"/>Working…</span>
      }
      @if (notifyTarget.showAlert) {
        <div class="alert mt-3" [class]="notifyTarget.alertClass">
          <fa-icon [icon]="notifyTarget.alert.icon"/>
          @if (notifyTarget.alertTitle) {
            <strong class="ms-2">{{ notifyTarget.alertTitle }}:</strong>
          }
          <span class="ms-1">{{ notifyTarget.alertMessage }}</span>
        </div>
      }
    </div>`,
  styles: [`
    .folder-access-grid
      display: grid
      grid-template-columns: minmax(10rem, 16rem) minmax(14rem, 24rem)
      gap: 0.5rem 1rem
      align-items: center
  `]
})
export class SystemInboxFolderAccessComponent implements OnInit, OnDestroy {
  private inboxService = inject(InboxService);
  private notifierService = inject(NotifierService);
  private committeeConfigService = inject(CommitteeConfigService);
  private stringUtils = inject(StringUtilsService);
  private committeeReferenceData: CommitteeReferenceData | null = null;
  private subscriptions: Subscription[] = [];
  protected readonly faCircleNotch = faCircleNotch;
  protected readonly EVERYONE = EVERYONE;
  public folders: InboxUserFolderView[] = [];
  public roleAliases: InboxAliasConfigView[] = [];
  public busy = false;
  public notifyTarget: AlertTarget = {};
  private notify: AlertInstance = this.notifierService.createAlertInstance(this.notifyTarget);

  async ngOnInit(): Promise<void> {
    this.subscriptions.push(this.committeeConfigService.committeeReferenceDataEvents().subscribe(data => this.committeeReferenceData = data));
    await this.refresh();
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
  }

  roleLabel(alias: InboxAliasConfigView): string {
    return this.committeeReferenceData?.description(alias.roleType) || this.stringUtils.asTitle(alias.roleType);
  }

  async accessChanged(folder: InboxUserFolderView, choice: string): Promise<void> {
    this.busy = true;
    try {
      const roleType = choice === EVERYONE ? null : choice;
      await this.inboxService.setFolderRole(folder.id, roleType);
      await this.refresh();
      const alias = this.roleAliases.find(item => item.roleType === roleType);
      this.notify.success({title: "Mail folder access", message: alias ? `${folder.name} and the folders inside it are seen by ${this.roleLabel(alias)} only` : `${folder.name} and the folders inside it are seen by everyone with mail access`});
    } catch (error) {
      await this.refresh();
      this.notify.error({title: "Mail folder access", message: (error as Error).message});
    } finally {
      this.busy = false;
    }
  }

  private async refresh(): Promise<void> {
    const [folders, aliases] = await Promise.all([this.inboxService.listFolders(), this.inboxService.listAliases()]);
    this.folders = folders.folders.filter(folder => !folder.parentId).sort(compareInboxFolderNames);
    this.roleAliases = uniqBy(aliases.filter(alias => !!alias.roleEmail && !isInboxGeneralRoleType(alias.roleType)), alias => alias.roleType);
  }
}
