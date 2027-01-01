import fs from "fs";
import os from "os";
import path from "path";
import { randomUUID } from "crypto";
import { FlyMachineMode } from "../../../projects/ngx-ramblers/src/app/models/environment-config.model";
import { FlyAppConfigOptions } from "./fly.model";
import { parseMemoryMb } from "./fly-commands";

export function sleepWhenIdleConfiguration(configuration: string): string {
  return configuration
    .replace(/^(\s*auto_stop_machines\s*=\s*).*$/gm, (_line, setting) => `${setting}"suspend"`)
    .replace(/^(\s*min_machines_running\s*=\s*).*$/gm, (_line, setting) => `${setting}0`);
}

export function vmMemoryConfiguration(configuration: string, memory: string): string {
  return configuration.replace(/^(\s*memory\s*=\s*).*$/m, (_line, setting) => `${setting}"${parseMemoryMb(memory)}mb"`);
}

export function flyAppConfiguration(configuration: string, options: FlyAppConfigOptions): string {
  const withMemory = options.memory ? vmMemoryConfiguration(configuration, options.memory) : configuration;
  return options.flyMachines === FlyMachineMode.SLEEP_WHEN_IDLE ? sleepWhenIdleConfiguration(withMemory) : withMemory;
}

export function flyAppConfigNeedsRewrite(options: FlyAppConfigOptions): boolean {
  return !!options.memory || options.flyMachines === FlyMachineMode.SLEEP_WHEN_IDLE;
}

export async function withFlyAppConfiguration(source: string, options: FlyAppConfigOptions, deploy: (configurationPath: string) => Promise<void>): Promise<void> {
  if (flyAppConfigNeedsRewrite(options)) {
    const temporary = path.join(os.tmpdir(), `fly-app-config-${randomUUID()}.toml`);
    try {
      fs.writeFileSync(temporary, flyAppConfiguration(fs.readFileSync(source, "utf8"), options));
      await deploy(temporary);
    } finally {
      if (fs.existsSync(temporary)) {
        fs.unlinkSync(temporary);
      }
    }
  } else {
    await deploy(source);
  }
}
