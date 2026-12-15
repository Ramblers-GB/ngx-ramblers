import { Component, inject, OnDestroy, OnInit } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { NgxLoggerLevel } from "ngx-logger";
import { Subscription } from "rxjs";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faEdit, faTrash, faMapMarkerAlt, faPlus, faSearch, faSync, faMagic } from "@fortawesome/free-solid-svg-icons";
import { inferVenueTypeFromName, StoredVenue, StoredVenueRow, VenueType } from "../../../../models/event-venue.model";
import { Logger, LoggerFactory } from "../../../../services/logger-factory.service";
import { StoredVenueService } from "../../../../services/venue/stored-venue.service";
import { AlertInstance, NotifierService } from "../../../../services/notifier.service";
import { AlertTarget } from "../../../../models/alert-target.model";
import { WalksReferenceService } from "../../../../services/walks/walks-reference-data.service";
import { VenueIconPipe } from "../../../../pipes/venue-icon.pipe";
import { AddressQueryService } from "../../../../services/walks/address-query.service";
import { PageComponent } from "../../../../page/page.component";
import { ContentTextEditor } from "../../../../modules/common/tiptap-editor/content-text-editor";
import { TooltipDirective } from "ngx-bootstrap/tooltip";
import { TabDirective, TabsetComponent } from "ngx-bootstrap/tabs";
import { VenueTypeSelect } from "../../../walks/walk-venue/venue-type-select";
import { DateUtilsService } from "../../../../services/date-utils.service";
import { VenueEditorComponent } from "../../../walks/walk-venue/venue-editor";
import { SortableTableComponent } from "../../../../modules/common/sortable-table/sortable-table.component";
import { SortableTableCellDirective } from "../../../../modules/common/sortable-table/sortable-table-cell.directive";
import { SortableTableColumn } from "../../../../modules/common/sortable-table/sortable-table.model";

