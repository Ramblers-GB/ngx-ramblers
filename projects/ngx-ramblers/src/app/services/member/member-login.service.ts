import { inject, Injectable } from "@angular/core";
import { isEmpty } from "es-toolkit/compat";
import { NgxLoggerLevel } from "ngx-logger";
import { AuthService } from "../../auth/auth.service";
import { Logger, LoggerFactory } from "../logger-factory.service";
import { UrlService } from "../url.service";
import { MemberCookie } from "../../models/member.model";
import { annualReviewAdminAllowed } from "../../functions/annual-review-access";
import { volunteerAdminAllowed } from "../../functions/volunteer-management";
import { ViewAsService } from "./view-as.service";
import { EmailedAccessService } from "../committee/emailed-access.service";
import { emailComposerAllowed } from "../../functions/member-send-eligibility";

@Injectable({
  providedIn: "root"
})

export class MemberLoginService {

  private logger: Logger = inject(LoggerFactory).createLogger("MemberLoginService", NgxLoggerLevel.ERROR);
  private authService = inject(AuthService);
  private urlService = inject(UrlService);
  private viewAsService = inject(ViewAsService);
  private emailedAccessService = inject(EmailedAccessService);

  emailedAccessActive(): boolean {
    return this.emailedAccessService.active();
  }

  loggedInMember(): MemberCookie {
    const viewed = this.viewAsService.viewedCookie();
    const loggedInMember = viewed ?? this.authService.parseAuthToken() as MemberCookie;
    this.logger.debug("loggedInMember", loggedInMember);
    return loggedInMember;
  }

  allowContentEdits() {
    return this.loggedInMember().contentAdmin;
  }

  allowAnnualReviewAdmin(): boolean {
    return annualReviewAdminAllowed(this.loggedInMember());
  }

  allowMemberAdminEdits() {
    return this.loggedInMember().memberAdmin;
  }

  allowFinanceAdmin() {
    return this.loggedInMember().financeAdmin;
  }

  allowCommittee() {
    return this.loggedInMember().committee;
  }

  allowTreasuryAdmin() {
    return this.loggedInMember().treasuryAdmin;
  }

  allowFileAdmin() {
    return this.loggedInMember().fileAdmin;
  }

  memberLoggedIn() {
    return !isEmpty(this.loggedInMember());
  }

  showLoginPromptWithRouteParameter(routeParameter) {
    if (this.urlService.hasRouteParameter(routeParameter) && !this.memberLoggedIn()) {
      this.urlService.navigateTo(["login"]);
    }
  }

  allowWalkAdminEdits(): boolean {
    return this.loggedInMember().walkAdmin;
  }

  allowVolunteerAdminEdits(): boolean {
    return volunteerAdminAllowed(this.loggedInMember());
  }

  allowSocialAdminEdits() {
    return this.loggedInMember().socialAdmin;
  }

  allowEmailComposer(): boolean {
    return emailComposerAllowed(this.loggedInMember());
  }

  isAdmin(): boolean {
    return this.allowCommittee() ||
      this.allowContentEdits() ||
      this.allowMemberAdminEdits() ||
      this.allowFinanceAdmin() ||
      this.allowTreasuryAdmin() ||
      this.allowFileAdmin() ||
      this.allowWalkAdminEdits() ||
      this.allowVolunteerAdminEdits() ||
      this.allowSocialAdminEdits();
  }

}
