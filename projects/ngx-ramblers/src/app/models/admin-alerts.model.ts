import { RecipientAddressMode } from "./email-composer.model";

export interface AdminAlertRecipient {
  email: string;
  name: string;
  exactAddress?: boolean;
}

export enum AdminAlertAudience {
  OPERATIONS = "operations",
  MEMBERSHIP = "membership"
}

export interface AdminAlertsConfiguration {
  recipients: AdminAlertRecipient[];
  membershipRecipients?: AdminAlertRecipient[];
  recipientAddressModes?: Partial<Record<AdminAlertAudience, RecipientAddressMode>>;
}

export interface AdminAlertAudienceRecipients {
  recipients: AdminAlertRecipient[];
  recipientAddressMode: RecipientAddressMode;
}

export interface AdminAlertAudienceDetail {
  field: keyof AdminAlertsConfiguration;
  heading: string;
  description: string;
  emptyMessage: string;
  fallback?: AdminAlertAudience;
}

export const ADMIN_ALERT_AUDIENCES: Record<AdminAlertAudience, AdminAlertAudienceDetail> = {
  [AdminAlertAudience.OPERATIONS]: {
    field: "recipients",
    heading: "Admin alert emails",
    description: "Operations alerts go only to the people listed here: scheduled task problems, failed backups or restores, and memory restarts.",
    emptyMessage: "Operations problems will be logged on the server only."
  },
  [AdminAlertAudience.MEMBERSHIP]: {
    field: "membershipRecipients",
    heading: "Membership alert emails",
    description: "Problems with member loads go to the people listed here, such as a safeguard stopping a load.",
    emptyMessage: "Membership alerts go to the admin alert recipients instead.",
    fallback: AdminAlertAudience.OPERATIONS
  }
};
