import { inject, Injectable } from "@angular/core";
import { cloneDeep, isNil, toPairs } from "es-toolkit/compat";
import { Params } from "@angular/router";
import { encodedQueryParams, QUERY_BOOLEAN, QUERY_ID, QueryParamSpecs, QueryParamValues } from "../../functions/query-params";
import { last } from "es-toolkit/compat";
import { ModalOptions } from "ngx-bootstrap/modal";
import { NgxLoggerLevel } from "ngx-logger";
import { Observable } from "rxjs";
import { CommitteeFile, GroupEventType, groupEventTypeFor } from "../../models/committee.model";
import { BROWSER_VIEWABLE_FILE_EXTENSIONS, CONVERTIBLE_DOCUMENT_EXTENSIONS, FILE_ICON_EXTENSIONS, FileServeDisposition, OFFICE_FILE_EXTENSIONS } from "../../models/aws-object.model";
import { EM_DASH_WITH_SPACES } from "../../models/content-text.model";
import { Confirm, StoredValue } from "../../models/ui-actions.model";
import { CommitteeConfigService } from "../../services/committee/commitee-config.service";
import { CommitteeFileService } from "../../services/committee/committee-file.service";
import { CommitteeReferenceData } from "../../services/committee/committee-reference-data";
import { ContentMetadataService } from "../../services/content-metadata.service";
import { DateUtilsService } from "../../services/date-utils.service";
import { Logger, LoggerFactory } from "../../services/logger-factory.service";
import { MemberLoginService } from "../../services/member/member-login.service";
import { AlertInstance } from "../../services/notifier.service";
import { StringUtilsService } from "../../services/string-utils.service";
import { UrlService } from "../../services/url.service";
import { RamblersEventType } from "../../models/ramblers-walks-manager.model";
import { ExtendedGroupEvent } from "../../models/group-event.model";
import { committeeDocumentSlug, committeeFileByReference, committeeFileReference, committeeFileReferences, meetingMinutesDocumentSlug } from "../../functions/committee-documents-page";
import { MEETING_MINUTES_TEMPLATE_ID } from "../../models/video-meeting.model";
import { officeViewerEmbedUrl, officeViewerUrl } from "../../functions/office-viewer";

export const COMMITTEE_DOCUMENT_QUERY_SPECS: QueryParamSpecs = {
  [StoredValue.ACCESS]: QUERY_ID,
  [StoredValue.DOCUMENT]: QUERY_ID,
  [StoredValue.FILE]: QUERY_ID,
  [StoredValue.PRINT]: QUERY_BOOLEAN
};

function committeeDocumentQueryString(queryParams: Params): string {
  return toPairs(queryParams)
    .filter(([, value]) => !isNil(value))
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join("&");
}

@Injectable({
  providedIn: "root"
})

export class CommitteeDisplayService {
  private logger: Logger = inject(LoggerFactory).createLogger("CommitteeDisplayService", NgxLoggerLevel.ERROR);
  private memberLoginService = inject(MemberLoginService);
  urlService = inject(UrlService);
  private stringUtils = inject(StringUtilsService);
  private dateUtils = inject(DateUtilsService);
  private committeeFileService = inject(CommitteeFileService);
  private contentMetadataService = inject(ContentMetadataService);
  private committeeConfig = inject(CommitteeConfigService);
  public committeeFileBaseUrl = this.contentMetadataService.baseUrl("committeeFiles");
  private referenceFilesSource: CommitteeFile[] | null = null;
  private referencesById = new Map<string, string>();
  public committeeReferenceData: CommitteeReferenceData;
  public confirm: Confirm = new Confirm();

  constructor() {
    this.committeeConfig.committeeReferenceDataEvents().subscribe(data => this.committeeReferenceData = data);
    this.logger.debug("this.memberLoginService", this.memberLoginService.loggedInMember());
  }

  configEvents(): Observable<CommitteeReferenceData> {
    return this.committeeConfig.committeeReferenceDataEvents();
  }

