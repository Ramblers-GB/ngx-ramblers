import { BuiltInRole, CommitteeConfig, CommitteeMember } from "../../../projects/ngx-ramblers/src/app/models/committee.model";
import { ConfigKey } from "../../../projects/ngx-ramblers/src/app/models/config.model";
import { RamblersPublishMode } from "../../../projects/ngx-ramblers/src/app/models/ramblers-publish-queue.model";
import { EventPopulation } from "../../../projects/ngx-ramblers/src/app/models/system.model";
import { WalksConfig } from "../../../projects/ngx-ramblers/src/app/models/walks-config.model";
import { ramblersPublishConfigFrom } from "../../../projects/ngx-ramblers/src/app/functions/walks/ramblers-publish-config";
import { systemConfig } from "../config/system-config";
import { queryKey } from "../mongo/controllers/config";
import { RamblersPublishSettings } from "./ramblers-publish-queue.model";

export async function ramblersPublishSettings(): Promise<RamblersPublishSettings> {
  const [system, walksDocument] = await Promise.all([systemConfig(), queryKey(ConfigKey.WALKS)]);
  const walks = walksDocument?.value as WalksConfig;
  const publishConfig = ramblersPublishConfigFrom(walks);
  return {
    ...publishConfig,
    automatic: publishConfig.mode === RamblersPublishMode.AUTOMATIC && system?.group?.walkPopulation === EventPopulation.LOCAL,
    system,
    walks
  };
}

export async function walksCoordinator(): Promise<CommitteeMember | null> {
  const committee = (await queryKey(ConfigKey.COMMITTEE))?.value as CommitteeConfig;
  return committee?.roles?.find(role => role.builtInRoleMappings?.includes(BuiltInRole.WALKS_CO_ORDINATOR) && !role.vacant) || null;
}
