# Test intake

Open Custom Test Studio → Import test cases, or /intake/index.html. Use a batch of spec files, JUnit XML reports, or the unzipped Repo Pulse JSON artifact. The browser reads files locally. Source text is never executed. An import replaces the session. Export before leaving.

Supported static discovery includes literal JS and TS test declarations, Cypress, Playwright, Vitest, Jest and Jasmine, plus Python test functions, Go, Java JUnit annotations and Gherkin scenarios. Karma is a runner. Global test functions alone may have ambiguous framework names. Dynamic registrations and parameterized tests should use expanded reports. A passing report is a claim by the source runner, never independent release evidence.

Other runners can emit {"tests":[{"id":"A1","title":"Open workspace","type":"e2e","source":"demo","framework":"manual","steps":["Launch"],"expected":"Workspace appears","status":"pending"}]}. Status may be passed, failed, skipped or pending. Only manual outcomes are editable. Keep evidence free of secrets. Files are capped at 1 MiB each, 8 MiB total, 100 files and 5000 cases. Reconcile warnings with runner counts.
