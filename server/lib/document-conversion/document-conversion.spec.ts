import expect from "expect";
import { describe, it } from "mocha";
import AdmZip from "adm-zip";
import sharp from "sharp";
import sinon from "sinon";
import { htmlToMarkdown } from "../migration/turndown-service-factory";
import { PDFParse } from "pdf-parse";
import { convertBufferToMarkdown, convertHtmlToMarkdown, convertWordClipboardHtml, normaliseTables, replacePdfImagePlaceholders } from "./document-conversion";

describe("website table conversion", () => {
  it("keeps text and images from nested email layout tables in clipboard markdown", async () => {
    const html = '<table><tr><td><table><tr><td><img src="https://group.example.org.uk/banner.png"><p>Autumn update</p></td></tr></table></td></tr><tr><td><table><tr><td><img src="https://group.example.org.uk/event.png"><p>Event details</p></td></tr></table></td></tr></table>';
    const converted = await convertWordClipboardHtml(html);
    expect(converted.markdown).toContain("https://group.example.org.uk/banner.png");
    expect(converted.markdown).toContain("https://group.example.org.uk/event.png");
    expect(converted.markdown).toContain("Autumn update");
    expect(converted.markdown).toContain("Event details");
    expect(converted.markdown).not.toContain("| ---");
  });

  it("preserves every data row in side-by-side headerless tables without converting their layout wrappers", async () => {
    const html = `<table><tr><td><h1>Path checking</h1><p>Introduction.</p>
      <table><tr><td><table><tr><td>Hillside</td><td>Alex Reed</td></tr><tr><td>Woodland</td><td>Vacant</td></tr></table></td>
      <td></td><td><table><tr><td>Riverbank</td><td>Sam Green</td></tr><tr><td>Meadow</td><td>Vacant</td></tr></table></td></tr></table>
      <p>More information.</p></td></tr></table>`;
    const normalised = await normaliseTables(html, true);
    const markdown = htmlToMarkdown(normalised, "https://group.example.org.uk/paths", true);
    expect(markdown).toContain("# Path checking");
    expect(markdown).toContain("Introduction.");
    expect(markdown).toContain("| Hillside | Alex Reed |");
    expect(markdown).toContain("| Woodland | Vacant |");
    expect(markdown).toContain("| Riverbank | Sam Green |");
    expect(markdown).toContain("| Meadow | Vacant |");
    expect(markdown).toContain("More information.");
    expect(markdown.match(/\| --- \| --- \|/g)?.length).toBe(2);
    expect(await normaliseTables(normalised, true)).toBe(normalised);
  });

  it("retains existing table headings, inline links and surrounding images", async () => {
    const html = `<p><img src="/map.jpg"></p><table><tr><th>Parish</th><th>Contact</th></tr>
      <tr><td>Hillside</td><td><a href="/contact">Contact us</a></td></tr></table>`;
    const markdown = htmlToMarkdown(await normaliseTables(html, true), "https://group.example.org.uk/paths", true);
    expect(markdown).toContain("| Parish | Contact |");
    expect(markdown).toContain("[Contact us](https://group.example.org.uk/contact)");
    expect(markdown).toContain("![](https://group.example.org.uk/map.jpg)");
  });
});

