import { mount } from "cypress/react";
import { StatusBadge } from "../../client/src/components/library/StatusBadge";

describe("Studio status labels", () => {
  it("describes the result in text and hides the decorative dot", () => {
    mount(<StatusBadge status="ERROR" />);
    cy.contains("span", "ERROR").should("have.class", "text-rose-300")
      .find('[aria-hidden="true"]').should("have.length", 1);
  });
  it("does not turn an unknown status into a pass", () => {
    mount(<StatusBadge status="Unverified" />);
    cy.contains("span", "Unverified").should("have.class", "text-slate-300");
  });
  it("uses the explicit warning and reviewer-facing explanation", () => {
    mount(<StatusBadge status="success" tone="warning">Evidence incomplete</StatusBadge>);
    cy.contains("span", "Evidence incomplete").should("have.class", "text-amber-300");
  });
});