@Component({
  selector: "app-venue-settings",
  imports: [FormsModule, FontAwesomeModule, VenueIconPipe, PageComponent, VenueTypeSelect, TooltipDirective, ContentTextEditor, TabsetComponent, TabDirective, VenueEditorComponent, SortableTableComponent, SortableTableCellDirective],
  template: `
    <app-page autoTitle>
      <div class="row">
        <div class="col-sm-12">
          <tabset class="custom-tabset">
            <tab heading="Venue Management" [active]="true">
              <div class="img-thumbnail thumbnail-admin-edit">
                <app-content-text-editor standalone allowHide category="admin" name="venue-settings-help"/>
                <div class="d-flex justify-content-between align-items-center mb-3">
                  <div class="text-muted small">{{ statusMessage }}</div>
                  <div class="d-flex gap-2">
                    <button class="btn btn-primary btn-sm" (click)="refreshVenues()" tooltip="Refresh venue list">
                      <fa-icon [icon]="faSync" class="me-1"></fa-icon>Refresh
                    </button>
                    <button class="btn btn-warning btn-sm" (click)="redetectTypes()" [disabled]="processing" tooltip="Re-detect venue types from names">
                      <fa-icon [icon]="faMagic" class="me-1"></fa-icon>Re-detect Types
                    </button>
                    <button class="btn btn-info btn-sm" (click)="geocodeAll()" [disabled]="processing" tooltip="Geocode all venues missing coordinates">
                      <fa-icon [icon]="faMapMarkerAlt" class="me-1"></fa-icon>Geocode All
                    </button>
                    <button class="btn btn-success btn-sm" (click)="addVenue()" tooltip="Add new venue">
                      <fa-icon [icon]="faPlus" class="me-1"></fa-icon>Add Venue
                    </button>
                  </div>
                </div>
                @if (pendingDeleteVenue) {
                  <div class="alert alert-warning d-flex align-items-center justify-content-between py-2 mb-3">
                    <span>Delete venue <strong>"{{ pendingDeleteVenue.name }}"</strong>?</span>
                    <div class="btn-group btn-group-sm">
                      <button type="button" class="btn btn-danger" (click)="executeDeleteVenue()">Delete</button>
                      <button type="button" class="btn btn-outline-secondary" (click)="cancelDeleteVenue()">Cancel</button>
                    </div>
                  </div>
                }
                @if (editingVenue) {
                  <div class="mb-3">
                    <app-venue-editor
                      [venue]="editingVenue"
                      [heading]="editingVenue.id ? 'Edit venue' : 'Add new venue'"
                      [showActions]="true"
                      [showCoordinates]="true"
                      [saveButtonText]="editingVenue.id ? 'Save' : 'Create'"
                      [notify]="notify"
                      (save)="onEditorSave($event)"
                      (cancel)="cancelEdit()"/>
                  </div>
                }
                <div class="row mb-3">
                  <div class="col-sm-4">
                    <label class="form-label">Search</label>
                    <div class="input-group">
                      <span class="input-group-text"><fa-icon [icon]="faSearch"></fa-icon></span>
                      <input type="text" class="form-control" [ngModel]="searchTerm" (ngModelChange)="onSearchChange($event)" placeholder="Search venues...">
                    </div>
                  </div>
                  <div class="col-sm-4">
                    <label class="form-label">Filter by Type</label>
                    <app-venue-type-select
                      [value]="filterType"
                      (valueChange)="onFilterTypeChange($event)"
                      [clearable]="true"
                      placeholder="All types">
                    </app-venue-type-select>
                  </div>
                  <div class="col-sm-4">
                    <label class="form-label">Stats</label>
                    <div class="form-control-plaintext">
                      {{ filteredVenues.length }} venues ({{ venuesWithCoordinates }} with coordinates)
                    </div>
                  </div>
                </div>
                <app-sortable-table [columns]="columns" [rows]="venueRows" [maxHeight]="TABLE_MAX_HEIGHT"
                                    defaultSortKey="venue.name" [trackBy]="trackVenueRow"
                                    [selectedWhen]="rowSelected" emptyMessage="No venues">
                  <ng-template appSortableTableCell="type" let-row>
                    <fa-icon [icon]="row.venue.type | toVenueIcon" class="colour-mintcake"></fa-icon>
                  </ng-template>
                  <ng-template appSortableTableCell="usageCount" let-row>
                    <div class="text-center">
                      <span class="badge bg-primary">{{ row.venue.usageCount }}</span>
                    </div>
                  </ng-template>
                  <ng-template appSortableTableCell="createdAt" let-row>
                    <div class="text-center small">
                      @if (row.venue.createdAt) {
                        {{ dateUtils.displayDate(row.venue.createdAt) }}
                      }
                    </div>
                  </ng-template>
                  <ng-template appSortableTableCell="updatedAt" let-row>
                    <div class="text-center small">
                      @if (row.venue.updatedAt) {
                        {{ dateUtils.displayDate(row.venue.updatedAt) }}
                      }
                    </div>
                  </ng-template>
                  <ng-template appSortableTableCell="coords" let-row>
                    <div class="text-center">
                      @if (row.hasCoordinates) {
                        <span class="badge text-style-sunset" tooltip="{{row.venue.lat}}, {{row.venue.lon}}">Yes</span>
                      } @else {
                        <span class="badge bg-warning">No</span>
                      }
                    </div>
                  </ng-template>
                  <ng-template appSortableTableCell="actions" let-row>
                    <div class="btn-group btn-group-sm">
                      <button class="btn btn-outline-ramblers" (click)="editVenue(row.venue)" tooltip="Edit venue"
                              [disabled]="editingVenue">
                        <fa-icon [icon]="faEdit"></fa-icon>
                      </button>
                      <button class="btn btn-outline-ramblers" (click)="geocodeVenue(row.venue)"
                              [disabled]="!row.venue.postcode || geocoding === row.venue.id || editingVenue"
                              tooltip="Get coordinates from postcode">
                        <fa-icon [icon]="faMapMarkerAlt"></fa-icon>
                      </button>
                      <button class="btn btn-outline-ramblers" (click)="confirmDeleteVenue(row.venue)"
                              [disabled]="editingVenue || pendingDeleteVenue"
                              tooltip="Delete venue">
                        <fa-icon [icon]="faTrash"></fa-icon>
                      </button>
                    </div>
                  </ng-template>
                </app-sortable-table>
              </div>
            </tab>
          </tabset>
        </div>
      </div>
    </app-page>
  `
})
export class VenueSettingsComponent implements OnInit, OnDestroy {
  private logger: Logger = inject(LoggerFactory).createLogger("VenueSettingsComponent", NgxLoggerLevel.ERROR);
  private storedVenueService = inject(StoredVenueService);
  private walksReferenceService = inject(WalksReferenceService);
  private addressQueryService = inject(AddressQueryService);
  private notifierService = inject(NotifierService);
  protected dateUtils = inject(DateUtilsService);
  private subscriptions: Subscription[] = [];