describe("PDF conversion without an image destination", () => {
  it("converts bullet glyphs and a bold title without joining the following paragraph", async () => {
    const sandbox = sinon.createSandbox();
    const items = [
      {str: "Minutes of the Hillside Park AGM", fontName: "TitleBold", height: 20, width: 220, transform: [20, 0, 0, 20, 70, 760]},
      {str: "A questionnaire given out to attendees.", fontName: "Body", height: 12, width: 240, transform: [12, 0, 0, 12, 70, 730]},
      {str: "•", fontName: "Symbol", height: 12, width: 8, transform: [12, 0, 0, 12, 90, 700]},
      {str: "Festival and Social were fundraisers", fontName: "Body", height: 12, width: 200, transform: [12, 0, 0, 12, 110, 700]},
      {str: "•", fontName: "Symbol", height: 12, width: 8, transform: [12, 0, 0, 12, 90, 680]},
      {str: "Local projects still have funds available", fontName: "Body", height: 12, width: 220, transform: [12, 0, 0, 12, 110, 680]}
    ];
    sandbox.stub(PDFParse.prototype, "getInfo").callsFake(async function () {
      (this as any).doc = {numPages: 1, getPage: async () => ({getTextContent: async () => ({items})})};
      return {} as any;
    });
    sandbox.stub(PDFParse.prototype, "destroy").resolves();
    try {
      const result = await convertBufferToMarkdown(Buffer.from("example"), "agm-minutes.pdf");
      expect(result.markdown).toContain("# Minutes of the Hillside Park AGM");
      expect(result.markdown).toContain("A questionnaire given out to attendees.");
      expect(result.markdown).toContain("- Festival and Social were fundraisers");
      expect(result.markdown).toContain("- Local projects still have funds available");
      expect(result.markdown).not.toContain("**•**");
    } finally {
      sandbox.restore();
    }
  });

  it("keeps table text without waiting for image extraction or rendering", async () => {
    const sandbox = sinon.createSandbox();
    const items = ["Route", "Distance", "Grade"].flatMap((label, row) =>
      ["Hillside Park", "Five miles", "Easy"].map((value, column) => ({
        str: `${label} ${value}`, fontName: "Body", height: 12, width: 30,
        transform: [12, 0, 0, 12, column * 200, 700 - row * 30]
      })));
    sandbox.stub(PDFParse.prototype, "getInfo").callsFake(async function () {
      (this as any).doc = {numPages: 1, getPage: async () => ({getTextContent: async () => ({items})})};
      return {} as any;
    });
    const images = sandbox.stub(PDFParse.prototype, "getImage").returns(new Promise(() => null));
    const screenshots = sandbox.stub(PDFParse.prototype, "getScreenshot").returns(new Promise(() => null));
    const destroy = sandbox.stub(PDFParse.prototype, "destroy").resolves();
    try {
      const result = await convertBufferToMarkdown(Buffer.from("example"), "route-guide.pdf");
      expect(result.markdown).toContain("Route Hillside Park");
      expect(result.markdown).toContain("Grade Easy");
      expect(images.called).toBe(false);
      expect(screenshots.called).toBe(false);
      expect(destroy.calledOnce).toBe(true);
    } finally {
      sandbox.restore();
    }
  });
});

