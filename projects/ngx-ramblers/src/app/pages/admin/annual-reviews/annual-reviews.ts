import { Component, computed, HostListener, inject, linkedSignal, OnDestroy, OnInit, signal, viewChild } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import {
  faArrowUpRightFromSquare,
  faBookOpen,
  faCheck,
  faCircleCheck,
  faCircleExclamation,
  faCopy,
  faEllipsis,
  faEnvelope,
  faEye,
  faEyeSlash,
  faFilePdf,
  faGear,
  faLink,
  faPencil,
  faPlus,
  faPrint,
  faSave,
  faSpinner,
  faTrash,
  faUpload,
  faXmark
} from "@fortawesome/free-solid-svg-icons";
import { pick, uniq, values } from "es-toolkit/compat";
import { interval, Subscription } from "rxjs";
import {
  ANNUAL_REVIEW_NO_GROUP,
  AnnualReview,
  AnnualReviewBooklet,
  AnnualReviewContributor,
  AnnualReviewChapter,
  AnnualReviewContent,
  AnnualReviewLayout,
  AnnualReviewPath,
  AnnualReviewSection,
  AnnualReviewSectionAction,
  AnnualReviewSectionPanel,
  AnnualReviewSectionRow,
  AnnualReviewSectionStatus,
  AnnualReviewStatus,
  AnnualReviewsTab
} from "../../../models/annual-review.model";
import { ButtonDropdownItem, ButtonDropdownItemType } from "../../../models/button-dropdown.model";
import { StoredValue } from "../../../models/ui-actions.model";
import { ASCENDING } from "../../../models/table-filtering.model";
import {
  annualReviewFilesBeingMade,
  annualReviewPreviewPath,
  ANNUAL_REVIEW_CHAPTER_TITLES,
  ANNUAL_REVIEW_SECTION_STATUS_LABELS,
  reviewProgress,
  sectionsInOrder
} from "../../../functions/annual-review";
import { encodedQueryParams, QUERY_ID, QUERY_KEBAB, queryEnum, QueryParamSpecs, QueryParamValues, queryValueFrom } from "../../../functions/query-params";
import { sortDirectionFromParam, sortDirectionParam } from "../../../functions/sort-direction";
import { AnnualReviewService } from "../../../services/annual-review.service";
import { ClipboardService } from "../../../services/clipboard.service";
import { DateUtilsService } from "../../../services/date-utils.service";
import { SystemConfigService } from "../../../services/system/system-config.service";
import { UrlService } from "../../../services/url.service";
import { PageService } from "../../../services/page.service";
import { MemberLoginService } from "../../../services/member/member-login.service";
import { PageComponent } from "../../../page/page.component";
import { ButtonDropdownComponent } from "../../../modules/common/button-dropdown/button-dropdown";
import { SortableTableComponent } from "../../../modules/common/sortable-table/sortable-table.component";
import { SortableTableCellDirective, SortableTableExpandedRowDirective } from "../../../modules/common/sortable-table/sortable-table-cell.directive";
import { SortableTableColumn, SortableTableSortState } from "../../../modules/common/sortable-table/sortable-table.model";
import { ThumbnailHeadingFrameComponent } from "../../../modules/common/thumbnail-heading-frame/thumbnail-heading-frame";
import { TabDirective, TabsetComponent } from "ngx-bootstrap/tabs";
import { AnnualReviewContributorComponent } from "./annual-review-contributor";
import { AnnualReviewFrontPageEditorComponent } from "./annual-review-front-page-editor";

const FILES_CHECK_MS = 5000;

