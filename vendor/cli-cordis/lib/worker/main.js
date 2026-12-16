// src/worker/main.ts
import assert from "node:assert";
import { start } from "./index.js";
assert.ok(process.env.CORDIS_LOADER_OPTIONS);
start(JSON.parse(process.env.CORDIS_LOADER_OPTIONS)).catch((error) => {
  console.error(error);
  process.exit(1);
});
