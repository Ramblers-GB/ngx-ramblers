import expect from "expect";
import { afterEach, beforeEach, describe, it } from "mocha";
import { Request, Response } from "express";
import sinon from "sinon";
import * as config from "../mongo/controllers/config";
import { dateTimeNowAsValue } from "../shared/dates";
import { envConfig } from "../env-config/env-config";
import { Environment } from "../../../projects/ngx-ramblers/src/app/models/environment.model";
import { PDF_FAILURE_MESSAGES, PdfFailure } from "../models/pdf-render.model";
import { annualReview } from "../mongo/models/annual-review";
import { annualReviewSection } from "../mongo/models/annual-review-section";
import { AnnualReview, AnnualReviewSectionStatus, AnnualReviewStatus, BookletSize } from "../../../projects/ngx-ramblers/src/app/models/annual-review.model";
import { createFiles, filesOverdue } from "./annual-review-files";
import { changeReviewFullScreen, changeReviewWidth, createPdf, createSection, publishedReviews, reviewForPath, reviewPreview, saveContribution, updateReview, updateSection } from "./annual-review-controllers";

const review = {_id: "review-1", path: "annual-reviews/2030", year: 2030, title: "Annual Review", organisation: "Example Area", introduction: "Not ready yet", credits: "Alex Reed", pdfFile: "site-content/review.pdf", previewToken: "private-preview", status: AnnualReviewStatus.COLLECTING};
const approved = {_id: "section-1", reviewId: "review-1", slug: "one", title: "One", status: AnnualReviewSectionStatus.APPROVED, updatedAt: 5};
const submitted = {_id: "section-2", reviewId: "review-1", slug: "two", title: "Two", status: AnnualReviewSectionStatus.SUBMITTED, updatedAt: 6};

function found(value: object | object[] | null) {
  const query = {sort: () => query, exec: async () => value};
  return query as any;
}

async function outcome(handler: (req: Request, res: Response) => Promise<void>, req: object, locals = {}): Promise<{status: number; body: any}> {
  const status = sinon.stub().returnsThis();
  const json = sinon.spy();
  await handler({params: {}, query: {}, body: {}, ...req} as unknown as Request, {status, json, locals} as unknown as Response);
  return {status: status.called ? status.firstCall.args[0] : 200, body: json.firstCall.args[0]};
}

