// Browser/PC Device ID + Same-Browser Multi-Tab Guard (1 PC · 1 Browser · 1 Tab default)

const DEVICE_ID_STORAGE_KEY = 'smp_browser_device_id_v1';
const TAB_SESSION_STORAGE_KEY = 'smp_tab_session_id_v1';
const LOCAL_TABS_REGISTRY_KEY = 'smp_active_local_tabs_v1';
const TAB_CHANNEL_NAME = 'smp_tab_session_guard_v1';
const LOCAL_TAB_STALE_MS = 12_000;

function randomHex(len = 16): string {
  const bytes = new Uint8Array(Math.ceil(len / 2));
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, len);
}

export function getOrCreateBrowserDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,128}$/.test(existing)) {
      return existing;
    }
    const created = `dev_${Date.now().toString(36)}_${randomHex(12)}`;
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return `dev_${randomHex(16)}`;
  }
}

export function getOrCreateTabSessionId(): string {
  try {
    const existing = sessionStorage.getItem(TAB_SESSION_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,128}$/.test(existing)) {
      return existing;
    }
    const created = `tab_${Date.now().toString(36)}_${randomHex(10)}`;
    sessionStorage.setItem(TAB_SESSION_STORAGE_KEY, created);
    return created;
  } catch {
    return `tab_${randomHex(14)}`;
  }
}

export function getBrowserDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Browser';
  const ua = navigator.userAgent || '';
  let os = 'Desktop';
  if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad/i.test(ua)) os = 'iOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\//i.test(ua)) browser = 'Opera';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Chrome\//i.test(ua)) browser = 'Chrome';
  else if (/Safari\//i.test(ua)) browser = 'Safari';

  return `${os} · ${browser}`;
}

interface LocalTabEntry {
  tabId: string;
  uid: string;
  startedAt: number;
  lastSeenMs: number;
}

function readLocalTabs(): LocalTabEntry[] {
  try {
    const raw = localStorage.getItem(LOCAL_TABS_REGISTRY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LocalTabEntry[];
    if (!Array.isArray(parsed)) return [];
    const cutoff = Date.now() - LOCAL_TAB_STALE_MS;
    return parsed.filter((t) => t && t.tabId && t.lastSeenMs >= cutoff);
  } catch {
    return [];
  }
}

function writeLocalTabs(entries: LocalTabEntry[]): void {
  try {
    localStorage.setItem(LOCAL_TABS_REGISTRY_KEY, JSON.stringify(entries));
  } catch {
    // ignore storage errors
  }
}

export interface LocalTabGuardHandle {
  claimTakeover: () => void;
  cleanup: () => void;
}

/**
 * Real-time same-browser tab guard:
 * Immediately detects when the same user opens more tabs than `maxTabs` in the same browser.
 */
export function startLocalTabGuard(opts: {
  uid: string;
  tabId: string;
  maxTabs: number;
  onConflictChange: (blocked: boolean, activeCount: number) => void;
}): LocalTabGuardHandle {
  const {uid, tabId, maxTabs, onConflictChange} = opts;
  const startedAt = Date.now();
  let takenOverByOther = false;
  let channel: BroadcastChannel | null = null;

  const evaluate = (heartbeat = true) => {
    const now = Date.now();
    let list = readLocalTabs();
    const existingIdx = list.findIndex((t) => t.tabId === tabId);
    if (heartbeat && !takenOverByOther) {
      if (existingIdx >= 0) {
        list[existingIdx] = {...list[existingIdx], uid, lastSeenMs: now};
      } else {
        list.push({tabId, uid, startedAt, lastSeenMs: now});
      }
      writeLocalTabs(list);
    }

    const userTabs = list
      .filter((t) => t.uid === uid)
      .sort((a, b) => a.startedAt - b.startedAt || a.tabId.localeCompare(b.tabId));
    const myRank = userTabs.findIndex((t) => t.tabId === tabId);

    if (takenOverByOther) {
      onConflictChange(true, Math.max(userTabs.length, 1));
      return;
    }

    if (myRank >= maxTabs) {
      onConflictChange(true, userTabs.length);
    } else {
      onConflictChange(false, userTabs.length);
    }
  };

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(TAB_CHANNEL_NAME);
      channel.onmessage = (ev: MessageEvent) => {
        const msg = ev.data as {type?: string; uid?: string; tabId?: string} | null;
        if (!msg || msg.uid !== uid || msg.tabId === tabId) return;
        if (msg.type === 'TAKEOVER') {
          takenOverByOther = true;
          const remaining = readLocalTabs().filter((t) => t.tabId !== tabId);
          writeLocalTabs(remaining);
          onConflictChange(true, Math.max(remaining.filter((t) => t.uid === uid).length, 1));
        } else if (msg.type === 'PING' || msg.type === 'LEAVE') {
          evaluate(true);
        }
      };
    }
  } catch {
    channel = null;
  }

  const onStorage = (e: StorageEvent) => {
    if (e.key === LOCAL_TABS_REGISTRY_KEY) {
      evaluate(false);
    }
  };
  window.addEventListener('storage', onStorage);

  evaluate(true);
  try {
    channel?.postMessage({type: 'PING', uid, tabId});
  } catch {
    // ignore
  }

  const intervalId = window.setInterval(() => {
    if (typeof document !== 'undefined' && document.hidden) return;
    evaluate(true);
  }, 5000);

  const claimTakeover = () => {
    takenOverByOther = false;
    const now = Date.now();
    const others = readLocalTabs().filter((t) => t.uid !== uid);
    others.push({tabId, uid, startedAt: now - 1000, lastSeenMs: now});
    writeLocalTabs(others);
    try {
      channel?.postMessage({type: 'TAKEOVER', uid, tabId});
    } catch {
      // ignore
    }
    onConflictChange(false, 1);
  };

  const cleanup = () => {
    window.clearInterval(intervalId);
    window.removeEventListener('storage', onStorage);
    const remaining = readLocalTabs().filter((t) => t.tabId !== tabId);
    writeLocalTabs(remaining);
    try {
      channel?.postMessage({type: 'LEAVE', uid, tabId});
      channel?.close();
    } catch {
      // ignore
    }
  };

  return {claimTakeover, cleanup};
}
