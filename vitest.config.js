// vitest.config.js
// A template imports "mantle" (src/components/index.tsx), which the site's own build resolves (scripts/templates.mjs).
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({ resolve: { alias: [{ find: /^mantle$/, replacement: fileURLToPath(new URL("src/components/index.tsx", import.meta.url)) }] } });
