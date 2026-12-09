const MAX_REDIRECT_HOPS = 4;

export function isDisallowedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !lower ||
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower === '::1' ||
    lower === '::' ||
    lower.startsWith('fe80:') ||
    lower.startsWith('fc') ||
    lower.startsWith('fd')
  ) {
    return true;
  }

  // Handle IPv4-mapped IPv6 like ::ffff:127.0.0.1
  const mappedV4 = /^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/.exec(lower);
  const v4Candidate = mappedV4 ? mappedV4[1] : lower;

  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(v4Candidate);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224
    ) {
      return true;
    }
  }

  return false;
}

export function validateExternalHttpUrl(raw: string | null | undefined): URL | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (isDisallowedHost(parsed.hostname)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function safeFetchWithRedirectGuard(
  initialUrl: URL,
  init: Omit<RequestInit, 'redirect'>
): Promise<Response> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop += 1) {
    if (isDisallowedHost(currentUrl.hostname)) {
      throw new Error('Blocked disallowed redirect target.');
    }

    const response = await fetch(currentUrl.toString(), {
      ...init,
      redirect: 'manual',
    });

    if (
      response.status >= 300 &&
      response.status < 400 &&
      response.headers.has('location')
    ) {
      const location = response.headers.get('location') || '';
      const resolved = new URL(location, currentUrl);
      if (
        (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') ||
        isDisallowedHost(resolved.hostname)
      ) {
        throw new Error('Blocked unsafe redirect destination.');
      }
      currentUrl = resolved;
      continue;
    }

    return response;
  }

  throw new Error('Too many redirects.');
}