  defaultCommitteeFile(): CommitteeFile {
    return cloneDeep({
      createdDate: this.dateUtils.dateTimeNow().toMillis(),
      eventDate: this.dateUtils.dateTimeNowNoTime().toMillis(),
      fileType: this.fileTypes()[0]?.description
    });
  }

  createModalOptions(initialState?: any): ModalOptions {
    return {
      class: "modal-xl",
      animated: false,
      backdrop: "static",
      ignoreBackdropClick: false,
      keyboard: true,
      focus: true,
      show: true,
      initialState: cloneDeep(initialState)
    };
  }

  fileTypes() {
    return this.committeeReferenceData?.fileTypes();
  }

  allowSend() {
    return this.memberLoginService.allowFileAdmin();
  }

  allowAddCommitteeFile() {
    return this.fileTypes() && this.memberLoginService.allowFileAdmin();
  }

  allowEditCommitteeFile(committeeFile: CommitteeFile) {
    return this.allowAddCommitteeFile() && committeeFile?.id;
  }

  allowDeleteCommitteeFile(committeeFile: CommitteeFile) {
    return this.allowEditCommitteeFile(committeeFile);
  }

  confirmDeleteCommitteeFile(notify: AlertInstance, committeeFile: CommitteeFile): Promise<CommitteeFile> {
    return this.committeeFileService.delete(committeeFile)
      .then((response) => {
        this.confirm.clear();
        return response;
      });
  }

  isComposedDocument(committeeFile: CommitteeFile): boolean {
    return !!committeeFile?.document;
  }

  documentQueryParams(committeeFile: CommitteeFile): Params {
    const slug = this.committeeFileSlug(committeeFile);
    if (committeeFile?.id && slug) {
      const param = this.isComposedDocument(committeeFile) ? StoredValue.DOCUMENT : StoredValue.FILE;
      return encodedQueryParams({[param]: slug}, COMMITTEE_DOCUMENT_QUERY_SPECS);
    } else {
      return {};
    }
  }

  documentPageUrl(committeeFile: CommitteeFile, sourcePagePath?: string, base: string = this.urlService.baseUrl(), extraQueryValues: QueryParamValues = {}): string {
    const documentParams = this.documentQueryParams(committeeFile);
    if (toPairs(documentParams).length > 0) {
      const pagePath = sourcePagePath || this.urlService.urlPath();
      const query = committeeDocumentQueryString({...documentParams, ...encodedQueryParams(extraQueryValues, COMMITTEE_DOCUMENT_QUERY_SPECS)});
      return `${base}/${pagePath}?${query}`;
    } else {
      return "";
    }
  }

  composedDocumentPrintUrl(committeeFile: CommitteeFile, sourcePagePath?: string): string {
    return this.documentPageUrl(committeeFile, sourcePagePath, this.urlService.baseUrl(), {[StoredValue.PRINT]: true});
  }

  fileUrlOpensDocumentPage(committeeFile: CommitteeFile): boolean {
    return this.isComposedDocument(committeeFile) || !this.committeeReferenceData?.isPublic(committeeFile.fileType);
  }

  fileUrlDownloads(committeeFile: CommitteeFile): boolean {
    return !this.fileUrlOpensDocumentPage(committeeFile) && !this.urlService.isRemoteUrl(committeeFile?.fileNameData?.awsFileName);
  }

  fileUrl(committeeFile: CommitteeFile, sourcePagePath?: string) {
    if (this.fileUrlOpensDocumentPage(committeeFile)) {
      return this.documentPageUrl(committeeFile, sourcePagePath);
    } else {
      return this.committeeFileUrl(committeeFile, FileServeDisposition.DOWNLOAD);
    }
  }

  emailedFileOpensInBrowser(committeeFile: CommitteeFile): boolean {
    return !this.fileUrlDownloads(committeeFile) || this.isBrowserViewable(committeeFile);
  }

