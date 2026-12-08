import expect from "expect";
import { describe, it } from "mocha";
import { alertSiteName, buildAdminIncidentHtml, siteTaggedSubject } from "./admin-alerts";

describe("alert site naming", () => {
  it("names the site by its group name so alerts from different sites can be told apart", () => {
    expect(siteTaggedSubject("Scheduled task failed: Ramblers Team Emails member sync", alertSiteName({longName: "Kent Ramblers", shortName: "Kent"}, "production")))
      .toBe("[NGX Kent Ramblers] Scheduled task failed: Ramblers Team Emails member sync");
  });

  it("falls back to the short name, then the environment", () => {
    expect(alertSiteName({shortName: "EKWG"}, "production")).toBe("EKWG");
    expect(alertSiteName(null, "production")).toBe("production");
  });

  it("lists the site first in the incident email", () => {
    const html = buildAdminIncidentHtml({site: "Kent Ramblers (https://kent.ngx-ramblers.org.uk)", title: "Scheduled task failed", intro: "A scheduled task problem was detected.", items: [{label: "Task", value: "Ramblers Team Emails member sync"}], message: "failed"});
    expect(html).toContain("Kent Ramblers (https://kent.ngx-ramblers.org.uk)");
    expect(html.indexOf("Site:")).toBeLessThan(html.indexOf("Task:"));
  });
});

describe("buildAdminIncidentHtml", () => {
  it("matches the scheduled-task alert layout", () => {
    const html = buildAdminIncidentHtml({
      title: "Scheduled task failed",
      intro: "A scheduled task problem was detected on ekwg.",
      items: [
        {label: "Task", value: "Walks Manager sync (walks-manager-sync)"},
        {label: "Problem", value: "failed"}
      ],
      message: "The scheduled task \"Walks Manager sync\" failed.",
      details: "timeout talking to Walks Manager",
      actionUrl: "https://group.example.org.uk/admin/settings/system-settings?tab=scheduled-tasks",
      actionLabel: "Open Scheduled Tasks",
      actionHint: "Admin → System Settings → Scheduled Tasks"
    });
    expect(html).toContain("Scheduled task failed");
    expect(html).toContain("Walks Manager sync (walks-manager-sync)");
    expect(html).toContain("timeout talking to Walks Manager");
    expect(html).toContain("Open Scheduled Tasks");
    expect(html).toContain("background:#c05711");
    expect(html).toContain("#dc2626");
    expect(html).toContain("Europe/London");
  });
});
