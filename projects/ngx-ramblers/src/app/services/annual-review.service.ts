import { HttpClient, HttpErrorResponse } from "@angular/common/http";
import { inject, Injectable } from "@angular/core";
import { firstValueFrom, Observable } from "rxjs";
import {
  AnnualReview,
  AnnualReviewApiResponse,
  AnnualReviewContent,
  AnnualReviewContributionForm,
  AnnualReviewContributionRequest,
  AnnualReviewCreateRequest,
  AnnualReviewSection,
  AnnualReviewStatus
} from "../models/annual-review.model";
import { ContentCacheService } from "./content-cache.service";

@Injectable({
  providedIn: "root"
})
export class AnnualReviewService {
  private http = inject(HttpClient);
  private contentCache = inject(ContentCacheService);
  private readonly BASE_URL = "/api/annual-review";

  published(path: string): Promise<AnnualReviewContent> {
    return this.responseFrom(this.http.get<AnnualReviewApiResponse<AnnualReviewContent>>(`${this.BASE_URL}/published`, {params: {path}}));
  }

  publishedReviews(): Promise<AnnualReview[]> {
    return this.responseFrom(this.http.get<AnnualReviewApiResponse<AnnualReview[]>>(`${this.BASE_URL}/published-reviews`));
  }

  draftReviews(): Promise<AnnualReview[]> {
    return this.responseFrom(this.http.get<AnnualReviewApiResponse<AnnualReview[]>>(`${this.BASE_URL}/draft-reviews`));
  }

  preview(token: string, approvedOnly = false): Promise<AnnualReviewContent> {
    return this.responseFrom(this.http.get<AnnualReviewApiResponse<AnnualReviewContent>>(`${this.BASE_URL}/preview/${encodeURIComponent(token)}`, {params: approvedOnly ? {approved: true} : {}}));
  }

  reviews(): Promise<AnnualReviewContent[]> {
    return this.responseFrom(this.http.get<AnnualReviewApiResponse<AnnualReviewContent[]>>(`${this.BASE_URL}/reviews`));
  }

  review(id: string): Promise<AnnualReviewContent> {
    return this.responseFrom(this.http.get<AnnualReviewApiResponse<AnnualReviewContent>>(`${this.BASE_URL}/reviews/${id}`));
  }

  create(request: AnnualReviewCreateRequest): Promise<AnnualReviewContent> {
    return this.responseFrom(this.http.post<AnnualReviewApiResponse<AnnualReviewContent>>(`${this.BASE_URL}/reviews`, request));
  }

  update(id: string, changes: Partial<AnnualReview>): Promise<AnnualReview> {
    return this.responseFrom(this.http.put<AnnualReviewApiResponse<AnnualReview>>(`${this.BASE_URL}/reviews/${id}`, changes));
  }

  async changeStatus(id: string, status: AnnualReviewStatus): Promise<AnnualReview> {
    const review = await this.responseFrom(this.http.put<AnnualReviewApiResponse<AnnualReview>>(`${this.BASE_URL}/reviews/${id}/status`, {status}));
    this.contentCache.clear();
    return review;
  }

  changeWidth(id: string, contentWidth: number | null): Promise<AnnualReview> {
    return this.responseFrom(this.http.put<AnnualReviewApiResponse<AnnualReview>>(`${this.BASE_URL}/reviews/${id}/width`, {contentWidth}));
  }

  changeFullScreen(id: string, fullScreen: boolean): Promise<AnnualReview> {
    return this.responseFrom(this.http.put<AnnualReviewApiResponse<AnnualReview>>(`${this.BASE_URL}/reviews/${id}/full-screen`, {fullScreen}));
  }

  createPdf(id: string): Promise<AnnualReview> {
    return this.responseFrom(this.http.post<AnnualReviewApiResponse<AnnualReview>>(`${this.BASE_URL}/reviews/${id}/pdf`, {}));
  }

  createSection(reviewId: string, section: Partial<AnnualReviewSection>): Promise<AnnualReviewSection> {
    return this.responseFrom(this.http.post<AnnualReviewApiResponse<AnnualReviewSection>>(`${this.BASE_URL}/reviews/${reviewId}/sections`, section));
  }

  updateSection(id: string, changes: Partial<AnnualReviewSection>): Promise<AnnualReviewSection> {
    return this.responseFrom(this.http.put<AnnualReviewApiResponse<AnnualReviewSection>>(`${this.BASE_URL}/sections/${id}`, changes));
  }

  replaceSectionLink(id: string): Promise<AnnualReviewSection> {
    return this.responseFrom(this.http.post<AnnualReviewApiResponse<AnnualReviewSection>>(`${this.BASE_URL}/sections/${id}/link`, {}));
  }

  deleteSection(id: string): Promise<AnnualReviewSection> {
    return this.responseFrom(this.http.delete<AnnualReviewApiResponse<AnnualReviewSection>>(`${this.BASE_URL}/sections/${id}`));
  }

  contribution(token: string): Promise<AnnualReviewContributionForm> {
    return this.responseFrom(this.http.get<AnnualReviewApiResponse<AnnualReviewContributionForm>>(`${this.BASE_URL}/contribution/${encodeURIComponent(token)}`));
  }

  saveContribution(token: string, request: AnnualReviewContributionRequest): Promise<AnnualReviewContributionForm> {
    return this.responseFrom(this.http.put<AnnualReviewApiResponse<AnnualReviewContributionForm>>(`${this.BASE_URL}/contribution/${encodeURIComponent(token)}`, request));
  }

  contributionPhotoUrl(token: string): string {
    return `${this.BASE_URL}/contribution/${encodeURIComponent(token)}/photos`;
  }

  photoUrl(): string {
    return `${this.BASE_URL}/photos`;
  }

  errorMessage(error: unknown): string {
    const message = (error as HttpErrorResponse)?.error?.error;
    return message || "Something went wrong. Please check your connection and try again.";
  }

  private async responseFrom<T>(request: Observable<AnnualReviewApiResponse<T>>): Promise<T> {
    return (await firstValueFrom(request)).response;
  }
}
