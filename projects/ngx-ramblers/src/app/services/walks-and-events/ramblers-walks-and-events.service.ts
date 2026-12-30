import { WalksManagerUpdateResponse } from "../../models/walks-manager-update.model";
import { RamblersGroupsService } from "./ramblers-groups.service";
import { HttpClient } from "@angular/common/http";
import { inject, Injectable } from "@angular/core";
import { isEmpty, isEqual, isUndefined } from "es-toolkit/compat";
import { NgxLoggerLevel } from "ngx-logger";
import { firstValueFrom, Observable, ReplaySubject } from "rxjs";
import {
  ALL_EVENT_TYPES,
  DateFormat,
  EventQueryParameters,
  EventsListRequest,
  EventsListSortBy,
  LocationDetails,
  MAXIMUM_PAGE_SIZE,
  PublishStatus,
  RamblersEventsApiResponse,
  RamblersEventSummaryApiResponse,
  RamblersEventSummaryResponse,
  RamblersEventType,
  RamblersGroupEventsRawApiResponse,
  RamblersGroupsApiResponse,
  RamblersGroupsApiResponseApiResponse,
  RamblersWalksUploadRequest,
  WalkLeaderContact,
  WALKS_MANAGER_GO_LIVE_DATE
} from "../../models/ramblers-walks-manager.model";
import { Ramblers } from "../../models/system.model";
import { SortDirection } from "../../models/sort.model";
import {
  DisplayedWalk,
  EventStartDateDescending,
  EventStartDateGreaterThanOrEqualTo,
  EventStartDateLessThan,
  EventStartDateLessThanOrEqualTo,
  GroupEventField,
  LinkSource,
  LinkWithSource,
  LocalAndRamblersWalk,
  MongoIdsSupplied,
  WalkExportData,
  WalkLeadersApiResponse
} from "../../models/walk.model";
import { WalkDisplayService } from "../../pages/walks/walk-display.service";
import { CommitteeConfigService } from "../committee/commitee-config.service";
import { CommitteeReferenceData } from "../committee/committee-reference-data";
import { CommonDataService } from "../common-data-service";
import { DateUtilsService } from "../date-utils.service";
import { Logger, LoggerFactory } from "../logger-factory.service";
import { MemberLoginService } from "../member/member-login.service";
import { StringUtilsService } from "../string-utils.service";
import { SystemConfigService } from "../system/system-config.service";
import { LocalWalksAndEventsService } from "./local-walks-and-events.service";
import { WalksConfigService } from "../system/walks-config.service";
import { WalkRiskAssessmentSection, WalksConfig } from "../../models/walks-config.model";
import { BuiltInRole } from "../../models/committee.model";
import { AlertInstance } from "../notifier.service";
import { ExtendedGroupEvent, GroupEvent, InputSource } from "../../models/group-event.model";
import { mapRamblersEventToExtendedGroupEvent } from "../../functions/walks/ramblers-event.mapper";
import { MemberNamingService } from "../member/member-naming.service";
import { UrlService } from "../url.service";
import { RamblersWalkUploads, walksManagerContactNameAdvice } from "../../functions/walks/ramblers-walk-uploads";
import { RamblersWalkUploader } from "../../models/ramblers-publish-queue.model";

@Injectable({
  providedIn: "root"
})
export class RamblersWalksAndEventsService extends RamblersWalkUploads {

  private logger: Logger = inject(LoggerFactory).createLogger("RamblersWalksAndEventsService", NgxLoggerLevel.ERROR);
  private http = inject(HttpClient);
  private systemConfigService: SystemConfigService = inject(SystemConfigService);
  private localWalksAndEventsService: LocalWalksAndEventsService = inject(LocalWalksAndEventsService);
  private walksConfigService: WalksConfigService = inject(WalksConfigService);
  private stringUtilsService: StringUtilsService = inject(StringUtilsService);
  private dateUtils: DateUtilsService = inject(DateUtilsService);
  private walkDisplayService: WalkDisplayService = inject(WalkDisplayService);
  private memberLoginService: MemberLoginService = inject(MemberLoginService);
  private commonDataService: CommonDataService = inject(CommonDataService);
  private memberNamingService: MemberNamingService = inject(MemberNamingService);
  private urlService: UrlService = inject(UrlService);
  private walkLeadersSubject = new ReplaySubject<WalkLeadersApiResponse>();
  private walksSubject = new ReplaySubject<RamblersEventSummaryApiResponse>();
  private rawWalksSubject = new ReplaySubject<RamblersEventsApiResponse>();
  private groupsService = inject(RamblersGroupsService);
  private committeeReferenceData: CommitteeReferenceData;
  private ramblers: Ramblers;
  private BASE_URL = "/api/ramblers/walks-manager";
  private dryRun = false;

