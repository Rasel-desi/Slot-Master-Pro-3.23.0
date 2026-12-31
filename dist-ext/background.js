const DEFAULT_RELAY_BASE_URL = 'https://ais-dev-2dbncrn7wj7ufgxnr5pyhz-984495279464.asia-southeast1.run.app';
const FAST_POLL_MS = 1100;
const TURBO_POLL_MS = 650;
let currentPollMs = FAST_POLL_MS;
let fastPollTimer = null;
let isPollingNow = false;

const PAYMENT_GATEWAY_DOMAINS = [
  'payment.ivacbd.com',
  'bka.sh',
  'bkash.com',
  'mynagad.com',
  'nagad.com.bd',
  'sslcommerz.com',
  'shurjopay.com',
  'shurjopay.com.bd',
  'aamarpay.com',
  'portwallet.com',
  'upaybd.com',
  'dutchbanglabank.com',
];

function parseHttpHostname(url) {
  if (!url || typeof url !== 'string') return '';
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return String(parsed.hostname || '').toLowerCase();
  } catch (_e) {
    return '';
  }
}

function isAppointmentUrl(url) {
  return parseHttpHostname(url) === 'appointment.ivacbd.com';
}

function isPaymentGatewayUrl(url) {
  const host = parseHttpHostname(url);
  if (!host) return false;
  return PAYMENT_GATEWAY_DOMAINS.some((d) => host === d || host.endsWith('.' + d));
}

function isPortalUrl(url) {
  return isAppointmentUrl(url) || isPaymentGatewayUrl(url);
}

function isInjectableUrl(url) {
  return isPortalUrl(url);
}

let lastNotifSig = '';
let lastNotifAt = 0;

async function safeNotify(title, message, priority, notifId, autoClearMs) {
  try {
    const s = await chrome.storage.local.get(['notifEnabled']);
    if (s.notifEnabled === false) return;
    const cleanTitle = String(title || 'Slot Master Pro 3.26.12');
    const cleanMsg = String(message || '');
    const sig = `${cleanTitle}|${cleanMsg}`;
    const now = Date.now();
    if (sig === lastNotifSig && now - lastNotifAt < 15000) return;
    lastNotifSig = sig;
    lastNotifAt = now;

    const idToUse = notifId ? String(notifId) : `smp-${now}`;
    const opts = {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon-128.png'),
      title: cleanTitle,
      message: cleanMsg,
      priority: priority || 1,
      silent: false,
    };
    chrome.notifications.create(idToUse, opts, (createdId) => {
      void chrome.runtime.lastError;
      const clearDelay = typeof autoClearMs === 'number' ? autoClearMs : 4500;
      if (createdId && clearDelay > 0) {
        setTimeout(() => {
          try {
            chrome.notifications.clear(createdId, () => {
              void chrome.runtime.lastError;
            });
          } catch (_e2) {}
        }, clearDelay);
      }
    });
  } catch (_e) {}
}

function updateBadge(state) {
  try {
    if (state === 'off') {
      chrome.action.setBadgeText({ text: 'OFF' });
      chrome.action.setBadgeBackgroundColor({ color: '#e11d48' });
    } else if (state === 'running') {
      chrome.action.setBadgeText({ text: 'RUN' });
      chrome.action.setBadgeBackgroundColor({ color: '#10b981' });
    } else if (state === 'paused') {
      chrome.action.setBadgeText({ text: 'PAU' });
      chrome.action.setBadgeBackgroundColor({ color: '#f59e0b' });
    } else if (state === 'otp') {
      chrome.action.setBadgeText({ text: 'OTP' });
      chrome.action.setBadgeBackgroundColor({ color: '#06b6d4' });
    } else if (state === 'hit') {
      chrome.action.setBadgeText({ text: 'HIT' });
      chrome.action.setBadgeBackgroundColor({ color: '#16a34a' });
    } else if (state === 'open') {
      chrome.action.setBadgeText({ text: 'OPEN' });
      chrome.action.setBadgeBackgroundColor({ color: '#059669' });
    } else if (state === 'pay') {
      chrome.action.setBadgeText({ text: 'PAY' });
      chrome.action.setBadgeBackgroundColor({ color: '#10b981' });
    } else if (state === 'paid') {
      chrome.action.setBadgeText({ text: 'PAID' });
      chrome.action.setBadgeBackgroundColor({ color: '#16a34a' });
    } else {
      chrome.action.setBadgeText({ text: '' });
    }
  } catch (_e) {}
}

const notifActionTargets = new Map();
const notifiedPayLinkUrls = new Set();
const capturedSlipRefs = new Set();

function isSafeHttpsUrlBg(raw) {
  try {
    const u = new URL(String(raw || ''));
    return u.protocol === 'https:' ? u.toString() : '';
  } catch (_e) {
    return '';
  }
}

try {
  if (chrome.notifications && chrome.notifications.onClicked) {
    chrome.notifications.onClicked.addListener((notifId) => {
      const target = notifActionTargets.get(notifId);
      if (!target) return;
      notifActionTargets.delete(notifId);
      chrome.notifications.clear(notifId, () => { void chrome.runtime.lastError; });
      if (target.tabId) {
        chrome.tabs.update(Number(target.tabId), { active: true }, (tab) => {
          if (chrome.runtime.lastError || !tab) {
            if (target.url) chrome.tabs.create({ url: target.url, active: true });
            return;
          }
          if (tab.windowId) {
            chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
          }
        });
      } else if (target.url) {
        chrome.tabs.create({ url: target.url, active: true });
      }
    });
  }
} catch (_e) {}

async function syncLiveAutomationRules(preferredOrigin) {
  try {
    const cfg = await getRelayConfig();
    const relayBase = (cfg.relayBaseUrl || DEFAULT_RELAY_BASE_URL).replace(/\/+$/, '');
    const candidates = [];
    const pushBase = (u) => {
      const c = String(u || '').trim().replace(/\/+$/, '');
      if (c && /^https?:\/\//i.test(c) && !candidates.includes(c)) candidates.push(c);
    };
    if (preferredOrigin) pushBase(preferredOrigin);
    if (relayBase.includes('ais-pre-')) pushBase(relayBase.replace('ais-pre-', 'ais-dev-'));
    pushBase(relayBase);
    if (relayBase.includes('ais-dev-')) pushBase(relayBase.replace('ais-dev-', 'ais-pre-'));

    let bestData = null;
    for (const base of candidates) {
      try {
        const resp = await fetch(`${base}/api/extension/live-rules?t=${Date.now()}`, {
          method: 'GET',
          cache: 'no-store',
          credentials: 'include',
          redirect: 'manual',
        });
        if (resp.type === 'opaqueredirect' || (resp.status >= 300 && resp.status < 400) || !resp.ok) continue;
        const ct = String(resp.headers.get('content-type') || '').toLowerCase();
        if (ct.includes('text/html')) continue;
        const data = await resp.json().catch(() => null);
        if (data && data.ok) {
          if (!bestData || Number(data.updatedAt || 0) >= Number(bestData.updatedAt || 0)) {
            bestData = data;
          }
          break;
        }
      } catch (_inner) {}
    }
    if (!bestData) return null;
    const sanitizeList = (arr) =>
      Array.isArray(arr)
        ? arr.filter((x) => typeof x === 'string' && x.trim().length > 0).map((x) => x.trim().slice(0, 80)).slice(0, 40)
        : [];
    const rules = {
      rulesVersion: String(bestData.rulesVersion || ''),
      appVersion: String(bestData.appVersion || ''),
      updatedAt: Number(bestData.updatedAt || Date.now()),
      serverUpdatePhrases: sanitizeList(bestData.serverUpdatePhrases),
      extraAdvanceLabels: sanitizeList(bestData.extraAdvanceLabels),
      extraNoticeDismissLabels: sanitizeList(bestData.extraNoticeDismissLabels),
      paymentHostPatterns: sanitizeList(bestData.paymentHostPatterns),
      paymentSuccessPhrases: sanitizeList(bestData.paymentSuccessPhrases),
      slipLinkPatterns: sanitizeList(bestData.slipLinkPatterns),
      syncedAt: Date.now(),
    };
    await chrome.storage.local.set({ liveAutomationRules: rules }).catch(() => {});
    await broadcastToPortalTabs({ type: 'EXT_LIVE_RULES_UPDATED', rules }).catch(() => {});
    return rules;
  } catch (_e) {
    return null;
  }
}

try {
  if (chrome.downloads && chrome.downloads.onChanged) {
    chrome.downloads.onChanged.addListener((delta) => {
      if (!delta || !delta.state || delta.state.current !== 'complete') return;
      chrome.downloads.search({ id: delta.id }, async (items) => {
        try {
          const item = Array.isArray(items) ? items[0] : null;
          if (!item) return;
          const urlStr = String(item.finalUrl || item.url || '').toLowerCase();
          const fname = String(item.filename || '');
          const baseName = fname.split(/[\\/]/).pop() || '';
          const lowerName = baseName.toLowerCase();
          const fromIvacOrPay =
            urlStr.includes('ivacbd.com') ||
            urlStr.includes('sslcommerz') ||
            urlStr.includes('bkash') ||
            urlStr.includes('bka.sh') ||
            urlStr.includes('nagad') ||
            urlStr.includes('upay');
          const looksLikeSlip =
            lowerName.includes('invoice') ||
            lowerName.includes('receipt') ||
            lowerName.includes('slip') ||
            lowerName.includes('payment') ||
            lowerName.includes('appointment') ||
            (fromIvacOrPay && lowerName.endsWith('.pdf'));
          if (!fromIvacOrPay || !looksLikeSlip) return;
          if (lowerName.startsWith('ivac-payment-slip-')) return;

          const s = await chrome.storage.local.get(['activeProfile']);
          const prof = s.activeProfile || {};
          const refId = `IVAC-${Date.now().toString(36).toUpperCase()}`;
          const slipEvt = {
            id: `dl-slip-${delta.id}-${Date.now()}`,
            tabId: 0,
            profileId: String(prof.id || ''),
            profileLabel: String(prof.label || prof.applicantName || 'Client'),
            applicantName: String(prof.applicantName || prof.label || ''),
            bgdrNo: String(prof.bgdrNo || ''),
            passportNo: String(prof.passportNo || ''),
            mobileNo: String(prof.phone || ''),
            email: String(prof.email || ''),
            refId,
            date: new Date().toISOString().slice(0, 10),
            timeSlot: 'Confirmed (See Invoice)',
            paymentProvider: String(prof.paymentProvider || 'bkash'),
            missionName: String(prof.missionName || prof.missionId || ''),
            centerName: String(prof.centerName || prof.centerId || ''),
            visaCategory: String(prof.visaCategory || ''),
            slipUrl: isSafeHttpsUrlBg(item.finalUrl || item.url || ''),
            slipFileName: baseName || `IVAC-Payment-Slip-${refId}.pdf`,
            autoDownloaded: true,
            ts: Date.now(),
          };
          await chrome.storage.local.set({ livePaymentSlipEvent: slipEvt }).catch(() => {});
          updateBadge('paid');
          await appendBgLog(`Payment slip downloaded from server: ${baseName}`);
        } catch (_e2) {}
      });
    });
  }
} catch (_e) {}

async function appendBgLog(msg) {
  try {
    const line = `[${new Date().toLocaleTimeString()}] ${msg}`;
    const store = await chrome.storage.local.get(['activityLogs']);
    const next = [line, ...(Array.isArray(store.activityLogs) ? store.activityLogs : [])].slice(0, 45);
    await chrome.storage.local.set({ activityLogs: next });
  } catch (_e) {}
}

async function sendToTabWithAutoInject(tabId, message) {
  const firstTry = await new Promise((resolve) => {
    chrome.tabs.sendMessage(tabId, message, (resp) => {
      if (chrome.runtime.lastError) {
        resolve(null);
        return;
      }
      resolve(resp || { ok: true });
    });
  });
  if (firstTry) return firstTry;

  try {
    const tab = await chrome.tabs.get(tabId).catch(() => null);
    if (!tab?.id || !isPortalUrl(tab.url)) {
      return { ok: false, error: 'Restricted to appointment.ivacbd.com and payment gateways' };
    }
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      files: ['content.js'],
    });
    return await new Promise((resolve) => {
      chrome.tabs.sendMessage(tabId, message, (resp) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        resolve(resp || { ok: true });
      });
    });
  } catch (err) {
    return { ok: false, error: err?.message || 'Injection failed' };
  }
}

async function broadcastToPortalTabs(message) {
  try {
    const tabs = await chrome.tabs.query({});
    let delivered = 0;
    for (const tab of tabs) {
      if (!tab.id || !isPortalUrl(tab.url)) continue;
      const res = await sendToTabWithAutoInject(tab.id, message);
      if (res && res.ok !== false) delivered += 1;
    }
    return delivered;
  } catch (_e) {
    return 0;
  }
}

async function injectIntoExistingPortalTabs() {
  try {
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (!tab.id || !isPortalUrl(tab.url)) continue;
      chrome.scripting
        .executeScript({ target: { tabId: tab.id, allFrames: true }, files: ['content.js'] })
        .catch(() => {});
    }
  } catch (_e) {}
}

async function getRelayConfig() {
  let store = {};
  try {
    store = await chrome.storage.local.get([
      'appEnabled',
      'pairingCode',
      'allPairingCodes',
      'relayBaseUrl',
      'autoOtpSync',
      'lastOtpTs',
      'lastOtpId',
    ]);
  } catch (_e) {
    store = {};
  }
  let code = String(store.pairingCode || '').trim().toUpperCase();
  let allCodes = Array.isArray(store.allPairingCodes)
    ? store.allPairingCodes.map((c) => String(c || '').trim().toUpperCase()).filter(Boolean)
    : [];
  let relayBaseUrl = (store.relayBaseUrl || '').replace(/\/+$/, '');

  if (!code || !relayBaseUrl) {
    try {
      const cfg = await fetch(chrome.runtime.getURL('presets/bridge.json')).then((r) => r.json());
      if (!code && cfg.defaultPairingCode) {
        code = String(cfg.defaultPairingCode).trim().toUpperCase();
        await chrome.storage.local.set({ pairingCode: code }).catch(() => {});
      }
      if (cfg.profilePairingCodes && typeof cfg.profilePairingCodes === 'object') {
        const extra = Object.values(cfg.profilePairingCodes)
          .map((c) => String(c || '').trim().toUpperCase())
          .filter(Boolean);
        allCodes = Array.from(new Set([...allCodes, ...extra]));
      }
      if (!relayBaseUrl && cfg.relayBaseUrl) {
        relayBaseUrl = String(cfg.relayBaseUrl).trim().replace(/\/+$/, '');
        await chrome.storage.local.set({ relayBaseUrl }).catch(() => {});
      }
    } catch (_e) {}
  }

  const mergedCodes = Array.from(new Set([code, ...allCodes].filter(Boolean)));
  return {
    appEnabled: store.appEnabled !== false,
    pairingCode: code || mergedCodes[0] || '',
    allPairingCodes: mergedCodes,
    relayBaseUrl: relayBaseUrl || DEFAULT_RELAY_BASE_URL,
    autoOtpSync: store.autoOtpSync !== false,
    lastOtpTs: Number(store.lastOtpTs || 0),
    lastOtpId: store.lastOtpId || '',
  };
}

let fastPollActive = false;

function scheduleNextFastPoll() {
  if (!fastPollActive) return;
  if (fastPollTimer) clearTimeout(fastPollTimer);
  fastPollTimer = setTimeout(() => {
    if (!fastPollActive) return;
    pollAndroidOtp()
      .catch(() => {})
      .finally(() => {
        if (fastPollActive) scheduleNextFastPoll();
      });
  }, currentPollMs);
}

function startFastPoll(intervalOverride) {
  if (typeof intervalOverride === 'number' && intervalOverride >= 500) {
    currentPollMs = intervalOverride;
  }
  fastPollActive = true;
  if (fastPollTimer) clearTimeout(fastPollTimer);
  pollAndroidOtp()
    .catch(() => {})
    .finally(() => {
      if (fastPollActive) scheduleNextFastPoll();
    });
}

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local') return;
  if (changes.turboMode) {
    const nextMs = changes.turboMode.newValue ? TURBO_POLL_MS : FAST_POLL_MS;
    if (nextMs !== currentPollMs) {
      currentPollMs = nextMs;
      if (fastPollActive) startFastPoll(nextMs);
    }
  }
  if (changes.pairingCode || changes.allPairingCodes || changes.relayBaseUrl) {
    ensureAlarmAndFastPoll().catch(() => {});
  }
});

function stopFastPoll() {
  fastPollActive = false;
  if (fastPollTimer) {
    clearTimeout(fastPollTimer);
    fastPollTimer = null;
  }
}

async function ensureAlarmAndFastPoll() {
  try {
    chrome.alarms.create('otpPollKeepAlive', { periodInMinutes: 0.5 }, () => {
      if (chrome.runtime.lastError) {
        try {
          chrome.alarms.create('otpPollKeepAlive', { periodInMinutes: 1 });
        } catch (_e3) {}
      }
    });
  } catch (_e) {
    try {
      chrome.alarms.create('otpPollKeepAlive', { periodInMinutes: 1 });
    } catch (_e2) {}
  }
  try {
    const store = await chrome.storage.local.get(['appEnabled', 'autoOtpSync', 'ivacState', 'turboMode']);
    if (store.appEnabled === false) {
      updateBadge('off');
      stopFastPoll();
      return;
    }
    if (store.ivacState) updateBadge(store.ivacState);
    if (store.autoOtpSync === false) {
      stopFastPoll();
      return;
    }
    startFastPoll(store.turboMode ? TURBO_POLL_MS : FAST_POLL_MS);
  } catch (_e) {}
}

function enableSidePanelOnActionClick() {
  try {
    if (chrome.sidePanel && typeof chrome.sidePanel.setPanelBehavior === 'function') {
      chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
    }
  } catch (_e) {}
}

enableSidePanelOnActionClick();

try {
  if (chrome.action && chrome.action.onClicked) {
    chrome.action.onClicked.addListener((tab) => {
      try {
        if (chrome.sidePanel && typeof chrome.sidePanel.open === 'function') {
          if (tab && typeof tab.windowId === 'number') {
            chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
          } else if (tab && typeof tab.id === 'number') {
            chrome.sidePanel.open({ tabId: tab.id }).catch(() => {});
          }
        }
      } catch (_e) {}
    });
  }
} catch (_e) {}

chrome.runtime.onInstalled.addListener((details) => {
  enableSidePanelOnActionClick();
  (async () => {
    try {
      await getRelayConfig();
      await ensureAlarmAndFastPoll();
      await syncLiveAutomationRules();
      await injectIntoExistingPortalTabs();
      setTimeout(() => { injectIntoExistingPortalTabs().catch(() => {}); }, 350);
      if (details && details.reason === 'update') {
        const ver = chrome.runtime.getManifest?.()?.version || '3.26.12';
        const vName = chrome.runtime.getManifest?.()?.version_name || ver;
        await chrome.storage.local.remove(['liveAutomationRules', 'liveRulesVersion']).catch(() => {});
        await syncLiveAutomationRules();
        await appendBgLog(`Extension updated in-place to ${vName} (all profiles & slips preserved).`);
        await safeNotify(
          `Slot Master Pro v${ver} Updated!`,
          'Updated in-place without removing. All saved profiles, pairing codes & slips are intact.',
          1,
          'smp-updated-inplace',
          6000
        );
      }
    } catch (_e) {}
  })();
});

chrome.runtime.onStartup.addListener(() => {
  enableSidePanelOnActionClick();
  (async () => {
    try {
      await ensureAlarmAndFastPoll();
      await syncLiveAutomationRules();
      await injectIntoExistingPortalTabs();
    } catch (_e) {}
  })();
});

async function findTargetWebTab(_preferPortal) {
  try {
    const curTabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (curTabs[0]?.id && isPortalUrl(curTabs[0].url)) return curTabs[0];
    const normalActive = await chrome.tabs.query({ active: true, windowType: 'normal' });
    const portalNormal = normalActive.find((t) => t.id && isPortalUrl(t.url));
    if (portalNormal) return portalNormal;
    const all = await chrome.tabs.query({});
    const anyPortal = all.find((t) => t.id && isPortalUrl(t.url));
    return anyPortal || null;
  } catch (_e) {
    return null;
  }
}

function extractBgLast10Digits(raw) {
  const d = String(raw || '').replace(/\D/g, '');
  return d.length >= 10 ? d.slice(-10) : d;
}

function getProfileAllPhone10(p, includeWallet) {
  if (!p || typeof p !== 'object') return [];
  const out = new Set();
  const push = (v) => {
    const d = extractBgLast10Digits(v);
    if (d.length >= 10) out.add(d);
  };
  push(p.simPhone);
  push(p.phone);
  push(p.extractedApplicant && p.extractedApplicant.mobileNo);
  if (includeWallet) push(p.paymentWalletNumber);
  return Array.from(out);
}

function matchProfileStrictForOtp(candidate, matchedCode, profiles, fallbackActiveProfile) {
  const list = Array.isArray(profiles) ? profiles.filter((p) => p && typeof p === 'object' && !p.isDemo) : [];
  const isPayment = candidate && candidate.kind === 'payment';
  const sim10 = extractBgLast10Digits(candidate && candidate.simPhone);

  const pickByTabStage = (arr) => {
    if (arr.length <= 1) return arr[0] || null;
    const scored = arr.map((p) => {
      const pid = String(p.id || '');
      let score = 0;
      for (const [tid, mappedPid] of tabProfileMap.entries()) {
        if (String(mappedPid || '') !== pid) continue;
        const st = String(tabStageMap.get(tid) || '').toLowerCase();
        if (isPayment && st.includes('pay')) score += 100;
        if (st.includes('otp') || st.includes('verify')) score += 50;
        score += 10;
      }
      return { p, score };
    });
    scored.sort((a, b) => b.score - a.score);
    return scored[0] ? scored[0].p : arr[0];
  };

  // 1) Payment OTP: match wallet number FIRST
  if (isPayment && sim10.length >= 10 && list.length > 0) {
    const walletHits = list.filter((p) => {
      const w = extractBgLast10Digits(p.paymentWalletNumber || p.simPhone || '');
      return w.length >= 10 && w === sim10;
    });
    if (walletHits.length > 0) {
      return { profile: pickByTabStage(walletHits), reason: 'wallet_match' };
    }
  }

  // 2) Exact SIM / primary mobile match across ALL profiles
  if (sim10.length >= 10 && list.length > 0) {
    const simHits = list.filter((p) => getProfileAllPhone10(p, true).includes(sim10));
    if (simHits.length > 0) {
      return { profile: pickByTabStage(simHits), reason: 'sim_match' };
    }
    // Check fallback activeProfile only if its own phone explicitly matches
    if (fallbackActiveProfile && getProfileAllPhone10(fallbackActiveProfile, true).includes(sim10)) {
      return { profile: fallbackActiveProfile, reason: 'active_sim_match' };
    }
    // Incoming SMS has a known phone number that does NOT match ANY profile -> STRICT BLOCK (never leak!)
    const anyProfileHasPhone = list.some((p) => getProfileAllPhone10(p, true).length > 0);
    if (anyProfileHasPhone || list.length > 1) {
      return { profile: null, reason: 'blocked_unknown_sim' };
    }
  }

  // 3) No SIM metadata in SMS: allow pairing-code fallback ONLY if uniquely mapped to 1 profile
  const normCode = normalizeBgPairingCode(matchedCode);
  if (normCode && list.length > 0) {
    const codeHits = list.filter((p) => normalizeBgPairingCode(p.androidPairingCode) === normCode);
    if (codeHits.length === 1) {
      return { profile: codeHits[0], reason: 'unique_pairing_code' };
    }
    if (codeHits.length > 1) {
      return { profile: null, reason: 'ambiguous_pairing_code' };
    }
  }

  // 4) Single-profile workspace fallback only
  if (list.length === 1) {
    return { profile: list[0], reason: 'single_profile' };
  }
  if (list.length === 0 && fallbackActiveProfile) {
    return { profile: fallbackActiveProfile, reason: 'fallback_active' };
  }
  return { profile: null, reason: 'ambiguous_multi_profile' };
}

