const DEFAULT_MISSING_TOKENS = [
  "",
  "null",
  "undefined",
];

export function isMissing(
  value: unknown,
  customTokens: string[] = []
): boolean {
  if (value === null || value === undefined) {
    return true;
  }

  if (typeof value !== "string") {
    return false;
  }

  const normalized = value.trim().toLowerCase();

  return [
    ...DEFAULT_MISSING_TOKENS,
    ...customTokens.map((token =>
      token.trim().toLowerCase()
    )),
  ].includes(normalized);
}