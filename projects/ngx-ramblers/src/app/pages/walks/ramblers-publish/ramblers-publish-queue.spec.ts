import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { LoggerTestingModule } from "ngx-logger/testing";
import { RamblersPublishQueueComponent } from "./ramblers-publish-queue";
import { RamblersPublishQueueService } from "../../../services/walks/ramblers-publish-queue.service";
import { NotifierService } from "../../../services/notifier.service";
import { WalkDisplayService } from "../walk-display.service";
import { RamblersPublishQueueStatus } from "../../../models/ramblers-publish-queue.model";

describe("RamblersPublishQueueComponent", () => {
  const publishQueueService = {queue: vi.fn(), pause: vi.fn(), retry: vi.fn(), remove: vi.fn()};
  const notify = {hide: vi.fn(), error: vi.fn()};
  const entry = (overrides: object = {}) => ({
    id: "entry-1", walkId: "walk-1", title: "Hill walk", walkDate: "2030-08-02T10:00:00+01:00", status: RamblersPublishQueueStatus.WAITING,
    dueAt: 1, savedAt: 1, savedByName: "Alex Reed", attempts: 0, problems: [], ...overrides
  });
  const summary = (overrides: object = {}) => ({automatic: true, taskTurnedOff: false, paused: false, pausedBy: null, pausedAt: null, entries: [entry()], ...overrides});

  const render = async (initial: object = {}) => {
    publishQueueService.queue.mockResolvedValue(summary(initial));
    const fixture = TestBed.createComponent(RamblersPublishQueueComponent);
    const settle = async () => {
      await fixture.whenStable();
      fixture.changeDetectorRef.markForCheck();
      fixture.detectChanges();
    };
    fixture.detectChanges();
    await settle();
    return {
      settle,
      text: () => fixture.nativeElement.textContent as string,
      click: async (label: string) => {
        fixture.nativeElement.querySelector(`[aria-label="${label}"]`).click();
        await settle();
      },
      button: (label: string) => fixture.nativeElement.querySelector(`[aria-label="${label}"]`)
    };
  };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      imports: [RamblersPublishQueueComponent, LoggerTestingModule],
      providers: [
        provideRouter([]),
        {provide: RamblersPublishQueueService, useValue: publishQueueService},
        {provide: NotifierService, useValue: {createAlertInstance: () => notify}},
        {provide: WalkDisplayService, useValue: {walksArea: () => "events"}}
      ]
    });
  });

  it("lists a walk with its problems", async () => {
    const page = await render({entries: [entry({status: RamblersPublishQueueStatus.FAILED, problems: ["Ramblers does not list it"]})]});
    expect(page.text()).toContain("Hill walk");
    expect(page.text()).toContain("Ramblers does not list it");
  });

  it("says when walks are published manually and does not allow a retry", async () => {
    const page = await render({automatic: false});
    expect(page.text()).toContain("Walks are published manually");
    expect(page.button("Retry Hill walk").disabled).toBe(true);
  });

  it("says when the scheduled task has been turned off", async () => {
    expect((await render({taskTurnedOff: true})).text()).toContain("Publishing is turned off");
    expect((await render()).text()).not.toContain("Publishing is turned off");
  });

  it("retries a walk", async () => {
    publishQueueService.retry.mockResolvedValue(summary());
    const page = await render();
    await page.click("Retry Hill walk");
    expect(publishQueueService.retry).toHaveBeenCalledWith("entry-1");
  });

  it("removes a walk only after confirmation", async () => {
    publishQueueService.remove.mockResolvedValue(summary({entries: []}));
    const page = await render();
    await page.click("Remove Hill walk from the queue");
    expect(publishQueueService.remove).not.toHaveBeenCalled();
    await page.click("Confirm removing Hill walk");
    expect(publishQueueService.remove).toHaveBeenCalledWith("entry-1");
    expect(page.text()).toContain("No walks in the queue");
  });

  it("offers no actions while a walk is uploading", async () => {
    const page = await render({entries: [entry({status: RamblersPublishQueueStatus.UPLOADING})]});
    expect(page.button("Retry Hill walk")).toBeNull();
  });
});
