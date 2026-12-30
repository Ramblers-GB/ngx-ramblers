import { REGISTRATION_IMAGE_MAXIMUM_HEIGHT } from "./registration-page-finish";
import * as publicSiteFetch from "./public-site-fetch";
import expect from "expect";
import sinon from "sinon";
import { afterEach, beforeEach, describe, it } from "mocha";
import {
  RegistrationNavbarPath, RegistrationPlan, RegistrationSettings, RegistrationState, RegistrationStep, StoredSiteRegistration
} from "../../../projects/ngx-ramblers/src/app/models/site-registration.model";
import * as registrationStore from "./registration-store";
import * as groupsApi from "../ramblers/list-groups";
import * as registrationEmail from "../brevo/transactional-mail/send-site-registration-email";
import * as environmentsConfig from "../environments/environments-config";
import * as environmentContext from "../environment-setup/environment-context";
import * as adminMemberTemplate from "../environment-setup/templates/sample-data/admin-member-template";
import * as importScrape from "./registration-import-scrape";
import * as environmentSetup from "../environment-setup/environment-setup-service";
import * as registrationLogos from "./registration-logos";
import * as osMapsProvision from "../os-maps/provision-os-maps-key";
import * as environmentDetailsModule from "../environment-setup/environment-details";
import * as mongoDatabaseUser from "../environment-setup/mongo-database-user";
import * as ghostDatabases from "../environment-setup/atlas-ghost-databases";
import * as environmentCommands from "../cli/commands/environment";
import * as atlasClusters from "../environment-setup/atlas-clusters";
import * as systemConfigModule from "../config/system-config";
import { approveRegistration, runRegistrationJobs, submitRegistration } from "./registration-jobs";
import { confirmRegistration, startRegistration, saveRegistrationDraft, startRegistrationAsAdmin } from "./registration-service";
import * as registrationContent from "./registration-content";
import { registrationMigrationConfig } from "./registration-content";
import { rediscoverRegistration } from "./registration-controllers";
import { registrationRebuildWebsite } from "../../../projects/ngx-ramblers/src/app/functions/registration-settings";
import { createEmptySetupRequest } from "../../../projects/ngx-ramblers/src/app/models/environment-setup.model";
import { MongoClient } from "mongodb";
import * as migrationFileUpload from "../migration/migration-file-upload";
import { FLYIO_DEFAULTS } from "../../../projects/ngx-ramblers/src/app/models/environment-config.model";

const settings: RegistrationSettings = {
  enabled: true,
  committeeEmailValidationEnabled: true,
  sourceFidelityValidationEnabled: true,
  publicUrl: "https://platform.example.com",
  senderEmail: "sender@example.com",
  reviewer: {firstName: "Site", lastName: "Reviewer", email: "reviewer@example.com"},
  sourceEnvironmentName: "staging",
  approvedEmails: [{groupCode: "AB01", recipients: [{email: "committee@example.com", name: "Committee"}]}]
};

const group = {
  scope: "G", group_code: "AB01", area_code: "AB", groups_in_area: [], name: "Example Ramblers",
  url: "", external_url: "https://group.example", description: "", latitude: 0, longitude: 0,
  date_updated: "", date_walks_events_updated: ""
};

function inMemoryRegistrations(state: {registration: StoredSiteRegistration | null}) {
  const matchesState = (query: any): boolean => !query.state || query.state === state.registration?.state || query.state.$in?.includes(state.registration?.state);
  const collection: any = {
    createIndex: sinon.stub().resolves(),
    findOne: sinon.stub().callsFake(async (query: any) => {
      const registration = state.registration;
      const matches = registration && matchesState(query) &&
        (!query.id || query.id === registration.id) &&
        (!query["group.group_code"] || query["group.group_code"] === registration.group.group_code) &&
        (!query.resumeTokenHash || query.resumeTokenHash === registration.resumeTokenHash) &&
        (!query.verificationTokenHash || query.verificationTokenHash === registration.verificationTokenHash);
      return matches ? registration : null;
    }),
    findOneAndUpdate: sinon.stub().callsFake(async (query: any, update: any) => {
      if (!state.registration && update.$setOnInsert) {
        state.registration = {...update.$setOnInsert};
      } else if (state.registration && matchesState(query) && (!query.id || query.id === state.registration.id)) {
        state.registration = {...state.registration, ...(update.$set || {})};
      }
      return state.registration;
    }),
    updateOne: sinon.stub().callsFake(async (query: any, update: any) => {
      const matched = state.registration && (!query.id || query.id === state.registration.id) && matchesState(query);
      if (matched) {
        const pushedProgress = update.$push?.progress?.$each || [];
        state.registration = {...state.registration, ...(update.$set || {}), progress: [...state.registration.progress, ...pushedProgress]};
      }
      return {matchedCount: matched ? 1 : 0};
    }),
    updateMany: sinon.stub().resolves({matchedCount: 0})
  };
  return collection;
}

