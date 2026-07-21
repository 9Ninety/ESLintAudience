import type { Rule, SourceCode } from "eslint";
import {
  AST_NODE_TYPES,
  type ParserServicesWithTypeInformation,
  type TSESTree,
} from "@typescript-eslint/utils";
import ts from "typescript";
import { ALIGN_TAG } from "../audiences.js";
import { audiencesFromSymbol } from "../utils/ts-symbols.js";
import { isTSESTreeMethodDefinition } from "../utils/ast.js";

// The node ESLint's text lookup accepts. TSESTree nodes are ESTree supersets,
// so the key bridges to this with a checked `as`.
type PrintableNode = Parameters<SourceCode["getText"]>[0];

type Options = {
  require?: {
    decorators?: string[];
    methodNamePattern?: string;
  };
};

interface ResolvedLink {
  link: ts.JSDocLink;
  name: string;
  audiences: string[];
}

export const enforceAudienceAlign: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Verify that the declarations linked by an @audience-align JSDoc tag agree: the first link's audiences must be a subset of every following link's.",
    },
    messages: {
      missingAlignTag:
        "Method '{{ name }}' must carry an @audience-align JSDoc tag linking its exposure to its implementation.",
      needTwoLinks:
        "The @audience-align tag on '{{ name }}' needs at least two {@link} references: the exposure first, then each implementation.",
      unresolvedLink:
        "Cannot resolve '{{ link }}' in the @audience-align tag on '{{ name }}'.",
      untaggedLinkTarget:
        "'{{ link }}' in the @audience-align tag on '{{ name }}' declares no @audience.",
      misaligned:
        "'{{ exposure }}' is for [{{ missing }}], but '{{ target }}' does not serve [{{ missing }}].",
    },
    // Array-form schema with `minItems: 1` rejects a bare `error` at config load, so the
    // anchoring must be an explicit decision before the rule runs.
    schema: {
      type: "array",
      minItems: 1,
      maxItems: 1,
      items: [
        {
          type: "object",
          properties: {
            require: {
              type: "object",
              properties: {
                decorators: {
                  type: "array",
                  items: { type: "string" },
                  minItems: 1,
                  uniqueItems: true,
                },
                methodNamePattern: { type: "string" },
              },
              additionalProperties: false,
            },
          },
          additionalProperties: false,
        },
      ],
    },
  },
  create(context) {
    const { require: anchor }: Options = context.options[0];

    const anchorDecorators = anchor?.decorators ?? [];
    let anchorNameFilter: RegExp | undefined;

    if (anchor?.methodNamePattern !== undefined) {
      anchorNameFilter = new RegExp(anchor.methodNamePattern);
    }

    const parserServices = context.sourceCode.parserServices;

    if (parserServices?.program === undefined) {
      throw new Error("Expect type-aware parser services.");
    }

    const services: ParserServicesWithTypeInformation = parserServices;
    const checker = services.program.getTypeChecker();
    const sourceCode = context.sourceCode;

    function isAnchored(
      node: TSESTree.MethodDefinition,
      name: string,
    ): boolean {
      if (anchorNameFilter !== undefined && anchorNameFilter.test(name)) {
        return true;
      }

      for (const decorator of node.decorators) {
        const expression = decorator.expression;
        let identifier: TSESTree.Identifier | undefined;

        if (expression.type === AST_NODE_TYPES.Identifier) {
          identifier = expression;
        } else if (
          expression.type === AST_NODE_TYPES.CallExpression &&
          expression.callee.type === AST_NODE_TYPES.Identifier
        ) {
          identifier = expression.callee;
        }

        if (
          identifier !== undefined &&
          anchorDecorators.includes(identifier.name)
        ) {
          return true;
        }
      }

      return false;
    }

    function linkLoc(link: ts.JSDocLink, sourceFile: ts.SourceFile) {
      return {
        start: sourceCode.getLocFromIndex(link.getStart(sourceFile)),
        end: sourceCode.getLocFromIndex(link.getEnd()),
      };
    }

    function resolveLink(
      link: ts.JSDocLink,
      sourceFile: ts.SourceFile,
      methodName: string,
    ): ResolvedLink | undefined {
      const linkText =
        link.name === undefined
          ? link.getText(sourceFile)
          : link.name.getText(sourceFile);

      const symbol =
        link.name === undefined
          ? undefined
          : checker.getSymbolAtLocation(link.name);

      if (symbol === undefined) {
        context.report({
          loc: linkLoc(link, sourceFile),
          messageId: "unresolvedLink",
          data: { link: linkText, name: methodName },
        });
        return undefined;
      }

      const audiences = audiencesFromSymbol(checker, symbol);

      if (audiences === undefined) {
        context.report({
          loc: linkLoc(link, sourceFile),
          messageId: "untaggedLinkTarget",
          data: { link: linkText, name: methodName },
        });
        return undefined;
      }

      return { link, name: linkText, audiences };
    }

    function validateTag(
      tag: ts.JSDocTag,
      reportNode: TSESTree.Node,
      methodName: string,
    ): void {
      const sourceFile = tag.getSourceFile();
      const comment = tag.comment;

      // With no {@link} parts the comment is a plain string, hence no links.
      const links =
        comment === undefined || typeof comment === "string"
          ? []
          : comment.filter((part) => ts.isJSDocLink(part));

      if (links.length < 2) {
        context.report({
          node: reportNode,
          messageId: "needTwoLinks",
          data: { name: methodName },
        });
        return;
      }

      const resolved = links.map((link) =>
        resolveLink(link, sourceFile, methodName),
      );

      // The first link is the exposure. Each following link must serve at
      // least everything the exposure serves.
      const exposure = resolved[0];

      if (exposure === undefined) {
        return;
      }

      for (const target of resolved.slice(1)) {
        if (target === undefined) {
          continue;
        }

        const missing = exposure.audiences.filter(
          (audience) => !target.audiences.includes(audience),
        );

        if (missing.length > 0) {
          context.report({
            loc: linkLoc(target.link, sourceFile),
            messageId: "misaligned",
            data: {
              exposure: exposure.name,
              target: target.name,
              missing: missing.join(", "),
            },
          });
        }
      }
    }

    return {
      MethodDefinition(node: unknown) {
        if (!isTSESTreeMethodDefinition(node)) {
          throw new Error("Expect a TSESTree MethodDefinition AST node.");
        }

        const methodName =
          node.key.type === AST_NODE_TYPES.Identifier
            ? node.key.name
            : sourceCode.getText(node.key as PrintableNode);

        const tsNode = services.esTreeNodeToTSNodeMap.get(node);
        const alignTags = ts
          .getJSDocTags(tsNode)
          .filter((tag) => tag.tagName.text === ALIGN_TAG);

        if (alignTags.length === 0) {
          if (isAnchored(node, methodName)) {
            context.report({
              node: node.key,
              messageId: "missingAlignTag",
              data: { name: methodName },
            });
          }

          return;
        }

        for (const tag of alignTags) {
          validateTag(tag, node.key, methodName);
        }
      },
    };
  },
};
