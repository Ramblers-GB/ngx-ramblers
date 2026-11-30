import { ALL_MEMBERS_FILTER_TITLE, IGNORED_MEMBERS_FILTER_TITLE, WALK_LEADER_FILTER_TITLE } from "../../../models/table-filtering.model";
import { Member } from "../../../models/member.model";
import { MemberAdminComponent } from "./member-admin.component";

describe("Member Admin walk leader filter", () => {
  it("reports a failed lookup and clears the failure on retry", async () => {
    const component = Object.create(MemberAdminComponent.prototype) as MemberAdminComponent;
    component.memberFilter = {selectedFilter: {title: WALK_LEADER_FILTER_TITLE}} as typeof component.memberFilter;
    component["walksAndEventsService"] = {
      queryWalkLeaders: vi.fn().mockRejectedValueOnce(new Error("Request failed")).mockResolvedValueOnce(["member-one"])
    } as unknown as typeof component["walksAndEventsService"];
    component["logger"] = {error: vi.fn()} as unknown as typeof component["logger"];
    component.applyFilterToMembers = vi.fn();

    component["loadWalkLeadersIfFiltering"]();
    expect(component.walkLeadersLoading()).toBe(true);
    await component["walkLeadersLoad"];

    expect(component.walkLeadersLoading()).toBe(false);
    expect(component.walkLeadersUnavailable()).toBe(true);

    component["loadWalkLeadersIfFiltering"]();
    expect(component.walkLeadersUnavailable()).toBe(false);
    await component["walkLeadersLoad"];

    expect(component.walkLeadersLoading()).toBe(false);
    expect(component.isWalkLeader({id: "member-one", firstName: "Alex", lastName: "Reed"})).toBe(true);
    expect(component.applyFilterToMembers).toHaveBeenCalledOnce();
  });
});

describe("Member Admin ignored members filter", () => {
  const activeMember: Member = {id: "active", firstName: "Alex", lastName: "Reed"};
  const otherActiveMember: Member = {id: "other", firstName: "Sam", lastName: "Hale"};
  const ignoredOne: Member = {id: "ignored-one", firstName: "Jo", lastName: "Bell", teamEmailsIgnoredReason: "No email address"};
  const ignoredTwo: Member = {id: "ignored-two", firstName: "Kim", lastName: "Ford", teamEmailsIgnoredReason: "Duplicate"};

  function componentWith(showIgnoredMembers: boolean): MemberAdminComponent {
    const component = Object.create(MemberAdminComponent.prototype) as MemberAdminComponent;
    component.members = [activeMember, ignoredOne, otherActiveMember, ignoredTwo];
    component.showIgnoredMembers = showIgnoredMembers;
    component.quickSearch = "";
    component.pageNumber = 1;
    Object.defineProperty(component, "pageSize", {value: 100});
    component["memberService"] = {filterFor: {GROUP_MEMBERS: () => true}} as unknown as typeof component["memberService"];
    component["uiActionsService"] = {initialValueFor: vi.fn().mockReturnValue("")} as unknown as typeof component["uiActionsService"];
    component["stringUtilsService"] = {kebabCase: (value: string) => value} as unknown as typeof component["stringUtilsService"];
    component["logger"] = {info: vi.fn(), off: vi.fn(), error: vi.fn()} as unknown as typeof component["logger"];
    component["notify"] = {setBusy: vi.fn(), clearBusy: vi.fn()} as unknown as typeof component["notify"];
    component["searchFilterPipe"] = {transform: (members: Member[]) => members} as unknown as typeof component["searchFilterPipe"];
    component["persistFilters"] = vi.fn();
    component["generateFilters"]();
    return component;
  }

  function select(component: MemberAdminComponent, title: string) {
    component.memberFilter.selectedFilter = component.memberFilter.availableFilters.find(filter => filter.title === title);
    component.applyFilterToMembers();
  }

  function resultIds(component: MemberAdminComponent): string[] {
    return component.memberFilter.results.map(member => member.id).sort();
  }

  it("offers an ignored members option in the filter list", () => {
    const component = componentWith(false);
    expect(component.memberFilter.availableFilters.map(filter => filter.title)).toContain(IGNORED_MEMBERS_FILTER_TITLE);
  });

  it("lists only ignored members when the checkbox is unticked", () => {
    const component = componentWith(false);
    select(component, IGNORED_MEMBERS_FILTER_TITLE);
    expect(resultIds(component)).toEqual(["ignored-one", "ignored-two"]);
    expect(component.ignoredMembersCount).toBe(2);
  });

  it("lists only ignored members when the checkbox is ticked", () => {
    const component = componentWith(true);
    select(component, IGNORED_MEMBERS_FILTER_TITLE);
    expect(resultIds(component)).toEqual(["ignored-one", "ignored-two"]);
  });

  it("keeps the checkbox behaviour for all members", () => {
    const hidden = componentWith(false);
    select(hidden, ALL_MEMBERS_FILTER_TITLE);
    expect(resultIds(hidden)).toEqual(["active", "other"]);

    const shown = componentWith(true);
    select(shown, ALL_MEMBERS_FILTER_TITLE);
    expect(resultIds(shown)).toEqual(["active", "ignored-one", "ignored-two", "other"]);
  });
});