describe("PDF conversion of articles", () => {
  const line = (str: string, y: number, fontName = "regular", x = 70, width = 430) => ({str, fontName, height: 11, width, transform: [11, 0, 0, 11, x, y]});
  const fonts: Record<string, string> = {regular: "ABCDEF+Lato", subset: "GHIJKL+Lato", bold: "MNOPQR+Lato,Bold"};
  const photo = (name: string, height: number) => ({name, data: Buffer.from(name), width: 900, height});
  const saveAndPaint = (name: string, bottom: number, height: number) => [[10, null], [12, [300, 0, 0, height, 70, bottom]], [85, [name, 1, 1]], [11, null]] as [number, any][];

  async function converted(items: any[], operators: [number, any][] = [], images: any[] = []): Promise<{markdown: string; uploaded: string[]}> {
    const sandbox = sinon.createSandbox();
    const uploaded: string[] = [];
    sandbox.stub(PDFParse.prototype, "getInfo").callsFake(async function () {
      (this as any).doc = {numPages: 1, getPage: async () => ({
        getTextContent: async () => ({items}),
        getOperatorList: async () => ({fnArray: operators.map(item => item[0]), argsArray: operators.map(item => item[1])}),
        commonObjs: {has: (name: string) => !!fonts[name], get: (name: string) => ({name: fonts[name]})}
      })};
      return {} as any;
    });
    sandbox.stub(PDFParse.prototype, "getImage").resolves({pages: [{pageNumber: 1, images}]} as any);
    sandbox.stub(PDFParse.prototype, "destroy").resolves();
    try {
      const result = await convertBufferToMarkdown(Buffer.from("example"), "article.pdf", async image => {
        uploaded.push(image.name);
        return `photos/${image.name}.png`;
      });
      return {markdown: result.markdown, uploaded};
    } finally {
      sandbox.restore();
    }
  }

  const article = [
    line("Walkers enjoy a fine day out on the hills", 760),
    line("Walkers from the group met at the station on Sunday morning for a long walk over the hills and", 730),
    line("back along the river, stopping for lunch at the inn", 714),
    line("‘It was a grand day out and everybody arrived home tired but happy’", 690),
    line("Another walk is planned for the spring and all are welcome to come along and join the group for", 666),
    line("the day.", 650)
  ];

  it("starts a new paragraph where the document leaves a wider gap, even after a closing quote", async () => {
    expect((await converted(article)).markdown).toBe([
      "# Walkers enjoy a fine day out on the hills",
      "Walkers from the group met at the station on Sunday morning for a long walk over the hills and back along the river, stopping for lunch at the inn",
      "‘It was a grand day out and everybody arrived home tired but happy’",
      "Another walk is planned for the spring and all are welcome to come along and join the group for the day."
    ].join("\n\n"));
  });

  it("only makes text bold when the typeface differs, not when the same one is stored twice", async () => {
    const markdown = (await converted([...article,
      line("“W", 626, "subset", 70, 14), line("e were pleased,” said", 626, "regular", 84, 110), line(" ", 626, "regular", 194, 3), line("the leader", 626, "bold", 197, 60)])).markdown;
    expect(markdown).toContain("“We were pleased,” said **the leader**");
  });

  it("does not add a space inside a hyphenated word", async () => {
    expect((await converted([...article, line("The ultra", 626, "regular", 70, 50), line("-", 626, "regular", 121.1, 4), line("marathon", 626, "regular", 125.3, 50)])).markdown).toContain("The ultra-marathon");
  });

  const drawing = () => sharp({create: {width: 900, height: 200, channels: 3, background: "#ffffff"}}).png().toBuffer();
  const photograph = () => sharp({create: {width: 900, height: 200, channels: 3, background: "#808080", noise: {type: "gaussian", mean: 128, sigma: 50}}}).png().toBuffer();

  it("keeps a wide photo at the top of the first page", async () => {
    const {uploaded} = await converted(article, saveAndPaint("panorama", 790, 40), [{...photo("panorama", 200), data: await photograph()}]);
    expect(uploaded).toEqual(["panorama"]);
  });

  it("puts each photo where it appears in the document and leaves out a letterhead", async () => {
    const operators = [...saveAndPaint("letterhead", 790, 40), ...saveAndPaint("group", 698, 8), ...saveAndPaint("river", 300, 200)];
    const {markdown, uploaded} = await converted(article, operators, [{...photo("letterhead", 200), data: await drawing()}, photo("group", 600), photo("river", 600)]);
    expect(uploaded).toEqual(["group", "river"]);
    expect(markdown.indexOf("![](photos/group.png)")).toBeGreaterThan(markdown.indexOf("lunch at the inn"));
    expect(markdown.indexOf("![](photos/group.png)")).toBeLessThan(markdown.indexOf("‘It was a grand"));
    expect(markdown.endsWith("![](photos/river.png)")).toBe(true);
  });
});

