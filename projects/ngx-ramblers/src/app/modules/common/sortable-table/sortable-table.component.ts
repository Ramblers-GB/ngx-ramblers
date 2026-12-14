import { AfterContentInit, AfterViewInit, Component, ContentChild, ContentChildren, ElementRef, EventEmitter, HostListener, Input, NgZone, OnChanges, OnDestroy, OnInit, Output, QueryList, SimpleChanges, TemplateRef, ViewChild, inject } from "@angular/core";
import { ActivatedRoute, Router } from "@angular/router";
import { Subscription } from "rxjs";
import { FormsModule } from "@angular/forms";
import { PageChangedEvent, PaginationComponent } from "ngx-bootstrap/pagination";
import { StoredValue } from "../../../models/ui-actions.model";
import { NgTemplateOutlet } from "@angular/common";
import { coerceBooleanProperty } from "@angular/cdk/coercion";
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList, moveItemInArray } from "@angular/cdk/drag-drop";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faChevronDown, faChevronRight, faChevronUp, faGripVertical } from "@fortawesome/free-solid-svg-icons";
import { get, isUndefined, omit } from "es-toolkit/compat";
import { UiActionsService } from "../../../services/ui-actions.service";
import { filterRowsByText, tableTextFilterOptions } from "../../../functions/table-text-filter";
import { encodedQueryParams, QUERY_TEXT, queryValueFrom } from "../../../functions/query-params";
import { TableFilterHeading, TableTextFilterField, TableTextFilterOption } from "../../../models/table-text-filter.model";
import { TableFilterSelectComponent } from "./table-filter-select";
import { ASCENDING, DESCENDING } from "../../../models/table-filtering.model";
import { sortBy } from "../../../functions/arrays";
import { MINIMUM_TABLE_HEIGHT_PX, SortableTableAlignment, SortableTableColumn, SortableTableGroup, SortableTableSortState } from "./sortable-table.model";
import {
  SortableTableCellDirective,
  SortableTableExpandedRowDirective,
  SortableTableGroupHeaderDirective,
  SortableTableHeaderCellDirective
} from "./sortable-table-cell.directive";

