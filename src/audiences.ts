export const TAG = "audience";

export const ALIGN_TAG = "audience-align";

/**
 * Splits a tag's text into audience values. Accepts comma and/or
 * whitespace separated lists, e.g. "corporate, self-service" or "corporate self-service".
 */
export function splitAudiences(text: string): string[] {
  return text.split(/[,\s]+/).filter((value) => value.length > 0);
}
