export function getPublicSiteUrl(requestUrl?: string): string {
  const configured =
    typeof process !== 'undefined'
      ? process.env?.OFFICIAL_SITE_URL?.trim() ||
        process.env?.SITE_URL?.trim() ||
        process.env?.APP_URL?.trim()
      : undefined;

  if (configured && configured !== 'MY_APP_URL') {
    return configured.replace(/\/+$/, '');
  }

  if (requestUrl) {
    try {
      const parsed = new URL(requestUrl);
      return parsed.origin;
    } catch {
      // Fallback aman
    }
  }

  return 'http://localhost:3000';
}

export function getSalesSiteUrl(requestUrl?: string): string {
  const configured =
    typeof process !== 'undefined'
      ? process.env?.SALES_SITE_URL?.trim()
      : undefined;
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  return `${getPublicSiteUrl(requestUrl)}/sales`;
}

export function getAdminSiteUrl(requestUrl?: string): string {
  const configured =
    typeof process !== 'undefined'
      ? process.env?.ADMIN_SITE_URL?.trim()
      : undefined;
  if (configured) {
    if (configured.startsWith('http://') || configured.startsWith('https://')) {
      return configured.replace(/\/+$/, '');
    }
    return `https://${configured.replace(/\/+$/, '')}`;
  }
  return `${getPublicSiteUrl(requestUrl)}/admin`;
}
