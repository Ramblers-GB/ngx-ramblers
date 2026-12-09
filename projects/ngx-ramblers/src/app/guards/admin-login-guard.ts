import { inject } from "@angular/core";
import { Router, RouterStateSnapshot } from "@angular/router";
import { MemberLoginService } from "../services/member/member-login.service";
import { StoredValue } from "../models/ui-actions.model";
import { encodedQueryParams, QUERY_ID } from "../functions/query-params";

export function LoggedInGuard(_route: unknown, state: RouterStateSnapshot): boolean {
  const memberLoginService: MemberLoginService = inject(MemberLoginService);
  const router: Router = inject(Router);

  const allowed = memberLoginService.memberLoggedIn();
  if (!allowed) {
    router.navigate(["/login"], {queryParams: encodedQueryParams({[StoredValue.REDIRECT]: state.url}, {[StoredValue.REDIRECT]: QUERY_ID})});
  }
  return allowed;
}
