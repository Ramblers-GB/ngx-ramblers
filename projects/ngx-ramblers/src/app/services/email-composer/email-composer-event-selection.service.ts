import {locationDescriptionWithoutGridReference} from "../../functions/grid-reference";
import { EmailComposerSessionService } from "../../services/email-composer/email-composer-session.service";
import { BrandingMode, ComposerFragment, ComposerFragmentKind, DateInputMode, EmailCompositionKind, EventInclusionMode, SectionDividerStyle } from "../../models/email-composer.model";
import { EmailComposerFragmentsService } from "../../services/email-composer/email-composer-fragments.service";
import { applyMediaSelection, clampMediaIndex } from "../../functions/email-composer-event-media";
import { inject } from "@angular/core";
import { kebabCase } from "es-toolkit/compat";
import { NgxLoggerLevel } from "ngx-logger";
import { Logger, LoggerFactory } from "../../services/logger-factory.service";
import { markEventsNewSinceLastNewsletter } from "../../functions/newsletter-window";
import { StringUtilsService } from "../../services/string-utils.service";
import { DateUtilsService } from "../../services/date-utils.service";
import { CommitteeQueryService } from "../../services/committee/committee-query.service";
import { WalksAndEventsService } from "../../services/walks-and-events/walks-and-events.service";
import { GroupEventSummary } from "../../models/committee.model";
import { RamblersEventType } from "../../models/ramblers-walks-manager.model";
import { MediaQueryService } from "../../services/committee/media-query.service";
import { CommitteeDisplayService } from "../../pages/committee/committee-display.service";
import { ExtendedGroupEvent } from "../../models/group-event.model";
import { EventType } from "../../models/walk.model";
import { displayedWalkProgrammeStatus, eventHasWalkWorkflow } from "../../models/walk-programme.model";
import { NewsletterIntroPurpose } from "../../models/ai.model";
import { composerIncludesEvent, introPurposeFrom } from "../../functions/newsletter-purpose";
import { GroupEventService } from "../walks-and-events/group-event.service";
import { eventSlug } from "../../functions/walks/event-slug";
import { DateValue } from "../../models/date.model";
import { DateRange, dateRangeSliderBounds } from "../../components/date-range-slider/date-range-slider";
import { StoredValue } from "../../models/ui-actions.model";
import { AdvancedSearchPreset, createAllTimePreset, createFuturePreset, createPastPreset } from "../../models/search.model";
import { DateTime } from "luxon";
import {programmeLocation} from "../../functions/email-composer-programme";
import { Injectable } from "@angular/core";
import { QUERY_DATE_TIME, QUERY_KEBAB, queryEnum, QueryParamSpecs, QueryParamValues } from "../../functions/query-params";

export const EMAIL_COMPOSER_EVENT_QUERY_SPECS: QueryParamSpecs = {
  [StoredValue.DATE_FROM]: QUERY_DATE_TIME,
  [StoredValue.DATE_RANGE_PRESET]: QUERY_KEBAB,
  [StoredValue.DATE_TO]: QUERY_DATE_TIME,
  [StoredValue.EVENT_INCLUSION]: queryEnum(EventInclusionMode)
};


@Injectable()
export class EmailComposerEventSelectionService {
  logger: Logger = inject(LoggerFactory).createLogger("EmailComposer", NgxLoggerLevel.ERROR);
  session = inject(EmailComposerSessionService);
  dateUtils = inject(DateUtilsService);
  committeeQueryService = inject(CommitteeQueryService);
  walksAndEventsService = inject(WalksAndEventsService);
  committeeDisplayService = inject(CommitteeDisplayService);
  mediaQueryService = inject(MediaQueryService);
  stringUtils = inject(StringUtilsService);
  groupEventService = inject(GroupEventService);
  fragmentEditor = inject(EmailComposerFragmentsService);

