import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { studioVersion } from "../studioVersion.mjs";

const read = path => readFileSync(new URL("../../" + path, import.meta.url), "utf8");
const pkg = JSON.parse(read("package.json"));
const lock = JSON.parse(read("package-lock.json"));

test("Studio version agrees with both lock roots and the first numbered heading", () => {
  assert.equal(pkg.private, true);
  assert.equal(lock.name, pkg.name);
  assert.equal(lock.packages[""].name, pkg.name);
  assert.equal(lock.version, pkg.version);
  assert.equal(lock.packages[""].version, pkg.version);
  assert.equal(studioVersion, pkg.version);
  const headings = [...read("CHANGELOG.md").matchAll(/^## \[([^\]]+)\]/gm)].map(m => m[1]);
  assert.equal(headings[0], "Unreleased");
  assert.equal(headings[1], pkg.version);
  assert.equal(new Set(headings).size, headings.length);
  assert.match(pkg.version, /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-rc\.[1-9]\d*)?$/);
});
