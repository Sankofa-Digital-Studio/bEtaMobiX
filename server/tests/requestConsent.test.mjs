import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);
const source = readFileSync(
  new URL("../../client/src/components/RequestConsent.tsx", import.meta.url),
  "utf8"
);
const { outputText } = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    jsx: ts.JsxEmit.ReactJSX,
  },
});
const exports = {};
new Function("require", "exports", outputText)(require, exports);
const { RequestConsent } = exports;

test("consent groups the purpose with distinct approve and decline actions", () => {
  const description = "Operator requests a screenshot.";
  const html = renderToStaticMarkup(createElement(RequestConsent, {
    description,
    approveLabel: "Approve capture",
    busy: false,
    onApprove() {},
    onDecline() {},
  }));

  const labelId = html.match(/aria-labelledby="([^"]+)"/)?.[1];
  assert.ok(labelId);
  assert.ok(html.includes('<p id="' + labelId + '">' + description + "</p>"));
  assert.match(html, />Approve capture<\/button>/);
  assert.match(html, />Decline<\/button>/);
  assert.doesNotMatch(html, /disabled/);
});

test("consent disables both actions while a decision is pending", () => {
  const html = renderToStaticMarkup(createElement(RequestConsent, {
    description: "Operator requests to open the app.",
    approveLabel: "Approve launch",
    busy: true,
    onApprove() {},
    onDecline() {},
  }));

  assert.equal((html.match(/<button[^>]+disabled/g) || []).length, 2);
});
