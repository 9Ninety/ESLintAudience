import ts from "typescript";
import { TAG, splitAudiences } from "../audiences.js";

/**
 * Walks an alias chain to its underlying symbol.
 *
 * A merged alias needs more than one hop: single-hop resolution stops at an
 * intermediate re-export and lets a forbidden import slip through.
 */
export function resolveAliasChain(
  checker: ts.TypeChecker,
  symbol: ts.Symbol,
): ts.Symbol {
  let current = symbol;

  while ((current.flags & ts.SymbolFlags.Alias) !== 0) {
    const next = checker.getAliasedSymbol(current);

    if (next === current) {
      break;
    }

    current = next;
  }

  return current;
}

/**
 * Reads a symbol's declared audiences from its @audience JSDoc tags.
 *
 * Returns undefined when the symbol carries no @audience tag at all, which
 * callers separate from a tag that is present but lists no values.
 */
export function audiencesFromSymbol(
  checker: ts.TypeChecker,
  symbol: ts.Symbol,
): string[] | undefined {
  const resolved = resolveAliasChain(checker, symbol);
  const tagEntries = resolved
    .getJsDocTags(checker)
    .filter((entry) => entry.name === TAG);

  if (tagEntries.length === 0) {
    return undefined;
  }

  return tagEntries.flatMap((entry) =>
    splitAudiences((entry.text ?? []).map((part) => part.text).join(" ")),
  );
}
