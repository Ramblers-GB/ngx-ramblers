const TABLE_STRUCTURE = "table,thead,tbody,tfoot,tr";
const FITTED_ATTRIBUTE = "data-fitted";
const WIDTH_LIMIT_PROPERTY = "--email-width-limit";
const WIDTH_LIMIT = `var(${WIDTH_LIMIT_PROPERTY}, 100vw)`;
const SMALLEST_READABLE_ZOOM = 0.7;

export const EMAIL_FRAME_FIT_STYLES = `img{max-width:100vw;height:auto;}table{overflow-wrap:break-word;}td,th{min-width:0!important;}`;

function elementWidth(element: HTMLElement): number {
  return Math.max(element.offsetWidth || 0, element.scrollWidth || 0);
}

function elementsWiderThan(body: HTMLElement, available: number): HTMLElement[] {
  return Array.from(body.querySelectorAll<HTMLElement>("*")).filter(element => elementWidth(element) > available);
}

function outermost(elements: HTMLElement[]): HTMLElement[] {
  return elements.reduce<HTMLElement[]>((kept, element) => kept.at(-1)?.contains(element) ? kept : kept.concat(element), []);
}

function innermost(elements: HTMLElement[]): HTMLElement[] {
  return elements.filter((element, index) => !element.contains(elements[index + 1] ?? null));
}

function outermostWideTables(body: HTMLElement, available: number): HTMLElement[] {
  return outermost(elementsWiderThan(body, available).filter(element => element.matches("table")));
}

function roomFor(table: HTMLElement, available: number): number {
  const parent = table.parentElement;
  const style = parent?.ownerDocument.defaultView?.getComputedStyle(parent);
  const inside = (parent?.clientWidth || 0) - (parseFloat(style?.paddingLeft) || 0) - (parseFloat(style?.paddingRight) || 0);
  return inside > 0 ? Math.min(inside, available) : available;
}

function scaleToRoom(table: HTMLElement, available: number): void {
  const width = elementWidth(table);
  const room = roomFor(table, available);
  table.style.setProperty("min-width", `${width}px`, "important");
  table.style.setProperty(WIDTH_LIMIT_PROPERTY, `${width}px`);
  table.style.setProperty("zoom", `${room / width}`);
  table.setAttribute(FITTED_ATTRIBUTE, "");
}

function undoScaling(table: HTMLElement): void {
  table.style.removeProperty("zoom");
  table.style.removeProperty(WIDTH_LIMIT_PROPERTY);
  table.removeAttribute(FITTED_ATTRIBUTE);
  relaxFixedWidth(table);
}

function relaxFixedWidth(element: HTMLElement): void {
  const whiteSpace = element.ownerDocument.defaultView?.getComputedStyle(element).whiteSpace;
  element.style.setProperty("min-width", "0", "important");
  element.style.setProperty("max-width", element.matches("img") ? "100vw" : WIDTH_LIMIT, "important");
  if (whiteSpace === "nowrap") {
    element.style.setProperty("white-space", "normal", "important");
  } else if (whiteSpace === "pre") {
    element.style.setProperty("white-space", "pre-wrap", "important");
  }
}

export function fitWideEmailContent(body: HTMLElement, available: number): void {
  body.querySelectorAll<HTMLElement>(`[${FITTED_ATTRIBUTE}]`).forEach(undoScaling);
  elementsWiderThan(body, available).forEach(relaxFixedWidth);
  innermost(elementsWiderThan(body, available))
    .filter(element => !element.matches(TABLE_STRUCTURE))
    .forEach(element => element.style.setProperty("overflow-wrap", "anywhere", "important"));
  outermostWideTables(body, available)
    .filter(table => available / elementWidth(table) < SMALLEST_READABLE_ZOOM)
    .forEach(table => table.style.setProperty("overflow-wrap", "anywhere", "important"));
  outermostWideTables(body, available).forEach(table => scaleToRoom(table, available));
}
