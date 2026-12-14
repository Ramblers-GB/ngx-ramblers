import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { LoggerTestingModule } from "ngx-logger/testing";
import { describe, expect, it, vi } from "vitest";
import { SortableTableComponent } from "./sortable-table.component";
import { SortableTableCellDirective, SortableTableExpandedRowDirective } from "./sortable-table-cell.directive";
import { SortableTableColumn } from "./sortable-table.model";
import { ASCENDING } from "../../../models/table-filtering.model";

interface ExampleRow {
  name: string;
  fixed: boolean;
}

@Component({
  imports: [SortableTableComponent, SortableTableCellDirective, SortableTableExpandedRowDirective],
  template: `
    <app-sortable-table [columns]="columns" [rows]="rows" [presorted]="presorted" defaultSortKey="name"
                        [selectableWhen]="selectable" [selectedWhen]="selected" [expandedWhen]="selected"
                        (rowSelect)="chosen($event)" (sortChange)="sorted($event)">
      <ng-template appSortableTableCell="action" let-row><button type="button" class="row-action">Act on {{ row.name }}</button></ng-template>
      <ng-template appSortableTableExpandedRow let-row><p class="details">Details of {{ row.name }}</p></ng-template>
    </app-sortable-table>`
})
class ExampleTableHost {
  presorted = true;
  rows: ExampleRow[] = [{name: "Walks", fixed: false}, {name: "Chair", fixed: false}, {name: "Suggested", fixed: true}];
  columns: SortableTableColumn<ExampleRow>[] = [
    {key: "name", label: "Name", sortKey: "name", minWidth: "260px", cellGetter: row => row.name},
    {key: "action", label: "Action"}
  ];
  selectable = (row: ExampleRow) => !row.fixed;
  selected = (row: ExampleRow) => row.name === "Chair";
  chosen = vi.fn();
  sorted = vi.fn();
}

describe("shared sortable table rows", () => {
  function table(presorted = true) {
    TestBed.configureTestingModule({imports: [ExampleTableHost, LoggerTestingModule], providers: [provideRouter([])]});
    const fixture = TestBed.createComponent(ExampleTableHost);
    fixture.componentInstance.presorted = presorted;
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    const dataRows = () => Array.from(element.querySelectorAll<HTMLElement>("tbody tr:not(.sortable-table-expanded-row)"));
    const names = () => dataRows().map(row => row.querySelector("td").textContent.trim());
    return {fixture, element, dataRows, names};
  }

  it("keeps the given order when the rows are already sorted, and still reports a sort change", () => {
    const {fixture, element, names} = table();
    expect(names()).toEqual(["Walks", "Chair", "Suggested"]);
    element.querySelector("th").click();
    fixture.detectChanges();
    expect(names()).toEqual(["Walks", "Chair", "Suggested"]);
    expect(fixture.componentInstance.sorted).toHaveBeenCalledWith({key: "name", direction: expect.not.stringMatching(ASCENDING)});
  });

  it("sorts the rows itself otherwise", () => {
    expect(table(false).names()).toEqual(["Chair", "Suggested", "Walks"]);
  });

  it("only selects rows that can be selected", () => {
    const {fixture, dataRows} = table();
    const [walks, , suggested] = dataRows();
    expect(walks.getAttribute("role")).toBe("button");
    expect(suggested.getAttribute("role")).toBeNull();
    expect(suggested.getAttribute("tabindex")).toBeNull();
    suggested.click();
    expect(fixture.componentInstance.chosen).not.toHaveBeenCalled();
    walks.click();
    expect(fixture.componentInstance.chosen).toHaveBeenCalledWith(fixture.componentInstance.rows[0]);
  });

  it("selects a focused row with Enter, but not when Enter is pressed on a button inside it", () => {
    const {fixture, dataRows} = table();
    const [walks] = dataRows();
    walks.querySelector(".row-action").dispatchEvent(new KeyboardEvent("keydown", {key: "Enter", bubbles: true}));
    expect(fixture.componentInstance.chosen).not.toHaveBeenCalled();
    walks.dispatchEvent(new KeyboardEvent("keydown", {key: "Enter", bubbles: true}));
    expect(fixture.componentInstance.chosen).toHaveBeenCalledTimes(1);
  });

  it("marks the selected row and shows its details beneath it", () => {
    const {dataRows, element} = table();
    const chair = dataRows()[1];
    expect(chair.classList).toContain("sortable-table-selected-row");
    expect(chair.nextElementSibling.textContent).toContain("Details of Chair");
    expect(element.querySelectorAll(".details")).toHaveLength(1);
  });

  it("gives a column a minimum width without fixing its width", () => {
    const heading = table().element.querySelector("th");
    expect(heading.style.minWidth).toBe("260px");
    expect(heading.style.width).toBe("");
  });
});