@Component({
  selector: "app-sortable-table",
  imports: [NgTemplateOutlet, FontAwesomeModule, CdkDropList, CdkDrag, CdkDragHandle, TableFilterSelectComponent, PaginationComponent, FormsModule],
  template: `
    @if (filterable) {
      <div class="sortable-table-filter mb-2">
        <app-table-filter-select [options]="filterOptions" [headings]="filterHeadings" [query]="filterQuery" [placeholder]="filterPlaceholder"
                                 (queryChange)="changeFilter($event)"/>
        @if (filterQuery) {
          <div class="form-text">{{ sortedRows.length }} of {{ (rows || []).length }} shown</div>
        }
      </div>
    }
    <div #tableCard class="sortable-table-card"
         [class.sortable-table-flat]="flat"
         [class.scrollable]="!!effectiveMaxHeight || freezeFirstColumn"
         [class.freeze-first-column]="freezeFirstColumn"
         [class.overflowing-x]="overflowingX"
         [style.max-height]="effectiveMaxHeight">
      <table class="sortable-table" [class.sortable-table-fixed-layout]="fixedLayout || resizableColumns"
             [style.width]="resizableColumns ? resizableTableWidth : null">
        <thead>
          <tr>
            @if (showDragHandle) {
              <th class="sortable-table-drag-heading" aria-hidden="true"></th>
            }
            @for (column of columns; track column.key) {
              <th [class]="headerClassFor(column)"
                  [style.width]="columnWidth(column)"
                  [style.min-width]="columnMinWidth(column)"
                  [attr.title]="column.label || null"
                  [class.sortable]="!!column.sortKey"
                  [class.resizable]="resizableColumns"
                  (click)="column.sortKey && toggleSort(column.sortKey)">
                @if (headerTemplateFor(column.key); as headerTemplate) {
                  <ng-container *ngTemplateOutlet="headerTemplate"></ng-container>
                } @else {
                  {{ column.label }}
                }
                @if (sortKey && column.sortKey === sortKey) {
                  <fa-icon [icon]="sortDirection === ASCENDING ? faChevronUp : faChevronDown" class="ms-1" size="xs"/>
                }
                @if (resizableColumns) {
                  <button type="button"
                          class="sortable-table-col-resize"
                          [attr.aria-label]="'Resize ' + column.label"
                          (click)="$event.stopPropagation()"
                          (pointerdown)="startColumnResize($event, column)"></button>
                }
              </th>
            }
          </tr>
        </thead>
        <tbody cdkDropList [cdkDropListDisabled]="!reorderable || !!groupBy" (cdkDropListDropped)="onReorder($event)">
          @if (sortedRows.length === 0) {
            <tr>
              <td [attr.colspan]="columnCount" class="text-center text-muted py-3">{{ filterQuery && (rows || []).length ? "Nothing matches the filter" : emptyMessage }}</td>
            </tr>
          }
          @for (group of groupedRows; track group.key) {
            @if (groupBy && groupHeaderTemplate) {
              <tr class="sortable-table-group-row" [class.collapsible]="collapsibleGroups"
                  (click)="collapsibleGroups && toggleGroupCollapsed(group.key)">
                <td [attr.colspan]="columnCount">
                  @if (collapsibleGroups) {
                    <fa-icon [icon]="groupCollapsed(group.key) ? faChevronRight : faChevronDown" class="me-2" size="xs"/>
                  }
                  <ng-container *ngTemplateOutlet="groupHeaderTemplate.template; context: { $implicit: group, group: group }"></ng-container>
                </td>
              </tr>
            }
            @if (!groupCollapsed(group.key)) {
            @for (row of group.rows; track trackRow($index, row)) {
              <tr cdkDrag [cdkDragDisabled]="!reorderable || !!groupBy"
                  [class.selectable]="selectable(row)" [class.sortable-table-inert-row]="rowSelect.observed && !selectable(row)"
                  [class.sortable-table-selected-row]="selectedWhen(row)" [class.sortable-table-has-expanded-row]="expandedRowTemplate && expandedWhen(row)"
                  [attr.role]="selectable(row) ? 'button' : null"
                  [attr.tabindex]="selectable(row) ? 0 : null"
                  (click)="selectRow(row)"
                  (keydown.enter)="selectRowFromKeyboard($event, row)">
                @if (showDragHandle) {
                  <td class="sortable-table-drag-cell" (click)="$event.stopPropagation()" (keydown.enter)="$event.stopPropagation()">
                    <button type="button" class="sortable-table-drag-handle" cdkDragHandle aria-label="Drag to reorder" (click)="$event.preventDefault()">
                      <fa-icon [icon]="faGrip"/>
                    </button>
                  </td>
                }
                @for (column of columns; track column.key) {
                  <td [class]="cellClassFor(column)" [style.width]="columnWidth(column)" [style.min-width]="columnMinWidth(column)" [attr.data-label]="column.label || null">
                    @if (templateFor(column.key); as cellTemplate) {
                      <ng-container *ngTemplateOutlet="cellTemplate; context: { $implicit: row, row: row }"></ng-container>
                    } @else {
                      {{ column.cellGetter ? column.cellGetter(row) : "" }}
                    }
                  </td>
                }
              </tr>
              @if (expandedRowTemplate && expandedWhen(row)) {
                <tr class="sortable-table-expanded-row">
                  @if (freezeFirstColumn) {
                    <td class="frozen-column"></td>
                    <td [attr.colspan]="columnCount - 1">
                      <ng-container *ngTemplateOutlet="expandedRowTemplate.template; context: { $implicit: row, row: row }"></ng-container>
                    </td>
                  } @else {
                    <td [attr.colspan]="columnCount">
                      <ng-container *ngTemplateOutlet="expandedRowTemplate.template; context: { $implicit: row, row: row }"></ng-container>
                    </td>
                  }
                </tr>
              }
            }
            }
          }
        </tbody>
      </table>
    </div>
    @if (fillWindow && effectiveMaxHeight) {
      <div class="sortable-table-height-resize" role="separator" aria-orientation="horizontal"
           title="Drag to change the table height. Double-click to fit the window again."
           aria-label="Drag to change the table height"
           (pointerdown)="startHeightResize($event)"
           (dblclick)="resetHeight()"></div>
    }
    @if (pageSize && sortedRows.length > pageSize) {
      <div class="d-flex justify-content-center mt-2">
        <pagination class="pagination rounded mb-0" [boundaryLinks]="true" [rotate]="true" [maxSize]="3"
                    [totalItems]="sortedRows.length" [itemsPerPage]="pageSize" [(ngModel)]="pageNumber"
                    (pageChanged)="pageChanged($event)"/>
      </div>
    }
  `,
  styles: [`
    :host
      display: block

    .sortable-table-card
      border: 1px solid rgba(155, 200, 171, 0.4)
      border-radius: 8px
      overflow: hidden
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08)
      background: white

    .sortable-table-card.sortable-table-flat
      border: none
      border-radius: 0
      box-shadow: none

    .sortable-table-flat .sortable-table th
      background: var(--bs-body-bg)
      border-bottom: 1px solid var(--bs-border-color)
      color: var(--bs-secondary-color)
      padding: var(--mail-header-padding-y) 0.75rem
      font-size: 0.75rem

    .sortable-table-flat .sortable-table tbody tr td
      padding: 0.45rem 0.75rem

    .sortable-table-card.scrollable
      overflow: auto
      overscroll-behavior: contain

    .sortable-table-card.scrollable thead th
      position: sticky
      top: 0
      z-index: 2
      background: linear-gradient(to bottom, rgb(225, 239, 230), rgb(240, 247, 242))

    .sortable-table-card.scrollable.freeze-first-column
      --sortable-table-frozen-col-width: 11rem

    .sortable-table-card.scrollable.freeze-first-column thead th.frozen-column
      position: sticky
      top: 0
      left: 0
      z-index: 4
      width: var(--sortable-table-frozen-col-width)
      min-width: var(--sortable-table-frozen-col-width)
      background: linear-gradient(to bottom, rgb(225, 239, 230), rgb(240, 247, 242))

    .sortable-table-card.scrollable.freeze-first-column.sortable-table-flat thead th.frozen-column
      background: var(--bs-body-bg)

    .sortable-table-card.scrollable.freeze-first-column tbody td.frozen-column
      position: sticky
      left: 0
      z-index: 1
      width: var(--sortable-table-frozen-col-width)
      min-width: var(--sortable-table-frozen-col-width)
      background-color: inherit

    .sortable-table-card.scrollable.freeze-first-column tbody tr:hover td.frozen-column
      background-color: inherit

    .sortable-table-card.scrollable.overflowing-x.freeze-first-column thead th.frozen-column,
    .sortable-table-card.scrollable.overflowing-x.freeze-first-column tbody td.frozen-column
      box-shadow: 1px 0 0 rgba(0, 0, 0, 0.08)

    .sortable-table-card.scrollable thead th.pinned-end-column
      position: sticky
      top: 0
      right: 0
      z-index: 4
      background: linear-gradient(to bottom, rgb(225, 239, 230), rgb(240, 247, 242))

    .sortable-table-card.scrollable.sortable-table-flat thead th.pinned-end-column
      background: var(--bs-body-bg)

    .sortable-table-card.scrollable tbody td.pinned-end-column
      position: sticky
      right: 0
      z-index: 1
      background-color: inherit

    .sortable-table-card.scrollable.overflowing-x thead th.pinned-end-column,
    .sortable-table-card.scrollable.overflowing-x tbody td.pinned-end-column
      box-shadow: -1px 0 0 rgba(0, 0, 0, 0.08)

    .sortable-table td.compact-cell
      overflow: hidden
      text-overflow: ellipsis
      white-space: nowrap

    .sortable-table-height-resize
      position: relative
      height: 12px
      cursor: row-resize
      touch-action: none
      user-select: none

    .sortable-table-height-resize::before
      content: ""
      position: absolute
      top: 4px
      left: 50%
      width: 48px
      height: 4px
      margin-left: -24px
      border-radius: 2px
      background: rgba(31, 31, 31, 0.2)

    .sortable-table-height-resize:hover::before
      background: var(--ramblers-colour-sunrise, #f9b104)

    .sortable-table th.resizable
      position: relative

    .sortable-table-col-resize
      position: absolute
      top: 0
      right: 0
      bottom: 0
      width: 8px
      padding: 0
      border: none
      background: transparent
      cursor: col-resize
      touch-action: none
      z-index: 5

    .sortable-table-col-resize::before
      content: ""
      position: absolute
      top: 0
      right: 0
      bottom: 0
      width: 1px
      background: rgba(31, 31, 31, 0.2)

    @media (max-width: 767.98px)
      .sortable-table-card.scrollable.freeze-first-column thead th.frozen-column,
      .sortable-table-card.scrollable.freeze-first-column tbody td.frozen-column,
      .sortable-table-card.scrollable thead th.pinned-end-column,
      .sortable-table-card.scrollable tbody td.pinned-end-column
        position: static
        box-shadow: none
        width: auto
        min-width: 0

    .sortable-table
      width: 100%
      border-collapse: separate
      border-spacing: 0
      margin-bottom: 0

    .sortable-table.sortable-table-fixed-layout
      table-layout: fixed

    .sortable-table th
      background: var(--rsm-table-header-bg)
      color: #495057
      font-weight: 600
      text-align: left
      padding: 12px 16px
      border-bottom: 2px solid rgba(155, 200, 171, 0.4)
      font-size: 0.85rem
      white-space: nowrap
    .sortable-table td.nowrap
      white-space: nowrap

    .sortable-table-fixed-layout td.text-nowrap
      overflow: hidden
      text-overflow: ellipsis

    .sortable-table-fixed-layout th
      overflow: hidden
      text-overflow: ellipsis

    .sortable-table th.sortable
      cursor: pointer
      user-select: none

    .sortable-table th.sortable:hover
      background: rgba(155, 200, 171, 0.4)

    .sortable-table th.text-center
      text-align: center

    .sortable-table th.text-right
      text-align: right

    .sortable-table tbody tr td
      padding: 12px 16px
      vertical-align: middle
      border-bottom: 1px solid #e9ecef
      font-size: 0.9rem
      transition: background-color 0.15s ease
      word-break: break-word

    .sortable-table tbody tr.sortable-table-has-expanded-row td
      border-bottom: none

    .sortable-table tbody tr:last-child td
      border-bottom: none

    .sortable-table tbody tr
      isolation: isolate

    .sortable-table tbody tr:nth-child(odd)
      background-color: #ffffff

    .sortable-table tbody tr:nth-child(even)
      background-color: #f8f9fa

    .sortable-table tbody tr:hover
      background-color: rgba(155, 200, 171, 0.1)

    .sortable-table tbody tr.selectable
      cursor: pointer

    .sortable-table tbody tr.sortable-table-inert-row,
    .sortable-table tbody tr.sortable-table-inert-row:hover
      background-color: #ffffff

    .sortable-table tbody tr.sortable-table-selected-row
      background-color: rgba(155, 200, 171, 0.15)

    .sortable-table tbody tr.sortable-table-selected-row:hover
      background-color: rgba(155, 200, 171, 0.25)

    .sortable-table tbody tr.sortable-table-selected-row td:first-child
      box-shadow: inset 3px 0 0 var(--ramblers-colour-mintcake, rgb(155, 200, 171))

    .sortable-table-drag-heading
      width: 2.25rem
      padding: 12px 8px !important
    .sortable-table-drag-cell
      width: 2.25rem
      padding: 12px 8px !important
    .sortable-table-drag-handle
      display: inline-flex
      align-items: center
      justify-content: center
      width: 1.75rem
      height: 1.75rem
      border: 0
      background: transparent
      color: var(--rsm-muted, #6c757d)
      cursor: grab
    .sortable-table-drag-handle:active
      cursor: grabbing
    .sortable-table tbody tr.cdk-drag-preview
      display: table
      background: white
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.16)
    .sortable-table tbody tr.cdk-drag-placeholder td
      background: rgba(155, 200, 171, 0.25)

    .sortable-table tbody tr.sortable-table-group-row td
      background: linear-gradient(to bottom, rgba(155, 200, 171, 0.25), rgba(155, 200, 171, 0.12))
      font-weight: 600
      border-bottom: 2px solid rgba(155, 200, 171, 0.4)

    .sortable-table tbody tr.sortable-table-group-row.collapsible td
      cursor: pointer
      user-select: none

    .sortable-table tbody tr.sortable-table-group-row.collapsible:hover td
      background: rgba(155, 200, 171, 0.35)

    .sortable-table tbody tr.sortable-table-expanded-row:hover,
    .sortable-table tbody tr.sortable-table-expanded-row
      background-color: #ffffff

    .sortable-table tbody td.text-center
      text-align: center

    .sortable-table tbody td.text-right
      text-align: right

    @media (max-width: 767.98px)
      .sortable-table thead
        display: none

      .sortable-table,
      .sortable-table tbody,
      .sortable-table tbody tr,
      .sortable-table tbody tr td
        display: block
        width: 100%

      .sortable-table tbody tr td
        width: 100% !important
        min-width: 0 !important

      .sortable-table tbody tr
        border-bottom: 1px solid #e9ecef

      .sortable-table tbody tr.sortable-table-has-expanded-row
        border-bottom: none

      .sortable-table tbody tr:last-child
        border-bottom: none

      .sortable-table tbody tr td
        padding: 6px 16px
        border-bottom: none
        text-align: left

      .sortable-table tbody tr td:first-child
        padding-top: 12px

      .sortable-table tbody tr td:last-child
        padding-bottom: 12px

      .sortable-table tbody td.text-center,
      .sortable-table tbody td.text-right
        text-align: left

      .sortable-table tbody td[data-label]::before
        content: attr(data-label)
        display: block
        font-size: 0.75rem
        font-weight: 600
        color: #6c757d
        text-transform: uppercase
        letter-spacing: 0.02em
        margin-bottom: 2px
  `]
})
export class SortableTableComponent implements OnInit, OnChanges, AfterContentInit, AfterViewInit, OnDestroy {

