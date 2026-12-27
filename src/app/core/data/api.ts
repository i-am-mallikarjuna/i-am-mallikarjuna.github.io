export const THOUGHTS_API_URL =
  'https://script.google.com/macros/s/AKfycbx0Eue1DOaF03gYhCM5BD0AWfj0ihMwN1IkQfUkLAtHThfchJHPLg_1rgxKW3uR8j5kaw/exec';

export interface SiteSettings {
  defaultTheme: string | null;
  /** Playground item paths pinned by the admin; null when the backend doesn't store pins (yet). */
  pinnedPlayground: string[] | null;
}

// text/plain keeps the request "simple", so Apps Script doesn't need a CORS preflight.
export async function postToApi<T>(body: object): Promise<T> {
  const response = await fetch(THOUGHTS_API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Request failed (${response.status})`);
  return response.json();
}

export async function getSiteSettings(): Promise<SiteSettings> {
  const response = await fetch(`${THOUGHTS_API_URL}?action=settings`);
  if (!response.ok) throw new Error(`Request failed (${response.status})`);
  const data = await response.json();
  const pins = data?.pinnedPlayground;
  return {
    defaultTheme: typeof data?.defaultTheme === 'string' ? data.defaultTheme : null,
    pinnedPlayground: Array.isArray(pins) ? pins.filter((p): p is string => typeof p === 'string') : null,
  };
}
