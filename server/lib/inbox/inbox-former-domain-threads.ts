import { Db, MongoClient } from "mongodb";
import { uniq } from "es-toolkit/compat";
import { ConfigKey } from "../../../projects/ngx-ramblers/src/app/models/config.model";
import { CommitteeConfig, CommitteeMember } from "../../../projects/ngx-ramblers/src/app/models/committee.model";
import { INBOX_GENERAL_ROLE_TYPE_PREFIX, InboxMessage, InboxMessageDirection, InboxReaderProvider, InboxThread, InboxThreadFolder } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { roleReceivesFormerDomainMail } from "../../../projects/ngx-ramblers/src/app/functions/rewrite-mail-domain";
import { CONFIG_COLLECTION, INBOX_MESSAGES_COLLECTION, INBOX_THREADS_COLLECTION } from "../mongo/migrations/shared/collection-names";
import { imapUidTrackingEnabled } from "../mail-client/mail-client-imap-uid-hooks";
import { synchroniseImapThreadUids } from "../mail-client/mail-client-imap-uid-store";

export function soleRoleTypeFor(messages: Pick<InboxMessage, "deliveryRecipients">[], roles: CommitteeMember[]): string | null {
  const deliveredEmails = messages.flatMap(message => (message.deliveryRecipients ?? []).map(address => address.email).filter(Boolean));
  const roleTypes = uniq(roles
    .filter(role => !role.vacant && !!role.email && deliveredEmails.some(email => roleReceivesFormerDomainMail(role, email)))
    .map(role => role.type));
  return roleTypes.length === 1 ? roleTypes[0] : null;
}

export async function fileUnassignedThreadsWithTheirRole(db: Db, client: MongoClient): Promise<number> {
  const committeeDocument = await db.collection(CONFIG_COLLECTION).findOne({key: ConfigKey.COMMITTEE});
  const roles = (committeeDocument?.value as CommitteeConfig)?.roles ?? [];
  const threads = await db.collection<InboxThread>(INBOX_THREADS_COLLECTION)
    .find({roleType: {$regex: `^${INBOX_GENERAL_ROLE_TYPE_PREFIX}`}, folder: {$ne: InboxThreadFolder.JUNK}, userFolderId: null})
    .project<{_id: InboxThread["id"]}>({_id: 1})
    .toArray();
  const messages = threads.length === 0 ? [] : await db.collection<InboxMessage>(INBOX_MESSAGES_COLLECTION)
    .find({threadId: {$in: threads.map(thread => thread._id.toString())}, direction: InboxMessageDirection.INBOUND, externalSource: InboxReaderProvider.CLOUDFLARE_INGRESS})
    .project<Pick<InboxMessage, "threadId" | "deliveryRecipients">>({threadId: 1, deliveryRecipients: 1})
    .toArray();
  const moves = threads
    .map(thread => ({id: thread._id, roleType: soleRoleTypeFor(messages.filter(message => message.threadId === thread._id.toString()), roles)}))
    .filter(move => !!move.roleType);
  const results = await Promise.all(moves.map(move => db.collection(INBOX_THREADS_COLLECTION).updateOne({_id: move.id as never}, {$set: {roleType: move.roleType}})));
  if (moves.length > 0 && await imapUidTrackingEnabled(db)) {
    await synchroniseImapThreadUids(db, client, moves.map(move => move.id.toString()));
  }
  return results.reduce((total, result) => total + result.modifiedCount, 0);
}
