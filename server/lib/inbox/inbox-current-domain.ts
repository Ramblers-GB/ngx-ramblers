import mongoose from "mongoose";
import { ConfigKey } from "../../../projects/ngx-ramblers/src/app/models/config.model";
import { InboxMessage } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { committeeDomainAfterMove, inboxMessageOnDomain, inboxMessageUsesDomain, ngxRamblersMailDomain } from "../../../projects/ngx-ramblers/src/app/functions/rewrite-mail-domain";
import * as config from "../mongo/controllers/config";

const DATABASE_PREFIX = /^ngx-ramblers-/;

export function formerMailDomain(databaseName: string | null | undefined): string | null {
  return DATABASE_PREFIX.test(databaseName || "") ? ngxRamblersMailDomain(databaseName.replace(DATABASE_PREFIX, "")) : null;
}

export async function withCurrentMailDomain(message: InboxMessage, databaseName: string | null = mongoose.connection.name): Promise<InboxMessage> {
  const oldDomain = formerMailDomain(databaseName);
  if (!oldDomain || !inboxMessageUsesDomain(message, oldDomain)) {
    return message;
  } else {
    const newDomain = committeeDomainAfterMove((await config.queryKey(ConfigKey.COMMITTEE))?.value, oldDomain);
    return newDomain ? inboxMessageOnDomain(message, oldDomain, newDomain) : message;
  }
}
