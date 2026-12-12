import { RouterStateSnapshot } from "@angular/router";
import { memberAccess } from "./member-access";

export function EmailComposerAuthGuard(_route: unknown, state: RouterStateSnapshot): boolean {
  return memberAccess(login => login.allowEmailComposer(), state.url);
}
