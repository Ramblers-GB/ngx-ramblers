import { TestBed } from "@angular/core/testing";
import { PapercutSettingsComponent } from "./papercut-settings";
import { defaultPapercutBackground } from "../../../functions/papercut";
import { BackgroundsOverlay } from "../../../models/content-text.model";

describe("PapercutSettingsComponent", () => {

  function settings(overlay: BackgroundsOverlay) {
    const fixture = TestBed.createComponent(PapercutSettingsComponent);
    fixture.componentRef.setInput("overlay", overlay);
    fixture.componentRef.setInput("id", "test");
    fixture.detectChanges();
    return fixture;
  }

  it("offers no colours or shapes while uploaded images are used", () => {
    expect(settings({}).nativeElement.querySelectorAll(".choice").length).toBe(0);
  });

  it("starts with readable text and can return to uploaded images", () => {
    const overlay: BackgroundsOverlay = {textColourClass: "colour-cloudy", titleColourClass: "colour-cloudy"};
    const component = settings(overlay).componentInstance;
    component.usePapercut(true);
    expect(overlay.papercut).toEqual(defaultPapercutBackground());
    expect(overlay.textColourClass).toBe("colour-granite");
    expect(overlay.titleColourClass).toBe("colour-granite");
    component.usePapercut(false);
    expect(overlay.papercut).toBeNull();
  });

  it("adds and removes a colour when it is clicked", () => {
    const overlay: BackgroundsOverlay = {papercut: {shapes: [], colourClasses: [], panelWidth: 50, photoPositions: []}};
    const fixture = settings(overlay);
    const mintcake: HTMLButtonElement = fixture.nativeElement.querySelector(".choice");
    mintcake.click();
    expect(overlay.papercut.colourClasses).toEqual(["colour-mintcake"]);
    mintcake.click();
    expect(overlay.papercut.colourClasses).toEqual([]);
  });
});
