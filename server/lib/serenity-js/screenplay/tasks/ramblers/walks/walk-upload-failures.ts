import { Interaction } from "@serenity-js/core";
import path from "path";
import { WalkUploadFailure } from "../../../../../../../projects/ngx-ramblers/src/app/models/ramblers-walks-manager.model";
import { Environment } from "../../../../../../../projects/ngx-ramblers/src/app/models/environment.model";
import { UploadedWalkRow } from "../../../../../models/walk-upload-metadata";
import { saveWalkUploadFailures } from "../../../../../ramblers/walk-upload-failures-file";
import { failuresMessage } from "./upload-job-walks";

export class WalkUploadFailures {
  private failures: WalkUploadFailure[] = [];

  add(walk: UploadedWalkRow, problem: string): void {
    this.failures = [...this.failures, {localWalkId: walk.localWalkId, date: walk.date, title: walk.title, problem}];
  }

  all(): WalkUploadFailure[] {
    return this.failures;
  }

  reported(): Interaction {
    return Interaction.where("#actor reports any walks that could not be uploaded", () => {
      saveWalkUploadFailures(path.dirname(process.env[Environment.RAMBLERS_METADATA_FILE]), this.failures);
      if (this.failures.length > 0) {
        throw new Error(failuresMessage(this.failures));
      }
    });
  }
}