@Component({
  selector: "app-annual-reviews",
  template: `
    <app-page autoTitle>
      @if (!allowed()) {
        <div class="alert alert-warning d-flex align-items-start">
          <fa-icon [icon]="faCircleExclamation" class="me-2"/>
          <div><strong class="d-block">Annual Review administrators only</strong>Ask your website administrator for the Annual Review Admin permission.</div>
        </div>
      } @else {
        <div class="d-grid d-sm-flex flex-wrap align-items-end gap-2 mb-3">
          @if (reviews().length > 0) {
            <div class="flex-grow-1">
              <label class="form-label" for="selected-review">Annual Review</label>
              <select id="selected-review" class="form-select" [ngModel]="selectedId()" (ngModelChange)="selectReview($event)">
                @for (item of reviews(); track item.review.id) {
                  <option [ngValue]="item.review.id">{{ item.review.organisation }} {{ item.review.title }} {{ item.review.year }}</option>
                }
              </select>
            </div>
          }
          <button type="button" class="btn btn-primary" (click)="startNewReview()"><fa-icon [icon]="faPlus"/> Start a new year</button>
        </div>
        @if (message()) {
          <div class="alert alert-success d-flex align-items-start" role="status"><fa-icon [icon]="faCircleCheck" class="me-2"/><div><strong class="d-block">Done</strong>{{ message() }}</div></div>
        }
        @if (leaving()) {
          <div class="alert alert-warning d-flex align-items-start" role="alert"><fa-icon [icon]="faCircleExclamation" class="me-2"/><div><strong class="d-block">Your front page changes are not saved</strong>Save them on the Front page tab, or choose the link again to leave without them.</div></div>
        }
        @if (errorMessage()) {
          <div class="alert alert-warning d-flex align-items-start" role="alert"><fa-icon [icon]="faCircleExclamation" class="me-2"/><div><strong class="d-block">That did not work</strong>{{ errorMessage() }}</div></div>
        }
        @if (newReview(); as draft) {
          <app-thumbnail-heading-frame heading="Start a new year">
            <div class="row">
              <div class="col-md-2 mb-3"><label class="form-label" for="new-year">Year</label>
                <input id="new-year" type="number" class="form-control" [(ngModel)]="draft.year"/></div>
              <div class="col-md-5 mb-3"><label class="form-label" for="new-organisation">Organisation</label>
                <input id="new-organisation" type="text" class="form-control" [(ngModel)]="draft.organisation"/></div>
              <div class="col-md-5 mb-3"><label class="form-label" for="new-path">Page address</label>
                <input id="new-path" type="text" class="form-control" [(ngModel)]="draft.path"/></div>
            </div>
            @if (selected(); as previous) {
              <div class="form-check mb-3">
                <input id="copy-sections" type="checkbox" class="form-check-input" [(ngModel)]="copySections"/>
                <label class="form-check-label" for="copy-sections">Ask the same people for the same {{ previous.sections.length }} sections as {{ previous.review.year }}</label>
              </div>
            }
            <div class="d-grid d-sm-flex gap-2">
              <button type="button" class="btn btn-primary" [disabled]="busy()" (click)="createReview(draft)"><fa-icon [icon]="faCheck"/> Create</button>
              <button type="button" class="btn btn-quiet" (click)="newReview.set(null)"><fa-icon [icon]="faXmark"/> Cancel</button>
            </div>
          </app-thumbnail-heading-frame>
        }
        @if (selected(); as current) {
          <tabset class="custom-tabset">
            <tab heading="Sections" [active]="tab() === tabs.SECTIONS" (selectTab)="selectTab(tabs.SECTIONS)">
              <div class="img-thumbnail thumbnail-admin-edit">
                <p class="progress-line"><strong>{{ progress().received }} of {{ progress().total }}</strong> sections received, {{ progress().approved }} approved.</p>
                <app-sortable-table [columns]="columns" [rows]="rows()" [defaultSortKey]="sortKey" [defaultSortDirection]="sortDirection"
                                    (sortChange)="sortChanged($event)" [expandedWhen]="rowOpen" emptyMessage="No sections yet. Add the first one below.">
                  <ng-template appSortableTableCell="title" let-row>
                    <a [routerLink]="contributePath(row.section)">{{ row.title }}</a>
                  </ng-template>
                  <ng-template appSortableTableCell="status" let-row>
                    <span class="section-status" [class]="'section-status ' + row.section.status">{{ row.status }}</span>
                  </ng-template>
                  <ng-template appSortableTableCell="updated" let-row>{{ row.updatedAt ? dateUtils.displayDate(row.updatedAt) : "" }}</ng-template>
                  <ng-template appSortableTableCell="actions" let-row>
                    <div class="d-flex gap-2 justify-content-end">
                      @if (row.section.status === sectionStatuses.SUBMITTED) {
                        <a class="btn btn-sm btn-primary text-nowrap" [routerLink]="contributePath(row.section)"><fa-icon [icon]="faCheck"/> Read and approve</a>
                      }
                      <app-button-dropdown compact label="More" [icon]="faEllipsis" buttonClass="btn btn-sm btn-quiet text-nowrap" container="body" placement="bottom right" menuEnd
                                           [ariaLabel]="'More for ' + row.title" [items]="actionsFor(row.section)" (itemSelect)="sectionAction($event, row.section)"/>
                    </div>
                  </ng-template>
                  <ng-template appSortableTableExpandedRow let-row>
                    @switch (panel()) {
                      @case (panels.SETTINGS) {
                        <app-annual-review-contributor [sectionId]="row.section.id" [contributor]="settings" (contributorChange)="contributorChanged($event)"/>
                        <div class="row">
                          <div class="col-md-5 mb-2"><label class="form-label" for="section-chapter">Part of the review</label>
                            <select id="section-chapter" class="form-select" [(ngModel)]="settings.chapter">
                              @for (chapter of chapters; track chapter) { <option [ngValue]="chapter">{{ chapterTitles[chapter] }}</option> }
                            </select></div>
                          <div class="col-md-4 mb-2"><label class="form-label" for="section-layout">Page style</label>
                            <select id="section-layout" class="form-select" [(ngModel)]="settings.layout">
                              @for (layout of layouts; track layout.value) { <option [ngValue]="layout.value">{{ layout.label }}</option> }
                            </select></div>
                          <div class="col-md-3 mb-2"><label class="form-label" for="section-order">Position</label>
                            <input id="section-order" type="number" min="1" class="form-control" [(ngModel)]="settingsPosition"/></div>
                          <div class="col-md-6 mb-2"><label class="form-label" for="section-group">Group</label>
                            <select id="section-group" class="form-select" [(ngModel)]="settings.groupCode">
                              <option value="">Match from the title</option>
                              @for (group of groups(); track group.groupCode) { <option [ngValue]="group.groupCode">{{ group.name }}</option> }
                              <option [ngValue]="noGroup">Not a group</option>
                            </select>
                            <small class="form-text text-muted">The group's logo is added automatically.</small></div>
                          @if (row.section.logo) {
                            <div class="col-md-6 mb-2"><img class="group-logo-preview" [src]="urlService.imageSource(row.section.logo)" [alt]="row.title + ' logo'"/></div>
                          }
                        </div>
                        <div class="d-grid d-sm-flex gap-2">
                          <button type="button" class="btn btn-primary" [disabled]="busy()" (click)="saveSettings(row.section)"><fa-icon [icon]="faSave"/> Save</button>
                          <button type="button" class="btn btn-quiet" (click)="closePanel()"><fa-icon [icon]="faXmark"/> Cancel</button>
                        </div>
                      }
                      @case (panels.REPLACE_LINK) {
                        <p>The link already sent for {{ row.title }} will stop working.</p>
                        <div class="d-grid d-sm-flex gap-2">
                          <button type="button" class="btn btn-primary" [disabled]="busy()" (click)="replaceLink(row.section)"><fa-icon [icon]="faLink"/> Create a new link</button>
                          <button type="button" class="btn btn-quiet" (click)="closePanel()"><fa-icon [icon]="faXmark"/> Cancel</button>
                        </div>
                      }
                      @case (panels.DELETE) {
                        <p>{{ row.title }} and everything written in it will be deleted. This cannot be undone.</p>
                        <div class="d-grid d-sm-flex gap-2">
                          <button type="button" class="btn btn-danger" [disabled]="busy()" (click)="deleteSection(row.section)"><fa-icon [icon]="faTrash"/> Delete section</button>
                          <button type="button" class="btn btn-quiet" (click)="closePanel()"><fa-icon [icon]="faXmark"/> Cancel</button>
                        </div>
                      }
                    }
                  </ng-template>
                </app-sortable-table>
                <div class="d-grid d-sm-flex flex-wrap gap-2 mt-3">
                  <input type="text" class="form-control new-section" placeholder="New section title" aria-label="New section title" [(ngModel)]="newSectionTitle"/>
                  <select class="form-select new-section" aria-label="Part of the review" [(ngModel)]="newSectionChapter">
                    @for (chapter of chapters; track chapter) { <option [ngValue]="chapter">{{ chapterTitles[chapter] }}</option> }
                  </select>
                  <button type="button" class="btn btn-primary" [disabled]="busy() || !newSectionTitle.trim()" (click)="addSection()"><fa-icon [icon]="faPlus"/> Add section</button>
                </div>
              </div>
            </tab>
            <tab heading="Front page" [active]="tab() === tabs.FRONT_PAGE" (selectTab)="selectTab(tabs.FRONT_PAGE)">
              <div class="img-thumbnail thumbnail-admin-edit">
                <app-annual-review-front-page-editor [review]="current.review" (saved)="reviewSaved($event, 'The front page has been saved.')" (failed)="failed($event)"/>
              </div>
            </tab>
            <tab heading="Preview and publish" [active]="tab() === tabs.PUBLISH" (selectTab)="selectTab(tabs.PUBLISH)">
              <div class="img-thumbnail thumbnail-admin-edit">
                <app-thumbnail-heading-frame heading="Preview">
                  <p>The preview shows every section, approved or not. Only people with the link can see it.</p>
                  <div class="d-grid d-sm-flex">
                    <a class="btn btn-primary" [href]="previewUrl(current.review)" target="_blank" rel="noopener"><fa-icon [icon]="faEye"/> Open the preview</a>
                  </div>
                </app-thumbnail-heading-frame>
                <app-thumbnail-heading-frame heading="Print and booklets">
                  <p>These are made for you when you publish, and again after every change. They contain every approved section.</p>
                  @if (current.review.pdfFile) {
                    <div class="d-grid d-sm-flex flex-wrap gap-2 mb-3">
                      <a class="btn btn-primary" [href]="fileUrl(current.review.pdfFile)" target="_blank" rel="noopener"><fa-icon [icon]="faPrint"/> Print at home</a>
                      @for (booklet of current.review.booklets; track booklet.size) {
                        <a class="btn btn-quiet" [href]="fileUrl(booklet.file)" target="_blank" rel="noopener"><fa-icon [icon]="faBookOpen"/> Printers' {{ booklet.size.toUpperCase() }} booklet, {{ booklet.pages }} pages</a>
                      }
                    </div>
                  }
                  @for (booklet of current.review.booklets; track booklet.size) {
                    @if (booklet.lowResolution?.length) {
                      <div class="alert alert-warning d-flex align-items-start">
                        <fa-icon [icon]="faCircleExclamation" class="me-2"/>
                        <div>
                          <strong class="d-block">Some photos may look soft in the {{ booklet.size.toUpperCase() }} booklet</strong>
                          Ask for the original photos in: {{ softPhotos(booklet) }}.
                        </div>
                      </div>
                    }
                  }
                  @if (current.review.filesError && !makingFiles()) {
                    <div class="alert alert-warning d-flex align-items-start">
                      <fa-icon [icon]="faCircleExclamation" class="me-2"/>
                      <div><strong class="d-block">The latest files were not made</strong>{{ current.review.filesError }}</div>
                    </div>
                  }
                  <div class="d-grid d-sm-flex">
                    <button type="button" class="btn btn-quiet" [disabled]="busy() || makingFiles()" (click)="createPdf(current.review)">
                      <fa-icon [icon]="makingFiles() ? faSpinner : faFilePdf" [animation]="makingFiles() ? 'spin' : undefined"/> {{ makingFiles() ? "Making the files" : current.review.pdfFile ? "Make them again now" : "Make them now" }}</button>
                  </div>
                </app-thumbnail-heading-frame>
                <app-thumbnail-heading-frame heading="Publish">
                  @if (current.review.status === reviewStatuses.PUBLISHED) {
                    <p>Published at <a [href]="'/' + current.review.path" target="_blank">{{ current.review.organisation }} {{ current.review.title }} {{ current.review.year }}</a>, with {{ progress().approved }} approved sections.</p>
                    <div class="d-grid d-sm-flex">
                      <button type="button" class="btn btn-quiet" [disabled]="busy()" (click)="changeStatus(current.review, reviewStatuses.COLLECTING)"><fa-icon [icon]="faEyeSlash"/> Take it down</button>
                    </div>
                  } @else {
                    <p>{{ progress().approved }} of {{ progress().total }} sections are approved. Only approved sections are published.</p>
                    <div class="d-grid d-sm-flex">
                      <button type="button" class="btn btn-primary" [disabled]="busy() || progress().approved === 0" (click)="changeStatus(current.review, reviewStatuses.PUBLISHED)"><fa-icon [icon]="faUpload"/> Publish the Annual Review</button>
                    </div>
                  }
                </app-thumbnail-heading-frame>
              </div>
            </tab>
          </tabset>
        } @else if (loaded() && !newReview()) {
          <p>There are no Annual Reviews yet. Start a new year to set up the sections and invite people to write them.</p>
        }
      }
    </app-page>
  `,
  styles: [`
    .group-logo-preview
      display: block
      max-width: 100%
      max-height: 4rem

    .progress-line
      font-size: 1.15rem

    .new-section
      flex: 1 1 14rem

    .section-status
      display: inline-block
      padding: .1rem .6rem
      white-space: nowrap
      background: #e6e8e7
      color: #2b2d2e
      &.submitted
        background: #f9b104
      &.changes-requested
        background: #f6b09d
      &.approved
        background: #9bc8ab
  `],
  imports: [AnnualReviewContributorComponent, AnnualReviewFrontPageEditorComponent, ButtonDropdownComponent, FontAwesomeModule, FormsModule, PageComponent, RouterLink, SortableTableCellDirective, SortableTableComponent, SortableTableExpandedRowDirective, TabDirective, TabsetComponent, ThumbnailHeadingFrameComponent]
})
export class AnnualReviewsComponent implements OnInit, OnDestroy {
  private activatedRoute = inject(ActivatedRoute);
  private router = inject(Router);
  private annualReviewService = inject(AnnualReviewService);
  private clipboardService = inject(ClipboardService);
  private memberLoginService = inject(MemberLoginService);
  private pageService = inject(PageService);
  protected urlService = inject(UrlService);
  private systemConfig = toSignal(inject(SystemConfigService).events());
  protected readonly groups = computed(() => this.systemConfig()?.area?.groups || []);
  protected readonly noGroup = ANNUAL_REVIEW_NO_GROUP;
  protected dateUtils = inject(DateUtilsService);
  private subscriptions: Subscription[] = [];
  protected readonly columns: SortableTableColumn<AnnualReviewSectionRow>[] = [
    {key: "position", label: "Order", sortKey: "position", cellGetter: row => row.position},
    {key: "title", label: "Section", sortKey: "title"},
    {key: "chapter", label: "Part", sortKey: "chapter", cellGetter: row => row.chapter},
    {key: "contributor", label: "Contributor", sortKey: "contributor", cellGetter: row => row.contributor},
    {key: "status", label: "Status", sortKey: "status"},
    {key: "updated", label: "Last saved", sortKey: "updatedAt"},
    {key: "actions", label: ""}
  ];
  private readonly querySpecs: QueryParamSpecs = {
    [StoredValue.REVIEW]: QUERY_ID,
    [StoredValue.TAB]: queryEnum(AnnualReviewsTab),
    [StoredValue.SORT]: queryEnum(this.columns.map(column => column.sortKey).filter(Boolean)),
    [StoredValue.SORT_ORDER]: QUERY_KEBAB
  };
  readonly allowed = signal(false);
  readonly loaded = signal(false);
  readonly busy = signal(false);
  private readonly checkedAt = signal(0);
  private readonly frontPageEditor = viewChild(AnnualReviewFrontPageEditorComponent);
  readonly leaving = linkedSignal<Partial<AnnualReview>, boolean>({source: () => this.frontPageEditor()?.changes(), computation: () => false});
  readonly message = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly reviews = signal<AnnualReviewContent[]>([]);
  readonly requestedId = signal<string | null>(null);
  readonly tab = signal<AnnualReviewsTab>(AnnualReviewsTab.SECTIONS);
  readonly openSectionId = signal<string | null>(null);
  readonly panel = signal<AnnualReviewSectionPanel | null>(null);
  readonly newReview = signal<Partial<AnnualReview> | null>(null);
  readonly selected = computed(() => this.reviews().find(item => item.review.id === this.requestedId()) || this.reviews()[0] || null);
  readonly selectedId = computed(() => this.selected()?.review.id || null);
  readonly makingFiles = computed(() => annualReviewFilesBeingMade(this.selected()?.review, this.checkedAt()));
  readonly progress = computed(() => reviewProgress(this.selected()?.sections));
  readonly rows = computed<AnnualReviewSectionRow[]>(() => sectionsInOrder(this.selected()?.sections).map((section, index) => ({
    section,
    position: index + 1,
    title: section.title,
    chapter: ANNUAL_REVIEW_CHAPTER_TITLES[section.chapter],
    contributor: section.contributorName || "",
    status: ANNUAL_REVIEW_SECTION_STATUS_LABELS[section.status],
    updatedAt: section.updatedAt || 0
  })));
  protected sortKey = "position";
  protected sortDirection = ASCENDING;
  protected settings: Partial<AnnualReviewSection> = {};
  protected settingsPosition = 1;
  protected copySections = true;
  protected newSectionTitle = "";
  protected newSectionChapter = AnnualReviewChapter.GROUPS;
  protected readonly tabs = AnnualReviewsTab;
  protected readonly panels = AnnualReviewSectionPanel;
  protected readonly sectionStatuses = AnnualReviewSectionStatus;
  protected readonly reviewStatuses = AnnualReviewStatus;
  protected readonly chapters = values(AnnualReviewChapter);
  protected readonly chapterTitles = ANNUAL_REVIEW_CHAPTER_TITLES;
  protected readonly layouts = [
    {value: AnnualReviewLayout.STORY, label: "Story"},
    {value: AnnualReviewLayout.GALLERY, label: "Photo gallery"},
    {value: AnnualReviewLayout.POEM, label: "Poem"}
  ];
  protected readonly faArrowUpRightFromSquare = faArrowUpRightFromSquare;
  protected readonly faCheck = faCheck;
  protected readonly faCircleCheck = faCircleCheck;
  protected readonly faCircleExclamation = faCircleExclamation;
  protected readonly faEllipsis = faEllipsis;
  protected readonly faEye = faEye;
  protected readonly faEyeSlash = faEyeSlash;
  protected readonly faBookOpen = faBookOpen;
  protected readonly faFilePdf = faFilePdf;
  protected readonly faPrint = faPrint;
  protected readonly faLink = faLink;
  protected readonly faPlus = faPlus;
  protected readonly faSave = faSave;
  protected readonly faSpinner = faSpinner;
  protected readonly faTrash = faTrash;
  protected readonly faUpload = faUpload;
  protected readonly faXmark = faXmark;
  protected readonly rowOpen = (row: AnnualReviewSectionRow): boolean => row.section.id === this.openSectionId();

