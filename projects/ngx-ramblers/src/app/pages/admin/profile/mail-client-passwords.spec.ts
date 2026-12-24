import {ComponentFixture, TestBed} from "@angular/core/testing";
import {provideRouter} from "@angular/router";
import {LoggerTestingModule} from "ngx-logger/testing";
import {vi} from "vitest";
import {MailClientPasswordsComponent} from "./mail-client-passwords";
import {MailClientConnectionSettings, MailClientCredentialView} from "../../../models/mail-client.model";
import {MailClientService} from "../../../services/mail/mail-client.service";

const settings: MailClientConnectionSettings = {
  enabled: true,
  host: "mail.group.example.org.uk",
  imapPort: 993,
  smtpPort: 465,
  imapSecure: true,
  smtpSecure: true,
  usernameHint: "chair@group.example.org.uk",
  allowedFromAddresses: ["chair@group.example.org.uk"]
};
const credential: MailClientCredentialView = {id: "credential-1", label: "Mail apps", createdAt: 1790000000000, lastUsedAt: null};
const ALREADY_CREATED = "You already have an application password";

describe("application password on External Email Setup", () => {
  const credentials = vi.fn();
  const createCredential = vi.fn();
  const revokeCredential = vi.fn();

  beforeEach(() => {
    credentials.mockReset().mockResolvedValue([]);
    createCredential.mockReset().mockResolvedValue({credential, secret: "fictional-secret"});
    revokeCredential.mockReset().mockResolvedValue({revoked: true});
    TestBed.configureTestingModule({
      imports: [MailClientPasswordsComponent, LoggerTestingModule],
      providers: [
        provideRouter([]),
        {provide: MailClientService, useValue: {settings: vi.fn().mockResolvedValue(settings), credentials, createCredential, revokeCredential}}
      ]
    });
  });

  async function render(): Promise<ComponentFixture<MailClientPasswordsComponent>> {
    const fixture = TestBed.createComponent(MailClientPasswordsComponent);
    await fixture.componentInstance.refresh();
    fixture.componentRef.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    return fixture;
  }

  async function settle(fixture: ComponentFixture<MailClientPasswordsComponent>): Promise<void> {
    fixture.componentRef.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
  }

  function createButton(fixture: ComponentFixture<MailClientPasswordsComponent>): HTMLButtonElement | null {
    const buttons: HTMLButtonElement[] = [...fixture.nativeElement.querySelectorAll("button")];
    return buttons.find(button => button.textContent.includes("Create application password")) || null;
  }

  it("offers the create button when there is no application password", async () => {
    const fixture = await render();
    expect(createButton(fixture)).not.toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain(ALREADY_CREATED);
  });

  it("explains why there is no create button when a password already exists, and brings it back once revoked", async () => {
    credentials.mockResolvedValue([credential]);
    const fixture = await render();
    expect(createButton(fixture)).toBeNull();
    expect(fixture.nativeElement.textContent).toContain(ALREADY_CREATED);
    expect(fixture.nativeElement.textContent).toContain("Find your application password");
    credentials.mockResolvedValue([]);
    await fixture.componentInstance.revoke(credential);
    await settle(fixture);
    expect(createButton(fixture)).not.toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain(ALREADY_CREATED);
  });

  it("shows the new password rather than the explanation straight after creating one", async () => {
    const fixture = await render();
    credentials.mockResolvedValue([credential]);
    await fixture.componentInstance.create();
    await settle(fixture);
    expect(createButton(fixture)).toBeNull();
    expect(fixture.nativeElement.textContent).toContain("Application password created");
    expect(fixture.nativeElement.textContent).not.toContain(ALREADY_CREATED);
  });
});
