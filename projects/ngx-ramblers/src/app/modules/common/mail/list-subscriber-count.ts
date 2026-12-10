import { Component, inject, Input } from "@angular/core";
import { TooltipDirective } from "ngx-bootstrap/tooltip";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faSpinner } from "@fortawesome/free-solid-svg-icons";
import { ListInfo } from "../../../models/mail.model";
import { Member } from "../../../models/member.model";
import { ListSubscriberService } from "../../../services/mail/list-subscriber.service";

@Component({
  selector: "app-list-subscriber-count",
  imports: [TooltipDirective, FontAwesomeModule],
  template: `
    @if (loading) {
      <span class="list-subscriber-count-loading"><fa-icon [icon]="faSpinner" animation="spin" class="me-1"/>Counting subscribers</span>
    } @else if (listKey(); as id) {
      <span class="list-subscriber-count"
            [tooltip]="tooltipFor(id)"
            containerClass="list-subscriber-count-tooltip"
            placement="right">{{ countLabelFor(id) }}</span>
    }`,
  styles: [`
    .list-subscriber-count
      font-size: 0.85em
      color: #6c757d
      text-decoration: underline dotted
      text-underline-offset: 2px
      cursor: default
    .list-subscriber-count-loading
      font-size: 0.85em
      color: #6c757d
  `]
})
export class ListSubscriberCountComponent {

  protected listSubscriberService = inject(ListSubscriberService);
  @Input() list: ListInfo | null = null;
  @Input() listId: number | null = null;
  @Input() members: Member[] = [];
  @Input() loading = false;
  @Input() subscriberCount: number | null = null;
  protected readonly faSpinner = faSpinner;

  protected listKey(): number | null {
    return this.list?.id ?? this.listId;
  }

  protected countLabelFor(listId: number): string {
    return this.subscriberCount === null
      ? this.listSubscriberService.subscriberCountLabel(this.members, listId)
      : this.listSubscriberService.countLabel(this.subscriberCount);
  }

  protected tooltipFor(listId: number): string {
    return this.subscriberCount === null
      ? this.listSubscriberService.subscriberNamesTooltip(this.members, listId)
      : this.listSubscriberService.knownSubscriberNamesTooltip(this.members, listId, this.subscriberCount);
  }
}
