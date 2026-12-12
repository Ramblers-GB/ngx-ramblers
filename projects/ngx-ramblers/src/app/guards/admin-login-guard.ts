import { RouterStateSnapshot } from "@angular/router";
import { memberAccess } from "./member-access";

export function LoggedInGuard(_route: unknown, state: RouterStateSnapshot): boolean {
  return memberAccess(() => true, state.url);
}
