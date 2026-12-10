import { ImapFlow } from "imapflow";
import {
  InboxImportSource,
  InboxImportSourceFolder,
  InboxImportSourceSummary
} from "../../../projects/ngx-ramblers/src/app/models/inbox-import.model";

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

