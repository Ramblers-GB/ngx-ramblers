import { Component, EventEmitter, inject, Input, Output } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { FormsModule } from "@angular/forms";
import { PageContentType } from "../../../models/content-text.model";
import { StringUtilsService } from "../../../services/string-utils.service";
import { SystemConfigService } from "../../../services/system/system-config.service";
import { KeyValue } from "../../../functions/enums";
import { pageContentTypesAvailable } from "../../../functions/annual-review-access";

@Component({
  selector: "app-row-type-selector-inline",
  template: `
    <select [class]="cssClass"
            [(ngModel)]="type"
            (ngModelChange)="onTypeChange()">
      @for (typeOption of availableTypes(); track typeOption.value) {
        <option [ngValue]="typeOption.value">{{ stringUtils.asTitle(typeOption.value) }}</option>
      }
    </select>
  `,
  imports: [FormsModule]
})
export class RowTypeSelectorInlineComponent {
  stringUtils = inject(StringUtilsService);
  private systemConfig = toSignal(inject(SystemConfigService).events());

  @Input() type: PageContentType;
  @Input() cssClass = "form-select form-select-sm";
  @Output() typeChange = new EventEmitter<PageContentType>();

  availableTypes(): KeyValue<string>[] {
    return pageContentTypesAvailable(this.systemConfig(), this.type);
  }

  onTypeChange() {
    this.typeChange.emit(this.type);
  }
}
