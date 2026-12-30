import { difference, get, isEmpty, isEqual, isNaN, isNumber, isUndefined, uniq } from "es-toolkit/compat";
import {
  DateFormat,
  LocationDetails,
  Metadata,
  PublishStatus,
  RamblersEventSummaryResponse,
  RamblersWalksUploadRequest,
  WALK_PUBLISHED_AND_MATCHING,
  WALK_PUBLISHED_WITH_PROBLEMS,
  WalkCancellation,
  WalkEditField,
  WalkFieldChange,
  WalkImagesUpload,
  WalkImageUploadSource,
  WalkStatus,
  WalkUploadColumnHeading,
  WalkUploadInfo,
  WalkUploadRow
} from "../../models/ramblers-walks-manager.model";
import { FieldChange } from "../../models/field-change.model";
import { UIDateFormat } from "../../models/date-format.model";
import { ExtendedGroupEvent, GroupEvent } from "../../models/group-event.model";
import { HasMedia } from "../../models/group-events.model";
import { Ramblers } from "../../models/system.model";
import { RamblersWalkUploader } from "../../models/ramblers-publish-queue.model";
import { ALL_DESCRIBED_FEATURES, DescribedFeature, Feature } from "../../models/walk-feature.model";
import { WalkRiskAssessmentSection, WalksConfig } from "../../models/walks-config.model";
import {
  DisplayedWalk,
  EventField,
  EventType,
  GroupEventField,
  LinkSource,
  LocalAndRamblersWalk,
  RamblersWalkIdentity,
  RamblersWalksReconciliation,
  WalkAscent,
  WalkDistance,
  WalkExportData,
  WalkType
} from "../../models/walk.model";
import { sortBy } from "../arrays";
import {
  asDateTime,
  dateAndTimeValue,
  displayDate,
  displayDateAndTime,
  formattedDate,
  isoDateTime,
  isValidDate,
  parseTimeOfDay,
  startOfDayValue
} from "../dates";
import { enumKeyValues, enumValueForKey, enumValues } from "../enums";
import { changedFieldValues } from "../field-change";
import { htmlToPlainText } from "../html-text";
import { abbreviatedWalksManagerContactName } from "../member-names";
import { asNumber } from "../numbers";
import { normalisedForComparison, pluralise, pluraliseWithCount, stripTrailingSlash, withPlainPunctuation } from "../strings";
import { textDifferenceHtml } from "../text-diff";
import { imageFileNameFrom, imageIdentity, MAXIMUM_RAMBLERS_WALK_IMAGES, normalisedAlternativeText } from "../walk-images";
import { combinedFeatures } from "./event-features";
import { linksWith, linksWithout, linkWithSourceFrom } from "./event-links";
import { jointWalkLeaderNames, walkLeaderNamesMatch } from "./joint-walk-leaders";
import { parseWalkAscent } from "./walk-ascent";
import { parseWalkDistance } from "./walk-distance";
import { systemWalkDetailsUpdatedEvent, walkAsRecorded, walkEventDataSnapshot } from "./walk-event-snapshot";
import { toWalkEventType } from "./walk-event-types";
import { changedWalkItems, hasHadImages, latestPublishedToRamblersData, priorWalkLeaderContactName, walkStatusFor } from "./walk-history";
import {
  remoteWalksManagerContactNameForCompare,
  walksManagerContactNamesForCsv as contactNamesForCsvFromWalk,
  walksManagerWalkLeaderNameFromGroupEvent
} from "./walk-leader-fields";
import { walkReadinessIssues, walkReadinessOptions } from "./walk-readiness";

const QUARTER_HOUR_MINUTES = 15;
const LAST_UPLOAD_FAILED = "Last upload to Ramblers failed";
export const RAMBLERS_LISTING_MILLIS = 60 * 60 * 1000;
export const IMAGES_COPIED_FROM_RAMBLERS = "Images copied from Ramblers";
const NOT_YET_PUBLISHED = "Walk is not yet published";

const CONTRACTIONS: Record<string, string> = {
  "don't": "do not", "can't": "cannot", "won't": "will not",
  "couldn't": "could not", "wouldn't": "would not", "shouldn't": "should not",
  "isn't": "is not", "aren't": "are not", "wasn't": "was not", "weren't": "were not",
  "hasn't": "has not", "haven't": "have not", "hadn't": "had not",
  "doesn't": "does not", "didn't": "did not", "mustn't": "must not", "needn't": "need not",
  "it's": "it is", "that's": "that is", "there's": "there is", "here's": "here is",
  "what's": "what is", "who's": "who is", "where's": "where is", "how's": "how is",
  "let's": "let us",
  "you're": "you are", "we're": "we are", "they're": "they are",
  "you've": "you have", "we've": "we have", "they've": "they have",
  "you'll": "you will", "we'll": "we will", "they'll": "they will",
  "you'd": "you would", "we'd": "we would", "they'd": "they would", "he'd": "he would", "she'd": "she would"
};

const PUBLISH_FIELD_LABELS: Record<string, string> = {
  [EventField.PUBLISHING]: "publishing",
  [GroupEventField.WALK_LEADER]: "walk leaders",
  [GroupEventField.TITLE]: "title",
  [GroupEventField.DESCRIPTION]: "description",
  [GroupEventField.ADDITIONAL_DETAILS]: "additional details",
  [GroupEventField.START_DATE]: "date",
  [GroupEventField.END_DATE_TIME]: "estimated finish time",
  [GroupEventField.MEETING_DATE_TIME]: "meeting time",
  [GroupEventField.START_LOCATION]: "starting location",
  [GroupEventField.END_LOCATION]: "finishing location",
  [GroupEventField.MEETING_LOCATION]: "meeting location",
  [GroupEventField.SHAPE]: "linear or circular",
  [GroupEventField.DIFFICULTY]: "difficulty",
  [GroupEventField.DISTANCE_KM]: "distance km",
  [GroupEventField.DISTANCE_MILES]: "distance miles",
  [GroupEventField.ASCENT_FEET]: "ascent feet",
  [GroupEventField.ASCENT_METRES]: "ascent metres",
  [GroupEventField.FACILITIES]: "walk features",
  [GroupEventField.TRANSPORT]: "walk features",
  [GroupEventField.ACCESSIBILITY]: "walk features",
  [GroupEventField.MEDIA]: "images",
  [GroupEventField.STATUS]: "status",
  [GroupEventField.CANCELLATION_REASON]: "cancellation reason",
  [GroupEventField.EXTERNAL_URL]: "website link"
};

function walkStartValue(walk: ExtendedGroupEvent): number | null {
  return walk ? asDateTime(walk.groupEvent?.start_date_time).toMillis() : null;
}

function walkingTimeMillis(distanceMiles: number | string, milesPerHour: number): number {
  return asNumber(distanceMiles) / milesPerHour * 60 * 60 * 1000;
}

export function walksManagerContactNameAdvice(walkAdmin: boolean, coordinatorName: string): string {
  return walkAdmin ? "This can be entered on the Walk Leader tab" : `This will need to be setup for you by ${coordinatorName}`;
}

export abstract class RamblersWalkUploads {

  protected abstract uploadWalksConfig(): WalksConfig;

  protected abstract uploadRiskAssessmentSections(): WalkRiskAssessmentSection[];

  protected abstract localWalkPopulation(): boolean;

  protected abstract contactNameAdvice(): string;

  protected abstract publicWalkUrl(walk: ExtendedGroupEvent): string;

  protected abstract uploadGridReference(location: LocationDetails): string;

  protected abstract uploadImageUrl(url: string): string;

  protected abstract ramblersSites(): Ramblers;

  protected abstract displayedWalkFor(walk: ExtendedGroupEvent): DisplayedWalk;

  protected abstract uploader(): RamblersWalkUploader;

  exportWalksFileName(omitExtension?: boolean): string {
    return `walks-export-${asDateTime().toFormat(DateFormat.EXPORT_FILENAME)}${omitExtension ? "" : ".csv"}`;
  }

  selectedExportableWalks(walkExports: WalkExportData[]): WalkExportData[] {
    return walkExports.filter(walkExport => walkExport.selected)
      .sort(sortBy("displayedWalk.walk.groupEvent.start_date_time"));
  }

  async walkUploadRows(walkExports: WalkExportData[]): Promise<WalkUploadRow[]> {
    return await Promise.all(this.walksUploadedAsRows(walkExports)
      .map(walkExport => this.walkToWalkUploadRow(walkExport.displayedWalk.walk)));
  }

  private walksUploadedAsRows(walkExports: WalkExportData[]): WalkExportData[] {
    const uncancelSet = new Set(this.walkUncancellationList(walkExports));
    return this.selectedExportableWalks(walkExports)
      .filter(walkExport => !walkExport.editInPlace)
      .filter(walkExport => !!walkExport.displayedWalk.walk?.fields?.publishing?.ramblers?.publish)
      .filter(walkExport => walkExport.displayedWalk.walk?.groupEvent?.status !== WalkStatus.CANCELLED)
      .filter(walkExport => !uncancelSet.has(this.transformUrl(walkExport.displayedWalk.walk)));
  }

