// A notification response's data, whichever way it arrived.

interface ResponseLike {
  notification?: { request?: { content?: { data?: unknown; dataString?: unknown } } };
}

/**
 * Listeners in the app get `content.data`. The background task (app closed or in the
 * background) gets the raw native payload, where the data is a JSON string in
 * `content.dataString`.
 */
export function notificationData(r: ResponseLike): Record<string, unknown> {
  const content = r.notification?.request?.content;
  const data = content?.data;
  if (data && typeof data === 'object' && Object.keys(data).length) return data as Record<string, unknown>;
  if (typeof content?.dataString === 'string') {
    try {
      const parsed = JSON.parse(content.dataString) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
    } catch {}
  }
  return {};
}

/** "Cooked, walked 2 km\ntemple" → ["Cooked", "walked 2 km", "temple"] (at most 10, each up to 300 characters). */
export function splitLogText(text: string): string[] {
  return text
    .split(/[,\n;]+/)
    .map((t) => t.trim().replace(/\s+/g, ' ').slice(0, 300))
    .filter(Boolean)
    .slice(0, 10);
}
