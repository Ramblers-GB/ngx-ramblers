import { TestBed } from "@angular/core/testing";
import { CommitteeAddressModeComponent } from "./committee-address-mode";
import { RecipientAddressMode } from "../../../models/email-composer.model";

describe("CommitteeAddressModeComponent", () => {
  function render(mode: RecipientAddressMode) {
    TestBed.configureTestingModule({imports: [CommitteeAddressModeComponent]});
    const fixture = TestBed.createComponent(CommitteeAddressModeComponent);
    fixture.componentRef.setInput("mode", mode);
    fixture.componentRef.setInput("inputId", "alert-role-addresses");
    fixture.componentRef.setInput("help", "Alerts go to the role mailbox.");
    fixture.detectChanges();
    return fixture;
  }

  it("is ticked when committee role addresses are chosen and shows the help", () => {
    const fixture = render(RecipientAddressMode.COMMITTEE_ROLE);
    const checkbox: HTMLInputElement = fixture.nativeElement.querySelector("#alert-role-addresses");
    expect(checkbox.checked).toBe(true);
    expect(fixture.nativeElement.textContent).toContain("Alerts go to the role mailbox.");
  });

  it("reports personal addresses when unticked", () => {
    const fixture = render(RecipientAddressMode.COMMITTEE_ROLE);
    const emitted: RecipientAddressMode[] = [];
    fixture.componentInstance.modeChange.subscribe(mode => emitted.push(mode));
    const checkbox: HTMLInputElement = fixture.nativeElement.querySelector("#alert-role-addresses");
    checkbox.click();
    expect(emitted).toEqual([RecipientAddressMode.PERSONAL]);
  });
});
