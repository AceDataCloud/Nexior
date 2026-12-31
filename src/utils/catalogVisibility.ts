// Do not let stale site banners restore public discovery of an unlisted service.
export function linksToUnlistedService(href?: string | null): boolean {
  if (!href) return false;
  try {
    const current = typeof window === 'undefined' ? 'https://studio.acedata.cloud' : window.location.origin;
    const url = new URL(href, current);
    if (url.origin !== current && !/^(studio|platform|docs)\.acedata\.cloud$/i.test(url.hostname)) return false;
    return /^\/(?:(?:services|documents|mcp)\/)?(?:hailuo|luma|producer|tripo|pika|pixverse|sora|qrart|riffusion|headshots|udio|chatdoc|kickart|digital-?human)(?:[/-]|$)/i.test(
      url.pathname
    );
  } catch {
    return false;
  }
}