  public reconcileWithRamblers(ramblersWalks: RamblersEventSummaryResponse[], localWalks: ExtendedGroupEvent[]): ExtendedGroupEvent[] {
    const existingUrls = this.collectExistingRamblersUrlsFrom(localWalks);
    const matches = ramblersWalks.reduce((found: LocalAndRamblersWalk[], ramblersWalk) => {
      const unclaimed = localWalks.filter(walk => !found.some(match => match.localWalk === walk));
      const localWalk = this.matchingLocalWalk(ramblersWalk, unclaimed, ramblersWalks);
      return localWalk ? [...found, {ramblersWalk, localWalk}] : found;
    }, []);
    const referencedUrls = matches.flatMap(match => [match.ramblersWalk.url, this.ramblersUrlFor(match.localWalk)]);
    const matched = matches.filter(match => {
      const linkChanged = this.notMatchedByIdOrUrl(match.localWalk, match.ramblersWalk);
      if (linkChanged) {
        match.localWalk.groupEvent.id = match.ramblersWalk.id;
        match.localWalk.fields.links = linksWith(match.localWalk.fields.links, {
          source: LinkSource.RAMBLERS,
          href: match.ramblersWalk.url,
          title: match.localWalk.groupEvent.title
        });
      }
      const mediaCopied = !hasHadImages(match.localWalk) && this.copyMediaIfApplicable(match.localWalk, match.ramblersWalk);
      if (mediaCopied) {
        match.localWalk.events = [...(match.localWalk.events || []), systemWalkDetailsUpdatedEvent(match.localWalk, asDateTime().toMillis(), IMAGES_COPIED_FROM_RAMBLERS)];
      }
      return linkChanged || mediaCopied;
    }).map(match => match.localWalk);
    const unlinked = existingUrls
      .filter(url => !referencedUrls.includes(url))
      .map(url => localWalks.find(walk => this.ramblersUrlFor(walk) === url && walk.groupEvent.id))
      .filter(walk => !!walk);
    unlinked.forEach(walk => {
      delete walk.groupEvent.id;
      walk.fields.links = linksWithout(walk.fields.links, LinkSource.RAMBLERS);
    });
    return uniq([...matched, ...unlinked]);
  }

  private matchingLocalWalk(ramblersWalk: RamblersEventSummaryResponse, localWalks: ExtendedGroupEvent[], ramblersWalks: RamblersEventSummaryResponse[]): ExtendedGroupEvent {
    const matchedById = ramblersWalk.id ? localWalks.find(walk => walk?.groupEvent?.id === ramblersWalk.id) : null;
    const matchedByUrl = matchedById || (ramblersWalk.url ? localWalks.find(walk => this.ramblersUrlFor(walk) === ramblersWalk.url) : null);
    return matchedByUrl || this.matchingLocalWalkByDate(ramblersWalk, localWalks, ramblersWalks);
  }

  private matchingLocalWalkByDate(ramblersWalk: RamblersEventSummaryResponse, localWalks: ExtendedGroupEvent[], ramblersWalks: RamblersEventSummaryResponse[]): ExtendedGroupEvent {
    const unmatched = localWalks.filter(walk => !walk?.groupEvent?.id || !ramblersWalks.some(other => other.id === walk.groupEvent.id));
    const current = unmatched.filter(walk => this.displayDateFor(walk?.groupEvent?.start_date_time) === ramblersWalk.startDate);
    const ramblersTitle = this.comparableTitle(ramblersWalk.title);
    const sameTitle = current.find(walk => this.comparableTitle(walk.groupEvent.title) === ramblersTitle);
    const asPublished = sameTitle || unmatched.find(walk => this.publishedIdentities(walk)
      .some(identity => this.comparableTitle(identity.title) === ramblersTitle && this.displayDateFor(identity.startDate) === ramblersWalk.startDate));
    return asPublished || (this.matchesOnDateAlone() ? current[0] : null) || null;
  }

  private comparableTitle(title: string): string {
    return normalisedForComparison(withPlainPunctuation(this.plainTextForUpload(title)));
  }

  private displayDateFor(startDate: string): string {
    return formattedDate(startDate, null, UIDateFormat.DISPLAY_DATE);
  }

  protected publishedIdentities(walk: ExtendedGroupEvent): RamblersWalkIdentity[] {
    const published = latestPublishedToRamblersData(walk);
    return published ? [{title: get(published, GroupEventField.TITLE), startDate: get(published, GroupEventField.START_DATE)}] : [];
  }

  public matchesRamblers(walkExport: WalkExportData): boolean {
    const cancelledLocally = walkExport.displayedWalk?.walk?.groupEvent?.status === WalkStatus.CANCELLED;
    const cancelledOnRamblers = walkExport.ramblersStatus === WalkStatus.CANCELLED;
    return !!walkExport.ramblersUrl && cancelledLocally === cancelledOnRamblers
      && (cancelledLocally || (!walkExport.editInPlace && !walkExport.locationChanged));
  }

  protected waitsForListing(): boolean {
    return true;
  }

  private uploadNotYetListed(walk: ExtendedGroupEvent, ramblersWalk: RamblersEventSummaryResponse): boolean {
    const upload = walk?.fields?.ramblersUpload;
    const recentlyUploaded = !!upload?.succeeded && !upload.removed && !!walk.fields.publishing?.ramblers?.publish
      && asDateTime().toMillis() - upload.at < RAMBLERS_LISTING_MILLIS;
    const published = recentlyUploaded ? latestPublishedToRamblersData(walk) : null;
    return recentlyUploaded && (!ramblersWalk || (!!published && changedWalkItems(walkEventDataSnapshot(walk), published).length === 0));
  }

  public undoesUnlistedUpload(walk: ExtendedGroupEvent, ramblersWalk: RamblersEventSummaryResponse): boolean {
    const upload = walk?.fields?.ramblersUpload;
    const recentlyUploaded = !!upload?.succeeded && !upload.removed && asDateTime().toMillis() - upload.at < RAMBLERS_LISTING_MILLIS;
    const published = recentlyUploaded && ramblersWalk ? latestPublishedToRamblersData(walk) : null;
    const cancelled = walk?.groupEvent?.status === WalkStatus.CANCELLED;
    return !!published && difference(
      this.differencesFromListing(walkAsRecorded(walk, published), ramblersWalk, cancelled),
      this.differencesFromListing(walk, ramblersWalk, cancelled)).length > 0;
  }

  private differencesFromListing(walk: ExtendedGroupEvent, ramblersWalk: RamblersEventSummaryResponse, statusOnly: boolean): string[] {
    const cancelled = walk.groupEvent.status === WalkStatus.CANCELLED;
    const cancelledOnRamblers = ramblersWalk.status === WalkStatus.CANCELLED;
    return [
      ...(cancelled === cancelledOnRamblers ? [] : [GroupEventField.STATUS]),
      ...(cancelled || statusOnly ? [] : [
        ...this.walkFieldChanges(walk, ramblersWalk).map(change => change.field),
        ...this.csvReplacementReasons(walk, ramblersWalk).map(reason => reason.split(" (")[0]),
        ...(this.walkImageMismatch(walk, ramblersWalk) ? [GroupEventField.MEDIA] : [])
      ])
    ];
  }

  private deletionNotYetListed(walk: ExtendedGroupEvent): boolean {
    const upload = walk?.fields?.ramblersUpload;
    return !!upload?.removed && !walk.fields.publishing?.ramblers?.publish && asDateTime().toMillis() - upload.at < RAMBLERS_LISTING_MILLIS;
  }

  protected matchesOnDateAlone(): boolean {
    return true;
  }

  public localAndRamblersWalksFrom(walks: ExtendedGroupEvent[], ramblersWalksResponses: RamblersEventSummaryResponse[]): LocalAndRamblersWalk[] {
    return walks.map(walk => ({
      localWalk: walk,
      ramblersWalk: ramblersWalksResponses.find(item => item.id === walk.groupEvent.id)
    }));
  }

  private notMatchedByIdOrUrl(localEvent: ExtendedGroupEvent, ramblersWalksResponse: RamblersEventSummaryResponse): boolean {
    return this.ramblersUrlFor(localEvent) !== ramblersWalksResponse.url || localEvent.groupEvent.id !== ramblersWalksResponse.id;
  }

  collectExistingRamblersUrlsFrom(walks: ExtendedGroupEvent[]): string[] {
    return walks?.map(walk => this.ramblersUrlFor(walk))
      ?.filter(url => !isEmpty(url));
  }

  returnWalksExport(localAndRamblersWalks: LocalAndRamblersWalk[]): WalkExportData[] {
    const todayValue = isoDateTime(asDateTime().startOf("day"));
    return localAndRamblersWalks
      .filter(walk => (walk.localWalk.groupEvent.start_date_time >= todayValue) && walk.localWalk.groupEvent.title)
      .map(walk => this.toWalkExport(walk));
  }

  public copyMediaIfApplicable(localWalk: ExtendedGroupEvent, hasMedia: HasMedia, alwaysCopy?: boolean) {
    if (alwaysCopy ? this.mediaExistsOnWalksManager(hasMedia) : this.mediaExistsOnWalksManagerNotLocal(localWalk.groupEvent, hasMedia)) {
      localWalk.groupEvent.media = hasMedia.media;
      return true;
    } else {
      return false;
    }
  }