  @Input() columns: SortableTableColumn[] = [];
  @Input() rows: any[] = [];
  @Input() flat = false;
  @Input() fixedLayout = false;
  @Input() maxHeight: string | null = null;
  freezeFirstColumn = false;
  resizableColumns = false;

  @Input("freezeFirstColumn")
  set freezeFirstColumnValue(value: boolean) {
    this.freezeFirstColumn = coerceBooleanProperty(value);
  }

  @Input("resizableColumns")
  set resizableColumnsValue(value: boolean) {
    this.resizableColumns = coerceBooleanProperty(value);
  }
  fillWindow = false;

  @Input("fillWindow")
  set fillWindowValue(value: boolean) {
    this.fillWindow = coerceBooleanProperty(value);
  }
  @Input() fillWindowGapPx = 24;
  @ViewChild("tableCard") private tableCard: ElementRef<HTMLElement>;
  private zone = inject(NgZone);
  private host: ElementRef<HTMLElement> = inject(ElementRef);
  private uiActionsService = inject(UiActionsService);
  private fillWindowHeightPx = 0;
  private fillWindowObserver: ResizeObserver | null = null;
  private overflowObserver: ResizeObserver | null = null;
  overflowingX = false;

  private chosenHeightPx = 0;
  private readonly heightResize = {active: false, startY: 0, startHeight: 0};

