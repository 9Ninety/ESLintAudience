import type { Rule, Scope, SourceCode } from "eslint";
import {
  AST_NODE_TYPES,
  type ParserServicesWithTypeInformation,
  type TSESTree,
} from "@typescript-eslint/utils";
import { audiencesFromSymbol } from "../utils/ts-symbols.js";
import {
  isTSESTreeImportDeclaration,
  isTSESTreeMemberExpression,
} from "../utils/ast.js";

// The node ESLint's scope lookup accepts. TSESTree nodes are ESTree supersets,
// so the identifier bridges to this with a checked `as`.
type ScopeAnchor = Parameters<SourceCode["getScope"]>[0];

type Options = {
  allow: string[];
  namePattern: string;
  checkTypeImports?: boolean;
};

export const enforceAudience: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Forbid importing or accessing symbols whose declared audiences do not intersect this file's allowed audiences.",
    },
    messages: {
      forbiddenAudience:
        "'{{ name }}' is for [{{ audiences }}]; this file allows [{{ allow }}].",
    },
    // Array-form schema with `minItems: 1` rejects a bare `error` at config load, so the
    // allowlist must be configured before the rule runs.
    schema: {
      type: "array",
      minItems: 1,
      maxItems: 1,
      items: [
        {
          type: "object",
          properties: {
            allow: {
              type: "array",
              items: { type: "string" },
              minItems: 1,
              uniqueItems: true,
            },
            namePattern: { type: "string" },
            checkTypeImports: { type: "boolean" },
          },
          required: ["allow", "namePattern"],
          additionalProperties: false,
        },
      ],
    },
  },
  create(context) {
    const { allow, namePattern, checkTypeImports = false }: Options =
      context.options[0];

    const nameFilter = new RegExp(namePattern);

    // ESLint types `parserServices` as `any`. The typed binding recovers the
    // shape without a cast. The guard fails loud when the consumer has not
    // enabled type information.
    const parserServices = context.sourceCode.parserServices;

    if (parserServices?.program === undefined) {
      throw new Error("Expect type-aware parser services.");
    }

    const services: ParserServicesWithTypeInformation = parserServices;
    const checker = services.program.getTypeChecker();

    // Resolves an identifier through the scope chain to its binding, and reports
    // whether that binding is a named or default import. A namespace import or a
    // declaration local to this file returns false.
    function isNamedImportBinding(identifier: TSESTree.Identifier): boolean {
      let variable: Scope.Variable | undefined;

      const initial = context.sourceCode.getScope(identifier as ScopeAnchor);

      for (
        let scope: Scope.Scope | null = initial;
        scope !== null;
        scope = scope.upper
      ) {
        variable = scope.set.get(identifier.name);

        if (variable !== undefined) {
          break;
        }
      }

      const definition = variable?.defs[0];

      if (definition === undefined || definition.type !== "ImportBinding") {
        return false;
      }

      return definition.node.type !== "ImportNamespaceSpecifier";
    }

    function checkIdentifier(identifier: TSESTree.Identifier): void {
      const tsIdentifier = services.esTreeNodeToTSNodeMap.get(identifier);
      const symbol = checker.getSymbolAtLocation(tsIdentifier);

      if (symbol === undefined) {
        return;
      }

      const audiences = audiencesFromSymbol(checker, symbol);

      if (audiences === undefined) {
        return;
      }

      if (audiences.some((audience) => allow.includes(audience))) {
        return;
      }

      context.report({
        node: identifier,
        messageId: "forbiddenAudience",
        data: {
          name: identifier.name,
          audiences: audiences.join(", "),
          allow: allow.join(", "),
        },
      });
    }

    return {
      ImportDeclaration(node: unknown) {
        if (!isTSESTreeImportDeclaration(node)) {
          throw new Error("Expect a TSESTree ImportDeclaration AST node.");
        }

        if (node.importKind === "type" && !checkTypeImports) {
          return;
        }

        for (const specifier of node.specifiers) {
          if (specifier.type === AST_NODE_TYPES.ImportNamespaceSpecifier) {
            continue;
          }

          if (
            specifier.type === AST_NODE_TYPES.ImportSpecifier &&
            specifier.importKind === "type" &&
            !checkTypeImports
          ) {
            continue;
          }

          checkIdentifier(specifier.local);
        }
      },
      // Covers enum member access (`SomeEnum.Member`) through a named import,
      // where the @audience tag sits on the accessed member. The enum name (the
      // object) must match `namePattern`, the selector shared with
      // declare-audience, and the object must be an import so a file's own
      // declarations are not checked. Namespace imports, computed access, and
      // type-position access are out of scope.
      MemberExpression(node: unknown) {
        if (!isTSESTreeMemberExpression(node)) {
          throw new Error("Expect a TSESTree MemberExpression AST node.");
        }

        if (
          node.computed ||
          node.property.type !== AST_NODE_TYPES.Identifier ||
          node.object.type !== AST_NODE_TYPES.Identifier
        ) {
          return;
        }

        if (!nameFilter.test(node.object.name)) {
          return;
        }

        if (!isNamedImportBinding(node.object)) {
          return;
        }

        checkIdentifier(node.property);
      },
    };
  },
};
