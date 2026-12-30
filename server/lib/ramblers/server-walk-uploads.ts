import { ExtendedGroupEvent } from "../../../projects/ngx-ramblers/src/app/models/group-event.model";
import { LocationDetails } from "../../../projects/ngx-ramblers/src/app/models/ramblers-walks-manager.model";
import { RamblersPublishQueueEntry, RamblersWalkUploader } from "../../../projects/ngx-ramblers/src/app/models/ramblers-publish-queue.model";
import { EventPopulation, Ramblers } from "../../../projects/ngx-ramblers/src/app/models/system.model";
import { WalkRiskAssessmentSection, WalksConfig } from "../../../projects/ngx-ramblers/src/app/models/walks-config.model";
import { DisplayedWalk, RamblersWalkIdentity } from "../../../projects/ngx-ramblers/src/app/models/walk.model";
import { formatConfiguredGridReference, storedGridReference } from "../../../projects/ngx-ramblers/src/app/functions/grid-reference";
import { awsImageResourcePath } from "../../../projects/ngx-ramblers/src/app/functions/aws-image-paths";
import { servedImageUrl } from "../../../projects/ngx-ramblers/src/app/functions/walk-images";
import { RamblersWalkUploads, walksManagerContactNameAdvice } from "../../../projects/ngx-ramblers/src/app/functions/walks/ramblers-walk-uploads";
import { configuredRiskAssessmentSections } from "../../../projects/ngx-ramblers/src/app/functions/walks/risk-assessment";
import { siteBaseUrl } from "../config/site-base-url";
import { eventUrlFor } from "../shared/event-url";
import { RamblersPublishSettings, RamblersPublishUploadContext } from "./ramblers-publish-queue.model";
import { walksCoordinator } from "./ramblers-publish-settings";

export class ServerWalkUploads extends RamblersWalkUploads {

  constructor(private context: RamblersPublishUploadContext, private uploadedBy: RamblersWalkUploader) {
    super();
  }

  protected uploadWalksConfig(): WalksConfig {
    return this.context.settings.walks;
  }

  protected uploadRiskAssessmentSections(): WalkRiskAssessmentSection[] {
    const sections = this.context.settings.walks?.riskAssessmentSections;
    return configuredRiskAssessmentSections(sections?.length ? sections : null);
  }

  protected localWalkPopulation(): boolean {
    return this.context.settings.system?.group?.walkPopulation === EventPopulation.LOCAL;
  }

  protected contactNameAdvice(): string {
    return walksManagerContactNameAdvice(this.context.walkAdmin, this.context.coordinator?.fullName || "the Walks Co-ordinator");
  }

  protected publicWalkUrl(walk: ExtendedGroupEvent): string {
    return eventUrlFor(walk, this.context.settings.system?.group, this.context.baseUrl) || "";
  }

  protected uploadGridReference(location: LocationDetails): string {
    return formatConfiguredGridReference(storedGridReference(location), this.context.settings.walks);
  }

  protected uploadImageUrl(url: string): string {
    return /^https?:/i.test(url) ? servedImageUrl(url) : `${this.context.baseUrl}${awsImageResourcePath(url, true)}`;
  }

  protected ramblersSites(): Ramblers {
    return this.context.settings.system?.national;
  }

  protected displayedWalkFor(walk: ExtendedGroupEvent): DisplayedWalk {
    return {walk} as DisplayedWalk;
  }

  protected matchesOnDateAlone(): boolean {
    return false;
  }

  protected waitsForListing(): boolean {
    return false;
  }

  protected publishedIdentities(walk: ExtendedGroupEvent): RamblersWalkIdentity[] {
    return [
      ...this.context.entries
        .filter(entry => entry.walkId === walk.id && !!entry.uploadedTitle)
        .map(entry => ({title: entry.uploadedTitle, startDate: entry.uploadedWalkDate})),
      ...super.publishedIdentities(walk)
    ];
  }

  protected uploader(): RamblersWalkUploader {
    return this.uploadedBy;
  }
}

export async function serverWalkUploads(settings: RamblersPublishSettings, uploadedBy: RamblersWalkUploader, walkAdmin = false, entries: RamblersPublishQueueEntry[] = []): Promise<ServerWalkUploads> {
  const [coordinator, baseUrl] = await Promise.all([walksCoordinator(), siteBaseUrl()]);
  return new ServerWalkUploads({settings, coordinator, baseUrl, walkAdmin, entries}, uploadedBy);
}
