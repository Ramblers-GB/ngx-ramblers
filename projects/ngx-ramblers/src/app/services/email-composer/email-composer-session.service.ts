import {AlertTarget} from "../../models/alert-target.model";
import {AlertInstance} from "../notifier.service";
import {SystemConfig} from "../../models/system.model";
import {Subject} from "rxjs";
import {inject} from "@angular/core";
import {BrandingMode, EmailCompositionKind, EmailComposerStepKey, EmailComposerState} from "../../models/email-composer.model";
import {composerApiErrorMessage, defaultEmailComposerState} from "../../functions/email-composer";
import {InboxReplyOutboundContext} from "../../models/inbox.model";
import {Injectable} from "@angular/core";
import {StoredValue} from "../../models/ui-actions.model";
import {UiActionsService} from "../ui-actions.service";
import {QUERY_ID, QueryParamSpecs, QueryParamValues} from "../../functions/query-params";

@Injectable()
export class EmailComposerSessionService {
  systemConfig: SystemConfig | null = null;
  currentDraftId: string | null = null;
  platformAdminEnabled = false;
  notifyTarget: AlertTarget = {};
  notify!: AlertInstance;
  private uiActions = inject(UiActionsService);
  private pendingUrlValues: QueryParamValues = {};
  private pendingUrlSpecs: QueryParamSpecs = {};
  private scheduledUrlSync: Promise<boolean> | null = null;
  readonly requestStep = new Subject<EmailComposerStepKey>();
  readonly contentChanged = new Subject<void>();
  activeStep: EmailComposerStepKey = EmailComposerStepKey.TEMPLATE;
  attachmentWarning: string | null = null;
  recipientProblem: string | null = null;
  state: EmailComposerState = defaultEmailComposerState();
  public inboxReplyContext: InboxReplyOutboundContext | null = null;

  errorMessage(error: unknown): string {
    return composerApiErrorMessage(error);
  }

  newsletterMode(): boolean {
    return this.state.brandingMode !== BrandingMode.UNBRANDED && this.state.compositionKind === EmailCompositionKind.NEWSLETTER;
  }

  releaseNoteUpdateMode(): boolean {
    return this.state.brandingMode !== BrandingMode.UNBRANDED && this.state.compositionKind === EmailCompositionKind.RELEASE_NOTE_UPDATE;
  }

  eventsStepOmitted(): boolean {
    return this.releaseNoteUpdateMode() || this.state.brandingMode === BrandingMode.UNBRANDED || !!this.state.notificationConfig?.omitEventsStep;
  }

  syncStateToUrl(values: QueryParamValues, specs: QueryParamSpecs): Promise<boolean> {
    const unbranded = this.state.brandingMode === BrandingMode.UNBRANDED;
    this.pendingUrlValues = {...this.pendingUrlValues, ...values, ...(unbranded ? {[StoredValue.CONFIG_ID]: null} : {})};
    this.pendingUrlSpecs = {...this.pendingUrlSpecs, ...(unbranded ? {[StoredValue.CONFIG_ID]: QUERY_ID} : {}), ...specs};
    if (!this.scheduledUrlSync) {
      this.scheduledUrlSync = Promise.resolve().then(() => {
        const pendingValues = this.pendingUrlValues;
        const pendingSpecs = this.pendingUrlSpecs;
        this.pendingUrlValues = {};
        this.pendingUrlSpecs = {};
        this.scheduledUrlSync = null;
        return this.uiActions.updateQueryValues(pendingValues, pendingSpecs);
      });
    }
    return this.scheduledUrlSync;
  }
}
