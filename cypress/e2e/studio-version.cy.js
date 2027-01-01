describe("Studio release metadata", () => {
  it("serves the package version in local mode", () => {
    cy.readFile("package.json").then(pkg => {
      cy.request("/api/studio/info").then(({ status, body }) => {
        expect(status).to.equal(200);
        expect(body.runtimeMode).to.equal("local-host");
        expect(body.version).to.equal(pkg.version);
        expect(body.apps).to.be.an("array");
        expect(body.stagedApps).to.deep.equal(body.apps);
      });
    });
  });
});