async function sendOtpToTargetProfileTabs(payload) {
  const targetPid = String(payload && payload.targetProfileId || '');
  const tabs = await chrome.tabs.query({});
  const portalTabs = tabs.filter((t) => t && t.id && isPortalUrl(t.url));
  if (targetPid) {
    const boundTabs = portalTabs.filter((t) => String(tabProfileMap.get(t.id) || '') === targetPid);
    if (boundTabs.length > 0) {
      let delivered = 0;
      for (const tab of boundTabs) {
        const res = await sendToTabWithAutoInject(tab.id, payload);
        if (res && res.ok !== false && res.filled !== false) delivered += 1;
        else if (res && res.ok !== false && res.skipped !== 'profile_mismatch') delivered += 1;
      }
      return { hits: delivered, usedBound: true };
    }
  }
  // Unbound fallback: send with full strict ownership metadata so content.js ONLY fills the exact matching profile tab
  let delivered = 0;
  for (const tab of portalTabs) {
    const res = await sendToTabWithAutoInject(tab.id, payload);
    if (res && res.ok !== false && res.skipped !== 'profile_mismatch') delivered += 1;
  }
  return { hits: delivered, usedBound: false };
}

async function injectOtpIntoActiveTab(otpCode, autoSubmit, options) {
  const cleanOtp = String(otpCode || '').trim();
  if (!cleanOtp) return { ok: false, error: 'Empty OTP' };
  const forceManual = Boolean(options && options.forceManual);
  const source = (options && options.source) || (forceManual ? 'manual' : 'auto');
  const targetProfileId = String((options && options.targetProfileId) || '');
  const targetPhone = String((options && options.targetPhone) || '');
  const targetWalletPhone = String((options && options.targetWalletPhone) || '');
  const simPhone = String((options && options.simPhone) || '');
  const pairingCode = String((options && options.pairingCode) || '');
  const kind = String((options && options.kind) || 'login');

  const routeRes = await sendOtpToTargetProfileTabs({
    type: 'EXT_FILL_OTP',
    otp: cleanOtp,
    autoSubmit: autoSubmit !== false,
    forceManual,
    source,
    targetProfileId,
    targetPhone,
    targetWalletPhone,
    simPhone,
    pairingCode,
    kind,
  });

  // If content.js received the targeted OTP (or if strict profile targeting is active), do NOT run blind executeScript fallback
  if (routeRes.hits > 0 || targetProfileId) {
    return { ok: routeRes.hits > 0, note: routeRes.hits > 0 ? 'Sent to matching profile tab' : 'Waiting for matching profile tab' };
  }

  try {
    const tab = await findTargetWebTab(true);
    if (!tab?.id || !isPortalUrl(tab.url)) {
      return { ok: false, error: 'Open appointment.ivacbd.com or payment gateway tab first' };
    }
    await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      func: (otp, shouldSubmit) => {
        const val = String(otp || '').trim();
        if (!val) return false;
        const setVal = (el, v) => {
          const proto = Object.getPrototypeOf(el);
          const desc =
            Object.getOwnPropertyDescriptor(proto, 'value') ||
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
          if (desc && desc.set) desc.set.call(el, v);
          else el.value = v;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
          el.style.outline = '2px solid #10b981';
          setTimeout(() => { el.style.outline = ''; }, 2400);
        };
        const isVis = (el) => {
          if (!el || el.disabled || el.readOnly) return false;
          const st = window.getComputedStyle(el);
          return st.display !== 'none' && st.visibility !== 'hidden' && el.offsetParent !== null;
        };
        const trySubmit = () => {
          if (!shouldSubmit) return;
          const neg = ['cancel', 'back', 'resend', 'clear', 'close', 'forgot', 'reset', 'logout', 'register'];
          const pos = ['verify otp', 'submit otp', 'confirm otp', 'verify & sign in', 'verify & login', 'verify', 'sign in', 'signin', 'log in', 'login', 'confirm', 'submit', 'proceed', 'continue'];
          const btns = Array.from(document.querySelectorAll('button, input[type="submit"], input[type="button"], [role="button"]')).filter((el) => {
            if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return false;
            if (el.closest && el.closest('#slot-master-pro-hud')) return false;
            const st = window.getComputedStyle(el);
            return st.display !== 'none' && st.visibility !== 'hidden' && el.offsetParent !== null;
          });
          for (const kw of pos) {
            const match = btns.find((b) => {
              const t = String(b.innerText || b.textContent || b.value || b.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().toLowerCase();
              return t && t.length <= 50 && !neg.some((n) => t.includes(n)) && (t === kw || t.includes(kw));
            });
            if (match) {
              setTimeout(() => { try { match.click(); } catch (_e) {} }, 260);
              return;
            }
          }
        };
        const boxes = Array.from(document.querySelectorAll('input[maxlength="1"]')).filter(isVis);
        if (boxes.length >= 4 && boxes.length <= 8) {
          val.split('').forEach((d, idx) => { if (boxes[idx]) setVal(boxes[idx], d); });
          trySubmit();
          return true;
        }
        const sels = [
          'input[autocomplete="one-time-code"]',
          'input[name*="otp" i]',
          'input[id*="otp" i]',
          'input[placeholder*="otp" i]',
          'input[name*="verification" i]',
          'input[id*="verification" i]',
          'input[placeholder*="code" i]',
          'input[name*="code" i]',
          'input[type="tel"][maxlength="6"]',
          'input[type="number"][maxlength="6"]',
        ];
        for (const s of sels) {
          const el = Array.from(document.querySelectorAll(s)).find(isVis);
          if (el) { el.focus(); setVal(el, val); trySubmit(); return true; }
        }
        return false;
      },
      args: [cleanOtp, autoSubmit !== false],
    });
    return { ok: true };
  } catch (err) {
    return routeRes.hits > 0 ? { ok: true } : { ok: false, error: err?.message || 'Restricted tab' };
  }
}

async function fillPinOnActiveTab(account, pin, expiry, cvv) {
  try {
    const tab = await findTargetWebTab(true);
    if (!tab?.id || !isPortalUrl(tab.url)) {
      return { ok: false, error: 'Open payment.ivacbd.com or bKash/Nagad/SSLCommerz tab first' };
    }
    await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      func: (accVal, pinVal, expVal, cvvVal) => {
        const setVal = (el, v) => {
          const proto = Object.getPrototypeOf(el);
          const desc =
            Object.getOwnPropertyDescriptor(proto, 'value') ||
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
          if (desc && desc.set) desc.set.call(el, v);
          else el.value = v;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          el.style.outline = '2px solid #10b981';
          setTimeout(() => { el.style.outline = ''; }, 2400);
        };
        const isVis = (el) => {
          if (!el || el.disabled || el.readOnly) return false;
          const st = window.getComputedStyle(el);
          return st.display !== 'none' && st.visibility !== 'hidden' && el.offsetParent !== null;
        };
        if (accVal) {
          const accEl = Array.from(
            document.querySelectorAll(
              'input[autocomplete="cc-number"], input[name*="card" i], input[id*="card" i], input[placeholder*="card" i], input[type="tel"], input[name*="wallet" i], input[name*="mobile" i], input[name*="phone" i], input[placeholder*="01" i]'
            )
          ).find(isVis);
          if (accEl) setVal(accEl, accVal);
        }
        if (expVal) {
          const expEl = Array.from(
            document.querySelectorAll(
              'input[autocomplete="cc-exp"], input[name*="exp" i], input[id*="exp" i], input[placeholder*="MM/YY" i], input[placeholder*="expiry" i]'
            )
          ).find(isVis);
          if (expEl) setVal(expEl, expVal);
        }
        if (cvvVal) {
          const cvvEl = Array.from(
            document.querySelectorAll(
              'input[autocomplete="cc-csc"], input[name*="cvv" i], input[id*="cvv" i], input[name*="cvc" i], input[id*="cvc" i], input[placeholder*="cvv" i], input[placeholder*="cvc" i]'
            )
          ).find(isVis);
          if (cvvEl) setVal(cvvEl, cvvVal);
        }
        if (pinVal) {
          const pinEl = Array.from(
            document.querySelectorAll('input[type="password"], input[name*="pin" i], input[id*="pin" i], input[placeholder*="pin" i]')
          ).find(isVis);
          if (pinEl) { pinEl.focus(); setVal(pinEl, pinVal); }
        }
      },
      args: [String(account || ''), String(pin || ''), String(expiry || ''), String(cvv || '')],
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'Cannot access tab' };
  }
}

async function fillProfileOnActiveTab(profile, overwriteLogin) {
  try {
    const tab = await findTargetWebTab(true);
    if (!tab?.id || !isInjectableUrl(tab.url)) {
      return { ok: false, error: 'Open payment.ivacbd.com tab first' };
    }
    return await sendToTabWithAutoInject(tab.id, {
      type: 'EXT_FILL_PROFILE',
      profile,
      overwriteLogin: Boolean(overwriteLogin),
    });
  } catch (err) {
    return { ok: false, error: err?.message || 'Cannot access tab' };
  }
}

async function attachPdfOnActiveTab(slotIndex, fileName, base64) {
  try {
    const tab = await findTargetWebTab(true);
    if (!tab?.id || !isInjectableUrl(tab.url)) {
      return { ok: false, error: 'Open payment.ivacbd.com tab first' };
    }
    return await sendToTabWithAutoInject(tab.id, {
      type: 'EXT_ATTACH_PDF',
      slotIndex: Number(slotIndex) || 0,
      fileName: String(fileName || 'webfile.pdf'),
      base64: String(base64 || ''),
    });
  } catch (err) {
    return { ok: false, error: err?.message || 'Cannot access tab' };
  }
}

async function sendTelegramAlert(tgCfg, text) {
  if (!tgCfg || !tgCfg.botToken || !tgCfg.chatId) {
    return { ok: false, error: 'Missing Telegram Bot Token or Chat ID' };
  }
  try {
    const resp = await fetch(`https://api.telegram.org/bot${encodeURIComponent(tgCfg.botToken)}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: tgCfg.chatId, text }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok) {
      return { ok: false, error: data.description || `HTTP ${resp.status}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'Network error' };
  }
}

async function testRelayServer(urlOverride) {
  const cfg = await getRelayConfig();
  const base = (urlOverride || cfg.relayBaseUrl || DEFAULT_RELAY_BASE_URL).replace(/\/+$/, '');
  try {
    const resp = await fetch(`${base}/api/otp/health`, {
      cache: 'no-store',
      credentials: 'include',
      redirect: 'manual',
    });
    const isAuthRedirect = resp.type === 'opaqueredirect' || (resp.status >= 300 && resp.status < 400);
    const ct = isAuthRedirect ? '' : (resp.headers.get('content-type') || '').toLowerCase();
    if (isAuthRedirect || !resp.ok || !ct.includes('application/json')) {
      const errMsg = isAuthRedirect || resp.status === 401 || resp.status === 403 || ct.includes('text/html')
        ? 'Auth required — open Web Portal once to refresh session'
        : `HTTP ${resp.status}`;
      await chrome.storage.local.set({ relayStatus: 'error', relayError: errMsg });
      return { ok: false, error: errMsg };
    }
    const data = await resp.json();
    if (data && data.ok) {
      await chrome.storage.local.set({ relayStatus: 'connected', relayError: '' });
      return { ok: true, service: data.service };
    }
    return { ok: false, error: 'Invalid health response' };
  } catch (err) {
    const errMsg = err?.message || 'Network error';
    await chrome.storage.local.set({ relayStatus: 'error', relayError: errMsg });
    return { ok: false, error: errMsg };
  }
}

function getRelayBaseCandidates(preferredBase) {
  const clean = String(preferredBase || DEFAULT_RELAY_BASE_URL).trim().replace(/\/+$/, '');
  const list = [];
  if (clean) list.push(clean);
  if (clean.includes('ais-pre-')) {
    const devAlt = clean.replace('ais-pre-', 'ais-dev-');
    if (!list.includes(devAlt)) list.push(devAlt);
  } else if (clean.includes('ais-dev-')) {
    const preAlt = clean.replace('ais-dev-', 'ais-pre-');
    if (!list.includes(preAlt)) list.push(preAlt);
  }
  return list;
}

async function checkSmsOtpBridge(pairingCodeOverride, relayBaseUrlOverride) {
  const startedAt = Date.now();
  const cfg = await getRelayConfig();
  const preferredBase = (relayBaseUrlOverride || cfg.relayBaseUrl || DEFAULT_RELAY_BASE_URL).replace(/\/+$/, '');
  const targetCode = normalizeBgPairingCode(pairingCodeOverride || cfg.pairingCode || '');
  if (!targetCode) {
    return {
      ok: false,
      inExtension: true,
      relayReachable: false,
      error: 'Valid pairing code is required.',
      checkedAt: Date.now(),
    };
  }

  // 1. Query server-side live diagnostic endpoint (trying primary URL, then sibling ais-dev/ais-pre fallback if auth redirected)
  const candidates = getRelayBaseCandidates(preferredBase);
  let activeBase = preferredBase;
  let serverDiag = null;
  let relayReachable = false;
  let relayError = '';
  let latencyMs = 0;

  for (const cand of candidates) {
    try {
      const t0 = Date.now();
      const resp = await fetch(`${cand}/api/otp/diagnostic?pairingCode=${encodeURIComponent(targetCode)}`, {
        cache: 'no-store',
        credentials: 'include',
        redirect: 'manual',
      });
      latencyMs = Math.max(1, Date.now() - t0);
      const isAuthRedirect = resp.type === 'opaqueredirect' || (resp.status >= 300 && resp.status < 400);
      const ct = isAuthRedirect ? '' : (resp.headers.get('content-type') || '').toLowerCase();
      if (!isAuthRedirect && resp.ok && ct.includes('application/json')) {
        const data = await resp.json();
        if (data && data.ok) {
          serverDiag = data;
          relayReachable = true;
          relayError = '';
          activeBase = cand;
          if (cand !== cfg.relayBaseUrl) {
            await chrome.storage.local.set({ relayBaseUrl: cand, relayStatus: 'connected', relayError: '' }).catch(() => {});
          }
          break;
        }
        relayError = data?.error || 'Invalid diagnostic response';
      } else {
        relayError = isAuthRedirect || ct.includes('text/html')
          ? 'Auth required — open Web Portal once or paste your Relay Server URL'
          : `Relay HTTP ${resp.status}`;
      }
    } catch (err) {
      latencyMs = Math.max(1, Date.now() - startedAt);
      relayError = err?.message || 'Network error';
    }
  }

  // 2. Force an immediate background OTP poll so any fresh SMS on activeBase is pulled into Extension storage
  try {
    await pollAndroidOtp();
  } catch (_e) {}

  // Re-check diagnostic once if we hadn't consumed yet so server ack reflects immediately
  if (relayReachable && serverDiag?.latestOtp && !serverDiag.latestOtp.consumed) {
    try {
      const resp2 = await fetch(`${activeBase}/api/otp/diagnostic?pairingCode=${encodeURIComponent(targetCode)}`, {
        cache: 'no-store',
        credentials: 'include',
        redirect: 'manual',
      });
      if (resp2.ok) {
        const d2 = await resp2.json();
        if (d2 && d2.ok) serverDiag = d2;
      }
    } catch (_e2) {}
  }

  // 3. Inspect local Chrome Extension storage to verify OTP actually landed in Extension
  const store = await chrome.storage.local.get([
    'lastReceivedOtp',
    'otpByProfile',
    'otpHistory',
    'lastBlockedOtp',
    'relayStatus',
    'relayError',
    'lastOtpPollAt',
    'appEnabled',
    'autoOtpSync',
  ]);
  const now = Date.now();
  const recentWindowMs = 5 * 60 * 1000;
  const allHist = Array.isArray(store.otpHistory) ? store.otpHistory : [];
  const matchingHist = allHist.find(
    (item) =>
      item &&
      item.otpCode &&
      (!item.pairingCode || normalizeBgPairingCode(item.pairingCode) === targetCode) &&
      now - Number(item.receivedAt || 0) <= recentWindowMs
  );
  const lastRec =
    store.lastReceivedOtp &&
    typeof store.lastReceivedOtp === 'object' &&
    store.lastReceivedOtp.otpCode &&
    now - Number(store.lastReceivedOtp.receivedAt || 0) <= recentWindowMs &&
    (!store.lastReceivedOtp.pairingCode || normalizeBgPairingCode(store.lastReceivedOtp.pairingCode) === targetCode)
      ? store.lastReceivedOtp
      : null;
  const extLatestOtp = matchingHist || lastRec || null;

  const blocked =
    store.lastBlockedOtp &&
    typeof store.lastBlockedOtp === 'object' &&
    now - Number(store.lastBlockedOtp.blockedAt || 0) <= recentWindowMs &&
    (!store.lastBlockedOtp.pairingCode || normalizeBgPairingCode(store.lastBlockedOtp.pairingCode) === targetCode)
      ? store.lastBlockedOtp
      : null;

  const configuredCodes = Array.isArray(cfg.allPairingCodes)
    ? cfg.allPairingCodes.map((c) => normalizeBgPairingCode(c)).filter(Boolean)
    : [];
  const pairingCodeConfigured = configuredCodes.includes(targetCode);
  const serverLatestOtp = serverDiag?.latestOtp || null;
  const smsAppOnline = Boolean(
    serverDiag?.device?.online ||
    (serverLatestOtp && Number(serverLatestOtp.ageSec || 9999) <= 180)
  );
  const extensionReceived = Boolean(
    (extLatestOtp && extLatestOtp.otpCode) ||
    (serverLatestOtp && serverLatestOtp.consumed)
  );

  return {
    ok: relayReachable,
    inExtension: true,
    pairingCode: targetCode,
    relayBaseUrl: activeBase,
    relayReachable,
    relayError: relayError || String(store.relayError || ''),
    latencyMs,
    appEnabled: store.appEnabled !== false,
    autoSyncEnabled: store.autoOtpSync !== false,
    pairingCodeConfigured,
    lastOtpPollAt: Number(store.lastOtpPollAt || 0),
    smsAppOnline,
    device: serverDiag?.device || {
      online: false,
      deviceName: '',
      simPhone: '',
      batteryLevel: null,
      lastSeenMs: 0,
      lastSeenSecAgo: null,
    },
    serverRecentCount: Number(serverDiag?.recentCount || 0),
    serverLatestOtp,
    extensionReceived,
    extLatestOtp: extLatestOtp
      ? {
          id: String(extLatestOtp.id || ''),
          otpCode: String(extLatestOtp.otpCode || ''),
          sender: String(extLatestOtp.sender || 'SMS App'),
          kind: extLatestOtp.kind === 'payment' ? 'payment' : 'login',
          simPhone: String(extLatestOtp.simPhone || ''),
          targetProfileLabel: String(extLatestOtp.targetProfileLabel || ''),
          routeReason: String(extLatestOtp.routeReason || ''),
          receivedAt: Number(extLatestOtp.receivedAt || 0),
          ageSec: Math.max(0, Math.floor((now - Number(extLatestOtp.receivedAt || now)) / 1000)),
          consumed: Boolean(extLatestOtp.consumed),
        }
      : null,
    lastBlockedOtp: blocked
      ? {
          id: String(blocked.id || ''),
          otpCode: String(blocked.otpCode || ''),
          sender: String(blocked.sender || ''),
          simPhone: String(blocked.simPhone || ''),
          reason: String(blocked.reason || 'SIM mismatch'),
          blockedAt: Number(blocked.blockedAt || 0),
        }
      : null,
    checkedAt: now,
  };
}

async function pushTestOtpBridge(msg) {
  const cfg = await getRelayConfig();
  const preferredBase = (msg?.relayBaseUrl || cfg.relayBaseUrl || DEFAULT_RELAY_BASE_URL).replace(/\/+$/, '');
  const targetCode = normalizeBgPairingCode(msg?.pairingCode || cfg.pairingCode || '');
  const otpCode = String(msg?.otpCode || '').trim() || String(Math.floor(100000 + Math.random() * 899999));
  const simPhone = String(msg?.simPhone || '').replace(/[^\d+]/g, '').slice(0, 20);
  if (!targetCode) {
    return { ok: false, error: 'Valid pairing code is required.' };
  }

  const candidates = getRelayBaseCandidates(preferredBase);
  let lastError = 'Network error';
  for (const cand of candidates) {
    try {
      const resp = await fetch(`${cand}/api/otp/push`, {
        method: 'POST',
        credentials: 'include',
        redirect: 'manual',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pairingCode: targetCode,
          sender: 'SMS-CHECK',
          message: `Slot Master SMS-to-Extension live check OTP is ${otpCode}.`,
          kind: 'login',
          simPhone,
          deviceName: 'OTP Arrival Checker',
        }),
      });
      const isAuthRedirect = resp.type === 'opaqueredirect' || (resp.status >= 300 && resp.status < 400);
      const ct = isAuthRedirect ? '' : (resp.headers.get('content-type') || '').toLowerCase();
      if (!isAuthRedirect && resp.ok && ct.includes('application/json')) {
        const data = await resp.json();
        if (data && data.ok) {
          if (cand !== cfg.relayBaseUrl) {
            await chrome.storage.local.set({ relayBaseUrl: cand, relayStatus: 'connected', relayError: '' }).catch(() => {});
          }
          try {
            await pollAndroidOtp();
          } catch (_e) {}
          return {
            ok: true,
            id: String(data.id || ''),
            otpCode: String(data.otpCode || otpCode),
            relayBaseUrl: cand,
          };
        }
        lastError = data?.error || 'Push rejected by server';
      } else {
        lastError = isAuthRedirect || ct.includes('text/html')
          ? 'Auth required — open Web Portal once or paste your Relay Server URL'
          : `HTTP ${resp.status}`;
      }
    } catch (err) {
      lastError = err?.message || 'Network error';
    }
  }
  return { ok: false, error: lastError, relayBaseUrl: preferredBase };
}

const seenBgOtpIds = new Set();

function normalizeBgPairingCode(raw) {
  const cleaned = String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.length < 4 || cleaned.length > 12) return '';
  return cleaned.length === 6 ? `${cleaned.slice(0, 3)}-${cleaned.slice(3)}` : cleaned;
}

