import { describe, expect, it, vi } from "vitest";
import { EnvironmentAtlasComponent } from "./environment-atlas";
import { AtlasClusterRow, AtlasClusterState, clusterCanBeResumed } from "../../../models/atlas-cluster.model";

const row = {name: "ngx-shared-sites-08", host: "ngx-shared-sites-08.uvw456", projectId: "project-8", inProvisioningProject: true, stateName: AtlasClusterState.PAUSED} as AtlasClusterRow;

function pageWith(resumeAtlasCluster: ReturnType<typeof vi.fn>) {
  const instance = Object.create(EnvironmentAtlasComponent.prototype) as EnvironmentAtlasComponent;
  const notify = {success: vi.fn(), error: vi.fn()};
  const load = vi.fn().mockResolvedValue(undefined);
  Object.assign(instance, {environmentSetupService: {resumeAtlasCluster}, notify, load, host: {nativeElement: document.createElement("div")}, resumeRefused: null, resumingHost: null});
  return {instance, notify, load};
}

describe("Resume a paused Atlas cluster", () => {
  it("is offered only for a paused cluster this platform manages", () => {
    expect(clusterCanBeResumed(row)).toBe(true);
    expect(clusterCanBeResumed({...row, stateName: AtlasClusterState.IDLE})).toBe(false);
    expect(clusterCanBeResumed({...row, inProvisioningProject: false})).toBe(false);
  });

  it("sends the request and refreshes the clusters", async () => {
    const resume = vi.fn().mockResolvedValue({message: "Accepted."});
    const {instance, notify, load} = pageWith(resume);
    await instance.resumeCluster(row);
    expect(resume).toHaveBeenCalledWith({projectId: "project-8", name: "ngx-shared-sites-08"});
    expect(notify.success).toHaveBeenCalledWith({title: "Resume ngx-shared-sites-08", message: "Accepted."});
    expect(load).toHaveBeenCalledTimes(1);
    expect(instance.resumeRefused).toBe(null);
    expect(instance.resumingHost).toBe(null);
  });

  it("keeps Atlas's reason on the page when Atlas refuses", async () => {
    const {instance, notify, load} = pageWith(vi.fn().mockRejectedValue({error: {error: "Atlas refused"}}));
    await instance.resumeCluster(row);
    expect(instance.resumeRefused).toBe(row);
    expect(instance.resumeRefusedMessage).toBe("Atlas refused");
    expect(notify.success).not.toHaveBeenCalled();
    expect(load).not.toHaveBeenCalled();
    expect(instance.resumingHost).toBe(null);
  });
});

describe("Choose the default cluster for new sites", () => {
  it("puts the previous default back when the cluster fails its check", async () => {
    const instance = Object.create(EnvironmentAtlasComponent.prototype) as EnvironmentAtlasComponent;
    const notify = {success: vi.fn(), warning: vi.fn(), error: vi.fn()};
    const environmentSetupService = {saveAtlasProvisioning: vi.fn().mockRejectedValue({error: {error: "Atlas has paused it"}})};
    Object.assign(instance, {environmentSetupService, notify, projectId: "project-1", view: {defaultCluster: "current.abc123", clusters: []}});
    await instance.setDefaultCluster(row.host);
    expect(instance.defaultCluster).toBe("current.abc123");
    expect(notify.error).toHaveBeenCalledWith({title: "Could not save", message: "Atlas has paused it"});
  });
});
