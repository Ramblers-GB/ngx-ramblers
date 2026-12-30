import { inject, Injectable } from "@angular/core";
import { NgxLoggerLevel } from "ngx-logger";
import { Logger, LoggerFactory } from "./logger-factory.service";
import { GroupEvent } from "../models/group-event.model";
import { Metadata } from "../models/ramblers-walks-manager.model";
import { combinedFeatures } from "../functions/walks/event-features";

@Injectable({
  providedIn: "root"
})
export class FeaturesService {

  private logger: Logger = inject(LoggerFactory).createLogger("FeaturesService", NgxLoggerLevel.ERROR);

  public combinedFeatures(groupEvent: GroupEvent): Metadata[] {
    return combinedFeatures(groupEvent);
  }

}
