import expect from "expect";
import { ContentMigrationDocumentType, ContentMigrationSourceType, ContentMigrationStatus, ExternalContentReference } from "../../../projects/ngx-ramblers/src/app/models/system.model";
import { areaMarkdown, indexLine, oldSiteAreas } from "./old-site-review";
import { imageListNameForFolder, legacyPathKey, oldSiteImageListName, oldSiteSlug, savedOldPageKeys } from "./legacy-site-crawl";

const host = "https://www.group.example.org.uk";

function item(sourcePath: string, sourceTitle: string, currentUrl: string, documentType: ContentMigrationDocumentType): ExternalContentReference {
  return {
    id: currentUrl,
    sourceType: ContentMigrationSourceType.LEGACY_PAGE,
    sourceId: sourcePath,
    sourcePath,
    sourceTitle,
    currentUrl,
    thumbnailUrl: currentUrl,
    documentType,
    fileSize: null,
    status: ContentMigrationStatus.PENDING,
    selected: true,
    newS3Url: null,
    errorMessage: null
  };
}

describe("old site review pages", () => {
  const booksPage = `${host}/Books/index.htm`;
  const items = [
    item(booksPage, "Books", booksPage, ContentMigrationDocumentType.PAGE),
    item(booksPage, "Books", `${host}/Books/cover%20one.jpg`, ContentMigrationDocumentType.IMAGE),
    item(booksPage, "Books", `${host}/Books/order-form.pdf`, ContentMigrationDocumentType.DOCUMENT),
    item(booksPage, "Books", `${host}/Books/missing.jpg`, ContentMigrationDocumentType.IMAGE),
    item(`${host}/index.htm`, "Home", `${host}/index.htm`, ContentMigrationDocumentType.PAGE)
  ];
  const mapping = {
    [`${host}/Books/cover%20one.jpg`]: "carousels/old-site-books/abc.jpg",
    [`${host}/Books/order-form.pdf`]: "site-content/def.pdf"
  };

  it("groups old pages and their copied files by old site folder", () => {
    const areas = oldSiteAreas(items, mapping);
    expect(areas.map(area => area.title)).toEqual(["Old site › Books", "Old site › Home"]);
    expect(areas[0].slug).toEqual("books");
    expect(areas[0].files.map(file => file.fileName)).toEqual(["cover one.jpg", "order-form.pdf"]);
    expect(areas[1].slug).toEqual("home");
  });

  it("names one image list per area", () => {
    expect(oldSiteImageListName(booksPage)).toEqual("old-site-books");
    expect(imageListNameForFolder("/KentWalks/GW/")).toEqual("old-site-kent-walks-gw");
    expect(oldSiteSlug("/")).toEqual("home");
  });

  it("writes a page with a title, description, old pages, documents and pictures", () => {
    const [books] = oldSiteAreas(items, mapping);
    const text = areaMarkdown(books, true);
    expect(text).toContain("# Old site › Books");
    expect(text).toContain("- **Books**: Saved from www.group.example.org.uk/Books/index.htm");
    expect(text).toContain("- [order-form.pdf](/api/aws/s3/site-content/def.pdf), from Books");
    expect(text).toContain("1 picture, shown below.");
    expect(text).not.toContain("//www.group.example.org.uk");
    expect(indexLine(books, "migration/old-site")).toEqual("- [Old site › Books](/migration/old-site/books): 1 old page, 1 picture, 1 document");
  });

  it("recognises pages already saved, so a later scan leaves them out", () => {
    const [books] = oldSiteAreas(items, mapping);
    expect(savedOldPageKeys(JSON.stringify([{columns: [{contentText: areaMarkdown(books, true)}]}]))).toEqual([legacyPathKey(booksPage)]);
  });
});
