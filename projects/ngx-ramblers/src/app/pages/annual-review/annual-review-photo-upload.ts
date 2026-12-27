import { HttpErrorResponse } from "@angular/common/http";
import { Component, effect, inject, input, OnDestroy, output, signal } from "@angular/core";
import { FileUploader, FileUploadModule } from "ng2-file-upload";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faImages, faSpinner } from "@fortawesome/free-solid-svg-icons";
import { AuthService } from "../../auth/auth.service";
import { ANNUAL_REVIEW_MAX_PHOTO_BYTES, AnnualReviewPhoto } from "../../models/annual-review.model";
import { nativeApiUrl } from "../../functions/native-walking";

@Component({
  selector: "app-annual-review-photo-upload",
  template: `
    <input #fileInput type="file" class="d-none" accept="image/jpeg,image/png,image/webp" [multiple]="multiple()"
           ng2FileSelect [uploader]="uploader"/>
    <div class="d-flex flex-wrap gap-2 align-items-stretch">
      <button type="button" class="btn btn-primary" [disabled]="busy()" (click)="fileInput.click()">
        <fa-icon [icon]="busy() ? faSpinner : faImages" [animation]="busy() ? 'spin' : undefined"/>
        {{ busy() ? "Adding photos" : label() }}
      </button>
      <div ng2FileDrop [uploader]="uploader" class="drop-zone mt-0 flex-grow-1 d-none d-md-flex align-items-center justify-content-center"
           [class.file-over]="fileOver()" (fileOver)="fileOver.set($event)">
        Or drop photos here
      </div>
    </div>
  `,
  imports: [FileUploadModule, FontAwesomeModule]
})
export class AnnualReviewPhotoUploadComponent implements OnDestroy {
  private authService = inject(AuthService);
  readonly url = input.required<string>();
  readonly label = input("Add photos");
  readonly multiple = input(true);
  readonly added = output<AnnualReviewPhoto>();
  readonly failed = output<string>();
  readonly busy = signal(false);
  readonly fileOver = signal(false);
  readonly uploader = new FileUploader({url: "", itemAlias: "file", autoUpload: true, authTokenHeader: "Authorization"});
  protected readonly faImages = faImages;
  protected readonly faSpinner = faSpinner;

  constructor() {
    effect(() => {
      this.uploader.setOptions({...this.uploader.options, url: nativeApiUrl(this.url())});
    });
    this.uploader.onAfterAddingFile = item => {
      if (item.file.size > ANNUAL_REVIEW_MAX_PHOTO_BYTES) {
        item.remove();
        this.failed.emit(`${item.file.name} is too large. Each photo can be up to 40MB.`);
      }
    };
    this.uploader.onBeforeUploadItem = item => {
      const token = this.authService.authToken();
      item.withCredentials = false;
      this.uploader.authToken = token ? `Bearer ${token}` : null;
      this.busy.set(true);
    };
    this.uploader.onSuccessItem = (_item, response) => this.added.emit(JSON.parse(response).response);
    this.uploader.onErrorItem = (item, response) => this.failed.emit(`${item.file.name}: ${this.failureMessage(response)}`);
    this.uploader.onCompleteAll = () => {
      this.busy.set(false);
      this.uploader.clearQueue();
    };
  }

  ngOnDestroy(): void {
    this.uploader.cancelAll();
  }

  private failureMessage(response: string | HttpErrorResponse): string {
    try {
      return JSON.parse(response as string).error;
    } catch {
      return "the photo could not be added. Please try again.";
    }
  }
}
