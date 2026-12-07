import { createRequire } from "node:module";

// The HTTP thread has its own module cache; worker warmup cannot prepare it.
export function warmWorldCatalog(): void {
  createRequire(import.meta.url)("../../../world-catalog.cjs").load();
}
