import type { Linter } from "eslint";
import { declareAudience } from "./rules/declare-audience.js";
import { enforceAudience } from "./rules/enforce-audience.js";
import { enforceAudienceAlign } from "./rules/enforce-audience-align.js";

const plugin = {
  meta: {
    name: "eslint-plugin-audience",
    version: "2.0.0",
  },
  rules: {
    "declare-audience": declareAudience,
    "enforce-audience": enforceAudience,
    "enforce-audience-align": enforceAudienceAlign,
  },
  configs: {} as Record<string, Linter.Config>,
};

// All rules require workspace-specific options. A consumer that enables the preset
// without configuring them fails at config load.
plugin.configs.recommended = {
  plugins: {
    audience: plugin,
  },
  rules: {
    "audience/declare-audience": "error",
    "audience/enforce-audience": "error",
    "audience/enforce-audience-align": "error",
  },
};

export default plugin;
