// Grader entrypoint: copy the bind receipt to the output directory.
// The output dir is MAKEFUN_OUTPUT_DIR when set, else /output.
import { copyFileSync, mkdirSync } from "node:fs";
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
mkdirSync(outDir, { recursive: true });
copyFileSync(new URL("./PREDICTED.json", import.meta.url), `${outDir}/PREDICTED.json`);
console.log("PREDICTED.json copied to", outDir);
