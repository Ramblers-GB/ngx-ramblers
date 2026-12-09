import {NgSelectModule} from "@ng-select/ng-select";
import {ChangeDetectorRef, Component, inject, OnInit, ViewChild} from "@angular/core";
import {FormsModule} from "@angular/forms";
import {FontAwesomeModule} from "@fortawesome/angular-fontawesome";
import {faCircleCheck, faCircleExclamation, faCopy, faSave, faSpinner} from "@fortawesome/free-solid-svg-icons";
import {PageContent} from "../../../../models/content-text.model";
import {EVENT_EMAIL_IMAGE_HEIGHT, MergeFieldGroup, ProgrammeEventFormat, PROGRAMME_EVENT_MERGE_FIELDS, PROGRAMME_EVENT_TEMPLATE_PATH_PREFIX} from "../../../../models/email-composer.model";
import {StoredValue} from "../../../../models/ui-actions.model";
import {TiptapMarkdownEditor} from "../../../../modules/common/tiptap-editor/tiptap-markdown-editor";
import {EventTemplateService} from "../../../../services/mail/event-template.service";
import {EventTemplatePreviewComponent} from "./event-template-preview";
import {StringUtilsService} from "../../../../services/string-utils.service";
import {UiActionsService} from "../../../../services/ui-actions.service";
import {QUERY_KEBAB, QueryParamSpecs} from "../../../../functions/query-params";
import {valueForKebab} from "../../../../functions/query-value-codec";

const QUERY_SPECS: QueryParamSpecs = {
  [StoredValue.EVENT_FORMAT]: QUERY_KEBAB
};

@Component({
  selector: "app-event-template-settings",
  imports: [NgSelectModule, FormsModule, FontAwesomeModule, TiptapMarkdownEditor, EventTemplatePreviewComponent],
  template: `
    <div class="thumbnail-heading-frame">
      <div class="thumbnail-heading">Event templates — one repeated item</div>
      <p>Email Configurations controls the whole email. Event templates control each walk or social-event item, including its image, in emails and printed programmes.</p>
      @if (loading) {
        <p><fa-icon [icon]="faSpinner" animation="spin" class="me-2"/>Loading event formats…</p>
      } @else if (selected) {
        <label for="event-template-format" class="form-label">Existing format</label>
        <ng-select dropdownPosition="bottom" [clearable]="false" [searchable]="true" appendTo="body" labelForId="event-template-format" class="mb-3"
                   [(ngModel)]="selectedPath" (ngModelChange)="select()" placeholder="Search or choose a format">
          @for (template of available; track template.path) {
            <ng-option [value]="template.path">{{ template.migrationTemplate?.templateName || template.path }}</ng-option>
          }
        </ng-select>
        <label for="event-template-name" class="form-label">Format name</label>
        <input id="event-template-name" type="text" class="form-control mb-3" [(ngModel)]="name" placeholder="Name for this format">
        <p>Choose a format to edit. Save changes updates that format. To keep the original, change the name and use Save as new.</p>
        <app-tiptap-markdown-editor #templateEditor [value]="markdown" (valueChange)="markdown = $event"
                                   [showMergeFields]="true" [mergeFieldCatalogue]="eventFields"
                                   [(eventImageHeight)]="imageHeight"/>
        <div class="d-flex flex-wrap gap-2 mt-3">
          <button type="button" class="btn btn-primary" [disabled]="busy || !markdown.trim() || !name.trim()" (click)="save()">
            <fa-icon [icon]="faSave" class="me-2"/>{{ busy ? 'Saving…' : 'Save changes' }}
          </button>
          <button type="button" class="btn btn-quiet" [disabled]="busy || !markdown.trim() || !name.trim()" (click)="saveAsNew()">
            <fa-icon [icon]="faCopy" class="me-2"/>Save as new
          </button>
        </div>
        <app-event-template-preview [template]="markdown" [imageHeight]="imageHeight" [defaultLayout]="selectedPath === defaultLayoutPath"/>
      }
      @if (message) {
        <div class="alert d-flex align-items-start gap-2 mt-3" [class.alert-danger]="failed" [class.alert-success]="!failed">
          <fa-icon [icon]="failed ? faCircleExclamation : faCircleCheck"/>
          <div><strong class="d-block">{{ failed ? 'Event format problem' : 'Event format saved' }}</strong>{{ message }}</div>
        </div>
      }
    </div>
  `
})
export class EventTemplateSettingsComponent implements OnInit {
  @ViewChild("templateEditor") private templateEditor: TiptapMarkdownEditor | null = null;
  private changes = inject(ChangeDetectorRef);
  private templates = inject(EventTemplateService);
  private stringUtils = inject(StringUtilsService);
  private uiActions = inject(UiActionsService);
  protected available: PageContent[] = [];
  protected selected: PageContent | null = null;
  protected selectedPath = "";
  protected name = "";
  protected markdown = "";
  protected imageHeight = EVENT_EMAIL_IMAGE_HEIGHT;
  protected loading = true;
  protected busy = false;
  protected failed = false;
  protected message = "";
  protected readonly defaultLayoutPath = PROGRAMME_EVENT_TEMPLATE_PATH_PREFIX + ProgrammeEventFormat.EMAIL;
  protected readonly eventFields: MergeFieldGroup[] = [{group: "Event details and image", fields: PROGRAMME_EVENT_MERGE_FIELDS}];
  protected readonly faSave = faSave;
  protected readonly faCopy = faCopy;
  protected readonly faCircleCheck = faCircleCheck;
  protected readonly faCircleExclamation = faCircleExclamation;
  protected readonly faSpinner = faSpinner;

