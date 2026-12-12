import { RouterStateSnapshot } from "@angular/router";
import { memberAccess } from "./member-access";

export function CommitteeAuthGuard(_route: unknown, state: RouterStateSnapshot): boolean {
  return memberAccess(login => login.allowCommittee(), state.url);
}
