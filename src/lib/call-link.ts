/** The in-app path when a meeting link points at an Edurack call room, otherwise null. */
export function edurackCallPath(link: string | null | undefined): string | null {
  if (!link) return null;
  try {
    const url = new URL(link, "https://www.edurack.in");
    const ours =
      /^(www\.)?edurack\.in$/.test(url.hostname) || (typeof window !== "undefined" && url.host === window.location.host);
    return ours && /^\/call\/[A-Za-z0-9_-]{16,64}$/.test(url.pathname) ? url.pathname : null;
  } catch {
    return null;
  }
}
