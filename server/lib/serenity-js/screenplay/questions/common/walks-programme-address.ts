import { Question } from "@serenity-js/core";
import { Environment } from "../../../../../../projects/ngx-ramblers/src/app/models/environment.model";
import { walksProgrammePathFor } from "../../../../shared/cms-client";

export const walksProgrammeAddress = (): Question<Promise<string>> =>
  Question.about("the address of the walks programme", async () => `/${await walksProgrammePathFor(process.env[Environment.BASE_URL])}`);
