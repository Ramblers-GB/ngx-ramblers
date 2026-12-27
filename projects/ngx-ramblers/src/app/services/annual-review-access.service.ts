import { inject, Injectable } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { annualReviewsEnabled } from "../functions/annual-review-access";
import { MemberLoginService } from "./member/member-login.service";
import { SystemConfigService } from "./system/system-config.service";

@Injectable({
  providedIn: "root"
})
export class AnnualReviewAccessService {
  private memberLoginService = inject(MemberLoginService);
  private systemConfig = toSignal(inject(SystemConfigService).events());

  available(): boolean {
    return annualReviewsEnabled(this.systemConfig()) && this.memberLoginService.allowAnnualReviewAdmin();
  }
}