  venues: StoredVenue[] = [];
  venueTypes: VenueType[];
  editingVenue: StoredVenue | null = null;
  pendingDeleteVenue: StoredVenue | null = null;
  searchTerm = "";
  filterType: VenueType | null = null;
  geocoding: string | null = null;
  processing = false;
  statusMessage = "";
  notify: AlertInstance;
  notifyTarget: AlertTarget = {};

  faEdit = faEdit;
  faTrash = faTrash;
  faMapMarkerAlt = faMapMarkerAlt;
  faPlus = faPlus;
  faSearch = faSearch;
  faSync = faSync;
  faMagic = faMagic;
  filteredVenues: StoredVenue[] = [];
  venueRows: StoredVenueRow[] = [];
  protected readonly TABLE_MAX_HEIGHT = "calc(100vh - 520px)";
  protected readonly trackVenueRow = (_index: number, row: StoredVenueRow) => row.venue.id;
  protected readonly rowSelected = (row: StoredVenueRow) => this.editingVenue?.id === row.venue.id || this.pendingDeleteVenue?.id === row.venue.id;
  protected readonly columns: SortableTableColumn<StoredVenueRow>[] = [
    {key: "type", label: "Type", sortKey: "venue.type", width: "40px"},
    {key: "name", label: "Name", sortKey: "venue.name", cellGetter: row => row.venue.name},
    {key: "address1", label: "Address", sortKey: "venue.address1", cellGetter: row => row.venue.address1},
    {key: "postcode", label: "Postcode", sortKey: "venue.postcode", cellGetter: row => row.venue.postcode},
    {key: "usageCount", label: "Uses", sortKey: "venue.usageCount", width: "80px"},
    {key: "createdAt", label: "Created", sortKey: "venue.createdAt", width: "100px"},
    {key: "updatedAt", label: "Updated", sortKey: "venue.updatedAt", width: "100px"},
    {key: "coords", label: "Coords", sortKey: "hasCoordinates", width: "80px"},
    {key: "actions", label: "Actions", width: "120px"}
  ];

  ngOnInit() {
    this.notify = this.notifierService.createAlertInstance(this.notifyTarget);
    this.venueTypes = this.walksReferenceService.venueTypes();
    this.refreshVenues();
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach(sub => sub.unsubscribe());
  }

  async refreshVenues() {
    this.logger.info("refreshVenues");
    try {
      this.venues = await this.storedVenueService.all();
      this.refreshRows();
      this.logger.info("Loaded", this.venues.length, "venues");
    } catch (error) {
      this.logger.error("Error loading venues:", error);
    }
  }

  onSearchChange(searchTerm: string) {
    this.searchTerm = searchTerm;
    this.refreshRows();
  }

  onFilterTypeChange(filterType: VenueType | null) {
    this.filterType = filterType;
    this.refreshRows();
  }

  private refreshRows() {
    this.filteredVenues = this.venues.filter(venue => {
      const matchesSearch = !this.searchTerm ||
        venue.name?.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
        venue.address1?.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
        venue.postcode?.toLowerCase().includes(this.searchTerm.toLowerCase());
      const matchesType = !this.filterType || venue.type === this.filterType.type;
      return matchesSearch && matchesType;
    });
    this.venueRows = this.filteredVenues.map(venue => ({venue, hasCoordinates: !!(venue.lat && venue.lon)}));
  }

  get venuesWithCoordinates(): number {
    return this.venues.filter(v => v.lat && v.lon).length;
  }

  editVenue(venue: StoredVenue) {
    this.editingVenue = {...venue};
  }

  cancelEdit() {
    this.editingVenue = null;
  }

