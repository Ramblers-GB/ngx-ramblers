import { inject, Injectable } from "@angular/core";
import { InboxMessage, InboxAttachment } from "../../models/inbox.model";
import { savedStraightToInbox } from "../../functions/contact-us-delivery";
import { withoutUnresolvedViewInBrowserLinks } from "../../functions/email-merge-field-urls";
import { StringUtilsService } from "../string-utils.service";
import { UrlService } from "../url.service";
@Injectable()
export class InboxMessageRenderingService {
  private stringUtils = inject(StringUtilsService);
  private urlService = inject(UrlService);
  private messagePreviewById = new Map<string, string>();
  private visibleAttachmentsById = new Map<string, InboxAttachment[]>();
  private renderableBodyById = new Map<string, string>();
  prepare(messages: InboxMessage[]): void {
    this.messagePreviewById = new Map(messages.map(message => [message.messageId, this.buildMessagePreview(message)]));
    this.visibleAttachmentsById = new Map(messages.map(message => [message.messageId, this.buildVisibleAttachments(message)]));
    this.renderableBodyById = new Map(messages.map(message => [message.messageId, this.buildRenderableBody(message)]));
  }
  prepareMessage(message: InboxMessage): void {
    this.messagePreviewById.set(message.messageId, this.buildMessagePreview(message));
    this.visibleAttachmentsById.set(message.messageId, this.buildVisibleAttachments(message));
    this.renderableBodyById.set(message.messageId, this.buildRenderableBody(message));
  }
  messagePreview(message: InboxMessage): string {
    return this.messagePreviewById.get(message.messageId) ?? this.buildMessagePreview(message);
  }
  private buildMessagePreview(message: InboxMessage): string {
    const raw = !message.bodyHtmlDeferred && message.bodyHtml?.trim() ? this.displayedHtml(message) : (message.bodyText ?? "");
    const cleaned = this.stringUtils.htmlToPlainText(raw)
      .replace(/[^{}]*\{[^{}]*:[^{}]*\}/g, " ");
    return cleaned.replace(/\s+/g, " ").trim().slice(0, 500);
  }
  renderableBody(message: InboxMessage): string {
    return this.renderableBodyById.get(message.messageId) ?? this.buildRenderableBody(message);
  }
  private displayedHtml(message: InboxMessage): string {
    return savedStraightToInbox(message.messageId) ? withoutUnresolvedViewInBrowserLinks(message.bodyHtml) : message.bodyHtml;
  }
  private buildRenderableBody(message: InboxMessage): string {
    if (message.bodyHtml) {
      return this.resolveInlineImages(this.displayedHtml(message), message.attachments);
    }
    else {
      if (message.bodyText) {
        return `<pre>${message.bodyText}</pre>`;
      }
      else {
        return "<em>(empty message body)</em>";
      }
    }
  }
  visibleAttachments(message: InboxMessage): InboxAttachment[] {
    return this.visibleAttachmentsById.get(message.messageId) ?? this.buildVisibleAttachments(message);
  }
  private buildVisibleAttachments(message: InboxMessage): InboxAttachment[] {
    const bodyHtml = (message.bodyHtml || "").toLowerCase();
    return (message.attachments ?? []).filter(attachment => attachment.s3Key
      && !(attachment.contentId && bodyHtml.includes(`cid:${attachment.contentId.trim().toLowerCase()}`)));
  }
  attachmentUrl(attachment: InboxAttachment): string {
    return this.urlService.resourceRelativePathForAWSFileName(attachment.s3Key);
  }
  private resolveInlineImages(html: string, attachments: InboxAttachment[]): string {
    const inlineImages = (attachments ?? []).filter(attachment => attachment.contentId && attachment.s3Key);
    if (inlineImages.length === 0) {
      return html;
    }
    else {
      return html.replace(/(["'])cid:([^"']+)\1/gi, (match, quote, cid) => {
        const target = cid.trim().toLowerCase();
        const attachment = inlineImages.find(candidate => candidate.contentId?.toLowerCase() === target);
        return attachment ? `${quote}${this.urlService.resourceRelativePathForAWSFileName(attachment.s3Key)}${quote}` : match;
      });
    }
  }
}
