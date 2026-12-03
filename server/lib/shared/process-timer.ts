import debug from "debug";
import { friendlyDuration } from "../../../projects/ngx-ramblers/src/app/functions/durations";
import { dateTimeNowAsValue } from "./dates";

export class ProcessTimer {
  private startTime: number;
  private debugLog: debug.Debugger | null;
  private processName: string;

  constructor(processName: string, debugLog?: debug.Debugger) {
    this.processName = processName;
    this.startTime = dateTimeNowAsValue();
    this.debugLog = debugLog || null;
    if (this.debugLog) {
      this.debugLog(`${this.processName}:started`);
    }
  }

  elapsed(): number {
    return dateTimeNowAsValue() - this.startTime;
  }

  elapsedFormatted(): string {
    return friendlyDuration(this.elapsed());
  }

  log(message: string): void {
    if (this.debugLog) {
      this.debugLog(`${this.processName}:${message} (${this.elapsedFormatted()})`);
    }
  }

  complete(message?: string): string {
    const elapsed = this.elapsedFormatted();
    const completeMessage = message
      ? `${this.processName}:${message} in ${elapsed}`
      : `${this.processName}:completed in ${elapsed}`;
    if (this.debugLog) {
      this.debugLog(completeMessage);
    }
    return completeMessage;
  }

  reset(): void {
    this.startTime = dateTimeNowAsValue();
  }

  toString(): string {
    return this.elapsedFormatted();
  }
}

export function createProcessTimer(processName: string, debugLog?: debug.Debugger): ProcessTimer {
  return new ProcessTimer(processName, debugLog);
}
