import { isString, omit } from "es-toolkit/compat";
import { InboxMessage, InboxThread, InboxThreadFolder } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { isInboxThreadMongoId } from "../../../projects/ngx-ramblers/src/app/functions/inbox-thread";
import { BatchTransactionalSendRequest } from "../../../projects/ngx-ramblers/src/app/models/email-composer.model";
import { inboxMessage as inboxMessageModel } from "../mongo/models/inbox-message";
import { inboxThread as inboxThreadModel } from "../mongo/models/inbox-thread";
import { inboxAccessForMember, junkThreadVisible } from "./inbox-access";
import { defaultTenantSlug } from "./inbox-aliases";
import { buildReplyHeaders } from "./inbox-message-import";

export async function withStoredReplyHeaders(request: BatchTransactionalSendRequest): Promise<BatchTransactionalSendRequest> {
  const context = request?.inboxReplyContext;
  if (!context) {
    return request;
  } else {
    const messageId = context.inboxMessageId || context.inReplyTo;
    const original = isString(context.threadId) && isString(messageId) && messageId
      ? await inboxMessageModel.findOne({threadId: context.threadId, messageId}).select("messageId references subject").lean() as InboxMessage | null
      : null;
    if (original) {
      const {inReplyTo, references} = buildReplyHeaders({...original, references: original.references ?? []});
      return {...request, inboxReplyContext: {...context, inboxMessageId: original.messageId, inReplyTo, references}};
    } else {
      return omit(request, ["inboxReplyContext"]) as BatchTransactionalSendRequest;
    }
  }
}

export async function readableReplyRoleType(threadId: string | null | undefined, memberId: string | null): Promise<string | null> {
  if (memberId && threadId && isInboxThreadMongoId(threadId)) {
    const [access, thread] = await Promise.all([
      inboxAccessForMember({memberId}),
      inboxThreadModel.findOne({_id: threadId, tenantSlug: defaultTenantSlug()}).lean() as Promise<InboxThread | null>
    ]);
    const readable = !!thread && (thread.folder === InboxThreadFolder.JUNK
      ? junkThreadVisible(access, thread.roleType)
      : access.roleTypes.includes(thread.roleType));
    return readable ? thread.roleType : null;
  } else {
    return null;
  }
}
