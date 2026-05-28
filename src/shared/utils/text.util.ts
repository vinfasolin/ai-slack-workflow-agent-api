export function truncateText(value: string, maxLength: number): string {
  const normalizedMaxLength = Math.max(0, Math.floor(maxLength));

  if (normalizedMaxLength === 0) {
    return "";
  }

  if (value.length <= normalizedMaxLength) {
    return value;
  }

  if (normalizedMaxLength <= 3) {
    return value.slice(0, normalizedMaxLength);
  }

  return `${value.slice(0, normalizedMaxLength - 3)}...`;
}

export function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}