  async onEditorSave(venue: Partial<StoredVenue>) {
    this.logger.info("onEditorSave:", venue);
    try {
      if (venue.id) {
        await this.storedVenueService.update(venue as StoredVenue);
        this.statusMessage = `Venue "${venue.name}" updated`;
      } else {
        await this.storedVenueService.create(venue as StoredVenue);
        this.statusMessage = `Venue "${venue.name}" created`;
      }
      await this.refreshVenues();
      this.editingVenue = null;
    } catch (error) {
      this.logger.error("Error saving venue:", error);
      this.statusMessage = `Error saving venue: ${error}`;
    }
  }

  confirmDeleteVenue(venue: StoredVenue) {
    this.pendingDeleteVenue = venue;
  }

  cancelDeleteVenue() {
    this.pendingDeleteVenue = null;
  }

  async executeDeleteVenue() {
    if (this.pendingDeleteVenue) {
      const venue = this.pendingDeleteVenue;
      this.pendingDeleteVenue = null;
      try {
        await this.storedVenueService.delete(venue);
        this.statusMessage = `Venue "${venue.name}" deleted`;
        await this.refreshVenues();
      } catch (error) {
        this.logger.error("Error deleting venue:", error);
      }
    }
  }

  async geocodeVenue(venue: StoredVenue) {
    if (!venue.postcode) return;
    this.geocoding = venue.id;
    try {
      const gridReference = await this.addressQueryService.gridReferenceLookup(venue.postcode);
      if (gridReference?.latlng?.lat && gridReference?.latlng?.lng) {
        await this.storedVenueService.updateCoordinates(venue.id, gridReference.latlng.lat, gridReference.latlng.lng);
        await this.refreshVenues();
        this.logger.info("Geocoded venue:", venue.name, "to", gridReference.latlng.lat, gridReference.latlng.lng);
      }
    } catch (error) {
      this.logger.error("Error geocoding venue:", error);
    } finally {
      this.geocoding = null;
    }
  }

  addVenue() {
    this.editingVenue = {
      name: "",
      address1: "",
      postcode: "",
      type: "other",
      usageCount: 0
    } as StoredVenue;
  }

  async redetectTypes() {
    this.processing = true;
    this.statusMessage = "Re-detecting venue types...";
    const venuesToUpdate = this.venues.filter(v => v.name);
    let updated = 0;
    for (const [i, venue] of venuesToUpdate.entries()) {
      const inferredType = inferVenueTypeFromName(venue.name);
      if (inferredType !== venue.type) {
        venue.type = inferredType;
        await this.storedVenueService.update(venue);
        updated++;
      }
      this.statusMessage = `Re-detecting types: ${i + 1}/${venuesToUpdate.length} (${updated} updated)`;
    }
    this.statusMessage = `Re-detected types: ${updated} venues updated`;
    this.logger.info(`Re-detected types for ${updated} venues`);
    await this.refreshVenues();
    this.processing = false;
  }

  async geocodeAll() {
    const venuesMissingCoords = this.venues.filter(v => v.postcode && (!v.lat || !v.lon));
    if (venuesMissingCoords.length === 0) {
      this.statusMessage = "All venues with postcodes already have coordinates";
      return;
    }
    this.processing = true;
    this.statusMessage = `Geocoding ${venuesMissingCoords.length} venues...`;
    let geocoded = 0;
    for (const [i, venue] of venuesMissingCoords.entries()) {
      try {
        const gridReference = await this.addressQueryService.gridReferenceLookup(venue.postcode);
        if (gridReference?.latlng?.lat && gridReference?.latlng?.lng) {
          await this.storedVenueService.updateCoordinates(venue.id, gridReference.latlng.lat, gridReference.latlng.lng);
          geocoded++;
        }
      } catch (error) {
        this.logger.error(`Error geocoding venue ${venue.name}:`, error);
      }
      this.statusMessage = `Geocoding: ${i + 1}/${venuesMissingCoords.length} (${geocoded} successful)`;
    }
    this.statusMessage = `Geocoding complete: ${geocoded}/${venuesMissingCoords.length} venues updated`;
    await this.refreshVenues();
    this.processing = false;
  }
}