async function pollAndroidOtp() {
  if (isPollingNow) return { ok: true };
  isPollingNow = true;
  try {
    const cfg = await getRelayConfig();
    if (!cfg.appEnabled || !cfg.autoOtpSync || cfg.allPairingCodes.length === 0) return { ok: true };

    const prevMeta = await chrome.storage.local.get(['processedOtpIds', 'lastOtpId']);
    const storedIds = Array.isArray(prevMeta.processedOtpIds) ? prevMeta.processedOtpIds : [];
    for (const sid of storedIds) seenBgOtpIds.add(sid);
    if (prevMeta.lastOtpId) seenBgOtpIds.add(prevMeta.lastOtpId);

    const normalizedCodes = Array.from(
      new Set(
        cfg.allPairingCodes
          .map((c) => normalizeBgPairingCode(c))
          .filter((c) => Boolean(c) && c !== 'DEM-000')
      )
    );
    if (normalizedCodes.length === 0) return { ok: true };

    // Collect ALL fresh unseen OTPs across all pairing codes so simultaneous multi-number OTPs never drop each other!
    const matchedQueue = [];
    let anySuccess = false;
    let lastError = '';

    for (const code of normalizedCodes) {
      // Only send expectedPhone when EXACTLY ONE profile uses this pairing code
      const codeProfiles = Array.isArray(cfg.profiles)
        ? cfg.profiles.filter((p) => normalizeBgPairingCode(p?.androidPairingCode) === code)
        : [];
      const expectedPhoneDigits =
        codeProfiles.length === 1
          ? String(codeProfiles[0]?.simPhone || codeProfiles[0]?.phone || '').replace(/\D/g, '')
          : '';
      const expectedParam =
        expectedPhoneDigits.length >= 10
          ? `&expectedPhone=${encodeURIComponent(expectedPhoneDigits.slice(-11))}`
          : '';
      const url = `${cfg.relayBaseUrl}/api/otp/latest?pairingCode=${encodeURIComponent(code)}&since=0${expectedParam}`;
      let resp;
      try {
        resp = await fetch(url, {
          cache: 'no-store',
          credentials: 'include',
          redirect: 'manual',
        });
      } catch (netErr) {
        lastError = netErr?.message || 'Network error';
        continue;
      }
      const isAuthRedirect = resp.type === 'opaqueredirect' || (resp.status >= 300 && resp.status < 400);
      const ct = isAuthRedirect ? '' : (resp.headers.get('content-type') || '').toLowerCase();
      if (isAuthRedirect || !resp.ok || !ct.includes('application/json')) {
        lastError = isAuthRedirect || ct.includes('text/html')
          ? 'Server session refresh needed'
          : `Relay HTTP ${resp.status}`;
        continue;
      }

      const data = await resp.json();
      anySuccess = true;
      const serverNow = Number(data?.serverTime || Date.now());

      if (data.ok && Array.isArray(data.messages) && data.messages.length > 0) {
        for (const candidate of data.messages) {
          if (!candidate || !candidate.otpCode) continue;
          const candId = String(candidate.id || `otp-${candidate.otpCode}-${candidate.receivedAt || 0}`);
          if (seenBgOtpIds.has(candId)) continue;
          const serverAgeMs = serverNow - Number(candidate.receivedAt || serverNow);
          if (serverAgeMs > 160000) {
            seenBgOtpIds.add(candId);
            continue;
          }
          if (!matchedQueue.some((item) => item.candidate.id === candId)) {
            matchedQueue.push({ candidate: { ...candidate, id: candId }, code });
          }
        }
      }
    }

    if (anySuccess) {
      await chrome.storage.local.set({ relayStatus: 'connected', relayError: '', lastOtpPollAt: Date.now() });
    } else if (lastError) {
      await chrome.storage.local.set({ relayStatus: 'error', relayError: lastError, lastOtpPollAt: Date.now() });
      return { ok: false, error: lastError };
    }

    if (matchedQueue.length === 0) {
      return { ok: true };
    }

    // Dispatch oldest-to-newest so every simultaneous phone number gets its own strict route
    matchedQueue.sort((a, b) => Number(a.candidate.receivedAt || 0) - Number(b.candidate.receivedAt || 0));
    const prevStore = await chrome.storage.local.get(['otpHistory', 'otpByProfile', 'activeProfile', 'profiles']);
    const nextOtpByProfile =
      prevStore.otpByProfile && typeof prevStore.otpByProfile === 'object' ? { ...prevStore.otpByProfile } : {};
    let nextHist = Array.isArray(prevStore.otpHistory) ? [...prevStore.otpHistory] : [];
    let lastAcceptedRecord = null;
    let lastBlockedRecord = null;
    let lastServerTs = 0;

    for (const entry of matchedQueue) {
      const latest = entry.candidate;
      const matchedCode = entry.code;
      const localNow = Date.now();
      const serverTs = Number(latest.receivedAt || localNow);

      const matchRes = matchProfileStrictForOtp(
        latest,
        matchedCode,
        prevStore.profiles,
        prevStore.activeProfile
      );
      if (!matchRes.profile) {
        seenBgOtpIds.add(latest.id);
        lastBlockedRecord = {
          id: latest.id,
          otpCode: String(latest.otpCode || '').trim(),
          sender: String(latest.sender || 'SMS App'),
          simPhone: String(latest.simPhone || ''),
          pairingCode: matchedCode,
          reason: String(matchRes.reason || 'sim_mismatch'),
          blockedAt: localNow,
        };
        await appendBgLog(
          `Blocked OTP ${latest.otpCode} (${matchRes.reason}) — SIM ${String(latest.simPhone || 'none').slice(-11)} did not uniquely match any profile.`
        );
        continue;
      }

      const matchedProfile = matchRes.profile;
      const targetProfileId = String(matchedProfile.id || '');
      const targetPhoneDigits = String(matchedProfile.simPhone || matchedProfile.phone || '').replace(/\D/g, '');
      const targetWalletDigits = String(matchedProfile.paymentWalletNumber || matchedProfile.simPhone || '').replace(/\D/g, '');
      const autoFillAllowed = matchedProfile.autoFillOtp !== false;

      seenBgOtpIds.add(latest.id);
      const otpRecord = {
        id: latest.id,
        otpCode: String(latest.otpCode).trim(),
        sender: latest.sender || 'OTP Forwarder',
        kind: latest.kind || 'login',
        pairingCode: matchedCode,
        simPhone: latest.simPhone || '',
        targetProfileId,
        targetProfileLabel: String(matchedProfile.label || matchedProfile.name || targetProfileId),
        targetPhone: targetPhoneDigits.length >= 10 ? targetPhoneDigits.slice(-11) : '',
        targetWalletPhone: targetWalletDigits.length >= 10 ? targetWalletDigits.slice(-11) : '',
        routeReason: matchRes.reason,
        receivedAt: localNow,
        serverReceivedAt: serverTs,
        source: 'webhook',
        forceManual: false,
        consumed: false,
        skipAutoListener: true,
      };

      if (targetProfileId) {
        nextOtpByProfile[targetProfileId] = otpRecord;
      }
      nextHist = [otpRecord, ...nextHist.filter((x) => x.id !== otpRecord.id)].slice(0, 20);
      lastAcceptedRecord = otpRecord;
      lastServerTs = Math.max(lastServerTs, serverTs);

      if (autoFillAllowed) {
        await safeNotify(
          latest.kind === 'payment' ? 'Payment OTP Received' : 'Login OTP Received',
          `OTP ${otpRecord.otpCode} → ${otpRecord.targetProfileLabel} (${otpRecord.simPhone || otpRecord.sender})`,
          2,
          'smp-otp-notif',
          4000
        );
        await appendBgLog(`OTP ${otpRecord.otpCode} strictly routed to ${otpRecord.targetProfileLabel} (${matchRes.reason}).`);
        await injectOtpIntoActiveTab(otpRecord.otpCode, true, {
          forceManual: false,
          source: 'auto',
          targetProfileId: otpRecord.targetProfileId,
          targetPhone: otpRecord.targetPhone,
          targetWalletPhone: otpRecord.targetWalletPhone,
          simPhone: otpRecord.simPhone,
          pairingCode: otpRecord.pairingCode,
          kind: otpRecord.kind,
        });
      } else {
        await safeNotify(
          latest.kind === 'payment' ? 'Payment OTP (Manual)' : 'Login OTP (Manual)',
          `OTP ${otpRecord.otpCode} → ${otpRecord.targetProfileLabel} (Manual mode)`,
          1,
          'smp-otp-notif',
          4000
        );
        await appendBgLog(`OTP ${otpRecord.otpCode} routed to ${otpRecord.targetProfileLabel} (Manual OTP mode).`);
      }

      if (latest.id) {
        fetch(`${cfg.relayBaseUrl}/api/otp/ack`, {
          method: 'POST',
          credentials: 'include',
          redirect: 'manual',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pairingCode: matchedCode, id: latest.id }),
        }).catch(() => {});
      }
    }

    const nextProcessedIds = Array.from(seenBgOtpIds).slice(-60);
    const storageUpdates = {
      processedOtpIds: nextProcessedIds,
      otpByProfile: nextOtpByProfile,
      otpHistory: nextHist,
    };
    if (lastBlockedRecord) {
      storageUpdates.lastBlockedOtp = lastBlockedRecord;
    }
    if (lastAcceptedRecord) {
      storageUpdates.lastOtpTs = lastServerTs;
      storageUpdates.lastOtpId = lastAcceptedRecord.id;
      storageUpdates.lastReceivedOtp = lastAcceptedRecord;
      storageUpdates.lastBlockedOtp = null;
      updateBadge('otp');
      setTimeout(() => {
        (async () => {
          try {
            const s = await chrome.storage.local.get(['appEnabled', 'ivacState']);
            updateBadge(s.appEnabled === false ? 'off' : s.ivacState || 'idle');
          } catch (_e) {}
        })();
      }, 4500);
    }
    await chrome.storage.local.set(storageUpdates);
    return { ok: true, otpCode: lastAcceptedRecord ? lastAcceptedRecord.otpCode : undefined, routedCount: matchedQueue.length };
  } catch (err) {
    const errMsg = err?.message || 'Network error';
    try {
      await chrome.storage.local.set({ relayStatus: 'error', relayError: errMsg });
    } catch (_e2) {}
    return { ok: false, error: errMsg };
  } finally {
    isPollingNow = false;
  }
}

function safeReply(sendResponse, payload) {
  try {
    sendResponse(payload);
  } catch (_e) {}
}

function runMessageAsync(fn, sendResponse) {
  Promise.resolve()
    .then(fn)
    .then((res) => safeReply(sendResponse, res !== undefined ? res : { ok: true }))
    .catch((err) => safeReply(sendResponse, { ok: false, error: err?.message || 'Action failed' }));
  return true;
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'otpPollKeepAlive') {
    ensureAlarmAndFastPoll().catch(() => {});
  }
  if (alarm.name === 'tabWatchdogAlarm' || alarm.name === 'otpPollKeepAlive') {
    runTabRecoveryWatchdog('alarm').catch(() => {});
  }
});

const tabProfileMap = new Map();
const tabStageMap = new Map();
const tabLoadingSinceMap = new Map();
const tabReloadHistoryMap = new Map();
let tabWatchdogBusy = false;
let tabWatchdogTimer = null;

function sanitizeWatchdogCfg(raw) {
  const o = raw && typeof raw === 'object' ? raw : {};
  return {
    enabled: o.enabled !== false,
    freezeTimeoutSec: Math.max(20, Math.min(180, Math.round(Number(o.freezeTimeoutSec) || 40))),
    reloadCooldownSec: Math.max(10, Math.min(120, Math.round(Number(o.reloadCooldownSec) || 25))),
    maxReloadsPerTab: Math.max(1, Math.min(10, Math.round(Number(o.maxReloadsPerTab) || 4))),
    bypassCache: o.bypassCache !== false,
  };
}

function isProtectedTabUrlOrStage(url, stageInfo) {
  if (stageInfo && (stageInfo.stage === 'payment' || stageInfo.stage === 'captcha' || stageInfo.captchaActive)) {
    return true;
  }
  const u = String(url || '').toLowerCase();
  return /bkash|nagad|rocket|sslcommerz|shurjopay|checkout|\/payment|\/pay\b|gateway/.test(u);
}

function pingTabAlive(tabId, timeoutMs) {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(false);
      }
    }, timeoutMs || 2500);
    try {
      chrome.tabs.sendMessage(tabId, { type: 'WATCHDOG_PING' }, (resp) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (chrome.runtime.lastError || !resp || !resp.ok) {
          resolve(false);
        } else {
          resolve(true);
        }
      });
    } catch (_e) {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(false);
      }
    }
  });
}

async function recordWatchdogRecovery(entry) {
  try {
    const s = await chrome.storage.local.get(['tabWatchdogEvents', 'tabWatchdogState']);
    const prev = Array.isArray(s.tabWatchdogEvents) ? s.tabWatchdogEvents : [];
    const nextEvents = [entry, ...prev].slice(0, 25);
    const st = s.tabWatchdogState && typeof s.tabWatchdogState === 'object' ? s.tabWatchdogState : {};
    const nextState = {
      enabled: st.enabled !== false,
      lastScanAt: Date.now(),
      totalRecoveries: Number(st.totalRecoveries || 0) + (entry.ok ? 1 : 0),
      frozenDetected: Number(st.frozenDetected || 0) + (entry.reason === 'frozen' || entry.reason === 'stuck_loading' ? 1 : 0),
      crashedDetected: Number(st.crashedDetected || 0) + (entry.reason === 'crashed' || entry.reason === 'discarded' ? 1 : 0),
      trackedTabCount: Number(st.trackedTabCount || 0),
    };
    await chrome.storage.local.set({ tabWatchdogEvents: nextEvents, tabWatchdogState: nextState });
  } catch (_e) {}
}

let lastAutoStuckSig = '';
let lastAutoStuckAt = 0;

function normalizeSafeHttpUrlBg(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (/^(javascript|data|vbscript|file|blob|chrome|chrome-extension|chrome-error|about):/i.test(trimmed)) {
    return '';
  }
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : 'https://' + trimmed;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    if (!parsed.hostname || !parsed.hostname.includes('.')) return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

async function recordAutoStuckPageUrlBg(rawUrl, reason, meta = {}) {
  const safeUrl = normalizeSafeHttpUrlBg(rawUrl);
  if (!safeUrl) return null;
  const now = Date.now();
  const reasonKey = String(reason || 'stuck').slice(0, 48);
  const sig = `${safeUrl}|${reasonKey}`;
  if (sig === lastAutoStuckSig && now - lastAutoStuckAt < 5000) {
    return null;
  }
  lastAutoStuckSig = sig;
  lastAutoStuckAt = now;

  const reasonLabels = {
    payment_page: { en: 'Payment Page', bn: 'পেমেন্ট পেজ' },
    payment_stuck: { en: 'Payment Stuck', bn: 'পেমেন্ট আটকে আছে' },
    payment_failed: { en: 'Payment Failed', bn: 'পেমেন্ট ফেইল' },
    step_stuck: { en: 'Step Stuck', bn: 'ধাপে আটকে গেছে' },
    page_stuck: { en: 'Page Stuck', bn: 'পেজ আটকে আছে' },
    frozen: { en: 'Tab Frozen', bn: 'ট্যাব ফ্রিজ' },
    stuck_loading: { en: 'Stuck Loading', bn: 'লোডিং আটকে আছে' },
    crashed: { en: 'Tab Crashed', bn: 'ট্যাব ক্র্যাশ' },
    discarded: { en: 'Tab Discarded', bn: 'ট্যাব বন্ধ হয়েছিল' },
  };
  const fallbackLabel = reasonLabels[reasonKey] || { en: 'Page Stuck', bn: 'পেজ আটকে গেছে' };
  const info = {
    url: safeUrl,
    reason: reasonKey,
    reasonEn: String(meta.reasonEn || fallbackLabel.en).slice(0, 64),
    reasonBn: String(meta.reasonBn || fallbackLabel.bn).slice(0, 64),
    tabId: Number(meta.tabId || 0),
    profileId: String(meta.profileId || ''),
    profileLabel: String(meta.profileLabel || ''),
    capturedAt: now,
  };
  const prevStuckStore = await chrome.storage.local.get(['stuckUrlHistory']).catch(() => ({}));
  const prevHistory = Array.isArray(prevStuckStore.stuckUrlHistory) ? prevStuckStore.stuckUrlHistory : [];
  const nextHistory = [
    info,
    ...prevHistory.filter((item) => item && typeof item.url === 'string' && item.url !== safeUrl),
  ].slice(0, 5);
  await chrome.storage.local.set({
    lastStuckPageUrl: safeUrl,
    autoStuckPageInfo: info,
    stuckUrlHistory: nextHistory,
  }).catch(() => {});
  return info;
}

async function reloadTabForWatchdog(tab, reason, staleSec, cfg, stageInfo) {
  const now = Date.now();
  const stuckCandidateUrl = String(tab.url || tab.pendingUrl || stageInfo?.url || '');
  if (reason !== 'manual' && stuckCandidateUrl) {
    recordAutoStuckPageUrlBg(stuckCandidateUrl, reason, {
      tabId: tab.id,
      profileId: stageInfo?.profileId || tabProfileMap.get(tab.id) || '',
      profileLabel: stageInfo?.profileLabel || '',
    }).catch(() => {});
  }
  const prevHist = (tabReloadHistoryMap.get(tab.id) || []).filter((ts) => now - ts < 600000);
  const lastReloadAt = prevHist.length > 0 ? Math.max(...prevHist) : 0;
  if (reason !== 'manual') {
    if (lastReloadAt > 0 && now - lastReloadAt < cfg.reloadCooldownSec * 1000) return false;
    if (prevHist.length >= cfg.maxReloadsPerTab) return false;
  }

  let ok = false;
  try {
    await chrome.tabs.reload(tab.id, { bypassCache: cfg.bypassCache !== false });
    ok = true;
    prevHist.push(now);
    tabReloadHistoryMap.set(tab.id, prevHist);
    tabLoadingSinceMap.set(tab.id, now);
    if (stageInfo) {
      stageInfo.updatedAt = now;
      tabStageMap.set(tab.id, stageInfo);
      persistLiveTabStages();
    }
  } catch (_e) {
    ok = false;
  }

  const profileId = stageInfo?.profileId || tabProfileMap.get(tab.id) || '';
  const profileLabel = stageInfo?.profileLabel || ('Tab #' + tab.id);
  await recordWatchdogRecovery({
    id: 'wd-' + now + '-' + Math.random().toString(36).slice(2, 6),
    tabId: tab.id,
    profileId,
    profileLabel,
    reason,
    staleSec: Math.max(0, Math.round(staleSec || 0)),
    url: String(tab.url || ''),
    ok,
    ts: now,
  });

  if (ok) {
    await appendBgLog(
      'WATCHDOG recovered ' + profileLabel + ' (tab #' + tab.id + ') — reason: ' + reason +
      (staleSec > 0 ? ' (' + staleSec + 's unresponsive)' : '')
    );
    if (reason !== 'manual') {
      await safeNotify(
        'IVAC Tab Auto-Recovered',
        profileLabel + ' (tab #' + tab.id + ') reloaded automatically (' + reason + ').',
        1
      );
    }
  }
  return ok;
}

const tabKeepAliveAtMap = new Map();
let lastPreDropReloginAlertAt = 0;

function isBstKeepAliveWindow(nowMs) {
  const bst = new Date(nowMs + 6 * 60 * 60 * 1000);
  const sec = bst.getUTCHours() * 3600 + bst.getUTCMinutes() * 60 + bst.getUTCSeconds();
  // 11:45:00 to 14:30:00 BST (UTC+6)
  return sec >= 11 * 3600 + 45 * 60 && sec <= 14 * 3600 + 30 * 60;
}

async function runPreDropSessionKeepAlive(ivacTabs, now) {
  if (!isBstKeepAliveWindow(now)) return;
  const bst = new Date(now + 6 * 60 * 60 * 1000);
  const bstSec = bst.getUTCHours() * 3600 + bst.getUTCMinutes() * 60 + bst.getUTCSeconds();
  const isPreNoon = bstSec < 12 * 3600;
  for (const tab of ivacTabs) {
    if (!tab || !tab.id || tab.status === 'loading') continue;
    const rawUrl = String(tab.url || '').toLowerCase();
    if (!rawUrl.includes('appointment.ivacbd.com')) continue;
    if (rawUrl.includes('/login') || rawUrl.includes('/signin') || rawUrl.includes('payment') || rawUrl.includes('pay')) continue;
    const lastPing = Number(tabKeepAliveAtMap.get(tab.id) || 0);
    if (now - lastPing < 4 * 60 * 1000) continue; // gentle 4-minute interval per tab
    tabKeepAliveAtMap.set(tab.id, now);
    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: async () => {
          try {
            const resp = await fetch(window.location.origin + '/', {
              method: 'HEAD',
              credentials: 'include',
              cache: 'no-store',
            });
            const redir = String(resp.url || '').toLowerCase();
            return {
              status: resp.status,
              redirectedToLogin: redir.includes('/login') || redir.includes('/signin'),
            };
          } catch (_e) {
            return { status: 0, redirectedToLogin: false };
          }
        },
      });
      const r = results && results[0] && results[0].result;
      if (r && (r.redirectedToLogin || r.status === 401 || r.status === 403)) {
        if (isPreNoon && now - lastPreDropReloginAlertAt > 3 * 60 * 1000) {
          lastPreDropReloginAlertAt = now;
          const pId = tabProfileMap.get(tab.id) || 'IVAC';
          chrome.notifications?.create(`preDropSession_${now}`, {
            type: 'basic',
            iconUrl: 'icons/icon128.png',
            title: 'Pre-12:00 Session Expired',
            message: `Profile ${pId} needs re-login before the 12:00 PM BST slot drop!`,
            priority: 2,
          });
        }
      }
    } catch (_e) {}
  }
}

async function runTabRecoveryWatchdog(_source) {
  if (tabWatchdogBusy) return { ok: true, skipped: true, recovered: 0 };
  tabWatchdogBusy = true;
  let recovered = 0;
  try {
    const s = await chrome.storage.local.get(['tabWatchdogConfig', 'tabWatchdogState']);
    const cfg = sanitizeWatchdogCfg(s.tabWatchdogConfig);
    const tabs = await chrome.tabs.query({}).catch(() => []);
    const ivacTabs = tabs.filter((t) => {
      if (!t || !t.id) return false;
      const u = String(t.url || t.pendingUrl || '').toLowerCase();
      return (
        isPortalUrl(t.url || t.pendingUrl || '') ||
        (tabProfileMap.has(t.id) && (u.startsWith('chrome-error://') || u.startsWith('chrome://crash')))
      );
    });

    const now = Date.now();
    for (const tab of ivacTabs) {
      // Keepalive: prevent Chrome Memory Saver from discarding active IVAC / payment tabs in background
      if (tab.autoDiscardable !== false && tab.id) {
        try {
          chrome.tabs.update(tab.id, { autoDiscardable: false }).catch(() => {});
        } catch (_e) {}
      }
      if (tab.status === 'loading') {
        if (!tabLoadingSinceMap.has(tab.id)) tabLoadingSinceMap.set(tab.id, now);
      } else {
        tabLoadingSinceMap.delete(tab.id);
      }
    }
    // Gentle 4-minute session keep-alive during 11:45-14:30 BST window
    runPreDropSessionKeepAlive(ivacTabs, now).catch(() => {});

    const prevState = s.tabWatchdogState && typeof s.tabWatchdogState === 'object' ? s.tabWatchdogState : {};
    await chrome.storage.local.set({
      tabWatchdogState: {
        enabled: cfg.enabled,
        lastScanAt: now,
        totalRecoveries: Number(prevState.totalRecoveries || 0),
        frozenDetected: Number(prevState.frozenDetected || 0),
        crashedDetected: Number(prevState.crashedDetected || 0),
        trackedTabCount: ivacTabs.length,
      },
    }).catch(() => {});

    if (!cfg.enabled) {
      return { ok: true, enabled: false, tracked: ivacTabs.length, recovered: 0 };
    }

    for (const tab of ivacTabs) {
      const stageInfo = tabStageMap.get(tab.id) || null;
      const tabUrl = String(tab.url || tab.pendingUrl || '');
      if (isProtectedTabUrlOrStage(tabUrl, stageInfo)) {
        // Never reload active payment/checkout tabs, but DO auto-capture their URL if loading/stalled!
        const pLoadSince = tabLoadingSinceMap.get(tab.id) || 0;
        const pLoadSec = tab.status === 'loading' && pLoadSince > 0 ? Math.floor((now - pLoadSince) / 1000) : 0;
        const pLastHb = Number(stageInfo?.updatedAt || 0);
        const pStaleSec = pLastHb > 0 ? Math.floor((now - pLastHb) / 1000) : 0;
        if (pLoadSec >= 12 || pStaleSec >= 22) {
          recordAutoStuckPageUrlBg(tabUrl, 'payment_stuck', {
            tabId: tab.id,
            profileId: stageInfo?.profileId || tabProfileMap.get(tab.id) || '',
            profileLabel: stageInfo?.profileLabel || '',
            reasonEn: pLoadSec >= 12 ? `Payment loading (${pLoadSec}s)` : 'Payment page stuck',
            reasonBn: pLoadSec >= 12 ? `পেমেন্ট লোডিং (${pLoadSec}s)` : 'পেমেন্ট পেজ আটকে আছে',
          }).catch(() => {});
        }
        continue;
      }

      const uLower = tabUrl.toLowerCase();
      if (uLower.startsWith('chrome-error://') || uLower.startsWith('chrome://crash')) {
        if (await reloadTabForWatchdog(tab, 'crashed', 0, cfg, stageInfo)) recovered += 1;
        continue;
      }

      if (tab.discarded) {
        if (await reloadTabForWatchdog(tab, 'discarded', 0, cfg, stageInfo)) recovered += 1;
        continue;
      }

      const loadSince = tabLoadingSinceMap.get(tab.id) || 0;
      if (tab.status === 'loading' && loadSince > 0) {
        const loadSec = Math.floor((now - loadSince) / 1000);
        if (loadSec >= cfg.freezeTimeoutSec) {
          if (await reloadTabForWatchdog(tab, 'stuck_loading', loadSec, cfg, stageInfo)) recovered += 1;
          continue;
        }
      }

      const lastHb = Number(stageInfo?.updatedAt || 0);
      if (lastHb > 0) {
        const staleSec = Math.floor((now - lastHb) / 1000);
        if (staleSec >= cfg.freezeTimeoutSec) {
          const alive = await pingTabAlive(tab.id, 2500);
          if (alive) {
            stageInfo.updatedAt = Date.now();
            tabStageMap.set(tab.id, stageInfo);
            persistLiveTabStages();
          } else {
            if (await reloadTabForWatchdog(tab, 'frozen', staleSec, cfg, stageInfo)) recovered += 1;
          }
        }
      }
    }

    return { ok: true, enabled: true, tracked: ivacTabs.length, recovered };
  } finally {
    tabWatchdogBusy = false;
  }
}

function ensureTabWatchdogRunning() {
  try {
    chrome.alarms.create('tabWatchdogAlarm', { periodInMinutes: 0.5 }, () => {
      if (chrome.runtime.lastError) {
        try { chrome.alarms.create('tabWatchdogAlarm', { periodInMinutes: 1 }); } catch (_e) {}
      }
    });
  } catch (_e) {}
  if (!tabWatchdogTimer) {
    tabWatchdogTimer = setInterval(() => {
      runTabRecoveryWatchdog('interval').catch(() => {});
    }, 15000);
  }
}
ensureTabWatchdogRunning();