describe("annual review saving and publishing", () => {
  const sandbox = sinon.createSandbox();

  beforeEach(() => {
    sandbox.stub(annualReviewSection, "find").returns(found([approved, submitted]));
  });

  afterEach(() => sandbox.restore());

  it("shows visitors nothing but the title until the review is published", async () => {
    sandbox.stub(annualReview, "findOne").returns(found(review));
    const {body} = await outcome(reviewForPath, {query: {path: review.path}});
    expect(body.response.sections).toEqual([]);
    ["introduction", "credits", "pdfFile", "previewToken"].forEach(field => expect(body.response.review).not.toHaveProperty(field));
  });

  it("lists published reviews only, without the private preview link", async () => {
    const find = sandbox.stub(annualReview, "find").returns(found([{...review, status: AnnualReviewStatus.PUBLISHED}]));
    const {body} = await outcome(publishedReviews, {});
    expect(find.firstCall.args[0]).toEqual({status: AnnualReviewStatus.PUBLISHED});
    expect(body.response.map(item => item.path)).toEqual([review.path]);
    expect(body.response[0]).not.toHaveProperty("previewToken");
  });

  it("prints approved sections only, while the preview shows them all", async () => {
    sandbox.stub(annualReview, "findOne").returns(found(review));
    const printed = await outcome(reviewPreview, {params: {token: "private-preview"}, query: {approved: "true"}});
    const previewed = await outcome(reviewPreview, {params: {token: "private-preview"}});
    expect(printed.body.response.sections.map(section => section.title)).toEqual(["One"]);
    expect(previewed.body.response.sections.map(section => section.title)).toEqual(["One", "Two"]);
  });

  it("asks for an approved section before creating a PDF", async () => {
    sandbox.stub(annualReview, "findById").returns(found(review));
    sandbox.stub(annualReviewSection, "exists").resolves(null);
    expect((await outcome(createPdf, {params: {id: "review-1"}})).status).toBe(400);
  });

  it("does not start making files again while they are being made", async () => {
    sandbox.stub(annualReviewSection, "exists").resolves({_id: "section-1"} as any);
    sandbox.stub(annualReview, "findById").returns(found({...review, filesStartedAt: dateTimeNowAsValue()}));
    const update = sandbox.stub(annualReview, "findOneAndUpdate");
    expect((await outcome(createPdf, {params: {id: "review-1"}})).status).toBe(200);
    expect(update.callCount).toBe(0);
  });

  it("adds a section after the last one in its part, even when one has been deleted", async () => {
    sandbox.stub(annualReview, "exists").resolves({_id: "review-1"} as any);
    sandbox.stub(annualReviewSection, "exists").resolves(null);
    sandbox.stub(config, "queryKeyProjected").resolves(null);
    const last = sandbox.stub(annualReviewSection, "findOne").returns(found({...approved, order: 2}));
    const create = sandbox.stub(annualReviewSection, "create").resolves(approved as any);
    await outcome(createSection, {params: {id: "review-1"}, body: {title: "Three"}});
    last.returns(found(null));
    await outcome(createSection, {params: {id: "review-1"}, body: {title: "First"}});
    expect(create.getCalls().map(call => (call.args[0] as any).order)).toEqual([3, 0]);
  });

  it("refuses a blank title", async () => {
    sandbox.stub(annualReview, "findById").returns(found(review));
    const update = sandbox.stub(annualReview, "findOneAndUpdate");
    expect((await outcome(updateReview, {params: {id: "review-1"}, body: {title: "  ", updatedAt: 3}})).status).toBe(400);
    expect(update.called).toBe(false);
  });

  it("knows when files were missed by a restart, and leaves real failures for someone to look at", () => {
    const now = 100 * 60000;
    const minutesAgo = (minutes: number) => now - minutes * 60000;
    const overdue = (values: Partial<AnnualReview>) => filesOverdue({...review, id: "review-1", status: AnnualReviewStatus.PUBLISHED, filesCreatedAt: minutesAgo(50), ...values}, now);
    expect(overdue({})).toBe(false);
    expect(overdue({filesNeededAt: minutesAgo(1)})).toBe(false);
    expect(overdue({filesNeededAt: minutesAgo(5)})).toBe(true);
    expect(overdue({filesNeededAt: minutesAgo(5), filesStartedAt: minutesAgo(2)})).toBe(false);
    expect(overdue({filesStartedAt: minutesAgo(20)})).toBe(true);
    expect(overdue({filesNeededAt: minutesAgo(5), filesError: PDF_FAILURE_MESSAGES[PdfFailure.BUSY]})).toBe(true);
    expect(overdue({filesNeededAt: minutesAgo(5), filesError: PDF_FAILURE_MESSAGES[PdfFailure.PHOTOS_MISSING]})).toBe(false);
    expect(overdue({filesNeededAt: minutesAgo(5), status: AnnualReviewStatus.COLLECTING})).toBe(false);
  });

  it("tries again later when the PDF service is busy with another site", async () => {
    const settings = {[Environment.BASE_URL]: "https://group.example.org.uk", [Environment.INTEGRATION_WORKER_URL]: "https://worker.example.org.uk", [Environment.INTEGRATION_WORKER_SHARED_SECRET]: "test-secret"};
    (annualReviewSection.find as sinon.SinonStub).returns(found([]));
    sandbox.stub(envConfig, "value").callsFake((key: Environment) => settings[key] || "");
    sandbox.stub(config, "queryKeyProjected").resolves(null);
    const request = sandbox.stub(global, "fetch");
    request.onFirstCall().resolves({url: "https://group.example.org.uk/"} as any);
    request.onSecondCall().resolves(new globalThis.Response(null, {status: 429}));
    const recorded = sandbox.stub(annualReview, "updateOne").returns(found(null));
    await createFiles({...review, id: "review-busy", status: AnnualReviewStatus.PUBLISHED, filesStartedAt: 5});
    expect(recorded.firstCall.args[1]).toEqual({$set: {filesStartedAt: null, filesError: PDF_FAILURE_MESSAGES[PdfFailure.BUSY]}});
    expect((recorded.secondCall.args[1] as any).$set.filesNeededAt).toBeGreaterThan(0);
  });

  it("prints from the address the site ends up at when its own address redirects", async () => {
    const settings = {[Environment.BASE_URL]: "https://group.example.org.uk", [Environment.INTEGRATION_WORKER_URL]: "https://worker.example.org.uk", [Environment.INTEGRATION_WORKER_SHARED_SECRET]: "test-secret"};
    (annualReviewSection.find as sinon.SinonStub).returns(found([]));
    sandbox.stub(envConfig, "value").callsFake((key: Environment) => settings[key] || "");
    sandbox.stub(annualReview, "findById").returns(found(review));
    sandbox.stub(annualReviewSection, "exists").resolves({_id: "section-1"} as any);
    sandbox.stub(config, "queryKeyProjected").resolves(null);
    const request = sandbox.stub(global, "fetch");
    request.onFirstCall().resolves({url: "https://www.group.example.org.uk/"} as any);
    request.onSecondCall().resolves(new globalThis.Response(null, {status: 424}));
    const recorded = sandbox.stub(annualReview, "updateOne").returns(found(null));
    await createFiles({...review, id: "review-1", filesStartedAt: 5});
    const printed = JSON.parse(request.secondCall.args[1].body as string);
    expect(printed.url).toBe("https://www.group.example.org.uk/annual-review/preview/private-preview?print=true");
    expect(printed.booklet).toEqual({size: BookletSize.A4, forPrinters: false});
    expect(recorded.firstCall.args[1]).toEqual({$set: {filesStartedAt: null, filesError: PDF_FAILURE_MESSAGES[PdfFailure.PHOTOS_MISSING]}});
  });

  it("refuses to approve a section that has changed since it was read", async () => {
    sandbox.stub(annualReviewSection, "findById").returns(found(submitted));
    const update = sandbox.stub(annualReviewSection, "findOneAndUpdate").returns(found(null));
    const {status} = await outcome(updateSection, {params: {sectionId: "section-2"}, body: {status: AnnualReviewSectionStatus.APPROVED, updatedAt: 4}});
    expect(status).toBe(409);
    expect(update.firstCall.args[0]).toEqual({_id: "section-2", updatedAt: 4});
  });

  it("does not let a contributor's save undo an approval made meanwhile", async () => {
    const update = sandbox.stub(annualReviewSection, "findOneAndUpdate").returns(found(null));
    const {status} = await outcome(saveContribution, {body: {contribution: {title: "Two", body: "Late change"}, submit: true, updatedAt: 6}}, {annualReview: {section: {...submitted, id: "section-2"}, review}});
    expect(status).toBe(409);
    expect(update.firstCall.args[0]).toEqual({_id: "section-2", status: AnnualReviewSectionStatus.SUBMITTED, updatedAt: 6});
  });

  it("keeps a section sent or approved when a co-ordinator corrects it, but lets a contributor take theirs back to a draft", async () => {
    sandbox.stub(annualReview, "updateOne").returns(found(null));
    const update = sandbox.stub(annualReviewSection, "findOneAndUpdate").returns(found(submitted));
    const statusAfter = async (status: AnnualReviewSectionStatus, administrator: boolean) => {
      await outcome(saveContribution, {body: {contribution: {title: "Two", body: "Typo fixed"}, submit: false, updatedAt: 6}}, {annualReview: {section: {...submitted, id: "section-2", status}, review, administrator}});
      return (update.lastCall.args[1] as any).$set.status;
    };
    expect(await statusAfter(AnnualReviewSectionStatus.SUBMITTED, true)).toBe(AnnualReviewSectionStatus.SUBMITTED);
    expect(await statusAfter(AnnualReviewSectionStatus.APPROVED, true)).toBe(AnnualReviewSectionStatus.APPROVED);
    expect(await statusAfter(AnnualReviewSectionStatus.SUBMITTED, false)).toBe(AnnualReviewSectionStatus.DRAFT);
  });

  it("saves a chosen width without disturbing anyone editing the front page, and refuses silly widths", async () => {
    const update = sandbox.stub(annualReview, "findByIdAndUpdate").returns(found({...review, contentWidth: 50}));
    expect((await outcome(changeReviewWidth, {params: {id: "review-1"}, body: {contentWidth: 500}})).status).toBe(400);
    expect((await outcome(changeReviewWidth, {params: {id: "review-1"}, body: {contentWidth: "50"}})).status).toBe(400);
    expect(update.called).toBe(false);
    expect((await outcome(changeReviewWidth, {params: {id: "review-1"}, body: {contentWidth: 50}})).body.response.contentWidth).toBe(50);
    expect(update.firstCall.args[1]).toEqual({$set: {contentWidth: 50}});
    await outcome(changeReviewWidth, {params: {id: "review-1"}, body: {contentWidth: null}});
    expect(update.secondCall.args[1]).toEqual({$set: {contentWidth: null}});
  });

  it("turns full screen on or off and refuses anything else", async () => {
    const update = sandbox.stub(annualReview, "findByIdAndUpdate").returns(found({...review, fullScreen: true}));
    expect((await outcome(changeReviewFullScreen, {params: {id: "review-1"}, body: {fullScreen: "true"}})).status).toBe(400);
    expect(update.called).toBe(false);
    expect((await outcome(changeReviewFullScreen, {params: {id: "review-1"}, body: {fullScreen: true}})).body.response.fullScreen).toBe(true);
    expect(update.firstCall.args[1]).toEqual({$set: {fullScreen: true}});
  });

  it("stops one coordinator overwriting another's front page, and never changes the PDF from there", async () => {
    sandbox.stub(annualReview, "findById").returns(found(review));
    const update = sandbox.stub(annualReview, "findOneAndUpdate").returns(found(null));
    const {status} = await outcome(updateReview, {params: {id: "review-1"}, body: {title: "New title", pdfFile: "site-content/old.pdf", updatedAt: 3}});
    expect(status).toBe(409);
    expect(update.firstCall.args[0]).toEqual({_id: "review-1", updatedAt: 3});
    expect((update.firstCall.args[1] as any).$set).toMatchObject({title: "New title"});
    expect((update.firstCall.args[1] as any).$set).not.toHaveProperty("pdfFile");
  });
});