describe("PDF conversion of borderless tables", () => {
  function textItem(str: string, fontName: string, x: number, y: number, width: number) {
    return {str, fontName, height: 11, width, transform: [11, 0, 0, 11, x, y]};
  }

  async function converted(items: any[]): Promise<string> {
    const sandbox = sinon.createSandbox();
    sandbox.stub(PDFParse.prototype, "getInfo").callsFake(async function () {
      (this as any).doc = {numPages: 1, getPage: async () => ({getTextContent: async () => ({items})})};
      return {} as any;
    });
    sandbox.stub(PDFParse.prototype, "destroy").resolves();
    try {
      return (await convertBufferToMarkdown(Buffer.from("example"), "post-holders.pdf")).markdown;
    } finally {
      sandbox.restore();
    }
  }

  const bodyParagraph = textItem("The committee is asked to confirm the following appointments for the coming year at this meeting.", "Body", 90, 760, 420);

  it("turns a two-column layout with a bold header into a markdown table", async () => {
    const markdown = await converted([
      bodyParagraph,
      textItem("Post", "Bold", 96, 713, 24),
      textItem("Current Holder", "Bold", 303, 713, 78),
      textItem("Secretary", "Body", 96, 688, 60),
      textItem("Alex Reed", "Body", 303, 688, 55),
      textItem("Publicity", "Body", 96, 663, 50),
      textItem("Vacant (although Sam Lee looks after the", "Body", 303, 663, 197),
      textItem("banners and marquee)", "Body", 303, 650, 110),
      textItem("Sector Co-ordinators", "Body", 96, 625, 110),
      textItem("West:", "Bold", 303, 625, 30),
      textItem("Jo Bloggs", "Body", 340, 625, 50),
      textItem("East:", "Bold", 303, 607, 28),
      textItem("Chris Green", "Body", 340, 607, 60),
      textItem("All appointees join the committee.", "Body", 90, 580, 170)
    ]);
    expect(markdown).toContain([
      "| Post | Current Holder |",
      "| --- | --- |",
      "| Secretary | Alex Reed |",
      "| Publicity | Vacant (although Sam Lee looks after the banners and marquee) |",
      "| Sector Co-ordinators | **West:** Jo Bloggs<br>**East:** Chris Green |"
    ].join("\n"));
    expect(markdown).toContain("| Sector Co-ordinators | **West:** Jo Bloggs<br>**East:** Chris Green |\n\nAll appointees join the committee.");
  });

  it("ends the table at a standalone paragraph that lines up with the first column", async () => {
    const markdown = await converted([
      bodyParagraph,
      textItem("Post", "Bold", 96, 713, 24),
      textItem("Current Holder", "Bold", 303, 713, 78),
      textItem("Secretary", "Body", 96, 688, 60),
      textItem("Alex Reed", "Body", 303, 688, 55),
      textItem("Treasurer", "Body", 96, 663, 60),
      textItem("Sam Lee", "Body", 303, 663, 45),
      textItem("Conclusion.", "Body", 96, 638, 60)
    ]);
    expect(markdown).toContain("| Treasurer | Sam Lee |\n\nConclusion.");
    expect(markdown).not.toContain("| Conclusion.");
  });

  it("ends the table at a wider gap even when the next line has no full stop", async () => {
    const markdown = await converted([
      bodyParagraph,
      textItem("Post", "Bold", 96, 713, 24),
      textItem("Current Holder", "Bold", 303, 713, 78),
      textItem("Secretary", "Body", 96, 688, 60),
      textItem("Alex Reed", "Body", 303, 688, 55),
      textItem("Treasurer", "Body", 96, 663, 60),
      textItem("Sam Lee", "Body", 303, 663, 45),
      textItem("Next steps", "Body", 96, 610, 60)
    ]);
    expect(markdown).toContain("| Treasurer | Sam Lee |\n\nNext steps");
    expect(markdown).not.toContain("| Next steps");
  });

  it("keeps a vacant post with nothing in the second column inside the table", async () => {
    const markdown = await converted([
      bodyParagraph,
      textItem("Post", "Bold", 96, 713, 24),
      textItem("Current Holder", "Bold", 303, 713, 78),
      textItem("Secretary", "Body", 96, 688, 60),
      textItem("Alex Reed", "Body", 303, 688, 55),
      textItem("Footpaths Officer", "Body", 96, 663, 90),
      textItem("Treasurer", "Body", 96, 638, 60),
      textItem("Sam Lee", "Body", 303, 638, 45)
    ]);
    expect(markdown).toContain("| Footpaths Officer | |\n| Treasurer | Sam Lee |");
  });

  it("leaves numbered clauses as text rather than a table", async () => {
    const markdown = await converted([
      bodyParagraph,
      textItem("1.", "Body", 72, 713, 8),
      textItem("Relationship with the constitution", "Bold", 116, 713, 190),
      textItem("1.1", "Body", 72, 688, 14),
      textItem("These rules follow the constitution.", "Body", 116, 688, 190),
      textItem("1.2", "Body", 72, 663, 14),
      textItem("They bind the committee and the members.", "Body", 116, 663, 210),
      textItem("2.", "Body", 72, 638, 8),
      textItem("Changes to these rules", "Bold", 116, 638, 120)
    ]);
    expect(markdown).not.toContain("| --- |");
    expect(markdown).toContain("These rules follow the constitution.");
  });

  it("leaves a layout without a bold header row as text", async () => {
    const markdown = await converted([
      bodyParagraph,
      textItem("Secretary", "Body", 96, 688, 60),
      textItem("Alex Reed", "Body", 303, 688, 55),
      textItem("Treasurer", "Body", 96, 663, 60),
      textItem("Sam Lee", "Body", 303, 663, 45),
      textItem("Chair", "Body", 96, 638, 30),
      textItem("Jo Bloggs", "Body", 303, 638, 50)
    ]);
    expect(markdown).not.toContain("| --- |");
    expect(markdown).toContain("Secretary Alex Reed");
  });
});

