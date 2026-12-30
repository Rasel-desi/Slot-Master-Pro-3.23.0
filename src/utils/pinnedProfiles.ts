const PINNED_PROFILES_KEY = 'smp_pinned_profiles_v1';
const PINNED_PROFILES_EVENT = 'smp:pins-changed';

export function loadPinnedProfileIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PINNED_PROFILES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
  } catch {
    return [];
  }
}

export function savePinnedProfileIds(ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    const unique = Array.from(new Set(ids.filter(Boolean)));
    window.localStorage.setItem(PINNED_PROFILES_KEY, JSON.stringify(unique));
    window.dispatchEvent(new Event(PINNED_PROFILES_EVENT));
  } catch {
    // ignore storage quota/privacy errors
  }
}

export function togglePinnedProfileId(profileId: string): string[] {
  const current = loadPinnedProfileIds();
  const next = current.includes(profileId)
    ? current.filter((id) => id !== profileId)
    : [profileId, ...current];
  savePinnedProfileIds(next);
  return next;
}

export function subscribePinnedProfiles(onChange: (ids: string[]) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => onChange(loadPinnedProfileIds());
  window.addEventListener(PINNED_PROFILES_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(PINNED_PROFILES_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}
