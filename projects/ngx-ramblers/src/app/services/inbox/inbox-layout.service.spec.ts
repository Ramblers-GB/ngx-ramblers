import { ElementRef } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { LoggerTestingModule } from "ngx-logger/testing";
import { InboxGroupingMode } from "../../models/inbox.model";
import { InboxLayoutService } from "./inbox-layout.service";

describe("inbox layout defaults", () => {
  beforeEach(() => TestBed.configureTestingModule({imports: [LoggerTestingModule], providers: [InboxLayoutService]}));
  afterEach(() => {
    window.localStorage.clear();
  });

  it("uses stacked compact conversations when nothing is stored", () => {
    const layout = TestBed.inject(InboxLayoutService);
    layout.restoreLayout();
    expect(layout.stackedLayout).toBe(true);
    expect(layout.compactList).toBe(true);
    expect(layout.groupingMode).toBe(InboxGroupingMode.CONVERSATIONS);
  });

  it("keeps an explicit side-by-side choice", () => {
    window.localStorage.setItem("inbox-layout", "side-by-side");
    window.localStorage.setItem("inbox-list-density", "comfortable");
    const layout = TestBed.inject(InboxLayoutService);
    layout.restoreLayout();
    expect(layout.stackedLayout).toBe(false);
    expect(layout.compactList).toBe(false);
  });
});

describe("inbox responsive layout", () => {
  beforeEach(() => TestBed.configureTestingModule({imports: [LoggerTestingModule], providers: [InboxLayoutService]}));
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each([
    {width: 1366, height: 550, touch: false, mobile: false},
    {width: 1024, height: 540, touch: false, mobile: false},
    {width: 390, height: 844, touch: true, mobile: true},
    {width: 844, height: 390, touch: true, mobile: true},
    {width: 1024, height: 768, touch: true, mobile: false}
  ])("uses the correct layout for $width × $height with touch=$touch", ({width, height, touch, mobile}) => {
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(width);
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(height);
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({matches: touch} as MediaQueryList));
    const layout = TestBed.inject(InboxLayoutService);
    layout.updateMobile();
    expect(layout.mobile).toBe(mobile);
  });
});

describe("inbox list size", () => {
  beforeEach(() => TestBed.configureTestingModule({imports: [LoggerTestingModule], providers: [InboxLayoutService]}));
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  function layoutWithSpace(height: number): InboxLayoutService {
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(900);
    vi.spyOn(window, "requestAnimationFrame").mockImplementation(callback => {
      callback(0);
      return 0;
    });
    const element = document.createElement("div");
    vi.spyOn(element, "getBoundingClientRect").mockReturnValue({top: 100, height, width: 1000} as DOMRect);
    const layout = TestBed.inject(InboxLayoutService);
    layout.restoreLayout();
    layout.attachLayout(new ElementRef(element));
    layout.attachShell(new ElementRef(element));
    layout.fitShellToWindow();
    return layout;
  }

  it("keeps room for the conversation when a saved list height is taller than the inbox", () => {
    window.localStorage.setItem("inbox-list-size-stacked", "620");
    const layout = layoutWithSpace(500);
    expect(layout.listSize).toBe(292);
    expect(layout.maxListSize).toBe(292);
  });

  it("keeps a saved list height that fits", () => {
    window.localStorage.setItem("inbox-list-size-stacked", "250");
    const layout = layoutWithSpace(500);
    expect(layout.listSize).toBe(250);
  });

  it("never shrinks the list below its minimum on a very short screen", () => {
    window.localStorage.setItem("inbox-list-size-stacked", "620");
    const layout = layoutWithSpace(250);
    expect(layout.listSize).toBe(layout.minListSize);
  });
});
