import { Component, Input } from "@angular/core";
import { BackgroundsOverlay } from "../../../models/content-text.model";
import { PapercutOutline, PapercutShape } from "../../../models/papercut.model";
import { defaultPapercutBackground, PAPERCUT_COLOURS, PAPERCUT_OUTLINES, papercutOutline } from "../../../functions/papercut";
import { FormsModule } from "@angular/forms";
import { classColourCloudy, classColourGranite, rgbColourGrey, rgbColourMintcake } from "../../../models/system.model";

@Component({
  selector: "app-papercut-settings",
  imports: [FormsModule],
  template: `
    <label for="{{id}}-background-type">Background</label>
    <select class="form-control" id="{{id}}-background-type"
            [ngModel]="!!overlay.papercut"
            (ngModelChange)="usePapercut($event)">
      <option [ngValue]="false">Uploaded background images</option>
      <option [ngValue]="true">Ramblers papercut</option>
    </select>
    @if (overlay.papercut) {
      <p class="small text-muted mt-2 mb-2">Drag the photo or the round handle in the preview to position them.</p>
      <label>Colours</label>
      <div class="choices">
        @for (colour of colours; track colour.class) {
          <button type="button" class="choice" [class.selected]="overlay.papercut.colourClasses.includes(colour.class)"
                  [attr.aria-pressed]="overlay.papercut.colourClasses.includes(colour.class)"
                  (click)="toggleColour(colour.class)">
            <span class="swatch" [style.background]="colour.colour"></span>
            <span class="choice-name">{{ colour.name }}</span>
          </button>
        }
      </div>
      <label class="mt-2">Shapes</label>
      <div class="choices">
        @for (outline of outlines; track outline.shape) {
          <button type="button" class="choice" [class.selected]="overlay.papercut.shapes.includes(outline.shape)"
                  [attr.aria-pressed]="overlay.papercut.shapes.includes(outline.shape)"
                  (click)="toggleShape(outline.shape)">
            <svg class="swatch" viewBox="-60 0 130 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
              <rect x="-100" width="300" height="100" [attr.fill]="photoColour"/>
              <path fill="#fff" [attr.d]="path(outline.path)"/>
              <path [attr.fill]="panelColour" [attr.d]="path(outline.panel)"/>
            </svg>
            <span class="choice-name">{{ outline.name }}</span>
          </button>
        }
      </div>
      <p class="small text-muted mt-2 mb-0">Choose none to let them take turns.</p>
    }
  `,
  styles: [`
    :host
      display: block

    .choices
      display: flex
      flex-wrap: wrap
      gap: 8px

    .choice
      width: 88px
      padding: 0
      border: 2px solid #dee2e6
      border-radius: 6px
      background: #fff
      overflow: hidden

    .choice.selected
      border-color: rgb(64, 65, 65)
      box-shadow: 0 0 0 1px rgb(64, 65, 65)

    .swatch
      display: block
      width: 100%
      height: 44px

    .choice-name
      display: block
      padding: 2px 4px
      font-size: 0.75rem
  `]
})
export class PapercutSettingsComponent {
  @Input() overlay: BackgroundsOverlay;
  @Input() id: string;
  protected readonly colours = PAPERCUT_COLOURS;
  protected readonly outlines: PapercutOutline[] = PAPERCUT_OUTLINES;
  protected readonly path = papercutOutline;
  protected readonly photoColour = rgbColourGrey;
  protected readonly panelColour = rgbColourMintcake;

  usePapercut(chosen: boolean) {
    this.overlay.papercut = chosen ? defaultPapercutBackground() : null;
    if (chosen) {
      this.overlay.titleColourClass = this.readableColour(this.overlay.titleColourClass);
      this.overlay.textColourClass = this.readableColour(this.overlay.textColourClass);
    }
  }

  private readableColour(colourClass: string): string {
    return !colourClass || colourClass === classColourCloudy ? classColourGranite : colourClass;
  }

  toggleColour(colourClass: string) {
    this.overlay.papercut.colourClasses = this.toggled(this.overlay.papercut.colourClasses, colourClass);
  }

  toggleShape(shape: PapercutShape) {
    this.overlay.papercut.shapes = this.toggled(this.overlay.papercut.shapes, shape);
  }

  private toggled<T>(chosen: T[], item: T): T[] {
    return chosen.includes(item) ? chosen.filter(existing => existing !== item) : [...chosen, item];
  }
}