  public async createWalksUploadRequest(walkExports: WalkExportData[]): Promise<RamblersWalksUploadRequest> {
    const walkIdDeletionList = this.walkDeletionList(walkExports);
    const walkIdUploadList = this.walkUploadList(walkExports);
    const walkUncancellations = this.walkUncancellationList(walkExports);
    const uncancelSet = new Set(walkUncancellations);
    const walkCancellations = this.walkCancellationList(walkExports)
      .filter(item => !uncancelSet.has(item.walkId));
    const rows: WalkUploadRow[] = await this.walkUploadRows(walkExports);
    const fileName = this.exportWalksFileName();
    const uploader = this.uploader();
    return {
      headings: this.walkUploadHeadings(),
      rows,
      existingWalks: this.existingWalks(walkExports),
      rowWalkIds: this.walksUploadedAsRows(walkExports).map(walkExport => walkExport.displayedWalk.walk.id),
      fileName,
      walkIdDeletionList,
      walkIdUploadList,
      walkCancellations,
      walkUncancellations,
      walkImageUploads: this.walkImageUploads(walkExports),
      ramblersUser: uploader.name,
      localWalkIds: this.selectedExportableWalks(walkExports)
        .map(walkExport => walkExport.displayedWalk?.walk)
        .filter(walk => !!walk?.id && !!walk?.fields?.publishing?.ramblers?.publish)
        .map(walk => walk.id),
      memberId: uploader.memberId || "system"
    };
  }

  public async uploadActionCount(walkExport: WalkExportData): Promise<number> {
    const selected = [{...walkExport, selected: true}];
    const rows = await this.walkUploadRows(selected);
    return rows.length
      + this.walkCancellationList(selected).length
      + this.walkDeletionList(selected).length
      + this.walkUncancellationList(selected).length
      + this.walkImageUploads(selected).length;
  }

  public lastUploadFailure(walk: ExtendedGroupEvent): string | null {
    const upload = walk?.fields?.ramblersUpload;
    return upload && upload.succeeded === false
      ? `${LAST_UPLOAD_FAILED} on ${displayDateAndTime(upload.at)}`
      : null;
  }

  public ramblersWalksReconciliation(walkExports: WalkExportData[]): RamblersWalksReconciliation {
    const localWalks = walkExports.filter(walkExport => !!walkExport?.displayedWalk?.walk?.fields?.publishing?.ramblers?.publish);
    const walksOnRamblers = localWalks.filter(walkExport => this.matchedOnRamblers(walkExport));
    const reconciliation: RamblersWalksReconciliation = {
      localWalks: localWalks.length,
      walksOnRamblers: walksOnRamblers.length,
      missingFromRamblers: localWalks.length - walksOnRamblers.length
    };
    return reconciliation;
  }

  private matchedOnRamblers(walkExport: WalkExportData): boolean {
    return !isEmpty(walkExport?.ramblersUrl) || !isEmpty(walkExport?.displayedWalk?.walk?.groupEvent?.id);
  }

  public walkFieldChanges(walk: ExtendedGroupEvent, ramblersWalk: RamblersEventSummaryResponse): WalkFieldChange[] {
    if (!ramblersWalk?.groupEvent) {
      return [];
    } else {
      const ramblersEvent: ExtendedGroupEvent = this.asExtendedGroupEvent(ramblersWalk);
      const milesPerHour = this.uploadWalksConfig()?.milesPerHour;
      const localDistance: WalkDistance = parseWalkDistance(walk);
      const ramblersDistance: WalkDistance = parseWalkDistance(ramblersEvent);
      const localAscent: WalkAscent = parseWalkAscent(walk);
      const ramblersAscent: WalkAscent = parseWalkAscent(ramblersEvent);
      const localWalksManagerContactNames = contactNamesForCsvFromWalk(walk);
      const remoteWalksManagerContactNames = this.remoteWalksManagerContactNameForCompare(walk, ramblersWalk.groupEvent);
      const candidates: FieldChange<WalkEditField, string>[] = [
        {field: WalkEditField.TITLE, from: this.walkTitle(ramblersEvent), to: this.walkTitle(walk)},
        {
          field: WalkEditField.DATE,
          from: this.walkDate(ramblersEvent, DateFormat.WALKS_MANAGER_API),
          to: this.walkDate(walk, DateFormat.WALKS_MANAGER_API)
        },
        {field: WalkEditField.START_TIME, from: this.walkStartTime(ramblersEvent), to: this.walkStartTime(walk)},
        ...(remoteWalksManagerContactNames ? [{
          field: WalkEditField.WALK_LEADERS,
          from: remoteWalksManagerContactNames,
          to: localWalksManagerContactNames
        }] : []),
        ...(this.hasMeetingPoint(ramblersEvent) ? [{
          field: WalkEditField.MEETING_TIME,
          from: this.meetingTime(ramblersEvent),
          to: this.meetingTime(walk)
        }] : []),
        {
          field: WalkEditField.FINISH_TIME,
          from: this.walkFinishTimeOrDefault(ramblersEvent, milesPerHour),
          to: this.walkFinishTimeOrDefault(walk, milesPerHour)
        },
        {
          field: WalkEditField.DESCRIPTION,
          from: this.plainTextForUpload(ramblersWalk.description),
          to: this.walkDescriptionForEditor(walk)
        },
        {
          field: WalkEditField.ADDITIONAL_DETAILS,
          from: this.plainTextForUpload(ramblersWalk.groupEvent?.additional_details),
          to: this.plainTextForUpload(walk?.groupEvent?.additional_details)
        },
        ...(isUndefined(ramblersWalk.groupEvent?.external_url) ? [] : [{
          field: WalkEditField.WEBSITE_LINK,
          from: this.asString(ramblersWalk.groupEvent.external_url),
          to: this.publicWalkUrl(walk)
        }]),
        {field: WalkEditField.WALK_TYPE, from: this.walkType(ramblersEvent), to: this.walkType(walk)},
        {
          field: WalkEditField.DIFFICULTY,
          from: this.asString(ramblersWalk.groupEvent?.difficulty?.description),
          to: this.asString(walk?.groupEvent?.difficulty?.description)
        },
        {
          field: WalkEditField.DISTANCE_KM,
          from: ramblersDistance.kilometres.valueAsString,
          to: localDistance.kilometres.valueAsString
        },
        {
          field: WalkEditField.DISTANCE_MILES,
          from: ramblersDistance.miles.valueAsString,
          to: localDistance.miles.valueAsString
        },
        {
          field: WalkEditField.ASCENT_METRES,
          from: ramblersAscent.metres.valueAsString,
          to: localAscent.metres.valueAsString
        },
        {field: WalkEditField.ASCENT_FEET, from: ramblersAscent.feet.valueAsString, to: localAscent.feet.valueAsString}
      ];
      const meetingPointChange = this.meetingPointChange(walk, ramblersEvent);
      const changes: WalkFieldChange[] = [...changedFieldValues(candidates, change => this.fieldValuesEqual(change)).map(change => ({
        field: change.field,
        existingValue: change.from,
        value: change.to
      })), ...(meetingPointChange ? [meetingPointChange] : [])];
      return changes;
    }
  }

  private remoteWalksManagerContactNameForCompare(walk: ExtendedGroupEvent, ramblersGroupEvent?: GroupEvent): string {
    const listedFromWalksManager = walksManagerWalkLeaderNameFromGroupEvent(ramblersGroupEvent);
    const priorFromHistory = priorWalkLeaderContactName(walk, contactNamesForCsvFromWalk(walk));
    return remoteWalksManagerContactNameForCompare(listedFromWalksManager, priorFromHistory);
  }

  private fieldValuesEqual(change: FieldChange<WalkEditField, string>): boolean {
    const numericFields: WalkEditField[] = [WalkEditField.DISTANCE_KM, WalkEditField.DISTANCE_MILES, WalkEditField.ASCENT_METRES, WalkEditField.ASCENT_FEET];
    if (numericFields.includes(change.field)) {
      return !this.numericValueChanged(change.to, change.from);
    } else if (change.field === WalkEditField.WEBSITE_LINK) {
      return this.websiteLinkPath(change.to) === this.websiteLinkPath(change.from);
    } else if (change.field === WalkEditField.WALK_LEADERS) {
      return walkLeaderNamesMatch(change.to, change.from);
    } else {
      return this.normalisedFieldValue(change.to) === this.normalisedFieldValue(change.from);
    }
  }

  private websiteLinkPath(websiteLink: string): string {
    try {
      return stripTrailingSlash(new URL(websiteLink).pathname).toLowerCase();
    } catch {
      return this.normalisedFieldValue(websiteLink).toLowerCase();
    }
  }

  private numericValueChanged(value: string, existingValue: string): boolean {
    const local = parseFloat(value);
    const ramblers = parseFloat(existingValue);
    if (isNaN(local) && isNaN(ramblers)) {
      return false;
    } else if (isNaN(local) || isNaN(ramblers)) {
      return true;
    } else {
      return Math.abs(local - ramblers) > Math.max(0.1, Math.abs(ramblers) * 0.01);
    }
  }

