import { TestBed } from "@angular/core/testing";
import { AnnualReviewContributor } from "../../../models/annual-review.model";
import { Member } from "../../../models/member.model";
import { AnnualReviewContributorComponent } from "./annual-review-contributor";

describe("choosing an Annual Review contributor", () => {
  const alex = {id: "member-1", firstName: "Alex", lastName: "Reed", email: "alex@example.org.uk"} as Member;

  function chooser(contributor: AnnualReviewContributor): {page: AnnualReviewContributorComponent; latest: () => AnnualReviewContributor} {
    TestBed.overrideComponent(AnnualReviewContributorComponent, {set: {template: "", imports: []}});
    const fixture = TestBed.createComponent(AnnualReviewContributorComponent);
    fixture.componentRef.setInput("sectionId", "section-1");
    fixture.componentRef.setInput("contributor", contributor);
    fixture.componentInstance.contributorChange.subscribe(changed => fixture.componentRef.setInput("contributor", changed));
    return {page: fixture.componentInstance, latest: () => fixture.componentInstance.contributor()};
  }

  it("fills in the name, email and author from the member", () => {
    const {page, latest} = chooser({});
    page.memberChosen(alex);
    expect(latest()).toEqual({contributorMemberId: "member-1", contributorName: "Alex Reed", contributorEmail: "alex@example.org.uk", byline: "Alex Reed"});
  });

  it("keeps an author's name the organiser has already written", () => {
    const {page, latest} = chooser({byline: "Alex Reed, Group Chair"});
    page.memberChosen(alex);
    expect(latest().byline).toBe("Alex Reed, Group Chair");
  });

  it("changes the author when the section passes to another member", () => {
    const {page, latest} = chooser({contributorMemberId: "member-2", contributorName: "Sam Hill", byline: "Sam Hill, Group Chair"});
    page.memberChosen(alex);
    expect(latest().byline).toBe("Alex Reed");
  });

  it("opens on typed details for somebody who isn't a member, and follows the name as it is typed", () => {
    const {page, latest} = chooser({contributorName: "Pat", byline: "Pat"});
    expect(page.outsider()).toBe(true);
    page.nameTyped("Pat Lane");
    expect(latest()).toMatchObject({contributorMemberId: "", contributorName: "Pat Lane", byline: "Pat Lane"});
  });

  it("clears everything when the member is removed", () => {
    const {page, latest} = chooser({contributorMemberId: "member-1", contributorName: "Alex Reed", contributorEmail: "alex@example.org.uk", byline: "Alex Reed"});
    page.memberChosen(null);
    expect(latest()).toEqual({contributorMemberId: "", contributorName: "", contributorEmail: "", byline: ""});
  });
});