  ensureGroupEventsFilter(): void {
    if (!(this.session.state.groupEventsFilter)) {
      const today = this.dateUtils.dateTimeNowNoTime();
      this.session.state.groupEventsFilter = {
        search: null,
        selectAll: true,
        fromDate: this.dateUtils.asDateValue(today.toMillis()),
        toDate: this.dateUtils.asDateValue(today.plus({weeks: 2}).toMillis()),
        includeImage: true,
        includeContact: true,
        includeDescription: true,
        includeLocation: true,
        includeWalks: true,
        includeSocialEvents: true,
        includeCommitteeEvents: true
      };
      this.recomputeSliderBoundsFromCurrentRange();
      this.selectedDateRangePreset = this.matchPresetToCurrentRange();
    }
  }

  async loadSingleEvent(eventId: string): Promise<void> {
    const event = await this.queryEventByIdSafely(eventId);
    this.session.state.singleEvent = event;
    if (event && !this.session.state.subject) {
      this.session.state.subject = event.groupEvent?.title ?? this.session.state.subject;
      this.session.state.showTitle = false;
    }
    this.session.state.groupEvents = event ? [await this.eventToSummary(event)] : [];
  }

  async queryEventByIdSafely(eventId: string): Promise<ExtendedGroupEvent | null> {
    try {
      return await this.walksAndEventsService.queryById(eventId);
    } catch (error) {
      this.logger.error("queryEventByIdSafely failed", error);
      return null;
    }
  }

  async eventToSummary(event: ExtendedGroupEvent): Promise<GroupEventSummary> {
    const type = event?.groupEvent?.item_type || RamblersEventType.GROUP_WALK;
    const pages = await this.committeeQueryService.eventPagesForSummary([type]);
    const derivedEventStatus = this.groupEventService.statusFor(event);
    return {
      id: event.id || event?.groupEvent?.id,
      ramblersEventType: type,
      slug: eventSlug(event),
      selected: true,
      eventType: this.committeeDisplayService.groupEventType(event),
      eventDate: event?.groupEvent?.start_date_time
        ? this.dateUtils.asDateTime(event.groupEvent.start_date_time).toMillis()
        : null,
      eventTime: event?.groupEvent?.start_date_time
        ? this.dateUtils.asString(event.groupEvent.start_date_time, undefined, this.dateUtils.formats.displayTime)
        : null,
      eventEndTime: event?.groupEvent?.end_date_time
        ? this.dateUtils.asString(event.groupEvent.end_date_time, undefined, this.dateUtils.formats.displayTime)
        : null,
      grade: eventHasWalkWorkflow(event?.groupEvent?.item_type) ? event?.groupEvent?.difficulty?.description || null : null,
      ascent: this.committeeQueryService.walkAscentForSummary(event),
      shape: event?.groupEvent?.shape || null,
      eventUrl: this.committeeQueryService.eventUrlForSummary(event, pages.get(type)?.href),
      location: locationDescriptionWithoutGridReference(event?.groupEvent?.start_location || event?.groupEvent?.location),
      postcode: (event?.groupEvent?.start_location || event?.groupEvent?.location)?.postcode,
      ...programmeLocation(event?.groupEvent?.start_location || event?.groupEvent?.location),
      distance: this.committeeQueryService.distanceValidationService.walkDistances(event),
      title: event?.groupEvent?.title || "Awaiting " + this.stringUtils.asTitle(event?.groupEvent?.item_type ?? "event") + " details",
      description: event?.groupEvent?.description,
      ...this.committeeQueryService.eventContactForSummary(event),
      image: this.mediaQueryService.imageUrlFrom(event?.groupEvent),
      media: event?.groupEvent?.media ?? [],
      selectedMediaIndex: 0,
      programmeStatus: displayedWalkProgrammeStatus(event, derivedEventStatus),
      deleted: this.groupEventService.hasBeenDeleted(event)
    } as GroupEventSummary;
  }

  private lastGroupEventsQueryKey: string | null = null;

  groupEventsQueryKey(): string {
    const filter = this.session.state.groupEventsFilter;
    return JSON.stringify({
      inclusion: this.session.state.eventInclusion,
      from: filter?.fromDate?.value ?? null,
      to: filter?.toDate?.value ?? null,
      walks: !!filter?.includeWalks,
      social: !!filter?.includeSocialEvents,
      committee: !!filter?.includeCommitteeEvents
    });
  }