  public locationChangeRequired(walk: ExtendedGroupEvent, ramblersWalk: RamblersEventSummaryResponse): boolean {
    return this.csvReplacementReasons(walk, ramblersWalk).length > 0;
  }

  public needsRamblersPublish(walk: ExtendedGroupEvent): boolean {
    return this.ramblersPublishReasons(walk).length > 0;
  }

  public ramblersPublishTooltip(walk: ExtendedGroupEvent): string {
    const reasons = this.ramblersPublishReasons(walk);
    if (reasons.length === 0) {
      return "Open Walks export to publish changes to Ramblers";
    } else {
      const failures = reasons.filter(reason => reason.startsWith(LAST_UPLOAD_FAILED) || reason === NOT_YET_PUBLISHED);
      const differences = reasons.filter(reason => !failures.includes(reason));
      const replaceReasons = differences.filter(reason => this.isCsvReplacePublishReason(reason));
      const editReasons = differences.filter(reason => !this.isCsvReplacePublishReason(reason));
      return [
        ...failures,
        ...(replaceReasons.length > 0 ? [`Walk will be replaced on Ramblers because these changed: ${replaceReasons.join(", ")}`] : []),
        ...(replaceReasons.length === 0 && editReasons.length > 0 ? [`Walk will be edited on Ramblers: ${editReasons.join(", ")} ${pluralise(editReasons.length, "differs", "differ")}`] : [])
      ].join(". ");
    }
  }

  public ramblersPublishReasons(walk: ExtendedGroupEvent): string[] {
    if (!this.localWalkPopulation() || !walk?.fields?.publishing?.ramblers?.publish) {
      return [];
    } else if (isEmpty(walk?.groupEvent?.id) && isEmpty(this.ramblersUrlFor(walk))) {
      return [NOT_YET_PUBLISHED];
    } else {
      const failure = this.lastUploadFailure(walk);
      const local = contactNamesForCsvFromWalk(walk);
      const remote = this.remoteWalksManagerContactNameForCompare(walk);
      const leadersDiffer = !!remote && !walkLeaderNamesMatch(local, remote);
      const publishedData = latestPublishedToRamblersData(walk);
      const changedLabels = publishedData ? changedWalkItems(walkEventDataSnapshot(walk), publishedData)
        .map(change => PUBLISH_FIELD_LABELS[change.field])
        .filter(label => !!label && !(leadersDiffer && label === "walk leaders")) : [];
      return uniq([
        ...(failure ? [failure] : []),
        ...(leadersDiffer ? [`walk leaders (${this.describeValueChange(remote, local)})`] : []),
        ...changedLabels
      ]);
    }
  }

  private isCsvReplacePublishReason(reason: string): boolean {
    return reason.includes("postcode")
      || reason.includes("location details")
      || reason === "walk features"
      || reason === "starting location"
      || reason === "finishing location";
  }

  public csvReplacementReasons(walk: ExtendedGroupEvent, ramblersWalk: RamblersEventSummaryResponse): string[] {
    if (!ramblersWalk?.groupEvent) {
      return [];
    } else {
      const ramblersEvent = this.asExtendedGroupEvent(ramblersWalk);
      const localStart = walk?.groupEvent?.start_location?.postcode;
      const localEnd = walk?.groupEvent?.end_location?.postcode;
      const ramblersStart = ramblersWalk.groupEvent.start_location?.postcode;
      const ramblersEnd = ramblersWalk.groupEvent.end_location?.postcode;
      return [
        ...(!!localStart && this.materialTextChanged(localStart, ramblersStart) ? [`starting postcode (${this.describeValueChange(ramblersStart, localStart)})`] : []),
        ...(!!localEnd && !!ramblersWalk.groupEvent.end_location && this.materialTextChanged(localEnd, ramblersEnd) ? [`finishing postcode (${this.describeValueChange(ramblersEnd, localEnd)})`] : []),
        ...(this.finishMissingFromRamblers(walk, ramblersEvent) ? [`finishing location (${this.describeValueChange("", localEnd || this.finishingLocationDetails(walk))})`] : []),
        ...(this.comparableTextChanged(this.startingLocationDetails(walk), this.startingLocationDetails(ramblersEvent)) ? ["starting location details"] : []),
        ...(this.comparableTextChanged(this.finishingLocationDetails(walk), this.finishingLocationDetails(ramblersEvent)) ? ["finishing location details"] : []),
        ...(this.csvFeaturesChanged(walk, ramblersEvent) ? ["walk features"] : [])
      ];
    }
  }

  private finishMissingFromRamblers(walk: ExtendedGroupEvent, ramblersEvent: ExtendedGroupEvent): boolean {
    const finish = walk?.groupEvent?.end_location;
    return this.walkType(walk) === WalkType.LINEAR && !!(finish?.postcode || finish?.description) && !ramblersEvent.groupEvent.end_location
      && !this.finishAlreadySent(walk);
  }

  private finishAlreadySent(walk: ExtendedGroupEvent): boolean {
    const finish = walk.groupEvent.end_location;
    const sent = get(latestPublishedToRamblersData(walk), GroupEventField.END_LOCATION) as LocationDetails;
    return !!sent && !this.materialTextChanged(finish.postcode, sent.postcode) && !this.materialTextChanged(finish.description, sent.description);
  }

  private materialTextChanged(localValue: string, ramblersValue: string): boolean {
    return this.normalisedFieldValue(localValue) !== this.normalisedFieldValue(ramblersValue);
  }

  private comparableTextChanged(localValue: string, ramblersValue: string): boolean {
    const local = this.normalisedFieldValue(htmlToPlainText(localValue));
    const ramblers = this.normalisedFieldValue(htmlToPlainText(ramblersValue));
    return !!local && !!ramblers && local !== ramblers;
  }

  private describeFieldChange(change: WalkFieldChange): string {
    if (change.field === WalkEditField.WALK_LEADERS
      || change.field === WalkEditField.TITLE
      || change.field === WalkEditField.DATE
      || change.field === WalkEditField.START_TIME
      || change.field === WalkEditField.MEETING_TIME
      || change.field === WalkEditField.MEETING_POINT
      || change.field === WalkEditField.FINISH_TIME
      || change.field === WalkEditField.DIFFICULTY
      || change.field === WalkEditField.WALK_TYPE
      || change.field === WalkEditField.DISTANCE_KM
      || change.field === WalkEditField.DISTANCE_MILES
      || change.field === WalkEditField.ASCENT_METRES
      || change.field === WalkEditField.ASCENT_FEET) {
      return `${change.field} (${this.describeValueChange(change.existingValue, change.value)})`;
    } else {
      return change.field;
    }
  }

  private describeValueChange(fromValue: string, toValue: string): string {
    const from = this.normalisedFieldValue(fromValue) || "none";
    const to = this.normalisedFieldValue(toValue) || "none";
    return `${from} → ${to}`;
  }

  private csvFeatureCodes(): Feature[] {
    return [
      Feature.DOG_FRIENDLY,
      Feature.INTRODUCTORY_WALK,
      Feature.NO_STILES,
      Feature.FAMILY_FRIENDLY,
      Feature.WHEELCHAIR_ACCESSIBLE,
      Feature.PUBLIC_TRANSPORT,
      Feature.CAR_PARKING,
      Feature.CAR_SHARING,
      Feature.COACH_TRIP,
      Feature.REFRESHMENTS,
      Feature.TOILETS
    ];
  }

  private csvFeaturesChanged(localWalk: ExtendedGroupEvent, ramblersWalk: ExtendedGroupEvent): boolean {
    const localFeatures = this.csvFeatureCodes()
      .filter(feature => this.featureSelected(feature, localWalk))
      .sort();
    const ramblersFeatures = this.csvFeatureCodes()
      .filter(feature => this.featureSelected(feature, ramblersWalk))
      .sort();
    return ramblersFeatures.length > 0 && !isEqual(localFeatures, ramblersFeatures);
  }

  private asExtendedGroupEvent(ramblersWalk: RamblersEventSummaryResponse): ExtendedGroupEvent {
    return {groupEvent: ramblersWalk.groupEvent, fields: {}} as ExtendedGroupEvent;
  }

  private walkDescriptionForEditor(walk: ExtendedGroupEvent): string {
    return this.transformMarkdownLinks(this.plainTextForUpload(this.longerDescriptionPlusSuffixes(walk)));
  }

  private normalisedFieldValue(value: string): string {
    return (value || "").trim().replace(/\s+/g, " ");
  }

  public walkImageUploads(walkExports: WalkExportData[]): WalkImagesUpload[] {
    if (!this.localWalkPopulation()) {
      return [];
    } else {
      const uncancelSet = new Set(this.walkUncancellationList(walkExports));
      return this.selectedExportableWalks(walkExports)
        .map(walkExport => ({
          walk: walkExport.displayedWalk.walk,
          walkId: walkExport.editInPlace ? walkExport.ramblersUrl : null,
          fieldChanges: walkExport.editInPlace ? walkExport.fieldChanges || [] : [],
          imagesChanged: walkExport.editInPlace ? !!walkExport.imageMismatch : this.localWalkImages(walkExport.displayedWalk.walk).length > 0
        }))
        .filter(item => !!item.walk?.fields?.publishing?.ramblers?.publish)
        .filter(item => item.walk?.groupEvent?.status !== WalkStatus.CANCELLED)
        .filter(item => !uncancelSet.has(this.transformUrl(item.walk)))
        .map(item => ({
          localWalkId: item.walk.id,
          date: this.walkDate(item.walk, DateFormat.WALKS_MANAGER_CSV),
          images: this.localWalkImages(item.walk),
          title: this.walkTitle(item.walk),
          walkId: item.walkId,
          fieldChanges: item.fieldChanges,
          imagesChanged: item.imagesChanged
        }))
        .filter(upload => upload.images.length > 0 || !!upload.walkId);
    }
  }

