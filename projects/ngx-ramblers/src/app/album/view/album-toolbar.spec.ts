import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ALBUM_LAYOUT_CHOICES } from "../../models/album-toolbar.model";
import { AlbumView, GridLayoutMode } from "../../models/content-text.model";
import { AlbumToolbarComponent } from "./album-toolbar";

describe("AlbumToolbarComponent", () => {

  const buttons = (fixture: ComponentFixture<AlbumToolbarComponent>, selector: string): HTMLButtonElement[] =>
    Array.from(fixture.nativeElement.querySelectorAll(selector));

  const withText = (fixture: ComponentFixture<AlbumToolbarComponent>, selector: string, text: string): HTMLButtonElement =>
    buttons(fixture, selector).find(button => button.textContent.includes(text));

  const create = (inputs: Partial<AlbumToolbarComponent> = {}): ComponentFixture<AlbumToolbarComponent> => {
    const fixture = TestBed.createComponent(AlbumToolbarComponent);
    Object.entries({
      albumView: AlbumView.GRID,
      layoutMode: GridLayoutMode.BALANCED,
      columns: 2,
      gap: 0.25,
      showTitles: false,
      ...inputs
    }).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
    fixture.detectChanges();
    return fixture;
  };

  it("offers every album view and marks the current one", () => {
    const fixture = create({albumView: AlbumView.TIMELINE});
    expect(buttons(fixture, ".toolbar-views button")).toHaveLength(Object.values(AlbumView).length);
    expect(buttons(fixture, ".toolbar-views .active").map(button => button.textContent.trim())).toEqual(["Timeline"]);
  });

  it("asks for the view that was clicked", () => {
    const fixture = create();
    const requested: AlbumView[] = [];
    fixture.componentInstance.albumViewChange.subscribe(view => requested.push(view));
    withText(fixture, ".toolbar-views button", "Gallery").click();
    expect(requested).toEqual([AlbumView.GALLERY]);
  });

  it("keeps the layout options closed until they are asked for", () => {
    const fixture = create();
    expect(fixture.nativeElement.querySelector(".toolbar-options")).toBeNull();
    withText(fixture, "button", "Layout options").click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector(".toolbar-options")).not.toBeNull();
  });

  it("only offers layout options for the grid", () => {
    const fixture = create({albumView: AlbumView.CAROUSEL, optionsOpen: true});
    expect(withText(fixture, "button", "Layout options")).toBeUndefined();
    expect(fixture.nativeElement.querySelector(".toolbar-options")).toBeNull();
  });

  it("offers every grid layout and asks for the one that was clicked", () => {
    const fixture = create({optionsOpen: true});
    const requested: GridLayoutMode[] = [];
    fixture.componentInstance.layoutModeChange.subscribe(mode => requested.push(mode));
    expect(ALBUM_LAYOUT_CHOICES.map(choice => choice.mode).sort()).toEqual(Object.values(GridLayoutMode).sort());
    withText(fixture, ".layout-choice", "Masonry").click();
    expect(requested).toEqual([GridLayoutMode.MASONRY]);
  });

  it("changes photos across, spacing and titles", () => {
    const fixture = create({optionsOpen: true});
    const changes: (number | boolean)[] = [];
    fixture.componentInstance.columnsChange.subscribe(value => changes.push(value));
    fixture.componentInstance.gapChange.subscribe(value => changes.push(value));
    fixture.componentInstance.showTitlesChange.subscribe(value => changes.push(value));
    fixture.nativeElement.querySelector("[aria-label='Increase photos across']").click();
    fixture.nativeElement.querySelector("[aria-label='Increase spacing']").click();
    withText(fixture, ".option-titles button", "Show").click();
    expect(changes).toEqual([3, 0.5, true]);
  });
});