function persistLiveTabStages() {
  try {
    const obj = {};
    for (const [tid, info] of tabStageMap.entries()) {
      obj[String(tid)] = info;
    }
    chrome.storage.local.set({ liveTabStages: obj }).catch(() => {});
  } catch (_e) {}
}

try {
  chrome.tabs.onRemoved.addListener((tabId) => {
    tabProfileMap.delete(tabId);
    tabLoadingSinceMap.delete(tabId);
    tabReloadHistoryMap.delete(tabId);
    if (tabStageMap.delete(tabId)) {
      persistLiveTabStages();
    }
  });
} catch (_e) {}

function waitForTabComplete(tabId, timeoutMs) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      try { chrome.tabs.onUpdated.removeListener(onUpd); } catch (_e) {}
      resolve(null);
    }, timeoutMs || 9000);
    function onUpd(tid, info) {
      if (tid === tabId && info.status === 'complete') {
        clearTimeout(timer);
        try { chrome.tabs.onUpdated.removeListener(onUpd); } catch (_e) {}
        setTimeout(resolve, 450);
      }
    }
    try {
      chrome.tabs.onUpdated.addListener(onUpd);
    } catch (_e) {
      clearTimeout(timer);
      setTimeout(resolve, 1200);
    }
  });
}

function findBoundTabForProfile(tabs, profileId) {
  if (!profileId) return null;
  for (const [tid, pid] of tabProfileMap.entries()) {
    if (pid === profileId) {
      const match = tabs.find((t) => t.id === tid && isPortalUrl(t.url));
      if (match) return match;
      tabProfileMap.delete(tid);
    }
  }
  return null;
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || !msg.type) {
    safeReply(sendResponse, { ok: false, error: 'Missing message type' });
    return false;
  }

  if (msg.type === 'TOGGLE_APP_POWER') {
    return runMessageAsync(async () => {
      const enabled = Boolean(msg.enabled);
      const updates = { appEnabled: enabled };
      if (!enabled) {
        updates.ivacState = 'stopped';
        updates.stageLabel = 'Powered OFF';
        stopFastPoll();
        updateBadge('off');
      } else {
        updates.stageLabel = 'Idle · Ready';
        startFastPoll();
        updateBadge('idle');
      }
      await chrome.storage.local.set(updates);
      await broadcastToPortalTabs({ type: 'EXT_STATE_CHANGED', state: enabled ? 'idle' : 'stopped', appEnabled: enabled });
      return { ok: true };
    }, sendResponse);
  }

  if (msg.type === 'OPEN_IVAC_TAB') {
    return runMessageAsync(async () => {
      const tabs = await chrome.tabs.query({});
      const existing = tabs.find((t) => t.id && isPortalUrl(t.url));
      if (existing && existing.id) {
        await chrome.tabs.update(existing.id, { active: true });
      } else {
        await chrome.tabs.create({ url: 'https://appointment.ivacbd.com/signin' });
      }
      return { ok: true };
    }, sendResponse);
  }

  if (msg.type === 'OPEN_PROFILE_TAB') {
    return runMessageAsync(async () => {
      const prof = msg.profile || null;
      const profileId = String(msg.profileId || prof?.id || '');
      const rawTargetUrl = String(msg.url || 'https://appointment.ivacbd.com/signin');
      const targetUrl = isPortalUrl(rawTargetUrl) ? rawTargetUrl : 'https://appointment.ivacbd.com/signin';
      if (prof || profileId) {
        await chrome.storage.local.set({
          ...(prof ? { activeProfile: prof } : {}),
          ...(profileId ? { activeProfileId: profileId } : {}),
        });
      }
      const tabs = await chrome.tabs.query({});
      let targetTab = findBoundTabForProfile(tabs, profileId);
      if (targetTab && targetTab.id) {
        await chrome.tabs.update(targetTab.id, { active: true });
        if (targetTab.windowId) {
          await chrome.windows.update(targetTab.windowId, { focused: true }).catch(() => {});
        }
      } else {
        targetTab = await chrome.tabs.create({ url: targetUrl, active: true });
      }
      if (targetTab?.id && profileId) {
        tabProfileMap.set(targetTab.id, profileId);
      }
      return { ok: Boolean(targetTab?.id), tabId: targetTab?.id || null, url: targetTab?.url || targetUrl };
    }, sendResponse);
  }

  if (msg.type === 'GET_BOUND_TABS') {
    return runMessageAsync(async () => {
      const tabs = await chrome.tabs.query({});
      const bindings = {};
      for (const tab of tabs) {
        if (!tab.id || !isPortalUrl(tab.url)) continue;
        const pid = tabProfileMap.get(tab.id);
        if (pid) {
          bindings[pid] = { tabId: tab.id, url: tab.url, active: Boolean(tab.active) };
        }
      }
      return { ok: true, bindings };
    }, sendResponse);
  }

  if (msg.type === 'CAPTURE_IVAC_COOKIES') {
    return runMessageAsync(async () => {
      if (!chrome.cookies || typeof chrome.cookies.getAll !== 'function') {
        return { ok: false, count: 0, json: '', error: 'cookies_permission_missing' };
      }
      const list = await chrome.cookies.getAll({ domain: 'ivacbd.com' });
      if (!Array.isArray(list) || list.length === 0) {
        return { ok: false, count: 0, json: '', error: 'no_ivac_cookies' };
      }
      const serialized = list.map((c) => ({
        name: c.name,
        value: c.value,
        domain: c.domain,
        path: c.path,
        secure: Boolean(c.secure),
        httpOnly: Boolean(c.httpOnly),
        ...(typeof c.expirationDate === 'number' ? { expirationDate: c.expirationDate } : {}),
      }));
      return {
        ok: true,
        count: serialized.length,
        json: JSON.stringify(serialized, null, 2),
      };
    }, sendResponse);
  }

  if (msg.type === 'CAPTURE_URL_COOKIES') {
    return runMessageAsync(async () => {
      if (!chrome.cookies || typeof chrome.cookies.getAll !== 'function') {
        return { ok: false, count: 0, json: '', header: '', error: 'cookies_permission_missing' };
      }
      const normalizeSafeHttp = (raw) => {
        const trimmed = String(raw || '').trim();
        if (!trimmed) return '';
        if (/^(javascript|data|vbscript|file|blob):/i.test(trimmed)) return '';
        const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : 'https://' + trimmed;
        try {
          const parsed = new URL(candidate);
          if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
          if (!parsed.hostname || !parsed.hostname.includes('.')) return '';
          return parsed.toString();
        } catch {
          return '';
        }
      };
      const safeUrl = normalizeSafeHttp(msg.url);
      const collected = [];
      if (safeUrl) {
        try {
          const byUrl = await chrome.cookies.getAll({ url: safeUrl });
          if (Array.isArray(byUrl)) collected.push(...byUrl);
        } catch {}
      }
      let shouldIncludeIvac = !safeUrl;
      if (safeUrl) {
        try {
          const host = new URL(safeUrl).hostname.toLowerCase();
          if (host === 'ivacbd.com' || host.endsWith('.ivacbd.com')) {
            shouldIncludeIvac = true;
          }
        } catch {}
      }
      if (shouldIncludeIvac || collected.length === 0) {
        try {
          const ivacList = await chrome.cookies.getAll({ domain: 'ivacbd.com' });
          if (Array.isArray(ivacList)) collected.push(...ivacList);
        } catch {}
      }
      const seen = new Set();
      const deduped = [];
      for (const c of collected) {
        const key = `${c.domain || ''}|${c.path || '/'}|${c.name || ''}`;
        if (seen.has(key)) continue;
        seen.add(key);
        deduped.push({
          name: c.name,
          value: c.value,
          domain: c.domain,
          path: c.path,
          secure: Boolean(c.secure),
          httpOnly: Boolean(c.httpOnly),
          ...(typeof c.expirationDate === 'number' ? { expirationDate: c.expirationDate } : {}),
        });
      }
      if (deduped.length === 0) {
        return { ok: false, count: 0, json: '', header: '', url: safeUrl, error: 'no_cookies_found' };
      }
      const header = deduped.map((c) => `${c.name}=${c.value}`).join('; ');
      return {
        ok: true,
        count: deduped.length,
        json: JSON.stringify(deduped, null, 2),
        header,
        url: safeUrl,
      };
    }, sendResponse);
  }

  if (msg.type === 'OPEN_URL_NEW_TAB') {
    return runMessageAsync(async () => {
      const trimmed = String(msg.url || '').trim();
      if (!trimmed || /^(javascript|data|vbscript|file|blob):/i.test(trimmed)) {
        return { ok: false, error: 'invalid_url' };
      }
      const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : 'https://' + trimmed;
      let safeUrl = '';
      try {
        const parsed = new URL(candidate);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          return { ok: false, error: 'unsupported_protocol' };
        }
        if (!parsed.hostname || !parsed.hostname.includes('.')) {
          return { ok: false, error: 'invalid_host' };
        }
        safeUrl = parsed.toString();
      } catch {
        return { ok: false, error: 'invalid_url' };
      }
      const tab = await chrome.tabs.create({ url: safeUrl, active: true });
      return { ok: true, tabId: (tab && tab.id) || 0, url: safeUrl };
    }, sendResponse);
  }

  if (msg.type === 'OPEN_URL_WITH_COOKIES') {
    return runMessageAsync(async () => {
      const safeUrl = normalizeSafeHttpUrlBg(msg.url);
      if (!safeUrl) {
        return { ok: false, error: 'invalid_url', restoredCookies: 0 };
      }
      let restoredCookies = 0;
      if (chrome.cookies && typeof chrome.cookies.getAll === 'function' && typeof chrome.cookies.set === 'function') {
        const collected = [];
        const targetParsed = new URL(safeUrl);
        try {
          const byUrl = await chrome.cookies.getAll({ url: safeUrl });
          if (Array.isArray(byUrl)) collected.push(...byUrl);
        } catch {}
        try {
          const ivacList = await chrome.cookies.getAll({ domain: 'ivacbd.com' });
          if (Array.isArray(ivacList)) collected.push(...ivacList);
        } catch {}
        try {
          const snapStore = await chrome.storage.local.get(['livePaymentRecoverySnapshot', 'activeProfile']);
          const snapCookies = snapStore?.livePaymentRecoverySnapshot?.cookies;
          if (Array.isArray(snapCookies)) collected.push(...snapCookies);
          const rawCookieStr = String(msg.cookieString || snapStore?.activeProfile?.cookieString || '').trim();
          if (rawCookieStr) {
            if (rawCookieStr.startsWith('[')) {
              try {
                const parsedArr = JSON.parse(rawCookieStr);
                if (Array.isArray(parsedArr)) collected.push(...parsedArr);
              } catch {}
            } else {
              const pairs = rawCookieStr.split(';');
              for (const p of pairs) {
                const idx = p.indexOf('=');
                if (idx <= 0) continue;
                const name = p.slice(0, idx).trim();
                const value = p.slice(idx + 1).trim();
                if (!name) continue;
                collected.push({
                  name,
                  value,
                  domain: targetParsed.hostname,
                  path: '/',
                  secure: targetParsed.protocol === 'https:',
                  httpOnly: false,
                });
              }
            }
          }
        } catch {}

        const seen = new Set();
        for (const c of collected) {
          if (!c || !c.name) continue;
          const key = `${c.domain || targetParsed.hostname}|${c.path || '/'}|${c.name}`;
          if (seen.has(key)) continue;
          seen.add(key);
          try {
            const cookieDomain = String(c.domain || targetParsed.hostname).replace(/^\./, '');
            const scheme = c.secure === false ? 'http' : 'https';
            const cookieUrl = `${scheme}://${cookieDomain}${c.path || '/'}`;
            const details = {
              url: cookieUrl,
              name: String(c.name),
              value: String(c.value || ''),
              path: String(c.path || '/'),
              secure: Boolean(c.secure !== false),
              httpOnly: Boolean(c.httpOnly),
            };
            if (c.domain && String(c.domain).startsWith('.')) {
              details.domain = String(c.domain);
            }
            if (typeof c.expirationDate === 'number' && c.expirationDate > Date.now() / 1000) {
              details.expirationDate = c.expirationDate;
            }
            await chrome.cookies.set(details);
            restoredCookies += 1;
          } catch {}
        }
      }
      const tab = await chrome.tabs.create({ url: safeUrl, active: true });
      await appendBgLog(`Opened ${safeUrl} in new tab with ${restoredCookies} session cookie(s) injected.`);
      return { ok: true, tabId: (tab && tab.id) || 0, restoredCookies, url: safeUrl };
    }, sendResponse);
  }

  if (msg.type === 'GET_ACTIVE_LIVE_TAB_URL') {
    return runMessageAsync(async () => {
      try {
        const tabs = await chrome.tabs.query({});
        const httpTabs = (tabs || []).filter((t) => t && typeof t.url === 'string' && /^https?:\/\//i.test(t.url));
        const payRe = /pay|payment|checkout|gateway|bkash|nagad|sslcommerz|shurjopay|upay|rocket/i;
        const ivacRe = /ivacbd\.com/i;
        const pick =
          httpTabs.find((t) => payRe.test(t.url) && t.active) ||
          httpTabs.find((t) => payRe.test(t.url)) ||
          httpTabs.find((t) => ivacRe.test(t.url) && t.active) ||
          httpTabs.find((t) => ivacRe.test(t.url)) ||
          httpTabs.find((t) => t.active) ||
          null;
        if (pick && pick.url) {
          const safeUrl = normalizeSafeHttpUrlBg(pick.url);
          if (safeUrl) {
            return { ok: true, url: safeUrl, tabId: pick.id || 0, title: String(pick.title || '') };
          }
        }
      } catch {}
      return { ok: false, url: '' };
    }, sendResponse);
  }

  if (msg.type === 'STOP_PAYMENT_ALARM') {
    return runMessageAsync(async () => {
      await chrome.storage.local.set({ stopPaymentAlarmNonce: Date.now() }).catch(() => {});
      return { ok: true };
    }, sendResponse);
  }

  if (msg.type === 'HIT_LIVE_SIGNIN') {
    return runMessageAsync(async () => {
      const prof = msg.profile || null;
      const profileId = String(msg.profileId || prof?.id || '');
      const pairCode = String(msg.pairingCode || prof?.androidPairingCode || '').trim().toUpperCase();
      const prev = await chrome.storage.local.get(['allPairingCodes']);
      const mergedCodes = Array.from(
        new Set([...(Array.isArray(prev.allPairingCodes) ? prev.allPairingCodes : []), pairCode].filter(Boolean))
      );
      await chrome.storage.local.set({
        appEnabled: true,
        autoOtpSync: true,
        ...(prof ? { activeProfile: prof } : {}),
        ...(profileId ? { activeProfileId: profileId, lastSignInProfileId: profileId } : {}),
        ...(pairCode ? { pairingCode: pairCode } : {}),
        ...(mergedCodes.length > 0 ? { allPairingCodes: mergedCodes } : {}),
      });
      startFastPoll();

      const tabs = await chrome.tabs.query({});
      let targetTab = findBoundTabForProfile(tabs, profileId);
      if (!targetTab) {
        const ivacTabs = tabs.filter((t) => t.id && isAppointmentUrl(t.url));
        const unbound = ivacTabs.find((t) => !tabProfileMap.has(t.id) || tabProfileMap.get(t.id) === profileId);
        targetTab = unbound || (ivacTabs.length === 1 && !profileId ? ivacTabs[0] : null);
      }

      let newlyCreated = false;
      if (targetTab && targetTab.id) {
        await chrome.tabs.update(targetTab.id, { active: true });
        if (targetTab.windowId) {
          await chrome.windows.update(targetTab.windowId, { focused: true }).catch(() => {});
        }
      } else {
        targetTab = await chrome.tabs.create({ url: 'https://appointment.ivacbd.com/signin', active: true });
        newlyCreated = true;
      }

      if (!targetTab?.id) {
        return { ok: false, error: 'Could not open appointment.ivacbd.com/signin tab' };
      }

      if (profileId) {
        tabProfileMap.set(targetTab.id, profileId);
      }

      if (newlyCreated || targetTab.status !== 'complete') {
        await waitForTabComplete(targetTab.id, 9000);
      }

      const res = await sendToTabWithAutoInject(targetTab.id, {
        type: 'EXT_HIT_SIGNIN',
        profile: prof,
      });
      return { ok: true, tabId: targetTab.id, ...(res || {}) };
    }, sendResponse);
  }

  if (msg.type === 'HIT_MULTI_LIVE_SIGNIN') {
    return runMessageAsync(async () => {
      const items = Array.isArray(msg.items) ? msg.items.filter((x) => x && x.profile) : [];
      if (items.length === 0) return { ok: false, error: 'No profiles selected' };

      const prev = await chrome.storage.local.get(['allPairingCodes']);
      const incomingCodes = items
        .map((x) => String(x.pairingCode || x.profile?.androidPairingCode || '').trim().toUpperCase())
        .filter(Boolean);
      const mergedCodes = Array.from(
        new Set([...(Array.isArray(prev.allPairingCodes) ? prev.allPairingCodes : []), ...incomingCodes])
      );

      await chrome.storage.local.set({
        appEnabled: true,
        autoOtpSync: true,
        activeProfile: items[0].profile,
        activeProfileId: items[0].profileId || items[0].profile?.id || '',
        lastSignInProfileId: items[0].profileId || items[0].profile?.id || '',
        ...(mergedCodes.length > 0 ? { allPairingCodes: mergedCodes, pairingCode: mergedCodes[0] } : {}),
      });
      startFastPoll();

      const tabs = await chrome.tabs.query({});
      const ivacTabs = tabs.filter((t) => t.id && isAppointmentUrl(t.url));
      const usedTabIds = new Set();

      const assignments = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const pid = String(item.profileId || item.profile?.id || '');
        let assigned = findBoundTabForProfile(ivacTabs, pid);
        if (assigned && usedTabIds.has(assigned.id)) assigned = null;

        if (!assigned) {
          assigned = ivacTabs.find(
            (t) => t.id && !usedTabIds.has(t.id) && (!tabProfileMap.has(t.id) || tabProfileMap.get(t.id) === pid)
          ) || null;
        }

        let newlyCreated = false;
        if (!assigned) {
          assigned = await chrome.tabs.create({
            url: 'https://appointment.ivacbd.com/signin',
            active: i === 0,
          });
          newlyCreated = true;
        }

        if (assigned?.id) {
          usedTabIds.add(assigned.id);
          if (pid) tabProfileMap.set(assigned.id, pid);
          assignments.push({ tab: assigned, newlyCreated, item });
        }
      }

      const results = await Promise.all(
        assignments.map(async ({ tab, newlyCreated, item }) => {
          if (newlyCreated || tab.status !== 'complete') {
            await waitForTabComplete(tab.id, 9500);
          }
          const res = await sendToTabWithAutoInject(tab.id, {
            type: 'EXT_HIT_SIGNIN',
            profile: item.profile,
          });
          return { profileId: item.profileId, tabId: tab.id, ok: Boolean(res?.ok), ...(res || {}) };
        })
      );

      await appendBgLog(`Multi-Tab Sign-In HIT dispatched across ${results.length} live IVAC tab(s) simultaneously.`);
      return { ok: true, count: results.length, results };
    }, sendResponse);
  }

  if (msg.type === 'GET_PORTAL_STATUS') {
    return runMessageAsync(async () => {
      const tabs = await chrome.tabs.query({});
      const matching = tabs.filter((t) => t.id && isPortalUrl(t.url));
      return { ok: true, connected: matching.length > 0, count: matching.length };
    }, sendResponse);
  }

  if (msg.type === 'START_ASSISTANT') {
    return runMessageAsync(async () => {
      const prev = await chrome.storage.local.get(['ivacState', 'activeProfileId']);
      const updates = {
        appEnabled: true,
        ivacState: 'running',
        stageLabel: 'Running · Starting automation',
        autoOtpSync: true,
        autoAdvanceSteps: true,
        autoFillOnLoad: true,
      };
      if (msg.profileId) updates.activeProfileId = msg.profileId;
      if (msg.profile) updates.activeProfile = msg.profile;
      if (msg.pairingCode) updates.pairingCode = String(msg.pairingCode).trim().toUpperCase();
      if (msg.relayBaseUrl) updates.relayBaseUrl = String(msg.relayBaseUrl).trim().replace(/\/+$/, '');

      await chrome.storage.local.set(updates);
      updateBadge('running');
      startFastPoll();
      const portalTabs = await broadcastToPortalTabs({
        type: 'EXT_STATE_CHANGED',
        state: 'running',
        profile: msg.profile || null,
        appEnabled: true,
        forceAutoSignIn: true,
        alreadyRunning: prev.ivacState === 'running' && (!msg.profileId || prev.activeProfileId === msg.profileId),
      });
      return { ok: true, portalTabs };
    }, sendResponse);
  }

  if (msg.type === 'PAUSE_ASSISTANT') {
    return runMessageAsync(async () => {
      await chrome.storage.local.set({ ivacState: 'paused', stageLabel: 'Paused' });
      updateBadge('paused');
      await broadcastToPortalTabs({ type: 'EXT_STATE_CHANGED', state: 'paused' });
      return { ok: true };
    }, sendResponse);
  }

  if (msg.type === 'STOP_ASSISTANT') {
    return runMessageAsync(async () => {
      await chrome.storage.local.set({ ivacState: 'stopped', stageLabel: 'Stopped' });
      updateBadge('stopped');
      await broadcastToPortalTabs({ type: 'EXT_STATE_CHANGED', state: 'stopped' });
      return { ok: true };
    }, sendResponse);
  }

  if (msg.type === 'SET_PAIRING_CODE') {
    return runMessageAsync(async () => {
      const nextCode = String(msg.pairingCode || '').trim().toUpperCase();
      await chrome.storage.local.set({ pairingCode: nextCode, lastOtpTs: 0, lastOtpId: '' });
      startFastPoll();
      const res = await pollAndroidOtp();
      return { ok: res.ok !== false, error: res.error };
    }, sendResponse);
  }

  if (msg.type === 'TEST_RELAY_SERVER') {
    return runMessageAsync(() => testRelayServer(msg.relayBaseUrl), sendResponse);
  }

  if (msg.type === 'POLL_OTP_NOW') {
    return runMessageAsync(() => pollAndroidOtp(), sendResponse);
  }

  if (msg.type === 'CHECK_SMS_OTP_BRIDGE') {
    return runMessageAsync(() => checkSmsOtpBridge(msg.pairingCode, msg.relayBaseUrl), sendResponse);
  }

  if (msg.type === 'PUSH_TEST_OTP_BRIDGE') {
    return runMessageAsync(() => pushTestOtpBridge(msg), sendResponse);
  }

  if (msg.type === 'SET_RELAY_BASE_URL') {
    return runMessageAsync(async () => {
      const nextUrl = String(msg.relayBaseUrl || '').trim().replace(/\/+$/, '');
      if (nextUrl) {
        await chrome.storage.local.set({ relayBaseUrl: nextUrl }).catch(() => {});
      }
      return testRelayServer(nextUrl || undefined);
    }, sendResponse);
  }

  if (msg.type === 'TOGGLE_AUTO_OTP') {
    if (msg.enabled) startFastPoll();
    else stopFastPoll();
    safeReply(sendResponse, { ok: true });
    return false;
  }

  if (msg.type === 'FILL_OTP_ACTIVE_TAB') {
    return runMessageAsync(async () => {
      const cleanOtp = String(msg.otpCode || '').trim();
      const forceManual = msg.forceManual !== false;
      const source = msg.source || (forceManual ? 'manual' : 'auto');
      const profileId = String(msg.profileId || '');
      if (cleanOtp) {
        const ts = Date.now();
        await chrome.storage.local
          .set({
            lastReceivedOtp: {
              id: `${source}-${cleanOtp}-${ts}`,
              otpCode: cleanOtp,
              sender: source === 'manual' ? 'Manual Entry' : 'Extension',
              kind: 'login',
              receivedAt: ts,
              source,
              forceManual,
              consumed: false,
              skipAutoListener: true,
            },
          })
          .catch(() => {});
      }
      if (profileId) {
        const tabs = await chrome.tabs.query({});
        const boundTab = findBoundTabForProfile(tabs, profileId);
        if (boundTab?.id) {
          const res = await sendToTabWithAutoInject(boundTab.id, {
            type: 'EXT_FILL_OTP',
            otp: cleanOtp,
            autoSubmit: msg.autoSubmit !== false,
            forceManual,
            source,
            targetProfileId: profileId,
          });
          if (res && res.ok) return res;
        }
      }
      return injectOtpIntoActiveTab(cleanOtp, msg.autoSubmit !== false, { forceManual, source, targetProfileId: profileId });
    }, sendResponse);
  }

  if (msg.type === 'MARK_OTP_CONSUMED') {
    return runMessageAsync(async () => {
      const prev = await chrome.storage.local.get(['lastReceivedOtp', 'otpByProfile', 'lastSignInProfileId', 'activeProfileId']);
      const targetPid = String(msg.profileId || prev.lastSignInProfileId || prev.activeProfileId || '');
      const updates = {
        liveOtpTimerState: {
          profileId: targetPid,
          active: false,
          otpInputVisible: false,
          remainingSec: 0,
          expiresAt: null,
          expired: false,
          resendAvailable: false,
          updatedAt: Date.now(),
        },
      };
      // Only mark consumed on this exact profile's stored OTP — never wipe another profile's pending OTP!
      if (targetPid && prev.otpByProfile && typeof prev.otpByProfile === 'object' && prev.otpByProfile[targetPid]) {
        updates.otpByProfile = {
          ...prev.otpByProfile,
          [targetPid]: {
            ...prev.otpByProfile[targetPid],
            consumed: true,
            consumedAt: Date.now(),
          },
        };
      }
      if (
        prev.lastReceivedOtp &&
        typeof prev.lastReceivedOtp === 'object' &&
        (!targetPid || !prev.lastReceivedOtp.targetProfileId || String(prev.lastReceivedOtp.targetProfileId) === targetPid)
      ) {
        updates.lastReceivedOtp = {
          ...prev.lastReceivedOtp,
          consumed: true,
          consumedAt: Date.now(),
        };
      }
      await chrome.storage.local.set(updates).catch(() => {});
      try {
        chrome.notifications.clear('smp-otp-notif', () => {
          void chrome.runtime.lastError;
        });
      } catch (_e) {}
      return { ok: true };
    }, sendResponse);
  }

  if (msg.type === 'RESEND_OTP_ACTIVE_TAB') {
    return runMessageAsync(async () => {
      const tabs = await chrome.tabs.query({});
      const boundTab = findBoundTabForProfile(tabs, String(msg.profileId || ''));
      const targetTab =
        boundTab ||
        tabs.find((t) => t.id && isPortalUrl(t.url)) ||
        (await findTargetWebTab(true));

      if (!targetTab?.id || !isPortalUrl(targetTab.url)) {
        return { ok: false, error: 'Open IVAC tab first to resend OTP' };
      }
      const res = await sendToTabWithAutoInject(targetTab.id, {
        type: 'EXT_RESEND_OTP',
        profileId: msg.profileId || '',
        profile: msg.profile || null,
      });
      await appendBgLog(
        res && res.ok
          ? 'Resend OTP clicked on live IVAC server.'
          : `Resend OTP skipped: ${res?.reason || res?.error || 'button not active yet'}`
      );
      return res || { ok: false, error: 'No response from IVAC tab' };
    }, sendResponse);
  }

  if (msg.type === 'REPORT_LIVE_OTP_TIMER' && msg.state) {
    return runMessageAsync(async () => {
      const prev = await chrome.storage.local.get(['lastSignInProfileId', 'activeProfileId']);
      const nextState = {
        profileId: String(msg.state.profileId || prev.lastSignInProfileId || prev.activeProfileId || ''),
        active: Boolean(msg.state.active),
        otpInputVisible: Boolean(msg.state.otpInputVisible),
        remainingSec: Math.max(0, Number(msg.state.remainingSec) || 0),
        expiresAt: msg.state.expiresAt ? Number(msg.state.expiresAt) : null,
        expired: Boolean(msg.state.expired),
        resendAvailable: Boolean(msg.state.resendAvailable),
        resendButtonText: msg.state.resendButtonText ? String(msg.state.resendButtonText) : undefined,
        rawTimerText: msg.state.rawTimerText ? String(msg.state.rawTimerText) : undefined,
        portalUrl: msg.state.portalUrl ? String(msg.state.portalUrl) : undefined,
        updatedAt: Date.now(),
      };
      await chrome.storage.local.set({ liveOtpTimerState: nextState });
      return { ok: true };
    }, sendResponse);
  }

  if (msg.type === 'FILL_PIN_ACTIVE_TAB') {
    return runMessageAsync(
      () => fillPinOnActiveTab(msg.account, msg.pin, msg.expiry, msg.cvv),
      sendResponse
    );
  }

  if (msg.type === 'FILL_PROFILE_ACTIVE_TAB') {
    return runMessageAsync(
      () => fillProfileOnActiveTab(msg.profile, Boolean(msg.overwriteLogin)),
      sendResponse
    );
  }

  if (msg.type === 'ATTACH_PDF_ACTIVE_TAB') {
    return runMessageAsync(
      () => attachPdfOnActiveTab(msg.slotIndex, msg.fileName, msg.base64),
      sendResponse
    );
  }

  if (msg.type === 'PREPARE_EXT_RELOAD_AFTER_UPDATE') {
    return runMessageAsync(async () => {
      await chrome.storage.local.remove(['liveAutomationRules', 'liveRulesVersion']).catch(() => {});
      await chrome.storage.local.set({
        pendingUpdatedBuildId: String(msg.buildId || ''),
        lastUpdatedAt: Date.now(),
      }).catch(() => {});
      return { ok: true };
    }, sendResponse);
  }

  if (msg.type === 'SYNC_PROFILE_TO_TABS') {
    return runMessageAsync(async () => {
      await broadcastToPortalTabs({ type: 'EXT_PROFILE_UPDATED', profile: msg.profile });
      return { ok: true };
    }, sendResponse);
  }

  if (msg.type === 'SYNC_PDFS_TO_TABS') {
    return runMessageAsync(async () => {
      await broadcastToPortalTabs({
        type: 'EXT_PDFS_UPDATED',
        activeProfilePdfs: msg.activeProfilePdfs || null,
        forceConfirmContinue: Boolean(msg.forceConfirmContinue),
        autoUploadQueue: Boolean(msg.autoUploadQueue),
      });
      return { ok: true };
    }, sendResponse);
  }

  if (msg.type === 'HUNT_DATE_NOW') {
    return runMessageAsync(async () => {
      const targetProfileId = String(msg.profileId || '');
      const payload = {
        type: 'EXT_HUNT_DATE_NOW',
        profileId: targetProfileId,
        forceBook: msg.forceBook !== false,
      };
      const tabs = await chrome.tabs.query({});
      const boundTab = targetProfileId ? findBoundTabForProfile(tabs, targetProfileId) : null;
      const dateUrlRe = /time-slot|appointment[-_]?date|select[-_]?date|booking[-_]?date|schedule|slots?/i;
      const targetTabs = [];
      if (boundTab?.id && isAppointmentUrl(boundTab.url)) {
        targetTabs.push(boundTab);
      }
      for (const t of tabs) {
        if (!t?.id || !isAppointmentUrl(t.url)) continue;
        if (targetTabs.some((x) => x.id === t.id)) continue;
        if (dateUrlRe.test(t.url)) {
          targetTabs.push(t);
        }
      }
      if (targetTabs.length > 0) {
        let hitCount = 0;
        await Promise.all(
          targetTabs.map(async (t) => {
            try {
              const res = await sendToTabWithAutoInject(t.id, payload);
              if (res && res.ok) hitCount += 1;
            } catch (_e) {}
          })
        );
        return { ok: true, hitCount };
      }
      await broadcastToPortalTabs(payload);
      return { ok: true, hitCount: 0, broadcast: true };
    }, sendResponse);
  }

  if (msg.type === 'SYNC_SETTINGS_TO_TABS') {
    return runMessageAsync(async () => {
      await broadcastToPortalTabs({
        type: 'EXT_SETTINGS_UPDATED',
        autoFillOnLoad: msg.autoFillOnLoad !== false,
        autoAdvanceSteps: msg.autoAdvanceSteps !== false,
        showFloatingHud: msg.showFloatingHud !== false,
      });
      return { ok: true };
    }, sendResponse);
  }

  if (msg.type === 'REPORT_LIVE_STEP') {
    return runMessageAsync(async () => {
      const ts = Date.now();
      const stepEvent = {
        id: `step-${ts}-${Math.random().toString(36).slice(2, 6)}`,
        step: String(msg.step || 'auto'),
        detailEn: String(msg.detailEn || ''),
        detailBn: String(msg.detailBn || msg.detailEn || ''),
        level: msg.level || 'info',
        ts,
      };
      await chrome.storage.local.set({ liveStepEvent: stepEvent }).catch(() => {});
      if (stepEvent.detailEn) {
        await appendBgLog(stepEvent.detailEn);
      }
      return { ok: true };
    }, sendResponse);
  }

  if (msg.type === 'REPORT_TAB_STAGE') {
    return runMessageAsync(async () => {
      const tabId = sender?.tab?.id;
      if (!tabId) return { ok: false };
      const pid = String(msg.profileId || tabProfileMap.get(tabId) || '');
      if (pid) tabProfileMap.set(tabId, pid);
      const safeTabUrl = normalizeSafeHttpUrlBg(msg.url || sender?.tab?.url || '');
      const normalizedStage = String(msg.stage || 'signin').toLowerCase();
      tabStageMap.set(tabId, {
        tabId,
        profileId: pid,
        profileLabel: String(msg.profileLabel || ''),
        stage: String(msg.stage || 'signin'),
        url: safeTabUrl || String(msg.url || sender?.tab?.url || ''),
        hostname: String(msg.hostname || ''),
        hint: String(msg.hint || ''),
        captchaActive: Boolean(msg.captchaActive),
        errorCode: String(msg.errorCode || ''),
        retryCount: Number(msg.retryCount || 0),
        updatedAt: Date.now(),
      });
      persistLiveTabStages();
      if (safeTabUrl) {
        chrome.storage.local.set({ lastLiveIvacTabUrl: safeTabUrl }).catch(() => {});
        if (normalizedStage === 'error_recovery' || Boolean(msg.errorCode) || normalizedStage === 'captcha' || normalizedStage === 'payment') {
          const autoReason = normalizedStage === 'payment' ? 'payment_page' : 'page_stuck';
          const autoEn = msg.errorCode
            ? `HTTP ${msg.errorCode} error`
            : normalizedStage === 'captcha'
            ? 'Captcha waiting'
            : normalizedStage === 'payment'
            ? 'Payment Page'
            : 'Error / Recovery page';
          const autoBn = msg.errorCode
            ? `HTTP ${msg.errorCode} এরর`
            : normalizedStage === 'captcha'
            ? 'ক্যাপচা অপেক্ষমাণ'
            : normalizedStage === 'payment'
            ? 'পেমেন্ট পেজ'
            : 'এরর / আটকে যাওয়া পেজ';
          recordAutoStuckPageUrlBg(safeTabUrl, autoReason, {
            tabId,
            profileId: pid,
            profileLabel: String(msg.profileLabel || ''),
            reasonEn: autoEn,
            reasonBn: autoBn,
          }).catch(() => {});
        }
      }
      if (normalizedStage === 'signin' || normalizedStage === 'otp') {
        pollAndroidOtp().catch(() => {});
      }
      return { ok: true };
    }, sendResponse);
  }

  if (msg.type === 'CAPTCHA_ALERT') {
    return runMessageAsync(async () => {
      const tabId = sender?.tab?.id || 0;
      const alertObj = {
        id: `cap-${tabId}-${Date.now()}`,
        active: true,
        tabId,
        profileId: String(msg.profileId || tabProfileMap.get(tabId) || ''),
        profileLabel: String(msg.profileLabel || ''),
        url: String(msg.url || sender?.tab?.url || ''),
        ts: Date.now(),
      };
      await chrome.storage.local.set({ liveCaptchaAlert: alertObj }).catch(() => {});
      try {
        chrome.action.setBadgeText({ text: 'CAP' });
        chrome.action.setBadgeBackgroundColor({ color: '#f59e0b' });
      } catch (_e) {}
      await appendBgLog(`CAPTCHA alert on ${alertObj.profileLabel || 'IVAC tab'} — paused until solved.`);
      return { ok: true };
    }, sendResponse);
  }

  if (msg.type === 'CAPTCHA_CLEARED') {
    return runMessageAsync(async () => {
      const tabId = sender?.tab?.id || 0;
      await chrome.storage.local
        .set({
          liveCaptchaAlert: {
            id: `cap-clr-${tabId}-${Date.now()}`,
            active: false,
            tabId,
            profileId: String(msg.profileId || tabProfileMap.get(tabId) || ''),
            profileLabel: String(msg.profileLabel || ''),
            url: '',
            ts: Date.now(),
          },
        })
        .catch(() => {});
      const s = await chrome.storage.local.get(['ivacState']);
      updateBadge(s.ivacState || 'idle');
      return { ok: true };
    }, sendResponse);
  }

  if (msg.type === 'SESSION_LOGOUT_DETECTED') {
    return runMessageAsync(async () => {
      const tabId = sender?.tab?.id || 0;
      const alertObj = {
        id: `logout-${Date.now()}`,
        active: true,
        tabId,
        profileId: String(msg.profileId || tabProfileMap.get(tabId) || ''),
        profileLabel: String(msg.profileLabel || ''),
        url: String(msg.url || sender?.tab?.url || ''),
        reason: String(msg.reason || 'Redirected to sign-in page'),
        ts: Date.now(),
      };
      await chrome.storage.local.set({ liveSessionLogoutAlert: alertObj }).catch(() => {});
      try {
        chrome.action.setBadgeText({ text: 'OUT' });
        chrome.action.setBadgeBackgroundColor({ color: '#f43f5e' });
      } catch (_e) {}
      await appendBgLog(`Session logout warning on ${alertObj.profileLabel || 'IVAC tab'} — re-sign-in needed.`);
      return { ok: true };
    }, sendResponse);
  }

  if (msg.type === 'CLEAR_SESSION_LOGOUT_ALERT') {
    return runMessageAsync(async () => {
      await chrome.storage.local
        .set({
          liveSessionLogoutAlert: {
            id: `logout-clr-${Date.now()}`,
            active: false,
            tabId: sender?.tab?.id || 0,
            profileId: '',
            profileLabel: '',
            url: '',
            ts: Date.now(),
          },
        })
        .catch(() => {});
      const s = await chrome.storage.local.get(['ivacState']);
      updateBadge(s.ivacState || 'idle');
      return { ok: true };
    }, sendResponse);
  }

  if (msg.type === 'FOCUS_TAB' && msg.tabId) {
    return runMessageAsync(async () => {
      try {
        const tab = await chrome.tabs.update(Number(msg.tabId), { active: true });
        if (tab?.windowId) {
          await chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
        }
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err?.message || 'Tab not found' };
      }
    }, sendResponse);
  }

  if (msg.type === 'WATCHDOG_SET_CONFIG') {
    return runMessageAsync(async () => {
      const cfg = sanitizeWatchdogCfg(msg.config);
      await chrome.storage.local.set({ tabWatchdogConfig: cfg });
      const s = await chrome.storage.local.get(['tabWatchdogState']);
      const st = s.tabWatchdogState && typeof s.tabWatchdogState === 'object' ? s.tabWatchdogState : {};
      await chrome.storage.local.set({
        tabWatchdogState: {
          enabled: cfg.enabled,
          lastScanAt: Number(st.lastScanAt || 0),
          totalRecoveries: Number(st.totalRecoveries || 0),
          frozenDetected: Number(st.frozenDetected || 0),
          crashedDetected: Number(st.crashedDetected || 0),
          trackedTabCount: Number(st.trackedTabCount || 0),
        },
      });
      ensureTabWatchdogRunning();
      return { ok: true, config: cfg };
    }, sendResponse);
  }

  if (msg.type === 'WATCHDOG_RUN_NOW') {
    return runMessageAsync(() => runTabRecoveryWatchdog('manual_scan'), sendResponse);
  }

  if (msg.type === 'WATCHDOG_RELOAD_TAB' && msg.tabId) {
    return runMessageAsync(async () => {
      const tid = Number(msg.tabId);
      const tab = await chrome.tabs.get(tid);
      const s = await chrome.storage.local.get(['tabWatchdogConfig']);
      const cfg = sanitizeWatchdogCfg(s.tabWatchdogConfig);
      const stageInfo = tabStageMap.get(tid) || null;
      const ok = await reloadTabForWatchdog(tab, 'manual', 0, cfg, stageInfo);
      return { ok };
    }, sendResponse);
  }

  if (msg.type === 'WATCHDOG_CLEAR_EVENTS') {
    return runMessageAsync(async () => {
      await chrome.storage.local.set({ tabWatchdogEvents: [] });
      return { ok: true };
    }, sendResponse);
  }

  if (msg.type === 'TEST_TELEGRAM') {
    return runMessageAsync(
      () =>
        sendTelegramAlert(
          msg.telegramConfig,
          'Slot Master Pro 3.26.12 — Test notification from Chrome Extension!'
        ),
      sendResponse
    );
  }

  async function capturePaymentSessionSnapshotBg(meta) {
    try {
      if (!chrome.cookies || typeof chrome.cookies.getAll !== 'function') return null;
      const now = Date.now();
      const s = await chrome.storage.local.get(['slotLockConfig', 'livePaymentRecoverySnapshot', 'livePaymentRecoveryCookieVault']);
      const cfg = s.slotLockConfig || {};
      if (cfg.preserveSessionCookieOnLock === false) return null;

      const gathered = [];
      const seen = new Set();
      const pushCookies = (arr) => {
        for (const c of Array.isArray(arr) ? arr : []) {
          if (!c || !c.name || !c.domain) continue;
          const k = `${String(c.domain).toLowerCase()}|${c.path || '/'}|${c.name}`;
          if (seen.has(k)) continue;
          seen.add(k);
          gathered.push({
            name: c.name,
            value: String(c.value ?? ''),
            domain: c.domain,
            path: c.path || '/',
            secure: c.secure !== false,
            httpOnly: Boolean(c.httpOnly),
            ...(c.sameSite ? { sameSite: c.sameSite } : {}),
            ...(typeof c.expirationDate === 'number' ? { expirationDate: c.expirationDate } : {}),
          });
        }
      };

      const ivacCookies = await chrome.cookies.getAll({ domain: 'ivacbd.com' }).catch(() => []);
      pushCookies(ivacCookies);

      const safePayUrl = isSafeHttpsUrlBg(meta.paymentUrl || '');
      if (safePayUrl) {
        try {
          const parsedHost = new URL(safePayUrl).hostname;
          if (parsedHost && !parsedHost.includes('ivacbd.com')) {
            const payCookies = await chrome.cookies.getAll({ url: safePayUrl }).catch(() => []);
            pushCookies(payCookies);
          }
        } catch (_e) {}
      }

      // Preserve previously vaulted cookies if current tab returned 0 (e.g., error page cleared host)
      const prevVault = Array.isArray(s.livePaymentRecoveryCookieVault) ? s.livePaymentRecoveryCookieVault : [];
      const finalCookies = gathered.length > 0 ? gathered : prevVault;
      const domains = Array.from(new Set(finalCookies.map((c) => String(c.domain || '').replace(/^\./, '')).filter(Boolean))).slice(0, 8);
      const holdSec = Math.max(60, Math.min(900, Number(meta.holdDurationSec || cfg.holdDurationSec) || 300));
      const maxRetriesCfg = Math.max(1, Math.min(10, Number(cfg.paymentAutoRetryMax) || 5));
      const prevSnap = s.livePaymentRecoverySnapshot || {};
      const nextPayUrl = safePayUrl || isSafeHttpsUrlBg(prevSnap.paymentUrl || '') || 'https://payment.ivacbd.com/';
      const nextProfileId = String(meta.profileId || prevSnap.profileId || '');
      const sameRecoveryTarget =
        prevSnap &&
        prevSnap.status === 'retrying' &&
        prevSnap.paymentUrl === nextPayUrl &&
        String(prevSnap.profileId || '') === nextProfileId;
      const snapshot = {
        id: sameRecoveryTarget && prevSnap.id ? prevSnap.id : `payrec-${now}-${Math.random().toString(36).slice(2, 6)}`,
        profileId: nextProfileId,
        profileLabel: String(meta.profileLabel || prevSnap.profileLabel || 'Active Profile'),
        date: String(meta.date || prevSnap.date || ''),
        timeSlot: String(meta.timeSlot || prevSnap.timeSlot || 'Locked Slot'),
        provider: String(meta.provider || prevSnap.provider || 'IVAC'),
        paymentUrl: nextPayUrl,
        tabId: Number(meta.tabId || prevSnap.tabId || 0) || undefined,
        cookieCount: finalCookies.length,
        domains,
        retryCount: sameRecoveryTarget ? Number(prevSnap.retryCount) || 0 : 0,
        maxRetries: maxRetriesCfg,
        lastErrorCode: sameRecoveryTarget ? String(prevSnap.lastErrorCode || '') : '',
        status: sameRecoveryTarget ? 'retrying' : 'ready',
        capturedAt: sameRecoveryTarget && prevSnap.capturedAt ? prevSnap.capturedAt : now,
        expiresAt: now + holdSec * 1000,
        ...(sameRecoveryTarget && prevSnap.lastRetryAt ? { lastRetryAt: prevSnap.lastRetryAt } : {}),
      };
      await chrome.storage.local.set({
        livePaymentRecoveryCookieVault: finalCookies,
        livePaymentRecoverySnapshot: snapshot,
      }).catch(() => {});
      return snapshot;
    } catch (_e) {
      return null;
    }
  }

  async function restorePaymentSessionCookiesBg() {
    if (!chrome.cookies || typeof chrome.cookies.set !== 'function') {
      return { restored: 0, total: 0 };
    }
    const s = await chrome.storage.local.get(['livePaymentRecoveryCookieVault']);
    const vault = Array.isArray(s.livePaymentRecoveryCookieVault) ? s.livePaymentRecoveryCookieVault : [];
    let restored = 0;
    const nowSec = Math.floor(Date.now() / 1000);
    for (const c of vault) {
      if (!c || !c.name || !c.domain) continue;
      const cleanDomain = String(c.domain).replace(/^\./, '');
      const proto = c.secure === false ? 'http' : 'https';
      const url = `${proto}://${cleanDomain}${c.path || '/'}`;
      const details = {
        url,
        name: c.name,
        value: String(c.value ?? ''),
        path: c.path || '/',
        secure: c.secure !== false,
        httpOnly: Boolean(c.httpOnly),
        expirationDate:
          typeof c.expirationDate === 'number' && c.expirationDate > nowSec + 60
            ? c.expirationDate
            : nowSec + 3600 * 12,
      };
      if (String(c.domain).startsWith('.')) {
        details.domain = c.domain;
      }
      if (c.sameSite && ['no_restriction', 'lax', 'strict', 'unspecified'].includes(String(c.sameSite))) {
        details.sameSite = c.sameSite;
      }
      try {
        await chrome.cookies.set(details);
        restored += 1;
      } catch (_e) {}
    }
    return { restored, total: vault.length };
  }

  if (msg.type === 'SLOT_LOCK_SET_CONFIG' && msg.config) {
    return runMessageAsync(async () => {
      const cfg = {
        enabled: msg.config.enabled !== false,
        preferredTimeWindow: ['earliest', 'morning', 'midday', 'afternoon', 'any'].includes(msg.config.preferredTimeWindow)
          ? msg.config.preferredTimeWindow
          : 'earliest',
        collisionGuard: msg.config.collisionGuard !== false,
        autoFocusPaymentTab: msg.config.autoFocusPaymentTab !== false,
        preserveSessionCookieOnLock: msg.config.preserveSessionCookieOnLock !== false,
        autoRetryPaymentLoad: msg.config.autoRetryPaymentLoad !== false,
        paymentAutoRetryMax: Math.max(1, Math.min(10, Number(msg.config.paymentAutoRetryMax) || 3)),
        paymentAutoRetryDelaySec: Math.max(1, Math.min(15, Number(msg.config.paymentAutoRetryDelaySec) || 3)),
        holdDurationSec: Math.max(60, Math.min(900, Number(msg.config.holdDurationSec) || 300)),
      };
      await chrome.storage.local.set({ slotLockConfig: cfg });
      return { ok: true, config: cfg };
    }, sendResponse);
  }

  if (msg.type === 'RESTORE_PAYMENT_SESSION_AND_RETRY') {
    return runMessageAsync(async () => {
      const now = Date.now();
      const s = await chrome.storage.local.get(['livePaymentRecoverySnapshot', 'slotLockConfig', 'liveSlotLockHold']);
      const snap = s.livePaymentRecoverySnapshot || null;
      const cfg = s.slotLockConfig || {};
      const isManual = Boolean(msg.manual);
      const errCode = String(msg.errorCode || 'LOAD_ERR').slice(0, 24);
      if (!snap || !snap.paymentUrl) {
        return { ok: false, error: 'no_recovery_snapshot' };
      }
      if (!isManual && Number(snap.expiresAt || 0) > 0 && Number(snap.expiresAt) <= now) {
        return { ok: false, error: 'hold_expired', snapshot: snap };
      }
      if (!isManual && snap.lastRetryAt && now - Number(snap.lastRetryAt) < 1200) {
        return { ok: false, error: 'retry_throttled', snapshot: snap };
      }
      const maxRetries = Math.max(1, Math.min(10, Number(snap.maxRetries || cfg.paymentAutoRetryMax) || 5));
      if (!isManual && (snap.retryCount || 0) >= maxRetries) {
        return { ok: false, error: 'max_retries_reached', snapshot: snap };
      }
      const cookieRes = await restorePaymentSessionCookiesBg();
      const nextRetry = isManual ? (snap.retryCount || 0) + 1 : Math.min(maxRetries, (snap.retryCount || 0) + 1);
      const targetUrl = isSafeHttpsUrlBg(msg.url || '') || isSafeHttpsUrlBg(snap.paymentUrl) || '';
      if (!targetUrl) {
        return { ok: false, error: 'invalid_payment_url', snapshot: snap };
      }
      const holdMs = Math.max(60, Math.min(900, Number(cfg.holdDurationSec) || 300)) * 1000;
      const updatedSnap = {
        ...snap,
        maxRetries,
        retryCount: nextRetry,
        lastErrorCode: errCode,
        status: 'retrying',
        lastRetryAt: now,
        expiresAt: Math.max(Number(snap.expiresAt) || 0, now + Math.min(holdMs, 180000)),
      };
      const curHold = s.liveSlotLockHold || null;
      const nextHold =
        !curHold || Number(curHold.expiresAt || 0) <= now
          ? {
              slotKey: `${String(snap.date || new Date(now).toISOString().slice(0, 10)).split('(')[0].trim().toUpperCase()}|PAY`,
              profileId: String(snap.profileId || ''),
              profileLabel: String(snap.profileLabel || 'Active Profile'),
              date: String(snap.date || new Date(now).toISOString().slice(0, 10)).split('(')[0].trim(),
              timeSlot: String(snap.provider || 'Payment Checkout'),
              status: 'payment_locked',
              tabId: Number(msg.tabId || sender?.tab?.id || snap.tabId || 0) || undefined,
              paymentUrl: targetUrl,
              claimedAt: Number(snap.capturedAt || now),
              expiresAt: updatedSnap.expiresAt,
            }
          : curHold;
      await chrome.storage.local.set({
        livePaymentRecoverySnapshot: updatedSnap,
        liveSlotLockHold: nextHold,
      }).catch(() => {});

      const targetTabId = Number(msg.tabId || sender?.tab?.id || snap.tabId || 0);
      let navigated = false;
      if (targetTabId > 0) {
        try {
          const tab = await new Promise((resolve) => {
            chrome.tabs.get(targetTabId, (t) => {
              void chrome.runtime.lastError;
              resolve(t || null);
            });
          });
          if (tab) {
            await chrome.tabs.update(targetTabId, { url: targetUrl, active: true }).catch(() => {});
            if (typeof tab.windowId === 'number') {
              chrome.windows.update(tab.windowId, { focused: true }, () => { void chrome.runtime.lastError; });
            }
            navigated = true;
          }
        } catch (_e) {}
      }
      if (!navigated) {
        const created = await chrome.tabs.create({ url: targetUrl, active: true }).catch(() => null);
        if (created?.id) {
          updatedSnap.tabId = created.id;
          await chrome.storage.local.set({ livePaymentRecoverySnapshot: updatedSnap }).catch(() => {});
        }
      }
      await appendBgLog(
        `PAYMENT RECOVERY #${nextRetry}: Restored ${cookieRes.restored}/${cookieRes.total} session cookie(s) and retried locked payment page (${errCode}).`
      );
      return { ok: true, restored: cookieRes.restored, total: cookieRes.total, snapshot: updatedSnap };
    }, sendResponse);
  }

  if (msg.type === 'GET_PAYMENT_RECOVERY_COOKIES') {
    return runMessageAsync(async () => {
      const s = await chrome.storage.local.get(['livePaymentRecoveryCookieVault', 'livePaymentRecoverySnapshot']);
      const vault = Array.isArray(s.livePaymentRecoveryCookieVault) ? s.livePaymentRecoveryCookieVault : [];
      if (vault.length === 0) {
        return { ok: false, count: 0, json: '', header: '', paymentUrl: s.livePaymentRecoverySnapshot?.paymentUrl || '' };
      }
      const header = vault.filter((c) => c && c.name).map((c) => `${c.name}=${c.value}`).join('; ');
      return {
        ok: true,
        count: vault.length,
        json: JSON.stringify(vault, null, 2),
        header,
        paymentUrl: s.livePaymentRecoverySnapshot?.paymentUrl || '',
      };
    }, sendResponse);
  }

  if (msg.type === 'CLEAR_PAYMENT_RECOVERY_SNAPSHOT') {
    return runMessageAsync(async () => {
      await chrome.storage.local.remove(['livePaymentRecoverySnapshot', 'livePaymentRecoveryCookieVault', 'liveSlotLockHold']).catch(() => {});
      return { ok: true };
    }, sendResponse);
  }

  if (msg.type === 'SLOT_CLAIM') {
    return runMessageAsync(async () => {
      const now = Date.now();
      const s = await chrome.storage.local.get(['slotLockClaims', 'slotLockConfig', 'activeProfile']);
      const cfg = s.slotLockConfig || {};
      const rawClaims = s.slotLockClaims && typeof s.slotLockClaims === 'object' ? s.slotLockClaims : {};
      const claims = {};
      for (const [k, v] of Object.entries(rawClaims)) {
        if (v && Number(v.expiresAt) > now) claims[k] = v;
      }
      const dateStr = String(msg.date || '').trim();
      const slotStr = String(msg.timeSlot || '').trim();
      const m = /(\d{1,2}):(\d{2})\s*(am|pm)?/i.exec(slotStr);
      let slotMins = 'ANY';
      if (m) {
        let hh = Number(m[1]);
        const mm = Number(m[2]);
        const mer = (m[3] || '').toLowerCase();
        if (mer === 'pm' && hh < 12) hh += 12;
        if (mer === 'am' && hh === 12) hh = 0;
        slotMins = String(hh * 60 + mm);
      }
      const cleanDateKey = dateStr.split('(')[0].trim().toUpperCase();
      const slotKey = `${cleanDateKey}|${slotMins}`;
      const profileId = String(msg.profileId || s.activeProfile?.id || sender?.tab?.id || 'default');
      const profileLabel = String(msg.profileLabel || s.activeProfile?.label || profileId);
      const targetIsWildcard = slotMins === 'ANY' || slotMins === 'PAY';
      let existingConflict = null;
      for (const [k, v] of Object.entries(claims)) {
        if (!v || !v.profileId || v.profileId === profileId) continue;
        const cKey = String(v.slotKey || k || '').toUpperCase();
        const cDate = String(v.date || cKey.split('|')[0] || '').split('(')[0].trim().toUpperCase();
        if (cKey === slotKey) {
          existingConflict = v;
          break;
        }
        if (cDate && cDate === cleanDateKey) {
          if (v.status === 'payment_locked' || targetIsWildcard || cKey.endsWith('|ANY') || cKey.endsWith('|PAY')) {
            existingConflict = v;
            break;
          }
        }
      }
      if (cfg.collisionGuard !== false && existingConflict) {
        await chrome.storage.local.set({ slotLockClaims: claims }).catch(() => {});
        return { ok: false, granted: false, conflictOwner: existingConflict.profileLabel || existingConflict.profileId, slotKey: existingConflict.slotKey || slotKey };
      }
      const existing = claims[slotKey];
      const keepPayStatus = existing && existing.profileId === profileId && existing.status === 'payment_locked';
      const nextStatus = msg.status === 'payment_locked' || keepPayStatus ? 'payment_locked' : 'locking';
      const ttlMs = nextStatus === 'payment_locked'
        ? Math.max(60, Math.min(900, Number(cfg.holdDurationSec) || 300)) * 1000
        : 20000;
      const claim = {
        slotKey,
        profileId,
        profileLabel,
        date: dateStr.split('(')[0].trim(),
        timeSlot: slotStr || existing?.timeSlot || 'Any Open Slot',
        status: nextStatus,
        tabId: Number(sender?.tab?.id || msg.tabId || existing?.tabId || 0) || undefined,
        claimedAt: existing && existing.profileId === profileId ? existing.claimedAt : now,
        expiresAt: Math.max(Number(existing?.expiresAt) || 0, now + ttlMs),
      };
      claims[slotKey] = claim;
      await chrome.storage.local.set({ slotLockClaims: claims }).catch(() => {});
      return { ok: true, granted: true, claim, slotKey };
    }, sendResponse);
  }

  if (msg.type === 'SLOT_FOUND') {
    return runMessageAsync(async () => {
      updateBadge('hit');
      const s = await chrome.storage.local.get(['telegramConfig', 'activeProfile', 'slotLockClaims', 'slotLockConfig']);
      const ts = Date.now();
      const openSlots = Array.isArray(msg.availableSlots) ? msg.availableSlots.slice(0, 8) : [];
      const openDates = Array.isArray(msg.openDates) ? msg.openDates.slice(0, 8) : [];
      const missionLabel = String(msg.missionLabel || s.activeProfile?.centerName || s.activeProfile?.missionName || s.activeProfile?.missionId || '').trim();
      const slotInfo = openSlots.length > 0 ? ` · Slots (${openSlots.length}): ${openSlots.slice(0, 4).join(', ')}` : '';
      const dateListInfo = openDates.length > 0 ? ` · Open dates: ${openDates.slice(0, 4).join(', ')}` : '';
      const missionInfo = missionLabel ? `${missionLabel} · ` : '';
      // Keep global runner hot while attempting to lock the slot (do NOT prematurely pause ivacState before payment confirmation!)
      const rawClaims = s.slotLockClaims && typeof s.slotLockClaims === 'object' ? s.slotLockClaims : {};
      const nextClaims = {};
      for (const [k, v] of Object.entries(rawClaims)) {
        if (v && Number(v.expiresAt) > ts) nextClaims[k] = v;
      }
      const dateOnly = String(msg.date || '').split('(')[0].trim();
      const dateKey = dateOnly.toUpperCase();
      const foundProfileId = String(msg.profileId || s.activeProfile?.id || '');
      const claimKey = `${dateKey}|ANY`;
      const hasOtherClaimOnDate = Object.values(nextClaims).some((v) => {
        if (!v || !v.profileId || v.profileId === foundProfileId) return false;
        const vd = String(v.date || String(v.slotKey || '').split('|')[0] || '').split('(')[0].trim().toUpperCase();
        return vd === dateKey;
      });
      if (dateOnly && (!hasOtherClaimOnDate || s.slotLockConfig?.collisionGuard === false) && !nextClaims[claimKey]) {
        nextClaims[claimKey] = {
          slotKey: claimKey,
          profileId: foundProfileId,
          profileLabel: String(msg.profileLabel || s.activeProfile?.label || 'Active'),
          date: dateOnly,
          timeSlot: openSlots[0] || 'Locking...',
          status: 'locking',
          tabId: Number(sender?.tab?.id || 0) || undefined,
          claimedAt: ts,
          expiresAt: ts + 20000,
        };
      }
      await chrome.storage.local.set({
        stageLabel: `Locking Slot: ${msg.date || 'Available'}`,
        slotLockClaims: nextClaims,
        liveSlotFoundEvent: {
          id: `slot-${ts}-${Math.random().toString(36).slice(2, 6)}`,
          profileId: foundProfileId,
          date: String(msg.date || 'Available'),
          ts,
        },
      });
      await capturePaymentSessionSnapshotBg({
        profileId: String(msg.profileId || s.activeProfile?.id || ''),
        profileLabel: String(msg.profileLabel || s.activeProfile?.label || 'Active Profile'),
        date: dateOnly || String(msg.date || ''),
        timeSlot: openSlots[0] || 'Locked Slot',
        provider: String(s.activeProfile?.paymentProvider || 'IVAC').toUpperCase(),
        paymentUrl: sender?.tab?.url || 'https://payment.ivacbd.com/',
        tabId: Number(sender?.tab?.id || 0) || undefined,
      });
      await safeNotify(
        'Appointment Slot Detected — Locking!',
        `${missionInfo}Date ${msg.date || 'available'} selected${slotInfo}${dateListInfo}. Advancing straight to payment.`,
        2
      );
      await appendBgLog(`SLOT LOCK ATTEMPT: ${missionInfo}${msg.date || 'Available'}${slotInfo}${dateListInfo} — advancing immediately to payment!`);
      if (s.telegramConfig?.enabled) {
        await sendTelegramAlert(
          s.telegramConfig,
          `[SLOT LOCKING] Slot Master Pro 3.26.12\nProfile: ${s.activeProfile?.label || 'Active'}${missionLabel ? '\nCenter: ' + missionLabel : ''}\nDate: ${msg.date || 'Available'}${openSlots.length > 0 ? '\nOpen Slots (' + openSlots.length + '): ' + openSlots.join(', ') : ''}${openDates.length > 0 ? '\nAvailable Dates: ' + openDates.join(', ') : ''}`
        );
      }
      return { ok: true };
    }, sendResponse);
  }

  if (msg.type === 'REPORT_LIVE_DATE_SERVER_STATUS' && msg.status) {
    return runMessageAsync(async () => {
      const prevStore = await chrome.storage.local.get(['liveDateServerStatus', 'telegramConfig', 'activeProfile']);
      const prevOpen = Boolean(prevStore.liveDateServerStatus?.serverOpen);
      const dates = Array.isArray(msg.status.availableDates) ? msg.status.availableDates.slice(0, 20) : [];
      const openSlots = Array.isArray(msg.status.availableSlots) ? msg.status.availableSlots.slice(0, 12) : [];
      const rawCounts = msg.status.dateSlotCounts && typeof msg.status.dateSlotCounts === 'object' ? msg.status.dateSlotCounts : {};
      const dateSlotCounts = {};
      let summedCounts = 0;
      for (const d of dates) {
        const val = Number(rawCounts[d]);
        if (Number.isFinite(val) && val > 0) {
          const clean = Math.min(999, Math.round(val));
          dateSlotCounts[d] = clean;
          summedCounts += clean;
        }
      }
      const missionLabel = String(msg.status.missionLabel || prevStore.activeProfile?.centerName || prevStore.activeProfile?.missionName || prevStore.activeProfile?.missionId || '').trim();
      const openSlotCount = summedCounts > 0 ? summedCounts : Number(msg.status.openSlotCount || openSlots.length || dates.length || 0);
      const nextStatus = {
        source: 'live_ivac_tab',
        reachable: msg.status.reachable !== false,
        serverOpen: Boolean(msg.status.serverOpen) && dates.length > 0,
        liveStatus: msg.status.liveStatus || 'no_slots_yet',
        availableDates: dates,
        availableSlots: openSlots,
        dateSlotCounts,
        openSlotCount,
        missionLabel,
        portalUrl: String(msg.status.portalUrl || 'https://appointment.ivacbd.com/'),
        httpStatus: Number(msg.status.httpStatus || 200),
        latencyMs: Number(msg.status.latencyMs || 0),
        checkedAt: Date.now(),
        noteEn: String(msg.status.noteEn || ''),
        noteBn: String(msg.status.noteBn || msg.status.noteEn || ''),
      };
      await chrome.storage.local.set({ liveDateServerStatus: nextStatus });

      if (nextStatus.serverOpen && !prevOpen) {
        updateBadge('open');
        const dateText = nextStatus.availableDates
          .slice(0, 5)
          .map((d) => (dateSlotCounts[d] ? `${d} (${dateSlotCounts[d]})` : d))
          .join(', ');
        const extraDates = nextStatus.availableDates.length > 5 ? ` +${nextStatus.availableDates.length - 5}` : '';
        const slotText = nextStatus.availableSlots.length > 0
          ? ` · Open Slots (${nextStatus.availableSlots.length}): ${nextStatus.availableSlots.slice(0, 4).join(', ')}`
          : '';
        const centerPrefix = nextStatus.missionLabel ? `${nextStatus.missionLabel} · ` : '';
        await safeNotify(
          'Live Date Server OPEN!',
          `${centerPrefix}${nextStatus.availableDates.length} date(s) open: ${dateText}${extraDates}${slotText}`,
          2
        );
        await appendBgLog(`LIVE DATE SERVER OPEN · ${centerPrefix}${nextStatus.availableDates.length} dates (${openSlotCount} slots): ${dateText}${extraDates}${slotText}`);
        if (prevStore.telegramConfig?.enabled) {
          const tgDates = nextStatus.availableDates
            .map((d) => (dateSlotCounts[d] ? `${d} (${dateSlotCounts[d]} slots)` : d))
            .join(', ');
          await sendTelegramAlert(
            prevStore.telegramConfig,
            `[DATE OPEN] Slot Master Pro 3.26.12${nextStatus.missionLabel ? '\nCenter: ' + nextStatus.missionLabel : ''}\nOpen Dates (${nextStatus.availableDates.length}): ${tgDates}${nextStatus.availableSlots.length > 0 ? '\nOpen Slots (' + nextStatus.availableSlots.length + '): ' + nextStatus.availableSlots.join(', ') : ''}`
          );
        }
      } else if (!nextStatus.serverOpen && prevOpen) {
        const s = await chrome.storage.local.get(['appEnabled', 'ivacState']);
        updateBadge(s.appEnabled === false ? 'off' : s.ivacState || 'idle');
      }
      return { ok: true, status: nextStatus };
    }, sendResponse);
  }

  if (msg.type === 'CHECK_LIVE_DATE_SERVER') {
    return runMessageAsync(async () => {
      const tabs = await chrome.tabs.query({});
      const ivacTabs = tabs.filter((t) => t.id && isAppointmentUrl(t.url));

      if (ivacTabs.length > 0) {
        for (const tab of ivacTabs) {
          const res = await sendToTabWithAutoInject(tab.id, { type: 'EXT_SCAN_DATE_SERVER' });
          if (res && res.ok && res.status) {
            const prevStore = await chrome.storage.local.get(['liveDateServerStatus', 'telegramConfig', 'activeProfile']);
            const prevOpen = Boolean(prevStore.liveDateServerStatus?.serverOpen);
            const dates = Array.isArray(res.status.availableDates) ? res.status.availableDates.slice(0, 20) : [];
            const openSlots = Array.isArray(res.status.availableSlots) ? res.status.availableSlots.slice(0, 12) : [];
            const rawCounts = res.status.dateSlotCounts && typeof res.status.dateSlotCounts === 'object' ? res.status.dateSlotCounts : {};
            const dateSlotCounts = {};
            let summedCounts = 0;
            for (const d of dates) {
              const val = Number(rawCounts[d]);
              if (Number.isFinite(val) && val > 0) {
                const clean = Math.min(999, Math.round(val));
                dateSlotCounts[d] = clean;
                summedCounts += clean;
              }
            }
            const missionLabel = String(res.status.missionLabel || prevStore.activeProfile?.centerName || prevStore.activeProfile?.missionName || prevStore.activeProfile?.missionId || '').trim();
            const openSlotCount = summedCounts > 0 ? summedCounts : Number(res.status.openSlotCount || openSlots.length || dates.length || 0);
            const nextStatus = {
              source: 'live_ivac_tab',
              reachable: true,
              serverOpen: Boolean(res.status.serverOpen) && dates.length > 0,
              liveStatus: res.status.liveStatus || 'no_slots_yet',
              availableDates: dates,
              availableSlots: openSlots,
              dateSlotCounts,
              openSlotCount,
              missionLabel,
              portalUrl: tab.url || res.status.portalUrl || 'https://appointment.ivacbd.com/',
              httpStatus: 200,
              latencyMs: Number(res.status.latencyMs || 0),
              checkedAt: Date.now(),
              noteEn: String(res.status.noteEn || ''),
              noteBn: String(res.status.noteBn || res.status.noteEn || ''),
            };
            await chrome.storage.local.set({ liveDateServerStatus: nextStatus });
            if (nextStatus.serverOpen && !prevOpen) {
              updateBadge('open');
              const dateText = nextStatus.availableDates
                .slice(0, 5)
                .map((d) => (dateSlotCounts[d] ? `${d} (${dateSlotCounts[d]})` : d))
                .join(', ');
              const extraDates = nextStatus.availableDates.length > 5 ? ` +${nextStatus.availableDates.length - 5}` : '';
              const slotText = nextStatus.availableSlots.length > 0
                ? ` · Open Slots (${nextStatus.availableSlots.length}): ${nextStatus.availableSlots.slice(0, 4).join(', ')}`
                : '';
              const centerPrefix = nextStatus.missionLabel ? `${nextStatus.missionLabel} · ` : '';
              await safeNotify(
                'Live Date Server OPEN!',
                `${centerPrefix}${nextStatus.availableDates.length} date(s) open: ${dateText}${extraDates}${slotText}`,
                2
              );
              await appendBgLog(`LIVE DATE SERVER OPEN · ${centerPrefix}${nextStatus.availableDates.length} dates (${openSlotCount} slots): ${dateText}${extraDates}${slotText}`);
              if (prevStore.telegramConfig?.enabled) {
                const tgDates = nextStatus.availableDates
                  .map((d) => (dateSlotCounts[d] ? `${d} (${dateSlotCounts[d]} slots)` : d))
                  .join(', ');
                await sendTelegramAlert(
                  prevStore.telegramConfig,
                  `[DATE OPEN] Slot Master Pro 3.26.12${nextStatus.missionLabel ? '\nCenter: ' + nextStatus.missionLabel : ''}\nOpen Dates (${nextStatus.availableDates.length}): ${tgDates}${nextStatus.availableSlots.length > 0 ? '\nOpen Slots (' + nextStatus.availableSlots.length + '): ' + nextStatus.availableSlots.join(', ') : ''}`
                );
              }
            }
            return { ok: true, status: nextStatus };
          }
        }
      }

      // No active IVAC tab: perform direct live HTTP probe from Chrome
      const probeUrl = 'https://appointment.ivacbd.com/signin';
      const t0 = Date.now();
      try {
        const resp = await fetch(probeUrl, { method: 'GET', cache: 'no-store' });
        const latencyMs = Math.max(1, Date.now() - t0);
        const httpStatus = resp.status;
        const isCf = httpStatus === 403 || httpStatus === 429 || httpStatus === 503;
        const nextStatus = {
          source: 'live_probe',
          reachable: httpStatus > 0 && httpStatus < 500,
          serverOpen: false,
          liveStatus: isCf ? 'cloudflare_or_busy' : httpStatus >= 200 && httpStatus < 400 ? 'open_ivac_tab' : 'offline',
          availableDates: [],
          portalUrl: probeUrl,
          httpStatus,
          latencyMs,
          checkedAt: Date.now(),
          noteEn: isCf
            ? `Live IVAC server HTTP ${httpStatus} (${latencyMs}ms · Cloudflare/Busy). Open & sign in on appointment.ivacbd.com to monitor date release live.`
            : `Live IVAC portal reachable (HTTP ${httpStatus}, ${latencyMs}ms). Open & sign in on appointment.ivacbd.com so the extension triggers Date Open Signal the moment dates appear.`,
          noteBn: isCf
            ? `লাইভ IVAC সার্ভার HTTP ${httpStatus} (${latencyMs}ms · Cloudflare/ব্যস্ত)। ডেট ছাড়া মাত্র সিগনাল পেতে ক্রোমে appointment.ivacbd.com লগইন করে খোলা রাখুন।`
            : `লাইভ IVAC পোর্টাল অনলাইন (HTTP ${httpStatus}, ${latencyMs}ms)। ডেট ছাড়া মাত্র এক্সটেনশনে ওপেন সিগনাল পেতে appointment.ivacbd.com লগইন করে খোলা রাখুন।`,
        };
        await chrome.storage.local.set({ liveDateServerStatus: nextStatus });
        return { ok: true, status: nextStatus };
      } catch (err) {
        const latencyMs = Math.max(1, Date.now() - t0);
        const nextStatus = {
          source: 'live_probe',
          reachable: false,
          serverOpen: false,
          liveStatus: 'offline',
          availableDates: [],
          portalUrl: probeUrl,
          httpStatus: 0,
          latencyMs,
          checkedAt: Date.now(),
          noteEn: `Could not reach appointment.ivacbd.com (${err?.message || 'network error'}). No dates open.`,
          noteBn: `appointment.ivacbd.com সার্ভারে সংযোগ পাওয়া যায়নি (${err?.message || 'নেটওয়ার্ক সমস্যা'})। কোনো ডেট ওপেন নেই।`,
        };
        await chrome.storage.local.set({ liveDateServerStatus: nextStatus });
        return { ok: true, status: nextStatus };
      }
    }, sendResponse);
  }

  if (msg.type === 'SYNC_LIVE_RULES_NOW') {
    return runMessageAsync(async () => {
      const rules = await syncLiveAutomationRules(msg.preferredOrigin || '');
      return { ok: Boolean(rules), rules };
    }, sendResponse);
  }

  if (msg.type === 'PAYMENT_LINK_FOUND') {
    return runMessageAsync(async () => {
      const safeUrl = isSafeHttpsUrlBg(msg.url);
      if (!safeUrl) return { ok: false, error: 'Invalid payment URL' };
      const tabId = Number(sender?.tab?.id || msg.tabId || 0);
      const dedupKey = `${tabId}|${safeUrl.slice(0, 180)}`;
      if (notifiedPayLinkUrls.has(dedupKey)) {
        return { ok: true, deduplicated: true };
      }
      notifiedPayLinkUrls.add(dedupKey);
      if (notifiedPayLinkUrls.size > 40) notifiedPayLinkUrls.clear();

      const s = await chrome.storage.local.get(['telegramConfig', 'activeProfile', 'slotLockConfig', 'liveSlotFoundEvent']);
      const prof = s.activeProfile || {};
      const lockCfg = s.slotLockConfig || { autoFocusPaymentTab: true, holdDurationSec: 300 };
      const provider = String(msg.provider || prof.paymentProvider || 'Payment Gateway').toUpperCase();
      const profileLabel = String(msg.profileLabel || prof.label || prof.applicantName || 'Active Profile');
      const applicantName = String(msg.applicantName || prof.applicantName || profileLabel);
      const bgdrNo = String(msg.bgdrNo || prof.bgdrNo || '');
      const ts = Date.now();
      const holdMs = Math.max(60, Math.min(900, Number(lockCfg.holdDurationSec) || 300)) * 1000;
      const lockedDate = String(msg.date || s.liveSlotFoundEvent?.date || new Date().toISOString().slice(0, 10));
      const holdObj = {
        slotKey: `${lockedDate.split('(')[0].trim().toUpperCase()}|PAY`,
        profileId: String(msg.profileId || prof.id || ''),
        profileLabel,
        date: lockedDate.split('(')[0].trim(),
        timeSlot: provider,
        status: 'payment_locked',
        tabId: tabId || undefined,
        paymentUrl: safeUrl,
        claimedAt: ts,
        expiresAt: ts + holdMs,
      };
      const alertObj = {
        id: `paylink-${ts}-${Math.random().toString(36).slice(2, 6)}`,
        active: true,
        tabId,
        profileId: String(msg.profileId || prof.id || ''),
        profileLabel,
        applicantName,
        bgdrNo,
        provider,
        url: safeUrl,
        ts,
      };

      updateBadge('pay');
      const prevClaimsStore = await chrome.storage.local.get(['slotLockClaims']);
      const prevClaimsObj = prevClaimsStore.slotLockClaims && typeof prevClaimsStore.slotLockClaims === 'object' ? prevClaimsStore.slotLockClaims : {};
      const nextPayClaims = {};
      for (const [k, v] of Object.entries(prevClaimsObj)) {
        if (v && Number(v.expiresAt) > ts) nextPayClaims[k] = v;
      }
      nextPayClaims[holdObj.slotKey] = holdObj;
      await chrome.storage.local.set({
        livePaymentLinkAlert: alertObj,
        liveSlotLockHold: holdObj,
        slotLockClaims: nextPayClaims,
        stageLabel: `Locked → Payment (${provider})`,
      }).catch(() => {});

      // Pre-populate the Stuck Page URL box with the live payment URL so it's ready immediately if payment freezes
      await recordAutoStuckPageUrlBg(safeUrl, 'payment_page', {
        tabId,
        profileId: String(msg.profileId || prof.id || ''),
        profileLabel,
        reasonEn: `Payment (${provider})`,
        reasonBn: `পেমেন্ট (${provider})`,
      });

      // Snapshot IVAC + payment gateway session cookies immediately for zero-loss load retry
      await capturePaymentSessionSnapshotBg({
        profileId: String(msg.profileId || prof.id || ''),
        profileLabel,
        date: holdObj.date,
        timeSlot: provider,
        provider,
        paymentUrl: safeUrl,
        tabId: tabId || undefined,
        holdDurationSec: Number(lockCfg.holdDurationSec) || 300,
      });

      // Express handoff: bring the winning payment checkout tab & browser window straight to front
      if (lockCfg.autoFocusPaymentTab !== false && tabId > 0) {
        try {
          const tab = await new Promise((resolve) => {
            chrome.tabs.get(tabId, (t) => {
              void chrome.runtime.lastError;
              resolve(t || null);
            });
          });
          if (tab) {
            chrome.tabs.update(tabId, { active: true }, () => { void chrome.runtime.lastError; });
            if (typeof tab.windowId === 'number') {
              chrome.windows.update(tab.windowId, { focused: true }, () => { void chrome.runtime.lastError; });
            }
          }
        } catch (_e) {}
      }

      const notifId = `smp-paylink-${ts}`;
      notifActionTargets.set(notifId, { tabId, url: safeUrl });
      try {
        const ns = await chrome.storage.local.get(['notifEnabled']);
        if (ns.notifEnabled !== false) {
          chrome.notifications.create(
            notifId,
            {
              type: 'basic',
              iconUrl: chrome.runtime.getURL('icons/icon-128.png'),
              title: `🔒 Slot Locked — Complete Payment (${provider})!`,
              message: `${applicantName}${bgdrNo ? ' (' + bgdrNo + ')' : ''} — Payment tab brought forward. Finish before hold expires!`,
              priority: 2,
              requireInteraction: true,
              silent: false,
            },
            () => { void chrome.runtime.lastError; }
          );
        }
      } catch (_e) {}

      await appendBgLog(`SLOT LOCKED → PAYMENT (${provider}): ${applicantName} — ${safeUrl.slice(0, 90)}`);
      if (s.telegramConfig?.enabled) {
        await sendTelegramAlert(
          s.telegramConfig,
          `[SLOT LOCKED — PAY NOW] Slot Master Pro\nApplicant: ${applicantName}\nGateway: ${provider}\nLink: ${safeUrl}`
        );
      }
      return { ok: true, alert: alertObj, hold: holdObj };
    }, sendResponse);
  }

  if (msg.type === 'CLEAR_PAYMENT_LINK_ALERT') {
    return runMessageAsync(async () => {
      await chrome.storage.local
        .set({
          livePaymentLinkAlert: {
            id: `paylink-clr-${Date.now()}`,
            active: false,
            tabId: 0,
            profileId: '',
            profileLabel: '',
            provider: '',
            url: '',
            ts: Date.now(),
          },
        })
        .catch(() => {});
      const s = await chrome.storage.local.get(['ivacState']);
      updateBadge(s.ivacState || 'idle');
      return { ok: true };
    }, sendResponse);
  }

  if (msg.type === 'PAYMENT_FAIL_ALERT') {
    return runMessageAsync(async () => {
      const tabId = sender?.tab?.id || 0;
      const now = Date.now();
      const rawUrl = String(msg.url || sender?.tab?.url || '');
      const safeUrl = isPortalUrl(rawUrl) ? rawUrl : '';
      const provider = String(msg.provider || 'Payment Gateway');
      const reason = String(msg.reason || 'failed');
      const profileId = String(msg.profileId || tabProfileMap.get(tabId) || '');
      const profileLabel = String(msg.profileLabel || '');
      const autoRetrying = Boolean(msg.autoRetrying);
      const retryAttempt = Math.max(0, Math.round(Number(msg.retryAttempt) || 0));
      const maxRetries = Math.max(0, Math.round(Number(msg.maxRetries) || 3));
      const alertObj = {
        id: `payfail-${tabId}-${now}`,
        active: true,
        tabId,
        profileId,
        profileLabel,
        provider,
        reason,
        message: String(msg.message || 'Payment failed or expired'),
        url: safeUrl,
        autoRetrying,
        retryAttempt,
        maxRetries,
        ts: now,
      };
      await chrome.storage.local.set({ livePaymentFailAlert: alertObj }).catch(() => {});
      await recordAutoStuckPageUrlBg(safeUrl || sender?.tab?.url || '', 'payment_failed', {
        tabId,
        profileId,
        profileLabel,
        reasonEn: `Payment ${reason} (${provider})`,
        reasonBn: `পেমেন্ট সমস্যা (${provider})`,
      });
      try {
        chrome.action.setBadgeText({ text: autoRetrying ? 'RTY' : 'ERR' });
        chrome.action.setBadgeBackgroundColor({ color: '#e11d48' });
      } catch (_e) {}
      const retryNote = autoRetrying ? ` [Auto-Retry ${retryAttempt}/${maxRetries}]` : '';
      await appendBgLog(
        `PAYMENT ${reason.toUpperCase()} (${provider}) on ${profileLabel || 'tab #' + tabId}: ${alertObj.message}${retryNote}`
      );
      await safeNotify(
        `Payment ${reason === 'timeout' ? 'Timed Out' : 'Failed'} (${provider})`,
        `${profileLabel || 'IVAC Tab'} — ${alertObj.message}${autoRetrying ? ` · Auto-retrying (${retryAttempt}/${maxRetries})...` : '. Open tab or retry payment now.'}`,
        2
      );
      return { ok: true, alert: alertObj };
    }, sendResponse);
  }

  if (msg.type === 'CLEAR_PAYMENT_FAIL_ALERT') {
    return runMessageAsync(async () => {
      await chrome.storage.local
        .set({
          livePaymentFailAlert: {
            id: `payfail-clr-${Date.now()}`,
            active: false,
            tabId: 0,
            profileId: '',
            profileLabel: '',
            provider: '',
            reason: '',
            message: '',
            url: '',
            ts: Date.now(),
          },
        })
        .catch(() => {});
      const s = await chrome.storage.local.get(['ivacState']);
      updateBadge(s.ivacState || 'idle');
      return { ok: true };
    }, sendResponse);
  }

  if (msg.type === 'PAYMENT_SLIP_CAPTURED') {
    return runMessageAsync(async () => {
      const refId = String(msg.refId || `IVAC-${Date.now().toString(36).toUpperCase()}`).slice(0, 64);
      const safeSlipUrl = isSafeHttpsUrlBg(msg.slipUrl || '');
      const rawDataUrl = typeof msg.slipDataUrl === 'string' ? msg.slipDataUrl : '';
      const validDataUrl =
        /^data:(application\/pdf|image\/(?:png|jpeg|jpg|webp));base64,[A-Za-z0-9+/=\s]+$/i.test(rawDataUrl) &&
        rawDataUrl.length <= 4800000
          ? rawDataUrl
          : '';
      const dedupKey = `${refId}|${safeSlipUrl.slice(0, 120)}`;
      if (capturedSlipRefs.has(dedupKey)) {
        return { ok: true, deduplicated: true };
      }
      capturedSlipRefs.add(dedupKey);
      if (capturedSlipRefs.size > 40) capturedSlipRefs.clear();

      const tabId = Number(sender?.tab?.id || msg.tabId || 0);
      const s = await chrome.storage.local.get(['activeProfile', 'telegramConfig']);
      const prof = s.activeProfile || {};
      const profileId = String(msg.profileId || prof.id || '');
      const profileLabel = String(msg.profileLabel || prof.label || prof.applicantName || 'Applicant');
      const applicantName = String(msg.applicantName || prof.applicantName || profileLabel);
      const bgdrNo = String(msg.bgdrNo || prof.bgdrNo || '');
      const safeSlug = (bgdrNo || refId || profileId || 'booking').replace(/[^A-Za-z0-9_-]/g, '');
      const ext =
        msg.slipMime === 'application/pdf' || safeSlipUrl.toLowerCase().includes('.pdf')
          ? 'pdf'
          : msg.slipMime === 'image/jpeg'
          ? 'jpg'
          : 'png';
      const fileName = String(
        (msg.slipFileName && String(msg.slipFileName).replace(/[^A-Za-z0-9._-]/g, '_')) ||
          `IVAC-Payment-Slip-${safeSlug}.${ext}`
      );

      let autoDownloaded = false;
      const downloadTarget = validDataUrl || safeSlipUrl;
      if (downloadTarget && chrome.downloads && chrome.downloads.download) {
        try {
          await new Promise((resolve) => {
            chrome.downloads.download(
              {
                url: downloadTarget,
                filename: fileName,
                conflictAction: 'uniquify',
                saveAs: false,
              },
              (dlId) => {
                void chrome.runtime.lastError;
                if (typeof dlId === 'number') autoDownloaded = true;
                resolve(true);
              }
            );
          });
        } catch (_e) {}
      }

      const slipEvt = {
        id: `slip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tabId,
        profileId,
        profileLabel,
        applicantName,
        bgdrNo,
        passportNo: String(msg.passportNo || prof.passportNo || ''),
        mobileNo: String(msg.mobileNo || prof.phone || ''),
        email: String(msg.email || prof.email || ''),
        refId,
        date: String(msg.date || new Date().toISOString().slice(0, 10)),
        timeSlot: String(msg.timeSlot || 'Confirmed (See Invoice)'),
        paymentProvider: String(msg.paymentProvider || prof.paymentProvider || 'bkash'),
        missionName: String(msg.missionName || prof.missionName || prof.missionId || ''),
        centerName: String(msg.centerName || prof.centerName || prof.centerId || ''),
        visaCategory: String(msg.visaCategory || prof.visaCategory || ''),
        slipUrl: safeSlipUrl,
        slipDataUrl: validDataUrl || undefined,
        slipMime: validDataUrl ? String(msg.slipMime || '') : undefined,
        slipFileName: fileName,
        autoDownloaded,
        ts: Date.now(),
      };

      updateBadge('paid');
      const curRec = await chrome.storage.local.get(['livePaymentRecoverySnapshot', 'slotLockClaims']);
      const nowRelease = Date.now();
      const rawPaidClaims = curRec.slotLockClaims && typeof curRec.slotLockClaims === 'object' ? curRec.slotLockClaims : {};
      const cleanedPaidClaims = {};
      for (const [k, v] of Object.entries(rawPaidClaims)) {
        if (!v || Number(v.expiresAt) <= nowRelease) continue;
        if (profileId && v.profileId === profileId) continue;
        cleanedPaidClaims[k] = v;
      }
      const completedSnap = curRec.livePaymentRecoverySnapshot
        ? { ...curRec.livePaymentRecoverySnapshot, status: 'completed' }
        : null;
      await chrome.storage.local.set({
        livePaymentSlipEvent: slipEvt,
        liveSlotLockHold: null,
        slotLockClaims: cleanedPaidClaims,
        ...(completedSnap ? { livePaymentRecoverySnapshot: completedSnap } : {}),
      }).catch(() => {});
      await safeNotify(
        '✅ Payment Completed & Slip Saved!',
        `${applicantName} (${refId}) — Slip downloaded & ready on Profile (Download / Print / Share).`,
        2,
        `smp-slip-${Date.now()}`,
        9000
      );
      await appendBgLog(`PAYMENT COMPLETED & SLIP CAPTURED: ${applicantName} (${refId})${autoDownloaded ? ' [Auto-Downloaded]' : ''}`);
      if (s.telegramConfig?.enabled) {
        await sendTelegramAlert(
          s.telegramConfig,
          `[PAYMENT CONFIRMED] Slot Master Pro\nApplicant: ${applicantName}\nRef ID: ${refId}\nDate: ${slipEvt.date}\nSlip Auto-Downloaded: ${autoDownloaded ? 'Yes' : 'Ready in Profile'}`
        );
      }
      return { ok: true, slip: slipEvt, autoDownloaded };
    }, sendResponse);
  }

  if (msg.type === 'BG_CHECK_EXTENSION_VERSION') {
    return runMessageAsync(async () => {
      const targetUrl = isSafeHttpsUrlBg(msg.url || '');
      if (!targetUrl) return { ok: false, error: 'Invalid version check URL' };
      const useNoAuth = msg.publicNoAuth === true || !String(targetUrl).includes('ais-dev-');
      const res = await fetch(targetUrl, {
        method: 'GET',
        cache: 'no-store',
        credentials: useNoAuth ? 'omit' : 'include',
        redirect: useNoAuth ? 'follow' : 'manual',
      });
      const isAuthRedirect = res.type === 'opaqueredirect' || (res.status >= 300 && res.status < 400);
      const ct = isAuthRedirect ? '' : String(res.headers.get('content-type') || '').toLowerCase();
      const finalUrl = String(res.url || '');
      if (
        isAuthRedirect ||
        finalUrl.includes('applet-auth-bridge') ||
        finalUrl.includes('__cookie_check') ||
        finalUrl.includes('accounts.google.com') ||
        ct.includes('text/html')
      ) {
        return {
          ok: false,
          authRequired: true,
          status: res.status || 302,
          error: 'Preview session cookie required',
        };
      }
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || !data.ok) {
        return {
          ok: false,
          status: res.status,
          error: (data && data.error) || ('HTTP ' + res.status),
        };
      }
      return { ok: true, data };
    }, sendResponse);
  }

  if (msg.type === 'BG_FETCH_EXTENSION_ZIP') {
    return runMessageAsync(async () => {
      const targetUrl = isSafeHttpsUrlBg(msg.url || '');
      if (!targetUrl) return { ok: false, error: 'Invalid ZIP download URL' };
      const useNoAuth = msg.publicNoAuth === true || !String(targetUrl).includes('ais-dev-');
      const method = msg.method === 'POST' ? 'POST' : 'GET';
      const fetchOpts = {
        method,
        cache: 'no-store',
        credentials: useNoAuth ? 'omit' : 'include',
        redirect: useNoAuth ? 'follow' : 'manual',
      };
      if (method === 'POST' && typeof msg.body === 'string') {
        fetchOpts.headers = { 'Content-Type': 'text/plain;charset=UTF-8' };
        fetchOpts.body = msg.body;
      }
      const res = await fetch(targetUrl, fetchOpts);
      const isAuthRedirect = res.type === 'opaqueredirect' || (res.status >= 300 && res.status < 400);
      const ct = isAuthRedirect ? '' : String(res.headers.get('content-type') || '').toLowerCase();
      const finalUrl = String(res.url || '');
      if (
        isAuthRedirect ||
        finalUrl.includes('applet-auth-bridge') ||
        finalUrl.includes('__cookie_check') ||
        finalUrl.includes('accounts.google.com') ||
        ct.includes('text/html')
      ) {
        return {
          ok: false,
          authRequired: true,
          status: res.status || 302,
          error: 'Preview session cookie required',
        };
      }
      if (!res.ok) {
        let errText = 'HTTP ' + res.status;
        try {
          const j = await res.json();
          if (j && j.error) errText = String(j.error);
        } catch (_e) {}
        return { ok: false, status: res.status, error: errText };
      }
      const buf = await res.arrayBuffer();
      const bytes = new Uint8Array(buf);
      if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
        return {
          ok: false,
          authRequired: true,
          status: res.status,
          error: 'Server returned non-ZIP response (session refresh required)',
        };
      }
      const chunkSize = 0x4000;
      const parts = [];
      for (let i = 0; i < bytes.length; i += chunkSize) {
        const sub = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
        parts.push(String.fromCharCode.apply(null, sub));
      }
      const base64 = btoa(parts.join(''));
      return {
        ok: true,
        base64,
        buildId: res.headers.get('X-Extension-Build-Id') || '',
        manifestVersion: res.headers.get('X-Extension-Manifest-Version') || '',
        byteLength: bytes.length,
      };
    }, sendResponse);
  }

  if (msg.type === 'BG_MAIN_WORLD_CLICK') {
    return runMessageAsync(async () => {
      const tabId = sender?.tab?.id;
      if (!tabId || !isPortalUrl(sender?.tab?.url || '')) {
        return { ok: false, error: 'Restricted to appointment.ivacbd.com and payment gateways' };
      }
      const clickId = String(msg.clickId || '').trim();
      if (!clickId) return { ok: false, error: 'Missing clickId' };
      const frameId = typeof sender?.frameId === 'number' ? sender.frameId : 0;
      const forceReact = Boolean(msg.forceReact);
      const escalateAll = Boolean(msg.escalateAll);
      try {
        const results = await chrome.scripting.executeScript({
          target: { tabId, frameIds: [frameId] },
          world: 'MAIN',
          args: [clickId, forceReact, escalateAll],
          func: (cid, useReactFirst, useAllFallbacks) => {
            const findTagged = (id) => {
              const sel = '[data-smp-click-id="' + id + '"]';
              const direct = document.querySelector(sel);
              if (direct) return direct;
              const visited = new Set();
              const walk = (root) => {
                if (!root || visited.has(root)) return null;
                visited.add(root);
                try {
                  const found = root.querySelector(sel);
                  if (found) return found;
                  const all = root.querySelectorAll('*');
                  for (let i = 0; i < all.length; i++) {
                    if (all[i].shadowRoot) {
                      const inner = walk(all[i].shadowRoot);
                      if (inner) return inner;
                    }
                  }
                } catch (_e) {}
                return null;
              };
              return walk(document);
            };

            const el = findTagged(cid);
            if (!el) return { ok: false, error: 'Target element not found in MAIN world' };
            try { el.removeAttribute('data-smp-click-id'); } catch (_e) {}

            try {
              const r0 = el.getBoundingClientRect();
              if (r0.top < 0 || r0.bottom > window.innerHeight) {
                el.scrollIntoView({ behavior: 'instant', block: 'center' });
              }
            } catch (_e) {}

            const getReactProps = (node) => {
              if (!node) return null;
              try {
                const keys = Object.keys(node);
                const propsKey = keys.find((k) => k.startsWith('__reactProps$'));
                if (propsKey && node[propsKey] && typeof node[propsKey] === 'object') {
                  return node[propsKey];
                }
                const fiberKey = keys.find(
                  (k) => k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$')
                );
                if (fiberKey && node[fiberKey]) {
                  return node[fiberKey].memoizedProps || node[fiberKey].pendingProps || null;
                }
              } catch (_e) {}
              return null;
            };

            const makeReactEvent = (type, currentTarget) => {
              let prevented = false;
              let stopped = false;
              const nativeEvt = {
                type,
                isTrusted: true,
                bubbles: true,
                cancelable: true,
                button: 0,
                buttons: type.includes('down') ? 1 : 0,
                target: el,
                currentTarget,
                view: window,
                preventDefault: () => { prevented = true; },
                stopPropagation: () => { stopped = true; },
                stopImmediatePropagation: () => { stopped = true; },
              };
              return {
                type,
                bubbles: true,
                cancelable: true,
                defaultPrevented: false,
                isTrusted: true,
                button: 0,
                buttons: type.includes('down') ? 1 : 0,
                target: el,
                currentTarget,
                nativeEvent: nativeEvt,
                preventDefault: () => { prevented = true; },
                stopPropagation: () => { stopped = true; },
                persist: () => {},
                isDefaultPrevented: () => prevented,
                isPropagationStopped: () => stopped,
              };
            };

            const invokeReactClick = () => {
              let cur = el;
              let depth = 0;
              while (cur && cur !== document.body && cur !== document.documentElement && depth < 6) {
                const props = getReactProps(cur);
                if (props && typeof props.onClick === 'function') {
                  try {
                    props.onClick(makeReactEvent('click', cur));
                    return true;
                  } catch (_e) {}
                }
                if (props && typeof props.onClickCapture === 'function') {
                  try {
                    props.onClickCapture(makeReactEvent('click', cur));
                    return true;
                  } catch (_e) {}
                }
                if (cur.tagName === 'FORM') break;
                cur = cur.parentElement;
                depth += 1;
              }
              return false;
            };

            const dispatchFullMainMouse = () => {
              const r = el.getBoundingClientRect();
              const cx = r.left + r.width / 2;
              const cy = r.top + r.height / 2;
              const base = {
                bubbles: true,
                cancelable: true,
                composed: true,
                view: window,
                clientX: cx,
                clientY: cy,
                button: 0,
              };
              try { el.dispatchEvent(new PointerEvent('pointerdown', { ...base, isPrimary: true, buttons: 1 })); } catch (_e) {}
              try { el.dispatchEvent(new MouseEvent('mousedown', { ...base, buttons: 1 })); } catch (_e) {}
              try { el.dispatchEvent(new PointerEvent('pointerup', { ...base, isPrimary: true, buttons: 0 })); } catch (_e) {}
              try { el.dispatchEvent(new MouseEvent('mouseup', { ...base, buttons: 0 })); } catch (_e) {}
            };

            const tryFormSubmit = () => {
              try {
                const btnType = String(el.getAttribute?.('type') || el.type || '').toLowerCase();
                const form = el.form || el.closest?.('form');
                if (!form) return false;
                if (btnType === 'submit' || (el.tagName === 'BUTTON' && btnType !== 'button' && btnType !== 'reset')) {
                  if (typeof form.requestSubmit === 'function') {
                    form.requestSubmit(el.tagName === 'BUTTON' || el.tagName === 'INPUT' ? el : undefined);
                    return true;
                  }
                  const formProps = getReactProps(form);
                  if (formProps && typeof formProps.onSubmit === 'function') {
                    formProps.onSubmit(makeReactEvent('submit', form));
                    return true;
                  }
                }
              } catch (_e) {}
              return false;
            };

            let reactClicked = false;
            let nativeClicked = false;
            let formSubmitted = false;

            if (useReactFirst) {
              dispatchFullMainMouse();
              reactClicked = invokeReactClick();
              if (!reactClicked || useAllFallbacks) {
                try {
                  el.click();
                  nativeClicked = true;
                } catch (_e) {}
              }
              if ((!reactClicked && !nativeClicked) || useAllFallbacks) {
                formSubmitted = tryFormSubmit();
              }
              // Delayed safety fallback if modal/button is still mounted & visible after 110ms
              setTimeout(() => {
                try {
                  if (!el.isConnected || el.disabled || el.getAttribute?.('aria-disabled') === 'true') return;
                  const rect = el.getBoundingClientRect();
                  const st = window.getComputedStyle(el);
                  if (rect.width <= 0 || rect.height <= 0 || st.display === 'none' || st.visibility === 'hidden') return;
                  if (!nativeClicked) {
                    try { el.click(); } catch (_e) {}
                  } else if (!reactClicked) {
                    invokeReactClick();
                  }
                  if (!formSubmitted) tryFormSubmit();
                } catch (_e) {}
              }, 110);
            } else {
              dispatchFullMainMouse();
              try {
                el.click();
                nativeClicked = true;
              } catch (_e) {}
              setTimeout(() => {
                try {
                  if (!el.isConnected || el.disabled || el.getAttribute?.('aria-disabled') === 'true') return;
                  const rect = el.getBoundingClientRect();
                  const st = window.getComputedStyle(el);
                  if (rect.width <= 0 || rect.height <= 0 || st.display === 'none' || st.visibility === 'hidden') return;
                  if (!invokeReactClick()) tryFormSubmit();
                } catch (_e) {}
              }, 110);
            }

            return { ok: true, reactClicked, nativeClicked, formSubmitted };
          },
        });
        const first = Array.isArray(results) && results[0] ? results[0].result : null;
        return first || { ok: false, error: 'No MAIN world click result' };
      } catch (err) {
        return { ok: false, error: err?.message || 'MAIN world click execution failed' };
      }
    }, sendResponse);
  }

  if (msg.type === 'BG_MAIN_WORLD_ATTACH_PDF') {
    return runMessageAsync(async () => {
      const tabId = sender?.tab?.id;
      if (!tabId || !isPortalUrl(sender?.tab?.url || '')) {
        return { ok: false, error: 'Restricted to appointment.ivacbd.com and payment gateways' };
      }
      const targetId = String(msg.targetId || '').trim();
      const fileSpecs = Array.isArray(msg.files) ? msg.files.filter((f) => f && f.base64) : [];
      if (!targetId || fileSpecs.length === 0) {
        return { ok: false, error: 'Missing targetId or PDF payload' };
      }
      const frameId = typeof sender?.frameId === 'number' ? sender.frameId : 0;
      const isDropzone = Boolean(msg.isDropzone);
      const forceReact = Boolean(msg.forceReact);
      try {
        const results = await chrome.scripting.executeScript({
          target: { tabId, frameIds: [frameId] },
          world: 'MAIN',
          args: [targetId, isDropzone, forceReact, fileSpecs],
          func: (tid, dropMode, useReactDirect, specs) => {
            const findTagged = (id) => {
              const sel = '[data-smp-pdf-target="' + id + '"]';
              const direct = document.querySelector(sel);
              if (direct) return direct;
              const visited = new Set();
              const walk = (root) => {
                if (!root || visited.has(root)) return null;
                visited.add(root);
                try {
                  const found = root.querySelector(sel);
                  if (found) return found;
                  const all = root.querySelectorAll('*');
                  for (let i = 0; i < all.length; i++) {
                    if (all[i].shadowRoot) {
                      const inner = walk(all[i].shadowRoot);
                      if (inner) return inner;
                    }
                  }
                } catch (_e) {}
                return null;
              };
              return walk(document);
            };

            const target = findTagged(tid);
            if (!target) return { ok: false, error: 'PDF target not found in MAIN world' };
            try { target.removeAttribute('data-smp-pdf-target'); } catch (_e) {}

            const getReactProps = (node) => {
              if (!node) return null;
              try {
                const keys = Object.keys(node);
                const propsKey = keys.find((k) => k.startsWith('__reactProps$'));
                if (propsKey && node[propsKey] && typeof node[propsKey] === 'object') {
                  return node[propsKey];
                }
                const fiberKey = keys.find(
                  (k) => k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$')
                );
                if (fiberKey && node[fiberKey]) {
                  return node[fiberKey].memoizedProps || node[fiberKey].pendingProps || null;
                }
              } catch (_e) {}
              return null;
            };

            const mainFiles = [];
            for (let i = 0; i < specs.length; i++) {
              const item = specs[i];
              const clean = String(item.base64 || '').replace(/^data:[^;]+;base64,/, '');
              const bin = atob(clean);
              const bytes = new Uint8Array(bin.length);
              for (let j = 0; j < bin.length; j++) bytes[j] = bin.charCodeAt(j);
              const rawName = String(item.fileName || 'webfile.pdf').trim();
              const safeName = rawName.toLowerCase().endsWith('.pdf') ? rawName : rawName + '.pdf';
              mainFiles.push(new window.File([bytes], safeName, { type: 'application/pdf', lastModified: Date.now() }));
            }

            const dt = new window.DataTransfer();
            for (let i = 0; i < mainFiles.length; i++) dt.items.add(mainFiles[i]);

            const highlightEl = (node) => {
              try {
                const rect = node.getBoundingClientRect();
                const vis = rect.width > 0 && rect.height > 0
                  ? node
                  : node.closest?.('label, [class*="upload" i], [class*="drop" i], [role="button"], form') || node;
                vis.style.outline = '2px solid #10b981';
                setTimeout(() => { try { vis.style.outline = ''; } catch (_e) {} }, 2800);
              } catch (_e) {}
            };

            const attachToInput = (inputEl) => {
              try { inputEl.value = ''; } catch (_e) {}
              try {
                const tracker = inputEl._valueTracker;
                if (tracker && typeof tracker.setValue === 'function') tracker.setValue('');
              } catch (_e) {}
              try {
                const desc = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'files');
                if (desc && desc.set) desc.set.call(inputEl, dt.files);
                else inputEl.files = dt.files;
              } catch (_e) {
                inputEl.files = dt.files;
              }
              inputEl.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
              inputEl.dispatchEvent(new Event('change', { bubbles: true, composed: true }));

              let reactOnChangeCalled = false;
              if (useReactDirect) {
                const props = getReactProps(inputEl);
                if (props && typeof props.onChange === 'function') {
                  try {
                    const fakeNative = {
                      type: 'change',
                      isTrusted: true,
                      target: inputEl,
                      currentTarget: inputEl,
                      preventDefault: () => {},
                      stopPropagation: () => {},
                    };
                    props.onChange({
                      type: 'change',
                      bubbles: true,
                      isTrusted: true,
                      target: inputEl,
                      currentTarget: inputEl,
                      nativeEvent: fakeNative,
                      preventDefault: () => {},
                      stopPropagation: () => {},
                      persist: () => {},
                    });
                    reactOnChangeCalled = true;
                  } catch (_e) {}
                }
              }
              highlightEl(inputEl);
              return { ok: true, mode: 'input', count: mainFiles.length, reactOnChangeCalled };
            };

            const attachToDropzone = (dzEl) => {
              const innerInput = dzEl.querySelector?.('input[type="file"]');
              if (!dropMode && innerInput) {
                return attachToInput(innerInput);
              }
              for (const evtType of ['dragenter', 'dragover', 'drop']) {
                let evt;
                try {
                  evt = new DragEvent(evtType, {
                    bubbles: true,
                    cancelable: true,
                    composed: true,
                    dataTransfer: dt,
                  });
                } catch (_e) {
                  evt = new Event(evtType, { bubbles: true, cancelable: true, composed: true });
                }
                try {
                  if (!evt.dataTransfer || evt.dataTransfer.files.length === 0) {
                    Object.defineProperty(evt, 'dataTransfer', { value: dt, configurable: true });
                  }
                } catch (_e2) {}
                dzEl.dispatchEvent(evt);
              }
              let reactOnDropCalled = false;
              let cur = dzEl;
              let depth = 0;
              while (cur && cur !== document.body && depth < 5) {
                const props = getReactProps(cur);
                if (props && typeof props.onDrop === 'function') {
                  try {
                    const dropEvt = {
                      type: 'drop',
                      bubbles: true,
                      cancelable: true,
                      isTrusted: true,
                      target: dzEl,
                      currentTarget: cur,
                      dataTransfer: dt,
                      nativeEvent: {
                        type: 'drop',
                        isTrusted: true,
                        dataTransfer: dt,
                        target: dzEl,
                        currentTarget: cur,
                        preventDefault: () => {},
                        stopPropagation: () => {},
                      },
                      preventDefault: () => {},
                      stopPropagation: () => {},
                      persist: () => {},
                    };
                    props.onDrop(dropEvt);
                    reactOnDropCalled = true;
                    break;
                  } catch (_e) {}
                }
                cur = cur.parentElement;
                depth += 1;
              }
              // If dropzone also has a hidden <input type="file"> and React onDrop wasn't found, trigger the input too
              if (!reactOnDropCalled && innerInput) {
                attachToInput(innerInput);
              }
              highlightEl(dzEl);
              return { ok: true, mode: 'dropzone', count: mainFiles.length, reactOnDropCalled };
            };

            if (!dropMode && target.tagName === 'INPUT' && target.type === 'file') {
              return attachToInput(target);
            }
            return attachToDropzone(target);
          },
        });
        const first = Array.isArray(results) && results[0] ? results[0].result : null;
        return first || { ok: false, error: 'No MAIN world PDF attach result' };
      } catch (err) {
        return { ok: false, error: err?.message || 'MAIN world PDF attach failed' };
      }
    }, sendResponse);
  }

  if (msg.type === 'REPORT_STEP_DEBUG') {
    return runMessageAsync(async () => {
      const state = msg.state && typeof msg.state === 'object' ? { ...msg.state, updatedAt: Date.now() } : null;
      if (state) {
        await chrome.storage.local.set({ liveStepDebug: state }).catch(() => {});
        if (state.status === 'stuck') {
          await recordAutoStuckPageUrlBg(state.url || sender?.tab?.url || '', 'step_stuck', {
            tabId: sender?.tab?.id || 0,
            profileId: tabProfileMap.get(sender?.tab?.id || 0) || '',
            reasonEn: state.hintEn || 'Step stuck',
            reasonBn: state.hintBn || 'ধাপে আটকে গেছে',
          });
        }
      }
      return { ok: true };
    }, sendResponse);
  }

  if (msg.type === 'REPORT_STUCK_PAGE_URL') {
    return runMessageAsync(async () => {
      const targetUrl = String(msg.url || sender?.tab?.url || '');
      const info = await recordAutoStuckPageUrlBg(targetUrl, msg.reason || 'page_stuck', {
        tabId: sender?.tab?.id || 0,
        profileId: String(msg.profileId || tabProfileMap.get(sender?.tab?.id || 0) || ''),
        profileLabel: String(msg.profileLabel || ''),
        reasonEn: msg.reasonEn || '',
        reasonBn: msg.reasonBn || '',
      });
      return { ok: Boolean(info), info };
    }, sendResponse);
  }

  if (msg.type === 'LIVE_IDENTITY_MISMATCH_BLOCK') {
    return runMessageAsync(async () => {
      const ts = Date.now();
      const tabId = sender?.tab?.id || 0;
      const alertObj = {
        id: `idblock-${ts}-${Math.random().toString(36).slice(2, 6)}`,
        active: true,
        tabId,
        profileId: String(msg.profileId || tabProfileMap.get(tabId) || ''),
        profileLabel: String(msg.profileLabel || 'IVAC Profile'),
        source: msg.source === 'live_dom' ? 'live_dom' : 'profile_check',
        mismatches: Array.isArray(msg.mismatches) ? msg.mismatches.map((s) => String(s)).slice(0, 6) : [],
        expectedPassport: String(msg.expectedPassport || ''),
        detectedPassport: String(msg.detectedPassport || ''),
        expectedDob: String(msg.expectedDob || ''),
        detectedDob: String(msg.detectedDob || ''),
        url: String(msg.url || sender?.tab?.url || ''),
        ts,
      };
      await chrome.storage.local.set({ liveIdentityMismatchAlert: alertObj }).catch(() => {});
      await appendBgLog(
        `Identity Mismatch BLOCKED (${alertObj.profileLabel}): ${alertObj.mismatches.join(' | ') || 'Passport/DOB mismatch'}`
      );
      return { ok: true, alert: alertObj };
    }, sendResponse);
  }

  if (msg.type === 'CLEAR_LIVE_IDENTITY_MISMATCH') {
    return runMessageAsync(async () => {
      await chrome.storage.local.set({
        liveIdentityMismatchAlert: {
          id: `idclear-${Date.now()}`,
          active: false,
          tabId: sender?.tab?.id || 0,
          profileId: String(msg.profileId || ''),
          profileLabel: String(msg.profileLabel || ''),
          source: 'profile_check',
          mismatches: [],
          url: String(msg.url || sender?.tab?.url || ''),
          ts: Date.now(),
        },
      }).catch(() => {});
      return { ok: true };
    }, sendResponse);
  }

  if (msg.type === 'REQUEST_LIVE_AUTO_FAILOVER') {
    return runMessageAsync(async () => {
      const now = Date.now();
      if (!globalThis.__smpFailoverCooldownMap) globalThis.__smpFailoverCooldownMap = new Map();
      if (!globalThis.__smpLastFailoverReqAt) globalThis.__smpLastFailoverReqAt = new Map();
      const cooldownMap = globalThis.__smpFailoverCooldownMap;
      const lastReqMap = globalThis.__smpLastFailoverReqAt;

      const store = await chrome.storage.local.get(['profiles', 'savedProfiles', 'activeProfile', 'activeProfileId']);
      const allList = (Array.isArray(store.profiles) && store.profiles.length > 0
        ? store.profiles
        : Array.isArray(store.savedProfiles)
        ? store.savedProfiles
        : []
      ).filter((p) => p && typeof p === 'object' && p.id);

      const senderTabId = sender?.tab?.id || 0;
      const fromId = String(msg.profileId || tabProfileMap.get(senderTabId) || store.activeProfileId || store.activeProfile?.id || '');
      const fromProfile = allList.find((p) => String(p.id) === fromId) || store.activeProfile || null;
      const fromLabel = String(msg.profileLabel || fromProfile?.label || fromProfile?.applicantName || 'Active Profile');

      if (fromProfile && fromProfile.autoFailoverOnBlock === false) {
        return { ok: true, switched: false, reason: 'failover_disabled' };
      }

      const prevTriggerAt = Number(lastReqMap.get(fromId || '__any__') || 0);
      if (now - prevTriggerAt < 12000) {
        return { ok: true, switched: false, reason: 'throttled' };
      }

      const isDemoP = (p) => {
        if (!p) return true;
        if (p.isDemo === true) return true;
        const id = String(p.id || '').toLowerCase();
        const email = String(p.email || '').toLowerCase();
        const lbl = String(p.label || '').toLowerCase();
        return id === 'demo-sandbox' || id.startsWith('demo-') || email.endsWith('@demo.local') || /demo\s*test\s*profile|demo\s*sandbox/.test(lbl);
      };
      const priorityRank = (p) => {
        const tag = String(p?.priorityTag || '').toLowerCase();
        if (tag === 'urgent') return 0;
        if (tag === 'medical') return 1;
        if (tag === 'family') return 2;
        if (tag === 'tourist') return 3;
        const vc = String(p?.visaCategory || '').toLowerCase();
        if (vc.includes('medical')) return 1;
        if (vc.includes('tourist')) return 3;
        return 4;
      };

      const baseCandidates = allList.filter((cand) => {
        if (String(cand.id) === fromId) return false;
        if (isDemoP(cand)) return false;
        if (cand.hasLastConfirmed) return false;
        if (!Array.isArray(cand.preferredDates) || cand.preferredDates.length === 0) return false;
        return true;
      });

      const verified = [];
      let skippedForIdentityCount = 0;
      for (const cand of baseCandidates) {
        if (cand.identityMismatchBlocked === true) {
          skippedForIdentityCount += 1;
        } else {
          verified.push(cand);
        }
      }

      verified.sort((a, b) => priorityRank(a) - priorityRank(b));
      const cooledDown = verified.filter((c) => Number(cooldownMap.get(String(c.id)) || 0) <= now);
      const candidate = (cooledDown.length > 0 ? cooledDown : verified)[0] || null;

      if (!candidate) {
        await appendBgLog(
          `Live Auto-Failover skipped for ${fromLabel}: no verified standby profile (${skippedForIdentityCount} blocked for Passport/DOB mismatch).`
        );
        return { ok: true, switched: false, skippedForIdentityCount, reason: 'no_standby' };
      }

      lastReqMap.set(fromId || '__any__', now);
      if (fromId) cooldownMap.set(fromId, now + 90000);

      const safeReason = ['cloudflare_block', 'tab_error', 'empty_cycles', 'identity_mismatch'].includes(String(msg.reason || ''))
        ? String(msg.reason)
        : 'tab_error';
      const detailEn = String(msg.detailEn || 'Live IVAC block detected — switched to standby profile');
      const detailBn = String(msg.detailBn || 'লাইভ IVAC ব্লক শনাক্ত হয়েছে — স্ট্যান্ডবাই প্রোফাইলে সুইচ করা হয়েছে');
      const evt = {
        id: `live-rot-${now}-${Math.random().toString(36).slice(2, 6)}`,
        at: now,
        tabId: senderTabId,
        fromId,
        fromLabel,
        toId: String(candidate.id),
        toLabel: String(candidate.label || candidate.applicantName || candidate.id),
        reason: safeReason,
        detailEn,
        detailBn,
        skippedForIdentityCount,
        url: String(msg.url || sender?.tab?.url || ''),
      };

      if (senderTabId) {
        tabProfileMap.set(senderTabId, String(candidate.id));
      }
      await chrome.storage.local.set({
        activeProfile: candidate,
        activeProfileId: String(candidate.id),
        pairingCode: String(candidate.androidPairingCode || '').trim().toUpperCase(),
        ivacState: 'running',
        liveFailoverEvent: evt,
      }).catch(() => {});

      await broadcastToPortalTabs({ type: 'EXT_PROFILE_UPDATED', profile: candidate });
      await appendBgLog(
        `Live Auto-Failover (${safeReason}): ${fromLabel} → ${evt.toLabel} (${detailEn})`
      );
      return { ok: true, switched: true, candidate, event: evt };
    }, sendResponse);
  }

  if (msg.type === 'RETRY_CURRENT_STEP') {
    return runMessageAsync(async () => {
      const tabs = await chrome.tabs.query({});
      const portalTabs = tabs.filter((t) => t.id && isPortalUrl(t.url));
      const targetTab = portalTabs.find((t) => t.active) || portalTabs[0];
      if (!targetTab?.id) return { ok: false, error: 'No open IVAC tab found' };
      const res = await sendToTabWithAutoInject(targetTab.id, {
        type: 'EXT_RETRY_CURRENT_STEP',
        stepKey: msg.stepKey || '',
      });
      return res && typeof res === 'object' ? res : { ok: true };
    }, sendResponse);
  }

  if (msg.type === 'START_SELECTOR_PICKER') {
    return runMessageAsync(async () => {
      const stepKey = String(msg.stepKey || '').trim();
      if (!stepKey) return { ok: false, error: 'Missing stepKey' };
      const tabs = await chrome.tabs.query({});
      const portalTabs = tabs.filter((t) => t.id && isPortalUrl(t.url));
      const targetTab = portalTabs.find((t) => t.active) || portalTabs[0];
      if (!targetTab?.id) return { ok: false, error: 'No open IVAC tab found' };
      try {
        await chrome.tabs.update(targetTab.id, { active: true });
        if (typeof targetTab.windowId === 'number') {
          await chrome.windows.update(targetTab.windowId, { focused: true }).catch(() => {});
        }
      } catch (_e) {}
      const res = await sendToTabWithAutoInject(targetTab.id, {
        type: 'EXT_START_SELECTOR_PICKER',
        stepKey,
      });
      return res && typeof res === 'object' ? res : { ok: true };
    }, sendResponse);
  }

  if (msg.type === 'SAVE_CUSTOM_SELECTOR') {
    return runMessageAsync(async () => {
      const stepKey = String(msg.stepKey || '').trim();
      const selector = String(msg.selector || '').trim();
      if (!stepKey || !selector) return { ok: false, error: 'Invalid selector' };
      const st = await chrome.storage.local.get(['customSelectorMap']);
      const map = st.customSelectorMap && typeof st.customSelectorMap === 'object' ? { ...st.customSelectorMap } : {};
      map[stepKey] = selector;
      await chrome.storage.local.set({ customSelectorMap: map }).catch(() => {});
      const tabs = await chrome.tabs.query({});
      await Promise.all(
        tabs
          .filter((t) => t.id && isPortalUrl(t.url))
          .map((t) => sendToTabWithAutoInject(t.id, { type: 'EXT_CUSTOM_SELECTORS_UPDATED', selectors: map }).catch(() => {}))
      );
      await appendBgLog(`Mapped custom button selector for step "${stepKey}": ${selector}`);
      return { ok: true, selectors: map };
    }, sendResponse);
  }

  if (msg.type === 'RESET_CUSTOM_SELECTOR') {
    return runMessageAsync(async () => {
      const stepKey = String(msg.stepKey || '').trim();
      const st = await chrome.storage.local.get(['customSelectorMap']);
      const map = st.customSelectorMap && typeof st.customSelectorMap === 'object' ? { ...st.customSelectorMap } : {};
      if (stepKey) {
        delete map[stepKey];
      } else {
        Object.keys(map).forEach((k) => delete map[k]);
      }
      await chrome.storage.local.set({ customSelectorMap: map }).catch(() => {});
      const tabs = await chrome.tabs.query({});
      await Promise.all(
        tabs
          .filter((t) => t.id && isPortalUrl(t.url))
          .map((t) => sendToTabWithAutoInject(t.id, { type: 'EXT_CUSTOM_SELECTORS_UPDATED', selectors: map }).catch(() => {}))
      );
      return { ok: true, selectors: map };
    }, sendResponse);
  }

  safeReply(sendResponse, { ok: false, error: 'Unknown action' });
  return false;
});

ensureAlarmAndFastPoll().catch(() => {});
syncLiveAutomationRules().catch(() => {});
(async () => {
  try {
    const st = await chrome.storage.local.get(['pendingUpdatedBuildId']);
    if (st && st.pendingUpdatedBuildId) {
      const updatedId = String(st.pendingUpdatedBuildId);
      await chrome.storage.local.remove(['pendingUpdatedBuildId']).catch(() => {});
      await syncLiveAutomationRules();
      await injectIntoExistingPortalTabs();
      setTimeout(() => { injectIntoExistingPortalTabs().catch(() => {}); }, 450);
      await appendBgLog(`Direct extension update activated (${updatedId}) — new features live on open IVAC tabs.`);
    }
  } catch (_e) {}
})();
