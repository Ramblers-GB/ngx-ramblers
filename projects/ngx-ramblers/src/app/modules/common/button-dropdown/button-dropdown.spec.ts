import { ElementRef, Injector, runInInjectionContext } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideNoopAnimations } from "@angular/platform-browser/animations";
import { provideRouter } from "@angular/router";
import { describe, expect, it, vi } from "vitest";
import { faFolderOpen, faPaperPlane } from "@fortawesome/free-solid-svg-icons";
import { ButtonDropdownComponent } from "./button-dropdown";
import { ButtonDropdownItem } from "../../../models/button-dropdown.model";

describe("app-button-dropdown", () => {
  it("hangs the menu from the trailing edge of the button without a per-screen override", () => {
    const instance = runInInjectionContext(Injector.create({providers: [{provide: ElementRef, useValue: new ElementRef(document.createElement("div"))}]}), () => new ButtonDropdownComponent());
    expect(instance["menuEnd"]).toBe(true);
  });

  it("emits the chosen item id", () => {
    const instance: any = Object.create(ButtonDropdownComponent.prototype);
    instance.disabled = false;
    instance.itemSelect = {emit: vi.fn()};
    const sent: ButtonDropdownItem = {id: "sent", label: "Sent (54)", icon: faPaperPlane};
    instance.choose(sent);
    expect(instance.itemSelect.emit).toHaveBeenCalledWith("sent");
    instance.choose({id: "drafts", label: "Drafts (0)", icon: faFolderOpen, disabled: true});
    expect(instance.itemSelect.emit).toHaveBeenCalledTimes(1);
  });

  it("emits the default item from the main button", () => {
    const instance: any = Object.create(ButtonDropdownComponent.prototype);
    instance.disabled = false;
    instance.defaultItemId = "save-and-exit";
    instance.items = [
      {id: "save-and-exit", label: "Save and exit"},
      {id: "cancel", label: "Exit without saving"}
    ];
    instance.itemSelect = {emit: vi.fn()};
    instance.chooseDefault();
    expect(instance.itemSelect.emit).toHaveBeenCalledWith("save-and-exit");
  });

  it("does not emit a default action when the control is disabled", () => {
    const instance: any = Object.create(ButtonDropdownComponent.prototype);
    instance.disabled = true;
    instance.defaultItemId = "save-and-exit";
    instance.items = [
      {id: "save-and-exit", label: "Save and exit"},
      {id: "cancel", label: "Exit without saving"}
    ];
    instance.itemSelect = {emit: vi.fn()};
    instance.chooseDefault();
    expect(instance.itemSelect.emit).not.toHaveBeenCalled();
  });

  it("stays open while levels are opened, and only an item's own button chooses it", async () => {
    TestBed.configureTestingModule({providers: [provideRouter([]), provideNoopAnimations()]});
    const fixture = TestBed.createComponent(ButtonDropdownComponent);
    const menu = () => document.querySelector<HTMLElement>("ul.dropdown-menu");
    const labels = () => Array.from(menu().querySelectorAll(".dropdown-item")).map(item => item.textContent.trim());
    const archive = {id: "archive", label: "Archive", depth: 0, expandable: true};
    const chosen: string[] = [];
    const opened: string[] = [];
    const settle = async () => {
      fixture.changeDetectorRef.detectChanges();
      await fixture.whenStable();
    };
    document.body.appendChild(fixture.nativeElement);
    fixture.componentInstance.itemSelect.subscribe(id => chosen.push(id));
    fixture.componentInstance.itemOpen.subscribe(id => {
      opened.push(id);
      fixture.componentRef.setInput("items", [{...archive, expanded: true}, {id: "year", label: "2026", depth: 1, action: {label: "Move here", icon: faFolderOpen}}]);
    });
    fixture.componentInstance.itemToggle.subscribe(() => fixture.componentRef.setInput("items", [{...archive, expanded: true}, {id: "year", label: "2026", depth: 1}]));
    fixture.componentRef.setInput("container", "body");
    fixture.componentRef.setInput("label", "1 selected");
    fixture.componentRef.setInput("items", [archive]);
    await settle();
    fixture.nativeElement.querySelector(".dropdown-toggle").click();
    await settle();
    expect(labels()).toEqual(["Archive"]);
    expect(parseInt(menu().style.maxHeight, 10)).toBeGreaterThan(0);
    menu().querySelector<HTMLElement>("[aria-label='Expand Archive']").click();
    await settle();
    expect(labels()).toEqual(["Archive", "2026"]);
    expect(menu().querySelector("[aria-label='Collapse Archive']").getAttribute("aria-expanded")).toBe("true");
    expect(chosen).toEqual([]);
    menu().querySelectorAll<HTMLElement>(".dropdown-item")[1].click();
    await settle();
    expect(opened).toEqual(["year"]);
    expect(chosen).toEqual([]);
    menu().querySelector<HTMLElement>("[aria-label='Move here: 2026']").click();
    await settle();
    expect(chosen).toEqual(["year"]);
    expect(menu()).toBeNull();
    fixture.destroy();
  });

  it("puts item tooltips on the side of the menu with more room", () => {
    const button = document.createElement("div");
    const instance = runInInjectionContext(Injector.create({providers: [{provide: ElementRef, useValue: new ElementRef(button)}]}), () => new ButtonDropdownComponent());
    const placementFor = (left: number, right: number): string => {
      vi.spyOn(button, "getBoundingClientRect").mockReturnValue({left, right, top: 0, bottom: 40} as DOMRect);
      instance["onMenuShown"]();
      return instance["itemTooltipPlacement"]({id: "publish", label: "Publish"});
    };
    expect(placementFor(20, 150)).toBe("right");
    expect(placementFor(window.innerWidth - 150, window.innerWidth - 20)).toBe("left");
    expect(instance["itemTooltipPlacement"]({id: "publish", label: "Publish", tooltipPlacement: "top"})).toBe("top");
  });

  it("leaves item tooltips out when the window has no room for one beside the menu", () => {
    const button = document.createElement("div");
    const instance = runInInjectionContext(Injector.create({providers: [{provide: ElementRef, useValue: new ElementRef(button)}]}), () => new ButtonDropdownComponent());
    const item = {id: "publish", label: "Publish", tooltip: "Opens the export page"};
    const tooltipIn = (width: number): string | null => {
      vi.spyOn(window, "innerWidth", "get").mockReturnValue(width);
      vi.spyOn(button, "getBoundingClientRect").mockReturnValue({left: 20, right: 150, top: 0, bottom: 40} as DOMRect);
      instance["onMenuShown"]();
      return instance["itemTooltip"](item);
    };
    expect(tooltipIn(420)).toBeNull();
    expect(tooltipIn(1400)).toBe("Opens the export page");
    vi.restoreAllMocks();
  });

  it("keeps the button as a menu toggle when no default is set", () => {
    const instance: any = Object.create(ButtonDropdownComponent.prototype);
    instance.disabled = false;
    instance.defaultItemId = null;
    instance.items = [
      {id: "lead", label: "lead"},
      {id: "edit", label: "edit"}
    ];
    instance.itemSelect = {emit: vi.fn()};
    instance.chooseDefault();
    expect(instance.hasDefaultAction()).toBe(false);
    expect(instance.itemSelect.emit).not.toHaveBeenCalled();
  });
});
