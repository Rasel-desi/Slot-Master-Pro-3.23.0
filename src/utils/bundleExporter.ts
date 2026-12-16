import JSZip from 'jszip';
import type {ProfileSettings} from '../types';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

async function fetchAssetBlob(path: string): Promise<Blob | null> {
  try {
    const res = await fetch(path);
    if (!res.ok) return null;
    return await res.blob();
  } catch {
    return null;
  }
}

export async function exportChromeExtensionZip(
  profiles: ProfileSettings[],
  bannerAssetUrl: string
): Promise<void> {
  const zip = new JSZip();

  const bridgeOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://example.com';

  const hostPermissions = Array.from(
    new Set([
      'https://*.ivacbd.com/*',
      'https://*.bkash.com/*',
      'https://*.mynagad.com/*',
      'https://*.sslcommerz.com/*',
      `${bridgeOrigin}/*`,
    ])
  );

  const manifest = {
    manifest_version: 3,
    name: 'Slot Master Pro 3.26.0',
    version: '3.26.0',
    author: 'মোঃ মনিরুজ্জামান রাসেল (017rasel@gmail.com | WhatsApp: 01740610375)',
    description:
      'Multi-profile Indian Visa appointment assistant with mission/center auto-select, 4-PDF webfile auto-retry, 2-second Android OTP sync, per-profile pairing code, audio alerts, cookie copy/paste, and EN/BN dark-light UI.',
    permissions: ['storage', 'alarms', 'notifications', 'cookies', 'activeTab', 'scripting'],
    host_permissions: hostPermissions,
    icons: {
      '16': 'icons/icon-16.png',
      '48': 'icons/icon-48.png',
      '128': 'icons/icon-128.png',
    },
    action: {
      default_popup: 'popup.html',
      default_title: 'Slot Master Pro 3.26.0',
      default_icon: {
        '16': 'icons/icon-16.png',
        '48': 'icons/icon-48.png',
        '128': 'icons/icon-128.png',
      },
    },
    background: {
      service_worker: 'background.js',
    },
    content_scripts: [
      {
        matches: [
          'https://*.ivacbd.com/*',
          'https://*.bkash.com/*',
          'https://*.mynagad.com/*',
          'https://*.sslcommerz.com/*',
        ],
        js: ['content.js'],
        run_at: 'document_idle',
      },
    ],
    options_page: 'options.html',
  };

  zip.file('manifest.json', JSON.stringify(manifest, null, 2));

  // Add real PNG icons from public/
  const icon16 = await fetchAssetBlob('/icon-16.png');
  const icon48 = await fetchAssetBlob('/icon-48.png');
  const icon128 = await fetchAssetBlob('/icon-128.png');
  if (icon16) zip.file('icons/icon-16.png', icon16);
  if (icon48) zip.file('icons/icon-48.png', icon48);
  if (icon128) zip.file('icons/icon-128.png', icon128);

  const bannerBlob = await fetchAssetBlob(bannerAssetUrl);
  if (bannerBlob) {
    zip.file('promo/promotional-banner-1280x720.jpg', bannerBlob);
  }

  // Export sanitized profile presets (no raw PINs or raw cookies exported in zip)
  const sanitizedProfiles = profiles.map((p) => ({
    id: p.id,
    label: p.label,
    applicantName: p.applicantName,
    missionId: p.missionId,
    centerId: p.centerId,
    visaCategory: p.visaCategory,
    preferredDates: p.preferredDates,
    retryIntervalSec: p.retryIntervalSec,
    maxPdfRetries: p.maxPdfRetries,
    paymentProvider: p.paymentProvider,
    androidPairingCode: p.androidPairingCode,
  }));
  zip.file('presets/profiles.json', JSON.stringify(sanitizedProfiles, null, 2));

  zip.file(
    'popup.html',
    `<!doctype html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8" />
  <title>Slot Master Pro 3.26.0</title>
  <link rel="stylesheet" href="popup.css" />
</head>
<body>
  <div class="app" id="app">
    <header class="hdr">
      <div class="brand">
        <img src="icons/icon-48.png" alt="Icon" class="logo" />
        <div>
          <h1>Slot Master Pro</h1>
          <span class="ver">v3.26.0 · Live 2s OTP</span>
        </div>
      </div>
      <div class="toggles">
        <button id="langBtn" class="chip">EN / বাং</button>
        <button id="themeBtn" class="chip">Light</button>
      </div>
    </header>

    <section class="card">
      <label class="lbl" id="lblProfile">Profile</label>
      <select id="profileSelect"></select>
    </section>

    <section class="card otp-card">
      <div class="row">
        <span class="lbl" id="lblPairing">Android OTP Pairing (2s Live)</span>
        <label class="sync-toggle">
          <input type="checkbox" id="autoOtpToggle" checked />
          <span id="lblAutoOtp">Auto</span>
        </label>
      </div>
      <div class="pair-row">
        <input id="pairingInput" type="text" placeholder="PAIR-XXXX" autocomplete="off" />
        <button id="savePairingBtn" class="chip chip-emerald">Save</button>
        <button id="syncNowBtn" class="chip">Sync</button>
      </div>
      <div class="otp-live" id="otpLiveBox">
        <div class="otp-meta">
          <span class="dot" id="otpDot"></span>
          <span id="otpStatusText">Listening every 2s...</span>
        </div>
        <div class="otp-code-row" id="otpCodeRow" style="display:none;">
          <strong id="otpCodeVal">------</strong>
          <div class="otp-actions">
            <button id="copyOtpBtn" class="chip">Copy</button>
            <button id="fillOtpBtn" class="chip chip-emerald">Fill Tab</button>
          </div>
        </div>
      </div>
    </section>

    <section class="card stage-box">
      <div class="row">
        <span class="lbl" id="lblStage">Stage</span>
        <strong id="stageText">Slot round-robin</strong>
      </div>
      <div class="bar" id="segBar"></div>
    </section>

    <div class="controls">
      <button id="startBtn" class="btn btn-run">START</button>
      <button id="pauseBtn" class="btn btn-pause">PAUSE</button>
      <button id="stopBtn" class="btn btn-stop">STOP</button>
    </div>

    <div class="metrics">
      <div class="kpi"><span id="mAttempts">0</span><small id="lblAtt">Attempts</small></div>
      <div class="kpi"><span id="mCycle">1</span><small id="lblCyc">Cycle</small></div>
      <div class="kpi"><span id="mDates">9</span><small id="lblDat">Dates</small></div>
      <div class="kpi"><span id="mNext">2s</span><small id="lblNxt">Next</small></div>
    </div>

    <section class="card sound-row">
      <label><input type="checkbox" id="soundToggle" checked /> <span id="lblSound">Sound</span></label>
      <input type="range" id="volRange" min="0" max="1" step="0.05" value="0.7" />
    </section>

    <section class="card">
      <div class="row">
        <span class="lbl" id="lblLog">Activity Log</span>
        <button id="copyCookieBtn" class="chip">Copy Cookies</button>
      </div>
      <pre id="logBox"></pre>
    </section>
  </div>
  <script src="popup.js"></script>
</body>
</html>
`
  );

  zip.file(
    'popup.css',
    `* { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }
body { margin: 0; width: 392px; background: #070e17; color: #f1f5f9; }
html.light body { background: #f8fafc; color: #0f172a; }
.app { padding: 14px; display: flex; flex-direction: column; gap: 10px; }
.hdr { display: flex; justify-content: space-between; align-items: center; }
.brand { display: flex; align-items: center; gap: 8px; }
.logo { width: 32px; height: 32px; border-radius: 8px; }
h1 { margin: 0; font-size: 14px; font-weight: 700; }
.ver { font-size: 11px; color: #34d399; }
html.light .ver { color: #059669; }
.toggles { display: flex; gap: 6px; }
.chip { background: #111c2b; color: #cbd5e1; border: 1px solid #1e293b; border-radius: 999px; padding: 4px 9px; font-size: 11px; font-weight: 600; cursor: pointer; }
.chip:hover { border-color: #38bdf8; color: #fff; }
.chip-emerald { background: rgba(16,185,129,.18); border-color: rgba(16,185,129,.55); color: #34d399; }
.chip-emerald:hover { background: #10b981; color: #04130e; }
html.light .chip { background: #fff; color: #334155; border-color: #cbd5e1; }
html.light .chip-emerald { background: #ecfdf5; border-color: #10b981; color: #047857; }
.card { background: #0d1624; border: 1px solid #1e293b; border-radius: 10px; padding: 10px; }
html.light .card { background: #fff; border-color: #e2e8f0; }
.lbl { font-size: 11px; color: #94a3b8; font-weight: 600; }
select, input[type="text"] { width: 100%; margin-top: 4px; padding: 6px 8px; border-radius: 7px; background: #070e17; color: inherit; border: 1px solid #334155; font-size: 12px; }
html.light select, html.light input[type="text"] { background: #f8fafc; border-color: #cbd5e1; }
.pair-row { display: flex; align-items: center; gap: 6px; margin-top: 5px; }
.pair-row input[type="text"] { margin-top: 0; font-family: monospace; font-weight: 700; letter-spacing: 0.4px; }
.sync-toggle { display: inline-flex; align-items: center; gap: 4px; font-size: 11px; color: #34d399; font-weight: 600; cursor: pointer; }
html.light .sync-toggle { color: #059669; }
.otp-live { margin-top: 8px; padding: 8px; border-radius: 8px; background: rgba(16,185,129,.08); border: 1px solid rgba(16,185,129,.28); }
html.light .otp-live { background: #f0fdf4; border-color: #86efac; }
.otp-meta { display: flex; align-items: center; gap: 6px; font-size: 11px; color: #94a3b8; }
html.light .otp-meta { color: #475569; }
.dot { width: 8px; height: 8px; border-radius: 999px; background: #22c55e; flex-shrink: 0; }
.dot.off { background: #64748b; }
.otp-code-row { margin-top: 6px; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.otp-code-row strong { font-family: monospace; font-size: 18px; letter-spacing: 3px; color: #4ade80; }
html.light .otp-code-row strong { color: #15803d; }
.otp-actions { display: flex; gap: 5px; }
.row { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.bar { display: grid; grid-template-columns: repeat(10, 1fr); gap: 4px; margin-top: 8px; }
.bar div { height: 6px; border-radius: 4px; background: #1e293b; }
.bar div.on { background: linear-gradient(90deg, #10b981, #06b6d4); }
.controls { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; }
.btn { border-radius: 999px; padding: 9px 6px; font-size: 11px; font-weight: 700; cursor: pointer; border: 1.5px solid transparent; }
.btn-run { background: linear-gradient(90deg, #059669, #0d9488); color: #fff; border-color: #34d399; }
.btn-pause { background: rgba(245,158,11,.15); color: #fbbf24; border-color: #f59e0b; }
.btn-stop { background: rgba(244,63,94,.16); color: #fb7185; border-color: #f43f5e; }
.metrics { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
.kpi { background: #0d1624; border: 1px solid #1e293b; border-radius: 8px; padding: 8px 4px; text-align: center; }
html.light .kpi { background: #fff; border-color: #e2e8f0; }
.kpi span { display: block; font-size: 16px; font-weight: 700; font-variant-numeric: tabular-nums; }
.kpi small { font-size: 10px; color: #94a3b8; }
.sound-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; font-size: 12px; }
pre { margin: 8px 0 0; max-height: 96px; overflow: auto; font-size: 10px; font-family: monospace; color: #94a3b8; white-space: pre-wrap; }
`
  );

  zip.file(
    'popup.js',
    `let lang = 'en';
let status = 'idle';
let attempts = 0;
let cycle = 1;
let soundEnabled = true;
let volume = 0.7;
let loadedProfiles = [];
let latestOtpRecord = null;
let popupPollTimer = null;

const segBar = document.getElementById('segBar');
for (let i = 0; i < 10; i++) {
  const d = document.createElement('div');
  if (i < 3) d.className = 'on';
  segBar.appendChild(d);
}

function log(msg) {
  const box = document.getElementById('logBox');
  const t = new Date().toLocaleTimeString();
  box.textContent = \`[\${t}] \${msg}\\n\` + box.textContent;
}

let sharedAudioCtx = null;
function beep(count) {
  if (!soundEnabled) return;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume().catch(() => {});
  const notes = [784, 988, 1175, 1568];
  const total = Math.max(1, Math.min(notes.length, count));
  for (let i = 0; i < total; i++) {
    const start = sharedAudioCtx.currentTime + i * 0.11;
    const osc = sharedAudioCtx.createOscillator();
    const g = sharedAudioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(notes[i], start);
    g.gain.setValueAtTime(0.001, start);
    g.gain.linearRampToValueAtTime(Math.max(0.01, volume * 0.35), start + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
    osc.connect(g); g.connect(sharedAudioCtx.destination);
    osc.start(start);
    osc.stop(start + 0.3);
  }
}

function renderOtpCard(rec, autoOn) {
  const dot = document.getElementById('otpDot');
  const txt = document.getElementById('otpStatusText');
  const row = document.getElementById('otpCodeRow');
  const val = document.getElementById('otpCodeVal');
  dot.className = autoOn ? 'dot' : 'dot off';
  if (rec && rec.otpCode) {
    latestOtpRecord = rec;
    const kindLbl = rec.kind === 'payment'
      ? (lang === 'en' ? 'Payment OTP' : 'পেমেন্ট OTP')
      : (lang === 'en' ? 'Login OTP' : 'লগইন OTP');
    const timeStr = rec.receivedAt ? new Date(rec.receivedAt).toLocaleTimeString() : '';
    txt.textContent = \`\${kindLbl} · \${rec.sender || 'SMS'} · \${timeStr}\`;
    val.textContent = rec.otpCode;
    row.style.display = 'flex';
  } else {
    txt.textContent = autoOn
      ? (lang === 'en' ? 'Listening every 2s for Android OTP...' : 'প্রতি ২ সেকেন্ডে Android OTP চেক চলছে...')
      : (lang === 'en' ? 'Auto-OTP paused' : 'অটো-OTP বন্ধ আছে');
    row.style.display = 'none';
  }
}

async function applyPairingCode(code, silent) {
  const cleaned = String(code || '').trim().toUpperCase();
  if (!cleaned) return;
  document.getElementById('pairingInput').value = cleaned;
  await chrome.storage.local.set({ pairingCode: cleaned });
  chrome.runtime.sendMessage({ type: 'SET_PAIRING_CODE', pairingCode: cleaned }, () => {
    if (!silent) {
      log(lang === 'en' ? \`Pairing code set to \${cleaned} (2s live sync active).\` : \`পিয়ারিং কোড সেট হয়েছে: \${cleaned} (প্রতি ২ সেকেন্ডে সিঙ্ক চালু)।\`);
    }
  });
}

async function initPopup() {
  const list = await fetch('presets/profiles.json').then(r => r.json()).catch(() => []);
  loadedProfiles = Array.isArray(list) ? list : [];
  const sel = document.getElementById('profileSelect');
  loadedProfiles.forEach(p => {
    const opt = document.createElement('option');
    opt.value = p.id;
    const namePart = p.applicantName ? \` · \${p.applicantName}\` : '';
    opt.textContent = \`\${p.label}\${namePart} (\${p.paymentProvider})\`;
    sel.appendChild(opt);
  });

  const store = await chrome.storage.local.get(['activeProfileId', 'pairingCode', 'autoOtpSync', 'lastReceivedOtp']);
  const selectedProfile =
    loadedProfiles.find(p => p.id === store.activeProfileId) || loadedProfiles[0] || null;
  if (selectedProfile) {
    sel.value = selectedProfile.id;
    document.getElementById('mDates').textContent = (selectedProfile.preferredDates || []).length || 1;
    document.getElementById('mNext').textContent = \`\${selectedProfile.retryIntervalSec || 2}s\`;
  }

  const initialCode = store.pairingCode || selectedProfile?.androidPairingCode || '';
  document.getElementById('pairingInput').value = initialCode;
  const autoOn = store.autoOtpSync !== false;
  document.getElementById('autoOtpToggle').checked = autoOn;
  renderOtpCard(store.lastReceivedOtp || null, autoOn);

  if (initialCode && !store.pairingCode) {
    await applyPairingCode(initialCode, true);
  }

  // Keep popup live-updated every 2s while open
  popupPollTimer = setInterval(() => {
    if (document.getElementById('autoOtpToggle').checked) {
      chrome.runtime.sendMessage({ type: 'POLL_OTP_NOW' });
    }
  }, 2000);
}

initPopup();

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.lastReceivedOtp && changes.lastReceivedOtp.newValue) {
    const nextOtp = changes.lastReceivedOtp.newValue;
    const autoOn = document.getElementById('autoOtpToggle').checked;
    renderOtpCard(nextOtp, autoOn);
    beep(nextOtp.kind === 'payment' ? 3 : 2);
    log(\`OTP \${nextOtp.otpCode} received (\${nextOtp.sender || 'Android'}) & auto-filled!\`);
  }
});

document.getElementById('profileSelect').addEventListener('change', async (e) => {
  const chosen = loadedProfiles.find(p => p.id === e.target.value);
  if (!chosen) return;
  await chrome.storage.local.set({ activeProfileId: chosen.id });
  document.getElementById('mDates').textContent = (chosen.preferredDates || []).length || 1;
  document.getElementById('mNext').textContent = \`\${chosen.retryIntervalSec || 2}s\`;
  if (chosen.androidPairingCode) {
    await applyPairingCode(chosen.androidPairingCode, false);
  }
});

document.getElementById('savePairingBtn').addEventListener('click', () => {
  applyPairingCode(document.getElementById('pairingInput').value, false);
});

document.getElementById('syncNowBtn').addEventListener('click', () => {
  const code = document.getElementById('pairingInput').value.trim();
  if (code) applyPairingCode(code, true);
  chrome.runtime.sendMessage({ type: 'POLL_OTP_NOW' }, () => {
    log(lang === 'en' ? 'Checked relay server for new OTP.' : 'নতুন OTP-র জন্য সার্ভার চেক করা হয়েছে।');
  });
});

document.getElementById('autoOtpToggle').addEventListener('change', async (e) => {
  const enabled = e.target.checked;
  await chrome.storage.local.set({ autoOtpSync: enabled });
  chrome.runtime.sendMessage({ type: 'TOGGLE_AUTO_OTP', enabled });
  renderOtpCard(latestOtpRecord, enabled);
});

document.getElementById('copyOtpBtn').addEventListener('click', async () => {
  if (!latestOtpRecord?.otpCode) return;
  await navigator.clipboard.writeText(String(latestOtpRecord.otpCode));
  log(\`Copied OTP \${latestOtpRecord.otpCode}\`);
});

document.getElementById('fillOtpBtn').addEventListener('click', () => {
  if (!latestOtpRecord?.otpCode) return;
  chrome.runtime.sendMessage({ type: 'FILL_OTP_ACTIVE_TAB', otpCode: latestOtpRecord.otpCode }, () => {
    log(\`Filled OTP \${latestOtpRecord.otpCode} into active tab.\`);
  });
});

document.getElementById('langBtn').addEventListener('click', () => {
  lang = lang === 'en' ? 'bn' : 'en';
  document.getElementById('lblProfile').textContent = lang === 'en' ? 'Profile' : 'প্রোফাইল';
  document.getElementById('lblPairing').textContent = lang === 'en' ? 'Android OTP Pairing (2s Live)' : 'এন্ড্রোয়েড OTP পিয়ারিং (২ সেকেন্ড লাইভ)';
  document.getElementById('lblAutoOtp').textContent = lang === 'en' ? 'Auto' : 'অটো';
  document.getElementById('savePairingBtn').textContent = lang === 'en' ? 'Save' : 'সেভ';
  document.getElementById('syncNowBtn').textContent = lang === 'en' ? 'Sync' : 'সিঙ্ক';
  document.getElementById('copyOtpBtn').textContent = lang === 'en' ? 'Copy' : 'কপি';
  document.getElementById('fillOtpBtn').textContent = lang === 'en' ? 'Fill Tab' : 'অটো-ফিল';
  document.getElementById('lblStage').textContent = lang === 'en' ? 'Stage' : 'ধাপ';
  document.getElementById('lblSound').textContent = lang === 'en' ? 'Sound' : 'সাউন্ড';
  document.getElementById('lblLog').textContent = lang === 'en' ? 'Activity Log' : 'কার্যক্রমের লগ';
  document.getElementById('lblAtt').textContent = lang === 'en' ? 'Attempts' : 'চেষ্টা';
  document.getElementById('lblCyc').textContent = lang === 'en' ? 'Cycle' : 'সাইকেল';
  document.getElementById('lblDat').textContent = lang === 'en' ? 'Dates' : 'তারিখ';
  document.getElementById('lblNxt').textContent = lang === 'en' ? 'Next' : 'পরবর্তী';
  document.getElementById('startBtn').textContent =
    status === 'running'
      ? (lang === 'en' ? 'RUNNING' : 'চলছে')
      : (lang === 'en' ? 'START' : 'স্টার্ট');
  document.getElementById('pauseBtn').textContent = lang === 'en' ? 'PAUSE' : 'পজ';
  document.getElementById('stopBtn').textContent = lang === 'en' ? 'STOP' : 'স্টপ';
  renderOtpCard(latestOtpRecord, document.getElementById('autoOtpToggle').checked);
});

document.getElementById('themeBtn').addEventListener('click', (e) => {
  document.documentElement.classList.toggle('light');
  e.target.textContent = document.documentElement.classList.contains('light') ? 'Dark' : 'Light';
});

document.getElementById('soundToggle').addEventListener('change', (e) => {
  soundEnabled = e.target.checked;
});
document.getElementById('volRange').addEventListener('input', (e) => {
  volume = parseFloat(e.target.value);
});

document.getElementById('startBtn').addEventListener('click', () => {
  status = 'running';
  attempts++;
  document.getElementById('mAttempts').textContent = attempts;
  const pairingCode = document.getElementById('pairingInput').value.trim();
  chrome.runtime.sendMessage({
    type: 'START_ASSISTANT',
    profileId: document.getElementById('profileSelect').value,
    pairingCode
  });
  beep(1);
  log('Started profile assistant + 2s live OTP sync.');
});
document.getElementById('pauseBtn').addEventListener('click', () => {
  status = 'paused';
  chrome.runtime.sendMessage({ type: 'PAUSE_ASSISTANT' });
  log('Workflow paused.');
});
document.getElementById('stopBtn').addEventListener('click', () => {
  status = 'stopped';
  chrome.runtime.sendMessage({ type: 'STOP_ASSISTANT' });
  log('Workflow stopped.');
});
document.getElementById('copyCookieBtn').addEventListener('click', async () => {
  try {
    const cookies = await chrome.cookies.getAll({ domain: 'ivacbd.com' });
    await navigator.clipboard.writeText(JSON.stringify(cookies, null, 2));
    log(\`Copied \${cookies.length} session cookie(s).\`);
  } catch (err) {
    log('Cookie permission required on active IVAC tab.');
  }
});

window.addEventListener('unload', () => {
  if (popupPollTimer) clearInterval(popupPollTimer);
});
`
  );

  zip.file(
    'presets/bridge.json',
    JSON.stringify(
      {
        relayBaseUrl: bridgeOrigin,
        defaultPairingCode: profiles[0]?.androidPairingCode || '',
        pollIntervalMs: 2000,
        profilePairingCodes: Object.fromEntries(
          profiles.map((p) => [p.id, p.androidPairingCode])
        ),
      },
      null,
      2
    )
  );

  zip.file(
    'background.js',
    `const RELAY_BASE_URL = '${bridgeOrigin}';
const FAST_POLL_MS = 2000;
let fastPollTimer = null;
let isPollingNow = false;

async function ensureAlarmAndFastPoll() {
  chrome.alarms.create('otpPollKeepAlive', { periodInMinutes: 0.5 });
  const store = await chrome.storage.local.get(['autoOtpSync']);
  if (store.autoOtpSync === false) {
    stopFastPoll();
    return;
  }
  startFastPoll();
}

function startFastPoll() {
  if (fastPollTimer) return;
  pollAndroidOtp();
  fastPollTimer = setInterval(() => {
    pollAndroidOtp();
  }, FAST_POLL_MS);
}

function stopFastPoll() {
  if (fastPollTimer) {
    clearInterval(fastPollTimer);
    fastPollTimer = null;
  }
}

chrome.runtime.onInstalled.addListener(() => {
  console.log('Slot Master Pro 3.26.0 installed (2s fast OTP bridge active).');
  chrome.storage.local.get(['autoOtpSync'], (res) => {
    if (typeof res.autoOtpSync === 'undefined') {
      chrome.storage.local.set({ autoOtpSync: true });
    }
    ensureAlarmAndFastPoll();
  });
});

chrome.runtime.onStartup.addListener(() => {
  ensureAlarmAndFastPoll();
});

async function injectOtpIntoActiveTab(otpCode) {
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tabId = tabs[0]?.id;
    if (!tabId) return false;
    await chrome.scripting.executeScript({
      target: { tabId },
      func: (otp) => {
        const cleanOtp = String(otp || '').trim();
        if (!cleanOtp) return;

        // 1) Broadcast to content script listener
        window.postMessage({ source: 'IVAC_PRO_EXT', action: 'FILL_OTP', payload: { otp: cleanOtp } }, '*');

        // 2) Direct framework-safe DOM fill (works on React/Vue/Angular & payment gateways)
        const setNativeVal = (el, val) => {
          const proto = Object.getPrototypeOf(el);
          const desc = Object.getOwnPropertyDescriptor(proto, 'value') ||
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
          if (desc && desc.set) desc.set.call(el, val);
          else el.value = val;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
        };

        const isVisible = (el) => {
          if (!el || el.disabled || el.readOnly) return false;
          const style = window.getComputedStyle(el);
          return style.display !== 'none' && style.visibility !== 'hidden' && el.offsetParent !== null;
        };

        // Check split single-character OTP boxes (e.g. 4 or 6 separate boxes)
        const singleCharBoxes = Array.from(
          document.querySelectorAll('input[maxlength="1"]')
        ).filter(isVisible);
        if (singleCharBoxes.length >= 4 && singleCharBoxes.length <= 8) {
          const digits = cleanOtp.split('');
          singleCharBoxes.forEach((box, idx) => {
            if (digits[idx] !== undefined) setNativeVal(box, digits[idx]);
          });
          return;
        }

        // Otherwise match standard OTP / verification code input
        const selectors = [
          'input[autocomplete="one-time-code"]',
          'input[name*="otp" i]',
          'input[id*="otp" i]',
          'input[placeholder*="otp" i]',
          'input[name*="verification" i]',
          'input[id*="verification" i]',
          'input[placeholder*="code" i]',
          'input[name*="code" i]'
        ];
        for (const sel of selectors) {
          const el = Array.from(document.querySelectorAll(sel)).find(isVisible);
          if (el) {
            el.focus();
            setNativeVal(el, cleanOtp);
            return;
          }
        }
      },
      args: [String(otpCode)]
    });
    return true;
  } catch (_err) {
    return false;
  }
}

async function pollAndroidOtp() {
  if (isPollingNow) return;
  isPollingNow = true;
  try {
    const store = await chrome.storage.local.get(['pairingCode', 'autoOtpSync', 'lastOtpTs', 'lastOtpId']);
    if (store.autoOtpSync === false) return;

    let code = store.pairingCode;
    if (!code) {
      const cfg = await fetch(chrome.runtime.getURL('presets/bridge.json')).then(r => r.json());
      code = cfg.defaultPairingCode;
      if (code) await chrome.storage.local.set({ pairingCode: code });
    }
    if (!code) return;

    const sinceTs = Number(store.lastOtpTs || 0);
    const url = \`\${RELAY_BASE_URL}/api/otp/latest?pairingCode=\${encodeURIComponent(code)}&since=\${sinceTs}\`;
    const resp = await fetch(url, { cache: 'no-store' });
    if (!resp.ok) return;
    const data = await resp.json();
    if (!data.ok || !Array.isArray(data.messages) || data.messages.length === 0) return;

    const latest = data.messages[0];
    if (latest.id && latest.id === store.lastOtpId) return;

    const nextTs = Math.max(sinceTs, Number(latest.receivedAt || Date.now()));
    await chrome.storage.local.set({
      lastOtpTs: nextTs,
      lastOtpId: latest.id || '',
      lastReceivedOtp: {
        id: latest.id,
        otpCode: latest.otpCode,
        sender: latest.sender || 'Android',
        kind: latest.kind || 'login',
        receivedAt: nextTs
      }
    });

    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icons/icon-128.png',
      title: latest.kind === 'payment' ? 'Payment OTP Received' : 'Login OTP Received',
      message: \`OTP \${latest.otpCode} from \${latest.sender || 'Android'} — Auto-filled!\`,
      priority: 2
    });

    await injectOtpIntoActiveTab(latest.otpCode);

    if (latest.id) {
      await fetch(\`\${RELAY_BASE_URL}/api/otp/ack\`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pairingCode: code, id: latest.id })
      }).catch(() => {});
    }
  } catch (_err) {
    // Retry on next 2s tick
  } finally {
    isPollingNow = false;
  }
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'otpPollKeepAlive') {
    ensureAlarmAndFastPoll();
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === 'START_ASSISTANT') {
    const updates = { ivacState: 'running', activeProfileId: msg.profileId, autoOtpSync: true };
    if (msg.pairingCode) updates.pairingCode = String(msg.pairingCode).trim().toUpperCase();
    chrome.storage.local.set(updates, () => {
      chrome.notifications.create({
        type: 'basic',
        iconUrl: 'icons/icon-128.png',
        title: 'Slot Master Pro 3.26.0',
        message: 'Assistant started with 2s live Android OTP sync.'
      });
      startFastPoll();
      sendResponse({ ok: true });
    });
    return true;
  } else if (msg.type === 'SET_PAIRING_CODE') {
    const nextCode = String(msg.pairingCode || '').trim().toUpperCase();
    chrome.storage.local.set({ pairingCode: nextCode, lastOtpTs: 0, lastOtpId: '' }, () => {
      startFastPoll();
      pollAndroidOtp();
      sendResponse({ ok: true });
    });
    return true;
  } else if (msg.type === 'POLL_OTP_NOW') {
    pollAndroidOtp().then(() => sendResponse({ ok: true }));
    return true;
  } else if (msg.type === 'TOGGLE_AUTO_OTP') {
    if (msg.enabled) startFastPoll();
    else stopFastPoll();
    sendResponse({ ok: true });
  } else if (msg.type === 'FILL_OTP_ACTIVE_TAB') {
    injectOtpIntoActiveTab(msg.otpCode).then((ok) => sendResponse({ ok }));
    return true;
  } else if (msg.type === 'PAUSE_ASSISTANT') {
    chrome.storage.local.set({ ivacState: 'paused' });
    sendResponse({ ok: true });
  } else if (msg.type === 'STOP_ASSISTANT') {
    chrome.storage.local.set({ ivacState: 'stopped' });
    sendResponse({ ok: true });
  } else if (msg.type === 'SLOT_FOUND') {
    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icons/icon-128.png',
      title: 'Appointment Slot Found!',
      message: \`Date \${msg.date} is ready. Proceeding to payment page.\`,
      priority: 2
    });
    sendResponse({ ok: true });
  }
});

// Start fast 2s OTP listener immediately whenever service worker wakes
ensureAlarmAndFastPoll();
`
  );

  zip.file(
    'content.js',
    `// Slot Master Pro 3.26.0 Content Script
// User-controlled helper for mission/center selection, PDF retry queue, and smart OTP entry.
// Always comply with official portal terms and complete any human-verification challenges manually.

(function () {
  console.info('[Slot Master Pro 3.26.0] Content helper ready.');

  function setNativeValue(el, value) {
    const proto = Object.getPrototypeOf(el);
    const desc =
      Object.getOwnPropertyDescriptor(proto, 'value') ||
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    if (desc && desc.set) desc.set.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
  }

  function isVisibleInput(el) {
    if (!el || el.disabled || el.readOnly) return false;
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden' && el.offsetParent !== null;
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data || event.data.source !== 'IVAC_PRO_EXT') return;
    const { action, payload } = event.data;

    if (action === 'FILL_OTP' && payload?.otp) {
      const cleanOtp = String(payload.otp).trim();
      const singleBoxes = Array.from(document.querySelectorAll('input[maxlength="1"]')).filter(isVisibleInput);
      if (singleBoxes.length >= 4 && singleBoxes.length <= 8) {
        cleanOtp.split('').forEach((ch, idx) => {
          if (singleBoxes[idx]) setNativeValue(singleBoxes[idx], ch);
        });
        return;
      }

      const selectors = [
        'input[autocomplete="one-time-code"]',
        'input[name*="otp" i]',
        'input[id*="otp" i]',
        'input[placeholder*="otp" i]',
        'input[name*="verification" i]',
        'input[name*="code" i]',
      ];
      for (const sel of selectors) {
        const input = Array.from(document.querySelectorAll(sel)).find(isVisibleInput);
        if (input) {
          input.focus();
          setNativeValue(input, cleanOtp);
          break;
        }
      }
    }

    if (action === 'RETRY_UPLOAD') {
      const fileInput = document.querySelector('input[type="file"][accept*="pdf" i], input[type="file"]');
      if (fileInput) {
        fileInput.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
  });
})();
`
  );

  zip.file(
    'options.html',
    `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Slot Master Pro 3.26.0 — Options</title></head>
<body style="font-family:system-ui;background:#070e17;color:#f1f5f9;padding:24px;">
  <h2>Slot Master Pro 3.26.0 — Configuration</h2>
  <p>Manage unlimited profiles, 4-PDF webfile storage, encrypted mobile banking vault, and 2-second real-time Android OTP bridge pairing from the web companion app or extension popup.</p>
  <p>For security, payment PINs and raw session cookies are never bundled inside exported ZIP files.</p>
  <hr style="border-color:#1e293b;margin:20px 0;" />
  <p style="font-size:13px;color:#94a3b8;"><strong>Developer:</strong> মোঃ মনিরুজ্জামান রাসেল · Email: 017rasel@gmail.com · WhatsApp: 01740610375</p>
</body>
</html>
`
  );

  zip.file(
    'README.md',
    `# Slot Master Pro 3.26.0 (Chrome Extension — Manifest V3)

## How to Load in Chrome / Edge / Brave
1. Unzip this archive to a folder on your computer.
2. Open \`chrome://extensions\` in your browser.
3. Enable **Developer mode** (top-right corner).
4. Click **Load unpacked** and select the unzipped folder.
5. Pin **Slot Master Pro 3.26.0** to your toolbar.

## Real-Time Android OTP Auto-Fill (2-Second Live Sync)
- Selecting any profile in the extension popup automatically loads that profile's **Android Pairing Code** and checks the relay server every **2 seconds**.
- You can also edit/paste any custom Pairing Code directly inside the popup and click **Save** or **Sync**.
- When an IVAC or bKash/Nagad/SSLCommerz OTP arrives from your phone, the extension shows a desktop notification, displays the code in the popup (with **Copy** & **Fill Tab** buttons), and auto-fills single or multi-box OTP fields on your active tab.

## Included Files
- \`manifest.json\` — Manifest V3 configuration with relay host permission & icon
- \`popup.html / popup.css / popup.js\` — EN/BN Dark/Light quick control panel with live OTP card & pairing switcher
- \`background.js\` — 2-second live OTP poller, notifications & auto-fill injector
- \`content.js\` — Smart single & split-box OTP auto-fill and PDF retry helper
- \`icons/\` — 16x16, 48x48, 128x128 extension icons
- \`promo/promotional-banner-1280x720.jpg\` — Store listing promotional banner
- \`presets/profiles.json\` & \`presets/bridge.json\` — Exported profile presets & pairing codes (credentials excluded for safety)

## Responsible Usage
Complete any official human-verification challenges manually and follow portal terms of service.

## Developer Details
- **Name:** মোঃ মনিরুজ্জামান রাসেল
- **Email:** 017rasel@gmail.com
- **WhatsApp:** 01740610375 (০১৭৪০৬১০৩৭৫)
`
  );

  const blob = await zip.generateAsync({type: 'blob'});
  triggerDownload(blob, 'Slot-Master-Pro-3.26.0-Chrome-Extension.zip');
}

