import { PageContent, PageContentType } from "../../../projects/ngx-ramblers/src/app/models/content-text.model";
import { annualReview } from "../mongo/models/annual-review";
import { pageContent } from "../mongo/models/page-content";
import { cleanPath } from "./annual-review-access";

function showsReview(page: PageContent | null): boolean {
  return !!page?.rows?.some(row => row.type === PageContentType.ANNUAL_REVIEW);
}

async function pathWithoutReview(path: string): Promise<boolean> {
  return !(await annualReview.exists({path: cleanPath(path)}));
}

async function pageTheReviewMovedTo(previousPath: string): Promise<string | null> {
  const pages = await pageContent.find({path: {$ne: previousPath}, "rows.type": PageContentType.ANNUAL_REVIEW}).select("path").lean().exec();
  const free = await Promise.all(pages.map(async page => ({path: page.path, available: await pathWithoutReview(page.path)})));
  const available = free.filter(page => page.available);
  return available.length === 1 ? available[0].path : null;
}

export async function keepReviewWithItsPage(previous: PageContent | null, saved: PageContent): Promise<void> {
  const pageRenamed = showsReview(saved) && saved.path !== previous?.path;
  const rowRemoved = !showsReview(saved);
  if (showsReview(previous) && (pageRenamed || rowRemoved)) {
    const review = await annualReview.findOne({path: cleanPath(previous.path)}).exec();
    if (review) {
      const path = pageRenamed ? saved.path : await pageTheReviewMovedTo(saved.path);
      if (path && await pathWithoutReview(path)) {
        await annualReview.updateOne({_id: review._id}, {$set: {path: cleanPath(path)}}).exec();
      }
    }
  }
}