  @HostListener("window:beforeunload", ["$event"])
  beforeUnload(event: BeforeUnloadEvent): void {
    if (this.frontPageEditor()?.anyUnsaved()) {
      event.preventDefault();
    }
  }

  confirmNavigationAway(): boolean {
    const allowed = !this.frontPageEditor()?.anyUnsaved() || this.leaving();
    if (!allowed) {
      this.leaving.set(true);
      window.scrollTo({top: 0});
    }
    return allowed;
  }

  ngOnInit(): void {
    this.checkedAt.set(this.dateUtils.dateTimeNowAsValue());
    this.subscriptions.push(interval(FILES_CHECK_MS).subscribe(() => void this.checkFiles()));
    const initial = this.activatedRoute.snapshot.queryParamMap;
    this.sortKey = queryValueFrom(initial, StoredValue.SORT, this.querySpecs[StoredValue.SORT]) || this.sortKey;
    this.sortDirection = sortDirectionFromParam(queryValueFrom(initial, StoredValue.SORT_ORDER, QUERY_KEBAB), this.sortDirection);
    this.subscriptions.push(this.activatedRoute.queryParamMap.subscribe(params => {
      this.requestedId.set(queryValueFrom(params, StoredValue.REVIEW, QUERY_ID));
      this.tab.set(queryValueFrom(params, StoredValue.TAB, this.querySpecs[StoredValue.TAB]) as AnnualReviewsTab || AnnualReviewsTab.SECTIONS);
    }));
    this.allowed.set(!!this.memberLoginService.allowAnnualReviewAdmin());
    if (this.allowed()) {
      void this.load();
    }
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
  }

