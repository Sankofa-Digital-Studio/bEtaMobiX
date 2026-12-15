describe("Studio preview and check handoff", () => {
  const appId = "senatla-ops-qa";
  const manifestPath = "/manifest.webmanifest";

  it("returns from manifest inspection to checks for the selected page", () => {
    cy.intercept("GET", "**/api/emulator/proxy?*", {
      headers: { "content-type": "text/html" },
      body: "<title>Practice preview</title><h1>Practice preview</h1>",
    });
    cy.visit("/?view=home");
    cy.get("#home-app-select").select(appId);
    cy.contains("button", "Open preview").click();
    cy.contains("button", "Web Manifest").click();
    cy.contains("Checks will use the page selected above").should("be.visible");
    cy.contains("button", "Run checks on the selected page").click();
    cy.location("search").should("include", "view=runner");
    cy.contains("Page to check").should("contain.text", "senatla-ops-uat.vercel.app/")
      .and("not.contain.text", manifestPath);
  });

  it("rejects a manifest directly at the checks API", () => {
    cy.request({
      method: "POST",
      url: "/api/runs/execute",
      failOnStatusCode: false,
      body: {
        appId,
        suites: ["routing"],
        targetMode: "cloud-probe",
        targetUrl: `https://senatla-ops-uat.vercel.app${manifestPath}`,
      },
    }).then(({ status, body }) => {
      expect(status).to.equal(422);
      expect(body.error).to.contain("Choose a web page");
    });
  });
});
