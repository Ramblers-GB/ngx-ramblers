import { Environment } from "../../../projects/ngx-ramblers/src/app/models/environment.model";

export function runningOnFlyMachine(): boolean {
  return Boolean(process.env[Environment.FLY_MACHINE_ID]);
}
