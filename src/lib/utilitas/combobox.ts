export interface ComboboxOption {
  value: string;
  label: string;
}

export function filterComboboxOptions(
  options: readonly ComboboxOption[],
  query: string,
): ComboboxOption[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return [...options];
  }
  return options.filter(
    (opt) =>
      opt.label.toLowerCase().includes(normalized) ||
      opt.value.toLowerCase().includes(normalized),
  );
}

export function findComboboxOptionByValue(
  options: readonly ComboboxOption[],
  value: string | undefined,
): ComboboxOption | undefined {
  if (value === undefined) return undefined;
  return options.find((opt) => opt.value === value);
}

export function resolveComboboxHighlightIndex(
  currentIndex: number,
  total: number,
  direction: 'next' | 'prev' | 'first' | 'last',
): number {
  if (total <= 0) return -1;
  if (direction === 'first') return 0;
  if (direction === 'last') return total - 1;
  if (direction === 'next') {
    if (currentIndex < 0 || currentIndex >= total - 1) return 0;
    return currentIndex + 1;
  }
  if (currentIndex <= 0) return total - 1;
  return currentIndex - 1;
}