  selectReview(id: string): void {
    this.closePanel();
    this.updateUrl({[StoredValue.REVIEW]: id});
  }

  selectTab(tab: AnnualReviewsTab): void {
    if (this.tab() !== tab) {
      this.updateUrl({[StoredValue.TAB]: tab});
    }
  }

  sortChanged(sort: SortableTableSortState): void {
    this.updateUrl({[StoredValue.SORT]: sort.key, [StoredValue.SORT_ORDER]: sortDirectionParam(sort.direction)});
  }

  contributePath(section: AnnualReviewSection): string {
    return `/${AnnualReviewPath.ROOT}/${AnnualReviewPath.CONTRIBUTE}/${section.token}`;
  }

  previewUrl(review: AnnualReview): string {
    return annualReviewPreviewPath(review);
  }

  fileUrl(file: string): string {
    return this.urlService.imageSource(file);
  }

  actionsFor(section: AnnualReviewSection): ButtonDropdownItem[] {
    return [
      {id: "edit", label: "Read or edit", icon: faPencil, routerLink: this.contributePath(section)},
      {id: AnnualReviewSectionAction.COPY_LINK, label: "Copy the contributor's link", icon: faCopy},
      {id: AnnualReviewSectionAction.EMAIL, label: "Email the contributor", icon: faEnvelope, href: this.invitation(section), hidden: !section.contributorEmail},
      {id: AnnualReviewSectionAction.SETTINGS, label: "Contributor and position", icon: faGear},
      {id: "divider", type: ButtonDropdownItemType.DIVIDER},
      {id: AnnualReviewSectionAction.REPLACE_LINK, label: "Replace the link", icon: faLink},
      {id: AnnualReviewSectionAction.DELETE, label: "Delete", icon: faTrash, danger: true}
    ];
  }

