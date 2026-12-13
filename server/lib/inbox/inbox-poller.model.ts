import { EmailCompositionDocument } from "../../../projects/ngx-ramblers/src/app/models/email-composer.model";
import { InboxAliasConfig } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";

export interface SentBodyCheck {
  updatedAt: number;
  checkedAt: number;
}

export interface MissingSentComposition {
  composition: EmailCompositionDocument;
  alias: InboxAliasConfig | undefined;
  compositionId: string;
}
