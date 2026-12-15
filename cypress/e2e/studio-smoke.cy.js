describe("bEtaMobiX Studio", () => {
  it("opens the home page and lists the apps available for preview", () => {
    cy.visit("/");

    cy.contains("h1", "Test an app").should("be.visible");
    cy.get("#home-app-select").should("be.visible")
      .find("option").should("have.length.greaterThan", 0);
    cy.contains("button", "Open preview").should("be.enabled");
  });
});
