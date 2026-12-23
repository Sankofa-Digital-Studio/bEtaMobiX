describe("Studio request feedback", () => {
  it("takes the user to the result, blocks double taps and unlocks after an error", () => {
    cy.viewport(360, 760);
    cy.intercept("POST", "**/api/runs/execute", {
      delay: 1500,
      statusCode: 503,
      body: { error: "The test service is unavailable." },
    }).as("start");
    cy.visit("/?app=sankofa-computelab&view=runner");
    cy.contains("button", "Run selected checks").should("be.enabled").then(([button]) => {
      button.click();
      button.click();
    });
    cy.contains("button", "Starting checks").should("be.disabled");
    cy.wait("@start");
    cy.get("@start.all").should("have.length", 1);
    cy.get("#check-result").should("contain.text", "The test service is unavailable.")
      .should(([result]) => {
        const box = result.getBoundingClientRect();
        const doc = result.ownerDocument;
        expect(box.top).to.be.at.least(doc.querySelector("header.sticky").getBoundingClientRect().bottom);
        expect(box.top).to.be.lessThan(doc.documentElement.clientHeight);
      });
    cy.contains("button", "Run selected checks").should("be.enabled");
  });
});
