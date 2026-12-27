import { inject } from "@angular/core";
import { Router, RouterStateSnapshot } from "@angular/router";
import { VolunteerManagementService } from "../services/volunteer-management.service";
import { Observable, of } from "rxjs";
import { catchError, map, take, tap } from "rxjs/operators";
import { MemberLoginService } from "../services/member/member-login.service";
import { SystemConfig } from "../models/system.model";
import { SystemConfigService } from "../services/system/system-config.service";
import { annualReviewsEnabled } from "../functions/annual-review-access";
import { volunteerManagementEnabled } from "../functions/volunteer-management";
import { loginQueryParams } from "../functions/login-redirect";
import { memberAccess } from "./member-access";

export function AdminAuthGuard(_route: unknown, state: RouterStateSnapshot): boolean {
  return memberAccess(login => login.isAdmin(), state.url);
}

export function MemberAdminAuthGuard(_route: unknown, state: RouterStateSnapshot): boolean {
  return memberAccess(login => login.allowMemberAdminEdits(), state.url);
}

export function ContentLandingAuthGuard(_route: unknown, state: RouterStateSnapshot): boolean {
  return memberAccess(login => login.isAdmin() || login.allowAnnualReviewAdmin(), state.url);
}

export function AnnualReviewAdminAuthGuard(_route: unknown, state: RouterStateSnapshot): boolean {
  return memberAccess(login => login.allowAnnualReviewAdmin(), state.url);
}

function featureEnabled(enabledFor: (config: SystemConfig) => boolean): Observable<boolean> {
  const router: Router = inject(Router);
  const systemConfigService: SystemConfigService = inject(SystemConfigService);
  return systemConfigService.events().pipe(
    map(config => enabledFor(config)),
    take(1),
    tap(enabled => {
      if (!enabled) {
        router.navigate(["/"]);
      }
    })
  );
}

export function VolunteerFeatureGuard(): Observable<boolean> {
  return featureEnabled(volunteerManagementEnabled);
}

export function AnnualReviewsFeatureGuard(): Observable<boolean> {
  return featureEnabled(annualReviewsEnabled);
}

export function VolunteerAdminAuthGuard(_route: unknown, state: RouterStateSnapshot): boolean | Observable<boolean> {
  const memberLoginService: MemberLoginService = inject(MemberLoginService);
  const router: Router = inject(Router);
  const volunteerManagementService: VolunteerManagementService = inject(VolunteerManagementService);
  if (memberLoginService.allowVolunteerAdminEdits()) {
    return true;
  } else if (memberLoginService.memberLoggedIn()) {
    return volunteerManagementService.access().pipe(
      map(scope => scope.allGroups || scope.rightsOfWayGroupCodes.length > 0),
      catchError(() => of(false)),
      tap(allowed => {
        if (!allowed) {
          router.navigate(["/"]);
        }
      })
    );
  } else {
    router.navigate(["/login"], {queryParams: loginQueryParams(state.url)});
    return false;
  }
}