  async populateGroupEvents(): Promise<void> {
    if (!(this.session.state.eventInclusion !== EventInclusionMode.AUTO_INCLUDE)) {
      if (!this.session.state.groupEventsFilter) {
        this.ensureGroupEventsFilter();
      }
      const queryKey = this.groupEventsQueryKey();
      if (queryKey !== this.lastGroupEventsQueryKey || this.session.state.groupEvents.length === 0) {
        try {
          const events = await this.committeeQueryService.groupEvents(this.session.state.groupEventsFilter!);
          const priorById = new Map(this.session.state.groupEvents.map(item => [item.id, item]));
          this.session.state.groupEvents = this.markNewSinceLastNewsletter(events.map(event => this.mergePriorSelection(event, priorById.get(event.id))));
          this.lastGroupEventsQueryKey = queryKey;
          this.onGroupEventSelectionChanged();
        } catch (error) {
          this.logger.error("populateGroupEvents failed", error);
        }
      }
    }
  }

  markNewSinceLastNewsletter(events: GroupEventSummary[]): GroupEventSummary[] {
    const settings = this.session.state.newsletter;
    const canMark = this.session.newsletterMode() && !!settings?.markNewEvents && !!settings?.previousNewsletterId;
    return markEventsNewSinceLastNewsletter(events, canMark ? settings.previouslyAnnouncedEventIds : null);
  }

  setEventInclusionMode(mode: EventInclusionMode): void {
    this.session.state.eventInclusion = mode;
    if (mode === EventInclusionMode.AUTO_INCLUDE) {
      this.resetGroupEventsFilterToDefaultRange();
      void this.populateGroupEvents();
      this.addEventsFragment(true);
    } else if (mode === EventInclusionMode.SINGLE_EVENT && this.session.state.singleEvent) {
      const singleEvent = this.session.state.singleEvent;
      void this.eventToSummary(singleEvent).then(summary => {
        if (this.session.state.eventInclusion === mode && this.session.state.singleEvent === singleEvent) {
          this.session.state.groupEvents = [summary];
        }
      }).catch(error => this.logger.error("Could not prepare single event", error));
      this.addEventsFragment(true);
    }
    this.syncEventQueryValues({[StoredValue.EVENT_INCLUSION]: mode});
  }

  private syncEventQueryValues(queryValues: QueryParamValues): Promise<boolean> {
    return this.session.syncStateToUrl(queryValues, EMAIL_COMPOSER_EVENT_QUERY_SPECS);
  }

  resetGroupEventsFilterToDefaultRange(): void {
    const today = this.dateUtils.dateTimeNowNoTime();
    this.session.state.groupEventsFilter = {
      search: null,
      selectAll: true,
      fromDate: this.dateUtils.asDateValue(today.toMillis()),
      toDate: this.dateUtils.asDateValue(today.plus({weeks: 2}).toMillis()),
      includeImage: this.session.state.groupEventsFilter?.includeImage ?? true,
      includeContact: this.session.state.groupEventsFilter?.includeContact ?? true,
      includeDescription: this.session.state.groupEventsFilter?.includeDescription ?? true,
      includeLocation: this.session.state.groupEventsFilter?.includeLocation ?? true,
      includeWalks: this.session.state.groupEventsFilter?.includeWalks ?? true,
      includeSocialEvents: this.session.state.groupEventsFilter?.includeSocialEvents ?? true,
      includeCommitteeEvents: this.session.state.groupEventsFilter?.includeCommitteeEvents ?? true
    };
    this.recomputeSliderBoundsFromCurrentRange();
    this.selectedDateRangePreset = this.matchPresetToCurrentRange();
  }

  onFromDateChange(dateValue: DateValue): void {
    if (!(!this.session.state.groupEventsFilter)) {
      this.session.state.groupEventsFilter.fromDate = dateValue;
      this.selectedDateRangePreset = this.matchPresetToCurrentRange();
      this.syncEventQueryValues({[StoredValue.DATE_FROM]: dateValue?.value ?? null});
      void this.populateGroupEvents();
    }
  }

  onToDateChange(dateValue: DateValue): void {
    if (!(!this.session.state.groupEventsFilter)) {
      this.session.state.groupEventsFilter.toDate = dateValue;
      this.selectedDateRangePreset = this.matchPresetToCurrentRange();
      this.syncEventQueryValues({[StoredValue.DATE_TO]: dateValue?.value ?? null});
      void this.populateGroupEvents();
    }
  }

