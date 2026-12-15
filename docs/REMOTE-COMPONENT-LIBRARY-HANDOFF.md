# Remote connection component handoff

RequestConsent groups the request description with approve and decline actions. The description names the action that the phone owner is approving. Both buttons are disabled while a decision is pending. Callbacks pass the decision to the caller, which owns the relay session, network requests and authorization.

The accompanying source patch provides a portable JSX component for the library. Apply it in the library checkout and register it in the documentation gallery first. Document the description, approveLabel, busy, actionClassName, onApprove and onDecline props and demonstrate enabled and busy states with synthetic examples. Run ui:check and ui:verify if export is approved. Studio needs a package source accessible to clean builds before upgrading its import.

Studio now invokes the target checkout's installed Cypress CLI through Node for verification, interactive launch and automated runs. The target URL travels as a process argument.
