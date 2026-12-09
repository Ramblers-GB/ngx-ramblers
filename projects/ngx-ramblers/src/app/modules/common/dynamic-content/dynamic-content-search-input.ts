import { Component, EventEmitter, inject, OnInit, Output } from "@angular/core";
import { ActivatedRoute } from "@angular/router";
import { FormsModule } from "@angular/forms";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faSearch } from "@fortawesome/free-solid-svg-icons";
import { PageContentColumn } from "../../../models/content-text.model";
import { StoredValue } from "../../../models/ui-actions.model";
import { UiActionsService } from "../../../services/ui-actions.service";
import { QUERY_TEXT, QueryParamSpecs, queryValueFrom } from "../../../functions/query-params";

const DYNAMIC_CONTENT_SEARCH_QUERY_SPECS: QueryParamSpecs = {
  [StoredValue.SEARCH]: QUERY_TEXT
};

@Component({
  selector: "app-dynamic-content-search-input",
  template: `
    <div class="row mb-3">
      <div class="col-12">
        <div class="input-group">
          <span class="input-group-text">
            <fa-icon [icon]="faSearch"></fa-icon>
          </span>
          <input type="text"
                 class="form-control"
                 placeholder="Search..."
                 [(ngModel)]="searchText"
                 (ngModelChange)="onSearchChange()">
        </div>
      </div>
    </div>
  `,
  imports: [FormsModule, FontAwesomeModule]
})
export class DynamicContentSearchInputComponent implements OnInit {

  private route = inject(ActivatedRoute);
  private ui = inject(UiActionsService);

  @Output() searchTextChange = new EventEmitter<string>();

  protected readonly faSearch = faSearch;
  searchText = "";
  private searchDebounce: any;

  ngOnInit() {
    const urlSearchValue = queryValueFrom(this.route.snapshot.queryParamMap, StoredValue.SEARCH, DYNAMIC_CONTENT_SEARCH_QUERY_SPECS[StoredValue.SEARCH]);
    if (urlSearchValue) {
      this.searchText = urlSearchValue;
      this.ui.saveValueFor(StoredValue.SEARCH, urlSearchValue);
    } else {
      this.searchText = "";
      this.ui.saveValueFor(StoredValue.SEARCH, "");
    }
    this.searchTextChange.emit(this.searchText);
  }

  onSearchChange() {
    if (this.searchDebounce) {
      clearTimeout(this.searchDebounce);
    }
    this.searchDebounce = setTimeout(() => {
      this.ui.saveValueFor(StoredValue.SEARCH, this.searchText || "");
      this.updateUrlParams();
      this.searchTextChange.emit(this.searchText);
    }, 300);
  }

  private updateUrlParams() {
    void this.ui.updateQueryValues({[StoredValue.SEARCH]: this.searchText?.trim() || null}, DYNAMIC_CONTENT_SEARCH_QUERY_SPECS);
  }
}

export function filterColumnsBySearchText(columns: PageContentColumn[], searchText: string): PageContentColumn[] {
  if (!searchText) {
    return columns || [];
  }
  const lower = searchText.toLowerCase();
  return (columns || []).filter(column =>
    column.title?.toLowerCase().includes(lower) ||
    column.contentText?.toLowerCase().includes(lower)
  );
}
