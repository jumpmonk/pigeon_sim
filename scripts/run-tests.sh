#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

LOADER='import { register } from "node:module";
import { pathToFileURL } from "node:url";
const threeUrl = pathToFileURL("./js/vendor/three.module.js").href;
register("data:text/javascript," + encodeURIComponent(`
  export async function resolve(specifier, context, nextResolve) {
    if (specifier === "three") return { url: "${threeUrl}", shortCircuit: true };
    return nextResolve(specifier, context);
  }
`));'

node --import "data:text/javascript,$(node -e 'console.log(encodeURIComponent(process.argv[1]))' "$LOADER")" scripts/verifyPhysics.mjs "$@"
