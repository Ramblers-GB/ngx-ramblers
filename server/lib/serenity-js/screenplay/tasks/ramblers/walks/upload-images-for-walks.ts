import { AnswersQuestions, PerformsActivities, Task, UsesAbilities } from "@serenity-js/core";
import { Attribute, BrowseTheWeb } from "@serenity-js/web";
import debug from "debug";
import { envConfig } from "../../../../../env-config/env-config";
import { UploadedWalkRow, WalkImagesUpload } from "../../../../../models/walk-upload-metadata";
import { WalkImagesContext } from "../../../../models/walk-images-context";
import { RamblersWalkSummary } from "../../../../models/ramblers-walk-summary";
import { RamblersWalkSummaries } from "../../../questions/ramblers/ramblers-walks-summaries";
import { WalksPageElements } from "../../../ui/ramblers/walks-page-elements";
import { NavigateWithDomLoaded } from "../../common/navigate-with-dom-loaded";
import { RequestParameterExtractor } from "../common/request-parameter-extractor";
import { createdWalks, datesListedFor, normalizeWalkDate, walkForImages, WALK_LOOKUP_ATTEMPTS, WALKS_MANAGER_BASE_URL, walksListUrlFor } from "./upload-job-walks";
import { WalksListedBeforeUpload } from "./walks-listed-before-upload";
import { WalksListReady } from "./walks-list-ready";
import { WalkUploadFailures } from "./walk-upload-failures";
import { SynchroniseWalkImages } from "./synchronise-walk-images";
import { ApplyWalkFieldChanges } from "./apply-walk-field-changes";
import { changesForStep } from "./edit-walk-details";
import { WalkEditStep, WalkFieldChange } from "../../../../../../../projects/ngx-ramblers/src/app/models/ramblers-walks-manager.model";
import { ClickWhenReady } from "../../common/click-when-ready";
import { Accept } from "../common/accept-cookie-prompt";
import { AllowNavigationAwayFromEdit } from "./allow-navigation-away-from-edit";
import { SaveAndContinue } from "./save-and-continue";
import { dateTimeNowAsValue } from "../../../../../shared/dates";
import { WALK_IMAGES_TIME_LIMIT } from "../../../../config/serenity-timeouts";
import { pluraliseWithCount } from "../../../../../shared/string-utils";
import { walkEditFormExpired } from "../../../questions/ramblers/walk-edit-form";

const WIZARD_STEPS: WalkEditStep[] = [WalkEditStep.BASIC_INFORMATION, WalkEditStep.DESCRIPTION, WalkEditStep.LOCATION, WalkEditStep.GRADING];

const debugLog = debug(envConfig.logNamespace("UploadImagesForWalks"));
debugLog.enabled = true;

export class UploadImagesForWalks extends Task {

  static requested(listedBefore: WalksListedBeforeUpload, failures: WalkUploadFailures, startedAt: number): UploadImagesForWalks {
    const {walkImageUploads, uploadedRows} = RequestParameterExtractor.extract();
    return new UploadImagesForWalks(walkImageUploads, uploadedRows, listedBefore, failures, startedAt);
  }

  constructor(private readonly uploads: WalkImagesUpload[], private readonly uploadedRows: UploadedWalkRow[], private readonly listedBefore: WalksListedBeforeUpload, private readonly failures: WalkUploadFailures, private readonly startedAt: number) {
    super(`#actor synchronises ${pluraliseWithCount(uploads.length, "walk")} with Ramblers`);
  }

  async performAs(actor: PerformsActivities & UsesAbilities & AnswersQuestions): Promise<void> {
    const walksListUrl = walksListUrlFor(this.uploads.flatMap(upload => datesListedFor(upload)));
    const context: WalkImagesContext = {walksListUrl, uploadedRows: this.uploadedRows, listedBefore: this.listedBefore.walkIds()};
    await this.uploads.reduce(async (previousUploads: Promise<void>, upload: WalkImagesUpload) => {
      await previousUploads;
      if (dateTimeNowAsValue() - this.startedAt > WALK_IMAGES_TIME_LIMIT.inMilliseconds()) {
        this.failures.add(upload, "There was no time left to update this walk, because the walks before it took too long");
      } else {
        await this.updateWalk(actor, upload, context);
      }
    }, Promise.resolve());
  }