  constructor() {
    super();
    inject(CommitteeConfigService).committeeReferenceDataEvents().subscribe(data => this.committeeReferenceData = data);
    this.systemConfigService.events().subscribe(item => {
      this.ramblers = item.national;
      this.logger.off("systemConfigService:ramblers:", this.ramblers, "item.system", item);
      this.loadAreaGroups(item);
    });
    this.walksConfigService.events().subscribe(walksConfig => {
      this.logger.info("walksConfigService:walksConfig:", walksConfig);
    });
  }

  protected uploadWalksConfig(): WalksConfig {
    return this.walksConfigService.walksConfig();
  }

  protected uploadRiskAssessmentSections(): WalkRiskAssessmentSection[] {
    return this.walksConfigService.riskAssessmentSections();
  }

  protected localWalkPopulation(): boolean {
    return this.walkDisplayService.walkPopulationLocal();
  }

  protected contactNameAdvice(): string {
    return walksManagerContactNameAdvice(this.memberLoginService.allowWalkAdminEdits(), this.committeeReferenceData?.contactUsFieldForBuiltInRole(BuiltInRole.WALKS_CO_ORDINATOR, "fullName"));
  }

  protected publicWalkUrl(walk: ExtendedGroupEvent): string {
    return this.walkDisplayService.walkPublicLink(walk);
  }

  protected uploadGridReference(location: LocationDetails): string {
    return this.walkDisplayService.gridReferenceFrom(location);
  }

  protected uploadImageUrl(url: string): string {
    return this.urlService.imageSource(url, true);
  }

  protected ramblersSites(): Ramblers {
    return this.ramblers;
  }

  protected displayedWalkFor(walk: ExtendedGroupEvent): DisplayedWalk {
    return this.walkDisplayService.toDisplayedWalk(walk);
  }

  protected uploader(): RamblersWalkUploader {
    const member = this.memberLoginService.loggedInMember();
    return {name: member?.firstName || member?.userName, memberId: member?.memberId};
  }

  private async loadAreaGroups(systemConfig: any): Promise<void> {
    const groupCodes = systemConfig?.area?.groups?.map(group => group.groupCode).filter(Boolean) || [];
    if (groupCodes.length > 0) {
      this.logger.info("loadAreaGroups:loading", groupCodes.length, "area groups:", groupCodes);
      const groups = await this.listRamblersGroups(groupCodes);
      this.logger.info("loadAreaGroups:returned groups:", groups);
    }
  }

  static areMongoIdsSupplied(response: any): response is MongoIdsSupplied {
    return !isUndefined((response as MongoIdsSupplied)?._id?.$in);
  }

  static isEventStartDateGreaterThanOrEqualTo(response: any): response is EventStartDateGreaterThanOrEqualTo {
    return !isUndefined((response as EventStartDateGreaterThanOrEqualTo)?.[GroupEventField.START_DATE]?.$gte);
  }

  static isWalkDateLessThan(response: any): response is EventStartDateLessThan {
    return !isUndefined((response as EventStartDateLessThan)?.[GroupEventField.START_DATE]?.$lt);
  }

  static isWalkDateLessThanOrEqualTo(response: any): response is EventStartDateLessThanOrEqualTo {
    return !isUndefined((response as EventStartDateLessThanOrEqualTo)?.[GroupEventField.START_DATE]?.$lte);
  }

  groupNotifications(): Observable<RamblersGroupsApiResponseApiResponse> {
    return this.groupsService.events();
  }

  async queryWalkLeaders(): Promise<WalkLeaderContact[]> {
    this.logger.info("queryWalkLeaders:");
    const date = WALKS_MANAGER_GO_LIVE_DATE;
    const dateEnd = this.dateUtils.dateTimeNow().plus({ months: 12 }).toFormat(DateFormat.WALKS_MANAGER_API);
    const body: EventsListRequest = {
      suppressEventLinking: true,
      types: [RamblersEventType.GROUP_WALK], date, dateEnd, limit: MAXIMUM_PAGE_SIZE
    };
    this.logger.info("queryWalkLeaders:body:", body);
    const apiResponse = await this.commonDataService.responseFrom(this.logger, this.http.post<WalkLeadersApiResponse>(`${this.BASE_URL}/walk-leaders`, body), this.walkLeadersSubject);
    return apiResponse.response;
  }

  async checkWalksManagerUpdate(walkId: string): Promise<WalksManagerUpdateResponse> {
    return firstValueFrom(this.http.get<WalksManagerUpdateResponse>(`${this.BASE_URL}/events/${walkId}/update`));
  }

