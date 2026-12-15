describe("Remote Android USB availability", () => {
  it("offers local alternatives when remote pairing is unavailable", () => {
    cy.intercept("GET", "/api/usb-relay/status", { available: false }).as("relayStatus");
    cy.visit("/?view=devices");
    cy.wait("@relayStatus");

    cy.get('[aria-labelledby="usb-relay-heading"]').within(() => {
      cy.contains("h2", "Remote Android USB").should("be.visible");
      cy.contains("Remote pairing is unavailable here").should("be.visible");
      cy.contains("Pair my USB handset").should("not.exist");
    });
  });
});
