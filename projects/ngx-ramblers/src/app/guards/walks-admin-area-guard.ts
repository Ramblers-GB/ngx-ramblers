import { inject } from "@angular/core";
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree } from "@angular/router";
import { first, map, Observable } from "rxjs";
import { PageService } from "../services/page.service";
import { SystemConfigService } from "../services/system/system-config.service";
import { walksAdminPath, WalksAdminSegment } from "../models/walks-route-paths.model";

export function walksRoutesRedirect(): Observable<UrlTree> {
  const router: Router = inject(Router);
  const pageService: PageService = inject(PageService);
  return inject(SystemConfigService).events().pipe(
    first(),
    map(() => router.parseUrl(pageService.walksAdminLink(WalksAdminSegment.ROUTES) || "/"))
  );
}

export function WalksAdminAreaGuard(_route: ActivatedRouteSnapshot, state: RouterStateSnapshot): Observable<boolean | UrlTree> {
  const router: Router = inject(Router);
  const pageService: PageService = inject(PageService);
  return inject(SystemConfigService).events().pipe(
    first(),
    map(() => {
      const requestedArea = state.url.split(/[/?#]/).filter(Boolean)[0];
      const walksArea = pageService.walksArea(requestedArea);
      return walksArea === requestedArea || router.parseUrl("/" + walksAdminPath(walksArea));
    })
  );
}