  async sectionAction(action: string, section: AnnualReviewSection): Promise<void> {
    if (action === AnnualReviewSectionAction.COPY_LINK) {
      const copied = await this.clipboardService.copyToClipboard(this.contributorLink(section));
      this.succeeded(copied === false ? null : `The link for ${section.title} has been copied.`);
    } else if (values(AnnualReviewSectionPanel).map(String).includes(action)) {
      this.settings = {...pick(section, ["contributorMemberId", "contributorName", "contributorEmail", "byline"]), chapter: section.chapter, layout: section.layout, groupCode: section.groupCode || ""};
      this.settingsPosition = this.neighbours(section.chapter, null).indexOf(section) + 1;
      this.panel.set(action as AnnualReviewSectionPanel);
      this.openSectionId.set(section.id);
    }
  }

  closePanel(): void {
    this.openSectionId.set(null);
    this.panel.set(null);
  }

  contributorChanged(contributor: AnnualReviewContributor): void {
    this.settings = {...this.settings, ...contributor};
  }

  saveSettings(section: AnnualReviewSection): Promise<void> {
    return this.sectionChange(() => this.annualReviewService.updateSection(section.id, {...this.settings, order: this.orderFor(section)}), `${section.title} has been updated.`);
  }

  replaceLink(section: AnnualReviewSection): Promise<void> {
    return this.sectionChange(() => this.annualReviewService.replaceSectionLink(section.id), `${section.title} has a new link. The old one no longer works.`);
  }

