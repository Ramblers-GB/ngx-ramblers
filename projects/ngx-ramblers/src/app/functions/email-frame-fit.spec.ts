import { describe, expect, it } from "vitest";
import { fitWideEmailContent } from "./email-frame-fit";

const PHONE_WIDTH = 340;

function emailBody(html: string): HTMLElement {
  const doc = document.implementation.createHTMLDocument();
  doc.body.innerHTML = html;
  return doc.body;
}

function withWidth(element: HTMLElement, width: () => number): HTMLElement {
  Object.defineProperty(element, "offsetWidth", {configurable: true, get: width});
  return element;
}

describe("fitWideEmailContent", () => {
  it("scales only the table that is too wide and leaves the message text alone", () => {
    const body = emailBody("<p>Please see below</p><table><tbody><tr><td>Invoice</td></tr></table>");
    const table = withWidth(body.querySelector("table"), () => 400);
    fitWideEmailContent(body, PHONE_WIDTH);
    expect(table.hasAttribute("data-fitted")).toBe(true);
    expect(table.style.getPropertyValue("--email-width-limit")).toBe("400px");
    expect(body.querySelector("p").getAttribute("style")).toBeNull();
    expect(body.getAttribute("style")).toBeNull();
  });

  it("does not scale a table that fits once its fixed width is relaxed", () => {
    const body = emailBody("<table width=\"640\"><tbody><tr><td>Invoice</td></tr></tbody></table>");
    const table = body.querySelector("table");
    withWidth(table, () => table.style.maxWidth ? PHONE_WIDTH : 640);
    fitWideEmailContent(body, PHONE_WIDTH);
    expect(table.style.getPropertyPriority("max-width")).toBe("important");
    expect(table.hasAttribute("data-fitted")).toBe(false);
  });

  it("scales the outer table once when tables are nested", () => {
    const body = emailBody("<table id=\"outer\"><tbody><tr><td><table id=\"inner\"><tbody><tr><td>Invoice</td></tr></tbody></table></td></tr></tbody></table>");
    const outer = withWidth(body.querySelector("#outer"), () => 400);
    const inner = withWidth(body.querySelector("#inner"), () => 400);
    fitWideEmailContent(body, PHONE_WIDTH);
    expect(outer.hasAttribute("data-fitted")).toBe(true);
    expect(inner.hasAttribute("data-fitted")).toBe(false);
  });

  it("removes the scaling when the message has room again", () => {
    const body = emailBody("<table><tbody><tr><td>Invoice</td></tr></tbody></table>");
    const table = withWidth(body.querySelector("table"), () => 400);
    fitWideEmailContent(body, PHONE_WIDTH);
    fitWideEmailContent(body, 800);
    expect(table.hasAttribute("data-fitted")).toBe(false);
    expect(table.style.getPropertyValue("--email-width-limit")).toBe("");
  });

  it("lets a long unbroken line wrap", () => {
    const body = emailBody("<p style=\"white-space: nowrap\">A line that refuses to wrap</p>");
    const paragraph = withWidth(body.querySelector("p"), () => 700);
    document.body.append(paragraph);
    fitWideEmailContent(document.body, PHONE_WIDTH);
    expect(paragraph.style.whiteSpace).toBe("normal");
    paragraph.remove();
  });
});
