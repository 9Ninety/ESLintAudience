import { RuleTester } from "eslint";
import tsParser from "@typescript-eslint/parser";
import * as vitest from "vitest";
import { declareAudience } from "../src/rules/declare-audience.js";

RuleTester.it = vitest.it;
RuleTester.itOnly = vitest.it.only;
RuleTester.describe = vitest.describe;

const ruleTester = new RuleTester({
  languageOptions: {
    parser: tsParser,
  },
});

const options = {
  values: ["corporate", "self-service", "public", "batch", "any-user"],
  namePattern: ".",
};

ruleTester.run("declare-audience", declareAudience, {
  valid: [
    {
      name: "tagged exported class",
      code: `
        /**
         * Does corporate things.
         *
         * @audience corporate
         */
        export class CorporateUseCase {}
      `,
      options: [options],
    },
    {
      name: "multiple audiences, comma separated",
      code: `
        /** @audience corporate, self-service */
        export class SharedUseCase {}
      `,
      options: [options],
    },
    {
      name: "multiple audiences, whitespace separated",
      code: `
        /** @audience corporate self-service */
        export class SharedUseCase {}
      `,
      options: [options],
    },
    {
      name: "non-exported class is ignored",
      code: `class InternalHelper {}`,
      options: [options],
    },
    {
      name: "exported interface is ignored",
      code: `export interface CreateThingInput { id: string; }`,
      options: [options],
    },
    {
      name: "exported const is ignored",
      code: `export const THING = 1;`,
      options: [options],
    },
    {
      name: "namePattern skips non-matching declarations",
      code: `export class SomeDto {}`,
      options: [{ ...options, namePattern: "UseCase$" }],
    },
    {
      name: "namePattern matches and tag present",
      code: `
        /** @audience self-service */
        export class ListThingsUseCase {}
      `,
      options: [{ ...options, namePattern: "UseCase$" }],
    },
    {
      name: "non-class targets are tagged",
      code: `
        /** @audience corporate */
        export function createThing() {}

        /** @audience corporate */
        export const THING = 1;
      `,
      options: [{ ...options, targets: ["function", "variable"] }],
    },
    {
      name: "destructured export has no single name to tag",
      code: `
        declare const source: { a: number };

        export const { a } = source;
      `,
      options: [{ ...options, targets: ["variable"] }],
    },
    {
      name: "tagged default export",
      code: `
        /** @audience public */
        export default class PublicUseCase {}
      `,
      options: [options],
    },
    {
      name: "tagged class exported via export specifier",
      code: `
        /** @audience corporate */
        class CorporateUseCase {}

        export { CorporateUseCase };
      `,
      options: [options],
    },
    {
      name: "tagged class with decorator",
      code: `
        declare const Injectable: () => ClassDecorator;

        /** @audience corporate */
        @Injectable()
        export class CorporateUseCase {}
      `,
      options: [options],
    },
    {
      name: "fully tagged enum members",
      code: `
        export enum FooBar {
          /** @audience corporate */
          Alpha,

          /** @audience batch */
          Gamma,
        }
      `,
      options: [{ ...options, targets: ["enum-member"] }],
    },
    {
      name: "namePattern excludes the enum from member checks",
      code: `export enum Weekday { Monday, Tuesday }`,
      options: [
        { ...options, targets: ["enum-member"], namePattern: "Bar$" },
      ],
    },
    {
      name: "enum target does not require member tags",
      code: `
        /** @audience corporate */
        export enum FooBar {
          Alpha,
        }
      `,
      options: [{ ...options, targets: ["enum"] }],
    },
    {
      name: "tagged members of an enum exported via export specifier",
      code: `
        enum FooBar {
          /** @audience corporate */
          Alpha,
        }

        export { FooBar };
      `,
      options: [{ ...options, targets: ["enum-member"] }],
    },
  ],
  invalid: [
    {
      name: "missing tag",
      code: `export class UntaggedUseCase {}`,
      options: [options],
      errors: [
        {
          messageId: "missingTag",
          data: { kind: "class", name: "UntaggedUseCase" },
        },
      ],
    },
    {
      name: "JSDoc present but no tag",
      code: `
        /** Just a description. */
        export class UntaggedUseCase {}
      `,
      options: [options],
      errors: [{ messageId: "missingTag" }],
    },
    {
      name: "line comment does not count as JSDoc",
      code: `
        // @audience corporate
        export class UntaggedUseCase {}
      `,
      options: [options],
      errors: [{ messageId: "missingTag" }],
    },
    {
      name: "unknown audience value (typo)",
      code: `
        /** @audience stff */
        export class TypoUseCase {}
      `,
      options: [options],
      errors: [
        {
          messageId: "unknownAudience",
          data: {
            kind: "class",
            name: "TypoUseCase",
            value: "stff",
            values: options.values.join(", "),
          },
        },
      ],
    },
    {
      name: "one known and one unknown audience",
      code: `
        /** @audience corporate, stff */
        export class TypoUseCase {}
      `,
      options: [options],
      errors: [{ messageId: "unknownAudience" }],
    },
    {
      name: "tag with no values",
      code: `
        /** @audience */
        export class EmptyTagUseCase {}
      `,
      options: [options],
      errors: [{ messageId: "emptyTag" }],
    },
    {
      name: "prefix tag does not satisfy the rule",
      code: `
        /** @audiences corporate */
        export class PrefixUseCase {}
      `,
      options: [options],
      errors: [{ messageId: "missingTag" }],
    },
    {
      name: "missing tag on default export",
      code: `export default class UntaggedUseCase {}`,
      options: [options],
      errors: [{ messageId: "missingTag" }],
    },
    {
      name: "missing tag on class exported via export specifier",
      code: `
        class UntaggedUseCase {}

        export { UntaggedUseCase };
      `,
      options: [options],
      errors: [{ messageId: "missingTag" }],
    },
    {
      name: "namePattern matches and tag missing",
      code: `export class ListThingsUseCase {}`,
      options: [{ ...options, namePattern: "UseCase$" }],
      errors: [{ messageId: "missingTag" }],
    },
    {
      name: "untagged function, and one name per declarator",
      code: `
        export function createThing() {}
        export const FIRST = 1, SECOND = 2;
      `,
      options: [{ ...options, targets: ["function", "variable"] }],
      errors: [
        {
          messageId: "missingTag",
          data: { kind: "function", name: "createThing" },
        },
        { messageId: "missingTag", data: { kind: "variable", name: "FIRST" } },
        { messageId: "missingTag", data: { kind: "variable", name: "SECOND" } },
      ],
    },
    {
      name: "enum member missing tag",
      code: `
        export enum FooBar {
          /** @audience corporate */
          Alpha,

          Delta,
        }
      `,
      options: [{ ...options, targets: ["enum-member"] }],
      errors: [
        {
          messageId: "missingTag",
          data: { kind: "enum member", name: "FooBar.Delta" },
        },
      ],
    },
    {
      name: "enum member with empty tag",
      code: `
        export enum FooBar {
          /** @audience */
          Alpha,
        }
      `,
      options: [{ ...options, targets: ["enum-member"] }],
      errors: [
        {
          messageId: "emptyTag",
          data: {
            kind: "enum member",
            name: "FooBar.Alpha",
          },
        },
      ],
    },
    {
      name: "enum member with unknown audience value",
      code: `
        export enum FooBar {
          /** @audience stff */
          Alpha,
        }
      `,
      options: [{ ...options, targets: ["enum-member"] }],
      errors: [
        {
          messageId: "unknownAudience",
          data: {
            kind: "enum member",
            name: "FooBar.Alpha",
            value: "stff",
            values: options.values.join(", "),
          },
        },
      ],
    },
  ],
});