describe("site registration lifecycle", () => {
  const sandboxState: {sandbox: sinon.SinonSandbox | null} = {sandbox: null};

  beforeEach(() => {
    sandboxState.sandbox = sinon.createSandbox();
  });

  afterEach(() => {
    sandboxState.sandbox.restore();
  });

  it("starts an area registration when no group is chosen, using the area's directory entry", async () => {
    const state: {registration: StoredSiteRegistration | null} = {registration: null};
    const area = {...group, scope: "A", group_code: "AB", area_code: "AB", name: "Example Area"};
    const areaSettings = {...settings, approvedEmails: [{areaCode: "AB", groupCode: "", recipients: [{email: "area@example.com", name: "Area"}]}]};
    sandboxState.sandbox.stub(registrationStore, "registrations").returns(inMemoryRegistrations(state));
    sandboxState.sandbox.stub(registrationStore, "registrationSettings").resolves(areaSettings);
    sandboxState.sandbox.stub(registrationStore, "ensureRegistrationIndexes").resolves();
    sandboxState.sandbox.stub(ghostDatabases, "atlasGhostDatabases").resolves([]);
sandboxState.sandbox.stub(ghostDatabases, "atlasLeftoverLogins").resolves([]);
    sandboxState.sandbox.stub(groupsApi, "fetchRamblersGroupsFromApi").resolves([area, group] as any);
    sandboxState.sandbox.stub(registrationEmail, "sendRegistrationEmail").resolves();
    sandboxState.sandbox.stub(environmentsConfig, "findEnvironmentFromDatabase").resolves(null);

    await startRegistration({areaCode: "AB", groupCode: "", email: "area@example.com", plan: RegistrationPlan.LITE});
    expect(state.registration.group.scope).toBe("A");
    expect(state.registration.group.name).toBe("Example Area");
    expect(state.registration.environmentName).toBe("ab");
  });

  it("lets a platform administrator start a verified registration without sending a confirmation email", async () => {
    const state: {registration: StoredSiteRegistration | null} = {registration: null};
    sandboxState.sandbox.stub(registrationStore, "registrations").returns(inMemoryRegistrations(state));
    sandboxState.sandbox.stub(registrationStore, "registrationSettings").resolves(settings);
    sandboxState.sandbox.stub(registrationStore, "ensureRegistrationIndexes").resolves();
    sandboxState.sandbox.stub(ghostDatabases, "atlasGhostDatabases").resolves([]);
sandboxState.sandbox.stub(ghostDatabases, "atlasLeftoverLogins").resolves([]);
    sandboxState.sandbox.stub(groupsApi, "fetchRamblersGroupsFromApi").resolves([group] as any);
    const sendEmail = sandboxState.sandbox.stub(registrationEmail, "sendRegistrationEmail").resolves();
    sandboxState.sandbox.stub(environmentsConfig, "findEnvironmentFromDatabase").resolves(null);

    const started = await startRegistrationAsAdmin({areaCode: "AB", groupCode: "AB01", email: "", plan: RegistrationPlan.FULL}, "administrator@example.com");

    expect(started.resumeToken).toBeTruthy();
    expect(state.registration.email).toBe("administrator@example.com");
    expect(state.registration.state).toBe(RegistrationState.DRAFT);
    expect(state.registration.currentStep).toBe(RegistrationStep.CONTENT);
    expect(state.registration.verifiedAt).toBeTruthy();
    expect(state.registration.website).toBe("https://group.example");
    expect(sendEmail.callCount).toBe(0);
  });

  describe("finding pages again from a corrected website", () => {
    const directoryPage = "https://www.ramblers.org.uk/go-walking/ramblers-groups/hillside-group";
    const saved = (overrides: Partial<StoredSiteRegistration> = {}) => ({
      id: "registration-1", group, website: directoryPage, state: RegistrationState.REVIEW, environmentName: "hillside", plan: RegistrationPlan.FULL,
      pages: [], proposedNavigation: [], progress: [], history: [], leaseUntil: 0, importedAt: 1, reviewedAt: null, reviewNotifiedAt: 1, ...overrides
    } as StoredSiteRegistration);
    const rediscover = async (state: {registration: StoredSiteRegistration | null}, body: object) => {
      sandboxState.sandbox.stub(registrationStore, "registrations").returns(inMemoryRegistrations(state));
      sandboxState.sandbox.stub(registrationStore, "recordRegistrationHistory").resolves();
      sandboxState.sandbox.stub(environmentsConfig, "findEnvironmentFromDatabase").resolves({} as any);
      const discover = sandboxState.sandbox.stub(registrationContent, "discoverRegistrationWebsite").callsFake(async website => ({
        flavour: "generic", pages: [], proposedNavigation: [], website
      }) as any);
      const outcome = await rediscoverRegistration({params: {id: "registration-1"}, body, user: {}} as any, {json: sinon.stub()} as any).then(() => null, error => error);
      return {discover, outcome};
    };

    it("reads the new website, saves it and queues a fresh import", async () => {
      const state = {registration: saved()};
      const {discover, outcome} = await rediscover(state, {website: " https://group.example "});
      expect(outcome).toBe(null);
      expect(discover.firstCall.args[0]).toBe("https://group.example");
      expect(state.registration).toEqual(expect.objectContaining({website: "https://group.example", state: RegistrationState.QUEUED, importedAt: null}));
    });

    it("keeps the saved website when none is given", async () => {
      const state = {registration: saved()};
      await rediscover(state, {});
      expect(state.registration.website).toBe(directoryPage);
    });

    it("rebuilds rather than inviting the group when an approved site had failed", async () => {
      const state = {registration: saved({state: RegistrationState.FAILED, reviewedAt: 5})};
      await rediscover(state, {website: "https://group.example"});
      expect(state.registration).toEqual(expect.objectContaining({state: RegistrationState.QUEUED, importedAt: null}));
    });

    it("leaves a running or completed registration untouched", async () => {
      const state = {registration: saved({state: RegistrationState.COMPLETE})};
      const {discover, outcome} = await rediscover(state, {website: "https://group.example"});
      expect(outcome).toBeInstanceOf(Error);
      expect(discover.callCount).toBe(0);
      expect(state.registration.website).toBe(directoryPage);
    });

    it("suggests the group's own website only when the saved one is a Ramblers page", () => {
      expect(registrationRebuildWebsite({website: directoryPage, group})).toBe("https://group.example");
      expect(registrationRebuildWebsite({website: "https://chosen.example", group})).toBe("https://chosen.example");
      expect(registrationRebuildWebsite({website: directoryPage, group: {...group, external_url: "https://www.ramblers.org.uk/hillside"}})).toBe(directoryPage);
    });
  });

  it("prefills the current website from the Ramblers directory page when the group also has a short address", async () => {
    const hosted = {
      ...group,
      url: "https://www.ramblers.org.uk/go-walking/ramblers-groups/hillside-district-group",
      external_url: "https://www.ramblers.org.uk/hillside-district"
    };
    const state: {registration: StoredSiteRegistration | null} = {registration: null};
    sandboxState.sandbox.stub(registrationStore, "registrations").returns(inMemoryRegistrations(state));
    sandboxState.sandbox.stub(registrationStore, "registrationSettings").resolves(settings);
    sandboxState.sandbox.stub(registrationStore, "ensureRegistrationIndexes").resolves();
    sandboxState.sandbox.stub(ghostDatabases, "atlasGhostDatabases").resolves([]);
sandboxState.sandbox.stub(ghostDatabases, "atlasLeftoverLogins").resolves([]);
    sandboxState.sandbox.stub(groupsApi, "fetchRamblersGroupsFromApi").resolves([hosted] as any);
    sandboxState.sandbox.stub(registrationEmail, "sendRegistrationEmail").resolves();
    sandboxState.sandbox.stub(environmentsConfig, "findEnvironmentFromDatabase").resolves(null);

    await startRegistrationAsAdmin({areaCode: "AB", groupCode: "AB01", email: "", plan: RegistrationPlan.FULL}, "administrator@example.com");

    expect(state.registration.website).toBe("https://www.ramblers.org.uk/go-walking/ramblers-groups/hillside-district-group");
  });

  it("prefills the group's own website in preference to its Ramblers directory page", async () => {
    const ownSite = {
      ...group,
      url: "https://www.ramblers.org.uk/go-walking/ramblers-groups/hillside-district-group",
      external_url: "https://group.example"
    };
    const state: {registration: StoredSiteRegistration | null} = {registration: null};
    sandboxState.sandbox.stub(registrationStore, "registrations").returns(inMemoryRegistrations(state));
    sandboxState.sandbox.stub(registrationStore, "registrationSettings").resolves(settings);
    sandboxState.sandbox.stub(registrationStore, "ensureRegistrationIndexes").resolves();
    sandboxState.sandbox.stub(groupsApi, "fetchRamblersGroupsFromApi").resolves([ownSite] as any);
    sandboxState.sandbox.stub(registrationEmail, "sendRegistrationEmail").resolves();
    sandboxState.sandbox.stub(environmentsConfig, "findEnvironmentFromDatabase").resolves(null);

    await startRegistrationAsAdmin({areaCode: "AB", groupCode: "AB01", email: "", plan: RegistrationPlan.FULL}, "administrator@example.com");

    expect(state.registration.website).toBe("https://group.example");
  });

  it("saves ticks, titles and order without accepting new pages or addresses", async () => {
    const page = (path: string) => ({url: `https://group.example/${path}`, path, title: path, type: "text", selected: true, parentPath: null, proposed: false});
    const state = {registration: null as StoredSiteRegistration};
    sandboxState.sandbox.stub(registrationStore, "registrations").returns(inMemoryRegistrations(state));
    sandboxState.sandbox.stub(registrationStore, "registrationSettings").resolves(settings);
    sandboxState.sandbox.stub(registrationStore, "ensureRegistrationIndexes").resolves();
    sandboxState.sandbox.stub(groupsApi, "fetchRamblersGroupsFromApi").resolves([group] as any);
    sandboxState.sandbox.stub(environmentsConfig, "findEnvironmentFromDatabase").resolves(null);
    const {resumeToken} = await startRegistrationAsAdmin({areaCode: "AB", groupCode: "AB01", email: "", plan: RegistrationPlan.FULL}, "administrator@example.com");
    state.registration.pages = [page("history"), page("news")] as any;

    await saveRegistrationDraft(resumeToken, {
      plan: RegistrationPlan.FULL, currentStep: RegistrationStep.REVIEW, website: state.registration.website,
      pages: [{...page("news"), title: "Latest news", url: "https://elsewhere.example"}, {...page("history"), selected: false}, page("extra")]
    } as any);

    expect(state.registration.pages.map(item => [item.path, item.title, item.selected, item.url])).toEqual([
      ["news", "Latest news", true, "https://group.example/news"],
      ["history", "history", false, "https://group.example/history"]
    ]);
    expect(state.registration.proposedNavigation.map(item => item.path)).toEqual(["news"]);
  });

  it("takes a Lite registration from approved email through confirmation, review and invitation", async () => {
    const state: {registration: StoredSiteRegistration | null} = {registration: null};
    const registrations = inMemoryRegistrations(state);
    const members: any[] = [];
    const membersCollection = {
      createIndex: sinon.stub().resolves(),
      updateOne: sinon.stub().callsFake(async (_query: any, update: any) => { members.splice(0, members.length, update.$set); }),
      findOne: sinon.stub().callsFake(async () => members[0])
    };
    sandboxState.sandbox.stub(registrationStore, "registrations").returns(registrations);
    sandboxState.sandbox.stub(registrationStore, "recordRegistrationHistory").resolves();
    sandboxState.sandbox.stub(registrationStore, "registrationSettings").resolves(settings);
    sandboxState.sandbox.stub(registrationStore, "ensureRegistrationIndexes").resolves();
    sandboxState.sandbox.stub(ghostDatabases, "atlasGhostDatabases").resolves([]);
sandboxState.sandbox.stub(ghostDatabases, "atlasLeftoverLogins").resolves([]);
    sandboxState.sandbox.stub(groupsApi, "fetchRamblersGroupsFromApi").resolves([group] as any);
    const sendEmail = sandboxState.sandbox.stub(registrationEmail, "sendRegistrationEmail").resolves();
    sandboxState.sandbox.stub(environmentsConfig, "findEnvironmentFromDatabase").resolves(null);
    const setupDefaults = createEmptySetupRequest();
    sandboxState.sandbox.stub(environmentDetailsModule, "environmentDetails").resolves({
      environmentBasics: {...setupDefaults.environmentBasics, memory: "1024mb", scaleCount: 2, organisation: "source-organisation"},
      serviceConfigs: {...setupDefaults.serviceConfigs, brevo: {apiKey: "platform-brevo-key"}}
    } as any);
    sandboxState.sandbox.stub(systemConfigModule, "systemConfig").resolves({national: {walksManager: {apiKey: "api-key"}}} as any);
    const createEnvironment = sandboxState.sandbox.stub(environmentSetup, "createEnvironment").resolves({} as any);
    sandboxState.sandbox.stub(environmentsConfig, "configuredEnvironments").resolves({
      atlas: {publicKey: "public", privateKey: "private", defaultCluster: "ngx-ramblers-nonprod.abc123"},
      environments: []
    } as any);
    sandboxState.sandbox.stub(mongoDatabaseUser, "waitForMongoLogin").resolves();
    const clusterAtlas = {projectId: "cluster-project", publicKey: "public", privateKey: "private"};
    const clusterAccess = sandboxState.sandbox.stub(atlasClusters, "atlasAccessForCluster").resolves(clusterAtlas);
    const createMongoUser = sandboxState.sandbox.stub(mongoDatabaseUser, "createEnvironmentMongoUser").resolves({username: "ngx_example_ramblers_db_user", password: "generated-password"});
    sandboxState.sandbox.stub(registrationLogos, "applyRamblersDirectoryLogo").resolves(null);
    sandboxState.sandbox.stub(osMapsProvision, "ensureOsMapsApiKey").resolves({apiKey: "os-key", message: "OS Maps API key already configured"});
    sandboxState.sandbox.stub(environmentsConfig, "setEnvironmentEstateDeploy").resolves();
    sandboxState.sandbox.stub(MongoClient.prototype, "connect").resolves();
    sandboxState.sandbox.stub(MongoClient.prototype, "close").resolves();
    sandboxState.sandbox.stub(MongoClient.prototype, "db").returns({
      collection: () => ({updateOne: sandboxState.sandbox.stub().resolves()})
    } as any);
    sandboxState.sandbox.stub(environmentContext, "loadEnvironmentContext").resolves({envConfigData: {}, environmentsConfig: {environments: []}} as any);
    sandboxState.sandbox.stub(environmentContext, "connectToEnvironmentMongo").resolves({
      db: {listCollections: () => ({next: async () => null}), collection: () => membersCollection}, client: {close: sinon.stub().resolves()}
    } as any);
    sandboxState.sandbox.stub(adminMemberTemplate, "createAdminMember").returns({member: {email: "committee@example.com"}} as any);

    const started = await startRegistration({areaCode: "AB", groupCode: "AB01", email: "committee@example.com", plan: RegistrationPlan.LITE});
    expect(started.resumeToken).toMatch(/^[a-f0-9]{64}$/);
    expect(state.registration.state).toBe(RegistrationState.AWAITING_EMAIL);

    await confirmRegistration(started.resumeToken);
    expect(state.registration.state).toBe(RegistrationState.DRAFT);
    expect(state.registration.currentStep).toBe(RegistrationStep.REVIEW);

    await submitRegistration(started.resumeToken);
    expect(state.registration.state).toBe(RegistrationState.QUEUED);
    expect(state.registration.migrationConfig).toBe(null);

    await runRegistrationJobs();
    expect(state.registration.state).toBe(RegistrationState.REVIEW);
    expect(state.registration.provisionedAt).not.toBe(null);
    expect(clusterAccess.firstCall.args[0]).toBe("ngx-ramblers-nonprod.abc123");
    expect(createMongoUser.firstCall.args[0]).toEqual(clusterAtlas);
    expect(createEnvironment.firstCall.args[0].ramblersInfo.groupCode).toBe("AB01");
    expect(createEnvironment.firstCall.args[0].serviceConfigs.ramblers.apiKey).toBe("api-key");
    expect(createEnvironment.firstCall.args[0].serviceConfigs.osMaps).toEqual({apiKey: ""});
    expect(createEnvironment.firstCall.args[0].environmentBasics.memory).toBe(FLYIO_DEFAULTS.MEMORY);
    expect(createEnvironment.firstCall.args[0].environmentBasics.scaleCount).toBe(FLYIO_DEFAULTS.SCALE_COUNT);
    expect(createEnvironment.firstCall.args[0].environmentBasics.organisation).toBe("source-organisation");
    expect(createEnvironment.firstCall.args[0].serviceConfigs.brevo.apiKey).toBe("");
    expect(createEnvironment.firstCall.args[0].serviceConfigs.mongodb.cluster).toBe("ngx-ramblers-nonprod.abc123");
    expect(createEnvironment.firstCall.args[0].serviceConfigs.mongodb.username).toBe("ngx_example_ramblers_db_user");
    expect(createEnvironment.firstCall.args[0].serviceConfigs.mongodb.password).toBe("generated-password");
    expect(createEnvironment.firstCall.args[0].options.copyStandardAssets).toBe(false);
    expect(createEnvironment.firstCall.args[0].serviceConfigs.aws.region).toBe("eu-west-2");
    expect(createEnvironment.firstCall.args[0].serviceConfigs.aws.bucket).toBe("ngx-ramblers-example-eu-west-2");

    await approveRegistration(state.registration.id, "Site Reviewer");
    await runRegistrationJobs();

    expect(state.registration.state).toBe(RegistrationState.COMPLETE);
    expect(state.registration.invitedAt).not.toBe(null);
    expect(sendEmail.callCount).toBe(3);
    expect(sendEmail.thirdCall.args[2]).toBe("committee@example.com");
    expect(sendEmail.thirdCall.args[3].actionUrl).toContain("/admin/set-password/");
  });

  function stubRetryOfExistingSite(existingGroupCode: string) {
    const environmentName = "example-ramblers";
    const state = {registration: {
      id: "registration-retry", group, environmentName, state: RegistrationState.QUEUED,
      provisionedAt: null, progress: [], leaseUntil: 0, leaseOwner: null
    } as StoredSiteRegistration};
    const sandbox = sandboxState.sandbox;
    sandbox.stub(registrationStore, "registrations").returns(inMemoryRegistrations(state));
    sandbox.stub(registrationStore, "recordRegistrationHistory").resolves();
    sandbox.stub(registrationStore, "registrationSettings").resolves(settings);
    sandbox.stub(groupsApi, "fetchRamblersGroupsFromApi").resolves([group]);
    sandbox.stub(environmentDetailsModule, "environmentDetails").resolves(createEmptySetupRequest() as any);
    sandbox.stub(systemConfigModule, "systemConfig").resolves({national: {walksManager: {apiKey: "api-key"}}} as any);
    sandbox.stub(environmentsConfig, "configuredEnvironments").resolves({environments: [], atlas: {defaultCluster: "paused-default.abc123"}} as any);
    const capacityCheck = sandbox.stub(atlasClusters, "assertClusterHasCapacityForNewEnvironment").rejects(new Error("Atlas has paused paused-default. Resume it before adding a site."));
    const findEnvironment = sandbox.stub(environmentsConfig, "findEnvironmentFromDatabase").resolves({name: environmentName, mongo: {cluster: "existing-site.def456", db: "existing-database", password: "stored-password"}} as any);
    const atlasAccess = sandbox.stub(atlasClusters, "atlasAccessForCluster");
    const ensureMongoUser = sandbox.stub(mongoDatabaseUser, "ensureEnvironmentMongoUser");
    sandbox.stub(environmentContext, "loadEnvironmentContext").resolves({envConfigData: {environment: environmentName}} as any);
    const close = sandbox.stub().resolves();
    sandbox.stub(environmentContext, "connectToEnvironmentMongo").resolves({
      db: {collection: () => ({findOne: sandbox.stub().resolves({value: {group: {groupCode: existingGroupCode}}}), updateOne: sandbox.stub().resolves()})},
      client: {close}
    } as any);
    return {state, atlasAccess, ensureMongoUser, close, capacityCheck, findEnvironment};
  }

  it("does not change the Atlas user when the existing site belongs to another group", async () => {
    const {state, atlasAccess, ensureMongoUser, close} = stubRetryOfExistingSite("CD02");

    await runRegistrationJobs();

    expect(state.registration.state).toBe(RegistrationState.FAILED);
    expect(state.registration.error).toContain("no matching group configuration");
    expect(atlasAccess.called).toBe(false);
    expect(ensureMongoUser.called).toBe(false);
    expect(close.calledOnce).toBe(true);
  });

  it("retries a registration on the cluster its site already uses, even when the default cluster is paused", async () => {
    const {state, atlasAccess, ensureMongoUser, capacityCheck} = stubRetryOfExistingSite("AB01");
    ensureMongoUser.resolves({username: "ngx_example_ramblers_db_user", password: "stored-password"});
    const waitForLogin = sandboxState.sandbox.stub(mongoDatabaseUser, "waitForMongoLogin").resolves();
    const resume = sandboxState.sandbox.stub(environmentCommands, "resumeEnvironment").rejects(new Error("stopped once the site was being resumed"));
    sandboxState.sandbox.stub(MongoClient.prototype, "connect").resolves();
    sandboxState.sandbox.stub(MongoClient.prototype, "close").resolves();
    sandboxState.sandbox.stub(MongoClient.prototype, "db").returns({collection: () => ({updateOne: sandboxState.sandbox.stub().resolves()})} as any);

    await runRegistrationJobs();

    expect(state.registration.error).not.toContain("paused");
    expect(capacityCheck.called).toBe(false);
    expect(atlasAccess.firstCall.args[0]).toBe("existing-site.def456");
    expect(ensureMongoUser.firstCall.args.slice(1)).toEqual(["existing-database", "example-ramblers", "stored-password"]);
    expect(waitForLogin.firstCall.args[0]).toBe("existing-site.def456");
    expect(resume.firstCall.args[0]).toBe("example-ramblers");
  });

  it("refuses a new site before creating anything when the default cluster is paused", async () => {
    const {state, atlasAccess, findEnvironment} = stubRetryOfExistingSite("AB01");
    findEnvironment.resolves(null);

    await runRegistrationJobs();

    expect(state.registration.state).toBe(RegistrationState.FAILED);
    expect(state.registration.error).toContain("Atlas has paused paused-default");
    expect(atlasAccess.called).toBe(false);
  });

  it("imports a generic Full registration and saves its editable Migration Settings config before review", async () => {
    const pages = [{url: "https://group.example/about", path: "about", title: "About", type: "text", selected: true, parentPath: null, proposed: false}] as any;
    const initial = {
      id: "registration-full", group, email: "committee@example.com", plan: RegistrationPlan.FULL,
      currentStep: RegistrationStep.PROGRESS, website: "https://group.example", pages,
      proposedNavigation: [{path: "about", title: "About"}, {path: RegistrationNavbarPath.EVENTS, title: "Events"}], state: RegistrationState.QUEUED,
      verifiedAt: 1, createdAt: 1, updatedAt: 1, environmentName: "example-ramblers",
      siteUrl: "https://example-ramblers.ngx-ramblers.org.uk", flavour: "generic", progress: [], error: null,
      resumeTokenHash: "resume", verificationTokenHash: "verify", verificationExpiresAt: 0, lastEmailAt: 1,
      migrationConfig: null, provisionedAt: 1, walksLoadedAt: 1, importedAt: null, importedPaths: ["about/old-leaflet"], reviewedAt: null,
      reviewNotifiedAt: null, invitedAt: null, leaseUntil: 0, leaseOwner: null
    } as StoredSiteRegistration;
    initial.migrationConfig = registrationMigrationConfig(initial);
    const state = {registration: initial};
    const registrations = inMemoryRegistrations(state);
    const target = {migrationConfig: null as any, navigation: null as any, groupPages: null as any, pagePaths: [] as string[], deletedPaths: [] as string[], earlierImportQueries: [] as any[], landingVisual: false, landingVisualImages: [] as string[], landingVisualHeights: [] as number[], homeVisual: false};
    const targetDb = {listCollections: () => ({next: async () => null}), collection: (name: string) => ({
      createIndex: sinon.stub().resolves(),
      find: sinon.stub().returns({toArray: sinon.stub().resolves(target.pagePaths.map(path => ({path, rows: [{}]})))}),
      findOne: sinon.stub().resolves(null),
      deleteMany: sinon.stub().callsFake(async query => {
        if (query.path?.$in) {
          target.deletedPaths = query.path.$in;
          return {deletedCount: target.deletedPaths.length};
        } else {
          target.earlierImportQueries.push(query);
          return {deletedCount: 0};
        }
      }),
      updateOne: sinon.stub().callsFake(async (query: any, update: any) => {
        if (name === "config" && query.key === "migration") {
          target.migrationConfig = update.$set.value;
        } else if (name === "config") {
          target.navigation = update.$set["value.header.navigationButtons"];
          target.groupPages = update.$set["value.group.pages"];
        } else if (name === "pageContent" && update.$set?.path) {
          target.pagePaths.push(update.$set.path);
          const headingFirst = /^#\s+/.test(update.$set.rows[0]?.columns?.[0]?.contentText || "");
          const openingRow = update.$set.rows[headingFirst ? 1 : 0];
          target.landingVisual = openingRow?.showSwiper && openingRow.columns.some((column: any) => column.imageSource || column.showPlaceholderImage || column.rows?.length);
          target.landingVisualImages = (openingRow?.showSwiper ? openingRow.columns : []).map((column: any) => column.imageSource).filter(Boolean);
          target.landingVisualHeights = (openingRow?.showSwiper ? openingRow.columns : []).map((column: any) => column.imageHeight).filter(Boolean);
        } else if (name === "pageContent" && update.$setOnInsert?.path) {
          target.pagePaths.push(update.$setOnInsert.path);
        } else if (name === "pageContent" && update.$push?.rows) {
          target.homeVisual = update.$push.rows.$each[0].showSwiper;
        }
      })
    })};
    sandboxState.sandbox.stub(registrationStore, "registrations").returns(registrations);
    sandboxState.sandbox.stub(registrationStore, "recordRegistrationHistory").resolves();
    sandboxState.sandbox.stub(registrationStore, "registrationSettings").resolves(settings);
    sandboxState.sandbox.stub(environmentContext, "loadEnvironmentContext").resolves({envConfigData: {aws: {bucket: "review-site"}}, environmentsConfig: {environments: []}} as any);
    sandboxState.sandbox.stub(environmentContext, "connectToEnvironmentMongo").resolves({db: targetDb, client: {close: sinon.stub().resolves()}} as any);
    sandboxState.sandbox.stub(osMapsProvision, "ensureOsMapsApiKey").resolves({apiKey: "os-key", message: "OS Maps API key already configured"});
    sandboxState.sandbox.stub(environmentsConfig, "setEnvironmentEstateDeploy").resolves();
    sandboxState.sandbox.stub(publicSiteFetch, "fetchPublicSiteHtml").resolves("");
    const uploads = sandboxState.sandbox.stub(migrationFileUpload, "uploadMigrationBufferToS3").callsFake(async (_bucket, sourceName) => `site-content/${sourceName.split("/").pop()}`);
    sandboxState.sandbox.stub(importScrape, "registrationPhotoTemplates").resolves({index: {path: "photos-index", rows: []}, year: {path: "photos-year", rows: []}});
    sandboxState.sandbox.stub(importScrape, "scrapeRegistrationSite").resolves({pageContents: [{path: "about", rows: [
      {type: "text", columns: [{contentText: "About"}]},
      {type: "text", showSwiper: true, columns: [
        {imageSource: "https://group.example/one.jpg"},
        {imageSource: "https://group.example/two.jpg"},
        {imageSource: "https://group.example/three.jpg"}
      ]}
    ]}], albums: [], contentTextItems: []} as any);
    const sendEmail = sandboxState.sandbox.stub(registrationEmail, "sendRegistrationEmail").resolves();

    await runRegistrationJobs();

    expect(state.registration.state).toBe(RegistrationState.REVIEW);
    expect(state.registration.importedAt).not.toBe(null);
    expect(target.migrationConfig.sites[0].parentPages[0].templateFragmentId).toContain("fragments/templates/self-service/");
    expect(target.pagePaths).toContain("about-us");
    expect(target.pagePaths).toContain(RegistrationNavbarPath.EVENTS);
    expect(target.earlierImportQueries.length).toBe(2);
    expect(target.earlierImportQueries[0].$or).toContainEqual({path: {$in: ["about/old-leaflet"]}});
    expect(state.registration.importedPaths).toEqual(["about-us"]);
    expect(target.navigation).toEqual([
      {title: "Current Site", href: "https://group.example"},
      {title: "National Ramblers", href: "https://ramblers.org.uk"}
    ]);
    expect(target.groupPages.map(page => page.href)).toEqual(["about-us", RegistrationNavbarPath.EVENTS, "admin"]);
    expect(target.deletedPaths).toContain("walks/information");
    expect(target.deletedPaths).not.toContain("about-us");
    expect(target.deletedPaths).not.toContain(RegistrationNavbarPath.EVENTS);
    expect(target.deletedPaths).toContain("contact-us");
    expect(uploads.callCount).toBe(0);
    expect(target.landingVisualImages).toEqual(["https://group.example/one.jpg", "https://group.example/two.jpg", "https://group.example/three.jpg"]);
    expect(target.landingVisualHeights).toEqual([REGISTRATION_IMAGE_MAXIMUM_HEIGHT, REGISTRATION_IMAGE_MAXIMUM_HEIGHT, REGISTRATION_IMAGE_MAXIMUM_HEIGHT]);
    expect(sendEmail.firstCall.args[2]).toBe("reviewer@example.com");
  });
});
