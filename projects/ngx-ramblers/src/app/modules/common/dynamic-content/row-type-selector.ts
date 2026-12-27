import { Component, EventEmitter, inject, Input, Output } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { FormsModule } from "@angular/forms";
import { PageContentRow, PageContentType } from "../../../models/content-text.model";
import { StringUtilsService } from "../../../services/string-utils.service";
import { PageContentActionsService } from "../../../services/page-content-actions.service";
import { SystemConfigService } from "../../../services/system/system-config.service";
import { KeyValue } from "../../../functions/enums";
import { pageContentTypesAvailable } from "../../../functions/annual-review-access";

@Component({
  selector: "app-row-type-selector",
  template: `
    <div class="col-auto">
      <label [for]="actions.rowColumnIdentifierFor(rowIndex, 0, contentPath + '-type')">
        Row Type
      </label>
      <select class="form-control input-sm"
              [(ngModel)]="row.type"
              (ngModelChange)="onTypeChange()"
              [id]="actions.rowColumnIdentifierFor(rowIndex, 0, contentPath + '-type')">
        @for (type of availableTypes(); track type.value) {
          <option [ngValue]="type.value">{{ displayValue(type.value) }}</option>
        }
      </select>
    </div>
  `,
  imports: [FormsModule]
})
export class RowTypeSelectorComponent {
  stringUtils = inject(StringUtilsService);
  actions = inject(PageContentActionsService);
  private systemConfig = toSignal(inject(SystemConfigService).events());

  @Input() row: PageContentRow;
  @Input() rowIndex: number;
  @Input() contentPath: string;
  @Output() typeChange = new EventEmitter<PageContentType>();

  availableTypes(): KeyValue<string>[] {
    return pageContentTypesAvailable(this.systemConfig(), this.row?.type);
  }

  onTypeChange() {
    this.typeChange.emit(this.row.type);
  }

  displayValue(value: string): string {
    if (value === PageContentType.ALBUM_INDEX) {
      return "Index";
    } else if (value === PageContentType.PHOTO_DROP_BOX) {
      return "Send photos to the committee";
    } else if (value === PageContentType.ANNUAL_REVIEW) {
      return "Annual Review";
    } else {
      return this.stringUtils.asTitle(value);
    }
  }
}