export async function exportAndroidKotlinZip(
  pairingCode: string,
  serverBaseUrl?: string
): Promise<void> {
  const zip = new JSZip();
  const baseUrl = (
    serverBaseUrl ||
    (typeof window !== 'undefined' ? window.location.origin : 'https://example.com')
  ).replace(/\/+$/, '');
  const pushEndpoint = `${baseUrl}/api/otp/push`;
  const healthEndpoint = `${baseUrl}/api/otp/health`;

  const launcherIcon = await fetchAssetBlob('/pwa-192x192.png');
  if (launcherIcon) {
    zip.file('app/src/main/res/mipmap-xxxhdpi/ic_launcher.png', launcherIcon);
    zip.file('app/src/main/res/mipmap-xxhdpi/ic_launcher.png', launcherIcon);
    zip.file('app/src/main/res/mipmap-xhdpi/ic_launcher.png', launcherIcon);
  }

  zip.file(
    'README.md',
    `# Slot Master OTP Bridge — Android App (Kotlin / Gradle)

Complete Android Studio project built to forward **IVAC** and **Mobile Banking (bKash / Nagad / Rocket / Upay)** OTP codes directly from your Android phone to **Slot Master Pro 3.26.0** (both the Web App and Chrome Extension).

## Pre-Configured Settings
- **Pairing Code:** \`${pairingCode}\`
- **Live Relay Endpoint:** \`${pushEndpoint}\`
- **Health Check:** \`${healthEndpoint}\`

## Build APK in Android Studio
1. Extract this ZIP archive.
2. Open **Android Studio** -> **Open** -> select this extracted folder.
3. Wait for Gradle Sync to finish (internet required once).
4. Click **Build -> Build Bundle(s) / APK(s) -> Build APK(s)**.
5. Install \`app/build/outputs/apk/debug/app-debug.apk\` on your Android phone.
6. Open **Slot Master OTP Bridge**, tap **Grant SMS Permission** and (optional) **Enable Notification Access**, then tap **Test Connection**.

## Features Included
- Instant background **SMS Receiver** (\`SmsOtpReceiver.kt\`)
- **Notification Listener Service** (\`OtpNotificationListener.kt\`) for RCS / banking app push OTPs
- Smart English & Bengali digit (\`০-৯\`) OTP parser (\`OtpParser.kt\`)
- **Test Connection** button + **1-tap Manual Send OTP** fallback inside the app
- Zero hardcoded payment PINs or passwords

## Developer Details
- **Name:** মোঃ মনিরুজ্জামান রাসেল
- **Email:** 017rasel@gmail.com
- **WhatsApp:** 01740610375 (০১৭৪০৬১০৩৭৫)
`
  );

  zip.file(
    'settings.gradle.kts',
    `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "SlotMasterOtpBridge"
include(":app")
`
  );

  zip.file(
    'build.gradle.kts',
    `plugins {
    id("com.android.application") version "8.5.2" apply false
    id("org.jetbrains.kotlin.android") version "1.9.24" apply false
}
`
  );

  zip.file(
    'gradle.properties',
    `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`
  );

  zip.file(
    'app/build.gradle.kts',
    `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.slotmasterpro.otpbridge"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.slotmasterpro.otpbridge"
        minSdk = 24
        targetSdk = 35
        versionCode = 1
        versionName = "3.26.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("com.google.android.material:material:1.12.0")
}
`
  );

  zip.file('app/proguard-rules.pro', `# Slot Master OTP Bridge ProGuard Rules\n`);

  zip.file(
    'app/src/main/AndroidManifest.xml',
    `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-feature android:name="android.hardware.telephony" android:required="false" />

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.RECEIVE_SMS" />
    <uses-permission android:name="android.permission.READ_SMS" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />

    <application
        android:allowBackup="false"
        android:icon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:theme="@style/Theme.SlotMasterOtpBridge">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:windowSoftInputMode="adjustResize">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <!-- Instant SMS OTP Receiver -->
        <receiver
            android:name=".SmsOtpReceiver"
            android:enabled="true"
            android:exported="true"
            android:permission="android.permission.BROADCAST_SMS">
            <intent-filter android:priority="999">
                <action android:name="android.provider.Telephony.SMS_RECEIVED" />
            </intent-filter>
        </receiver>

        <!-- Optional Notification Listener for RCS / Banking App Push OTPs -->
        <service
            android:name=".OtpNotificationListener"
            android:exported="true"
            android:label="@string/app_name"
            android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE">
            <intent-filter>
                <action android:name="android.service.notification.NotificationListenerService" />
            </intent-filter>
        </service>
    </application>
</manifest>
`
  );

  zip.file(
    'app/src/main/java/com/slotmasterpro/otpbridge/OtpParser.kt',
    `package com.slotmasterpro.otpbridge

object OtpParser {
    private val OTP_REGEX = Regex("""\\b(\\d{4,8})\\b""")

    data class ParsedOtp(
        val code: String,
        val kind: String,
        val sender: String,
        val preview: String
    )

    fun toEnglishDigits(input: String): String {
        val bn = "০১২৩৪৫৬৭৮৯"
        val sb = StringBuilder(input.length)
        for (ch in input) {
            val idx = bn.indexOf(ch)
            sb.append(if (idx >= 0) ('0' + idx) else ch)
        }
        return sb.toString()
    }

    fun parse(sender: String, rawMessage: String, allowAnyDigit: Boolean = false): ParsedOtp? {
        val normalizedMsg = toEnglishDigits(rawMessage)
        val lower = (sender + " " + rawMessage).lowercase()

        val isPayment =
            lower.contains("bkash") || lower.contains("nagad") ||
            lower.contains("rocket") || lower.contains("upay") ||
            lower.contains("payment") || lower.contains("card") ||
            lower.contains("বিকাশ") || lower.contains("নগদ") || lower.contains("রকেট")

        val isRelevant =
            allowAnyDigit || isPayment ||
            lower.contains("ivac") || lower.contains("visa") ||
            lower.contains("otp") || lower.contains("verification") ||
            lower.contains("code") || lower.contains("ওটিপি")

        if (!isRelevant) return null

        val match = OTP_REGEX.find(normalizedMsg) ?: return null
        return ParsedOtp(
            code = match.groupValues[1],
            kind = if (isPayment) "payment" else "login",
            sender = sender.ifBlank { if (isPayment) "MobileBanking" else "IVAC-BD" },
            preview = rawMessage.take(160)
        )
    }
}
`
  );

  zip.file(
    'app/src/main/java/com/slotmasterpro/otpbridge/OtpForwarder.kt',
    `package com.slotmasterpro.otpbridge

import android.content.Context
import android.content.Intent
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.concurrent.thread

object OtpForwarder {
    const val PREFS_NAME = "slot_master_otp_bridge"
    const val DEFAULT_PAIRING_CODE = "${pairingCode}"
    const val DEFAULT_ENDPOINT = "${pushEndpoint}"
    const val ACTION_LOG = "com.slotmasterpro.otpbridge.LOG_EVENT"

    fun getPairingCode(context: Context): String =
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getString("pairing_code", DEFAULT_PAIRING_CODE) ?: DEFAULT_PAIRING_CODE

    fun getEndpoint(context: Context): String =
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getString("endpoint_url", DEFAULT_ENDPOINT) ?: DEFAULT_ENDPOINT

    fun isEnabled(context: Context): Boolean =
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getBoolean("bridge_enabled", true)

    fun saveLog(context: Context, line: String) {
        val ts = SimpleDateFormat("HH:mm:ss", Locale.US).format(Date())
        val entry = "[$ts] $line"
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val existing = prefs.getString("recent_logs", "") ?: ""
        val merged = (entry + "\\n" + existing).lines().take(25).joinToString("\\n")
        prefs.edit().putString("recent_logs", merged).apply()

        val intent = Intent(ACTION_LOG).apply {
            setPackage(context.packageName)
            putExtra("entry", entry)
        }
        context.sendBroadcast(intent)
    }

    fun testConnection(context: Context, onResult: (Boolean, String) -> Unit) {
        val pushUrl = getEndpoint(context).trim()
        val healthUrl = pushUrl.replace("/api/otp/push", "/api/otp/health")
        if (!healthUrl.startsWith("https://")) {
            onResult(false, "Endpoint must start with https://")
            return
        }
        thread {
            try {
                val conn = (URL(healthUrl).openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 8000
                    readTimeout = 8000
                }
                val code = conn.responseCode
                conn.disconnect()
                if (code in 200..299) {
                    saveLog(context, "Connected to Slot Master relay ($code)")
                    onResult(true, "Connected successfully (HTTP $code)")
                } else {
                    onResult(false, "Server returned HTTP $code")
                }
            } catch (e: Exception) {
                onResult(false, "Connection error: \${e.localizedMessage ?: "unreachable"}")
            }
        }
    }

    fun forwardAsync(
        context: Context,
        parsed: OtpParser.ParsedOtp,
        onResult: ((Boolean, String) -> Unit)? = null
    ) {
        if (!isEnabled(context)) {
            onResult?.invoke(false, "Bridge forwarding is paused.")
            return
        }
        val endpoint = getEndpoint(context).trim()
        val pairing = getPairingCode(context).trim()
        if (endpoint.isBlank() || !endpoint.startsWith("https://")) {
            saveLog(context, "Invalid HTTPS endpoint")
            onResult?.invoke(false, "Endpoint must start with https://")
            return
        }

        thread {
            try {
                val json = JSONObject().apply {
                    put("pairingCode", pairing)
                    put("sender", parsed.sender)
                    put("otp", parsed.code)
                    put("kind", parsed.kind)
                    put("message", parsed.preview)
                }

                val conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = 8000
                    readTimeout = 8000
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json; charset=UTF-8")
                    setRequestProperty("X-Pairing-Code", pairing)
                }
                conn.outputStream.use { it.write(json.toString().toByteArray(Charsets.UTF_8)) }

                val code = conn.responseCode
                val stream = if (code in 200..299) conn.inputStream else conn.errorStream
                val respText = stream?.let {
                    BufferedReader(InputStreamReader(it)).use { r -> r.readText() }
                }.orEmpty()
                conn.disconnect()

                if (code in 200..299) {
                    saveLog(context, "Sent \${parsed.kind.uppercase()} OTP \${parsed.code} (\${parsed.sender})")
                    onResult?.invoke(true, "Sent OTP \${parsed.code}!")
                } else {
                    saveLog(context, "Failed HTTP $code: \${respText.take(60)}")
                    onResult?.invoke(false, "HTTP $code")
                }
            } catch (e: Exception) {
                saveLog(context, "Error: \${e.localizedMessage ?: "network error"}")
                onResult?.invoke(false, e.localizedMessage ?: "Network error")
            }
        }
    }
}
`
  );

  zip.file(
    'app/src/main/java/com/slotmasterpro/otpbridge/SmsOtpReceiver.kt',
    `package com.slotmasterpro.otpbridge

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony

class SmsOtpReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent)
        if (messages.isEmpty()) return

        val sender = messages.first().originatingAddress.orEmpty()
        val combinedBody = messages.joinToString(separator = "") { it.messageBody.orEmpty() }
        val parsed = OtpParser.parse(sender, combinedBody) ?: return
        OtpForwarder.forwardAsync(context, parsed)
    }
}
`
  );

  zip.file(
    'app/src/main/java/com/slotmasterpro/otpbridge/OtpNotificationListener.kt',
    `package com.slotmasterpro.otpbridge

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

class OtpNotificationListener : NotificationListenerService() {
    private var lastHash = 0
    private var lastSentAt = 0L

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        val pkg = sbn.packageName.orEmpty().lowercase()
        // Ignore our own notifications
        if (pkg == packageName) return

        val extras = sbn.notification.extras
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
        val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString().orEmpty()
        val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString().orEmpty()
        val content = if (bigText.length > text.length) bigText else text
        if (content.isBlank()) return

        val parsed = OtpParser.parse(title.ifBlank { pkg }, content) ?: return
        val hash = (parsed.code + parsed.kind).hashCode()
        val now = System.currentTimeMillis()
        if (hash == lastHash && now - lastSentAt < 15_000) return

        lastHash = hash
        lastSentAt = now
        OtpForwarder.forwardAsync(this, parsed)
    }
}
`
  );

  zip.file(
    'app/src/main/java/com/slotmasterpro/otpbridge/MainActivity.kt',
    `package com.slotmasterpro.otpbridge

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.widget.Button
import android.widget.EditText
import android.widget.Switch
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat

class MainActivity : AppCompatActivity() {
    private lateinit var logText: TextView

    private val logReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            refreshLogs()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        val prefs = getSharedPreferences(OtpForwarder.PREFS_NAME, MODE_PRIVATE)
        val enabledSwitch = findViewById<Switch>(R.id.enabledSwitch)
        val pairingInput = findViewById<EditText>(R.id.pairingInput)
        val endpointInput = findViewById<EditText>(R.id.endpointInput)
        val statusText = findViewById<TextView>(R.id.statusText)
        val saveBtn = findViewById<Button>(R.id.saveBtn)
        val testBtn = findViewById<Button>(R.id.testBtn)
        val smsPermBtn = findViewById<Button>(R.id.smsPermBtn)
        val notifPermBtn = findViewById<Button>(R.id.notifPermBtn)
        val manualOtpInput = findViewById<EditText>(R.id.manualOtpInput)
        val sendManualBtn = findViewById<Button>(R.id.sendManualBtn)
        logText = findViewById(R.id.logText)

        enabledSwitch.isChecked = prefs.getBoolean("bridge_enabled", true)
        pairingInput.setText(prefs.getString("pairing_code", OtpForwarder.DEFAULT_PAIRING_CODE))
        endpointInput.setText(prefs.getString("endpoint_url", OtpForwarder.DEFAULT_ENDPOINT))
        refreshLogs()

        enabledSwitch.setOnCheckedChangeListener { _, checked ->
            prefs.edit().putBoolean("bridge_enabled", checked).apply()
            statusText.text = if (checked) "Auto-forward ON" else "Auto-forward PAUSED"
        }

        saveBtn.setOnClickListener {
            val code = pairingInput.text.toString().trim().uppercase()
            val url = endpointInput.text.toString().trim()
            prefs.edit()
                .putString("pairing_code", code)
                .putString("endpoint_url", url)
                .apply()
            statusText.text = "Saved pairing $code"
            OtpForwarder.saveLog(this, "Saved pairing code $code")
        }

        testBtn.setOnClickListener {
            statusText.text = "Testing relay connection..."
            OtpForwarder.testConnection(this) { ok, msg ->
                runOnUiThread {
                    statusText.text = if (ok) "OK: $msg" else "ERR: $msg"
                }
            }
        }

        smsPermBtn.setOnClickListener {
            val needed = mutableListOf(Manifest.permission.RECEIVE_SMS, Manifest.permission.READ_SMS)
            if (Build.VERSION.SDK_INT >= 33) {
                needed.add(Manifest.permission.POST_NOTIFICATIONS)
            }
            ActivityCompat.requestPermissions(this, needed.toTypedArray(), 101)
        }

        notifPermBtn.setOnClickListener {
            startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
        }

        sendManualBtn.setOnClickListener {
            val raw = manualOtpInput.text.toString().trim()
            val parsed = OtpParser.parse("Android-Manual", raw, allowAnyDigit = true)
            if (parsed == null) {
                statusText.text = "Enter a valid 4–8 digit OTP or SMS text."
                return@setOnClickListener
            }
            statusText.text = "Sending OTP \${parsed.code}..."
            OtpForwarder.forwardAsync(this, parsed) { ok, msg ->
                runOnUiThread {
                    statusText.text = msg
                    if (ok) manualOtpInput.setText("")
                }
            }
        }

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECEIVE_SMS) != PackageManager.PERMISSION_GRANTED) {
            statusText.text = "Tap 'Grant SMS Permission' to enable auto-forwarding."
        }
    }

    override fun onStart() {
        super.onStart()
        val filter = IntentFilter(OtpForwarder.ACTION_LOG)
        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(logReceiver, filter, RECEIVER_NOT_EXPORTED)
        } else {
            registerReceiver(logReceiver, filter)
        }
        refreshLogs()
    }

    override fun onStop() {
        super.onStop()
        try { unregisterReceiver(logReceiver) } catch (_: Exception) {}
    }

    private fun refreshLogs() {
        val prefs = getSharedPreferences(OtpForwarder.PREFS_NAME, MODE_PRIVATE)
        val logs = prefs.getString("recent_logs", "") ?: ""
        logText.text = logs.ifBlank { "Waiting for incoming IVAC or mobile banking OTP..." }
    }
}
`
  );

  zip.file(
    'app/src/main/res/values/strings.xml',
    `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">Slot Master OTP Bridge</string>
</resources>
`
  );

  zip.file(
    'app/src/main/res/values/colors.xml',
    `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="bg_dark">#070E17</color>
    <color name="surface_dark">#0D1624</color>
    <color name="emerald">#10B981</color>
    <color name="cyan">#06B6D4</color>
    <color name="text_primary">#F1F5F9</color>
    <color name="text_muted">#94A3B8</color>
</resources>
`
  );

  zip.file(
    'app/src/main/res/values/themes.xml',
    `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="Theme.SlotMasterOtpBridge" parent="Theme.Material3.Dark.NoActionBar">
        <item name="colorPrimary">@color/emerald</item>
        <item name="android:windowBackground">@color/bg_dark</item>
        <item name="android:statusBarColor">@color/bg_dark</item>
    </style>
</resources>
`
  );

  zip.file(
    'app/src/main/res/layout/activity_main.xml',
    `<?xml version="1.0" encoding="utf-8"?>
<ScrollView xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@color/bg_dark">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:orientation="vertical"
        android:padding="20dp">

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:text="Slot Master OTP Bridge"
            android:textColor="@color/text_primary"
            android:textSize="22sp"
            android:textStyle="bold" />

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginTop="4dp"
            android:text="v3.26.0 · Auto SMS &amp; Payment OTP Forwarder"
            android:textColor="@color/emerald"
            android:textSize="12sp" />

        <Switch
            android:id="@+id/enabledSwitch"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="18dp"
            android:checked="true"
            android:text="Auto-Forward Incoming OTPs"
            android:textColor="@color/text_primary" />

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginTop="16dp"
            android:text="Pairing Code (from Slot Master Pro)"
            android:textColor="@color/text_muted"
            android:textSize="12sp" />

        <EditText
            android:id="@+id/pairingInput"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="6dp"
            android:background="@color/surface_dark"
            android:hint="ABC-123"
            android:padding="12dp"
            android:textColor="@color/emerald"
            android:textSize="20sp"
            android:textStyle="bold" />

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginTop="14dp"
            android:text="Relay Endpoint URL"
            android:textColor="@color/text_muted"
            android:textSize="12sp" />

        <EditText
            android:id="@+id/endpointInput"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="6dp"
            android:background="@color/surface_dark"
            android:hint="https://.../api/otp/push"
            android:padding="12dp"
            android:textColor="@color/text_primary"
            android:textSize="13sp" />

        <LinearLayout
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="14dp"
            android:orientation="horizontal">

            <Button
                android:id="@+id/saveBtn"
                android:layout_width="0dp"
                android:layout_height="wrap_content"
                android:layout_marginEnd="6dp"
                android:layout_weight="1"
                android:text="Save Pairing" />

            <Button
                android:id="@+id/testBtn"
                android:layout_width="0dp"
                android:layout_height="wrap_content"
                android:layout_marginStart="6dp"
                android:layout_weight="1"
                android:text="Test Link" />
        </LinearLayout>

        <LinearLayout
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="8dp"
            android:orientation="horizontal">

            <Button
                android:id="@+id/smsPermBtn"
                android:layout_width="0dp"
                android:layout_height="wrap_content"
                android:layout_marginEnd="6dp"
                android:layout_weight="1"
                android:text="Grant SMS" />

            <Button
                android:id="@+id/notifPermBtn"
                android:layout_width="0dp"
                android:layout_height="wrap_content"
                android:layout_marginStart="6dp"
                android:layout_weight="1"
                android:text="Notif Access" />
        </LinearLayout>

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginTop="20dp"
            android:text="Manual Send OTP"
            android:textColor="@color/text_muted"
            android:textSize="12sp" />

        <EditText
            android:id="@+id/manualOtpInput"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="6dp"
            android:background="@color/surface_dark"
            android:hint="Type OTP or paste SMS"
            android:padding="12dp"
            android:textColor="@color/text_primary" />

        <Button
            android:id="@+id/sendManualBtn"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="8dp"
            android:text="Send OTP Now" />

        <TextView
            android:id="@+id/statusText"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="14dp"
            android:text="Ready for OTP auto-forwarding"
            android:textColor="@color/emerald"
            android:textSize="13sp"
            android:textStyle="bold" />

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginTop="18dp"
            android:text="Recent Activity"
            android:textColor="@color/text_muted"
            android:textSize="12sp" />

        <TextView
            android:id="@+id/logText"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="6dp"
            android:background="@color/surface_dark"
            android:fontFamily="monospace"
            android:padding="12dp"
            android:text="Waiting for incoming OTP..."
            android:textColor="@color/text_muted"
            android:textSize="11sp" />

        <TextView
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="20dp"
            android:gravity="center"
            android:text="Dev: মোঃ মনিরুজ্জামান রাসেল · 017rasel@gmail.com · WhatsApp: 01740610375"
            android:textColor="@color/text_muted"
            android:textSize="11sp" />
    </LinearLayout>
</ScrollView>
`
  );

  const blob = await zip.generateAsync({type: 'blob'});
  triggerDownload(blob, 'Slot-Master-OTP-Bridge-Android-App.zip');
}
