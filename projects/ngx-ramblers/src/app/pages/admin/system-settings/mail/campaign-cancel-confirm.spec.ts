import { TestBed } from "@angular/core/testing";
import { describe, expect, it, vi } from "vitest";
import { BrevoCampaignProgress } from "../../../../models/brevo-campaign-queue.model";
import { MailService } from "../../../../services/mail/mail.service";
import { StringUtilsService } from "../../../../services/string-utils.service";
import { MailCampaignQueueComponent } from "./mail-campaign-queue";

describe("cancelling the rest of a campaign", () => {
  const campaign = {id: 7, subject: "Summer walks", name: "summer", sent: 10, remaining: 5, status: "suspended"} as BrevoCampaignProgress;
  const summary = {emailsSentToday: 10, remainingAllowanceToday: 0, pendingCampaigns: [campaign], completedCampaigns: []};

  it("asks first, and only cancels once confirmed", async () => {
    const mailService = {campaignQueueSummary: vi.fn().mockResolvedValue(summary), cancelCampaign: vi.fn().mockResolvedValue({...summary, pendingCampaigns: []})};
    TestBed.configureTestingModule({providers: [
      {provide: MailService, useValue: mailService},
      {provide: StringUtilsService, useValue: {pluraliseWithCount: (count: number, word: string) => `${count} ${word}s`}}
    ]});
    TestBed.overrideComponent(MailCampaignQueueComponent, {set: {template: `<app-campaign-cancel-confirm [campaign]="cancelling" [busy]="busy" (confirmed)="cancel($event)" (dismissed)="cancelling = null"/>`}});
    const fixture = TestBed.createComponent(MailCampaignQueueComponent);
    const instance = fixture.componentInstance as any;
    const buttons = (): HTMLButtonElement[] => Array.from(fixture.nativeElement.querySelectorAll("button"));
    const show = () => {
      instance.cancelling = campaign;
      fixture.changeDetectorRef.detectChanges();
    };
    fixture.detectChanges();
    await fixture.whenStable();
    expect(buttons()).toEqual([]);
    show();
    expect(fixture.nativeElement.textContent).toContain("5 recipients still waiting will not be sent this email");
    buttons()[1].click();
    fixture.changeDetectorRef.detectChanges();
    expect(buttons()).toEqual([]);
    expect(mailService.cancelCampaign).not.toHaveBeenCalled();
    show();
    buttons()[0].click();
    await fixture.whenStable();
    expect(mailService.cancelCampaign).toHaveBeenCalledWith(7);
    expect(instance.cancelling).toBeNull();
  });
});
