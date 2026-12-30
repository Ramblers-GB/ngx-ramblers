import { TestBed } from "@angular/core/testing";
import { Subject, Subscription } from "rxjs";
import { LoggerTestingModule } from "ngx-logger/testing";
import { RamblersPublishStatusComponent } from "./ramblers-publish-status";
import { RamblersPublishQueueService } from "../../../services/walks/ramblers-publish-queue.service";
import { WalkDisplayService } from "../walk-display.service";
import { BroadcastService } from "../../../services/broadcast-service";
import { RamblersPublishQueueStatus } from "../../../models/ramblers-publish-queue.model";

describe("RamblersPublishStatusComponent", () => {
  const saved = new Subject<any>();
  const publishQueueService = {walkStatus: vi.fn()};
  const display = {walkPopulationLocal: vi.fn(), allowEdits: vi.fn()};
  const broadcastService = {on: (_type: any, callback: any): Subscription => saved.subscribe(callback)};
  const status = (entryStatus: RamblersPublishQueueStatus, problems: string[] = [], automatic = true) =>
    ({automatic, paused: false, entry: {id: "entry-1", walkId: "walk-1", title: "Hill walk", status: entryStatus, problems}});

  const render = async (walk: any = {id: "walk-1"}) => {
    const fixture = TestBed.createComponent(RamblersPublishStatusComponent);
    fixture.componentRef.setInput("walk", walk);
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve));
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    display.walkPopulationLocal.mockReturnValue(true);
    display.allowEdits.mockReturnValue(true);
    TestBed.configureTestingModule({
      imports: [RamblersPublishStatusComponent, LoggerTestingModule],
      providers: [
        {provide: RamblersPublishQueueService, useValue: publishQueueService},
        {provide: WalkDisplayService, useValue: display},
        {provide: BroadcastService, useValue: broadcastService}
      ]
    });
  });

  it("lists what needs fixing", async () => {
    publishQueueService.walkStatus.mockResolvedValue(status(RamblersPublishQueueStatus.NEEDS_FIXING, ["Distance is missing"]));
    const fixture = await render();
    expect(fixture.nativeElement.querySelector(".alert-warning").textContent).toContain("Distance is missing");
  });

  it("shows a walk that is waiting without a warning", async () => {
    publishQueueService.walkStatus.mockResolvedValue(status(RamblersPublishQueueStatus.WAITING));
    const fixture = await render();
    expect(fixture.nativeElement.querySelector(".alert-warning")).toBeNull();
    expect(fixture.nativeElement.querySelector("p")).not.toBeNull();
  });

  it("shows nothing when walks are published manually", async () => {
    publishQueueService.walkStatus.mockResolvedValue(status(RamblersPublishQueueStatus.WAITING, [], false));
    const fixture = await render();
    expect(fixture.nativeElement.textContent.trim()).toBe("");
  });

  it("does not ask for the status when the member cannot edit the walk", async () => {
    display.allowEdits.mockReturnValue(false);
    await render();
    expect(publishQueueService.walkStatus).not.toHaveBeenCalled();
  });

  it("reads the status again when this walk is saved, but not when another is", async () => {
    publishQueueService.walkStatus.mockResolvedValue(status(RamblersPublishQueueStatus.WAITING));
    await render();
    saved.next({data: {id: "walk-2"}});
    expect(publishQueueService.walkStatus).toHaveBeenCalledTimes(1);
    saved.next({data: {id: "walk-1"}});
    expect(publishQueueService.walkStatus).toHaveBeenCalledTimes(2);
  });
});
