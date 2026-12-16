export const SELECTED_WORKS_LIMIT_OPTIONS = [6, 9, 10, 12] as const;

export type SelectedWorksLimitOption = (typeof SELECTED_WORKS_LIMIT_OPTIONS)[number];

export const DEFAULT_SELECTED_WORKS_LIMIT: SelectedWorksLimitOption = 10;

export function isSelectedWorksLimitOption(
  value: number
): value is SelectedWorksLimitOption {
  return (SELECTED_WORKS_LIMIT_OPTIONS as readonly number[]).includes(value);
}

/**
 * Normalizes a persisted or incoming Selected Works limit into one of the
 * supported preset values (6, 9, 10, or 12), defaulting to 10.
 */
export function normalizeSelectedWorksLimit(
  value: unknown
): SelectedWorksLimitOption {
  const num = typeof value === "number" ? value : Number(value);
  if (Number.isInteger(num) && isSelectedWorksLimitOption(num)) {
    return num;
  }
  return DEFAULT_SELECTED_WORKS_LIMIT;
}
