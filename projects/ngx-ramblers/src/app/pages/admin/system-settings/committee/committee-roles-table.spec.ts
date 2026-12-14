import { NO_ERRORS_SCHEMA } from "@angular/core";
import { provideHttpClient } from "@angular/common/http";
import { provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { provideNoopAnimations } from "@angular/platform-browser/animations";
import { provideRouter, Router } from "@angular/router";
import { LoggerTestingModule } from "ngx-logger/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CommitteeConfig, CommitteeMember, CommitteeRoleChange, CommitteeRoleChangeKind, RoleType } from "../../../../models/committee.model";
import { Member } from "../../../../models/member.model";
import { StoredValue } from "../../../../models/ui-actions.model";
import { PageComponent } from "../../../../page/page.component";
import { CloudflareEmailRoutingService } from "../../../../services/cloudflare/cloudflare-email-routing.service";
import { CommitteeQueryService } from "../../../../services/committee/committee-query.service";
import { MailMessagingService } from "../../../../services/mail/mail-messaging.service";
import { CommitteeMemberEditor } from "./committee-member";
import { CommitteeRamblersRolesComponent } from "./committee-ramblers-roles";
import { CommitteeSettingsComponent } from "./committee-settings";
import { CommitteeUnassignedRolesComponent } from "./committee-unassigned-roles";
import { EmailRoutingLogComponent } from "./email-routing-log";
import { ContentTextEditor } from "../../../../modules/common/tiptap-editor/content-text-editor";

const LONG_ADDRESS = "a.very.long.committee.role.address.that.does.not.fit@group.example.org.uk";

function role(type: string, fullName: string, extra: Partial<CommitteeMember> = {}): CommitteeMember {
  return {type, fullName, description: `${type} description`, email: `${type}@group.example.org.uk`, memberId: `${type}-member`, nameAndDescription: fullName, roleType: RoleType.COMMITTEE_MEMBER, ...extra};
}

describe("committee roles table", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  function page(forwardingAvailable = false) {
    vi.spyOn(CommitteeSettingsComponent.prototype, "ngOnInit").mockImplementation(() => null);
    const heavyComponents = [PageComponent, CommitteeMemberEditor, CommitteeRamblersRolesComponent, CommitteeUnassignedRolesComponent, EmailRoutingLogComponent, ContentTextEditor];
    TestBed.configureTestingModule({
      imports: [CommitteeSettingsComponent, LoggerTestingModule],
      providers: [provideHttpClient(), provideHttpClientTesting(), {provide: MailMessagingService, useValue: {brevoAccountConfigured: () => false}}, {provide: CommitteeQueryService, useValue: {committeeMembers: []}}, provideRouter([]), provideNoopAnimations()]
    }).overrideComponent(CommitteeSettingsComponent, {remove: {imports: heavyComponents}, add: {schemas: [NO_ERRORS_SCHEMA]}});
    vi.spyOn(TestBed.inject(CloudflareEmailRoutingService), "emailForwardingAvailable").mockReturnValue(forwardingAvailable);
    const navigate = vi.spyOn(TestBed.inject(Router), "navigate").mockResolvedValue(true);
    const fixture = TestBed.createComponent(CommitteeSettingsComponent);
    const component = fixture.componentInstance;
    component.committeeConfig = {
      roles: [role("walks", "Morgan Hill"), role("chair", "alex Reed", {email: LONG_ADDRESS}), role("secretary", "Blake Lane", {vacant: true}), role("social", null)],
      fileTypes: [], contactUs: {}, expenses: {costPerMile: 0}
    } as unknown as CommitteeConfig;
    const refresh = () => {
      fixture.changeDetectorRef.markForCheck();
      fixture.detectChanges();
    };
    refresh();
    const element: HTMLElement = fixture.nativeElement;
    const table = () => element.querySelector<HTMLElement>("app-sortable-table");
    const rows = () => Array.from(table().querySelectorAll<HTMLElement>("tbody tr:not(.sortable-table-expanded-row)"));
    const names = () => rows().map(row => row.querySelector("td").textContent.trim());
    const heading = (label: string) => Array.from(table().querySelectorAll("th")).find(item => item.textContent.includes(label));
    const button = (label: string) => Array.from(table().querySelectorAll("button")).find(item => item.textContent.trim() === label);
    return {component, refresh, table, rows, names, heading, button, navigate};
  }

  function suggestWarden(component: CommitteeSettingsComponent) {
    component.ramblersChanges = [{
      kind: CommitteeRoleChangeKind.CREATE, ramblersRole: "Footpaths", ramblersRoleNames: ["Footpaths"], roleType: null,
      description: "Aardvark Warden", memberId: "warden", memberName: "Aaron Field", previousHolder: null
    } as CommitteeRoleChange];
  }

  it("sorts names without regard to case, keeps unnamed roles last and records the sort in the address", () => {
    const {names, heading, refresh, navigate} = page();
    expect(names()).toEqual(["alex Reed", "Blake Lane", "Morgan Hill", "—"]);
    heading("Name").click();
    refresh();
    expect(names()).toEqual(["Morgan Hill", "Blake Lane", "alex Reed", "—"]);
    expect(navigate.mock.lastCall[1].queryParams).toMatchObject({[StoredValue.SORT]: "full-name", [StoredValue.SORT_ORDER]: "desc"});
  });

  it("keeps suggested roles at the end whichever way the table is sorted, and never opens them for editing", () => {
    const {component, refresh, names, heading, rows, table} = page();
    suggestWarden(component);
    refresh();
    expect(names().at(-1)).toBe("Aaron Field");
    heading("Description").click();
    refresh();
    expect(names().at(-1)).toBe("Aaron Field");
    expect(table().textContent).toContain("From Ramblers:");
    rows().at(-1).click();
    expect(component.editingRoleDraft).toBeNull();
  });

  it("opens the role that was clicked for editing", () => {
    const {component, rows, refresh} = page();
    rows()[1].click();
    refresh();
    expect(component.editingRoleOriginal).toBe(component.committeeConfig.roles[2]);
  });

  it("asks beneath the role before deleting it, and deletes only that one", () => {
    const {component, rows, refresh, button, names} = page();
    rows()[1].querySelector<HTMLElement>(".role-delete-button").click();
    refresh();
    expect(component.editingRoleDraft).toBeNull();
    expect(rows()[1].classList).toContain("sortable-table-selected-row");
    expect(rows()[1].nextElementSibling.textContent).toContain("Delete secretary description (Blake Lane)?");
    button("Delete").click();
    refresh();
    expect(names()).toEqual(["alex Reed", "Morgan Hill", "—"]);
  });

  it("shows every message for a role together beneath it", () => {
    const {component, rows, refresh} = page();
    const chair = component.committeeConfig.roles[1];
    component.members = [{id: chair.memberId, firstName: "alex", lastName: "Reed", committee: false} as Member];
    component.ramblersChanges = [{
      kind: CommitteeRoleChangeKind.ASSIGN, ramblersRole: "Chair", ramblersRoleNames: ["Chair"], roleType: "chair",
      description: "Chair", memberId: chair.memberId, memberName: "alex Reed", previousHolder: null
    } as CommitteeRoleChange];
    component.pendingDeleteRole = chair;
    refresh();
    const details = rows()[0].nextElementSibling.textContent;
    expect(details).toContain("Mark as Committee Member");
    expect(details).toContain("From Ramblers:");
    expect(details).toContain("Delete chair description");
    expect(rows()[1].nextElementSibling.classList).not.toContain("sortable-table-expanded-row");
  });

  it("says when Ramblers lists nobody for a vacant role, unless suggestions are hidden", () => {
    const {component, table, refresh} = page();
    component.ramblersNotListedRoleTypes = ["secretary"];
    refresh();
    expect(table().textContent).toContain("Ramblers lists nobody as secretary description");
    component.ramblersSuggestionsHidden = true;
    refresh();
    expect(table().textContent).not.toContain("Ramblers lists nobody");
  });

  it("gives the email column room and lets a long address wrap", () => {
    const {heading, rows} = page();
    expect(heading("Email").style.minWidth).toBe("260px");
    expect(rows()[0].querySelector(".role-email").textContent).toContain(LONG_ADDRESS);
  });

  it("shows the forwarding column only when forwarding is available", () => {
    expect(page().heading("Email Forward")).toBeUndefined();
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
    expect(page(true).heading("Email Forward")).toBeDefined();
  });
});
