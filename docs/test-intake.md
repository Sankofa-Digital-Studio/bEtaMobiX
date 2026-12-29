# Test intake

Open Custom Test Studio → Import test cases, or /intake/index.html. Use a batch of spec files, JUnit XML reports, or the unzipped Repo Pulse JSON artifact. The browser reads files locally. Source text is never executed. An import replaces the session. Export before leaving.

Supported static discovery includes literal JS and TS test declarations, Cypress, Playwright, Vitest, Jest and Jasmine, plus Python test functions, Go, Java JUnit annotations and Gherkin scenarios. Karma is a runner. Global test functions alone may have ambiguous framework names. Dynamic registrations and parameterized tests should use expanded reports. A passing report is a claim by the source runner, never independent release evidence.

Other runners can emit {"tests":[{"id":"A1","title":"Open workspace","type":"e2e","source":"demo","framework":"manual","steps":["Launch"],"expected":"Workspace appears","status":"pending"}]}. Status may be passed, failed, skipped or pending. Only manual outcomes are editable. Keep evidence free of secrets. Files are capped at 1 MiB each, 8 MiB total, 100 files and 5000 cases. Reconcile warnings with runner counts.

Within a source, explicit IDs identify cases. Use a safe integer or plain text up to 320 characters for IDs and plain text up to 320 characters for sources. Unsupported identities are skipped with a warning. Without an ID the reader matches title, framework and type within a source. Identical normalized reports count once. Different reports for one case remain pending and read-only. Expand the case to inspect the variants. Each distinct report counts toward the 5,000 limit. Export smaller filtered sets if a download exceeds the 1 MiB import limit.

When a batch stops at the total file, byte or report limit, all displayed cases are pending and read-only. Export is disabled. Reimport smaller batches with all reports for each identity together. Use repository-qualified sources for staging and retain the original candidate metadata separately.