  deleteSection(section: AnnualReviewSection): Promise<void> {
    return this.attempt(async () => {
      await this.annualReviewService.deleteSection(section.id);
      this.updateReview(section.reviewId, content => ({...content, sections: content.sections.filter(item => item.id !== section.id)}));
      this.succeeded(`${section.title} has been deleted.`);
    });
  }

  addSection(): Promise<void> {
    return this.attempt(async () => {
      const created = await this.annualReviewService.createSection(this.selectedId(), {title: this.newSectionTitle, chapter: this.newSectionChapter});
      this.updateReview(created.reviewId, content => ({...content, sections: [...content.sections, created]}));
      this.newSectionTitle = "";
      this.succeeded(`${created.title} has been added.`);
    });
  }

  startNewReview(): void {
    const previous = this.selected()?.review;
    const year = previous ? previous.year + 1 : this.dateUtils.dateTimeNow().year;
    this.newReview.set({
      year,
      title: previous?.title || "Annual Review",
      organisation: previous?.organisation || this.pageService.group?.longName || "",
      path: previous ? previous.path.replace(String(previous.year), String(year)) : `annual-reviews/${year}`
    });
  }

  createReview(review: Partial<AnnualReview>): Promise<void> {
    return this.attempt(async () => {
      const created = await this.annualReviewService.create({review, copySectionsFrom: this.copySections ? this.selectedId() : null});
      this.reviews.update(reviews => [created, ...reviews]);
      this.newReview.set(null);
      this.selectReview(created.review.id);
      this.succeeded(`${created.review.year} is ready. Copy each contributor's link and send it to them.`);
    });
  }

