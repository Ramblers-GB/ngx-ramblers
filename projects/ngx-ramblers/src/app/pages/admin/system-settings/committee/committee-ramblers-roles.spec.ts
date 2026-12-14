import { ComponentFixture, TestBed } from "@angular/core/testing";
import { of } from "rxjs";
import { beforeEach, describe, expect, it } from "vitest";
import { CommitteeRamblersRolesComponent } from "./committee-ramblers-roles";
import { CommitteeMember, RoleType } from "../../../../models/committee.model";
import { Member } from "../../../../models/member.model";
import { DateUtilsService } from "../../../../services/date-utils.service";
import { LoggerFactory } from "../../../../services/logger-factory.service";
import { MemberService } from "../../../../services/member/member.service";
import { SalesforceConfigService } from "../../../../services/salesforce/salesforce-config.service";
import { StringUtilsService } from "../../../../services/string-utils.service";
import { SystemConfigService } from "../../../../services/system/system-config.service";

const members = [{id: "one", firstName: "Alex", lastName: "Reed", ramblersVolunteerRoles: [{roleName: "Group Treasurer"}]}] as unknown as Member[];
const roles = [{type: "secretary", description: "Secretary", fullName: "Blair Lane", memberId: "two", roleType: RoleType.COMMITTEE_MEMBER}] as CommitteeMember[];

describe("CommitteeRamblersRolesComponent", () => {
  let fixture: ComponentFixture<CommitteeRamblersRolesComponent>;

  const buttonLabels = () => Array.from(fixture.nativeElement.querySelectorAll("button") as NodeListOf<HTMLButtonElement>).map(button => button.textContent.trim());

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [CommitteeRamblersRolesComponent],
      providers: [
        {provide: DateUtilsService, useValue: {displayDateAndTime: () => "today"}},
        {provide: LoggerFactory, useValue: {createLogger: () => ({info: () => null, error: () => null})}},
        {provide: MemberService, useValue: {all: async () => members}},
        {provide: SalesforceConfigService, useValue: {refresh: async () => ({lastSyncedAt: 1})}},
        {provide: StringUtilsService, useValue: {pluraliseWithCount: (count: number, text: string) => `${count} ${text}`}},
        {provide: SystemConfigService, useValue: {events: () => of(null)}}
      ]
    });
    fixture = TestBed.createComponent(CommitteeRamblersRolesComponent);
    fixture.componentRef.setInput("roles", roles);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise(resolve => setTimeout(resolve));
    fixture.componentRef.setInput("roles", [...roles]);
    fixture.detectChanges();
  });

  it("offers to hide the suggestions while they are showing", () => {
    const emitted: boolean[] = [];
    fixture.componentInstance.suggestionsHiddenChange.subscribe(hidden => emitted.push(hidden));
    expect(buttonLabels()).toEqual(["Hide suggestions", "Accept all"]);
    fixture.nativeElement.querySelector("button").click();
    expect(emitted).toEqual([true]);
  });

  it("reports the vacant roles nobody is listed for", async () => {
    const emitted: string[][] = [];
    fixture.componentInstance.vacantRoleTypesNotListedChange.subscribe(roleTypes => emitted.push(roleTypes));
    fixture.componentRef.setInput("roles", [...roles, {type: "chair", description: "Chair", vacant: true, roleType: RoleType.COMMITTEE_MEMBER}]);
    fixture.detectChanges();
    await Promise.resolve();
    expect(emitted).toEqual([["chair"]]);
  });

  it("still offers to hide the notes about vacant roles once no suggestions are left", () => {
    fixture.componentRef.setInput("rejections", [{}]);
    fixture.detectChanges();
    Object.assign(fixture.componentInstance, {changes: [], notListed: ["chair"]});
    fixture.componentRef.changeDetectorRef.detectChanges();
    expect(buttonLabels()).toEqual(["Hide suggestions", "Restore rejected"]);
    expect(fixture.nativeElement.textContent).toContain("No suggestions left from the Ramblers roles");
  });

  it("only offers to show them again while they are hidden, so none can be accepted unseen", () => {
    fixture.componentRef.setInput("suggestionsHidden", true);
    fixture.detectChanges();
    expect(buttonLabels()).toEqual(["Show suggestions"]);
    expect(fixture.nativeElement.textContent).toContain("the list below shows only your committee settings");
  });
});
