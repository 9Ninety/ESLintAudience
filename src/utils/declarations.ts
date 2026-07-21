import { AST_NODE_TYPES, TSESTree } from "@typescript-eslint/utils";

export const TARGETS = [
  "class",
  "function",
  "variable",
  "interface",
  "type",
  "enum",
  "enum-member",
] as const;

export type Target = (typeof TARGETS)[number];

export interface Declared {
  kind: Target;
  name: string;
  reportNode: TSESTree.Node;
  decorators: readonly TSESTree.Decorator[];
  /**
   * Name tested against `namePattern`, and the key for grouping a declaration
   * under its exported binding. Defaults to `name`. An enum member uses its
   * enum's name for both.
   */
  filterName?: string;
  /**
   * Node whose preceding comments hold the JSDoc.
   * Defaults to the outermost statement.
   */
  commentAnchor?: TSESTree.Node;
}

/**
 * Maps a declaration statement to the names it introduces.
 *
 * A destructuring pattern such as `const { a } = obj` yields nothing:
 * there is no one declaration for a tag to describe.
 */
export function describe(node: TSESTree.Node): Declared[] {
  switch (node.type) {
    case AST_NODE_TYPES.ClassDeclaration:
      return [
        {
          kind: "class",
          name: node.id?.name ?? "default",
          reportNode: node.id ?? node,
          decorators: node.decorators,
        },
      ];

    case AST_NODE_TYPES.FunctionDeclaration:
      return [
        {
          kind: "function",
          name: node.id?.name ?? "default",
          reportNode: node.id ?? node,
          decorators: [],
        },
      ];

    case AST_NODE_TYPES.VariableDeclaration: {
      const declared: Declared[] = [];

      for (const declarator of node.declarations) {
        if (declarator.id.type !== AST_NODE_TYPES.Identifier) {
          continue;
        }

        declared.push({
          kind: "variable",
          name: declarator.id.name,
          reportNode: declarator.id,
          decorators: [],
        });
      }

      return declared;
    }

    case AST_NODE_TYPES.TSInterfaceDeclaration:
      return [
        {
          kind: "interface",
          name: node.id.name,
          reportNode: node.id,
          decorators: [],
        },
      ];

    case AST_NODE_TYPES.TSTypeAliasDeclaration:
      return [
        {
          kind: "type",
          name: node.id.name,
          reportNode: node.id,
          decorators: [],
        },
      ];

    case AST_NODE_TYPES.TSEnumDeclaration: {
      const declared: Declared[] = [
        {
          kind: "enum",
          name: node.id.name,
          reportNode: node.id,
          decorators: [],
        },
      ];

      for (const member of node.body.members) {
        const memberName =
          member.id.type === AST_NODE_TYPES.Identifier
            ? member.id.name
            : String(member.id.value);

        declared.push({
          kind: "enum-member",
          name: `${node.id.name}.${memberName}`,
          reportNode: member.id,
          decorators: [],
          filterName: node.id.name,
          commentAnchor: member,
        });
      }

      return declared;
    }

    default:
      return [];
  }
}
