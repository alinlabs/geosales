export type InstallPlatform = 'windows' | 'android' | 'ios';

/**
 * Mendeteksi platform perangkat untuk memilih logo & panduan instalasi aplikasi:
 * - iOS (iPhone/iPad/iPod/iPadOS): 'ios' (logo Apple)
 * - Mobile Android / ponsel lain: 'android' (logo Play Store)
 * - Desktop (Windows/macOS/Linux): 'windows' (logo Windows)
 */
export function detectInstallPlatform(
  userAgent?: string,
  maxTouchPoints?: number,
): InstallPlatform {
  const ua = (
    userAgent ??
    (typeof navigator !== 'undefined' ? navigator.userAgent : '')
  ).toLowerCase();
  const touchPoints =
    maxTouchPoints ??
    (typeof navigator !== 'undefined' &&
    typeof navigator.maxTouchPoints === 'number'
      ? navigator.maxTouchPoints
      : 0);

  const isAppleTouchDevice = /iphone|ipad|ipod/.test(ua);
  const isIPadOS = ua.includes('macintosh') && touchPoints > 1;
  if (isAppleTouchDevice || isIPadOS) {
    return 'ios';
  }

  const isMobile = /android|mobile|phone|blackberry|opera mini|iemobile/.test(ua);
  if (isMobile) {
    return 'android';
  }

  return 'windows';
}

export const INSTALL_PLATFORM_LABELS: Record<InstallPlatform, string> = {
  windows: 'Windows',
  android: 'Play Store',
  ios: 'Apple',
};

export interface PlatformInstallLogoProps {
  platform: InstallPlatform;
  className?: string;
  'aria-hidden'?: boolean | 'true' | 'false';
}

/**
 * Logo platform resmi bergaya vektor ringkas untuk tombol "Instal Aplikasi" di sidebar:
 * - Windows: kisi 4 kotak biru Windows
 * - Android / mobile: segitiga warna Google Play Store
 * - iOS: siluet Apple adaptif warna teks
 */
export function PlatformInstallLogo({
  platform,
  className = 'h-4 w-4 shrink-0',
  'aria-hidden': ariaHidden = true,
}: PlatformInstallLogoProps) {
  if (platform === 'ios') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className={className}
        data-platform-logo="ios"
        aria-hidden={ariaHidden}
      >
        <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
      </svg>
    );
  }

  if (platform === 'android') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className={className}
        data-platform-logo="android"
        aria-hidden={ariaHidden}
      >
        <path d="M3.61 1.814L13.793 12 3.61 22.186a1.48 1.48 0 0 1-.61-1.2V3.014c0-.47.22-.91.61-1.2z" fill="#00A1F1" />
        <path d="M17.24 8.553L13.793 12l3.447 3.447 3.892-2.224c.9-.514.9-1.932 0-2.446L17.24 8.553z" fill="#FFBB00" />
        <path d="M3.61 22.186L13.793 12l3.447 3.447L5.12 22.373a1.52 1.52 0 0 1-1.51-.187z" fill="#F65314" />
        <path d="M3.61 1.814a1.52 1.52 0 0 1 1.51-.187l12.12 6.926L13.793 12 3.61 1.814z" fill="#7CBB00" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      data-platform-logo="windows"
      aria-hidden={ariaHidden}
    >
      <path d="M2 3.5h9.2v8.2H2V3.5z" fill="#0078D4" />
      <path d="M12.8 3.5H22v8.2h-9.2V3.5z" fill="#0078D4" />
      <path d="M2 13.3h9.2v8.2H2v-8.2z" fill="#0078D4" />
      <path d="M12.8 13.3H22v8.2h-9.2v-8.2z" fill="#0078D4" />
    </svg>
  );
}
