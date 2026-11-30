import { ImapFlow } from "imapflow";
import { chunk } from "es-toolkit/compat";
import {
  InboxImportSource,
  InboxImportSourceFolder,
  InboxImportSourceMessage,
  InboxImportSourceSummary
} from "../../../projects/ngx-ramblers/src/app/models/inbox-import.model";

const FETCH_BATCH_SIZE = 20;
const NO_SELECT_FLAGS = ["\\Noselect", "\\NonExistent"];

export function importClient(source: InboxImportSource, password: string): ImapFlow {
  return new ImapFlow({
    host: source.host,
    port: source.port,
    secure: source.secure,
    auth: {user: source.username, pass: password},
    logger: false,
    connectionTimeout: 30000,
    greetingTimeout: 20000,
    socketTimeout: 300000
  });
}

export async function withImportClient<T>(source: InboxImportSource, password: string, action: (client: ImapFlow) => Promise<T>): Promise<T> {
  const client = importClient(source, password);
  client.on("error", () => undefined);
  await client.connect();
  try {
    return await action(client);
  } finally {
    await client.logout().catch(() => client.close());
  }
}

export async function listSourceFolders(client: ImapFlow): Promise<InboxImportSourceFolder[]> {
  const listed = await client.list({statusQuery: {messages: true, uidValidity: true}});
  return listed.map(entry => ({
    path: entry.path,
    delimiter: entry.delimiter || "/",
    specialUse: entry.specialUse ?? null,
    noSelect: NO_SELECT_FLAGS.some(flag => entry.flags?.has(flag)),
    messageCount: entry.status?.messages ?? 0,
    uidValidity: entry.status?.uidValidity !== undefined && entry.status?.uidValidity !== null ? String(entry.status.uidValidity) : null,
    sizeBytes: null
  }));
}

function mailboxIsEmpty(client: ImapFlow): boolean {
  return !client.mailbox || client.mailbox.exists === 0;
}

export async function sourceFolderSummary(client: ImapFlow, path: string): Promise<InboxImportSourceSummary> {
  const lock = await client.getMailboxLock(path, {readOnly: true});
  try {
    if (mailboxIsEmpty(client)) {
      return {messageIds: [], sizeBytes: 0};
    } else {
      const messages = await client.fetchAll("1:*", {uid: true, size: true, envelope: true});
      return {
        messageIds: messages.map(message => message.envelope?.messageId).filter((messageId): messageId is string => Boolean(messageId)),
        sizeBytes: messages.reduce((total, message) => total + (message.size ?? 0), 0)
      };
    }
  } finally {
    lock.release();
  }
}

export async function copySourceFolder(
  client: ImapFlow,
  path: string,
  afterUid: number,
  retryUids: number[],
  handle: (message: InboxImportSourceMessage) => Promise<void>,
  shouldStop: () => Promise<boolean>
): Promise<boolean> {
  const lock = await client.getMailboxLock(path, {readOnly: true});
  try {
    if (mailboxIsEmpty(client)) {
      return true;
    } else {
      const found = await client.search({uid: `${afterUid + 1}:*`}, {uid: true});
      const uids = [...new Set([...retryUids.filter(uid => uid <= afterUid), ...(found || []).filter(uid => uid > afterUid)])].sort((first, second) => first - second);
      const processBatches = async (batches: number[][]): Promise<boolean> => {
        if (batches.length === 0) {
          return true;
        } else if (await shouldStop()) {
          return false;
        } else {
          const fetched = await client.fetchAll(batches[0].join(","), {uid: true, source: true, flags: true}, {uid: true});
          await fetched.sort((first, second) => first.uid - second.uid).reduce<Promise<void>>(async (previous, message) => {
            await previous;
            await handle({
              uid: message.uid,
              source: message.source ? Uint8Array.from(message.source) : null,
              flags: Array.from(message.flags ?? [])
            });
          }, Promise.resolve());
          return processBatches(batches.slice(1));
        }
      };
      return processBatches(chunk(uids, FETCH_BATCH_SIZE));
    }
  } finally {
    lock.release();
  }
}
