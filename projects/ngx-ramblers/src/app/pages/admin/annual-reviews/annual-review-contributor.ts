import { Component, computed, input, linkedSignal, output } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faUserGroup, faUserPlus } from "@fortawesome/free-solid-svg-icons";
import { memberFullName } from "../../../functions/member-names";
import { AnnualReviewContributor } from "../../../models/annual-review.model";
import { Member } from "../../../models/member.model";
import { MemberSelector } from "../../../shared/components/member-selector";

@Component({
  selector: "app-annual-review-contributor",
  template: `
    <div class="row">
      @if (outsider()) {
        <div class="col-md-6 mb-2"><label class="form-label" for="contributor-name">Contributor's name</label>
          <input id="contributor-name" type="text" class="form-control" maxlength="160" [ngModel]="contributor().contributorName" (ngModelChange)="nameTyped($event)"/></div>
        <div class="col-md-6 mb-2"><label class="form-label" for="contributor-email">Contributor's email</label>
          <input id="contributor-email" type="email" class="form-control" [ngModel]="contributor().contributorEmail" (ngModelChange)="changed({contributorMemberId: '', contributorEmail: $event})"/></div>
      } @else {
        <div class="col-md-6 mb-2"><span class="form-label d-block">Contributor</span>
          <app-member-selector placeholder="Search for a member" [selectedMember]="member()" (selectedMemberChange)="memberChosen($event)"/>
          @if (member()) {
            <small class="form-text text-muted">{{ contributor().contributorEmail || "This member has no email address, so copy the link and send it another way." }}</small>
          }
        </div>
      }
      <div class="col-md-6 mb-2"><label class="form-label" for="contributor-byline">Name shown on the section</label>
        <input id="contributor-byline" type="text" class="form-control" maxlength="160" [ngModel]="contributor().byline" (ngModelChange)="changed({byline: $event})"/>
        <small class="form-text text-muted">Add a role or a second author here if you need to.</small></div>
      <div class="col-12 mb-3">
        <button type="button" class="btn btn-sm btn-quiet" (click)="outsider.set(!outsider())">
          <fa-icon [icon]="outsider() ? faUserGroup : faUserPlus"/> {{ outsider() ? "Choose from the members" : "Someone who isn't a member" }}</button>
      </div>
    </div>
  `,
  styles: [`
    app-member-selector
      display: block
  `],
  imports: [FontAwesomeModule, FormsModule, MemberSelector]
})
export class AnnualReviewContributorComponent {
  readonly contributor = input.required<AnnualReviewContributor>();
  readonly sectionId = input.required<string>();
  readonly contributorChange = output<AnnualReviewContributor>();
  protected readonly faUserGroup = faUserGroup;
  protected readonly faUserPlus = faUserPlus;
  readonly outsider = linkedSignal<string, boolean>({
    source: this.sectionId,
    computation: () => !!this.contributor().contributorName && !this.contributor().contributorMemberId
  });
  readonly member = computed<Member | null>(() => {
    const {contributorMemberId, contributorName, contributorEmail} = this.contributor();
    return contributorMemberId ? {id: contributorMemberId, displayName: contributorName, email: contributorEmail} as Member : null;
  });

  memberChosen(member: Member | null): void {
    const contributorName = memberFullName(member);
    this.changed({contributorMemberId: member?.id || "", contributorName, contributorEmail: member?.email || "", byline: this.bylineFor(contributorName)});
  }

  nameTyped(contributorName: string): void {
    this.changed({contributorMemberId: "", contributorName, byline: this.bylineFor(contributorName)});
  }

  changed(change: Partial<AnnualReviewContributor>): void {
    this.contributorChange.emit({...this.contributor(), ...change});
  }

  private bylineFor(contributorName: string): string {
    const {byline, contributorName: previousName} = this.contributor();
    return this.contributor().contributorMemberId || !byline || byline === previousName ? contributorName : byline;
  }
}