describe("clipboard HTML conversion", () => {
  it("reconstructs Word headings and pseudo lists and moves floating images after their paragraph", async () => {
    const html = `<p class="MsoTitle">Walk programme</p><p class="MsoSubtitle">Overview</p>
      <p class="BodyA">Choose “Add non-Sunday <img src="api/aws/s3/example.png" alt="Screenshot"> Walk”.</p>
      <p style="mso-list:l6 level1 lfo2"><span>1.   </span><b>Main Details</b></p>
      <p style="mso-list:l9 level1 lfo4"><span>·   </span>Walk Date</p>
      <p style="mso-list:l9 level1 lfo4"><span>·   </span>Start Time</p>`;
    const result = await convertWordClipboardHtml(html);
    expect(result.markdown).toContain("# Walk programme");
    expect(result.markdown).toContain("## Overview");
    expect(result.markdown).toContain("Choose “Add non-Sunday Walk”.");
    expect(result.markdown).toContain("![Screenshot](api/aws/s3/example.png)");
    expect(result.markdown.indexOf("Walk”.")).toBeLessThan(result.markdown.indexOf("![Screenshot]"));
    expect(result.markdown).toMatch(/1\.\s+\*\*Main Details\*\*/);
    expect(result.markdown).toMatch(/\* Walk Date\n\* Start Time/);
  });
  it("uses the document converter for paragraphs, lists, tables and uploaded images", async () => {
    const html = "<p>Overview.</p><p>We will soon be moving to a new platform provided by</p><p>NGX-Ramblers.</p>"
      + "<ul><li>Walk Date</li><li>Start Time</li></ul>"
      + "<table><tr><td>Role</td><td>Name</td></tr><tr><td>Leader</td><td>Sam</td></tr></table>"
      + "<p><img src=\"api/aws/s3/site-content/example.png\" alt=\"Screenshot\"></p>";
    const result = await convertHtmlToMarkdown(html);
    expect(result.markdown).toContain("* Walk Date");
    expect(result.markdown).toContain("| Role");
    expect(result.markdown).toContain("![Screenshot](api/aws/s3/site-content/example.png)");
  });
});

function minimalDocx(documentXml: string, relationshipsXml: string): Buffer {
  const contentTypes = `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;
  const packageRels = `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
  const zip = new AdmZip();
  zip.addFile("[Content_Types].xml", Buffer.from(contentTypes));
  zip.addFile("_rels/.rels", Buffer.from(packageRels));
  zip.addFile("word/document.xml", Buffer.from(documentXml));
  zip.addFile("word/_rels/document.xml.rels", Buffer.from(relationshipsXml));
  return zip.toBuffer();
}

