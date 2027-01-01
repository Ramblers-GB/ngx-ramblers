import { Component, EventEmitter, Input, Output } from "@angular/core";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faMinus, faPlus } from "@fortawesome/free-solid-svg-icons";

@Component({
  selector: "app-badge-stepper",
  styles: [`
    .control-pill
      max-width: 100%

    .control-pill-icon
      flex: none

    .stepper-value
      flex: 1 1 76px
      min-width: 62px
      padding: 6px 4px
      text-align: center
  `],
  template: `
    <div class="control-pill" role="group" [attr.aria-label]="label">
      <button type="button" class="control-pill-btn control-pill-icon"
              [attr.aria-label]="'Decrease ' + label"
              [disabled]="!canDecrease"
              (click)="decrease()">
        <fa-icon [icon]="faMinus"/>
      </button>
      <span class="control-pill-text stepper-value" aria-live="polite">{{ formattedValue() }}</span>
      <button type="button" class="control-pill-btn control-pill-icon"
              [attr.aria-label]="'Increase ' + label"
              [disabled]="!canIncrease"
              (click)="increase()">
        <fa-icon [icon]="faPlus"/>
      </button>
    </div>`,
  imports: [FontAwesomeModule]
})

export class BadgeStepperComponent {
  @Input() public label: string;
  @Input() public value: number = 0;
  @Input() public min: number = 0;
  @Input() public max: number = 10;
  @Input() public step: number = 1;
  @Input() public labels: Record<number, string>;

  @Output() valueChange = new EventEmitter<number>();

  protected readonly faMinus = faMinus;
  protected readonly faPlus = faPlus;

  get canIncrease(): boolean {
    return this.value < this.max;
  }

  get canDecrease(): boolean {
    return this.value > this.min;
  }

  increase() {
    if (this.canIncrease) {
      this.value = this.roundToStep(this.value + this.step);
      this.valueChange.emit(this.value);
    }
  }

  decrease() {
    if (this.canDecrease) {
      this.value = this.roundToStep(this.value - this.step);
      this.valueChange.emit(this.value);
    }
  }

  private roundToStep(value: number): number {
    const precision = this.decimalPlaces(this.step);
    return Math.round(value * Math.pow(10, precision)) / Math.pow(10, precision);
  }

  private decimalPlaces(num: number): number {
    const str = num.toString();
    const decimalIndex = str.indexOf(".");
    return decimalIndex === -1 ? 0 : str.length - decimalIndex - 1;
  }

  formattedValue(): string {
    return this.labels?.[this.value] ?? this.formatNumber(this.value);
  }

  private formatNumber(value: number): string {
    return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, "");
  }

}