  async updateFromWalksManager(walkId: string): Promise<WalksManagerUpdateResponse> {
    return firstValueFrom(this.http.post<WalksManagerUpdateResponse>(`${this.BASE_URL}/events/${walkId}/update`, {}));
  }

  async queryById(walkId: string): Promise<ExtendedGroupEvent> {
    this.logger.info("queryById:walkId", walkId);
    const walksRawData: RamblersGroupEventsRawApiResponse = await this.allRamblersEvents({
      inputSource: InputSource.WALKS_MANAGER_CACHE,
      ids: [walkId],
      suppressEventLinking: false
    });
    this.logger.info("queryById:walkId", walkId, "walksRawData:", walksRawData);
    const walks = walksRawData.data.map(remoteWalk => this.toExtendedGroupEvent(remoteWalk, InputSource.WALKS_MANAGER_CACHE));
    if (walks?.length === 1) {
      this.logger.info("walkId", walkId, "returned", this.stringUtilsService.pluraliseWithCount(walks.length, "walk"), "walks were:", walks);
    } else {
      this.logger.warn("walkId", walkId, "returned", this.stringUtilsService.pluraliseWithCount(walks.length, "walk"), "walks were:", walks);
    }
    return walks?.[0];
  }

  async listRamblersWalks(): Promise<RamblersEventSummaryResponse[]> {
    const body: EventsListRequest = {suppressEventLinking: false, types: ALL_EVENT_TYPES};
    const apiResponse = await this.commonDataService.responseFrom(this.logger, this.http.post<RamblersEventSummaryApiResponse>(`${this.BASE_URL}/list-events`, body), this.walksSubject);
    this.logger.debug("received", apiResponse);
    return apiResponse.response;
  }

  async livePublishStatus(walk: ExtendedGroupEvent): Promise<PublishStatus | null> {
    const ramblersId = walk?.groupEvent?.id;
    if (!ramblersId || !walk?.fields?.publishing?.ramblers?.publish) {
      return null;
    } else {
      const body: EventsListRequest = {suppressEventLinking: false, types: ALL_EVENT_TYPES, ids: [ramblersId]};
      const apiResponse = await this.commonDataService.responseFrom(this.logger, this.http.post<RamblersEventSummaryApiResponse>(`${this.BASE_URL}/list-events`, body));
      const ramblersWalk: RamblersEventSummaryResponse = apiResponse.response?.find(event => event.id === ramblersId) || null;
      return ramblersWalk ? this.toWalkExport({localWalk: walk, ramblersWalk}).publishStatus : null;
    }
  }

  async allRamblersEvents(eventQueryParameters: EventQueryParameters): Promise<RamblersGroupEventsRawApiResponse> {
    const walkIdsFromCriteria = this.extractWalkIds(eventQueryParameters.dataQueryOptions?.criteria);
    const usedIds = eventQueryParameters.ids || walkIdsFromCriteria;
    const order = isEqual(eventQueryParameters.dataQueryOptions?.sort, EventStartDateDescending) ? SortDirection.DESC : SortDirection.ASC;
    const sort = EventsListSortBy.DATE;
    const date = usedIds.length > 0 ? null : this.createStartDate(eventQueryParameters.dataQueryOptions?.criteria);
    const dateEnd = usedIds.length > 0 ? null : this.createEndDate(eventQueryParameters.dataQueryOptions?.criteria);
    const body: EventsListRequest = {
      suppressEventLinking: eventQueryParameters.suppressEventLinking,
      types: eventQueryParameters.types || ALL_EVENT_TYPES,
      date,
      dateEnd,
      order,
      sort,
      rawData: true,
      limit: MAXIMUM_PAGE_SIZE,
      ids: usedIds,
      groupCode: eventQueryParameters.groupCode
    };
    const rawData = await this.commonDataService.responseFrom(this.logger, this.http.post<RamblersEventsApiResponse>(`${this.BASE_URL}/list-events`, body), this.rawWalksSubject);
    this.logger.info("allRamblersEvents:eventQueryParameters:", eventQueryParameters, "body:", body,"returned rawData:", rawData.response.data);
    return rawData.response;
  }

  private createStartDate(criteria: object): string {
    if (RamblersWalksAndEventsService.isEventStartDateGreaterThanOrEqualTo(criteria)) {
      return this.dateUtils.asDateTime(criteria?.[GroupEventField.START_DATE]?.$gte)?.toFormat(DateFormat.WALKS_MANAGER_API);
    } else if (RamblersWalksAndEventsService.isWalkDateLessThan(criteria) || isEmpty(criteria)) {
      return WALKS_MANAGER_GO_LIVE_DATE;
    } else {
      return this.dateUtils.dateTimeNow().toFormat(DateFormat.WALKS_MANAGER_API);
    }
  }