describe("replacePdfImagePlaceholders", () => {
  it("keeps a blank line either side of a table so the text around it stays outside", () => {
    const markdown = "Post holders\n\n| Post | Holder |\n| --- | --- |\n| Secretary | Alex Reed |\n\nAll appointees.\n\nNext item.";
    expect(replacePdfImagePlaceholders(markdown, new Map())).toEqual("Post holders\n\n| Post | Holder |\n| --- | --- |\n| Secretary | Alex Reed |\n\nAll appointees.\n\nNext item.");
  });

  it("replaces uploaded image placeholders with markdown image references", () => {
    const markdown = "## Section\n![](pdf-image:img_p0_1)\nbody text.";
    const imagePaths = new Map([["img_p0_1", "api/aws/s3/committeeFiles/converted-images/abc.png"]]);
    expect(replacePdfImagePlaceholders(markdown, imagePaths)).toEqual("## Section\n![](api/aws/s3/committeeFiles/converted-images/abc.png)\nbody text.");
  });

  it("drops placeholders whose upload failed", () => {
    const markdown = "## Section\n![](pdf-image:img_p0_1)\nbody text.";
    const imagePaths = new Map([["img_p0_1", null]]);
    expect(replacePdfImagePlaceholders(markdown, imagePaths)).toEqual("## Section\nbody text.");
  });

  it("supports a two-pass substitution: a collector echoing the placeholder defers replacement to a later pass", () => {
    const markdown = "## Section\n![](pdf-image:img_p0_1)\nbody text.";
    const collectorPass = replacePdfImagePlaceholders(markdown, new Map([["img_p0_1", "pdf-image:img_p0_1"]]));
    expect(collectorPass).toEqual(markdown);
    const finalPass = replacePdfImagePlaceholders(collectorPass, new Map([["img_p0_1", "api/aws/s3/committeeFiles/converted-images/real.png"]]));
    expect(finalPass).toEqual("## Section\n![](api/aws/s3/committeeFiles/converted-images/real.png)\nbody text.");
  });

  it("leaves ordinary markdown images alone", () => {
    const markdown = "![photo](https://example.com/photo.jpg)";
    expect(replacePdfImagePlaceholders(markdown, new Map())).toEqual(markdown);
  });

  it("replaces Word image placeholders while preserving their alt text and surrounding content", () => {
    const markdown = "Before ![Route map](pdf-image:docx-image-1) after";
    const imagePaths = new Map([["docx-image-1", "api/aws/s3/committeeFiles/converted-images/map.png"]]);
    expect(replacePdfImagePlaceholders(markdown, imagePaths)).toEqual("Before ![Route map](api/aws/s3/committeeFiles/converted-images/map.png) after");
  });
});