  public localWalkImages(walk: ExtendedGroupEvent): WalkImageUploadSource[] {
    return (walk?.groupEvent?.media || [])
      .map(media => ({media, sourceUrl: media.styles?.find(style => style.style === "medium")?.url || media.styles?.[0]?.url}))
      .filter(image => !!image.sourceUrl)
      .slice(0, MAXIMUM_RAMBLERS_WALK_IMAGES)
      .map(image => ({
        alternativeText: image.media.alt || image.media.title || this.walkTitle(walk),
        fileName: imageFileNameFrom(image.sourceUrl) || "walk-image.jpeg",
        sourceUrl: this.uploadImageUrl(image.sourceUrl)
      }));
  }

  public walkDeletionList(walkExports: WalkExportData[]): string[] {
    return this.walksBeingDeleted(walkExports).map(walkExport => this.deletionUrl(walkExport));
  }

  public walksBeingDeleted(walkExports: WalkExportData[]): WalkExportData[] {
    const uncancels = new Set(this.walkUncancellationList(walkExports));
    return this.selectedExportableWalks(walkExports)
      .filter(walkExport => !walkExport?.displayedWalk?.walk?.fields?.publishing?.ramblers?.publish)
      .filter(walkExport => !isEmpty(this.deletionUrl(walkExport)) && !uncancels.has(this.deletionUrl(walkExport)));
  }

  private existingWalks(walkExports: WalkExportData[]): WalkUploadInfo[] {
    return this.selectedExportableWalks(walkExports)
      .map(walkExport => ({
        walkId: this.deletionUrl(walkExport),
        localWalkId: walkExport.displayedWalk.walk.id,
        date: this.walkDate(walkExport.displayedWalk.walk, DateFormat.WALKS_MANAGER_CSV),
        title: this.walkTitle(walkExport.displayedWalk.walk)
      }))
      .filter(walk => !isEmpty(walk.walkId));
  }

  private deletionUrl(walkExport: WalkExportData): string {
    const walk = walkExport?.displayedWalk?.walk;
    return this.ramblersUrlFor(walk) ? this.transformUrl(walk) : walkExport?.ramblersUrl;
  }

  public withoutRamblersEntry(walk: ExtendedGroupEvent, fileName: string): ExtendedGroupEvent {
    return {
      ...walk,
      groupEvent: {...walk.groupEvent, id: null},
      fields: {...walk.fields, links: linksWithout(walk.fields.links, LinkSource.RAMBLERS), ramblersUpload: {fileName, succeeded: true, at: asDateTime().toMillis(), removed: true}}
    };
  }

  public walkUploadList(walkExports: WalkExportData[]): WalkUploadInfo[] {
    return this.walksUploadedAsRows(walkExports)
      .filter(w => !!(w?.ramblersUrl || this.ramblersUrlFor(w?.displayedWalk?.walk)))
      .map(w => {
        const walk = w.displayedWalk.walk;
        const walkId = this.ramblersUrlFor(walk) ? this.transformUrl(walk) : w.ramblersUrl;
        const date = this.walkDate(walk, DateFormat.WALKS_MANAGER_CSV);
        const title = this.walkTitle(walk);
        return { walkId, date, title };
      })
      .filter(info => !isEmpty(info.walkId)) as WalkUploadInfo[];
  }

  public walkCancellationList(walkExports: WalkExportData[]): WalkCancellation[] {
    return this.selectedExportableWalks(walkExports)
      .map(walkExport => walkExport.displayedWalk.walk)
      .filter(walk => walk.groupEvent.status === WalkStatus.CANCELLED)
      .filter(walk => !!walk?.fields?.publishing?.ramblers?.publish)
      .filter(walk => !isEmpty(this.ramblersUrlFor(walk)) && !isEmpty(walk.id))
      .map(walk => ({
        walkId: this.transformUrl(walk),
        reason: walk.groupEvent.cancellation_reason || "Walk cancelled"
      }));
  }

  public walkUncancellationList(walkExports: WalkExportData[]): string[] {
    return this.selectedExportableWalks(walkExports)
      .filter(walkExport => walkExport?.displayedWalk?.walk?.groupEvent?.status !== WalkStatus.CANCELLED)
      .filter(walkExport => !!walkExport?.displayedWalk?.walk?.fields?.publishing?.ramblers?.publish)
      .filter(walkExport => walkExport.ramblersStatus === WalkStatus.CANCELLED)
      .map(walkExport => walkExport.displayedWalk.walk)
      .filter(walk => !isEmpty(this.ramblersUrlFor(walk)) && !isEmpty(walk.id))
      .map(walk => this.transformUrl(walk));
  }

  public ramblersUrlFor(walk: ExtendedGroupEvent): string {
    return linkWithSourceFrom(walk?.fields, LinkSource.RAMBLERS)?.href || "";
  }

  private transformUrl(walk: ExtendedGroupEvent) {
    const ramblersUrl = this.ramblersUrlFor(walk);
    const ramblers = this.ramblersSites();
    return ramblersUrl?.replace(ramblers?.mainSite?.href, ramblers?.walksManager?.href);
  }

  public walkUploadHeadings(includeWalkId = false) {
    return enumValues(WalkUploadColumnHeading).filter(heading => {
      if (heading === WalkUploadColumnHeading.WALK_ID) {
        return includeWalkId;
      } else if (heading === WalkUploadColumnHeading.GROUP_CODE || heading === WalkUploadColumnHeading.GROUP_NAME) {
        return false;
      } else {
        return true;
      }
    });
  }

