describe("ComputeLab mobile handoff", () => {
  for (const [width, height] of [[320, 568], [360, 800], [390, 844], [1280, 800]]) {
    it("keeps Practice selected after viewing the manifest at " + width + "px", () => {
      cy.viewport(width, height);
      cy.intercept("GET", "**/api/emulator/proxy?*", {
        headers: { "content-type": "text/html" },
        body: "<title>Simulated preview</title><h1>Practice</h1>",
      });
      cy.visit("/?view=home");
      cy.get("#home-app-select").select("sankofa-computelab");
      cy.contains("button", "Open preview").click();
      cy.get("#emulator-route-select").select("/#practice");
      cy.contains("button", "Web Manifest").click();
      cy.contains("Checks will use the page selected above").should("be.visible");
      cy.contains("button", "Run checks on the selected page").click();
      cy.location("search").should("include", "view=runner");
      cy.contains("Page to check").should("contain.text", "nated-compu-lab.vercel.app/#practice")
        .and("not.contain.text", "manifest.webmanifest");
    });
  }
});
