import { ComponentFixture, TestBed } from "@angular/core/testing";
import { LoggerTestingModule } from "ngx-logger/testing";
import { FileUtilsService } from "../../../../file-utils.service";
import { MediaQueryService } from "../../../../services/committee/media-query.service";
import { UrlService } from "../../../../services/url.service";
import { CardImageComponent } from "./card-image";

describe("CardImageComponent focal point frame", () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CardImageComponent, LoggerTestingModule],
      providers: [
        {provide: UrlService, useValue: {imageSource: (url: string) => url, routerLinkUrl: () => null, isRemoteUrl: () => false}},
        {provide: FileUtilsService, useValue: {altFrom: (alt: string, _source: string) => alt}},
        {provide: MediaQueryService, useValue: {}}
      ]
    }).compileComponents();
  });

  function createComponent(): ComponentFixture<CardImageComponent> {
    const fixture = TestBed.createComponent(CardImageComponent);
    fixture.componentInstance.imageSource = "https://example.com/lunch.jpg";
    fixture.componentInstance.height = 250;
    fixture.componentInstance.focalPoint = {x: 50, y: 50, zoom: 1.4};
    fixture.detectChanges();
    return fixture;
  }

  it("keeps zoomed images inside a fixed-height overflow-hidden frame", () => {
    const fixture = createComponent();
    const wrapper = fixture.nativeElement.querySelector(".card-image-focal-wrapper") as HTMLElement;
    const image = fixture.nativeElement.querySelector("img.card-img-focal") as HTMLElement;
    expect(wrapper).toBeTruthy();
    expect(wrapper.style.overflow).toBe("hidden");
    expect(wrapper.style.height).toBe("250px");
    expect(image.style.transform).toBe("scale(1.4)");
    expect(image.style.transformOrigin).toBe("50% 50%");
  });

  it("does not round all four corners when noBorderRadius is set", () => {
    const fixture = TestBed.createComponent(CardImageComponent);
    fixture.componentInstance.imageSource = "https://example.com/lunch.jpg";
    fixture.componentInstance.height = 250;
    fixture.componentInstance.focalPoint = {x: 50, y: 50, zoom: 1.4};
    fixture.componentInstance.noBorderRadius = true;
    fixture.detectChanges();
    const wrapper = fixture.nativeElement.querySelector(".card-image-focal-wrapper") as HTMLElement;
    expect(wrapper.style.borderRadius).toBe("");
    expect(wrapper.classList.contains("card-img-top")).toBe(true);
  });

  it("links an image set to open on the chosen website to the page on this site until a website is chosen", () => {
    const fixture = TestBed.createComponent(CardImageComponent);
    fixture.componentInstance.imageSource = "https://example.com/lists.png";
    fixture.componentInstance.imageLink = "{{siteUrl}}/admin/mail-settings?tab=lists";
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelector("a.card-image-link") as HTMLAnchorElement;
    expect(link.getAttribute("href")).toBe("/admin/mail-settings?tab=lists");
    expect(link.hasAttribute("data-documentation-site-link")).toBe(true);
    expect(link.getAttribute("target")).toBeNull();
  });
});
