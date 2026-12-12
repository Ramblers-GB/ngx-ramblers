import { Component, inject, OnDestroy, OnInit } from "@angular/core";
import { ActivatedRoute } from "@angular/router";
import { BsModalService } from "ngx-bootstrap/modal";
import { NgxLoggerLevel } from "ngx-logger";
import { Subscription } from "rxjs";
import { LoginModalComponent } from "../pages/login/login-modal/login-modal.component";
import { Logger, LoggerFactory } from "../services/logger-factory.service";
import { MemberLoginService } from "../services/member/member-login.service";
import { UrlService } from "../services/url.service";
import { StoredValue } from "../models/ui-actions.model";
import { QUERY_ID, queryValueFrom } from "../functions/query-params";

@Component({
    selector: "app-login",
    template: ""
})
export class LoginComponent implements OnInit, OnDestroy {

  private logger: Logger = inject(LoggerFactory).createLogger("LoginComponent", NgxLoggerLevel.ERROR);
  private modalService = inject(BsModalService);
  private memberLoginService = inject(MemberLoginService);
  private urlService = inject(UrlService);
  route = inject(ActivatedRoute);
  private subscriptions: Subscription[] = [];

  ngOnInit() {
    this.logger.debug("constructed");
    const redirect = queryValueFrom(this.route.snapshot.queryParamMap, StoredValue.REDIRECT, QUERY_ID);
    if (redirect && this.memberLoginService.memberLoggedIn()) {
      this.urlService.navigateAfterLogin(redirect);
    } else {
      this.modalService.show(LoginModalComponent, {initialState: {redirect}});
    }
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
  }

}
