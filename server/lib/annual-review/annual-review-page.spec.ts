import expect from "expect";
import { afterEach, describe, it } from "mocha";
import sinon from "sinon";
import { PageContent, PageContentType } from "../../../projects/ngx-ramblers/src/app/models/content-text.model";
import { annualReview } from "../mongo/models/annual-review";
import { pageContent } from "../mongo/models/page-content";
import { keepReviewWithItsPage } from "./annual-review-page";

describe("keeping an annual review with its page", () => {
  const sandbox = sinon.createSandbox();
  const page = (path: string, ...types: PageContentType[]) => ({path, rows: types.map(type => ({type}))}) as PageContent;
  const found = (value: object | object[] | null) => {
    const query = {select: () => query, lean: () => query, exec: async () => value};
    return query as any;
  };

  function siteWith(reviewPaths: string[], otherPages: PageContent[] = []): sinon.SinonStub {
    sandbox.stub(annualReview, "findOne").callsFake(((criteria: {path: string}) => found(reviewPaths.includes(criteria.path) ? {_id: criteria.path} : null)) as any);
    sandbox.stub(annualReview, "exists").callsFake((async (criteria: {path: string}) => reviewPaths.includes(criteria.path) ? {_id: criteria.path} : null) as any);
    sandbox.stub(pageContent, "find").returns(found(otherPages));
    return sandbox.stub(annualReview, "updateOne").returns(found(null)) as sinon.SinonStub;
  }

  afterEach(() => sandbox.restore());

  it("follows the page to its new address", async () => {
    const update = siteWith(["reviews/2030"]);
    await keepReviewWithItsPage(page("reviews/2030", PageContentType.ANNUAL_REVIEW), page("news/review-2030", PageContentType.ANNUAL_REVIEW));
    expect(update.firstCall.args).toEqual([{_id: "reviews/2030"}, {$set: {path: "news/review-2030"}}]);
  });

  it("follows its row to another page, without taking over a page that has its own review", async () => {
    const update = siteWith(["reviews/2030", "reviews/2029"], [page("reviews/2029", PageContentType.ANNUAL_REVIEW), page("news/review-2030", PageContentType.ANNUAL_REVIEW)]);
    await keepReviewWithItsPage(page("reviews/2030", PageContentType.ANNUAL_REVIEW), page("reviews/2030", PageContentType.TEXT));
    expect(update.firstCall.args[1]).toEqual({$set: {path: "news/review-2030"}});
  });

  it("changes nothing for ordinary edits, other pages, or a row that was simply removed", async () => {
    const update = siteWith(["reviews/2030"]);
    await keepReviewWithItsPage(page("reviews/2030", PageContentType.ANNUAL_REVIEW), page("reviews/2030", PageContentType.ANNUAL_REVIEW, PageContentType.TEXT));
    await keepReviewWithItsPage(page("about", PageContentType.TEXT), page("about-us", PageContentType.TEXT));
    await keepReviewWithItsPage(page("reviews/2030", PageContentType.ANNUAL_REVIEW), page("reviews/2030"));
    await keepReviewWithItsPage(null, page("about", PageContentType.TEXT));
    expect(update.called).toBe(false);
  });
});
