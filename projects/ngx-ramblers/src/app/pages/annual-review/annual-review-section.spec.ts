import { TestBed } from "@angular/core/testing";
import { provideMarkdown } from "ngx-markdown";
import { AnnualReviewChapter, AnnualReviewLayout, AnnualReviewSection } from "../../models/annual-review.model";
import { LoggerFactory } from "../../services/logger-factory.service";
import { UrlService } from "../../services/url.service";
import { AnnualReviewSectionComponent } from "./annual-review-section";

describe("an Annual Review section", () => {
  beforeEach(() => TestBed.configureTestingModule({providers: [provideMarkdown(), {provide: LoggerFactory, useValue: {createLogger: () => ({info: vi.fn()})}}, {provide: UrlService, useValue: {imageSource: (source: string) => source, publicBaseUrl: () => "https://www.example.org.uk"}}]}));

  function storyWith(details: Partial<AnnualReviewSection>, printing = false): HTMLElement {
    const fixture = TestBed.createComponent(AnnualReviewSectionComponent);
    fixture.componentRef.setInput("section", {id: "section-1", chapter: AnnualReviewChapter.GROUPS, layout: AnnualReviewLayout.STORY, title: "Example Group", body: "First.", ...details} as AnnualReviewSection);
    fixture.componentRef.setInput("printing", printing);
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  it("keeps the group's name, logo and author in view while the story scrolls", () => {
    const band = storyWith({logo: "logo.png", byline: "A Walker, Chair"}).querySelector(".story-band");
    expect(band.querySelector("strong").textContent).toBe("Example Group");
    expect(band.querySelector("span").textContent).toBe("A Walker, Chair");
    expect(band.querySelector("img").getAttribute("src")).toBe("logo.png");
    expect(band.getAttribute("aria-hidden")).toBe("true");
  });

  it("leaves the slim heading out of the printed story", () => {
    expect(storyWith({}, true).querySelector(".story-band")).toBeNull();
  });

  function quoteFor(pullQuote: string): HTMLElement {
    const fixture = TestBed.createComponent(AnnualReviewSectionComponent);
    fixture.componentRef.setInput("section", {id: "section-1", chapter: AnnualReviewChapter.GROUPS, layout: AnnualReviewLayout.STORY, title: "One", body: "First.\n\nSecond.\n\nThird.", pullQuote} as AnnualReviewSection);
    fixture.detectChanges();
    return fixture.nativeElement.querySelector(".pull-quote");
  }

  const words = (quote: HTMLElement) => quote.textContent.replace(/\s+/g, " ").trim();
  const marks = (quote: HTMLElement) => [...quote.querySelectorAll("use")].map(icon => icon.getAttribute("xlink:href").split("#")[1]);

  it("styles a short quote for the contributor, keeping their words", () => {
    const quote = quoteFor("A good walk");
    expect(words(quote)).toBe("A good walk");
    expect(marks(quote)).toEqual(["i-quote-start", "i-quote-end"]);
    expect([...quote.querySelectorAll(".quote-edge")].map(edge => edge.textContent)).toEqual(["A", "walk"]);
    expect(quote.classList).not.toContain("pull-quote-long");
  });

  it("puts both marks around a single word", () => {
    const quote = quoteFor("Brilliant!");
    expect(words(quote)).toBe("Brilliant!");
    expect(marks(quote)).toEqual(["i-quote-start", "i-quote-end"]);
  });

  it("shows one pair of marks when a contributor types their own", () => {
    expect(words(quoteFor("“A good walk” "))).toBe("A good walk");
    expect(marks(quoteFor("\"A good walk\""))).toEqual(["i-quote-start", "i-quote-end"]);
    const spoken = quoteFor("“A good walk,” he said, “and a long one”");
    expect(words(spoken)).toBe("“A good walk,” he said, “and a long one”");
    expect(marks(spoken)).toEqual([]);
  });

  it("shows a quotation inside a quote in single marks", () => {
    expect(words(quoteFor("They called it “a joy.”"))).toBe("They called it ‘a joy.’");
    expect(words(quoteFor("They called it \"a joy\""))).toBe("They called it ‘a joy’");
  });

  it("uses the plainer style when a contributor pastes in a long quote", () => {
    expect(quoteFor("A good walk ".repeat(20)).classList).toContain("pull-quote-long");
  });
});
