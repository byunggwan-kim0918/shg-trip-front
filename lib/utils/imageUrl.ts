/** 브라우저에서 직접 여는 사진에 인증정보와 혼합 콘텐츠를 허용하지 않는다. */
export function proxyImageUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.protocol === 'http:') u.protocol = 'https:';
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
    const host = u.hostname.replace(/[.]$/, '');
    if (!host.includes('.') || /(?:^|[.])(?:local|localhost|internal)$|^[0-9.]+$/.test(host)) return null;
    u.hash = '';
    return u.href;
  } catch {
    return null;
  }
}
