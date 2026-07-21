import { splitAudiences } from "../audiences.js";

export interface TagScan {
  present: boolean;
  values: string[];
}

/**
 * Collects the values of every `@<tag>` line in a JSDoc comment body.
 * Values are read from the same line as the tag only.
 */
export function collectTagValues(commentValue: string, tag: string): TagScan {
  const tagValues = commentValue
    .split("\n")
    .map((rawLine) => rawLine.replace(/^\s*\*+\s?/, "").trim())
    .filter((line) => line.startsWith(`@${tag}`))
    .map((line) => line.slice(tag.length + 1))
    // Reject prefix matches like `@forbid` when the tag is `for`.
    .filter((rest) => rest === "" || /^[\s,]/.test(rest));

  return {
    present: tagValues.length > 0,
    values: tagValues.flatMap((rest) => splitAudiences(rest)),
  };
}