  public toWalkExport(localAndRamblersWalk: LocalAndRamblersWalk): WalkExportData {
    let validationMessages = [] as string[];
    const walk: ExtendedGroupEvent = localAndRamblersWalk.localWalk;
    const walkAscent: WalkAscent = parseWalkAscent(walk);
    const contactIdMessage = this.contactNameAdvice();
    if (isEmpty(walk)) {
      validationMessages.push("walk does not exist");
    } else {
      validationMessages.push(...walkReadinessIssues(walk, walkReadinessOptions(this.uploadWalksConfig(), this.uploadRiskAssessmentSections())).map(issue => issue.message));
      if (this.walkTitle(walk).length > 100) {
        validationMessages.push("title must not exceed 100 characters");
      }
      if (walkAscent.validationMessage) {
        validationMessages.push(walkAscent.validationMessage);
      }
      if (this.walkStartTime(walk) === "Invalid date") {
        validationMessages.push(`start time [${walk.groupEvent.start_date_time}] is invalid`);
      }
      if (isEmpty(walk?.fields?.publishing?.ramblers?.contactName)) {
        validationMessages.push(`Walk leader has no Walks Manager Contact Name entered on their member record. ${contactIdMessage}`);
      } else if (!isNaN(+walk?.fields?.publishing?.ramblers?.contactName)) {
        validationMessages.push(`Walk leader has an old Ramblers contact Id (${walk?.fields.publishing.ramblers.contactName}) setup on their member record. This needs to be updated to an Walks Manager Contact Name. ${contactIdMessage}`);
      } else if (this.abbreviatedWalkLeaderNames(walk).length > 0) {
        validationMessages.push(`Walk leader Walks Manager Contact Name (${this.abbreviatedWalkLeaderNames(walk).join(", ")}) appears to be abbreviated. Enter the full first name and surname used in Walks Manager. ${contactIdMessage}`);
      }

      const websiteLink = this.publicWalkUrl(walk);
      if (/[^\x20-\x7E]/.test(websiteLink)) {
        validationMessages.push(`Website link (${websiteLink}) contains accented or special characters that Walks Manager will not accept. Edit the walk title so the web page address uses plain letters, or correct the address on the Related Links tab`);
      }
      if (this.finishTimeNotAfterStart(walk)) {
        validationMessages.push("Estimated Finish Time must be later than the start time");
      }
    }
    const publishStatus = this.toPublishStatus(localAndRamblersWalk);
    const lastUploadFailure = this.lastUploadFailure(walk);
    if (lastUploadFailure && walk?.fields?.publishing?.ramblers?.publish) {
      publishStatus.messages = publishStatus.messages.filter(message => message !== WALK_PUBLISHED_AND_MATCHING);
      publishStatus.messages.push(lastUploadFailure);
      publishStatus.publish = true;
      publishStatus.actionRequired = true;
    }
    const imageMismatch = this.localWalkPopulation() && this.walkImageMismatch(walk, localAndRamblersWalk.ramblersWalk);
    if (imageMismatch) {
      publishStatus.messages = publishStatus.messages.filter(message => message !== WALK_PUBLISHED_AND_MATCHING);
      publishStatus.messages.push(`Ramblers images differ from the ${pluraliseWithCount(walk.groupEvent.media?.length || 0, "image")} on the group website`);
      publishStatus.publish = true;
      publishStatus.actionRequired = true;
    }
    const publishToRamblers = !!walk?.fields?.publishing?.ramblers?.publish;
    const fieldChanges: WalkFieldChange[] = publishToRamblers ? this.walkFieldChanges(walk, localAndRamblersWalk.ramblersWalk) : [];
    const csvReplacementReasons = publishToRamblers ? this.csvReplacementReasons(walk, localAndRamblersWalk.ramblersWalk) : [];
    const locationChanged = csvReplacementReasons.length > 0;
    const editInPlace = publishToRamblers && !!localAndRamblersWalk.ramblersWalk && !locationChanged && (fieldChanges.length > 0 || imageMismatch);
    if (editInPlace && fieldChanges.length > 0 && validationMessages.length === 0) {
      publishStatus.messages = publishStatus.messages.filter(message => message !== WALK_PUBLISHED_AND_MATCHING);
      publishStatus.messages.push(`Walk will be edited on Ramblers: ${fieldChanges.map(change => this.describeFieldChange(change)).join(", ")} ${pluralise(fieldChanges.length, "differs", "differ")}`);
      publishStatus.publish = true;
      publishStatus.actionRequired = true;
    }
    if (locationChanged) {
      publishStatus.messages = publishStatus.messages.filter(message => message !== WALK_PUBLISHED_AND_MATCHING);
      publishStatus.messages.push(`Walk will be replaced on Ramblers rather than edited: ${csvReplacementReasons.join(", ")}`);
      publishStatus.publish = true;
      publishStatus.actionRequired = true;
    }
    const isCancelledLocally = walk?.groupEvent?.status === WalkStatus.CANCELLED;
    const ramblersStatus = localAndRamblersWalk.ramblersWalk?.status;
    const needsCancellationOnRamblers = isCancelledLocally && !!localAndRamblersWalk.ramblersWalk && ramblersStatus !== WalkStatus.CANCELLED;
    const needsUncancelOnRamblers = !isCancelledLocally && !!localAndRamblersWalk.ramblersWalk && ramblersStatus === WalkStatus.CANCELLED;
    if (needsCancellationOnRamblers) {
      const cancellationMsg = "Walk is cancelled locally but is active on Ramblers";
      publishStatus.messages = [cancellationMsg].concat((publishStatus.messages || []).filter(m => m !== WALK_PUBLISHED_AND_MATCHING));
      publishStatus.actionRequired = true;
      const reason = walk?.groupEvent?.cancellation_reason?.trim();
      if (!isEmpty(reason)) {
        publishStatus.messages.push(`Reason: ${reason}`);
      }
    }
    if (isCancelledLocally) {
      validationMessages = validationMessages.filter(msg => /cancellation reason/i.test(msg));
    }
    if (needsUncancelOnRamblers) {
      publishStatus.messages = ["Walk is active locally but is cancelled on Ramblers"].concat((publishStatus.messages || []).filter(m => m !== WALK_PUBLISHED_AND_MATCHING));
      publishStatus.actionRequired = true;
      validationMessages = [];
    }
    if (validationMessages.length > 0) {
      publishStatus.messages = publishStatus.messages.map(message => message === WALK_PUBLISHED_AND_MATCHING ? WALK_PUBLISHED_WITH_PROBLEMS : message);
    }
    const wouldSelect = (needsCancellationOnRamblers || needsUncancelOnRamblers || publishStatus.publish) && validationMessages.length === 0;
    const deletionNotYetListed = this.deletionNotYetListed(walk);
    const notYetListed = wouldSelect && this.waitsForListing() && (deletionNotYetListed || this.uploadNotYetListed(walk, localAndRamblersWalk.ramblersWalk));
    if (notYetListed) {
      const uploadedAt = displayDateAndTime(walk.fields.ramblersUpload.at);
      publishStatus.messages = [deletionNotYetListed
        ? `Deleted from Ramblers on ${uploadedAt}. It can take up to an hour to disappear there`
        : `Uploaded to Ramblers on ${uploadedAt}. It can take up to an hour to show there`];
      publishStatus.publish = false;
      publishStatus.actionRequired = false;
    }
    const returnValue = {
      publishStatus,
      displayedWalk: this.displayedWalkFor(walk),
      validationMessages,
      publishedOnRamblers: walk && !isEmpty(walk.groupEvent.id),
      selected: wouldSelect && !notYetListed,
      ramblersStatus,
      editInPlace,
      imageMismatch,
      locationChanged,
      fieldChanges,
      imageUploadOnly: editInPlace && fieldChanges.length === 0,
      ramblersUrl: localAndRamblersWalk.ramblersWalk?.walksManagerUrl || localAndRamblersWalk.ramblersWalk?.url
    };
    return returnValue;
  }

  private walkImageMismatch(walk: ExtendedGroupEvent, ramblersWalk: RamblersEventSummaryResponse): boolean {
    if (!ramblersWalk) {
      return false;
    } else {
      const localImages = this.localWalkImages(walk)
        .map(image => ({identity: imageIdentity(image.fileName), alternativeText: this.normalisedImageAlternativeText(image.alternativeText)}));
      const ramblersImages = (ramblersWalk.media || [])
        .slice(0, MAXIMUM_RAMBLERS_WALK_IMAGES)
        .map(media => ({
          identity: imageIdentity(media.styles?.find(style => style.style === "medium")?.url || media.styles?.[0]?.url),
          alternativeText: this.normalisedImageAlternativeText(media.alt || media.title || this.walkTitle(walk))
        }));

      return !isEqual(localImages, ramblersImages);
    }
  }

  private normalisedImageAlternativeText(value: string): string {
    return normalisedAlternativeText(this.plainTextForUpload(value || ""));
  }

  startingLocationDetails(walk: ExtendedGroupEvent) {
    return walk.groupEvent.start_location?.description || "";
  }

  finishingLocationDetails(walk: ExtendedGroupEvent) {
    return walk?.groupEvent?.end_location?.description || "";
  }

  walkTitle(walk: ExtendedGroupEvent) {
    const walkDescription = [];
    if (walk.groupEvent.title) {
      walkDescription.push(walk.groupEvent.title);
    }
    return walkDescription.map(title => this.plainTextForUpload(title)).join(". ");
  }

  plainTextForUpload(value: string): string {
    return this.replaceSpecialCharacters(htmlToPlainText(value));
  }

  walkDescription(walk: ExtendedGroupEvent): string {
    return this.walkDescriptionForEditor(walk);
  }

  private longerDescriptionPlusSuffixes(walk: ExtendedGroupEvent) {
    const assistanceDogsDescribedFeature: DescribedFeature = ALL_DESCRIBED_FEATURES.find(item => item.code === Feature.ASSISTANCE_DOGS);
    const walkDescription = (walk.groupEvent.description || "").trim();
    if (this.featureSelected(Feature.ASSISTANCE_DOGS, walk) && !walkDescription.includes(assistanceDogsDescribedFeature.description)) {
      const delimiter = walkDescription.endsWith(".") ? " " : ". ";
      return `${walkDescription}${delimiter}${assistanceDogsDescribedFeature.description}.`;
    } else {
      return walkDescription;
    }
  }

