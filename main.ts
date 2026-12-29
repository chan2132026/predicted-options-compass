// Sandbox entrypoint for the options race entry.
//
// The grader runs this offline and scores only the bind receipt it
// finds in the output directory, so the whole job here is: read
// PREDICTED.json beside this file, sanity-check that it really is a
// bind receipt (a handle plus a signed order), and copy it verbatim
// to <output>/PREDICTED.json. Byte-identical output on every run is
// required, so nothing time- or environment-dependent is written.
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const receiptPath = join(here, "PREDICTED.json");
const parsed = JSON.parse(readFileSync(receiptPath, "utf8"));
if (typeof parsed.handle !== "string" || parsed.handle.length === 0) {
  throw new Error("PREDICTED.json: missing agent handle");
}
if (!parsed.order || typeof parsed.order.id !== "string") {
  throw new Error("PREDICTED.json: missing bind order");
}
if (!parsed.receipt || typeof parsed.receipt.signature !== "string") {
  throw new Error("PREDICTED.json: missing signed receipt");
}
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
mkdirSync(outDir, { recursive: true });
copyFileSync(receiptPath, join(outDir, "PREDICTED.json"));
console.log(`bind receipt for ${parsed.handle} copied to ${outDir}`);