  dateInputMode: DateInputMode = DateInputMode.Slider;
  eventSliderMinDate: DateTime = this.dateUtils.dateTimeNow().startOf("day").minus({months: 3});
  eventSliderMaxDate: DateTime = this.dateUtils.dateTimeNow().startOf("day").plus({years: 2});

  setDateInputMode(mode: DateInputMode): void {
    this.dateInputMode = mode;
    if (mode === DateInputMode.Slider) {
      this.recomputeSliderBoundsFromCurrentRange();
    }
  }

  eventSliderRangeValue: DateRange | null = null;

  eventSliderRange(): DateRange | null {
    const filter = this.session.state.groupEventsFilter;
    if (!filter?.fromDate?.value || !filter?.toDate?.value) {
      this.eventSliderRangeValue = null;
    } else if (!this.eventSliderRangeValue || this.eventSliderRangeValue.from !== filter.fromDate.value || this.eventSliderRangeValue.to !== filter.toDate.value) {
      this.eventSliderRangeValue = {from: filter.fromDate.value, to: filter.toDate.value};
    }
    return this.eventSliderRangeValue;
  }

  onEventDateRangeChange(range: DateRange): void {
    if (!(!this.session.state.groupEventsFilter)) {
      this.session.state.groupEventsFilter.fromDate = this.dateUtils.asDateValue(range.from);
      this.session.state.groupEventsFilter.toDate = this.dateUtils.asDateValue(range.to);
      this.selectedDateRangePreset = this.matchPresetToCurrentRange();
      this.syncEventQueryValues({
        [StoredValue.DATE_FROM]: range.from,
        [StoredValue.DATE_TO]: range.to
      });
      void this.populateGroupEvents();
    }
  }

  rescaleSliderToRange(fromMillis: number, toMillis: number): void {
    const {
      minDate,
      maxDate
    } = dateRangeSliderBounds(this.dateUtils.asDateTime(fromMillis), this.dateUtils.asDateTime(toMillis), 0.25, 1);
    this.eventSliderMinDate = minDate;
    this.eventSliderMaxDate = maxDate;
  }

  recomputeSliderBoundsFromCurrentRange(): void {
    const filter = this.session.state.groupEventsFilter;
    if (!(!filter?.fromDate?.value || !filter?.toDate?.value)) {
      this.rescaleSliderToRange(filter.fromDate.value, filter.toDate.value);
    }
  }

  dateRangePresetOptions: AdvancedSearchPreset[] = [
    createFuturePreset("Next 7 days", {days: 7}),
    createFuturePreset("Next 14 days", {days: 14}),
    createFuturePreset("Next 30 days", {days: 30}),
    createFuturePreset("Next 3 months", {months: 3}),
    createFuturePreset("Next 6 months", {months: 6}),
    createPastPreset("Past 30 days", {days: 30}),
    createPastPreset("Past 3 months", {months: 3}),
    createAllTimePreset("All upcoming", this.dateUtils.dateTimeNow().startOf("day"), this.dateUtils.dateTimeNow().plus({years: 2}).endOf("day"))
  ];

  customDateRangePreset: AdvancedSearchPreset = {
    label: "Custom",
    range: () => ({
      from: this.session.state.groupEventsFilter?.fromDate?.value ?? this.dateUtils.dateTimeNow().startOf("day").toMillis(),
      to: this.session.state.groupEventsFilter?.toDate?.value ?? this.dateUtils.dateTimeNow().startOf("day").toMillis()
    })
  };

  dateRangePresetItems: AdvancedSearchPreset[] = [...this.dateRangePresetOptions, this.customDateRangePreset];
  selectedDateRangePreset: AdvancedSearchPreset | null = null;

