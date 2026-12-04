import { Type } from "@angular/core";
import { ScheduledTaskSummary } from "./scheduled-task.model";

export interface ScheduledTaskContent {
  title: string;
  component: Type<unknown>;
  inputs: (task: ScheduledTaskSummary) => Record<string, unknown>;
}
