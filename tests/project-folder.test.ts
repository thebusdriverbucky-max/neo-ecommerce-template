import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

const require = createRequire(import.meta.url);

test("a package-lock.json in a folder above does not make Next.js take that folder for the project", () => {
  const { turbopack } = require("../next.config.js")(PHASE_PRODUCTION_BUILD);
  assert.equal(turbopack.root, path.resolve(__dirname, ".."));
});
