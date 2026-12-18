import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { ReplaySubject } from "rxjs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemberSyncPolicy, MemberSyncPolicyMode } from "../../../../models/member-sync-policy.model";
import { LoggerFactory } from "../../../../services/logger-factory.service";
import { MemberSyncPolicyService } from "../../../../services/member/member-sync-policy.service";
import { MemberSyncPolicySettings } from "./member-sync-policy-settings";

describe("MemberSyncPolicySettings", () => {
  const policies = new ReplaySubject<MemberSyncPolicy>(1);

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MemberSyncPolicySettings],
      providers: [
        provideRouter([]),
        {provide: MemberSyncPolicyService, useValue: {refresh: vi.fn().mockResolvedValue(undefined), events: () => policies, setLocal: vi.fn()}},
        {provide: LoggerFactory, useValue: {createLogger: () => ({info: vi.fn(), error: vi.fn()})}}
      ]
    });
  });

  async function shownChoices(policy: MemberSyncPolicy): Promise<Record<string, string>> {
    policies.next(policy);
    const fixture = TestBed.createComponent(MemberSyncPolicySettings);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const rows: HTMLTableRowElement[] = Array.from(fixture.nativeElement.querySelectorAll("tbody tr"));
    return rows.reduce((shown, row) => {
      const select: HTMLSelectElement = row.querySelector("select");
      return select ? {...shown, [select.getAttribute("aria-label")]: select.options[select.selectedIndex]?.text?.trim()} : shown;
    }, {} as Record<string, string>);
  }

  it("shows each field's own rule when the site has made no choices, and does not offer fields we work out ourselves", async () => {
    const shown = await shownChoices({overrides: {}});
    expect(shown["First Name"]).toBe("Our value, unless we don't have a value");
    expect(shown["Membership Expiry Date"]).toBe("Head Office's value, unless they send nothing");
    expect(Object.values(shown)).not.toContain("Always Head Office value");
    expect(Object.keys(shown)).not.toContain("Group Member");
  });

  it("shows Always Head Office value for a field the site has chosen it for", async () => {
    const shown = await shownChoices({overrides: {firstName: MemberSyncPolicyMode.ALWAYS_APPLY_HEAD_OFFICE}});
    expect(shown["First Name"]).toBe("Always Head Office value");
  });
});
