import { mount } from "cypress/react";
import { RequestConsent } from "../../client/src/components/RequestConsent";

describe("RequestConsent", () => {
  const description = "The operator requests a screenshot.";

  function renderConsent(busy = false) {
    const onApprove = cy.stub().as("approve");
    const onDecline = cy.stub().as("decline");
    mount(
      <RequestConsent
        description={description}
        approveLabel="Allow screenshot"
        busy={busy}
        onApprove={onApprove}
        onDecline={onDecline}
      />
    );
  }

  it("labels the action group and gives consent only after approval", () => {
    renderConsent();
    cy.get('[role="group"]').then(($group) => {
      const labelId = $group.attr("aria-labelledby");
      expect(labelId).to.be.a("string").and.not.be.empty;
      cy.wrap($group).find("p").should("have.attr", "id", labelId)
        .and("have.text", description);
    });
    cy.get("@approve").should("not.have.been.called");
    cy.contains("button", "Allow screenshot").click();
    cy.get("@approve").should("have.been.calledOnce");
    cy.get("@decline").should("not.have.been.called");
  });

  it("declines without granting the request", () => {
    renderConsent();
    cy.contains("button", "Decline").click();
    cy.get("@decline").should("have.been.calledOnce");
    cy.get("@approve").should("not.have.been.called");
  });

  it("disables both actions while a consent decision is pending", () => {
    renderConsent(true);
    cy.contains("button", "Allow screenshot").should("be.disabled");
    cy.contains("button", "Decline").should("be.disabled");
  });
});