  emailedFileUrl(committeeFile: CommitteeFile, sourcePagePath?: string): string {
    if (this.fileUrlDownloads(committeeFile) && this.isBrowserViewable(committeeFile)) {
      return this.pdfViewUrl(committeeFile, "Fit");
    } else {
      return this.fileUrl(committeeFile, sourcePagePath);
    }
  }

  viewUrl(committeeFile: CommitteeFile, sourcePagePath?: string) {
    if (committeeFile?.id && this.canViewInBrowser(committeeFile)) {
      return this.documentPageUrl(committeeFile, sourcePagePath);
    } else {
      return this.directViewUrl(committeeFile);
    }
  }

  directViewUrl(committeeFile: CommitteeFile) {
    if (this.isComposedDocument(committeeFile)) {
      return this.documentPageUrl(committeeFile);
    } else if (this.isOfficeViewable(committeeFile)) {
      return this.officeViewerUrl(committeeFile);
    } else {
      return this.committeeFileUrl(committeeFile, FileServeDisposition.INLINE);
    }
  }

  attachmentEmbedUrl(committeeFile: CommitteeFile): string {
    if (this.isOfficeViewable(committeeFile)) {
      return officeViewerEmbedUrl(this.committeeFileUrl(committeeFile, undefined, this.urlService.publicBaseUrl()));
    } else {
      return this.pdfViewUrl(committeeFile, "FitH");
    }
  }

  private pdfViewUrl(committeeFile: CommitteeFile, view: string): string {
    const url = this.committeeFileUrl(committeeFile, FileServeDisposition.INLINE);
    return url && this.fileExtensionIs(committeeFile?.fileNameData?.awsFileName, ["pdf"]) ? `${url}#view=${view}` : url;
  }

  canViewInBrowser(committeeFile: CommitteeFile): boolean {
    return this.isComposedDocument(committeeFile) || this.isBrowserViewable(committeeFile) || this.isOfficeViewable(committeeFile);
  }

  canConvertToComposedDocument(committeeFile: CommitteeFile): boolean {
    return !this.isComposedDocument(committeeFile)
      && this.fileExtensionIs(committeeFile?.fileNameData?.awsFileName, CONVERTIBLE_DOCUMENT_EXTENSIONS);
  }

  private isBrowserViewable(committeeFile: CommitteeFile): boolean {
    return this.fileExtensionIs(committeeFile?.fileNameData?.awsFileName, BROWSER_VIEWABLE_FILE_EXTENSIONS);
  }

  isOfficeViewable(committeeFile: CommitteeFile): boolean {
    return this.fileExtensionIs(committeeFile?.fileNameData?.awsFileName, OFFICE_FILE_EXTENSIONS);
  }

  private officeViewerUrl(committeeFile: CommitteeFile): string {
    return officeViewerUrl(this.committeeFileUrl(committeeFile, undefined, this.urlService.publicBaseUrl()));
  }

  private committeeFileUrl(committeeFile: CommitteeFile, disposition?: FileServeDisposition, base: string = this.urlService.baseUrl()) {
    if (!committeeFile) {
      return "";
    } else if (this.urlService.isRemoteUrl(committeeFile?.fileNameData?.awsFileName)) {
      return committeeFile.fileNameData.awsFileName;
    } else {
      const baseUrl = base + "/" + this.committeeFileBaseUrl + "/" + committeeFile?.fileNameData?.awsFileName;
      const originalFileName = committeeFile?.fileNameData?.originalFileName;
      return originalFileName && disposition
        ? `${baseUrl}?${disposition}=${encodeURIComponent(originalFileName)}`
        : baseUrl;
    }
  }

  committeeFileSlug(committeeFile: CommitteeFile): string {
    const slug = this.legacyCommitteeFileSlug(committeeFile);
    const readable = this.readableReference(committeeFile);
    if (this.isRoomMinutes(committeeFile)) {
      return slug;
    } else if (readable) {
      return readable;
    } else {
      return committeeFileReference(slug, committeeFile?.id ?? null);
    }
  }

