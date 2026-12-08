import { HttpClient } from "@angular/common/http";
import { inject, Injectable } from "@angular/core";
import { NgxLoggerLevel } from "ngx-logger";
import { AdminAlertAudience, AdminAlertAudienceRecipients, AdminAlertRecipient } from "../models/admin-alerts.model";
import { RecipientAddressMode } from "../models/email-composer.model";
import { ApiResponse } from "../models/api-response.model";
import { CommonDataService } from "./common-data-service";
import { Logger, LoggerFactory } from "./logger-factory.service";

@Injectable({providedIn: "root"})
export class AdminAlertsService {
  private logger: Logger = inject(LoggerFactory).createLogger("AdminAlertsService", NgxLoggerLevel.ERROR);
  private http = inject(HttpClient);
  private commonDataService = inject(CommonDataService);
  private baseUrl = "api/admin-alerts";

  private recipientsUrl(audience: AdminAlertAudience): string {
    return `${this.baseUrl}/recipients?audience=${audience}`;
  }

  private withDefaults(response: Partial<AdminAlertAudienceRecipients>): AdminAlertAudienceRecipients {
    return {
      recipients: response?.recipients || [],
      recipientAddressMode: response?.recipientAddressMode || RecipientAddressMode.COMMITTEE_ROLE
    };
  }

  async recipients(audience: AdminAlertAudience = AdminAlertAudience.OPERATIONS): Promise<AdminAlertAudienceRecipients> {
    return this.withDefaults((await this.commonDataService.responseFrom(
      this.logger,
      this.http.get<ApiResponse>(this.recipientsUrl(audience))
    )).response);
  }

  async setRecipients(recipients: AdminAlertRecipient[], recipientAddressMode: RecipientAddressMode, audience: AdminAlertAudience = AdminAlertAudience.OPERATIONS): Promise<AdminAlertAudienceRecipients> {
    return this.withDefaults((await this.commonDataService.responseFrom(
      this.logger,
      this.http.put<ApiResponse>(this.recipientsUrl(audience), {recipients, recipientAddressMode})
    )).response);
  }
}