  private async updateWalk(actor: PerformsActivities & UsesAbilities & AnswersQuestions, upload: WalkImagesUpload, context: WalkImagesContext): Promise<void> {
    try {
      await editWalkInPlace(actor, upload, context);
    } catch (error) {
      debugLog(`"${upload.title}" on ${upload.date} could not be updated, carrying on with the other walks:`, (error as Error).message);
      this.failures.add(upload, (error as Error).message);
    }
  }
}

async function editWalkInPlace(actor: PerformsActivities & UsesAbilities & AnswersQuestions, upload: WalkImagesUpload, context: WalkImagesContext): Promise<void> {
  const fieldSteps: WalkEditStep[] = WIZARD_STEPS.filter(step => changesForStep(upload.fieldChanges, step).length > 0);
  const includeImages: boolean = !!upload.imagesChanged;
  const stepsToVisit: WalkEditStep[] = WIZARD_STEPS.filter(step => fieldSteps.includes(step) || (step === WalkEditStep.DESCRIPTION && includeImages));
  const shouldPublish: boolean = !!upload.walkId;
  debugLog(`editing "${upload.title}": field steps ${fieldSteps.join(", ") || "none"}, imagesChanged=${includeImages}, publish=${shouldPublish}, visiting ${stepsToVisit.join(", ") || "nothing"}`);

  if (stepsToVisit.length === 0) {
    debugLog(`no changes to apply for "${upload.title}", skipping`);
    return;
  }

  await openWalkForEditing(actor, upload, context);
  try {
    await applyWalkEditSteps(actor, upload, stepsToVisit, shouldPublish);
  } catch (error) {
    if (walkEditFormExpired(error)) {
      debugLog(`Walks Manager cancelled a stale edit form for "${upload.title}", opening the walk again`);
      await openWalkForEditing(actor, upload, context);
      await applyWalkEditSteps(actor, upload, stepsToVisit, shouldPublish);
    } else {
      throw error;
    }
  }
}

async function applyWalkEditSteps(
  actor: PerformsActivities & UsesAbilities & AnswersQuestions,
  upload: WalkImagesUpload,
  stepsToVisit: WalkEditStep[],
  shouldPublish: boolean): Promise<void> {
  await stepsToVisit.reduce(async (previousStep: Promise<void>, step: WalkEditStep, stepIndex: number) => {
    await previousStep;
    await ensureOnStep(actor, step);
    const changes: WalkFieldChange[] = changesForStep(upload.fieldChanges, step);
    if (changes.length > 0) {
      debugLog(`applying ${pluraliseWithCount(changes.length, "field change")} on the ${step} step`);
      await actor.attemptsTo(ApplyWalkFieldChanges.to(changes));
    }
    if (step === WalkEditStep.DESCRIPTION && upload.imagesChanged) {
      debugLog(`synchronising images on the ${step} step`);
      await actor.attemptsTo(SynchroniseWalkImages.to(upload.images));
    }
    const lastStep: boolean = stepIndex === stepsToVisit.length - 1;
    if (lastStep) {
      await publishEditedWalk(actor, shouldPublish, step);
    } else {
      await saveAndContinue(actor, step);
    }
  }, Promise.resolve());
}

async function ensureOnStep(actor: PerformsActivities & UsesAbilities & AnswersQuestions, step: WalkEditStep): Promise<void> {
  const currentPage = await BrowseTheWeb.as(actor).currentPage();
  const currentUrl: string = (await currentPage.url()).toString();
  if (!currentUrl.includes(`/walks-manager/walk/${step}/`)) {
    await actor.attemptsTo(
      ClickWhenReady.on(WalksPageElements.walkStepLink(step)),
      Accept.dismissCookieBanners());
  }
}

