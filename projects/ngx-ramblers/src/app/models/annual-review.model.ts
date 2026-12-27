import { ApiResponse, Identifiable } from "./api-response.model";

export enum AnnualReviewStatus {
  COLLECTING = "collecting",
  PUBLISHED = "published"
}

export enum AnnualReviewSectionStatus {
  NOT_STARTED = "not-started",
  DRAFT = "draft",
  SUBMITTED = "submitted",
  CHANGES_REQUESTED = "changes-requested",
  APPROVED = "approved"
}

export enum AnnualReviewChapter {
  WELCOME = "welcome",
  GROUPS = "groups",
  FEATURES = "features",
  PATHS = "paths",
  MEETING = "meeting"
}

export enum AnnualReviewLayout {
  STORY = "story",
  GALLERY = "gallery",
  POEM = "poem"
}

export enum AnnualReviewPath {
  ROOT = "annual-review",
  CONTRIBUTE = "contribute",
  PREVIEW = "preview"
}

export enum AnnualReviewRouteParam {
  TOKEN = "token",
  REVIEW_ID = "review-id"
}

export interface AnnualReviewPhoto {
  imageSource: string;
  caption?: string;
  width?: number;
  height?: number;
}

export interface AnnualReviewFigure {
  value: string;
  label: string;
}

export interface AnnualReview extends Identifiable {
  path: string;
  year: number;
  title: string;
  organisation: string;
  introduction?: string;
  cover?: AnnualReviewPhoto;
  figures?: AnnualReviewFigure[];
  eventText?: string;
  credits?: string;
  deadline?: number;
  pdfFile?: string;
  status: AnnualReviewStatus;
  previewToken?: string;
  contentWidth?: number | null;
  updatedAt?: number;
}

export interface AnnualReviewContribution {
  title: string;
  summary?: string;
  body?: string;
  byline?: string;
  pullQuote?: string;
  photos?: AnnualReviewPhoto[];
  figures?: AnnualReviewFigure[];
}

export const ANNUAL_REVIEW_NO_GROUP = "none";

export interface AnnualReviewSection extends Identifiable, AnnualReviewContribution {
  reviewId: string;
  slug: string;
  chapter: AnnualReviewChapter;
  layout: AnnualReviewLayout;
  order: number;
  status: AnnualReviewSectionStatus;
  groupCode?: string;
  logo?: string;
  contributorName?: string;
  contributorEmail?: string;
  reviewNote?: string;
  token?: string;
  updatedAt?: number;
  submittedAt?: number;
}

export interface AnnualReviewContent {
  review: AnnualReview;
  sections: AnnualReviewSection[];
}

export interface AnnualReviewContributionForm {
  review: Pick<AnnualReview, "title" | "organisation" | "year" | "deadline" | "status">;
  section: AnnualReviewSection;
  editable: boolean;
}

export interface AnnualReviewContributionRequest {
  contribution: AnnualReviewContribution;
  submit: boolean;
  updatedAt: number | null;
}

export interface AnnualReviewCreateRequest {
  review: Partial<AnnualReview>;
  copySectionsFrom?: string | null;
}

export interface AnnualReviewChapterContent {
  chapter: AnnualReviewChapter;
  title: string;
  sections: AnnualReviewSection[];
}

export interface AnnualReviewBodyPart {
  markdown?: string;
  quote?: string;
  photo?: AnnualReviewPhoto;
}

export interface AnnualReviewBody {
  lead: AnnualReviewPhoto | null;
  parts: AnnualReviewBodyPart[];
  gallery: AnnualReviewPhoto[];
}

export interface AnnualReviewProgress {
  total: number;
  received: number;
  approved: number;
}

export interface AnnualReviewApiResponse<T> extends ApiResponse {
  response?: T;
}

export const ANNUAL_REVIEW_MAX_PHOTOS = 12;
export const ANNUAL_REVIEW_MIN_WIDTH = 36;
export const ANNUAL_REVIEW_MAX_WIDTH = 84;
export const ANNUAL_REVIEW_WIDTH_STEP = 2;
export const ANNUAL_REVIEW_MAX_PHOTO_BYTES = 40 * 1024 * 1024;

export enum AnnualReviewsTab {
  SECTIONS = "sections",
  FRONT_PAGE = "front-page",
  PUBLISH = "publish"
}

export enum AnnualReviewSectionAction {
  COPY_LINK = "copy-link",
  DELETE = "delete",
  EMAIL = "email",
  REPLACE_LINK = "replace-link",
  SETTINGS = "settings"
}

export enum AnnualReviewSectionPanel {
  DELETE = "delete",
  REPLACE_LINK = "replace-link",
  SETTINGS = "settings"
}

export interface AnnualReviewSectionRow {
  section: AnnualReviewSection;
  position: number;
  title: string;
  chapter: string;
  contributor: string;
  status: string;
  updatedAt: number;
}