  get effectiveMaxHeight(): string | null {
    if (this.fillWindow && this.fillWindowHeightPx > 0) {
      return `${this.chosenHeightPx ? this.withinWindow(this.chosenHeightPx) : this.fillWindowHeightPx}px`;
    } else {
      return this.maxHeight;
    }
  }

  private withinWindow(heightPx: number): number {
    return Math.max(MINIMUM_TABLE_HEIGHT_PX, Math.min(heightPx, window.innerHeight - this.fillWindowGapPx));
  }

  private heightStorageKey(): string {
    const path = this.router.url.split(/[?#]/)[0];
    return `${path}|${this.filterStoredValue || this.columns.map(column => column.key).join(",")}`;
  }

  private storedHeights(): Record<string, number> {
    return this.uiActionsService.initialObjectValueFor<Record<string, number>>(StoredValue.SORTABLE_TABLE_HEIGHTS, {}) || {};
  }

  private saveChosenHeight(): void {
    const others = omit(this.storedHeights(), [this.heightStorageKey()]);
    this.uiActionsService.saveValueFor(StoredValue.SORTABLE_TABLE_HEIGHTS, this.chosenHeightPx ? {...others, [this.heightStorageKey()]: this.chosenHeightPx} : others);
  }

  protected startHeightResize(event: PointerEvent): void {
    const card = this.tableCard?.nativeElement;
    if (card) {
      event.preventDefault();
      this.heightResize.active = true;
      this.heightResize.startY = event.clientY;
      this.heightResize.startHeight = card.getBoundingClientRect().height;
      window.addEventListener("pointermove", this.onHeightResizeMove);
      window.addEventListener("pointerup", this.onHeightResizeEnd);
    }
  }

  private readonly onHeightResizeMove = (event: PointerEvent): void => {
    if (this.heightResize.active) {
      this.zone.run(() => this.chosenHeightPx = this.withinWindow(Math.round(this.heightResize.startHeight + event.clientY - this.heightResize.startY)));
    }
  };

  private readonly onHeightResizeEnd = (): void => {
    window.removeEventListener("pointermove", this.onHeightResizeMove);
    window.removeEventListener("pointerup", this.onHeightResizeEnd);
    if (this.heightResize.active) {
      this.heightResize.active = false;
      this.saveChosenHeight();
    }
  };

  protected resetHeight(): void {
    this.chosenHeightPx = 0;
    this.saveChosenHeight();
  }

  ngAfterViewInit(): void {
    const card = this.tableCard?.nativeElement;
    if (card && !isUndefined(globalThis.ResizeObserver)) {
      this.overflowObserver = new ResizeObserver(() => this.zone.run(() => this.measureOverflow()));
      this.overflowObserver.observe(card);
      Array.from(card.querySelectorAll("table")).forEach(table => this.overflowObserver.observe(table));
    }
    if (this.fillWindow && !isUndefined(globalThis.ResizeObserver)) {
      this.fillWindowObserver = new ResizeObserver(() => this.zone.run(() => this.fitToWindow()));
      this.fillWindowObserver.observe(document.body);
      this.fillWindowObserver.observe(this.host.nativeElement);
      Array.from(this.host.nativeElement.parentElement?.children || [])
        .filter(sibling => sibling !== this.host.nativeElement)
        .forEach(sibling => this.fillWindowObserver.observe(sibling));
      this.chosenHeightPx = this.storedHeights()[this.heightStorageKey()] || 0;
      setTimeout(() => this.fitToWindow());
    }
  }

  ngOnInit(): void {
    if (this.filterable && this.filterStoredValue) {
      this.filterSubscription = this.activatedRoute.queryParams.subscribe(params => {
        const query = queryValueFrom(params, this.filterStoredValue, QUERY_TEXT) || "";
        if (query !== this.filterQuery) {
          this.filterQuery = query;
          this.applySort();
        }
      });
    }
  }

  protected measureOverflow(): void {
    const card = this.tableCard?.nativeElement;
    this.overflowingX = !!card && card.scrollWidth > card.clientWidth + 1;
  }

  ngOnDestroy(): void {
    this.overflowObserver?.disconnect();
    this.fillWindowObserver?.disconnect();
    this.filterSubscription?.unsubscribe();
  }

  @HostListener("window:resize")
  protected fitToWindow(): void {
    const card = this.tableCard?.nativeElement;
    if (this.fillWindow && card && card.getClientRects().length > 0) {
      const top = card.getBoundingClientRect().top + window.scrollY;
      const available = window.innerWidth < 768 ? 0 : Math.max(MINIMUM_TABLE_HEIGHT_PX, Math.floor(window.innerHeight - top - this.fillWindowGapPx));
      if (available !== this.fillWindowHeightPx) {
        this.fillWindowHeightPx = available;
      }
    }
  }
  filterable = false;

  @Input("filterable")
  set filterableValue(value: boolean) {
    this.filterable = coerceBooleanProperty(value);
  }
  @Input() filterQuery = "";
  @Input() filterStoredValue: StoredValue | null = null;
  private router = inject(Router);
  private activatedRoute = inject(ActivatedRoute);
  private filterSubscription: Subscription | null = null;
  @Input() filterPlaceholder = "Filter: type to search, or pick a column";
  protected filterOptions: TableTextFilterOption[] = [];
  protected filterHeadings: TableFilterHeading[] = [];
  @Output() filterChange = new EventEmitter<string>();
  @Input() defaultSortKey: string | null = null;
  @Input() defaultSortDirection: string = ASCENDING;
  @Input() emptyMessage: string = "No data to display";
  @Input() pageSize: number | null = null;
  @Input() trackBy: (index: number, row: any) => any = (index) => index;
  @Input() groupBy: ((row: any) => string) | null = null;
  @Input() collapsibleGroups = false;
  @Input() expandedWhen: (row: any) => boolean = () => false;
  @Input() selectedWhen: (row: any) => boolean = () => false;
  @Input() selectableWhen: (row: any) => boolean = () => true;
  @Input() reorderable = false;
  presorted = false;

  @Input("presorted")
  set presortedValue(value: boolean) {
    this.presorted = coerceBooleanProperty(value);
  }
  @Output() sortChange = new EventEmitter<SortableTableSortState>();
  @Output() rowSelect = new EventEmitter<any>();
  @Output() reorder = new EventEmitter<any[]>();

  @ContentChildren(SortableTableCellDirective) protected cellTemplates!: QueryList<SortableTableCellDirective>;
  @ContentChildren(SortableTableHeaderCellDirective) protected headerCellTemplates!: QueryList<SortableTableHeaderCellDirective>;
  @ContentChild(SortableTableGroupHeaderDirective) protected groupHeaderTemplate: SortableTableGroupHeaderDirective | null = null;
  @ContentChild(SortableTableExpandedRowDirective) protected expandedRowTemplate: SortableTableExpandedRowDirective | null = null;

  protected sortKey: string | null = null;
  protected sortDirection: string = ASCENDING;
  protected sortedRows: any[] = [];
  protected pageNumber = 1;
  protected groupedRows: SortableTableGroup[] = [];
  protected columnWidths: { [key: string]: string } = {};
  private readonly columnResize = {key: null as string | null, startX: 0, startWidth: 0, moved: false};

  protected readonly ASCENDING = ASCENDING;
  protected readonly DESCENDING = DESCENDING;
  protected readonly faChevronUp = faChevronUp;
  protected readonly faChevronDown = faChevronDown;
  protected readonly faChevronRight = faChevronRight;
  protected readonly faGrip = faGripVertical;

  get showDragHandle(): boolean {
    return this.reorderable && !this.groupBy;
  }

  get columnCount(): number {
    return this.columns.length + (this.showDragHandle ? 1 : 0);
  }
  protected collapsedGroupKeys = new Set<string>();

  protected toggleGroupCollapsed(key: string): void {
    if (this.collapsedGroupKeys.has(key)) {
      this.collapsedGroupKeys.delete(key);
    } else {
      this.collapsedGroupKeys.add(key);
    }
  }

  protected groupCollapsed(key: string): boolean {
    return this.collapsibleGroups && this.collapsedGroupKeys.has(key);
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes["defaultSortKey"] || changes["defaultSortDirection"]) {
      if (this.defaultSortKey) {
        this.sortKey = this.defaultSortKey;
      }
      if (this.defaultSortDirection) {
        this.sortDirection = this.defaultSortDirection;
      }
      this.applySort();
    } else if (changes["rows"] || changes["columns"] || changes["filterQuery"]) {
      this.applySort();
    }
  }

  ngAfterContentInit(): void {
    if (this.sortKey === null && this.defaultSortKey) {
      this.sortKey = this.defaultSortKey;
      this.sortDirection = this.defaultSortDirection;
    }
    this.applySort();
  }

  protected onReorder(event: CdkDragDrop<any[]>): void {
    if (this.reorderable && event.previousIndex !== event.currentIndex) {
      const next = [...this.sortedRows];
      moveItemInArray(next, event.previousIndex, event.currentIndex);
      this.reorder.emit(next);
    }
  }

  protected get resizableTableWidth(): string {
    const widths = this.columns.map(column => this.columnWidth(column) || "10rem");
    const dragWidth = this.showDragHandle ? ["3rem"] : [];
    return `max(100%, calc(${[...dragWidth, ...widths].join(" + ") || "0px"}))`;
  }

  protected columnWidth(column: SortableTableColumn): string | null {
    return this.columnWidths[column.key] || column.width || null;
  }

  protected columnMinWidth(column: SortableTableColumn): string | null {
    return this.columnWidths[column.key] || column.minWidth || column.width || null;
  }

  protected startColumnResize(event: PointerEvent, column: SortableTableColumn): void {
    event.preventDefault();
    event.stopPropagation();
    const header = (event.currentTarget as HTMLElement).closest("th") as HTMLElement;
    this.columnResize.key = column.key;
    this.columnResize.startX = event.clientX;
    this.columnResize.startWidth = header.getBoundingClientRect().width;
    this.columnResize.moved = false;
    window.addEventListener("pointermove", this.onColumnResizeMove);
    window.addEventListener("pointerup", this.onColumnResizeEnd);
  }

  private readonly onColumnResizeMove = (event: PointerEvent): void => {
    if (this.columnResize.key) {
      const nextWidth = Math.max(48, this.columnResize.startWidth + event.clientX - this.columnResize.startX);
      this.columnWidths = {...this.columnWidths, [this.columnResize.key]: `${nextWidth}px`};
      this.columnResize.moved = true;
    }
  };

  private readonly onColumnResizeEnd = (): void => {
    window.removeEventListener("pointermove", this.onColumnResizeMove);
    window.removeEventListener("pointerup", this.onColumnResizeEnd);
    this.columnResize.key = null;
  };

  protected toggleSort(sortKey: string): void {
    if (this.columnResize.moved) {
      this.columnResize.moved = false;
    } else if (this.sortKey === sortKey) {
      this.sortDirection = this.sortDirection === ASCENDING ? DESCENDING : ASCENDING;
      this.applySort();
      this.sortChange.emit({ key: this.sortKey, direction: this.sortDirection });
    } else {
      this.sortKey = sortKey;
      this.sortDirection = ASCENDING;
      this.applySort();
      this.sortChange.emit({ key: this.sortKey, direction: this.sortDirection });
    }
  }

  protected templateFor(key: string): TemplateRef<any> | null {
    const match = this.cellTemplates?.find(entry => entry.key === key);
    return match?.template ?? null;
  }

  protected headerTemplateFor(key: string): TemplateRef<any> | null {
    const match = this.headerCellTemplates?.find(entry => entry.key === key);
    return match?.template ?? null;
  }

  protected trackRow(index: number, row: any): any {
    return this.trackBy ? this.trackBy(index, row) : index;
  }

  protected selectable(row: any): boolean {
    return this.rowSelect.observed && this.selectableWhen(row);
  }

  protected selectRow(row: any): void {
    if (this.selectable(row)) {
      this.rowSelect.emit(row);
    }
  }

  protected selectRowFromKeyboard(event: Event, row: any): void {
    if (event.target === event.currentTarget) {
      this.selectRow(row);
    }
  }

  protected headerClassFor(column: SortableTableColumn): string {
    const parts: string[] = [];
    if (column.headerClass) parts.push(column.headerClass);
    if (column.align === SortableTableAlignment.CENTER) parts.push("text-center");
    if (column.align === SortableTableAlignment.RIGHT) parts.push("text-right");
    if (column.pinnedEnd) parts.push("pinned-end-column");
    if (this.freezeFirstColumn && this.columns[0]?.key === column.key) parts.push("frozen-column");
    return parts.join(" ");
  }

  protected cellClassFor(column: SortableTableColumn): string {
    const parts: string[] = [];
    if (column.cellClass) parts.push(column.cellClass);
    if (column.align === SortableTableAlignment.CENTER) parts.push("text-center");
    if (column.align === SortableTableAlignment.RIGHT) parts.push("text-right");
    if (this.freezeFirstColumn && this.columns[0]?.key === column.key) parts.push("frozen-column");
    if (column.pinnedEnd) parts.push("pinned-end-column");
    return parts.join(" ");
  }

  protected changeFilter(query: string): void {
    this.filterQuery = query;
    this.applySort();
    this.filterChange.emit(query);
    if (this.filterStoredValue) {
      void this.router.navigate([], {
        relativeTo: this.activatedRoute,
        queryParams: encodedQueryParams({[this.filterStoredValue]: query || null}, {[this.filterStoredValue]: QUERY_TEXT}),
        queryParamsHandling: "merge",
        replaceUrl: true
      });
    }
  }

  private filterColumns(): SortableTableColumn[] {
    return this.columns.filter(column => column.label || column.filterText);
  }

  private columnFilterText(column: SortableTableColumn, row: any): string {
    return String((column.filterText ? column.filterText(row) : column.cellGetter ? column.cellGetter(row) : get(row, column.sortKey || column.key)) ?? "");
  }

  private filterFields(row: any): TableTextFilterField[] {
    return this.filterColumns().map(column => ({
      names: [column.label, column.key, column.sortKey].filter(Boolean),
      text: this.columnFilterText(column, row)
    }));
  }

  private buildFilterOptions(rows: any[]): TableTextFilterOption[] {
    const columns = this.filterColumns().filter(column => column.label && column.filterSuggestions !== false);
    return tableTextFilterOptions(rows.map(row => columns.map(column => ({
      heading: column.label,
      values: column.filterValues ? column.filterValues(row) : [this.columnFilterText(column, row)],
      partial: !!column.filterValues
    }))));
  }

  private applySort(): void {
    const source = this.filterable ? filterRowsByText(this.rows || [], this.filterQuery, row => this.filterFields(row)) : this.rows || [];
    if (!this.sortKey || this.presorted) {
      this.sortedRows = [...source];
    } else {
      const prefix = this.sortDirection === DESCENDING ? "-" : "";
      this.sortedRows = [...source].sort(sortBy(`${prefix}${this.sortKey}`));
    }
    this.pageNumber = 1;
    this.groupedRows = this.applyGrouping(this.currentPageRows());
    if (this.filterable) {
      this.filterOptions = this.buildFilterOptions(this.rows || []);
      this.filterHeadings = this.filterColumns().filter(column => column.label).map(column => ({heading: column.label, suggestValues: column.filterSuggestions !== false}));
    }
  }

  protected pageChanged(event: PageChangedEvent): void {
    this.pageNumber = event.page;
    this.groupedRows = this.applyGrouping(this.currentPageRows());
  }

  private currentPageRows(): any[] {
    const startIndex = (this.pageNumber - 1) * (this.pageSize ?? 0);
    return this.pageSize ? this.sortedRows.slice(startIndex, startIndex + this.pageSize) : this.sortedRows;
  }

  private applyGrouping(rows: any[]): SortableTableGroup[] {
    const groupBy = this.groupBy;
    if (!groupBy) {
      return [{ key: "", rows }];
    }
    return rows.reduce((groups: SortableTableGroup[], row) => {
      const key = groupBy(row);
      const existing = groups.find(group => group.key === key);
      if (existing) {
        existing.rows.push(row);
      } else {
        groups.push({ key, rows: [row] });
      }
      return groups;
    }, []);
  }
}
