import path from "node:path";
import { RuleTester } from "eslint";
import tsParser from "@typescript-eslint/parser";
import * as vitest from "vitest";
import { enforceAudienceAlign } from "../src/rules/enforce-audience-align.js";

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

const prelude = `
import { FooBar } from "./modules/enums";
import {
  BatchOnlyUseCase,
  CorporateOnlyUseCase,
  CorporateSelfServiceUseCase,
  UntaggedHelper,
} from "./modules/tagged";

declare const Marked: (value: unknown) => MethodDecorator;
`;

ruleTester.run("enforce-audience-align", enforceAudienceAlign, {
  valid: [
    {
      name: "first link's audience is a subset of the second's",
      code: `${prelude}
        class Foo {
          /** @audience-align {@link FooBar.Alpha}, {@link CorporateSelfServiceUseCase} */
          run() {}
        }
      `,
      filename,
      options: [{}],
    },
    {
      name: "equal audience sets align",
      code: `${prelude}
        class Foo {
          /** @audience-align {@link FooBar.Beta}, {@link CorporateSelfServiceUseCase} */
          run() {}
        }
      `,
      filename,
      options: [{}],
    },
    {
      name: "whitespace-separated links",
      code: `${prelude}
        class Foo {
          /** @audience-align {@link FooBar.Alpha} {@link CorporateSelfServiceUseCase} */
          run() {}
        }
      `,
      filename,
      options: [{}],
    },
    {
      name: "three links, first a subset of both followers",
      code: `${prelude}
        class Foo {
          /** @audience-align {@link FooBar.Alpha}, {@link CorporateSelfServiceUseCase}, {@link CorporateOnlyUseCase} */
          run() {}
        }
      `,
      filename,
      options: [{}],
    },
    {
      name: "JSDoc above a decorated method attaches to the method",
      code: `${prelude}
        class Foo {
          /** @audience-align {@link FooBar.Alpha}, {@link CorporateSelfServiceUseCase} */
          @Marked(FooBar.Alpha)
          run() {}
        }
      `,
      filename,
      options: [{ require: { decorators: ["Marked"] } }],
    },
    {
      name: "unanchored method needs no tag",
      code: `${prelude}
        class Foo {
          helperMethod() {}
        }
      `,
      filename,
      options: [
        {
          require: {
            decorators: ["Marked"],
            methodNamePattern: "Handler$",
          },
        },
      ],
    },
    {
      name: "without require, an untagged method is untouched",
      code: `${prelude}
        class Foo {
          @Marked(FooBar.Alpha)
          run() {}
        }
      `,
      filename,
      options: [{}],
    },
  ],
  invalid: [
    {
      name: "first link's audiences exceed the second's",
      code: `${prelude}
        class Foo {
          /** @audience-align {@link FooBar.Beta}, {@link CorporateOnlyUseCase} */
          run() {}
        }
      `,
      filename,
      options: [{}],
      errors: [
        {
          messageId: "misaligned",
          data: {
            exposure: "FooBar.Beta",
            target: "CorporateOnlyUseCase",
            missing: "self-service",
          },
        },
      ],
    },
    {
      name: "disjoint audiences misalign",
      code: `${prelude}
        class Foo {
          /** @audience-align {@link FooBar.Alpha}, {@link BatchOnlyUseCase} */
          run() {}
        }
      `,
      filename,
      options: [{}],
      errors: [
        {
          messageId: "misaligned",
          data: {
            exposure: "FooBar.Alpha",
            target: "BatchOnlyUseCase",
            missing: "corporate",
          },
        },
      ],
    },
    {
      name: "unresolved link (stale reference)",
      code: `${prelude}
        class Foo {
          /** @audience-align {@link NoSuchThing}, {@link CorporateSelfServiceUseCase} */
          run() {}
        }
      `,
      filename,
      options: [{}],
      errors: [
        {
          messageId: "unresolvedLink",
          data: { link: "NoSuchThing", name: "run" },
        },
      ],
    },
    {
      name: "link target without an @audience tag",
      code: `${prelude}
        class Foo {
          /** @audience-align {@link FooBar.Alpha}, {@link UntaggedHelper} */
          run() {}
        }
      `,
      filename,
      options: [{}],
      errors: [
        {
          messageId: "untaggedLinkTarget",
          data: { link: "UntaggedHelper", name: "run" },
        },
      ],
    },
    {
      name: "single link cannot align anything",
      code: `${prelude}
        class Foo {
          /** @audience-align {@link FooBar.Alpha} */
          run() {}
        }
      `,
      filename,
      options: [{}],
      errors: [
        {
          messageId: "needTwoLinks",
          data: { name: "run" },
        },
      ],
    },
    {
      name: "decorator-anchored method missing the tag",
      code: `${prelude}
        class Foo {
          @Marked(FooBar.Alpha)
          run() {}
        }
      `,
      filename,
      options: [{ require: { decorators: ["Marked"] } }],
      errors: [
        {
          messageId: "missingAlignTag",
          data: { name: "run" },
        },
      ],
    },
    {
      name: "name-anchored method missing the tag",
      code: `${prelude}
        class Foo {
          runHandler() {}
        }
      `,
      filename,
      options: [{ require: { methodNamePattern: "Handler$" } }],
      errors: [
        {
          messageId: "missingAlignTag",
          data: { name: "runHandler" },
        },
      ],
    },
  ],
});