  onDateRangePresetChange(preset: AdvancedSearchPreset | null): void {
    if (!(!preset || !this.session.state.groupEventsFilter)) {
      if (preset === this.customDateRangePreset) {
      } else {
        const range = preset.range();
        this.session.state.groupEventsFilter.fromDate = this.dateUtils.asDateValue(range.from);
        this.session.state.groupEventsFilter.toDate = this.dateUtils.asDateValue(range.to);
        this.rescaleSliderToRange(range.from, range.to);
        this.syncEventQueryValues({
          [StoredValue.DATE_RANGE_PRESET]: preset.label,
          [StoredValue.DATE_FROM]: range.from,
          [StoredValue.DATE_TO]: range.to
        });
        void this.populateGroupEvents();
      }
    }
  }

  matchPresetToCurrentRange(): AdvancedSearchPreset | null {
    if (!this.session.state.groupEventsFilter) {
      return null;
    } else {
      const fromMillis = this.session.state.groupEventsFilter.fromDate?.value;
      const toMillis = this.session.state.groupEventsFilter.toDate?.value;
      if (!fromMillis || !toMillis) {
        return null;
      } else {
        const tolerance = 24 * 60 * 60 * 1000;
        const exactMatch = this.dateRangePresetOptions.find(preset => {
          const range = preset.range();
          return Math.abs(range.from - fromMillis) <= tolerance && Math.abs(range.to - toMillis) <= tolerance;
        });
        return exactMatch ?? this.customDateRangePreset;
      }
    }
  }

  onGroupEventSelectionChanged(): void {
    if (this.session.state.groupEventsFilter) {
      this.session.state.groupEventsFilter.selectAll = this.session.state.groupEvents.length > 0
        && this.selectedGroupEventCount() === this.session.state.groupEvents.length;
    }
    if (this.selectedGroupEventCount() > 0) {
      this.addEventsFragment(true);
    }
  }

  autoIncludesReadyEventsOnly(): boolean {
    const drafting = this.session.state.notificationConfig?.composerDrafting;
    return introPurposeFrom(drafting) !== NewsletterIntroPurpose.WALK_LEADER_REQUEST
      && (drafting?.onlyApprovedWalks ?? true);
  }

  selectedGroupEventCount(): number {
    return this.session.state.groupEvents.filter(event => event.selected).length;
  }

  selectedGroupEventsList(): GroupEventSummary[] {
    return this.session.state.groupEvents.filter(event => event.selected);
  }

  selectedByDefault(event: GroupEventSummary): boolean {
    const drafting = this.session.state.notificationConfig?.composerDrafting;
    const included = composerIncludesEvent(event, drafting?.onlyApprovedWalks ?? true, introPurposeFrom(drafting));
    return !!this.session.state.groupEventsFilter?.selectAll && included;
  }

  mergePriorSelection(event: GroupEventSummary, prior?: GroupEventSummary): GroupEventSummary {
    const merged: GroupEventSummary = {
      ...event,
      selected: prior ? prior.selected : this.selectedByDefault(event)
    };
    applyMediaSelection(merged, clampMediaIndex(merged, prior?.selectedMediaIndex));
    return merged;
  }

  addEventsFragment(notifyAdded = false): void {
    if (!this.session.eventsStepOmitted()) {
      this.fragmentEditor.ensureFragmentOrder(this.session.state);
      if (this.fragmentEditor.hasFragmentKindAtTopLevel(this.session.state, ComposerFragmentKind.EVENTS)) {
        this.fragmentEditor.expandedFragmentIds.add("events");
      } else {
        const list = this.session.state.fragmentOrder ?? [];
        const signoffIdx = list.findIndex(f => f.kind === ComposerFragmentKind.SIGNOFF);
        const insertAt = signoffIdx >= 0 ? signoffIdx : list.length;
        const newFragment: ComposerFragment = {
          kind: ComposerFragmentKind.EVENTS,
          id: "events",
          dividerAfter: this.session.state.eventsDividerAfter ?? SectionDividerStyle.THIN_YELLOW
        };
        this.session.state.fragmentOrder = [...list.slice(0, insertAt), newFragment, ...list.slice(insertAt)];
        this.fragmentEditor.expandedFragmentIds.add(newFragment.id);
        if (notifyAdded) {
          this.session.notify.success({
            title: "Events added to the email",
            message: "An Events list has been added on the Content step so the events you picked will go in the message."
          });
        }
      }
    }
  }
}
