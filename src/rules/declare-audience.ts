import type { Rule, SourceCode } from "eslint";
import {
  AST_NODE_TYPES,
  AST_TOKEN_TYPES,
  type TSESTree,
} from "@typescript-eslint/utils";

// The single node ESLint's comment lookup accepts. TSESTree nodes are ESTree
// supersets, so the anchor bridges to this with a checked `as`.
type CommentAnchor = Parameters<SourceCode["getCommentsBefore"]>[0];
import { TAG } from "../audiences.js";
import { collectTagValues } from "../utils/jsdoc.js";
import {
  describe,
  TARGETS,
  type Declared,
  type Target,
} from "../utils/declarations.js";
import { isTSESTreeProgram } from "../utils/ast.js";

type Options = {
  values: string[];
  targets?: Target[];
  namePattern: string;
};

export const declareAudience: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Require exported declarations to declare their audience with an @audience JSDoc tag, using values from a configured vocabulary.",
    },
    messages: {
      missingTag:
        "Exported {{ kind }} '{{ name }}' must declare its audience with an @audience JSDoc tag.",
      emptyTag:
        "The @audience tag on {{ kind }} '{{ name }}' declares no audiences.",
      unknownAudience:
        "Unknown audience '{{ value }}' on {{ kind }} '{{ name }}'. Expected one of: {{ values }}.",
    },
    // Array-form schema with `minItems: 1` rejects a bare `error` at config load, so the
    // vocabulary must be configured before the rule runs.
    schema: {
      type: "array",
      minItems: 1,
      maxItems: 1,
      items: [
        {
          type: "object",
          properties: {
            values: {
              type: "array",
              items: { type: "string" },
              minItems: 1,
              uniqueItems: true,
            },
            targets: {
              type: "array",
              items: { type: "string", enum: [...TARGETS] },
              minItems: 1,
              uniqueItems: true,
            },
            namePattern: { type: "string" },
          },
          required: ["values", "namePattern"],
          additionalProperties: false,
        },
      ],
    },
  },
  create(context) {
    const {
      values: allowedValues,
      targets = ["class"],
      namePattern,
    }: Options = context.options[0];

    const nameFilter = new RegExp(namePattern);
    const sourceCode = context.sourceCode;

    function check(declared: Declared, outermost: TSESTree.Node): void {
      const { kind, name, reportNode } = declared;

      if (!targets.includes(kind)) {
        return;
      }

      if (!nameFilter.test(declared.filterName ?? name)) {
        return;
      }

      // "enum-member" reads as "enum member" in reports.
      const kindLabel = kind.replace("-", " ");

      let commentAnchor: TSESTree.Node = declared.commentAnchor ?? outermost;

      if (declared.commentAnchor === undefined) {
        // A decorator written before the `export` keyword precedes the export
        // declaration's first token, so anchor the comment lookup on whichever
        // token comes first in the source.
        const firstDecorator = declared.decorators[0];

        if (
          firstDecorator !== undefined &&
          firstDecorator.range[0] < outermost.range[0]
        ) {
          commentAnchor = firstDecorator;
        }
      }

      const jsdoc = sourceCode
        .getCommentsBefore(commentAnchor as CommentAnchor)
        .findLast(
          (comment) =>
            comment.type === AST_TOKEN_TYPES.Block &&
            comment.value.startsWith("*"),
        );

      if (jsdoc === undefined) {
        context.report({
          node: reportNode,
          messageId: "missingTag",
          data: { kind: kindLabel, name },
        });
        return;
      }

      const scan = collectTagValues(jsdoc.value, TAG);

      if (!scan.present) {
        context.report({
          node: reportNode,
          messageId: "missingTag",
          data: { kind: kindLabel, name },
        });
        return;
      }

      if (scan.values.length === 0) {
        context.report({
          node: reportNode,
          messageId: "emptyTag",
          data: { kind: kindLabel, name },
        });
        return;
      }

      for (const value of scan.values) {
        if (!allowedValues.includes(value)) {
          context.report({
            node: reportNode,
            messageId: "unknownAudience",
            data: {
              kind: kindLabel,
              name,
              value,
              values: allowedValues.join(", "),
            },
          });
        }
      }
    }

    return {
      Program(node: unknown) {
        if (!isTSESTreeProgram(node)) {
          throw new Error("Expect a TSESTree Program AST node.");
        }

        // Keyed by the exported binding's name. An enum member has no binding of
        // its own, so it groups under its enum's name (`filterName`).
        const locals = new Map<
          string,
          { declared: Declared; anchor: TSESTree.Node }[]
        >();
        const exportedNames = new Set<string>();

        for (const statement of node.body) {
          if (statement.type === AST_NODE_TYPES.ExportDefaultDeclaration) {
            for (const declared of describe(statement.declaration)) {
              check(declared, statement);
            }

            continue;
          }

          if (statement.type === AST_NODE_TYPES.ExportNamedDeclaration) {
            if (statement.declaration != null) {
              for (const declared of describe(statement.declaration)) {
                check(declared, statement);
              }

              continue;
            }

            // `export { X } from "./other"`: the declaration lives in that
            // file, so the tag belongs there too.
            if (statement.source !== null) {
              continue;
            }

            for (const specifier of statement.specifiers) {
              if (specifier.local.type === AST_NODE_TYPES.Identifier) {
                exportedNames.add(specifier.local.name);
              }
            }

            continue;
          }

          for (const declared of describe(statement)) {
            const key = declared.filterName ?? declared.name;
            const entries = locals.get(key) ?? [];

            entries.push({ declared, anchor: statement });
            locals.set(key, entries);
          }
        }

        for (const name of exportedNames) {
          for (const local of locals.get(name) ?? []) {
            check(local.declared, local.anchor);
          }
        }
      },
    };
  },
};
