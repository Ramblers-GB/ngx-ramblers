import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { LoggerTestingModule } from "ngx-logger/testing";
import { describe, expect, it, vi } from "vitest";
import { CommitteeMailboxKind } from "../../models/committee.model";
import { CommitteeConfigService } from "../../services/committee/commitee-config.service";
import { MemberLoginService } from "../../services/member/member-login.service";
import { NotifierService } from "../../services/notifier.service";
import { CommitteeRoleMailboxesComponent } from "./committee-role-mailboxes";

describe("CommitteeRoleMailboxesComponent", () => {
  const automatic = {email: "paths-officer@example.org", kind: CommitteeMailboxKind.DEFAULT_SENDER, generated: true};
  const added = {email: "paths@example.org", kind: CommitteeMailboxKind.EXTRA, generated: false};

  const rendered = (addresses: typeof automatic[]) => {
    TestBed.configureTestingModule({
      imports: [CommitteeRoleMailboxesComponent, LoggerTestingModule],
      providers: [
        provideRouter([]),
        {provide: CommitteeConfigService, useValue: {}},
        {provide: MemberLoginService, useValue: {allowMemberAdminEdits: () => true}},
        {provide: NotifierService, useValue: {createAlertInstance: () => ({error: vi.fn(), success: vi.fn()})}}
      ]
    });
    const fixture = TestBed.createComponent(CommitteeRoleMailboxesComponent);
    const removed: string[] = [];
    fixture.componentInstance.addressRemove.subscribe(address => removed.push(address));
    fixture.componentRef.setInput("groups", [{roleType: "paths-officer", roleDescription: "Paths Officer", fullName: null, addresses}]);
    fixture.componentRef.setInput("allowRemove", true);
    fixture.detectChanges();
    const press = (selector: string) => {
      fixture.nativeElement.querySelector(selector).click();
      fixture.changeDetectorRef.detectChanges();
    };
    return {fixture, removed, press};
  };

  it("deletes an automatic address after asking for confirmation", () => {
    const {fixture, removed, press} = rendered([automatic, added]);
    press("[aria-label='Delete paths-officer@example.org']");
    expect(fixture.nativeElement.querySelector(".alert-warning").textContent).toContain("Delete paths-officer@example.org?");
    expect(removed).toEqual([]);
    press(".alert-warning .btn-danger");
    expect(removed).toEqual(["paths-officer@example.org"]);
  });

  it("asks for another address before the only one can be deleted", () => {
    const {fixture, press} = rendered([automatic]);
    press("[aria-label='Delete paths-officer@example.org']");
    expect(fixture.nativeElement.querySelector(".alert-warning").textContent).toContain("This is the role's only address");
    expect(fixture.nativeElement.querySelector(".alert-warning .btn-danger")).toBeNull();
  });
});
