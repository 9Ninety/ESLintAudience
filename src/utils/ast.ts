import { AST_NODE_TYPES, type TSESTree } from "@typescript-eslint/utils";

function isTSESTreeNode(value: unknown): value is TSESTree.Node {
  return typeof value === "object" && value !== null && "type" in value;
}

/**
 * Rules are typed against ESLint's `Rule.RuleModule`, so visitor callbacks
 * receive their node as `unknown`. These guards recover the TSESTree type that
 * the TypeScript parser produces at runtime.
 */
export function isTSESTreeProgram(node: unknown): node is TSESTree.Program {
  return isTSESTreeNode(node) && node.type === AST_NODE_TYPES.Program;
}

export function isTSESTreeImportDeclaration(
  node: unknown,
): node is TSESTree.ImportDeclaration {
  return isTSESTreeNode(node) && node.type === AST_NODE_TYPES.ImportDeclaration;
}

export function isTSESTreeMemberExpression(
  node: unknown,
): node is TSESTree.MemberExpression {
  return isTSESTreeNode(node) && node.type === AST_NODE_TYPES.MemberExpression;
}

export function isTSESTreeMethodDefinition(
  node: unknown,
): node is TSESTree.MethodDefinition {
  return isTSESTreeNode(node) && node.type === AST_NODE_TYPES.MethodDefinition;
}