  async committeeFileSlugWhenReady(committeeFile: CommitteeFile): Promise<string> {
    await this.committeeFileService.loadReferenceFiles();
    return this.committeeFileSlug(committeeFile);
  }

  private readableReference(committeeFile: CommitteeFile): string | null {
    const files = this.committeeFileService.knownReferenceFiles();
    if (!files || !committeeFile?.id) {
      return null;
    } else {
      if (files !== this.referenceFilesSource) {
        this.referenceFilesSource = files;
        this.referencesById = committeeFileReferences(files, file => this.legacyCommitteeFileSlug(file));
      }
      return this.referencesById.get(committeeFile.id) ?? null;
    }
  }

  committeeFileMatchingSlug(files: CommitteeFile[], slug: string | null): CommitteeFile | null {
    const reference = this.committeeFileService.knownReferenceFiles() || files;
    const matched = committeeFileByReference(reference, slug, file => this.legacyCommitteeFileSlug(file));
    const matchedInFiles = matched ? files.find(file => file.id === matched.id) : null;
    return matchedInFiles ?? committeeFileByReference(files, slug, file => this.legacyCommitteeFileSlug(file));
  }

  private isRoomMinutes(file: CommitteeFile): boolean {
    return file?.document?.templateId === MEETING_MINUTES_TEMPLATE_ID && !!file.meeting?.room;
  }

  private legacyCommitteeFileSlug(committeeFile: CommitteeFile): string {
    const room = committeeFile?.meeting?.room;
    if (this.isRoomMinutes(committeeFile)) {
      return meetingMinutesDocumentSlug(room);
    } else {
      const dateStr = this.dateUtils.asString(committeeFile?.eventDate, undefined, this.dateUtils.formats.displayDateTh);
      const title = committeeFile?.fileNameData?.title || committeeFile?.document?.title || committeeFile?.fileType || "";
      return committeeDocumentSlug(title, dateStr);
    }
  }

  fileTitle(committeeFile: CommitteeFile) {
    if (!committeeFile) {
      return "";
    }
    const title = committeeFile.fileNameData?.title || committeeFile.document?.title || "";
    const dateStr = this.dateUtils.asString(committeeFile.eventDate, undefined, this.dateUtils.formats.displayDateTh);
    const dateAndTime = committeeFile.eventDate && !this.dateUtils.isDateOnly(committeeFile.eventDate)
      ? `${dateStr}, ${this.dateUtils.asString(committeeFile.eventDate, undefined, this.dateUtils.formats.displayTime)}`
      : dateStr;
    return title ? `${dateAndTime}${EM_DASH_WITH_SPACES}${title}` : dateAndTime;
  }

  fileExtensionIs(fileName, extensions: string[]) {
    return extensions.includes(this.fileExtension(fileName));
  }

  fileExtension(fileName: string) {
    return fileName ? last(fileName.split(".")).toLowerCase() : "";
  }

  iconFile(committeeFile: CommitteeFile): string {
    if (this.isComposedDocument(committeeFile)) {
      return "icon-composed.svg";
    } else if (this.fileExtensionIs(committeeFile?.fileNameData?.awsFileName, FILE_ICON_EXTENSIONS)) {
      return "icon-" + this.fileExtension(committeeFile?.fileNameData?.awsFileName).substring(0, 3) + ".svg";
    } else {
      return "icon-default.svg";
    }
  }

  ramblersEventType(walk: ExtendedGroupEvent): RamblersEventType {
    return walk?.groupEvent?.item_type || RamblersEventType.GROUP_WALK;
  }

  groupEventType(walk: ExtendedGroupEvent): GroupEventType {
    switch (this.ramblersEventType(walk)) {
      case RamblersEventType.GROUP_WALK:
        return groupEventTypeFor("walk");
      case RamblersEventType.GROUP_EVENT:
        return groupEventTypeFor("socialEvent");
      case RamblersEventType.WELLBEING_WALK:
        return groupEventTypeFor("walk");
    }
  }

}