  private extractWalkIds(criteria: object): string[] {
    if (RamblersWalksAndEventsService.areMongoIdsSupplied(criteria)) {
      return criteria?._id.$in.map(item => item.toString()) || [];
    } else if (RamblersWalksAndEventsService.isWalkDateLessThan(criteria) || isEmpty(criteria)) {
      return [];
    } else {
      return [];
    }
  }

  private createEndDate(criteria: any): string {
    this.logger.off("createEndDate.criteria:", criteria, "walkDate value:", criteria?.walkDate, "walkDate formatted:", this.dateUtils.asDateTime(criteria?.walkDate).toFormat(DateFormat.WALKS_MANAGER_API));
    if (RamblersWalksAndEventsService.isWalkDateLessThan(criteria)) {
      return this.dateUtils.asDateTime(criteria?.[GroupEventField.START_DATE]?.$lt).minus({ days: 1 })?.toFormat(DateFormat.WALKS_MANAGER_API);
    } else if (RamblersWalksAndEventsService.isWalkDateLessThanOrEqualTo(criteria)) {
      return this.dateUtils.asDateTime(criteria?.[GroupEventField.START_DATE]?.$lte)?.toFormat(DateFormat.WALKS_MANAGER_API);
    } else {
      return this.dateUtils.dateTimeNow().plus({ years: 2 })?.toFormat(DateFormat.WALKS_MANAGER_API);
    }
  }

  async listRamblersGroups(groups: string[]): Promise<RamblersGroupsApiResponse[]> {
    return this.groupsService.list(groups);
  }

  async createWalksForExportPrompt(walks: ExtendedGroupEvent[]): Promise<WalkExportData[]> {
    const ramblersWalksResponses = await this.listRamblersWalks();
    const updatedWalks: LocalAndRamblersWalk[] = await this.updateWalksWithRamblersWalkData(ramblersWalksResponses, walks);
    this.logger.info("createWalksForExportPrompt:", this.stringUtilsService.pluraliseWithCount(ramblersWalksResponses.length, "ramblers walk"), "found:updatedWalks:", updatedWalks);
    return this.returnWalksExport(updatedWalks);
  }

  async updateWalksWithRamblersWalkData(ramblersWalksResponses: RamblersEventSummaryResponse[], localEvents: ExtendedGroupEvent[]): Promise<LocalAndRamblersWalk[]> {
    const savePromises = [];
    this.reconcileWithRamblers(ramblersWalksResponses, localEvents).forEach(walk => this.saveOrLog(savePromises, walk));
    await Promise.all(savePromises);
    return this.localAndRamblersWalksFrom(localEvents, ramblersWalksResponses);
  }

  private saveOrLog(savePromises: any[], localEvent: ExtendedGroupEvent) {
    if (this.dryRun) {
      this.logger.info("Would Update localEvent to:", localEvent, "but dry run is true");
    } else {
      savePromises.push(this.localWalksAndEventsService.createOrUpdate(localEvent));
      this.logger.info("localEvent updated to:", localEvent);
    }
  }

  public notifyWalkUploadStarted(notify: AlertInstance, walksUploadRequest: RamblersWalksUploadRequest) {
    notify.warning({
      title: "Ramblers walks upload",
      message: `Upload of ${this.stringUtilsService.pluraliseWithCount(walksUploadRequest.rows.length, "walk")} to Ramblers has been submitted. Monitor the Walk upload audit tab for progress`
    });
  }

  async all(eventQueryParameters: EventQueryParameters): Promise<ExtendedGroupEvent[]> {
    return this.allRamblersEvents(eventQueryParameters)
      .then((ramblersWalksRawApiResponse: RamblersGroupEventsRawApiResponse) => ramblersWalksRawApiResponse?.data?.map(remoteWalk => this.toExtendedGroupEvent(remoteWalk, eventQueryParameters.inputSource)));
  }

  toExtendedGroupEvent(groupEvent: GroupEvent, inputSource: InputSource, migratedFromId?: string): ExtendedGroupEvent {
    return mapRamblersEventToExtendedGroupEvent(groupEvent, {
      inputSource,
      migratedFromId,
      displayNameBuilder: contactName => this.memberNamingService.createDisplayNameFromContactName(contactName),
      localLinkBuilder: event => this.walkDisplayService.walkLink({fields: null, id: null, groupEvent: event, events: []}),
      additionalLinksBuilder: event => {
        const links: LinkWithSource[] = [];
        if (this.urlService.isMeetupUrl(event.external_url)) {
          links.push({
            title: event.title,
            href: event.external_url,
            source: LinkSource.MEETUP
          });
        }
        return links;
      }
    });
  }
}
