import { inject } from "@angular/core";
import { Router } from "@angular/router";
import { MemberLoginService } from "../services/member/member-login.service";
import { loginQueryParams } from "../functions/login-redirect";

export function memberAccess(permitted: (memberLoginService: MemberLoginService) => boolean, url: string): boolean {
  const memberLoginService: MemberLoginService = inject(MemberLoginService);
  const router: Router = inject(Router);

  const loggedIn = memberLoginService.memberLoggedIn();
  const allowed = loggedIn && !!permitted(memberLoginService);
  if (!loggedIn) {
    router.navigate(["/login"], {queryParams: loginQueryParams(url)});
  } else if (!allowed) {
    router.navigate(["/"]);
  }
  return allowed;
}