  async ngOnInit(): Promise<void> {
    const requested = this.uiActions.queryValue(StoredValue.EVENT_FORMAT, QUERY_SPECS[StoredValue.EVENT_FORMAT]);
    this.available = this.templates.suppliedFormats();
    this.selectedPath = this.pathForRequestedFormat(requested) || this.available[0]?.path || "";
    this.select(false);
    this.loading = false;
    this.changes.markForCheck();
    try {
      this.available = await this.templates.available();
      this.selectedPath = this.pathForRequestedFormat(requested) || this.pathForRequestedFormat(this.stringUtils.lastItemFrom(this.selectedPath)) || this.available[0]?.path || "";
      this.select(false);
    } catch {
      this.failed = true;
      this.message = "Saved formats could not be loaded from the database. The built-in formats are shown.";
    }
    this.changes.markForCheck();
  }

  protected select(remember = true): void {
    this.selected = this.available.find(template => template.path === this.selectedPath) || null;
    this.markdown = this.selected ? this.templates.content(this.selected) : "";
    this.imageHeight = this.templates.imageHeight(this.selected);
    this.name = this.selected?.migrationTemplate?.templateName || this.selected?.path || "";
    this.message = "";
    if (remember) {
      this.rememberSelection();
    }
  }

  protected save(): void {
    void this.persist(this.name.trim(), this.selected, "This format is available in the email composer for email and PDF output.");
  }

  protected saveAsNew(): void {
    const name = this.name.trim();
    const current = this.selected?.migrationTemplate?.templateName || this.selected?.path || "";
    if (name === current) {
      this.failed = true;
      this.message = "Enter a new name to save a copy, or use Save changes to update this format.";
      this.changes.markForCheck();
    } else {
      void this.persist(name, null, "The new format is available in the email composer. The original is unchanged.");
    }
  }

  private async persist(name: string, existing: PageContent | null, success: string): Promise<void> {
    this.templateEditor?.flushMarkdownEmit();
    this.markdown = this.templateEditor?.markdown() ?? this.markdown;
    this.busy = true;
    this.message = "";
    try {
      const saved = await this.templates.save(name, this.markdown, existing, this.imageHeight);
      if (this.available.some(template => template.path === saved.path)) {
        this.available = this.available.map(template => template.path === saved.path ? saved : template);
      } else {
        this.available = [...this.available, saved];
      }
      this.selectedPath = saved.path;
      this.selected = saved;
      this.name = saved.migrationTemplate?.templateName || name;
      this.failed = false;
      this.message = success;
      this.rememberSelection();
    } catch (error) {
      this.failed = true;
      this.message = error.message;
    } finally {
      this.busy = false;
      this.changes.markForCheck();
    }
  }

  private rememberSelection(): void {
    const format = this.stringUtils.lastItemFrom(this.selectedPath);
    void this.uiActions.updateQueryValues({[StoredValue.EVENT_FORMAT]: format || null}, QUERY_SPECS);
  }

  private pathForRequestedFormat(requested: string | null): string {
    const format = requested ? valueForKebab(requested, this.available.map(template => this.stringUtils.lastItemFrom(template.path))) : null;
    return this.available.find(template => this.stringUtils.lastItemFrom(template.path) === format)?.path || "";
  }
}
