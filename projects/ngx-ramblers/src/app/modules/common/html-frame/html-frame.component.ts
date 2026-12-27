import { booleanAttribute, Component, ElementRef, inject, Input, OnDestroy, ViewChild } from "@angular/core";
import { DomSanitizer, SafeResourceUrl } from "@angular/platform-browser";
import { isUndefined } from "es-toolkit/compat";
import { EMAIL_FRAME_FIT_STYLES, fitWideEmailContent } from "../../../functions/email-frame-fit";
import { neutraliseUnresolvedMergeFieldUrls, pointViewInBrowserLinksAt } from "../../../functions/email-merge-field-urls";

@Component({
  selector: "app-html-frame",
  imports: [],
  styles: [`
    :host
      display: block
      min-width: 0
      max-width: 100%
  `],
  template: `
    @if (url) {
      <iframe
        #frame
        title="Message content"
        tabindex="-1"
        scrolling="no"
        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-downloads"
        (load)="onFrameLoad()"
        [src]="url"
        style="display:block;width:100%;border:0;background:#fff;"></iframe>
    }
  `
})
export class HtmlFrameComponent implements OnDestroy {
  private sanitizer = inject(DomSanitizer);

  @ViewChild("frame") frame: ElementRef<HTMLIFrameElement>;

  url: SafeResourceUrl | null = null;
  private objectUrl: string | null = null;
  private viewInBrowserAddress: string | null = null;
  private lastViewInBrowserAddress: string | null = null;
  private lastHtml: string | null = null;
  private lastFitToWidth = false;
  private fitContentToWidth = false;
  private resizeObserver: ResizeObserver | null = null;
  private mutationObserver: MutationObserver | null = null;
  private lastFrameHeight = 0;
  private focusOwner: Element | null = null;
  private frameKeyListener: ((event: KeyboardEvent) => void) | null = null;
  private boundKeyDocument: Document | null = null;
  private parseWatch: number | null = null;

  @Input() set html(value: string) {
    this.renderHtml(value ?? "");
  }

  @Input({transform: booleanAttribute}) set fitToWidth(value: boolean) {
    this.fitContentToWidth = value;
    if (this.lastHtml !== null) {
      this.renderHtml(this.lastHtml);
    }
  }

  @Input() set viewInBrowserUrl(value: string | null) {
    this.viewInBrowserAddress = value || null;
    if (this.lastHtml !== null) {
      this.renderHtml(this.lastHtml);
    }
  }

  private renderHtml(next: string): void {
    const unchanged = next === this.lastHtml
      && this.fitContentToWidth === this.lastFitToWidth
      && this.viewInBrowserAddress === this.lastViewInBrowserAddress
      && !!this.url;
    if (!unchanged) {
      this.lastHtml = next;
      this.lastFitToWidth = this.fitContentToWidth;
      this.lastViewInBrowserAddress = this.viewInBrowserAddress;
      this.focusOwner = document.activeElement;
      this.clearObjectUrl();
      this.objectUrl = this.objectUrlFor(this.wrap(pointViewInBrowserLinksAt(next, this.viewInBrowserAddress)));
      this.url = this.sanitizer.bypassSecurityTrustResourceUrl(this.objectUrl);
      this.sizeOnceParsed(this.objectUrl);
    }
  }

  private sizeOnceParsed(address: string, attemptsLeft = 100): void {
    this.stopParseWatch();
    this.parseWatch = window.setTimeout(() => {
      const doc = this.frame?.nativeElement?.contentDocument;
      if (doc?.URL === address && doc.readyState !== "loading") {
        this.resize();
      } else if (attemptsLeft > 0) {
        this.sizeOnceParsed(address, attemptsLeft - 1);
      }
    }, 100);
  }

  private stopParseWatch(): void {
    if (this.parseWatch !== null) {
      window.clearTimeout(this.parseWatch);
      this.parseWatch = null;
    }
  }

  onFrameLoad(): void {
    this.resize();
    const frame = this.frame?.nativeElement;
    const owner = this.focusOwner;
    const doc = frame?.contentDocument;
    if (doc) {
      this.bindFrameKeys(doc);
    }
    if (frame && document.activeElement === frame && owner instanceof HTMLElement && owner !== frame) {
      owner.focus();
    }
  }

