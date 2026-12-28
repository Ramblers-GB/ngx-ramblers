import { TestBed } from "@angular/core/testing";
import { PapercutAdjusterComponent } from "./papercut-adjuster";
import { PAPERCUT_PANEL_WIDTH } from "../../models/papercut.model";
import { defaultPapercutBackground } from "../../functions/papercut";

describe("PapercutAdjusterComponent", () => {

  function adjuster(positioned = false) {
    const fixture = TestBed.createComponent(PapercutAdjusterComponent);
    fixture.componentRef.setInput("papercut", defaultPapercutBackground());
    fixture.componentRef.setInput("positioned", positioned);
    fixture.componentRef.setInput("photoCount", 3);
    fixture.componentRef.setInput("photoNumber", 1);
    fixture.detectChanges();
    return fixture;
  }

  it("changes the panel width from the keyboard", () => {
    const fixture = adjuster();
    fixture.nativeElement.querySelector(".panel-handle").dispatchEvent(new KeyboardEvent("keydown", {key: "ArrowRight"}));
    expect(fixture.componentInstance.papercut.panelWidth).toBe(PAPERCUT_PANEL_WIDTH.initial + 1);
  });

  it("offers automatic positioning only for a photo that was moved", () => {
    expect(adjuster().nativeElement.textContent).not.toContain("Automatic");
    const moved = adjuster(true);
    const focalPoint = vi.fn();
    moved.componentInstance.focalPointChange.subscribe(focalPoint);
    moved.nativeElement.querySelector(".photo-controls button").click();
    expect(focalPoint).toHaveBeenCalledWith(null);
  });
});
