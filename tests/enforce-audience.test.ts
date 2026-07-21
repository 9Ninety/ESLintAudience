import path from "node:path";
import { RuleTester } from "eslint";
import tsParser from "@typescript-eslint/parser";
import * as vitest from "vitest";
import { enforceAudience } from "../src/rules/enforce-audience.js";

RuleTester.it = vitest.it;
RuleTester.itOnly = vitest.it.only;
RuleTester.describe = vitest.describe;

const fixturesDir = path.join(import.meta.dirname, "fixtures");

const ruleTester = new RuleTester({
  languageOptions: {
    parser: tsParser,
    parserOptions: {
      projectService: {
        allowDefaultProject: ["*.ts"],
      },
      tsconfigRootDir: fixturesDir,
    },
  },
});

const filename = path.join(fixturesDir, "file.ts");

ruleTester.run("enforce-audience", enforceAudience, {
  valid: [
    {
      name: "audience intersects allowlist (first of two)",
      code: `import { CorporateSelfServiceUseCase } from "./modules/tagged";`,
      filename,
      options: [{ allow: ["corporate"], namePattern: "Bar$" }],
    },
    {
      name: "audience intersects allowlist (second of two)",
      code: `import { CorporateSelfServiceUseCase } from "./modules/tagged";`,
      filename,
      options: [{ allow: ["self-service", "public"], namePattern: "Bar$" }],
    },
    {
      name: "untagged symbol is ignored",
      code: `import { UntaggedHelper } from "./modules/tagged";`,
      filename,
      options: [{ allow: ["corporate"], namePattern: "Bar$" }],
    },
    {
      name: "type-only import declaration is skipped by default",
      code: `import type { BatchOnlyUseCase } from "./modules/tagged";`,
      filename,
      options: [{ allow: ["corporate"], namePattern: "Bar$" }],
    },
    {
      name: "inline type-only specifier is skipped by default",
      code: `import { type BatchOnlyUseCase, UntaggedHelper } from "./modules/tagged";`,
      filename,
      options: [{ allow: ["corporate"], namePattern: "Bar$" }],
    },
    {
      name: "re-exported symbol allowed for matching audience",
      code: `import { BatchOnlyUseCase } from "./modules/barrel";`,
      filename,
      options: [{ allow: ["batch"], namePattern: "Bar$" }],
    },
    {
      name: "enum member access with intersecting audience",
      code: `
        import { FooBar } from "./modules/enums";

        const value = FooBar.Alpha;
      `,
      filename,
      options: [{ allow: ["corporate"], namePattern: "Bar$" }],
    },
    {
      name: "untagged enum member access is ignored",
      code: `
        import { FooBar } from "./modules/enums";

        const value = FooBar.Delta;
      `,
      filename,
      options: [{ allow: ["corporate"], namePattern: "Bar$" }],
    },
    {
      name: "enum member access is skipped when the enum name does not match namePattern",
      code: `
        import { FooBar } from "./modules/enums";

        const value = FooBar.Gamma;
      `,
      filename,
      options: [{ allow: ["corporate"], namePattern: "Nope$" }],
    },
    {
      name: "same-file enum member access is not checked",
      code: `
        enum FooBar {
          /** @audience batch */
          Gamma,
        }

        const value = FooBar.Gamma;
      `,
      filename,
      options: [{ allow: ["corporate"], namePattern: "Bar$" }],
    },
  ],
  invalid: [
    {
      name: "forbidden audience on direct import",
      code: `import { BatchOnlyUseCase } from "./modules/tagged";`,
      filename,
      options: [{ allow: ["corporate", "any-user"], namePattern: "Bar$" }],
      errors: [
        {
          messageId: "forbiddenAudience",
          data: {
            name: "BatchOnlyUseCase",
            audiences: "batch",
            allow: "corporate, any-user",
          },
        },
      ],
    },
    {
      name: "multi-audience tag with no intersection",
      code: `import { CorporateSelfServiceUseCase } from "./modules/tagged";`,
      filename,
      options: [{ allow: ["batch"], namePattern: "Bar$" }],
      errors: [
        {
          messageId: "forbiddenAudience",
          data: {
            name: "CorporateSelfServiceUseCase",
            audiences: "corporate, self-service",
            allow: "batch",
          },
        },
      ],
    },
    {
      name: "re-export chain cannot launder the tag",
      code: `import { BatchOnlyUseCase } from "./modules/barrel";`,
      filename,
      options: [{ allow: ["corporate"], namePattern: "Bar$" }],
      errors: [{ messageId: "forbiddenAudience" }],
    },
    {
      name: "renamed re-export cannot launder the tag",
      code: `import { RenamedBatch } from "./modules/barrel";`,
      filename,
      options: [{ allow: ["corporate"], namePattern: "Bar$" }],
      errors: [
        {
          messageId: "forbiddenAudience",
          data: {
            name: "RenamedBatch",
            audiences: "batch",
            allow: "corporate",
          },
        },
      ],
    },
    {
      name: "locally renamed import is still checked",
      code: `import { BatchOnlyUseCase as Harmless } from "./modules/tagged";`,
      filename,
      options: [{ allow: ["corporate"], namePattern: "Bar$" }],
      errors: [{ messageId: "forbiddenAudience" }],
    },
    {
      name: "default import is checked",
      code: `import DefaultCorporateUseCase from "./modules/default-tagged";`,
      filename,
      options: [{ allow: ["self-service"], namePattern: "Bar$" }],
      errors: [{ messageId: "forbiddenAudience" }],
    },
    {
      name: "type-only import checked when checkTypeImports is on",
      code: `import type { BatchOnlyUseCase } from "./modules/tagged";`,
      filename,
      options: [
        { allow: ["corporate"], namePattern: "Bar$", checkTypeImports: true },
      ],
      errors: [{ messageId: "forbiddenAudience" }],
    },
    {
      name: "inline type-only specifier checked when checkTypeImports is on",
      code: `import { type BatchOnlyUseCase } from "./modules/tagged";`,
      filename,
      options: [
        { allow: ["corporate"], namePattern: "Bar$", checkTypeImports: true },
      ],
      errors: [{ messageId: "forbiddenAudience" }],
    },
    {
      name: "forbidden audience on enum member access",
      code: `
        import { FooBar } from "./modules/enums";

        const value = FooBar.Gamma;
      `,
      filename,
      options: [{ allow: ["corporate"], namePattern: "Bar$" }],
      errors: [
        {
          messageId: "forbiddenAudience",
          data: {
            name: "Gamma",
            audiences: "batch",
            allow: "corporate",
          },
        },
      ],
    },
  ],
});