async function saveAndContinue(actor: PerformsActivities & UsesAbilities & AnswersQuestions, step: WalkEditStep): Promise<void> {
  debugLog(`saving the ${step} step before moving on`);
  await actor.attemptsTo(SaveAndContinue.awayFromPath(`/walks-manager/walk/${step}/`));
}

async function publishEditedWalk(actor: PerformsActivities & UsesAbilities & AnswersQuestions, shouldPublish: boolean, step: WalkEditStep): Promise<void> {
  if (shouldPublish) {
    await actor.attemptsTo(SaveAndContinue.byPublishingAwayFromPath(`/walks-manager/walk/${step}/`));
  } else {
    await actor.attemptsTo(SaveAndContinue.awayFromPath(`/walks-manager/walk/${step}/`));
  }
}

async function openWalkForEditing(actor: PerformsActivities & AnswersQuestions & UsesAbilities, upload: WalkImagesUpload, context: WalkImagesContext): Promise<void> {
  const walk: RamblersWalkSummary = await findWalk(actor, upload, context);
  await actor.attemptsTo(
    ClickWhenReady.on(WalksPageElements.hrefForRow(walk.tableRow)),
    Accept.dismissCookieBanners());
  const editWalkHref = await actor.answer(Attribute.called("href").of(WalksPageElements.editWalkLink));
  debugLog(`opening walk "${upload.title}" on ${upload.date} for editing at ${editWalkHref}`);
  await actor.attemptsTo(
    NavigateWithDomLoaded.to(new URL(editWalkHref, WALKS_MANAGER_BASE_URL).toString()),
    Accept.dismissCookieBanners(),
    AllowNavigationAwayFromEdit.now());
}

async function findWalk(actor: PerformsActivities & AnswersQuestions & UsesAbilities, upload: WalkImagesUpload, context: WalkImagesContext): Promise<RamblersWalkSummary> {
  const attempts: number[] = Array.from({length: WALK_LOOKUP_ATTEMPTS}, (_value, index) => index);
  const matchedWalk: RamblersWalkSummary = await attempts.reduce(async (previousAttempt: Promise<RamblersWalkSummary>, attempt: number) => {
    const alreadyMatched = await previousAttempt;
    if (alreadyMatched) {
      return alreadyMatched;
    }
    await actor.attemptsTo(
      NavigateWithDomLoaded.reloading(context.walksListUrl),
      WalksListReady.now());
    const displayedWalks: RamblersWalkSummary[] = await RamblersWalkSummaries.displayed().answeredBy(actor);
    const walk: RamblersWalkSummary = walkForImages(displayedWalks, upload, context.uploadedRows,
      createdWalks(displayedWalks, context.uploadedRows, context.listedBefore, attempt === WALK_LOOKUP_ATTEMPTS - 1));
    if (!walk && attempt < WALK_LOOKUP_ATTEMPTS - 1) {
      debugLog(`walk "${upload.title}" on ${upload.date} not listed on attempt ${attempt + 1} of ${WALK_LOOKUP_ATTEMPTS}: reloading the walks list`);
    }
    return walk;
  }, Promise.resolve<RamblersWalkSummary>(null));

  if (!matchedWalk) {
    const displayedWalks: RamblersWalkSummary[] = await RamblersWalkSummaries.displayed().answeredBy(actor);
    const titlesOnSameDate: string[] = displayedWalks
      .filter(walk => normalizeWalkDate(walk.walkDate) === normalizeWalkDate(upload.date))
      .map(walk => `"${walk.title}"`);
    const candidates = titlesOnSameDate.length > 0
      ? `Walks listed on that date: ${titlesOnSameDate.join(", ")}`
      : "No walks are listed on that date";
    throw new Error(`Could not find Ramblers walk "${upload.title}" on ${upload.date} in Walks Manager after ${WALK_LOOKUP_ATTEMPTS} attempts. ${candidates}`);
  }
  return matchedWalk;
}

