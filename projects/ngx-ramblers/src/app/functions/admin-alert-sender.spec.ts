import { CommitteeMember, EmailDerivation } from "../models/committee.model";
import { adminAlertSender, ALERT_SENDER_NAME, PLATFORM_ALERT_SENDER_EMAIL, supportRoleIn } from "./admin-alert-sender";

describe("adminAlertSender", () => {
  const role = (type: string, email: string, description = "", vacant = false) => ({type, email, description, vacant, fullName: ""} as CommitteeMember);
  const sender = (email: string, active = true) => ({email, name: "Someone", active});
  const kentDomain = [{domainName: "kentramblers.org.uk", authenticated: true}];

  it("sends from the site's technical support role", () => {
    const roles = [role("chair", "chair@kentramblers.org.uk"), role("system-administrator", "nick.barrett@kentramblers.org.uk", "Website Support & Area Editor")];
    expect(adminAlertSender(roles, [], kentDomain)).toEqual({email: "nick.barrett@kentramblers.org.uk", name: ALERT_SENDER_NAME});
  });

  it("prefers technical support to another support role", () => {
    const roles = [role("website-support", "angela@fhramblers.org.uk"), role("technical-support", "nick@fhramblers.org.uk")];
    expect(adminAlertSender(roles, [], [{domainName: "fhramblers.org.uk", authenticated: true}]).email).toBe("nick@fhramblers.org.uk");
  });

  it("prefers a support role to a webmaster role", () => {
    const roles = [role("webmaster", "charlie@bolton.ngx-ramblers.org.uk"), role("support", "nick@bolton.ngx-ramblers.org.uk")];
    expect(adminAlertSender(roles, [], [{domainName: "bolton.ngx-ramblers.org.uk", authenticated: true}]).email).toBe("nick@bolton.ngx-ramblers.org.uk");
  });

  it("uses the webmaster when there is no support role", () => {
    const roles = [role("webmaster", "webmaster@pvramblers.org.uk")];
    expect(adminAlertSender(roles, [], [{domainName: "pvramblers.org.uk", authenticated: true}]).email).toBe("webmaster@pvramblers.org.uk");
  });

  it("skips vacant roles and addresses the Brevo account cannot send from", () => {
    const roles = [role("webmaster", "", "", true), role("support", "someone@blueyonder.co.uk"), role("webmaster", "webmaster@medwayramblers.org.uk")];
    expect(adminAlertSender(roles, [sender("webmaster@medwayramblers.org.uk")], []).email).toBe("webmaster@medwayramblers.org.uk");
  });

  it("falls back to the platform sender when no webmaster or support role can be used", () => {
    expect(adminAlertSender([role("chairman", "chair@ekwg.co.uk")], [], [{domainName: "ekwg.co.uk", authenticated: true}]).email).toBe(PLATFORM_ALERT_SENDER_EMAIL);
  });

  it("does not treat the membership secretary's support role as technical support", () => {
    const roles = [role("membership-secretary-support", "membership-support@example.org.uk", "Membership Secretary Support"), role("webmaster", "webmaster@example.org.uk")];
    expect(adminAlertSender(roles, [], [{domainName: "example.org.uk", authenticated: true}]).email).toBe("webmaster@example.org.uk");
  });

  it("sends from a vacant role whose address is the role's own", () => {
    const roles = [{...role("technical-support", "technical-support@example.org.uk", "Technical Support", true), emailDerivation: EmailDerivation.ROLE}];
    expect(adminAlertSender(roles, [], [{domainName: "example.org.uk", authenticated: true}]).email).toBe("technical-support@example.org.uk");
  });
});

describe("supportRoleIn", () => {
  const role = (type: string, description: string) => ({type, description, email: null, fullName: ""} as CommitteeMember);

  it("finds technical support, NGX support and plain support roles", () => {
    expect(supportRoleIn([role("chair", "Chair"), role("technical-support", "Technical Support")])?.type).toBe("technical-support");
    expect(supportRoleIn([role("support-pat-lee", "Support")])?.type).toBe("support-pat-lee");
    expect(supportRoleIn([role("ngx-support", "NGX Support")])?.type).toBe("ngx-support");
  });

  it("does not count membership support or the webmaster", () => {
    expect(supportRoleIn([role("membership-secretary-support", "Membership Secretary Support"), role("webmaster", "Webmaster")])).toBeNull();
  });
});
