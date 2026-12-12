import { TestBed } from "@angular/core/testing";
import { ActivatedRoute, convertToParamMap } from "@angular/router";
import { BsModalService } from "ngx-bootstrap/modal";
import { LoggerTestingModule } from "ngx-logger/testing";
import { LoginComponent } from "./login.component";
import { LoginModalComponent } from "../pages/login/login-modal/login-modal.component";
import { MemberLoginService } from "../services/member/member-login.service";
import { UrlService } from "../services/url.service";
import { StoredValue } from "../models/ui-actions.model";

describe("LoginComponent", () => {
  const login = {memberLoggedIn: vi.fn()};
  const urlService = {navigateAfterLogin: vi.fn()};
  const modalService = {show: vi.fn()};
  const page = "/admin/email-composer?draft-id=draft-one";

  beforeEach(() => vi.resetAllMocks());

  function open(redirect: string | null) {
    TestBed.configureTestingModule({imports: [LoggerTestingModule, LoginComponent], providers: [
      {provide: MemberLoginService, useValue: login},
      {provide: UrlService, useValue: urlService},
      {provide: BsModalService, useValue: modalService},
      {provide: ActivatedRoute, useValue: {snapshot: {queryParamMap: convertToParamMap(redirect ? {[StoredValue.REDIRECT]: redirect} : {})}}}
    ]});
    TestBed.createComponent(LoginComponent).detectChanges();
  }

  it("goes straight to the requested page when already logged in", () => {
    login.memberLoggedIn.mockReturnValue(true);
    open(page);
    expect(urlService.navigateAfterLogin).toHaveBeenCalledExactlyOnceWith(page);
    expect(modalService.show).not.toHaveBeenCalled();
  });

  it("asks a logged out visitor to log in and remembers the requested page", () => {
    login.memberLoggedIn.mockReturnValue(false);
    open(page);
    expect(urlService.navigateAfterLogin).not.toHaveBeenCalled();
    expect(modalService.show).toHaveBeenCalledExactlyOnceWith(LoginModalComponent, {initialState: {redirect: page}});
  });

  it("shows the login form when no page was requested", () => {
    login.memberLoggedIn.mockReturnValue(true);
    open(null);
    expect(modalService.show).toHaveBeenCalledExactlyOnceWith(LoginModalComponent, {initialState: {redirect: null}});
  });
});
