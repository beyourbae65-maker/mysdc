export type SubdomainPortal = 'daftar' | 'cek' | 'tv' | 'app';

export type SubdomainRole = 'app' | 'kasir' | 'daftar' | 'cek' | 'tv' | 'local';

const KNOWN_SUBDOMAIN_PREFIXES = [
  'app.',
  'kasir.',
  'billing.',
  'daftar.',
  'kios.',
  'antrean.',
  'cek.',
  'status.',
  'tv.',
  'display.',
];

export function getSubdomainRole(hostnameInput?: string): SubdomainRole {
  const hostname = (
    hostnameInput ?? (typeof window !== 'undefined' ? window.location.hostname : '')
  )
    .toLowerCase()
    .trim();
  if (!hostname) return 'local';
  if (hostname.startsWith('tv.') || hostname.startsWith('display.')) return 'tv';
  if (
    hostname.startsWith('daftar.') ||
    hostname.startsWith('kios.') ||
    hostname.startsWith('antrean.')
  ) {
    return 'daftar';
  }
  if (hostname.startsWith('cek.') || hostname.startsWith('status.')) return 'cek';
  if (hostname.startsWith('kasir.') || hostname.startsWith('billing.')) return 'kasir';
  if (hostname.startsWith('app.')) return 'app';
  return 'local';
}

export function extractBaseClinicDomain(hostnameInput?: string): string | null {
  const hostname = (
    hostnameInput ?? (typeof window !== 'undefined' ? window.location.hostname : '')
  )
    .toLowerCase()
    .trim();

  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.run.app') ||
    /^\d+\.\d+\.\d+\.\d+$/.test(hostname)
  ) {
    return null;
  }

  for (const prefix of KNOWN_SUBDOMAIN_PREFIXES) {
    if (hostname.startsWith(prefix)) {
      return hostname.slice(prefix.length);
    }
  }

  if (hostname.includes('.')) {
    return hostname;
  }
  return null;
}

export function getPortalLink(
  portal: SubdomainPortal,
  queryString = ''
): {
  href: string;
  displayHost: string;
  isExternalSubdomain: boolean;
} {
  const baseDomain = extractBaseClinicDomain();
  const cleanQuery = queryString
    ? queryString.startsWith('?')
      ? queryString
      : `?${queryString}`
    : '';

  if (baseDomain) {
    const subdomainHost = `${portal}.${baseDomain}`;
    return {
      href: `https://${subdomainHost}/${cleanQuery}`.replace(/\/$/, cleanQuery ? '/' : ''),
      displayHost: subdomainHost,
      isExternalSubdomain: true,
    };
  }

  const fallbackPath = portal === 'app' ? '/' : `/${portal}`;
  return {
    href: `${fallbackPath}${cleanQuery}`,
    displayHost: fallbackPath,
    isExternalSubdomain: false,
  };
}