  changeStatus(review: AnnualReview, status: AnnualReviewStatus): Promise<void> {
    return this.attempt(async () => this.reviewSaved(await this.annualReviewService.changeStatus(review.id, status),
      status === AnnualReviewStatus.PUBLISHED ? "The Annual Review is published." : "The Annual Review has been taken down."));
  }

  createPdf(review: AnnualReview): Promise<void> {
    return this.attempt(async () => this.reviewSaved(await this.annualReviewService.createPdf(review.id), null));
  }

  softPhotos(booklet: AnnualReviewBooklet): string {
    return uniq(booklet.lowResolution.map(photo => photo.place)).join(", ");
  }

  private async checkFiles(): Promise<void> {
    this.checkedAt.set(this.dateUtils.dateTimeNowAsValue());
    if (this.makingFiles()) {
      try {
        const {review} = await this.annualReviewService.review(this.selectedId());
        this.updateReview(review.id, content => ({...content, review: {...content.review, ...pick(review, ["pdfFile", "booklets", "filesStartedAt", "filesCreatedAt", "filesError"])}}));
      } catch (error) {
        this.failed(this.annualReviewService.errorMessage(error));
      }
    }
  }

  reviewSaved(review: AnnualReview, message: string): void {
    this.updateReview(review.id, content => ({...content, review}));
    this.succeeded(message);
  }

