import { accessLevelPermitted } from "../../functions/access-level";
import { inject, Injectable } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { BehaviorSubject, merge, Observable } from "rxjs";
import { NgxLoggerLevel } from "ngx-logger";
import { MailchimpCampaign, MailchimpCampaignVersion2 } from "../../models/mailchimp.model";
import { isUndefined } from "es-toolkit/compat";
import {
  ACCESS_LEVEL_DEFINITIONS,
  contentAccessLevels,
  AccessLevel,
  AccessLevelData,
  MailchimpCampaignMixedVersion,
  MemberResource,
  ResourceSubject,
  ResourceType,
  ResourceTypeData
} from "../../models/member-resource.model";
import { SiteEditService } from "../../site-edit/site-edit.service";
import { DateUtilsService } from "../date-utils.service";
import { Logger, LoggerFactory } from "../logger-factory.service";
import { MemberLoginService } from "./member-login.service";
import { SystemConfigService } from "../system/system-config.service";
import { areaSite } from "../../functions/site-membership";

@Injectable({
  providedIn: "root"
})
export class MemberResourcesReferenceDataService {

  private logger: Logger = inject(LoggerFactory).createLogger("MemberResourcesReferenceDataService", NgxLoggerLevel.ERROR);
  private siteEditService = inject(SiteEditService);
  protected dateUtils = inject(DateUtilsService);
  private memberLoginService = inject(MemberLoginService);
  private systemConfigService = inject(SystemConfigService);
  private http = inject(HttpClient);
  private platformAdminEnabledSubject = new BehaviorSubject<boolean>(false);

  private get platformAdminEnabled(): boolean {
    return this.platformAdminEnabledSubject.value;
  }

  constructor() {
    this.loadPlatformAdminStatus();
  }

  platformAdminEnabledChanges(): Observable<boolean> {
    return this.platformAdminEnabledSubject.asObservable();
  }

  platformAdminOn(): boolean {
    return this.platformAdminEnabled;
  }

  siteChanges(): Observable<unknown> {
    return merge(this.platformAdminEnabledChanges(), this.systemConfigService.events());
  }

  areaSiteOn(): boolean {
    return areaSite(this.systemConfigService.systemConfig());
  }

  private loadPlatformAdminStatus() {
    this.http.get<{ platformAdminEnabled: boolean }>("/api/environment-setup/status")
      .subscribe({
        next: response => {
          this.platformAdminEnabledSubject.next(response?.platformAdminEnabled || false);
          this.logger.info("platformAdminEnabled:", this.platformAdminEnabled);
        },
        error: () => {
          this.platformAdminEnabledSubject.next(false);
        }
      });
  }

  static isMailchimpCampaign(campaign: MailchimpCampaignVersion2 | MailchimpCampaign): campaign is MailchimpCampaign {
    return !isUndefined((campaign as MailchimpCampaign)?.long_archive_url);
  }

  resourceSubjectForSubject(subject: string): ResourceSubject {
    return this.subjects().find(item => item.id === subject);
  }

  subjects(): ResourceSubject[] {
    return [
      {
        id: "guide",
        description: "Guide"
      },
      {
        id: "newsletter",
        description: "Newsletter"
      },
      {
        id: "siteReleaseNote",
        description: "Site Release Note"
      },
      {
        id: "walkPlanning",
        description: "Walking Planning Advice"
      }
    ];
  }

  resourceTypes(): ResourceTypeData[] {

    return [
      {
        id: "email",
        description: "Email",
        action: "View email",
        icon() {
          return "/assets/images/local/mailchimp.jpeg";
        },
        resourceUrl(memberResource: MemberResource) {
          const campaign: MailchimpCampaignMixedVersion = memberResource?.data?.campaign;
          if (MemberResourcesReferenceDataService.isMailchimpCampaign(campaign)) {
            return campaign?.long_archive_url;
          } else {
            return campaign?.archive_url_long;
          }
        }
      },
      {
        id: "file",
        description: "File",
        action: "Download",
        icon(memberResource) {
          return this.fileUtilsService.icon(memberResource, "data");
        },
        resourceUrl(memberResource) {
          return memberResource && memberResource.data.fileNameData ? this.urlService.baseUrl() + this.contentMetadataService.baseUrl("memberResources") + "/" + memberResource.data.fileNameData.awsFileName : "";
        }
      },
      {
        id: "url",
        action: "View page",
        description: "External Link",
        icon() {
          return "images/ramblers/favicon.ico";
        },
        resourceUrl() {
          return "TBA";
        }
      }
    ];
  }

  accessLevels(): AccessLevelData[] {
    return this.accessLevelData().filter(item => item.id !== AccessLevel.AREA_SITE || this.areaSiteOn());
  }

  private accessLevelData(): AccessLevelData[] {
    return contentAccessLevels().map(id => ({
      id,
      description: ACCESS_LEVEL_DEFINITIONS[id].description,
      includeAccessLevelIds: ACCESS_LEVEL_DEFINITIONS[id].includeAccessLevelIds,
      filter: () => this.siteEditService.active() || accessLevelPermitted(id, this.memberLoginService.loggedInMember(), this.platformAdminEnabled, this.memberLoginService.emailedAccessActive(), this.areaSiteOn())
    }));
  }

  accessLevelViewTypes(): AccessLevelData[] {
    return this.accessLevels().filter(item => item.id !== AccessLevel.HIDDEN);
  }

  defaultMemberResource(): MemberResource {
    return {
      data: {},
      resourceType: ResourceType.EMAIL,
      accessLevel: AccessLevel.HIDDEN,
      createdDate: this.dateUtils.nowAsValue(),
      createdBy: this.memberLoginService.loggedInMember().memberId
    };
  }

  resourceTypeDataFor(resourceType): ResourceTypeData {
    const resourceTypeData = this.resourceTypes().find(type => type.id === resourceType);
    this.logger.debug("resourceType:", resourceType, "resourceTypeData:", resourceTypeData);
    return resourceTypeData;
  }

  accessLevelFor(accessLevel: AccessLevel): AccessLevelData {
    const level: AccessLevelData = this.accessLevelData().find(level => level.id === accessLevel);
    this.logger.info("accessLevel for", accessLevel, level);
    return level;
  }

}