  private bindFrameKeys(doc: Document): void {
    this.unbindFrameKeys();
    this.frameKeyListener = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      const editing = !!target?.closest?.("input, textarea, select, [contenteditable]");
      const mailboxKey = event.key === "Delete" || event.key === "Backspace" || event.key === "ArrowDown" || event.key === "ArrowUp";
      if (mailboxKey && !editing && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        window.dispatchEvent(new KeyboardEvent("keydown", {
          key: event.key,
          shiftKey: event.shiftKey,
          bubbles: true
        }));
      }
    };
    doc.addEventListener("keydown", this.frameKeyListener);
    this.boundKeyDocument = doc;
  }

  private unbindFrameKeys(): void {
    if (this.boundKeyDocument && this.frameKeyListener) {
      this.boundKeyDocument.removeEventListener("keydown", this.frameKeyListener);
    }
    this.boundKeyDocument = null;
    this.frameKeyListener = null;
  }

  private objectUrlFor(document: string): string {
    return URL.createObjectURL(new Blob([document], {type: "text/html"}));
  }

  private wrap(html: string): string {
    const body = neutraliseUnresolvedMergeFieldUrls(html);
    const base = `<base href="${window.location.origin}/" target="_blank">`;
    const shrink = this.fitContentToWidth ? EMAIL_FRAME_FIT_STYLES : "img{max-width:100%;height:auto;}table{max-width:100%;}";
    const reset = `<style>html,body{margin:0;padding:0;background:#fff;overflow:visible;}blockquote{border-left:4px solid #9bc8ab;margin:16px 0;padding:12px 20px;background-color:#f7fbf8;color:#343a40;font-style:italic;}blockquote p:first-child{margin-top:0;}blockquote p:last-child{margin-bottom:0;}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-family:inherit;}body{overflow-wrap:anywhere;transform-origin:0 0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;line-height:1.5;}${shrink}</style>`;
    return `<!doctype html><html><head><meta charset="utf-8">${base}${reset}</head><body>${body}</body></html>`;
  }

  resize(): void {
    const frame = this.frame?.nativeElement;
    const doc = frame?.contentDocument;
    const applyHeight = () => {
      if (!frame || !doc?.body) {
      } else {
        doc.body.style.transform = "";
        doc.body.style.overflow = "visible";
        doc.documentElement.style.overflow = "visible";
        if (this.fitContentToWidth && frame.clientWidth) {
          fitWideEmailContent(doc.body, frame.clientWidth);
        }
        const childWidths = Array.from(doc.body.children).map(element => Math.max(
          (element as HTMLElement).scrollWidth || 0,
          (element as HTMLElement).offsetWidth || 0
        ));
        const contentWidth = [doc.body.scrollWidth, doc.documentElement.scrollWidth, ...childWidths]
          .reduce((widest, width) => Math.max(widest, width || 0), 1);
        const contentHeight = Math.max(doc.body.scrollHeight, doc.body.offsetHeight, doc.documentElement.scrollHeight);
        const frameWidth = frame.clientWidth || contentWidth;
        const scale = this.fitContentToWidth && contentWidth > frameWidth ? frameWidth / contentWidth : 1;
        if (scale < 1) {
          doc.body.style.transform = `scale(${scale})`;
        }
        if (this.fitContentToWidth) {
          doc.documentElement.style.overflow = "hidden";
        }
        const nextHeight = Math.ceil(contentHeight * scale);
        if (nextHeight > 0 && nextHeight !== this.lastFrameHeight) {
          this.lastFrameHeight = nextHeight;
          frame.style.height = `${nextHeight}px`;
        }
      }
    };
    this.clearObservers();
    if (doc?.body && !isUndefined(ResizeObserver)) {
      this.resizeObserver = new ResizeObserver(() => applyHeight());
      this.resizeObserver.observe(doc.body);
      this.resizeObserver.observe(frame);
    }
    doc?.querySelectorAll("img").forEach(image => image.addEventListener("load", applyHeight, {once: true}));
    window.setTimeout(applyHeight, 0);
  }

  ngOnDestroy(): void {
    this.stopParseWatch();
    this.unbindFrameKeys();
    this.clearObservers();
    this.clearObjectUrl();
  }

  private clearObjectUrl(): void {
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }  }

  private clearObservers(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.mutationObserver?.disconnect();
    this.mutationObserver = null;
  }
}