  failed(message: string): void {
    this.message.set(null);
    this.errorMessage.set(message);
  }

  private neighbours(chapter: AnnualReviewChapter, excluding: AnnualReviewSection | null): AnnualReviewSection[] {
    return sectionsInOrder(this.selected()?.sections).filter(section => section.chapter === chapter && section.id !== excluding?.id);
  }

  private orderFor(section: AnnualReviewSection): number {
    const others = this.neighbours(this.settings.chapter, section);
    const index = Math.min(Math.max((this.settingsPosition || 1) - 1, 0), others.length);
    const before = others[index - 1]?.order ?? (others[0]?.order ?? 0) - 1;
    const after = others[index]?.order ?? before + 1;
    return index === others.length ? before + 1 : (before + after) / 2;
  }

  private contributorLink(section: AnnualReviewSection): string {
    return `${this.urlService.baseUrl()}${this.contributePath(section)}`;
  }

  private invitation(section: AnnualReviewSection): string {
    const review = this.selected()?.review;
    const subject = `${review?.organisation} ${review?.title} ${review?.year}: ${section.title}`;
    const deadline = review?.deadline ? ` Please send it by ${this.dateUtils.displayDate(review.deadline)}.` : "";
    const greeting = section.contributorName ? `Hello ${section.contributorName}` : "Hello";
    const body = `${greeting},\n\nPlease write the ${section.title} section for this year's ${review?.title}, and add your best photos. You can save it and come back as often as you like.${deadline}\n\n${this.contributorLink(section)}\n`;
    return `mailto:${encodeURIComponent(section.contributorEmail || "")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  private sectionChange(change: () => Promise<AnnualReviewSection>, message: string): Promise<void> {
    return this.attempt(async () => {
      const updated = await change();
      this.updateReview(updated.reviewId, content => ({...content, sections: content.sections.map(section => section.id === updated.id ? updated : section)}));
      this.succeeded(message);
    });
  }

  private updateReview(id: string, change: (content: AnnualReviewContent) => AnnualReviewContent): void {
    this.reviews.update(reviews => reviews.map(content => content.review.id === id ? change(content) : content));
  }

  private succeeded(message: string | null): void {
    this.errorMessage.set(null);
    this.message.set(message);
    this.closePanel();
  }

  private async attempt(work: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    try {
      await work();
    } catch (error) {
      this.failed(this.annualReviewService.errorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  private updateUrl(change: QueryParamValues): void {
    void this.router.navigate([], {relativeTo: this.activatedRoute, queryParams: encodedQueryParams(change, this.querySpecs), queryParamsHandling: "merge"});
  }

  private async load(): Promise<void> {
    await this.attempt(async () => this.reviews.set(await this.annualReviewService.reviews()));
    this.loaded.set(true);
  }
}
