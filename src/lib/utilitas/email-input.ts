export const EMAIL_QUICK_DOMAINS = ['gmail.com'] as const;

export interface EmailDomainSuggestion {
  domain: string;
  email: string;
  localPart: string;
  domainQuery: string;
}

/**
 * Returns quick email completion suggestions once the user types "@".
 * Example: "budi@" -> [{ domain: "gmail.com", email: "budi@gmail.com", ... }]
 * Example: "budi@gm" -> [{ domain: "gmail.com", email: "budi@gmail.com", ... }]
 * Once the domain matches completely (e.g. "budi@gmail.com"), returns [].
 */
export function getEmailDomainSuggestions(
  rawValue: string,
  domains: readonly string[] = EMAIL_QUICK_DOMAINS,
): EmailDomainSuggestion[] {
  if (!rawValue || /\s/.test(rawValue)) return [];
  const atIndex = rawValue.indexOf('@');
  if (atIndex <= 0) return [];
  // Do not suggest if multiple "@" characters are present.
  if (rawValue.indexOf('@', atIndex + 1) !== -1) return [];

  const localPart = rawValue.slice(0, atIndex);
  const domainQuery = rawValue.slice(atIndex + 1);
  const loweredQuery = domainQuery.toLowerCase();

  const matches: EmailDomainSuggestion[] = [];
  for (const domain of domains) {
    const loweredDomain = domain.toLowerCase();
    if (loweredDomain === loweredQuery) continue;
    if (!loweredQuery || loweredDomain.startsWith(loweredQuery)) {
      matches.push({
        domain,
        email: `${localPart}@${domain}`,
        localPart,
        domainQuery,
      });
    }
  }
  return matches;
}

/**
 * Applies a chosen email domain suggestion after the "@" character.
 */
export function applyEmailDomainSuggestion(
  rawValue: string,
  domain: string,
): string {
  const cleanDomain = domain.trim().replace(/^@+/, '');
  const atIndex = rawValue.indexOf('@');
  if (atIndex <= 0) return rawValue;
  const localPart = rawValue.slice(0, atIndex);
  return `${localPart}@${cleanDomain}`;
}