  private transformMarkdownLinks(input: string): string {
    const markdownLinkRegex = /\[([^\]]+)]\((https?:\/\/[^)]+)\)/g;
    return input.replace(markdownLinkRegex, "$1: $2");
  }

  walkType(walk: ExtendedGroupEvent): string {
    return enumValueForKey(WalkType, walk.groupEvent.shape || WalkType.CIRCULAR);
  }

  asString(value): string {
    return value ? value : "";
  }

  walksManagerContactNamesForCsv(walk: ExtendedGroupEvent): string {
    return contactNamesForCsvFromWalk(walk);
  }

  walkLeader(walk: ExtendedGroupEvent): string {
    return contactNamesForCsvFromWalk(walk);
  }

  abbreviatedWalkLeaderNames(walk: ExtendedGroupEvent): string[] {
    return jointWalkLeaderNames(walk?.fields?.publishing?.ramblers?.contactName)
      .filter(name => abbreviatedWalksManagerContactName(name));
  }

  replaceSpecialCharacters(value: string): string {
    return value ? value
      ?.replace(/&#(?:0)?39;/g, "'")
      ?.replace(/\w+'[\w]+/g, match => CONTRACTIONS[match.toLowerCase()] || match.replace("'", ""))
      ?.replace(/'/g, "")
      ?.replace(/&/g, "and")
      ?.replace(/’/g, "")
      ?.replace(/é/g, "e")
      ?.replace(/â€™/g, "")
      ?.replace(/â€¦/g, "…")
      ?.replace(/â€“/g, "–")
      ?.replace(/â€™/g, "’")
      ?.replace(/â€œ/g, "“")
      ?.replace(/[–—]/g, "-") : "";
  }

  async walkToWalkUploadRow(extendedGroupEvent: ExtendedGroupEvent): Promise<WalkUploadRow> {
    const csvRecord: WalkUploadRow = {};
    const walkDistance: WalkDistance = parseWalkDistance(extendedGroupEvent);
    const walkAscent: WalkAscent = parseWalkAscent(extendedGroupEvent);
    const walkDescription = this.walkDescription(extendedGroupEvent);
    csvRecord[WalkUploadColumnHeading.GROUP_CODE] = extendedGroupEvent?.groupEvent?.group_code || "";
    csvRecord[WalkUploadColumnHeading.GROUP_NAME] = extendedGroupEvent?.groupEvent?.group_name || "";
    csvRecord[WalkUploadColumnHeading.DATE] = this.walkDate(extendedGroupEvent, DateFormat.WALKS_MANAGER_CSV);
    csvRecord[WalkUploadColumnHeading.TITLE] = this.walkTitle(extendedGroupEvent);
    csvRecord[WalkUploadColumnHeading.DESCRIPTION] = walkDescription;
    csvRecord[WalkUploadColumnHeading.ADDITIONAL_DETAILS] = "";
    csvRecord[WalkUploadColumnHeading.WEBSITE_LINK] = this.publicWalkUrl(extendedGroupEvent);
    csvRecord[WalkUploadColumnHeading.WALK_LEADERS] = this.walksManagerContactNamesForCsv(extendedGroupEvent);
    csvRecord[WalkUploadColumnHeading.LINEAR_OR_CIRCULAR] = this.walkType(extendedGroupEvent);
    csvRecord[WalkUploadColumnHeading.START_TIME] = this.walkStartTime(extendedGroupEvent);
    csvRecord[WalkUploadColumnHeading.STARTING_LOCATION] = "";
    csvRecord[WalkUploadColumnHeading.STARTING_POSTCODE] = this.startingPostcode(extendedGroupEvent);
    csvRecord[WalkUploadColumnHeading.STARTING_GRIDREF] = this.startingGridReference(extendedGroupEvent);
    csvRecord[WalkUploadColumnHeading.STARTING_LOCATION_DETAILS] = this.startingLocationDetails(extendedGroupEvent);
    csvRecord[WalkUploadColumnHeading.MEETING_TIME] = this.meetingTime(extendedGroupEvent);
    csvRecord[WalkUploadColumnHeading.MEETING_LOCATION] = "";
    csvRecord[WalkUploadColumnHeading.MEETING_POSTCODE] = extendedGroupEvent?.groupEvent?.meeting_location?.postcode || "";
    csvRecord[WalkUploadColumnHeading.MEETING_GRIDREF] = this.uploadGridReference(extendedGroupEvent?.groupEvent?.meeting_location);
    csvRecord[WalkUploadColumnHeading.MEETING_LOCATION_DETAILS] = extendedGroupEvent?.groupEvent?.meeting_location?.description || "";
    csvRecord[WalkUploadColumnHeading.EST_FINISH_TIME] = this.walkFinishTimeOrDefault(extendedGroupEvent, this.uploadWalksConfig()?.milesPerHour);
    csvRecord[WalkUploadColumnHeading.FINISHING_LOCATION] = "";
    csvRecord[WalkUploadColumnHeading.FINISHING_POSTCODE] = this.walkFinishPostcode(extendedGroupEvent);
    csvRecord[WalkUploadColumnHeading.FINISHING_GRIDREF] = this.walkFinishGridReference(extendedGroupEvent);
    csvRecord[WalkUploadColumnHeading.FINISHING_LOCATION_DETAILS] = this.finishingLocationDetails(extendedGroupEvent);
    csvRecord[WalkUploadColumnHeading.DIFFICULTY] = this.asString(extendedGroupEvent?.groupEvent?.difficulty?.description);
    csvRecord[WalkUploadColumnHeading.DISTANCE_KM] = walkDistance.kilometres.valueAsString;
    csvRecord[WalkUploadColumnHeading.DISTANCE_MILES] = walkDistance.miles.valueAsString;
    csvRecord[WalkUploadColumnHeading.ASCENT_METRES] = walkAscent.metres.valueAsString;
    csvRecord[WalkUploadColumnHeading.ASCENT_FEET] = walkAscent.feet.valueAsString;
    csvRecord[WalkUploadColumnHeading.DOG_FRIENDLY] = this.featureTrueOrFalseSelection(Feature.DOG_FRIENDLY, extendedGroupEvent);
    csvRecord[WalkUploadColumnHeading.INTRODUCTORY_WALK] = this.featureTrueOrFalseSelection(Feature.INTRODUCTORY_WALK, extendedGroupEvent);
    csvRecord[WalkUploadColumnHeading.NO_STILES] = this.featureTrueOrFalseSelection(Feature.NO_STILES, extendedGroupEvent);
    csvRecord[WalkUploadColumnHeading.FAMILY_FRIENDLY] = this.featureTrueOrFalseSelection(Feature.FAMILY_FRIENDLY, extendedGroupEvent);
    csvRecord[WalkUploadColumnHeading.WHEELCHAIR_ACCESSIBLE] = this.featureTrueOrFalseSelection(Feature.WHEELCHAIR_ACCESSIBLE, extendedGroupEvent);
    csvRecord[WalkUploadColumnHeading.ACCESSIBLE_BY_PUBLIC_TRANSPORT] = this.featureTrueOrFalseSelection(Feature.PUBLIC_TRANSPORT, extendedGroupEvent);
    csvRecord[WalkUploadColumnHeading.CAR_PARKING_AVAILABLE] = this.featureTrueOrFalseSelection(Feature.CAR_PARKING, extendedGroupEvent);
    csvRecord[WalkUploadColumnHeading.CAR_SHARING_AVAILABLE] = this.featureTrueOrFalseSelection(Feature.CAR_SHARING, extendedGroupEvent);
    csvRecord[WalkUploadColumnHeading.COACH_TRIP] = this.featureTrueOrFalseSelection(Feature.COACH_TRIP, extendedGroupEvent);
    csvRecord[WalkUploadColumnHeading.REFRESHMENTS_AVAILABLE_PUB_CAFE] = this.featureTrueOrFalseSelection(Feature.REFRESHMENTS, extendedGroupEvent);
    csvRecord[WalkUploadColumnHeading.TOILETS_AVAILABLE] = this.featureTrueOrFalseSelection(Feature.TOILETS, extendedGroupEvent);
    return csvRecord;
  }

  public walkFinishTimeOrDefault(extendedGroupEvent: ExtendedGroupEvent, milesPerHour: number): string {
    const endTimeValid = extendedGroupEvent?.groupEvent?.end_date_time?.length > 5 && isValidDate(extendedGroupEvent?.groupEvent?.end_date_time);
    if (endTimeValid) {
      return formattedDate(extendedGroupEvent?.groupEvent?.end_date_time, null, UIDateFormat.RAMBLERS_TIME);
    } else {
      return this.walkFinishTime(extendedGroupEvent, milesPerHour);
    }
  }

  public walkDurationMinutes(distanceMiles: number | string, milesPerHour: number): number {
    const minutes = walkingTimeMillis(distanceMiles, milesPerHour) / 60000;
    return Math.ceil(minutes / QUARTER_HOUR_MINUTES) * QUARTER_HOUR_MINUTES;
  }

  public walkFinishTime(extendedGroupEvent: ExtendedGroupEvent, milesPerHour?: number): string {
    const finishTimeMillis = walkStartValue(extendedGroupEvent) +
      walkingTimeMillis(extendedGroupEvent?.groupEvent?.distance_miles, extendedGroupEvent.fields.milesPerHour || milesPerHour);
    const finish = asDateTime(finishTimeMillis);
    const remainder = finish.minute % QUARTER_HOUR_MINUTES;
    const rounded = finish.plus({minutes: remainder === 0 ? 0 : QUARTER_HOUR_MINUTES - remainder}).set({second: 0, millisecond: 0});
    return isoDateTime(rounded.toMillis());
  }

  walkStartTime(extendedGroupEvent: ExtendedGroupEvent): string {
    return extendedGroupEvent?.groupEvent?.start_date_time ? formattedDate(walkStartValue(extendedGroupEvent), null, UIDateFormat.RAMBLERS_TIME) : "";
  }

  private finishTimeNotAfterStart(walk: ExtendedGroupEvent): boolean {
    const startMillis = walkStartValue(walk);
    const finishMillis = this.finishTimeAsValue(walk);
    return Boolean(startMillis && finishMillis && finishMillis <= startMillis);
  }

  private finishTimeAsValue(walk: ExtendedGroupEvent): number | null {
    const end = walk?.groupEvent?.end_date_time?.trim();
    if (!end) {
      return null;
    } else if (end.includes("T") && isValidDate(end)) {
      return asDateTime(end).toMillis();
    } else {
      const start = asDateTime(walk?.groupEvent?.start_date_time);
      const time = parseTimeOfDay(end);
      if (!start?.isValid || !time) {
        return null;
      } else {
        const sameDay = dateAndTimeValue(start.startOf("day"), time);
        if (sameDay <= start.toMillis() && start.hour >= 12 && time.hours < 12) {
          return asDateTime(sameDay).plus({days: 1}).toMillis();
        } else {
          return sameDay;
        }
      }
    }
  }

  private meetingPointChange(walk: ExtendedGroupEvent, ramblersEvent: ExtendedGroupEvent): WalkFieldChange | null {
    const local = walk?.groupEvent?.meeting_location;
    const remote = ramblersEvent?.groupEvent?.meeting_location;
    const changed = this.hasMeetingPoint(walk) && (!this.hasMeetingPoint(ramblersEvent)
      || this.normalisedFieldValue(local?.postcode) !== this.normalisedFieldValue(remote?.postcode)
      || this.normalisedFieldValue(htmlToPlainText(local?.description)) !== this.normalisedFieldValue(htmlToPlainText(remote?.description)));
    return changed ? {
      field: WalkEditField.MEETING_POINT,
      existingValue: this.hasMeetingPoint(ramblersEvent) ? [remote?.description, remote?.postcode].filter(item => !!item).join(", ") : "",
      value: [local?.description, local?.postcode].filter(item => !!item).join(", "),
      meetingPoint: {
        time: this.meetingTime(walk),
        latitude: isNumber(local?.latitude) ? `${local.latitude}` : "",
        longitude: isNumber(local?.longitude) ? `${local.longitude}` : "",
        postcode: local?.postcode || "",
        description: htmlToPlainText(local?.description || "")
      }
    } : null;
  }

  private hasMeetingPoint(extendedGroupEvent: ExtendedGroupEvent): boolean {
    const meetingLocation = extendedGroupEvent?.groupEvent?.meeting_location;
    return !!meetingLocation
      && !!(meetingLocation.postcode || meetingLocation.description || meetingLocation.latitude || this.uploadGridReference(meetingLocation));
  }

  meetingTime(extendedGroupEvent: ExtendedGroupEvent): string {
    return extendedGroupEvent?.groupEvent?.meeting_date_time
      ? formattedDate(extendedGroupEvent.groupEvent.meeting_date_time, null, UIDateFormat.RAMBLERS_TIME)
      : "";
  }

  startingGridReference(extendedGroupEvent: ExtendedGroupEvent): string {
    return this.uploadGridReference(extendedGroupEvent?.groupEvent?.start_location);
  }

  startingPostcode(extendedGroupEvent: ExtendedGroupEvent): string {
    return extendedGroupEvent?.groupEvent?.start_location?.postcode || "";
  }

  walkFinishGridReference(extendedGroupEvent: ExtendedGroupEvent): string {
    return extendedGroupEvent?.groupEvent?.end_location?.grid_reference_10 || "";
  }

  walkFinishPostcode(extendedGroupEvent: ExtendedGroupEvent): string {
    return extendedGroupEvent?.groupEvent?.end_location?.postcode || "";
  }

  walkDate(extendedGroupEvent: ExtendedGroupEvent, format: string): string {
    return formattedDate(extendedGroupEvent?.groupEvent?.start_date_time, null, format);
  }

  private mediaExistsOnWalksManagerNotLocal(localHasMedia: HasMedia, ramblersHasMedia: HasMedia) {
    return this.mediaExistsOnWalksManager(ramblersHasMedia) && (localHasMedia?.media?.length || 0) === 0;
  }

  private mediaExistsOnWalksManager(hasMedia: HasMedia) {
    return hasMedia?.media?.length > 0;
  }

  featureTrueOrFalseSelection(featureCode: Feature, extendedGroupEvent: ExtendedGroupEvent): string {
    return this.featureSelected(featureCode, extendedGroupEvent) ? "TRUE" : "FALSE";
  }

  featureSelected(featureCode: Feature, extendedGroupEvent: ExtendedGroupEvent): boolean {
    return extendedGroupEvent?.groupEvent && combinedFeatures(extendedGroupEvent.groupEvent).some(feature => feature.code === featureCode);
  }

  allFeatures(): Metadata[] {
    return enumKeyValues(Feature).map(feature => this.toFeature(feature.value as Feature));
  }

  toFeature(feature: Feature): Metadata {
    return {code: feature, description: ALL_DESCRIBED_FEATURES.find(item => item.code === feature)?.description};
  }

  private toPublishStatus(localAndRamblersWalk: LocalAndRamblersWalk): PublishStatus {
    const validateGridReferences = false;
    const publishStatus: PublishStatus = {actionRequired: false, publish: false, messages: []};
    const walk: ExtendedGroupEvent = localAndRamblersWalk.localWalk;
    const ramblersWalk: RamblersEventSummaryResponse = localAndRamblersWalk.ramblersWalk;
    const eventType: EventType = walkStatusFor(walk);
    const isApproved = eventType === EventType.APPROVED;
    const publishRequired = true;
    const actionRequired = true;
    if (walk?.fields?.publishing?.ramblers?.publish) {
      if (!ramblersWalk) {
        if (!isApproved) {
          publishStatus.messages.push(`Walk is ${toWalkEventType(eventType)?.description}`);
          publishStatus.actionRequired = actionRequired;
        } else {
          publishStatus.messages.push(NOT_YET_PUBLISHED);
          publishStatus.publish = publishRequired;
        }
      } else {
        if (walk?.groupEvent?.start_location?.postcode && walk?.groupEvent?.start_location?.postcode !== ramblersWalk?.start_location?.postcode) {
          publishStatus.messages.push(`Ramblers postcode is ${ramblersWalk?.start_location?.postcode} but website postcode is ${walk?.groupEvent?.start_location?.postcode}`);
          publishStatus.publish = publishRequired;
        }
        if (validateGridReferences && walk?.groupEvent?.start_location?.grid_reference_10 && walk?.groupEvent?.start_location?.grid_reference_10 !== ramblersWalk?.start_location?.grid_reference_10) {
          publishStatus.messages.push(`Ramblers grid reference is ${ramblersWalk?.start_location?.grid_reference_10} but website grid reference is ${walk?.groupEvent?.start_location?.grid_reference_10}`);
          publishStatus.publish = publishRequired;
        }
        if ((!!ramblersWalk.end_location || this.finishMissingFromRamblers(walk, this.asExtendedGroupEvent(ramblersWalk))) && walk?.groupEvent?.end_location?.postcode && walk?.groupEvent?.end_location?.postcode !== ramblersWalk?.end_location?.postcode) {
          publishStatus.messages.push(`Ramblers postcode is ${ramblersWalk?.end_location?.postcode} but website postcode is ${walk?.groupEvent?.end_location?.postcode}`);
          publishStatus.publish = publishRequired;
        }
        if (validateGridReferences && walk?.groupEvent?.end_location?.grid_reference_10 && walk?.groupEvent?.end_location?.grid_reference_10 !== ramblersWalk?.end_location?.grid_reference_10) {
          publishStatus.messages.push(`Ramblers grid reference is ${ramblersWalk?.end_location?.grid_reference_10} but website grid reference is ${walk?.groupEvent?.end_location?.grid_reference_10}`);
          publishStatus.publish = publishRequired;
        }
        if (this.walkDateMismatch(walk, ramblersWalk)) {
          publishStatus.messages.push(`Ramblers date is ${ramblersWalk.startDate} but group website date is ${displayDate(walk.groupEvent.start_date_time)}`);
          publishStatus.publish = publishRequired;
        }
        if (walk?.groupEvent?.title) {
          const ourTitle = this.walkTitle(walk);
          const ramblersTitle = this.plainTextForUpload(ramblersWalk?.title);
          if (ourTitle !== ramblersTitle) {
            publishStatus.messages.push(`Title difference: ${textDifferenceHtml(ramblersTitle, ourTitle, "On Ramblers", "On website")}`);
            publishStatus.publish = publishRequired;
          }
        }
        if (walk?.groupEvent?.description) {
          const ourDescription = this.transformMarkdownLinks(this.plainTextForUpload(this.longerDescriptionPlusSuffixes(walk)));
          const ramblersDescription = this.plainTextForUpload(ramblersWalk?.description);
          if (ourDescription !== ramblersDescription) {
            publishStatus.messages.push(`Description difference: ${textDifferenceHtml(ramblersDescription, ourDescription, "On Ramblers", "On website")}`);
            publishStatus.publish = publishRequired;
          }
        }
        if (publishStatus.messages.length === 0) {
          publishStatus.messages.push(WALK_PUBLISHED_AND_MATCHING);
        }
      }
    } else {
      if (ramblersWalk) {
        publishStatus.messages.push("Will be deleted from Ramblers");
        publishStatus.publish = publishRequired;
      } else {
        publishStatus.messages.push("Walk is not to be published");
      }
    }
    if (publishStatus.publish && !publishStatus.actionRequired) {
      publishStatus.actionRequired = actionRequired;
    }
    return publishStatus;
  }

  private walkDateMismatch(walk: ExtendedGroupEvent, ramblersWalk: RamblersEventSummaryResponse): boolean {
    const websiteDate = startOfDayValue(walk?.groupEvent?.start_date_time);
    const ramblersDate = isNumber(ramblersWalk?.startDateValue) ? startOfDayValue(ramblersWalk.startDateValue) : null;
    if (!walk?.groupEvent?.start_date_time || !ramblersWalk) {
      return false;
    } else if (isNumber(ramblersDate)) {
      return websiteDate !== ramblersDate;
    } else {
      return displayDate(walk?.groupEvent?.start_date_time) !== ramblersWalk?.startDate;
    }
  }
}