describe("convertBufferToMarkdown for Word documents", () => {

  it("uploads embedded images in document order and reports upload failures", async () => {
    const imageXml = `<?xml version="1.0"?>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
                  xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
                  xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
                  xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"
                  xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">
        <w:body><w:p><w:r><w:t>Before image</w:t></w:r></w:p>
          <w:p><w:r><w:drawing><wp:inline><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="image"/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdImage"/></pic:blipFill></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>
          <w:p><w:r><w:t>After image</w:t></w:r></w:p></w:body>
      </w:document>`;
    const imageRelationships = `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
      <Relationship Id="rIdImage" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image.png"/>
    </Relationships>`;
    const zip = new AdmZip(minimalDocx(imageXml, imageRelationships));
    zip.addFile("word/media/image.png", await sharp({create: {width: 1, height: 1, channels: 3, background: {r: 255, g: 0, b: 0}}}).png().toBuffer());
    const document = zip.toBuffer();
    const uploaded = await convertBufferToMarkdown(document, "images.docx", async image => {
      expect(image.buffer.subarray(0, 8).toString("hex")).toEqual("89504e470d0a1a0a");
      return "https://example.test/uploaded.png";
    });
    expect(uploaded.markdown).toContain("Before image");
    expect(uploaded.markdown).toContain("![](https://example.test/uploaded.png)");
    expect(uploaded.markdown).toContain("After image");
    expect(uploaded.markdown.indexOf("Before image")).toBeLessThan(uploaded.markdown.indexOf("![]("));
    expect(uploaded.markdown.indexOf("![](")).toBeLessThan(uploaded.markdown.indexOf("After image"));
    await expect(convertBufferToMarkdown(document, "images.docx", async () => null)).rejects.toThrow("Could not upload embedded image");
  });

  const documentXml = `<?xml version="1.0"?>
    <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
                xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
      <w:body>
        <w:p><w:r><w:rPr><w:b/></w:rPr><w:t>February 2026 Committee Meeting Agenda</w:t></w:r></w:p>
        <w:p>
          <w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Zoom Link: </w:t></w:r>
          <w:hyperlink r:id="rId2"><w:r><w:t>Join the meeting</w:t></w:r></w:hyperlink>
        </w:p>
        <w:p><w:r><w:t xml:space="preserve">Developed since last meeting: onboarding </w:t></w:r><w:hyperlink r:id="rId3"><w:r><w:t>group.ngx-ramblers.org.uk</w:t></w:r></w:hyperlink></w:p>
        <w:p><w:r><w:t>The Ramblers' Association is a registered charity (England and Wales no 1093577).</w:t></w:r></w:p>
      </w:body>
    </w:document>`;

  const relationshipsXml = `<?xml version="1.0"?>
    <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
      <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://us06web.zoom.us/j/3706479967" TargetMode="External"/>
      <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://www.group.ngx-ramblers.org.uk/" TargetMode="External"/>
    </Relationships>`;

  it("preserves embedded hyperlinks as markdown links", async () => {
    const result = await convertBufferToMarkdown(minimalDocx(documentXml, relationshipsXml), "agenda.docx");
    expect(result.markdown).toContain("[Join the meeting](https://us06web.zoom.us/j/3706479967)");
    expect(result.markdown).toContain("[group.ngx-ramblers.org.uk](https://www.group.ngx-ramblers.org.uk/)");
  });

  it("promotes the leading bold paragraph to the title and suggests it", async () => {
    const result = await convertBufferToMarkdown(minimalDocx(documentXml, relationshipsXml), "agenda.docx");
    expect(result.markdown.startsWith("# February 2026 Committee Meeting Agenda")).toBe(true);
    expect(result.suggestedTitle).toEqual("February 2026 Committee Meeting Agenda");
  });

  it("keeps the bold label ahead of a link and strips charity boilerplate", async () => {
    const result = await convertBufferToMarkdown(minimalDocx(documentXml, relationshipsXml), "agenda.docx");
    expect(result.markdown).toContain("**Zoom Link:** [Join the meeting]");
    expect(result.markdown).not.toContain("registered charity");
  });

  it("converts Word tables to markdown tables, keeping rows that contain emails", async () => {
    const tableDocumentXml = `<?xml version="1.0"?>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:body>
          <w:tbl>
            <w:tr>
              <w:tc><w:p><w:r><w:t>Date</w:t></w:r></w:p></w:tc>
              <w:tc><w:p><w:r><w:t>Walk</w:t></w:r></w:p></w:tc>
              <w:tc><w:p><w:r><w:t>Leader</w:t></w:r></w:p></w:tc>
            </w:tr>
            <w:tr>
              <w:tc><w:p><w:r><w:t>Wed 01/10</w:t></w:r></w:p></w:tc>
              <w:tc><w:p><w:r><w:t>Shoreham Circular</w:t></w:r></w:p><w:p><w:r><w:t>10 miles</w:t></w:r></w:p></w:tc>
              <w:tc><w:p><w:r><w:t>mike@example.com</w:t></w:r></w:p></w:tc>
            </w:tr>
          </w:tbl>
        </w:body>
      </w:document>`;
    const emptyRelationships = `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>`;
    const result = await convertBufferToMarkdown(minimalDocx(tableDocumentXml, emptyRelationships), "programme.docx");
    expect(result.markdown).toContain("| Date | Walk | Leader |");
    expect(result.markdown).toContain("| --- | --- | --- |");
    expect(result.markdown).toContain("| Wed 01/10 | Shoreham Circular 10 miles | mike@example.com |");
  });

  it("declines old binary .doc files with a clear message", async () => {
    await expect(convertBufferToMarkdown(Buffer.from("legacy"), "minutes.doc")).rejects.toThrow("not supported");
  });
});
