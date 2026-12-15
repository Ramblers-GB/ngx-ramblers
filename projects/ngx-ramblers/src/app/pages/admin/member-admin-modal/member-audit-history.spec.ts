import { TestBed } from "@angular/core/testing";
import { MemberAuditHistoryComponent } from "./member-audit-history";
import { MemberService } from "../../../services/member/member.service";
import { MemberBulkLoadAuditService } from "../../../services/member/member-bulk-load-audit.service";
import { UiActionsService } from "../../../services/ui-actions.service";
import { DateUtilsService } from "../../../services/date-utils.service";
import { MemberAction, MemberUpdateAudit } from "../../../models/member.model";
import { MemberBulkLoadSource } from "../../../models/salesforce.model";
import { StoredValue } from "../../../models/ui-actions.model";

describe("MemberAuditHistoryComponent", () => {
  const saved: Record<string, unknown> = {};
  const requested: object[] = [];
  const audits = [
    {id: "unchanged", uploadSessionId: "session-1", updateTime: 3, memberAction: MemberAction.skipped, fieldChanges: []},
    {id: "loaded", uploadSessionId: "session-1", updateTime: 2, memberAction: MemberAction.updated, fieldChanges: [{fieldName: "email", from: "alex@example.com", to: "alex.reed@example.com", resolution: "Updated"}]},
    {id: "edited", updateTime: 1, memberAction: MemberAction.updated, fieldChanges: [{fieldName: "viewAsMember", from: "false", to: "true", resolution: "Updated"}]}
  ] as unknown as MemberUpdateAudit[];

  async function render(hideUnchanged: boolean) {
    requested.length = 0;
    TestBed.configureTestingModule({
      imports: [MemberAuditHistoryComponent],
      providers: [
        {provide: MemberService, useValue: {toMember: () => null}},
        {provide: DateUtilsService, useValue: {displayDate: (value: number) => String(value), displayDateAndTime: (value: number) => String(value)}},
        {provide: MemberBulkLoadAuditService, useValue: {all: (options: {criteria: {_id: {$in: string[]}}; select: object}) => {
          requested.push(options);
          return Promise.resolve([{id: "session-1", source: MemberBulkLoadSource.RAMBLERS_TEAM_EMAILS}]);
        }}},
        {provide: UiActionsService, useValue: {
          initialBooleanValueFor: () => hideUnchanged,
          saveValueFor: (key: string, value: unknown) => { saved[key] = value; return true; }
        }}
      ]
    });
    const fixture = TestBed.createComponent(MemberAuditHistoryComponent);
    fixture.componentInstance.audits = audits;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it("hides audit entries with no changes when Hide no changes is ticked, and remembers the choice", async () => {
    const fixture = await render(true);
    expect(fixture.componentInstance.rows.map(row => row.id)).toEqual(["loaded", "edited"]);
    expect(fixture.nativeElement.textContent).not.toContain("No changes or differences");
    fixture.componentInstance.hideUnchanged = false;
    fixture.componentInstance.hideUnchangedChanged();
    expect(fixture.componentInstance.rows.map(row => row.id)).toEqual(["unchanged", "loaded", "edited"]);
    expect(saved[StoredValue.HIDE_UNCHANGED_MEMBER_ACTIONS]).toBe(false);
  });

  it("shows the site value next to the Team Emails value for a bulk load, and From and To for an edit", async () => {
    const fixture = await render(false);
    const headings = fixture.componentInstance.rows.map(row => [row.fromHeading, row.toHeading]);
    expect(headings).toEqual([["Site", "Team Emails"], ["Site", "Team Emails"], ["From", "To"]]);
    expect(requested).toEqual([{criteria: {_id: {$in: ["session-1"]}}, select: {source: 1}}]);
  });
});
