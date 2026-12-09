import { vi } from "vitest";
import { TestBed } from "@angular/core/testing";
import { ActivatedRoute, Params, provideRouter, Router } from "@angular/router";
import { BehaviorSubject } from "rxjs";
import { SectionToggle } from "./section-toggle";
import { StoredValue } from "../../models/ui-actions.model";

describe("SectionToggle", () => {
  const queryParams = new BehaviorSubject<Params>({});

  function created(params: Params) {
    queryParams.next(params);
    TestBed.configureTestingModule({
      imports: [SectionToggle],
      providers: [provideRouter([]), {provide: ActivatedRoute, useValue: {queryParams}}]
    });
    const router = TestBed.inject(Router);
    vi.spyOn(router, "navigate").mockResolvedValue(true);
    const fixture = TestBed.createComponent(SectionToggle);
    const component = fixture.componentInstance;
    component.queryParamKey = StoredValue.TAB;
    component.tabs = [{value: "Group Events", label: "Group Events"}, {value: "Walk Leaders", label: "Walk Leaders", aliases: ["leaders"]}];
    const selected: string[] = [];
    component.selectedTabChange.subscribe(value => selected.push(value));
    component.ngOnInit();
    return {component, router, selected};
  }

  it("writes the chosen tab as a kebab-case value", () => {
    const {component, router} = created({});
    component.selectTab("Walk Leaders");
    expect(router.navigate).toHaveBeenCalledWith([], {queryParams: {[StoredValue.TAB]: "walk-leaders"}, queryParamsHandling: "merge", replaceUrl: true});
  });

  it("reads a kebab-case value back to the tab it came from", () => {
    const {selected, router} = created({[StoredValue.TAB]: "group-events"});
    expect(selected).toEqual(["Group Events"]);
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it("selects a tab from an older alias and rewrites the address", () => {
    const {selected, router} = created({[StoredValue.TAB]: "leaders"});
    expect(selected).toEqual(["Walk Leaders"]);
    expect(router.navigate).toHaveBeenCalledWith([], {queryParams: {[StoredValue.TAB]: "walk-leaders"}, queryParamsHandling: "merge", replaceUrl: true});
  });
});
