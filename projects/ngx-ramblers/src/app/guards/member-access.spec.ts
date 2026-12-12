import { TestBed } from "@angular/core/testing";
import { Router, RouterStateSnapshot } from "@angular/router";
import { AdminAuthGuard, MemberAdminAuthGuard } from "./admin-auth-guard";
import { LoggedInGuard } from "./admin-login-guard";
import { CommitteeAuthGuard } from "./committee-auth-guard";
import { EmailComposerAuthGuard } from "./email-composer-auth-guard";
import { MemberLoginService } from "../services/member/member-login.service";
import { StoredValue } from "../models/ui-actions.model";

describe("guards for pages that need a login", () => {
  const login = {memberLoggedIn: vi.fn(), allowEmailComposer: vi.fn(), allowCommittee: vi.fn(), isAdmin: vi.fn(), allowMemberAdminEdits: vi.fn()};
  const permissions = [login.allowEmailComposer, login.allowCommittee, login.isAdmin, login.allowMemberAdminEdits];
  const router = {navigate: vi.fn()};
  const url = "/admin/email-composer?draft-id=draft-one&tab=compose";
  const permissionGuards = [
    {name: "EmailComposerAuthGuard", guard: EmailComposerAuthGuard},
    {name: "CommitteeAuthGuard", guard: CommitteeAuthGuard},
    {name: "AdminAuthGuard", guard: AdminAuthGuard},
    {name: "MemberAdminAuthGuard", guard: MemberAdminAuthGuard}
  ];

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({providers: [
      {provide: MemberLoginService, useValue: login},
      {provide: Router, useValue: router}
    ]});
  });

  function access(guard: typeof LoggedInGuard): boolean {
    return TestBed.runInInjectionContext(() => guard(null, {url} as RouterStateSnapshot));
  }

  [...permissionGuards, {name: "LoggedInGuard", guard: LoggedInGuard}].forEach(({name, guard}) => {
    it(`${name} sends a logged out visitor to log in and keeps the whole link`, () => {
      login.memberLoggedIn.mockReturnValue(false);
      expect(access(guard)).toBe(false);
      expect(router.navigate).toHaveBeenCalledExactlyOnceWith(["/login"], {queryParams: {[StoredValue.REDIRECT]: url}});
    });

    it(`${name} opens the page without asking a permitted member to log in again`, () => {
      login.memberLoggedIn.mockReturnValue(true);
      permissions.forEach(permission => permission.mockReturnValue(true));
      expect(access(guard)).toBe(true);
      expect(router.navigate).not.toHaveBeenCalled();
    });
  });

  permissionGuards.forEach(({name, guard}) => {
    it(`${name} sends a logged in member without permission to the home page`, () => {
      login.memberLoggedIn.mockReturnValue(true);
      permissions.forEach(permission => permission.mockReturnValue(false));
      expect(access(guard)).toBe(false);
      expect(router.navigate).toHaveBeenCalledExactlyOnceWith(["/"]);
    });
  });
});
