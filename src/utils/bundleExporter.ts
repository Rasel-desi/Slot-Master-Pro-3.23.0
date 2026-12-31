import JSZip from 'jszip';
import {BUILD_APP_VERSION, formatBrandTitle} from './appVersion.ts';
import {IVAC_MISSIONS, PAYMENT_PROVIDERS, VISA_CATEGORIES} from '../data/ivacCatalog.ts';
import type {ProfileSettings} from '../types.ts';

const EXT_VERSION = BUILD_APP_VERSION;
const EXT_BRAND = formatBrandTitle(EXT_VERSION);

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

async function fetchImageBlob(path: string, expectPng = false): Promise<Blob | null> {
  try {
    const res = await fetch(path, {cache: 'no-store'});
    if (!res.ok) return null;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('text/html')) return null;
    const blob = await res.blob();
    if (blob.size < 32) return null;
    if (expectPng) {
      const header = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
      // PNG magic bytes: 89 50 4E 47
      if (header[0] !== 0x89 || header[1] !== 0x50 || header[2] !== 0x4e || header[3] !== 0x47) {
        return null;
      }
    }
    return blob;
  } catch {
    return null;
  }
}

async function createFallbackPngIcon(size: number): Promise<Blob | null> {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#059669');
    grad.addColorStop(1, '#0891b2');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.round(size * 0.48)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SM', size / 2, size / 2 + size * 0.03);
    return await new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
  } catch {
    return null;
  }
}

function resolvePublicRelayOrigin(overrideUrl?: string): {
  relayOrigin: string;
  rawOrigin: string;
} {
  const rawOrigin = (
    overrideUrl ||
    (typeof window !== 'undefined' ? window.location.origin : 'https://example.com')
  ).replace(/\/+$/, '');
  // AI Studio dev preview URLs (ais-dev-*) require Google auth; external extensions & Android phones
  // should talk to the public shared URL (ais-pre-*) by default.
  const relayOrigin = rawOrigin.includes('ais-dev-')
    ? rawOrigin.replace('ais-dev-', 'ais-pre-')
    : rawOrigin;
  return {relayOrigin, rawOrigin};
}

export async function exportChromeExtensionZip(
  profiles: ProfileSettings[],
  bannerAssetUrl: string
): Promise<void> {
  const {relayOrigin, rawOrigin} = resolvePublicRelayOrigin();

  // Primary path: fetch the compiled 1:1 React Chrome Extension ZIP from the newest server (ais-dev / ais-pre)
  try {
    let prefsPayload: Record<string, unknown> | undefined;
    try {
      const rawPrefs =
        typeof localStorage !== 'undefined' ? localStorage.getItem('ivac_pro_prefs_v1') : null;
      if (rawPrefs) {
        const parsed = JSON.parse(rawPrefs);
        if (parsed && typeof parsed === 'object') prefsPayload = parsed as Record<string, unknown>;
      }
    } catch {
      prefsPayload = undefined;
    }

    const {fetchLatestExtensionZipBlob} = await import('./extUpdater');
    const fetched = await fetchLatestExtensionZipBlob(profiles, prefsPayload, 'bn');
    if (fetched?.blob && fetched.blob.size > 10_000) {
      triggerDownload(fetched.blob, fetched.fileName || 'Slot-Master-Pro-Extension.zip');
      return;
    }
  } catch {
    // Try direct same-origin fallback next
  }

  try {
    let prefsPayload: unknown = null;
    try {
      const rawPrefs =
        typeof localStorage !== 'undefined' ? localStorage.getItem('ivac_pro_prefs_v1') : null;
      if (rawPrefs) prefsPayload = JSON.parse(rawPrefs);
    } catch {
      prefsPayload = null;
    }

    const slimProfiles = Array.isArray(profiles)
      ? profiles.slice(0, 12).map((p) => {
          const copy = {...(p as unknown as Record<string, unknown>)};
          delete copy.photoDataUrl;
          delete copy.paymentSlips;
          delete copy.extractedRawText;
          return copy;
        })
      : [];
    const res = await fetch(`/api/extension/build-zip?t=${Date.now()}`, {
      method: 'POST',
      cache: 'no-store',
      credentials: 'include',
      headers: {'Content-Type': 'text/plain;charset=UTF-8'},
      body: JSON.stringify({
        profiles: slimProfiles,
        prefs: prefsPayload,
        relayOrigin,
        rawOrigin,
      }),
    });
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (res.ok && (ct.includes('application/zip') || ct.includes('application/octet-stream'))) {
      const serverZipBlob = await res.blob();
      if (serverZipBlob.size > 10_000) {
        triggerDownload(serverZipBlob, 'Slot-Master-Pro-Extension.zip');
        return;
      }
    }
  } catch {
    // Fallback to client-side bundle below if server endpoint is unavailable
  }

  const zip = new JSZip();

  const portalMatches = [
    'https://appointment.ivacbd.com/*',
    'https://payment.ivacbd.com/*',
    'https://bka.sh/*',
    'https://*.bka.sh/*',
    'https://bkash.com/*',
    'https://*.bkash.com/*',
    'https://mynagad.com/*',
    'https://*.mynagad.com/*',
    'https://nagad.com.bd/*',
    'https://*.nagad.com.bd/*',
    'https://sslcommerz.com/*',
    'https://*.sslcommerz.com/*',
    'https://shurjopay.com/*',
    'https://*.shurjopay.com/*',
    'https://shurjopay.com.bd/*',
    'https://*.shurjopay.com.bd/*',
    'https://aamarpay.com/*',
    'https://*.aamarpay.com/*',
    'https://portwallet.com/*',
    'https://*.portwallet.com/*',
    'https://upaybd.com/*',
    'https://*.upaybd.com/*',
    'https://dutchbanglabank.com/*',
    'https://*.dutchbanglabank.com/*',
  ];

  const hostPermissions = Array.from(
    new Set([
      ...portalMatches,
      'https://*.run.app/*',
      'https://api.telegram.org/*',
      `${relayOrigin}/*`,
      `${rawOrigin}/*`,
    ])
  );

  const manifest = {
    manifest_version: 3,
    name: EXT_BRAND,
    version: EXT_VERSION,
    author: 'মোঃ মনিরুজ্জামান রাসেল (017rasel@gmail.com | WhatsApp: 01740610375)',
    description:
      'Complete multi-profile Indian Visa appointment assistant with 5-tab menu (Run, Profiles, Vault & Cookies, Android OTP, Settings), auto-fill, floating IVAC HUD, and EN/BN dark-light UI.',
    permissions: [
      'storage',
      'unlimitedStorage',
      'alarms',
      'notifications',
      'downloads',
      'cookies',
      'tabs',
      'activeTab',
      'scripting',
      'sidePanel',
    ],
    host_permissions: hostPermissions,
    icons: {
      '16': 'icons/icon-16.png',
      '48': 'icons/icon-48.png',
      '128': 'icons/icon-128.png',
    },
    action: {
      default_title: EXT_BRAND,
      default_icon: {
        '16': 'icons/icon-16.png',
        '48': 'icons/icon-48.png',
        '128': 'icons/icon-128.png',
      },
    },
    side_panel: {
      default_path: 'popup.html?mode=sidepanel',
    },
    background: {
      service_worker: 'background.js',
    },
    content_scripts: [
      {
        matches: portalMatches,
        js: ['content.js'],
        run_at: 'document_idle',
        all_frames: true,
      },
    ],
    web_accessible_resources: [
      {
        resources: [
          'presets/profiles.json',
          'presets/bridge.json',
          'presets/catalog.json',
          'icons/*.png',
        ],
        matches: portalMatches,
      },
    ],
    options_page: 'options.html',
  };

  zip.file('manifest.json', JSON.stringify(manifest, null, 2));

  // Add guaranteed-valid PNG icons (falls back to generated PNG if static fetch ever fails)
  const icon16 = (await fetchImageBlob('/icon-16.png', true)) || (await createFallbackPngIcon(16));
  const icon48 = (await fetchImageBlob('/icon-48.png', true)) || (await createFallbackPngIcon(48));
  const icon128 =
    (await fetchImageBlob('/icon-128.png', true)) || (await createFallbackPngIcon(128));
  if (icon16) zip.file('icons/icon-16.png', icon16);
  if (icon48) zip.file('icons/icon-48.png', icon48);
  if (icon128) zip.file('icons/icon-128.png', icon128);

  const bannerBlob = await fetchImageBlob(bannerAssetUrl, false);
  if (bannerBlob) {
    zip.file('promo/promotional-banner-1280x720.jpg', bannerBlob);
  }

  // Export rich sanitized profile presets
  const sanitizedProfiles = profiles.map((p) => {
    const mission = IVAC_MISSIONS.find((m) => m.id === p.missionId);
    const center = mission?.centers.find((c) => c.id === p.centerId);
    const webfiles = Array.isArray(p.webfiles)
      ? [0, 1, 2, 3].map((idx) => {
          const w = p.webfiles.find((slot) => slot.slotIndex === idx);
          return {
            slotIndex: idx,
            fileId: null,
            fileName: w?.fileName || null,
            fileSize: w?.fileSize || 0,
            fileHash: w?.fileHash || null,
            extractedName: w?.extractedApplicant?.fullName || '',
            extractedBgdr: w?.extractedApplicant?.bgdrNo || '',
          };
        })
      : [0, 1, 2, 3].map((idx) => ({
          slotIndex: idx,
          fileId: null,
          fileName: null,
          fileSize: 0,
          fileHash: null,
          extractedName: '',
          extractedBgdr: '',
        }));
    const extractedPassportNo =
      p.webfiles?.[0]?.extractedApplicant?.passportNo || p.extractedApplicant?.passportNo || '';
    const extractedDateOfBirth =
      p.webfiles?.[0]?.extractedApplicant?.dateOfBirth || p.extractedApplicant?.dateOfBirth || '';
    return {
      id: p.id,
      label: p.label,
      priorityTag: p.priorityTag || 'normal',
      applicantName: p.extractedApplicant?.fullName || p.applicantName || '',
      dateOfBirth: p.dateOfBirth || extractedDateOfBirth || '',
      profileDateOfBirth: p.dateOfBirth || '',
      extractedDateOfBirth,
      email: p.extractedApplicant?.email || p.email || '',
      phone: p.extractedApplicant?.mobileNo || p.phone || '',
      bgdrNo: p.extractedApplicant?.bgdrNo || '',
      passportNo: extractedPassportNo,
      extractedPassportNo,
      missionId: p.missionId,
      missionName: mission?.nameEn || p.missionId,
      centerId: p.centerId,
      centerName: center?.nameEn || p.centerId,
      visaCategory: p.visaCategory,
      preferredDates: Array.isArray(p.preferredDates) ? p.preferredDates : [],
      retryIntervalSec: Math.max(1, Math.min(60, Number(p.retryIntervalSec) || 2)),
      maxAttemptsPerDate: Math.max(1, Math.min(10, Number(p.maxAttemptsPerDate) || 3)),
      smartDateRotation: p.smartDateRotation !== false,
      autoFailoverOnBlock: p.autoFailoverOnBlock !== false,
      maxPdfRetries: p.maxPdfRetries || 3,
      paymentProvider: p.paymentProvider || 'bkash',
      androidPairingCode: p.androidPairingCode || '',
      webfiles,
    };
  });
  zip.file('presets/profiles.json', JSON.stringify(sanitizedProfiles, null, 2));

  zip.file(
    'presets/catalog.json',
    JSON.stringify(
      {
        missions: IVAC_MISSIONS,
        visaCategories: VISA_CATEGORIES,
        paymentProviders: PAYMENT_PROVIDERS,
      },
      null,
      2
    )
  );

  zip.file(
    'presets/bridge.json',
    JSON.stringify(
      {
        relayBaseUrl: relayOrigin,
        defaultPairingCode: profiles[0]?.androidPairingCode || '',
        pollIntervalMs: 2000,
        profilePairingCodes: Object.fromEntries(
          profiles.map((p) => [p.id, p.androidPairingCode || ''])
        ),
      },
      null,
      2
    )
  );

  // Pure-JS offline PDF text extractor & Indian Visa field parser (100% MV3 CSP compliant)
  zip.file(
    'pdfParser.js',
    `// ${EXT_BRAND} — Offline PDF Text & Indian Visa Field Parser
(function (global) {
  const MONTH_MAP = {
    jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
    may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8,
    sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
  };

  function isValidDate(y, m, d) {
    if (y < 1900 || y > 2035 || m < 1 || m > 12 || d < 1 || d > 31) return false;
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }

  function fmtIso(y, m, d) {
    if (!isValidDate(y, m, d)) return '';
    return String(y).padStart(4, '0') + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  }

  function normalizeDateToIso(raw) {
    if (!raw) return '';
    const clean = String(raw)
      .replace(/^(?:dob|date\\s*of\\s*birth|birth\\s*date|born)\\s*[:\\-]?\\s*/i, '')
      .replace(/,/g, ' ')
      .replace(/\\s+/g, ' ')
      .trim();
    if (!clean) return '';
    let m = /^(\\d{4})[/.\\-\\s](\\d{1,2})[/.\\-\\s](\\d{1,2})\\b/.exec(clean);
    if (m) return fmtIso(Number(m[1]), Number(m[2]), Number(m[3]));
    m = /^(\\d{1,2})[/.\\-\\s](\\d{1,2})[/.\\-\\s](\\d{4})\\b/.exec(clean);
    if (m) {
      const a = Number(m[1]), b = Number(m[2]), y = Number(m[3]);
      if (b > 12 && a <= 12) return fmtIso(y, a, b);
      return fmtIso(y, b, a);
    }
    m = /^(\\d{1,2})[/.\\-\\s]+([a-zA-Z]{3,9})[/.\\-\\s]+(\\d{4})\\b/.exec(clean);
    if (m && MONTH_MAP[m[2].toLowerCase()]) {
      return fmtIso(Number(m[3]), MONTH_MAP[m[2].toLowerCase()], Number(m[1]));
    }
    m = /^([a-zA-Z]{3,9})[/.\\-\\s]+(\\d{1,2})[/.\\-\\s]+(\\d{4})\\b/.exec(clean);
    if (m && MONTH_MAP[m[1].toLowerCase()]) {
      return fmtIso(Number(m[3]), MONTH_MAP[m[1].toLowerCase()], Number(m[2]));
    }
    return '';
  }

  async function computeSha256(blob) {
    const buf = await blob.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function inflateBytes(u8) {
    if (typeof DecompressionStream === 'undefined') return null;
    for (const fmt of ['deflate', 'deflate-raw']) {
      try {
        const ds = new DecompressionStream(fmt);
        const writer = ds.writable.getWriter();
        writer.write(u8);
        writer.close();
        const reader = ds.readable.getReader();
        const chunks = [];
        let total = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            total += value.length;
            if (total > 4 * 1024 * 1024) break;
          }
        }
        const out = new Uint8Array(total);
        let offset = 0;
        for (const c of chunks) {
          out.set(c, offset);
          offset += c.length;
        }
        if (out.length > 0) return out;
      } catch (_e) {}
    }
    return null;
  }

  function bytesToLatin1(u8) {
    let out = '';
    const step = 16384;
    for (let i = 0; i < u8.length; i += step) {
      out += String.fromCharCode.apply(null, u8.subarray(i, i + step));
    }
    return out;
  }

  function decodePdfLiteral(str) {
    let out = '';
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === '\\\\' && i + 1 < str.length) {
        const n = str[++i];
        if (n === 'n') out += '\\n';
        else if (n === 'r') out += '\\r';
        else if (n === 't') out += '\\t';
        else if (n === 'b' || n === 'f') out += ' ';
        else if (n === '(' || n === ')' || n === '\\\\') out += n;
        else if (n >= '0' && n <= '7') {
          let oct = n;
          if (i + 1 < str.length && str[i + 1] >= '0' && str[i + 1] <= '7') oct += str[++i];
          if (i + 1 < str.length && str[i + 1] >= '0' && str[i + 1] <= '7') oct += str[++i];
          const code = parseInt(oct, 8);
          if (code >= 32 && code < 127) out += String.fromCharCode(code);
        } else if (n === '\\r' || n === '\\n') {
          // line continuation
        } else {
          out += n;
        }
      } else {
        out += ch;
      }
    }
    return out;
  }

  function decodePdfHex(hex) {
    const clean = hex.replace(/[^0-9A-Fa-f]/g, '');
    if (clean.length < 2) return '';
    if (clean.toUpperCase().startsWith('FEFF') && clean.length >= 8) {
      let out = '';
      for (let i = 4; i + 3 < clean.length; i += 4) {
        const code = parseInt(clean.slice(i, i + 4), 16);
        if (code >= 32 && code < 65535) out += String.fromCharCode(code);
      }
      return out;
    }
    // Heuristic: UTF-16BE without BOM (00XX00YY...)
    if (clean.length >= 8 && clean.length % 4 === 0 && clean.slice(0, 2) === '00' && clean.slice(4, 6) === '00') {
      let out = '';
      for (let i = 0; i + 3 < clean.length; i += 4) {
        const code = parseInt(clean.slice(i, i + 4), 16);
        if (code >= 32 && code < 65535) out += String.fromCharCode(code);
      }
      return out;
    }
    let out = '';
    for (let i = 0; i + 1 < clean.length; i += 2) {
      const code = parseInt(clean.slice(i, i + 2), 16);
      if (code >= 32 && code < 127) out += String.fromCharCode(code);
    }
    return out;
  }

  function extractTextFromContentStream(streamText) {
    const parts = [];
    let i = 0;
    const len = streamText.length;
    while (i < len) {
      const ch = streamText[i];
      if (ch === '(') {
        let depth = 1;
        let j = i + 1;
        let raw = '';
        while (j < len && depth > 0) {
          const c = streamText[j];
          if (c === '\\\\' && j + 1 < len) {
            raw += c + streamText[j + 1];
            j += 2;
            continue;
          }
          if (c === '(') depth++;
          else if (c === ')') {
            depth--;
            if (depth === 0) break;
          }
          raw += c;
          j++;
        }
        const decoded = decodePdfLiteral(raw);
        if (decoded && /[A-Za-z0-9@.:/\\-]/.test(decoded)) parts.push(decoded);
        i = j + 1;
      } else if (ch === '<' && streamText[i + 1] !== '<') {
        const end = streamText.indexOf('>', i + 1);
        if (end > i + 1 && end - i < 2048) {
          const hex = streamText.slice(i + 1, end);
          if (/^[0-9A-Fa-f\\s]+$/.test(hex)) {
            const decoded = decodePdfHex(hex);
            if (decoded && /[A-Za-z0-9@.:/\\-]/.test(decoded)) parts.push(decoded);
          }
          i = end + 1;
        } else {
          i++;
        }
      } else if (
        (ch === 'T' && (streamText[i + 1] === '*' || streamText[i + 1] === 'd' || streamText[i + 1] === 'D' || streamText[i + 1] === 'm')) ||
        (ch === 'E' && streamText[i + 1] === 'T')
      ) {
        parts.push('\\n');
        i += 2;
      } else {
        i++;
      }
    }
    return parts.join(' ').replace(/ *\\n */g, '\\n').replace(/\\n{2,}/g, '\\n');
  }

  function indexOfBytes(haystack, needle, start) {
    outer: for (let i = start; i <= haystack.length - needle.length; i++) {
      for (let j = 0; j < needle.length; j++) {
        if (haystack[i + j] !== needle[j]) continue outer;
      }
      return i;
    }
    return -1;
  }

  async function extractRawTextFromPdf(blob) {
    const ab = await blob.arrayBuffer();
    const u8 = new Uint8Array(ab);
    const enc = new TextEncoder();
    const streamTok = enc.encode('stream');
    const endStreamTok = enc.encode('endstream');

    const extractedChunks = [];
    let pos = 0;
    let streamCount = 0;

    while (pos < u8.length && streamCount < 160) {
      const sIdx = indexOfBytes(u8, streamTok, pos);
      if (sIdx < 0) break;

      // Ensure not 'endstream'
      if (sIdx >= 3 && u8[sIdx - 3] === 101 && u8[sIdx - 2] === 110 && u8[sIdx - 1] === 100) {
        pos = sIdx + 6;
        continue;
      }

      let dataStart = sIdx + 6;
      if (u8[dataStart] === 13 && u8[dataStart + 1] === 10) dataStart += 2;
      else if (u8[dataStart] === 10 || u8[dataStart] === 13) dataStart += 1;
      else {
        pos = sIdx + 6;
        continue;
      }

      const eIdx = indexOfBytes(u8, endStreamTok, dataStart);
      if (eIdx < 0) break;

      let dataEnd = eIdx;
      while (dataEnd > dataStart && (u8[dataEnd - 1] === 10 || u8[dataEnd - 1] === 13)) {
        dataEnd--;
      }

      const headerStart = Math.max(0, sIdx - 320);
      const headerStr = bytesToLatin1(u8.subarray(headerStart, sIdx));
      const isImage = /\\/Subtype\\s*\\/Image\\b/i.test(headerStr);
      const isFlate = /\\/FlateDecode\\b/i.test(headerStr);
      const sliceLen = dataEnd - dataStart;

      if (!isImage && sliceLen > 0 && sliceLen < 2 * 1024 * 1024) {
        streamCount++;
        const rawSlice = u8.subarray(dataStart, dataEnd);
        let decodedBytes = rawSlice;
        if (isFlate) {
          const inflated = await inflateBytes(rawSlice);
          if (inflated) decodedBytes = inflated;
          else decodedBytes = null;
        }
        if (decodedBytes && decodedBytes.length > 0) {
          const textCandidate = bytesToLatin1(decodedBytes);
          if (textCandidate.includes('BT') || textCandidate.includes('Tj') || textCandidate.includes('TJ')) {
            const parsed = extractTextFromContentStream(textCandidate);
            if (parsed.trim().length > 2) extractedChunks.push(parsed);
          } else if (/[A-Za-z]{4,}/.test(textCandidate) && !textCandidate.includes('\\u0000\\u0000\\u0000')) {
            const readable = textCandidate.replace(/[^\\x20-\\x7E\\n]/g, ' ').replace(/ {2,}/g, ' ');
            if (readable.trim().length > 10) extractedChunks.push(readable);
          }
        }
      }

      pos = eIdx + 9;
    }

    // Fallback scan on full file for uncompressed ASCII strings (e.g. BGDR / email / phone)
    if (extractedChunks.join('\\n').length < 40) {
      const latin = bytesToLatin1(u8.subarray(0, Math.min(u8.length, 512 * 1024)));
      const fallback = extractTextFromContentStream(latin);
      if (fallback.trim().length > 10) extractedChunks.push(fallback);
    }

    return extractedChunks.join('\\n');
  }

  function matchCatalogFields(info, catalog) {
    const result = { missionId: '', centerId: '', visaCategory: '' };
    const missions = catalog?.missions || [];
    const visas = catalog?.visaCategories || [];
    const combinedLocation = ((info.missionName || '') + ' ' + (info.centerName || '') + ' ' + (info.rawSnippet || '')).toLowerCase();

    for (const m of missions) {
      for (const c of m.centers || []) {
        const cName = (c.nameEn || '').toLowerCase().replace(/ivac\\s*/i, '').trim();
        if (cName.length >= 4 && combinedLocation.includes(cName)) {
          result.missionId = m.id;
          result.centerId = c.id;
          break;
        }
      }
      if (result.centerId) break;
    }

    if (!result.missionId) {
      for (const m of missions) {
        const mKey = (m.id || '').toLowerCase();
        const mName = (m.nameEn || '').toLowerCase();
        if ((mKey.length >= 4 && combinedLocation.includes(mKey)) || (mName.length >= 4 && combinedLocation.includes(mName))) {
          result.missionId = m.id;
          result.centerId = m.centers?.[0]?.id || '';
          break;
        }
      }
    }

    const vStr = (info.visaCategory || '').toLowerCase();
    if (vStr) {
      if (vStr.includes('medical') && vStr.includes('attendant')) {
        const found = visas.find((v) => v.id.includes('attendant'));
        if (found) result.visaCategory = found.id;
      }
      if (!result.visaCategory) {
        for (const v of visas) {
          const vn = (v.nameEn || '').toLowerCase();
          if (vStr.includes(v.id.toLowerCase()) || vStr.includes(vn.split(' ')[0])) {
            result.visaCategory = v.id;
            break;
          }
        }
      }
    }

    return result;
  }

  async function extractApplicantFromPdfBlob(blob, fileName, catalog) {
    const rawText = await extractRawTextFromPdf(blob);
    const normalized = rawText.replace(/\\r/g, '\\n').replace(/[ \\t]+/g, ' ').trim();

    const bgdrMatch = normalized.match(/\\b(BGD[A-Z0-9]{6,14})\\b/i) || String(fileName || '').match(/\\b(BGD[A-Z0-9]{6,14})\\b/i);
    const emailMatch = normalized.match(/\\b([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,})\\b/);
    const mobileMatch = normalized.match(/(?:\\+?880|0)(1[3-9]\\d{8})\\b/);
    const passportMatch =
      normalized.match(/(?:Passport\\s*(?:No|Number|#)?\\s*[:\\-]?\\s*)([A-Z]{1,2}\\d{6,8})\\b/i) ||
      normalized.match(/\\b([AE]\\d{8})\\b/);

    let dob = '';
    const dobLabeled = normalized.match(
      /(?:Date\\s*of\\s*Birth|D\\.?\\s*O\\.?\\s*B\\.?)\\s*[:\\-]?\\s*(\\d{1,2}[/.\\-\\s](?:\\d{1,2}|[A-Za-z]{3,9})[/.\\-\\s]\\d{4}|\\d{4}[/.\\-\\s]\\d{1,2}[/.\\-\\s]\\d{1,2}|[A-Za-z]{3,9}\\s+\\d{1,2},?\\s+\\d{4})/i
    );
    if (dobLabeled && dobLabeled[1]) {
      dob = normalizeDateToIso(dobLabeled[1]) || '';
    }

    let visaCategory = '';
    const visaLabeled = normalized.match(
      /(?:Visa\\s*Type|Type\\s*of\\s*Visa|Visa\\s*Category|Category\\s*of\\s*Visa)\\s*[:\\-]?\\s*([A-Za-z][A-Za-z\\s/\\-()]{2,40})/i
    );
    if (visaLabeled && visaLabeled[1]) {
      visaCategory = visaLabeled[1]
        .split(/\\n|No\\.?\\s*of\\s*Entries|Duration|Purpose|Entries|Period|Valid|Mission|Place|Sex|Gender/i)[0]
        .trim();
    }

    let missionName = '';
    const missionLabeled = normalized.match(
      /(?:Indian\\s*Mission|Mission(?:\\s*Office)?)\\s*[:\\-]?\\s*([A-Za-z][A-Za-z\\s()/\\-]{2,36})/i
    );
    if (missionLabeled && missionLabeled[1]) {
      missionName = missionLabeled[1]
        .split(/\\n|IVAC|Application|Center|Centre|Visa|Date|BGDR|Web\\s*File|Webfile|Ref/i)[0]
        .trim();
    }

    let centerName = '';
    const centerLabeled = normalized.match(
      /(?:IVAC\\s*(?:Center|Centre)?|Application\\s*(?:Center|Centre))\\s*[:\\-]?\\s*([A-Za-z][A-Za-z\\s()/\\-]{2,45})/i
    );
    if (centerLabeled && centerLabeled[1]) {
      centerName = centerLabeled[1]
        .split(/\\n|Visa|Date|Passport|Mobile|Email|BGDR|Web\\s*File|Webfile/i)[0]
        .trim();
    }

    let fullName = '';
    const fullNameLabeled = normalized.match(
      /(?:Applicant(?:'s)?\\s*Name|Full\\s*Name)\\s*[:\\-]?\\s*([A-Za-z][A-Za-z .'-]{2,50})/i
    );
    if (fullNameLabeled && fullNameLabeled[1]) {
      fullName = fullNameLabeled[1]
        .split(/\\n|Web\\s*File|Webfile|Application|BGDR|Nationality|Indian\\s*Mission|IVAC|Surname|Given|Date|DOB|Passport|Gender|Sex|Father|Mother|Mobile|Email/i)[0]
        .trim();
    } else {
      const given = normalized.match(/Given\\s*Name(?:\\(s\\))?\\s*[:\\-]?\\s*([A-Za-z][A-Za-z .'-]{1,40})/i);
      const surname = normalized.match(/Surname\\s*[:\\-]?\\s*([A-Za-z][A-Za-z .'-]{1,30})/i);
      if (given && given[1]) {
        const g = given[1].split(/\\n|Web\\s*File|Webfile|Application|BGDR|Surname|Date|DOB|Gender|Sex|Father|Mother/i)[0].trim();
        const s = surname && surname[1]
          ? surname[1].split(/\\n|Web\\s*File|Webfile|Application|BGDR|Given|Date|DOB|Gender|Sex|Father|Mother/i)[0].trim()
          : '';
        fullName = (g + ' ' + s).trim();
      }
    }

    const baseInfo = {
      fullName,
      bgdrNo: bgdrMatch ? bgdrMatch[1].toUpperCase() : '',
      mobileNo: mobileMatch ? '0' + mobileMatch[1] : '',
      email: emailMatch ? emailMatch[1].toLowerCase() : '',
      passportNo: passportMatch ? passportMatch[1].toUpperCase() : '',
      dateOfBirth: dob,
      missionName,
      centerName,
      visaCategory,
      rawSnippet: normalized.slice(0, 600),
    };

    const matched = matchCatalogFields(baseInfo, catalog);
    const extractedCount = [
      baseInfo.fullName,
      baseInfo.bgdrNo,
      baseInfo.mobileNo,
      baseInfo.email,
      baseInfo.passportNo,
      baseInfo.dateOfBirth,
      matched.missionId,
      matched.visaCategory,
    ].filter(Boolean).length;

    return {
      ...baseInfo,
      matchedMissionId: matched.missionId,
      matchedCenterId: matched.centerId,
      matchedVisaCategory: matched.visaCategory,
      extractedCount,
    };
  }

  global.SlotPdfParser = {
    computeSha256,
    normalizeDateToIso,
    extractApplicantFromPdfBlob,
  };
})(window);
`
  );

  zip.file(
    'popup.html',
    `<!doctype html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8" />
  <title>${EXT_BRAND}</title>
  <link rel="stylesheet" href="popup.css" />
</head>
<body>
  <div class="shell" id="app">
    <header class="topbar">
      <div class="brand">
        <img src="icons/icon-48.png" alt="Logo" class="logo" />
        <div class="brand-text">
          <h1>Slot Master Pro</h1>
          <span class="ver">v${EXT_VERSION}</span>
        </div>
      </div>
      <div class="top-actions">
        <button id="popoutBtn" type="button" class="chip" title="Open Full Window (Stays open during PDF upload)">↗</button>
        <button id="powerBtn" type="button" class="chip chip-power on" title="Master ON/OFF">ON</button>
        <button id="langBtn" type="button" class="chip">EN/বাং</button>
        <button id="themeBtn" type="button" class="chip">Light</button>
      </div>
    </header>

    <nav class="nav-rail" role="tablist" aria-label="Main Menu">
      <button type="button" class="nav-tab active" data-tab="run" id="tabRun">▶ Run</button>
      <button type="button" class="nav-tab" data-tab="profiles" id="tabProfiles">👥 Profiles</button>
      <button type="button" class="nav-tab" data-tab="vault" id="tabVault">🛡 Vault</button>
      <button type="button" class="nav-tab" data-tab="android" id="tabAndroid">📱 OTP</button>
      <button type="button" class="nav-tab" data-tab="settings" id="tabSettings">⚙ Settings</button>
    </nav>

    <div id="powerBanner" class="power-banner hidden">
      <span id="powerBannerText">Extension is OFF. Turn ON to run automation & OTP sync.</span>
      <button id="powerResumeBtn" type="button" class="chip chip-emerald">Turn ON</button>
    </div>

    <div id="windowGuideBanner" class="guide-banner hidden">
      <span id="windowGuideText">Full Window Mode active — click the highlighted button to choose your file without closing.</span>
      <button id="dismissGuideBtn" type="button" class="chip">✕</button>
    </div>

    <main class="content" id="mainScroll">
      <!-- TAB 1: RUN -->
      <section class="panel active" id="panel-run">
        <div class="card">
          <div class="row">
            <label class="lbl" id="lblActiveProfile" for="profileSelect">Active Profile</label>
            <div class="btn-group">
              <button id="openIvacBtn" type="button" class="chip">Open IVAC</button>
              <button id="fillPageBtn" type="button" class="chip chip-emerald">Fill Form</button>
            </div>
          </div>
          <select id="profileSelect"></select>
          <div class="meta-line" id="profileMeta">Ready</div>
        </div>

        <div class="card">
          <div class="row">
            <span class="lbl" id="lblPortalConn">IVAC Portal Tab</span>
            <span class="status-pill" id="portalConnBadge">Checking...</span>
          </div>
          <div class="row mt-6">
            <span class="lbl" id="lblStage">Status</span>
            <strong id="stageText" class="stage-val">Idle · Ready</strong>
          </div>
          <div class="bar" id="segBar"></div>
          <div class="controls mt-8">
            <button id="startBtn" type="button" class="btn btn-run">START</button>
            <button id="pauseBtn" type="button" class="btn btn-pause">PAUSE</button>
            <button id="stopBtn" type="button" class="btn btn-stop">STOP</button>
          </div>
        </div>

        <div class="card" id="stuckUrlCard">
          <div class="row">
            <div class="stuck-label-wrap">
              <label class="lbl" id="lblStuckUrl" for="stuckPageUrlInput">Stuck Page URL</label>
              <span class="hint-tag hidden" id="stuckAutoBadge">Auto</span>
            </div>
            <button id="stuckGrabTabBtn" type="button" class="chip">Active Tab</button>
          </div>
          <div class="pair-row mt-6">
            <input id="stuckPageUrlInput" type="url" placeholder="https://payment.ivacbd.com/..." />
            <button id="stuckOpenNewTabBtn" type="button" class="chip">New Tab</button>
          </div>
          <div class="btn-group mt-6 wrap">
            <button id="stuckOpenWithCookiesBtn" type="button" class="chip chip-emerald">Open + Cookies</button>
            <button id="stuckCopyCookiesBtn" type="button" class="chip">Copy Cookies</button>
          </div>
          <div id="stuckHistoryRow" class="stuck-history-row hidden"></div>
        </div>

        <div class="metrics">
          <div class="kpi"><span id="mAttempts">0</span><small id="lblAtt">Attempts</small></div>
          <div class="kpi"><span id="mCycle">1</span><small id="lblCyc">Cycle</small></div>
          <div class="kpi"><span id="mDates">0</span><small id="lblDat">Dates</small></div>
          <div class="kpi"><span id="mNext">2s</span><small id="lblNxt">Interval</small></div>
        </div>

        <div class="card otp-mini">
          <div class="row">
            <div class="otp-meta">
              <span class="dot" id="runOtpDot"></span>
              <span id="runOtpStatus">Android OTP Sync active</span>
            </div>
            <button id="runSyncOtpBtn" type="button" class="chip">Sync</button>
          </div>
          <div class="otp-code-row hidden" id="runOtpRow">
            <strong id="runOtpVal">------</strong>
            <div class="btn-group">
              <button id="runCopyOtpBtn" type="button" class="chip">Copy</button>
              <button id="runFillOtpBtn" type="button" class="chip chip-emerald">Fill Tab</button>
            </div>
          </div>
        </div>

        <div class="card" id="popupHealSummaryCard">
          <div class="row">
            <span class="lbl" id="lblHealSummary">Auto-Heal Summary</span>
            <span class="hint-tag mono" id="healSummaryCounts">0 healed · 0 blocked · 0 err</span>
          </div>
          <div id="healSummaryList" class="stack mt-6"></div>
        </div>

        <div class="card">
          <div class="row">
            <span class="lbl" id="lblLog">Activity Log</span>
            <button id="clearLogBtn" type="button" class="chip">Clear</button>
          </div>
          <pre id="logBox"></pre>
        </div>
      </section>

      <!-- TAB 2: PROFILES -->
      <section class="panel" id="panel-profiles">
        <div class="row">
          <span class="section-title" id="lblProfilesHeading">Saved Profiles</span>
          <button id="addProfileBtn" type="button" class="chip chip-emerald">+ New Profile</button>
        </div>

        <div class="search-row">
          <input type="text" id="profileSearch" placeholder="Search profile, name, BGDR, phone..." autocomplete="off" />
        </div>

        <!-- Profile Editor (opens right at top so it is always immediately visible) -->
        <div id="profileEditor" class="card editor-card hidden">
          <div class="row mb-6">
            <strong id="editorTitle">Edit Profile</strong>
            <button id="closeEditorBtn" type="button" class="chip">Close</button>
          </div>
          <input type="hidden" id="editId" />

          <!-- Full-width Main Applicant Full Name + Inline PDF #1 Upload (matches Web App) -->
          <div class="mb-6">
            <label class="field-lbl" id="lblEdName" for="edName">Main Applicant Full Name</label>
            <div class="name-pdf-group" id="mainPdfGroup">
              <input type="text" id="edName" placeholder="Enter name or upload PDF #1" />
              <button type="button" id="uploadMainPdfBtn" class="inline-pdf-btn" title="Upload Main Person PDF #1 to auto-fill">
                📄 <span id="lblUploadMainPdf">Upload PDF #1</span>
              </button>
              <input type="file" id="mainPdfFileInput" accept=".pdf,application/pdf" class="hidden" />
            </div>
            <div class="pdf-feedback hidden" id="mainPdfFeedback"></div>
          </div>

          <div class="grid-2">
            <div>
              <label class="field-lbl" id="lblEdLabel" for="edLabel">Profile Label</label>
              <input type="text" id="edLabel" placeholder="Person 1" />
            </div>
            <div>
              <label class="field-lbl" id="lblEdDob" for="edDob">Date of Birth</label>
              <input type="date" id="edDob" />
            </div>
            <div>
              <label class="field-lbl" id="lblEdBgdr" for="edBgdr">Webfile / BGDR No</label>
              <input type="text" id="edBgdr" placeholder="BGDR01234567" />
            </div>
            <div>
              <label class="field-lbl" id="lblEdPassport" for="edPassport">Passport No</label>
              <input type="text" id="edPassport" placeholder="A01234567" />
            </div>
            <div>
              <label class="field-lbl" id="lblEdEmail" for="edEmail">Email</label>
              <input type="email" id="edEmail" placeholder="name@gmail.com" />
            </div>
            <div>
              <label class="field-lbl" id="lblEdPhone" for="edPhone">Mobile No (OTP)</label>
              <input type="tel" id="edPhone" placeholder="017XXXXXXXX" />
            </div>
            <div>
              <label class="field-lbl" id="lblEdMission" for="edMission">Indian Mission</label>
              <select id="edMission"></select>
            </div>
            <div>
              <label class="field-lbl" id="lblEdCenter" for="edCenter">IVAC Center</label>
              <select id="edCenter"></select>
            </div>
            <div>
              <label class="field-lbl" id="lblEdVisa" for="edVisa">Visa Category</label>
              <select id="edVisa"></select>
            </div>
            <div>
              <label class="field-lbl" id="lblEdPayment" for="edPayment">Payment Method</label>
              <select id="edPayment"></select>
            </div>
            <div>
              <label class="field-lbl" id="lblEdInterval" for="edInterval">Retry Interval (sec)</label>
              <input type="number" id="edInterval" min="1" max="60" value="2" />
            </div>
            <div>
              <label class="field-lbl" id="lblEdPairing" for="edPairing">Android Pairing Code</label>
              <input type="text" id="edPairing" placeholder="ABC-123" />
            </div>
          </div>

          <div class="mt-6">
            <label class="field-lbl" id="lblEdDates" for="edDates">Preferred Dates (YYYY-MM-DD)</label>
            <div class="pair-row mb-4">
              <input type="date" id="edDatePick" />
              <button type="button" id="addDatePickBtn" class="chip chip-emerald">+ Add</button>
            </div>
            <input type="text" id="edDates" placeholder="2026-12-16, 2026-12-17, 2026-12-20" />
          </div>

          <!-- 4 Webfile PDF Slots (#1 Main + #2, #3, #4) -->
          <div class="pdf-section mt-8">
            <div class="row mb-4">
              <span class="field-lbl" style="margin:0;" id="lblPdfSection">Webfile PDFs (4 Total: #1 Main + #2, #3, #4)</span>
              <span class="hint-tag" id="pdfCountBadge">0/4 PDF</span>
            </div>
            <div id="pdfNoticeBox" class="pdf-feedback hidden mb-4"></div>
            <div id="pdfSlotsList" class="stack-xs"></div>
            <input type="file" id="slotPdfFileInput" accept=".pdf,application/pdf" class="hidden" />
          </div>

          <div class="row mt-8">
            <button id="cancelEditorBtn" type="button" class="chip">Cancel</button>
            <button id="saveProfileBtn" type="button" class="btn btn-run btn-sm">Save Profile</button>
          </div>
        </div>

        <div id="profileList" class="stack"></div>
      </section>

      <!-- TAB 3: VAULT & COOKIES -->
      <section class="panel" id="panel-vault">
        <div class="card">
          <div class="row mb-6">
            <span class="section-title" id="lblVaultTitle">Payment PIN Vault (Local)</span>
            <span class="hint-tag" id="vaultCountBadge">0 saved</span>
          </div>
          <div class="grid-2">
            <div>
              <label class="field-lbl" id="lblVaultProvider" for="vaultProvider">Provider</label>
              <select id="vaultProvider">
                <option value="bkash">bKash</option>
                <option value="nagad">Nagad</option>
                <option value="rocket">Rocket</option>
                <option value="upay">Upay</option>
                <option value="card">Card (Visa/MC)</option>
              </select>
            </div>
            <div>
              <label class="field-lbl" id="lblVaultLabel" for="vaultLabel">Label</label>
              <input type="text" id="vaultLabel" placeholder="Personal bKash" />
            </div>
            <div>
              <label class="field-lbl" id="lblVaultAcc" for="vaultAccount">Wallet / Mobile / Card No</label>
              <input type="text" id="vaultAccount" placeholder="017XXXXXXXX" />
            </div>
            <div>
              <label class="field-lbl" id="lblVaultPin" for="vaultPin">PIN / Password</label>
              <input type="password" id="vaultPin" placeholder="•••••" />
            </div>
          </div>
          <div class="grid-2 mt-6 hidden" id="vaultCardExtras">
            <div>
              <label class="field-lbl" id="lblVaultExpiry" for="vaultExpiry">Expiry (MM/YY)</label>
              <input type="text" id="vaultExpiry" placeholder="12/28" maxlength="7" />
            </div>
            <div>
              <label class="field-lbl" id="lblVaultCvv" for="vaultCvv">CVV / CVC</label>
              <input type="password" id="vaultCvv" placeholder="•••" maxlength="4" />
            </div>
          </div>
          <div class="row mt-6">
            <span class="hint" id="lblVaultHint">Stored locally inside Chrome extension storage.</span>
            <button id="saveVaultBtn" type="button" class="chip chip-emerald">+ Save</button>
          </div>
          <div class="meta-line hidden" id="vaultStatusMsg"></div>
          <div id="vaultList" class="stack mt-8"></div>
        </div>

        <div class="card">
          <div class="row mb-6">
            <span class="section-title" id="lblCookiesTitle">IVAC Session Cookies</span>
            <span class="hint-tag" id="cookieCountBadge">0 cookies</span>
          </div>
          <div class="btn-group wrap">
            <button id="fetchCookiesBtn" type="button" class="chip">Fetch IVAC</button>
            <button id="copyCookieBtn" type="button" class="chip chip-emerald">Copy JSON</button>
            <button id="importCookieBtn" type="button" class="chip">Import Below</button>
            <button id="clearCookieBtn" type="button" class="chip chip-danger">Clear IVAC</button>
          </div>
          <textarea id="cookieTextarea" rows="5" placeholder='Paste JSON cookies here or click "Fetch IVAC" to inspect...'></textarea>
          <div class="meta-line" id="cookieStatusMsg">Ready</div>
        </div>
      </section>

      <!-- TAB 4: ANDROID OTP -->
      <section class="panel" id="panel-android">
        <div class="card">
          <div class="row">
            <span class="section-title" id="lblPairing">Android OTP Pairing (2s Live)</span>
            <label class="sync-toggle">
              <input type="checkbox" id="autoOtpToggle" checked />
              <span id="lblAutoOtp">Auto Sync</span>
            </label>
          </div>
          <div class="pair-row mt-6">
            <input id="pairingInput" type="text" placeholder="ABC-123" autocomplete="off" />
            <button id="genPairBtn" type="button" class="chip">Random</button>
            <button id="savePairingBtn" type="button" class="chip chip-emerald">Save</button>
            <button id="syncNowBtn" type="button" class="chip">Sync</button>
            <button id="checkSmsOtpBtn" type="button" class="chip">Check OTP</button>
          </div>
          <div class="otp-live">
            <div class="otp-meta">
              <span class="dot" id="otpDot"></span>
              <span id="otpStatusText">Listening every 2s...</span>
            </div>
            <div class="meta-line hidden" id="smsBridgeCheckResult"></div>
            <div class="otp-code-row hidden" id="otpCodeRow">
              <strong id="otpCodeVal">------</strong>
              <div class="btn-group">
                <button id="copyOtpBtn" type="button" class="chip">Copy</button>
                <button id="fillOtpBtn" type="button" class="chip chip-emerald">Fill Tab</button>
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="row">
            <span class="lbl" id="lblServerToggle">Relay Server URL (Custom SMS App)</span>
            <button id="testRelayBtn" type="button" class="chip chip-emerald">Test</button>
          </div>
          <div class="pair-row mt-6">
            <input id="relayUrlInput" type="text" placeholder="https://..." autocomplete="off" />
            <button id="copyPushApiBtn" type="button" class="chip">Copy API</button>
          </div>
          <div class="meta-line mono" id="pushEndpointPreview">POST /api/otp/push</div>
        </div>

        <div class="card">
          <div class="row">
            <span class="lbl" id="lblManualOtp">Quick Manual OTP Fill (Test / Direct)</span>
          </div>
          <div class="pair-row mt-6">
            <input id="manualOtpInput" type="text" placeholder="Enter 4–8 digit OTP" maxlength="8" />
            <button id="manualFillOtpBtn" type="button" class="chip chip-emerald">Fill Active Tab</button>
          </div>
        </div>

        <div class="card">
          <div class="row">
            <span class="lbl" id="lblOtpByProfile">Per-Profile Latest OTP &amp; SIM</span>
          </div>
          <div id="otpByProfileList" class="stack mt-6"></div>
        </div>

        <div class="card">
          <div class="row">
            <span class="lbl" id="lblOtpHist">Recent OTP History</span>
            <button id="clearOtpHistBtn" type="button" class="chip">Clear</button>
          </div>
          <div id="otpHistoryList" class="stack mt-6"></div>
        </div>
      </section>

      <!-- TAB 5: SETTINGS -->
      <section class="panel" id="panel-settings">
        <div class="card stack-sm">
          <span class="section-title" id="lblAudioNotif">Audio & Automation Preferences</span>
          <div class="row">
            <label class="check-lbl"><input type="checkbox" id="soundToggle" checked /> <span id="lblSound">Alert Sound</span></label>
            <button id="testSoundBtn" type="button" class="chip">Test Beep</button>
          </div>
          <div class="row">
            <span class="lbl" id="lblVol">Volume</span>
            <input type="range" id="volRange" min="0" max="1" step="0.05" value="0.7" style="flex:1;max-width:220px;" />
            <span class="hint-tag" id="volPercent">70%</span>
          </div>
          <label class="check-lbl"><input type="checkbox" id="notifToggle" checked /> <span id="lblNotif">Desktop Browser Notifications</span></label>
          <label class="check-lbl"><input type="checkbox" id="autoFillLoadToggle" /> <span id="lblAutoFillLoad">Auto-Fill Profile when IVAC Page Opens</span></label>
          <label class="check-lbl"><input type="checkbox" id="hudToggle" checked /> <span id="lblHudToggle">Show Floating Assistant HUD on IVAC Page</span></label>
        </div>

        <div class="card stack-sm">
          <div class="row">
            <span class="section-title" id="lblTgTitle">Telegram Slot Alert Webhook</span>
            <label class="sync-toggle"><input type="checkbox" id="tgEnabledToggle" /> <span id="lblTgEnable">Enable</span></label>
          </div>
          <input type="text" id="tgTokenInput" placeholder="Bot Token (123456:ABC...)" autocomplete="off" />
          <div class="pair-row">
            <input type="text" id="tgChatInput" placeholder="Chat ID (e.g. 987654321)" autocomplete="off" />
            <button id="saveTgBtn" type="button" class="chip">Save</button>
            <button id="testTgBtn" type="button" class="chip chip-emerald">Test</button>
          </div>
          <div class="meta-line" id="tgStatusMsg">Optional instant Telegram alert when slot opens.</div>
        </div>

        <div class="card stack-sm">
          <span class="section-title" id="lblBackupTitle">Backup & Restore (JSON)</span>
          <div class="btn-group wrap">
            <button id="exportJsonBtn" type="button" class="chip chip-emerald">Export JSON Backup</button>
            <button id="importJsonBtn" type="button" class="chip">Restore JSON</button>
            <button id="openOptionsBtn" type="button" class="chip">Full Options</button>
          </div>
          <input type="file" id="importJsonFile" accept="application/json,.json" class="hidden" />
          <div class="meta-line" id="backupStatusMsg">Includes all profiles, pairing code & settings.</div>
        </div>

        <div class="card dev-card">
          <div class="dev-name">Developer: মোঃ মনিরুজ্জামান রাসেল</div>
          <div class="dev-meta">Email: 017rasel@gmail.com · WhatsApp: 01740610375</div>
        </div>
      </section>
    </main>
  </div>
  <script src="pdfParser.js"></script>
  <script src="popup.js"></script>
</body>
</html>
`
  );

  zip.file(
    'popup.css',
    `* { box-sizing: border-box; font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
html, body { margin: 0; width: 455px; height: 590px; overflow: hidden; overscroll-behavior: none; scroll-behavior: auto; background: #070e17; color: #f1f5f9; }
html.light, html.light body { background: #f8fafc; color: #0f172a; }
html.standalone-mode, html.standalone-mode body { width: 100%; height: 100vh; }
.hidden { display: none !important; }
.shell { display: flex; flex-direction: column; height: 590px; width: 455px; overflow: hidden; }
html.standalone-mode .shell { width: 100%; max-width: 680px; height: 100vh; margin: 0 auto; }

.topbar { display: flex; justify-content: space-between; align-items: center; padding: 10px 12px 8px; background: #0a1423; border-bottom: 1px solid #1e293b; flex-shrink: 0; }
html.light .topbar { background: #ffffff; border-color: #e2e8f0; }
.brand { display: flex; align-items: center; gap: 8px; min-width: 0; }
.logo { width: 28px; height: 28px; border-radius: 7px; flex-shrink: 0; }
.brand-text { display: flex; align-items: baseline; gap: 6px; }
h1 { margin: 0; font-size: 14px; font-weight: 800; letter-spacing: -0.2px; }
.ver { font-size: 10px; font-weight: 700; color: #34d399; background: rgba(16,185,129,.12); padding: 1px 6px; border-radius: 999px; }
html.light .ver { color: #059669; background: #ecfdf5; }
.top-actions { display: flex; align-items: center; gap: 5px; }

.nav-rail { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; padding: 7px 10px; background: #091220; border-bottom: 1px solid #1e293b; flex-shrink: 0; }
html.light .nav-rail { background: #f1f5f9; border-color: #e2e8f0; }
.nav-tab { border: 1px solid transparent; background: transparent; color: #94a3b8; border-radius: 8px; padding: 6px 3px; font-size: 11px; font-weight: 700; cursor: pointer; white-space: nowrap; text-align: center; transition: all .15s ease; }
.nav-tab:hover { background: rgba(148,163,184,.12); color: #f8fafc; }
html.light .nav-tab { color: #475569; }
html.light .nav-tab:hover { background: #e2e8f0; color: #0f172a; }
.nav-tab.active { background: linear-gradient(90deg, #059669, #0891b2); color: #ffffff; border-color: #34d399; box-shadow: 0 2px 8px rgba(16,185,129,.25); }

.power-banner { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 12px; background: rgba(244,63,94,.16); border-bottom: 1px solid rgba(244,63,94,.4); font-size: 11px; color: #fda4af; flex-shrink: 0; }
html.light .power-banner { background: #fff1f2; color: #be123c; }
.guide-banner { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 12px; background: rgba(16,185,129,.16); border-bottom: 1px solid rgba(16,185,129,.45); font-size: 11px; color: #a7f3d0; flex-shrink: 0; }
html.light .guide-banner { background: #ecfdf5; color: #047857; }

.content { flex: 1; overflow-y: auto; overflow-x: hidden; scrollbar-gutter: stable; overscroll-behavior: none; padding: 10px 12px 14px; }
.panel { display: none; flex-direction: column; gap: 9px; }
.panel.active { display: flex; }

.card { background: #0d1726; border: 1px solid #1e293b; border-radius: 10px; padding: 10px; }
html.light .card { background: #ffffff; border-color: #e2e8f0; }
.editor-card { border-color: #10b981; }
.section-title { font-size: 12px; font-weight: 700; color: #e2e8f0; }
html.light .section-title { color: #0f172a; }
.lbl { font-size: 11px; color: #94a3b8; font-weight: 600; }
html.light .lbl { color: #475569; }
.field-lbl { display: block; font-size: 10px; color: #94a3b8; font-weight: 600; margin-bottom: 3px; }
html.light .field-lbl { color: #475569; }
.meta-line { margin-top: 5px; font-size: 11px; color: #94a3b8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
html.light .meta-line { color: #475569; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10px; }
.hint { font-size: 10px; color: #64748b; }
.hint-tag { font-size: 10px; font-weight: 700; color: #38bdf8; background: rgba(56,189,248,.12); padding: 2px 7px; border-radius: 999px; }
html.light .hint-tag { color: #0369a1; background: #e0f2fe; }
.stage-val { font-size: 12px; color: #34d399; max-width: 240px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
html.light .stage-val { color: #059669; }

.row { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
.btn-group { display: flex; align-items: center; gap: 5px; }
.wrap { flex-wrap: wrap; }
.stack { display: flex; flex-direction: column; gap: 7px; }
.stack-sm { display: flex; flex-direction: column; gap: 7px; }
.stack-xs { display: flex; flex-direction: column; gap: 5px; }
.grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
.mt-6 { margin-top: 6px; }
.mt-8 { margin-top: 8px; }
.mb-4 { margin-bottom: 4px; }
.mb-6 { margin-bottom: 6px; }

select, input[type="text"], input[type="url"], input[type="email"], input[type="tel"], input[type="date"], input[type="password"], input[type="number"], textarea {
  width: 100%; padding: 6px 8px; border-radius: 7px;
  background: #070e17; color: #f8fafc; border: 1px solid #334155; font-size: 12px;
  color-scheme: dark;
}
textarea { font-family: ui-monospace, monospace; font-size: 10px; margin-top: 7px; resize: vertical; }
html.light select, html.light input[type="text"], html.light input[type="url"], html.light input[type="email"], html.light input[type="tel"], html.light input[type="date"], html.light input[type="password"], html.light input[type="number"], html.light textarea {
  background: #f8fafc; color: #0f172a; border-color: #cbd5e1; color-scheme: light;
}
#profileSelect { margin-top: 5px; }
.pair-row { display: flex; align-items: center; gap: 5px; }
.pair-row input { flex: 1; min-width: 0; font-family: ui-monospace, monospace; font-weight: 700; }
.pair-row button { flex-shrink: 0; white-space: nowrap; }
#stuckPageUrlInput { font-weight: 500; font-size: 11px; }
.stuck-label-wrap { display: flex; align-items: center; gap: 5px; min-width: 0; overflow: hidden; }
#stuckUrlCard.auto-captured { border-color: #f59e0b; box-shadow: 0 0 0 1px rgba(245,158,11,.28); }
#stuckAutoBadge { color: #fbbf24; background: rgba(245,158,11,.15); max-width: 175px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
html.light #stuckAutoBadge { color: #b45309; background: #fef3c7; }
.stuck-history-row { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; padding-top: 6px; border-top: 1px dashed rgba(148,163,184,.25); }
.stuck-hist-chip { font-size: 10px; font-weight: 600; padding: 2px 6px; border-radius: 6px; border: 1px solid #334155; background: #070e17; color: #cbd5e1; cursor: pointer; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.stuck-hist-chip:hover { border-color: #38bdf8; color: #38bdf8; }
html.light .stuck-hist-chip { background: #f8fafc; border-color: #cbd5e1; color: #334155; }

/* Inline Name + PDF #1 Upload Input Group (Matches Web App) */
.name-pdf-group {
  display: flex; align-items: stretch; border-radius: 8px;
  border: 1px solid #334155; background: #070e17; overflow: hidden;
  transition: border-color .15s ease, box-shadow .15s ease;
}
.name-pdf-group:focus-within { border-color: #10b981; box-shadow: 0 0 0 2px rgba(16,185,129,.2); }
html.light .name-pdf-group { background: #f8fafc; border-color: #cbd5e1; }
.name-pdf-group input[type="text"] {
  flex: 1; min-width: 0; border: none !important; border-radius: 0 !important;
  background: transparent !important; padding: 7px 9px; outline: none;
}
.inline-pdf-btn {
  flex-shrink: 0; display: inline-flex; align-items: center; gap: 5px;
  border: none; border-left: 1px solid #334155; padding: 0 10px;
  background: rgba(16,185,129,.16); color: #34d399;
  font-size: 11px; font-weight: 700; cursor: pointer; white-space: nowrap;
  transition: background .15s ease, color .15s ease;
}
.inline-pdf-btn:hover { background: #10b981; color: #04130e; }
html.light .inline-pdf-btn { border-left-color: #cbd5e1; background: #ecfdf5; color: #047857; }
html.light .inline-pdf-btn:hover { background: #059669; color: #ffffff; }
.pulse-highlight {
  animation: pulseGlow 1.2s ease-in-out infinite;
  box-shadow: 0 0 0 2px #10b981;
}
@keyframes pulseGlow {
  0%, 100% { box-shadow: 0 0 0 2px rgba(16,185,129,.85); }
  50% { box-shadow: 0 0 0 5px rgba(16,185,129,.25); }
}

.pdf-feedback {
  margin-top: 4px; font-size: 10px; font-weight: 600; padding: 4px 8px;
  border-radius: 6px; border: 1px solid rgba(16,185,129,.35);
  background: rgba(16,185,129,.1); color: #34d399;
}
.pdf-feedback.warn { border-color: rgba(245,158,11,.4); background: rgba(245,158,11,.12); color: #fbbf24; }
.pdf-feedback.err { border-color: rgba(244,63,94,.4); background: rgba(244,63,94,.12); color: #fb7185; }
html.light .pdf-feedback { background: #ecfdf5; color: #047857; }
html.light .pdf-feedback.warn { background: #fef3c7; color: #b45309; }
html.light .pdf-feedback.err { background: #fff1f2; color: #be123c; }

.pdf-section {
  border-top: 1px solid #1e293b; padding-top: 8px;
}
html.light .pdf-section { border-top-color: #e2e8f0; }
.pdf-slot {
  background: #070e17; border: 1px solid #1e293b; border-radius: 8px;
  padding: 7px 8px; display: flex; flex-direction: column; gap: 4px;
}
.pdf-slot.main-slot { border-color: rgba(16,185,129,.45); }
html.light .pdf-slot { background: #f8fafc; border-color: #e2e8f0; }
.pdf-slot-name { font-size: 11px; font-weight: 700; }
.pdf-slot-meta { font-size: 10px; color: #94a3b8; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
html.light .pdf-slot-meta { color: #475569; }

.chip { background: #111c2b; color: #cbd5e1; border: 1px solid #263448; border-radius: 999px; padding: 4px 9px; font-size: 11px; font-weight: 600; cursor: pointer; white-space: nowrap; }
.chip-xs { padding: 2px 7px; font-size: 10px; }
.chip:hover { border-color: #38bdf8; color: #ffffff; }
.chip-emerald { background: rgba(16,185,129,.18); border-color: rgba(16,185,129,.55); color: #34d399; }
.chip-emerald:hover { background: #10b981; color: #04130e; }
.chip-danger { background: rgba(244,63,94,.14); border-color: rgba(244,63,94,.45); color: #fb7185; }
.chip-danger:hover { background: #f43f5e; color: #fff; }
.chip-power.on { background: rgba(16,185,129,.2); border-color: #10b981; color: #34d399; }
.chip-power.off { background: rgba(244,63,94,.2); border-color: #f43f5e; color: #fb7185; }
html.light .chip { background: #ffffff; color: #334155; border-color: #cbd5e1; }
html.light .chip:hover { border-color: #0284c7; color: #0f172a; }
html.light .chip-emerald { background: #ecfdf5; border-color: #10b981; color: #047857; }
html.light .chip-danger { background: #fff1f2; border-color: #fb7185; color: #be123c; }

.controls { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 7px; }
.btn { border-radius: 999px; padding: 8px 6px; font-size: 11px; font-weight: 800; cursor: pointer; border: 1.5px solid transparent; }
.btn-sm { padding: 6px 14px; }
.btn:active { transform: scale(0.97); }
.btn-run { background: linear-gradient(90deg, #059669, #0d9488); color: #fff; border-color: #34d399; }
.btn-pause { background: rgba(245,158,11,.15); color: #fbbf24; border-color: #f59e0b; }
.btn-stop { background: rgba(244,63,94,.16); color: #fb7185; border-color: #f43f5e; }
html.light .btn-pause { color: #b45309; }
html.light .btn-stop { color: #be123c; }

.status-pill { font-size: 10px; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: #1e293b; color: #94a3b8; }
.status-pill.ok { background: rgba(16,185,129,.18); color: #34d399; }
.status-pill.warn { background: rgba(245,158,11,.18); color: #fbbf24; }
html.light .status-pill.ok { background: #dcfce7; color: #15803d; }
html.light .status-pill.warn { background: #fef3c7; color: #b45309; }

.bar { display: grid; grid-template-columns: repeat(10, 1fr); gap: 4px; margin-top: 7px; }
.bar div { height: 6px; border-radius: 4px; background: #1e293b; }
html.light .bar div { background: #e2e8f0; }
.bar div.on { background: linear-gradient(90deg, #10b981, #06b6d4); }
.bar div.paused { background: #f59e0b; }
.bar div.stopped { background: #f43f5e; }

.metrics { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
.kpi { background: #0d1726; border: 1px solid #1e293b; border-radius: 8px; padding: 7px 4px; text-align: center; }
html.light .kpi { background: #ffffff; border-color: #e2e8f0; }
.kpi span { display: block; font-size: 15px; font-weight: 800; font-variant-numeric: tabular-nums; }
.kpi small { font-size: 10px; color: #94a3b8; }

.otp-mini { border-color: rgba(16,185,129,.35); }
.otp-live { margin-top: 8px; padding: 8px; border-radius: 8px; background: rgba(16,185,129,.08); border: 1px solid rgba(16,185,129,.3); }
html.light .otp-live { background: #f0fdf4; border-color: #86efac; }
.otp-meta { display: flex; align-items: center; gap: 6px; font-size: 11px; color: #cbd5e1; min-width: 0; }
html.light .otp-meta { color: #334155; }
.dot { width: 8px; height: 8px; border-radius: 999px; background: #22c55e; flex-shrink: 0; }
.dot.warn { background: #f59e0b; }
.dot.err { background: #f43f5e; }
.dot.off { background: #64748b; }
.otp-code-row { margin-top: 6px; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.otp-code-row strong { font-family: ui-monospace, monospace; font-size: 18px; letter-spacing: 3px; color: #4ade80; }
html.light .otp-code-row strong { color: #15803d; }

pre { margin: 6px 0 0; max-height: 92px; overflow: auto; font-size: 10px; font-family: ui-monospace, monospace; color: #94a3b8; white-space: pre-wrap; line-height: 1.45; }
html.light pre { color: #475569; }

.item-card { background: #0d1726; border: 1px solid #1e293b; border-radius: 9px; padding: 8px 10px; display: flex; flex-direction: column; gap: 5px; }
.item-card.active-card { border-color: #10b981; box-shadow: 0 0 0 1px rgba(16,185,129,.35); }
html.light .item-card { background: #ffffff; border-color: #e2e8f0; }
.item-title { font-size: 12px; font-weight: 700; }
.item-sub { font-size: 10px; color: #94a3b8; }
html.light .item-sub { color: #475569; }

.sync-toggle, .check-lbl { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 600; cursor: pointer; }
.dev-card { text-align: center; }
.dev-name { font-size: 12px; font-weight: 700; color: #34d399; }
html.light .dev-name { color: #059669; }
.dev-meta { font-size: 10px; color: #94a3b8; margin-top: 3px; }
`
  );

  zip.file(
    'popup.js',
    `// ${EXT_BRAND} — Complete 5-Tab Extension Popup Controller
const urlParams = new URLSearchParams(window.location.search);
const isStandaloneWindow = urlParams.get('mode') === 'window' || urlParams.get('mode') === 'tab';
if (isStandaloneWindow) {
  document.documentElement.classList.add('standalone-mode');
}

let activeTab = 'run';
let lang = 'en';
let appEnabled = true;
let ivacState = 'idle';
let attempts = 0;
let cycle = 1;
let stageLabel = 'Idle · Ready';
let soundEnabled = true;
let volume = 0.7;
let notifEnabled = true;
let autoFillOnLoad = false;
let showFloatingHud = true;

let catalog = { missions: [], visaCategories: [], paymentProviders: [] };
let profiles = [];
let activeProfileId = '';
let vaultItems = [];
let otpHistory = [];
let otpByProfile = {};
let latestOtpRecord = null;
let relayStatus = 'idle';
let relayError = '';
let relayBaseUrl = '';
let popupPollTimer = null;
let revealedVaultIds = new Set();
let editorWebfiles = [];
let pendingPdfSlotIndex = 0;
let profileSearchTerm = '';

function $(id) {
  return document.getElementById(id);
}

function sendMsg(payload) {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(payload, (resp) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        resolve(resp || { ok: true });
      });
    } catch (err) {
      resolve({ ok: false, error: String(err) });
    }
  });
}

function genPairingCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out.slice(0, 3) + '-' + out.slice(3);
}

function formatBytes(bytes) {
  const n = Number(bytes || 0);
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
  return (n / (1024 * 1024)).toFixed(2) + ' MB';
}

function createEmptyWebfiles() {
  return [0, 1, 2, 3].map((idx) => ({
    slotIndex: idx,
    fileId: null,
    fileName: null,
    fileSize: 0,
    fileHash: null,
    extractedName: '',
    extractedBgdr: '',
  }));
}

function normalizeWebfiles(list) {
  const base = createEmptyWebfiles();
  if (!Array.isArray(list)) return base;
  return base.map((slot) => {
    const found = list.find((x) => x && Number(x.slotIndex) === slot.slotIndex);
    return found
      ? {
          slotIndex: slot.slotIndex,
          fileId: found.fileId || null,
          fileName: found.fileName || null,
          fileSize: Number(found.fileSize || 0),
          fileHash: found.fileHash || null,
          extractedName: found.extractedName || '',
          extractedBgdr: found.extractedBgdr || '',
        }
      : slot;
  });
}

// ---- IndexedDB Local PDF Binary Store ----
const PDF_DB_NAME = 'slot_master_ext_pdfs';
const PDF_STORE_NAME = 'pdfs';

function openPdfDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(PDF_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PDF_STORE_NAME)) {
        db.createObjectStore(PDF_STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function savePdfBlob(id, file) {
  const db = await openPdfDb();
  const ab = await file.arrayBuffer();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PDF_STORE_NAME, 'readwrite');
    tx.objectStore(PDF_STORE_NAME).put({
      id,
      name: file.name || 'webfile.pdf',
      type: file.type || 'application/pdf',
      size: file.size || ab.byteLength,
      buffer: ab,
      savedAt: Date.now(),
    });
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

async function getPdfRecord(id) {
  if (!id) return null;
  const db = await openPdfDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PDF_STORE_NAME, 'readonly');
    const req = tx.objectStore(PDF_STORE_NAME).get(id);
    req.onsuccess = () => {
      const rec = req.result;
      if (!rec || !rec.buffer) {
        resolve(null);
        return;
      }
      resolve({
        ...rec,
        blob: new Blob([rec.buffer], { type: rec.type || 'application/pdf' }),
      });
    };
    req.onerror = () => reject(req.error);
  });
}

async function deletePdfRecord(id) {
  if (!id) return;
  try {
    const db = await openPdfDb();
    await new Promise((resolve) => {
      const tx = db.transaction(PDF_STORE_NAME, 'readwrite');
      tx.objectStore(PDF_STORE_NAME).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch (_e) {}
}

function arrayBufferToBase64(ab) {
  const bytes = new Uint8Array(ab);
  let binary = '';
  const chunk = 8192;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

// ---- Persistent Popout Window Helper (prevents Chrome from closing popup during OS File Picker) ----
function collectEditorDraft() {
  const editorOpen = !$('profileEditor').classList.contains('hidden');
  if (!editorOpen) return null;
  return {
    id: $('editId').value.trim(),
    label: $('edLabel').value,
    applicantName: $('edName').value,
    dateOfBirth: $('edDob').value,
    bgdrNo: $('edBgdr').value,
    passportNo: $('edPassport').value,
    email: $('edEmail').value,
    phone: $('edPhone').value,
    missionId: $('edMission').value,
    centerId: $('edCenter').value,
    visaCategory: $('edVisa').value,
    paymentProvider: $('edPayment').value,
    retryIntervalSec: $('edInterval').value,
    androidPairingCode: $('edPairing').value,
    preferredDatesText: $('edDates').value,
    webfiles: editorWebfiles,
  };
}

async function openStandaloneWindow(opts) {
  const draft = collectEditorDraft();
  if (draft) {
    await chrome.storage.local.set({ pendingEditorDraft: draft });
  }
  const params = new URLSearchParams();
  params.set('mode', 'window');
  params.set('tab', opts?.tab || activeTab || 'run');
  if (opts?.wantPdf !== undefined && opts?.wantPdf !== null) {
    params.set('wantPdf', String(opts.wantPdf));
  }
  if (opts?.wantRestore) {
    params.set('wantRestore', '1');
  }
  const targetUrl = chrome.runtime.getURL('popup.html?' + params.toString());
  if (chrome.windows && chrome.windows.create) {
    const winW = 468;
    const winH = 680;
    const openRight = (anchor) => {
      const availLeft = typeof window.screen?.availLeft === 'number' ? window.screen.availLeft : 0;
      const availTop = typeof window.screen?.availTop === 'number' ? window.screen.availTop : 0;
      const availW = typeof window.screen?.availWidth === 'number' && window.screen.availWidth > 0 ? window.screen.availWidth : 1280;
      const availH = typeof window.screen?.availHeight === 'number' && window.screen.availHeight > 0 ? window.screen.availHeight : 800;
      const rightEdge =
        anchor && typeof anchor.left === 'number' && typeof anchor.width === 'number' && anchor.width > 300
          ? anchor.left + anchor.width
          : availLeft + availW;
      const topEdge = anchor && typeof anchor.top === 'number' ? anchor.top : availTop;
      const left = Math.max(availLeft, Math.min(availLeft + Math.max(0, availW - winW), Math.round(rightEdge - winW - 16)));
      const top = Math.max(availTop, Math.min(availTop + Math.max(0, availH - winH), Math.round(topEdge + 76)));
      chrome.windows.create({ url: targetUrl, type: 'popup', width: winW, height: winH, left, top, focused: true }, (created) => {
        if (created && created.id && chrome.windows.update) {
          chrome.windows.update(created.id, { left, top, focused: true }, () => {
            if (!isStandaloneWindow) window.close();
          });
        } else if (!isStandaloneWindow) {
          window.close();
        }
      });
    };
    if (chrome.windows.getLastFocused) {
      chrome.windows.getLastFocused({ windowTypes: ['normal'] }, (win) => openRight(win));
    } else if (chrome.windows.getCurrent) {
      chrome.windows.getCurrent((win) => openRight(win));
    } else {
      openRight(null);
    }
    return;
  } else {
    chrome.tabs.create({ url: targetUrl });
  }
  if (!isStandaloneWindow) {
    window.close();
  }
}

const segBar = $('segBar');
for (let i = 0; i < 10; i++) segBar.appendChild(document.createElement('div'));

function updateProgressBar() {
  const cells = segBar.children;
  const filled =
    ivacState === 'running'
      ? Math.max(2, (attempts % 10) + 1)
      : ivacState === 'paused'
      ? 5
      : ivacState === 'stopped'
      ? 2
      : 1;
  for (let i = 0; i < cells.length; i++) {
    cells[i].className =
      i < filled
        ? ivacState === 'paused'
          ? 'paused'
          : ivacState === 'stopped'
          ? 'stopped'
          : 'on'
        : '';
  }
}

let sharedAudioCtx = null;
let lastPopupPayAlarmId = '';

// Silenced: all non-payment-page beeps (OTP, clicks, form fill, etc.) are turned off
function beep(_count) {
  return;
}

// ONLY alarm sound in popup: rings when slot is confirmed and payment page opens (or manual Test Sound)
function playPaymentPageAlarm(forcePreview = false) {
  if (!forcePreview && (!soundEnabled || volume <= 0.01)) return;
  try {
    if (!sharedAudioCtx) {
      sharedAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume().catch(() => {});
    const vol = forcePreview ? Math.max(0.45, volume || 0.75) : Math.max(0.4, volume || 0.75);
    const peak = Math.max(0.05, Math.min(0.55, vol * 0.5));
    for (let cycleIdx = 0; cycleIdx < 2; cycleIdx++) {
      const start = sharedAudioCtx.currentTime + cycleIdx * 0.9;
      const osc = sharedAudioCtx.createOscillator();
      const g = sharedAudioCtx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(620, start);
      osc.frequency.exponentialRampToValueAtTime(1420, start + 0.42);
      osc.frequency.exponentialRampToValueAtTime(620, start + 0.82);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(peak, start + 0.04);
      g.gain.setValueAtTime(peak, start + 0.72);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.84);
      osc.connect(g);
      g.connect(sharedAudioCtx.destination);
      osc.start(start);
      osc.stop(start + 0.86);
    }
  } catch (_e) {}
}

function renderLogs(logs) {
  const box = $('logBox');
  if (!Array.isArray(logs) || logs.length === 0) {
    box.textContent =
      lang === 'en'
        ? 'Ready. Open payment.ivacbd.com and click START or Fill Form.'
        : 'প্রস্তুত। payment.ivacbd.com খুলে START অথবা ফর্ম ফিলাপ ক্লিক করুন।';
    return;
  }
  box.textContent = logs.slice(0, 35).join('\\n');
}

async function appendLog(msg) {
  const line = \`[\${new Date().toLocaleTimeString()}] \${msg}\`;
  const store = await chrome.storage.local.get(['activityLogs']);
  const next = [line, ...(Array.isArray(store.activityLogs) ? store.activityLogs : [])].slice(0, 45);
  await chrome.storage.local.set({ activityLogs: next });
  renderLogs(next);
}

function switchTab(tabId) {
  activeTab = tabId;
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabId);
  });
  document.querySelectorAll('.panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === 'panel-' + tabId);
  });
  chrome.storage.local.set({ lastPopupTab: tabId });
  if (tabId === 'vault') refreshCookieCount();
  if (tabId === 'run') refreshPortalStatus();
}

document.querySelectorAll('.nav-tab').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

function getActiveProfile() {
  return profiles.find((p) => p.id === activeProfileId) || profiles[0] || null;
}

function getMissionObj(missionId) {
  return (catalog.missions || []).find((m) => m.id === missionId) || (catalog.missions || [])[0] || null;
}

function getCenterName(missionId, centerId) {
  const m = getMissionObj(missionId);
  const c = m?.centers?.find((x) => x.id === centerId);
  return c ? (lang === 'bn' ? c.nameBn : c.nameEn) : centerId || '';
}

function countAttachedPdfs(webfiles) {
  if (!Array.isArray(webfiles)) return 0;
  return webfiles.filter((w) => w && (w.fileId || w.fileName)).length;
}

function showMainPdfFeedback(text, kind) {
  const box = $('mainPdfFeedback');
  if (!text) {
    box.classList.add('hidden');
    return;
  }
  box.textContent = text;
  box.className = 'pdf-feedback' + (kind === 'err' ? ' err' : kind === 'warn' ? ' warn' : '');
}

function showPdfNotice(text, kind) {
  const box = $('pdfNoticeBox');
  if (!text) {
    box.classList.add('hidden');
    return;
  }
  box.textContent = text;
  box.className = 'pdf-feedback mb-4' + (kind === 'err' ? ' err' : kind === 'warn' ? ' warn' : '');
}

function renderProfileDropdown() {
  const sel = $('profileSelect');
  sel.innerHTML = '';
  profiles.forEach((p) => {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = p.applicantName ? \`\${p.label} · \${p.applicantName}\` : p.label;
    sel.appendChild(opt);
  });
  const active = getActiveProfile();
  if (active) {
    sel.value = active.id;
    activeProfileId = active.id;
    const datesCount = Array.isArray(active.preferredDates) ? active.preferredDates.length : 0;
    const pdfCount = countAttachedPdfs(active.webfiles);
    $('mDates').textContent = String(datesCount);
    $('mNext').textContent = \`\${active.retryIntervalSec || 2}s\`;
    $('profileMeta').textContent = \`\${getCenterName(active.missionId, active.centerId) || active.centerName || active.missionId} · \${active.visaCategory || 'medical'} · \${(active.paymentProvider || 'bkash').toUpperCase()} · \${pdfCount}/4 PDF\${active.bgdrNo ? ' · ' + active.bgdrNo : ''}\`;
  } else {
    $('profileMeta').textContent = lang === 'en' ? 'No profile yet — create one in Profiles tab' : 'কোনো প্রোফাইল নেই — প্রোফাইল ট্যাবে তৈরি করুন';
  }
}

function renderProfileList() {
  const wrap = $('profileList');
  wrap.innerHTML = '';
  const q = profileSearchTerm.trim().toLowerCase();
  const realProfiles = profiles.filter((p) => {
    if (!p || typeof p !== 'object') return false;
    if (p.isDemo === true) return false;
    const pid = String(p.id || '').trim().toLowerCase();
    if (pid === 'profile-demo-sandbox' || pid.startsWith('demo-')) return false;
    const pem = String(p.email || '').trim().toLowerCase();
    if (pem === 'demo.test@slotmaster.local' || pem.endsWith('@example.com')) return false;
    const pph = String(p.phone || '').replace(/\\D/g, '');
    if (pph.length >= 10 && pph.slice(-10) === '1700000000') return false;
    const plbl = String(p.label || '').trim().toLowerCase();
    if (/demo\\s*test\\s*profile|demo\\s*sandbox/.test(plbl)) return false;
    return true;
  });
  const visible = q
    ? realProfiles.filter((p) => {
        const hay = [
          p.label,
          p.applicantName,
          p.bgdrNo,
          p.passportNo,
          p.phone,
          p.email,
          p.missionName,
          p.centerName,
        ]
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      })
    : realProfiles;

  if (visible.length === 0) {
    wrap.innerHTML = \`<div class="card meta-line">\${lang === 'en' ? 'No matching profiles found.' : 'কোনো প্রোফাইল পাওয়া যায়নি।'}</div>\`;
    return;
  }

  visible.forEach((p) => {
    const isAct = p.id === activeProfileId;
    const pdfCount = countAttachedPdfs(p.webfiles);
    const card = document.createElement('div');
    card.className = 'item-card' + (isAct ? ' active-card' : '');
    const titleRow = document.createElement('div');
    titleRow.className = 'row';
    const titleSpan = document.createElement('div');
    titleSpan.className = 'item-title';
    titleSpan.textContent = \`\${p.label}\${p.applicantName ? ' — ' + p.applicantName : ''}\`;
    const badge = document.createElement('span');
    badge.className = 'status-pill ' + (isAct ? 'ok' : '');
    badge.textContent = isAct ? (lang === 'en' ? 'ACTIVE' : 'সক্রিয়') : (p.paymentProvider || 'bkash').toUpperCase();
    titleRow.appendChild(titleSpan);
    titleRow.appendChild(badge);

    const sub = document.createElement('div');
    sub.className = 'item-sub';
    sub.textContent = \`\${getCenterName(p.missionId, p.centerId) || p.centerName || p.missionId} · \${p.visaCategory || 'medical'} · \${pdfCount}/4 PDF · \${p.bgdrNo || p.phone || (lang === 'en' ? 'No BGDR' : 'BGDR নেই')}\`;

    const actions = document.createElement('div');
    actions.className = 'btn-group wrap';

    const btnFillLogin = document.createElement('button');
    btnFillLogin.type = 'button';
    btnFillLogin.className = 'chip chip-emerald';
    btnFillLogin.textContent = lang === 'en' ? '1-Click Login' : 'লগইন ফিলাপ';
    btnFillLogin.title = lang === 'en'
      ? 'Switch to this account and auto-fill mobile & password into the login fields'
      : 'এই একাউন্ট সিলেক্ট করে মোবাইল ও পাসওয়ার্ড লগইন ফিল্ডে অটো ফিলাপ করুন';
    btnFillLogin.addEventListener('click', async () => {
      activeProfileId = p.id;
      await chrome.storage.local.set({ activeProfileId: p.id, activeProfile: p });
      renderProfileDropdown();
      renderProfileList();
      if (p.androidPairingCode) await applyPairingCode(p.androidPairingCode, true);
      await sendMsg({ type: 'SYNC_PROFILE_TO_TABS', profile: p });
      const resp = await sendMsg({
        type: 'FILL_PROFILE_ACTIVE_TAB',
        profile: p,
        overwriteLogin: true,
      });
      if (resp && resp.ok) {
        beep(1);
        const detail = resp.missingPassword
          ? (lang === 'en'
              ? \`\${p.label}: mobile filled (add password in Edit).\`
              : \`\${p.label}: মোবাইল ফিলাপ হয়েছে (পাসওয়ার্ড এডিট করে সেভ করুন)।\`)
          : (lang === 'en'
              ? \`\${p.label}: mobile & password auto-filled on login form.\`
              : \`\${p.label}: মোবাইল ও পাসওয়ার্ড লগইন ফিল্ডে ফিলাপ হয়েছে।\`);
        await appendLog(detail);
      } else {
        await appendLog(
          lang === 'en'
            ? \`Selected \${p.label}. Open IVAC login tab to auto-fill.\`
            : \`\${p.label} সিলেক্ট হয়েছে। অটো ফিলাপের জন্য IVAC লগইন ট্যাব খুলুন।\`
        );
      }
    });

    const btnUse = document.createElement('button');
    btnUse.type = 'button';
    btnUse.className = 'chip';
    btnUse.textContent = lang === 'en' ? 'Use' : 'সিলেক্ট';
    btnUse.addEventListener('click', async () => {
      activeProfileId = p.id;
      await chrome.storage.local.set({ activeProfileId: p.id, activeProfile: p });
      renderProfileDropdown();
      renderProfileList();
      if (p.androidPairingCode) await applyPairingCode(p.androidPairingCode, true);
      await sendMsg({ type: 'SYNC_PROFILE_TO_TABS', profile: p });
      switchTab('run');
    });

    const btnEdit = document.createElement('button');
    btnEdit.type = 'button';
    btnEdit.className = 'chip';
    btnEdit.textContent = lang === 'en' ? 'Edit' : 'এডিট';
    btnEdit.addEventListener('click', () => openProfileEditor(p));

    const btnClone = document.createElement('button');
    btnClone.type = 'button';
    btnClone.className = 'chip';
    btnClone.textContent = lang === 'en' ? 'Clone' : 'কপি';
    btnClone.addEventListener('click', async () => {
      const copy = {
        ...p,
        id: 'profile-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        label: p.label + ' (Copy)',
        androidPairingCode: genPairingCode(),
        webfiles: createEmptyWebfiles(),
      };
      profiles.push(copy);
      await persistProfiles();
      renderProfileDropdown();
      renderProfileList();
      await appendLog(\`Cloned profile: \${copy.label}\`);
    });

    const btnDel = document.createElement('button');
    btnDel.type = 'button';
    btnDel.className = 'chip chip-danger';
    btnDel.textContent = lang === 'en' ? 'Del' : 'মুছুন';
    btnDel.addEventListener('click', async () => {
      if (profiles.length <= 1) return;
      for (const w of p.webfiles || []) {
        if (w?.fileId) await deletePdfRecord(w.fileId);
      }
      profiles = profiles.filter((x) => x.id !== p.id);
      if (activeProfileId === p.id) activeProfileId = profiles[0]?.id || '';
      await persistProfiles();
      renderProfileDropdown();
      renderProfileList();
    });

    actions.append(btnFillLogin, btnUse, btnEdit, btnClone, btnDel);
    card.append(titleRow, sub, actions);
    wrap.appendChild(card);
  });
}

async function persistProfiles() {
  const act = getActiveProfile();
  await chrome.storage.local.set({
    savedProfiles: profiles,
    profiles: profiles,
    activeProfileId: act?.id || '',
    activeProfile: act || null,
  });
  if (act) await sendMsg({ type: 'SYNC_PROFILE_TO_TABS', profile: act });
}

function populateEditorCatalogSelects(selectedMissionId, selectedCenterId) {
  const mSel = $('edMission');
  mSel.innerHTML = '';
  (catalog.missions || []).forEach((m) => {
    const o = document.createElement('option');
    o.value = m.id;
    o.textContent = lang === 'bn' ? m.nameBn : m.nameEn;
    mSel.appendChild(o);
  });
  const mId = selectedMissionId || catalog.missions?.[0]?.id || 'dhaka';
  mSel.value = mId;

  const cSel = $('edCenter');
  cSel.innerHTML = '';
  const mObj = getMissionObj(mId);
  (mObj?.centers || []).forEach((c) => {
    const o = document.createElement('option');
    o.value = c.id;
    o.textContent = lang === 'bn' ? c.nameBn : c.nameEn;
    cSel.appendChild(o);
  });
  if (selectedCenterId) cSel.value = selectedCenterId;

  const vSel = $('edVisa');
  vSel.innerHTML = '';
  (catalog.visaCategories || []).forEach((v) => {
    const o = document.createElement('option');
    o.value = v.id;
    o.textContent = lang === 'bn' ? v.nameBn : v.nameEn;
    vSel.appendChild(o);
  });

  const pSel = $('edPayment');
  pSel.innerHTML = '';
  (catalog.paymentProviders || []).forEach((pp) => {
    const o = document.createElement('option');
    o.value = pp.id;
    o.textContent = lang === 'bn' ? pp.nameBn : pp.nameEn;
    pSel.appendChild(o);
  });
}

function renderPdfSlots() {
  const wrap = $('pdfSlotsList');
  wrap.innerHTML = '';
  const total = countAttachedPdfs(editorWebfiles);
  $('pdfCountBadge').textContent = \`\${total}/4 PDF\`;
  const isBn = lang === 'bn';

  editorWebfiles.forEach((slot) => {
    const num = slot.slotIndex + 1;
    const isMain = slot.slotIndex === 0;
    const hasFile = Boolean(slot.fileName);
    const hasStoredBlob = Boolean(slot.fileId);

    const card = document.createElement('div');
    card.className = 'pdf-slot' + (isMain ? ' main-slot' : '');

    const head = document.createElement('div');
    head.className = 'row';
    const title = document.createElement('span');
    title.className = 'pdf-slot-name';
    title.textContent = isMain
      ? (isBn ? \`PDF #1 (মেইন পারসন)\` : \`PDF #1 (Main Person)\`)
      : (isBn ? \`PDF #\${num} (অতিরিক্ত আবেদনকারী)\` : \`PDF #\${num} (Additional)\`);

    const upBtn = document.createElement('button');
    upBtn.type = 'button';
    upBtn.id = 'uploadSlotPdfBtn_' + slot.slotIndex;
    upBtn.className = 'chip chip-xs chip-emerald';
    upBtn.textContent = hasFile
      ? (isBn ? 'পরিবর্তন' : 'Replace')
      : (isBn ? '📄 আপলোড' : '📄 Upload');
    upBtn.addEventListener('click', () => triggerPdfPickForSlot(slot.slotIndex));

    head.append(title, upBtn);

    const meta = document.createElement('div');
    meta.className = 'pdf-slot-meta mono';
    if (hasFile) {
      const sizeStr = slot.fileSize > 0 ? ' · ' + formatBytes(slot.fileSize) : '';
      const infoStr = slot.extractedName || slot.extractedBgdr
        ? \` · \${[slot.extractedName, slot.extractedBgdr].filter(Boolean).join(' / ')}\`
        : '';
      meta.textContent = slot.fileName + sizeStr + infoStr;
    } else {
      meta.textContent = isMain
        ? (isBn ? 'উপরের নামের পাশের PDF #1 বাটন বা এখানে ক্লিক করুন' : 'Upload via Main Name button above or here')
        : (isBn ? 'খালি স্লট' : 'Empty slot');
    }

    card.append(head, meta);

    if (hasFile) {
      const btns = document.createElement('div');
      btns.className = 'btn-group wrap';

      if (hasStoredBlob) {
        const viewBtn = document.createElement('button');
        viewBtn.type = 'button';
        viewBtn.className = 'chip chip-xs';
        viewBtn.textContent = isBn ? 'দেখুন' : 'View';
        viewBtn.addEventListener('click', async () => {
          const rec = await getPdfRecord(slot.fileId).catch(() => null);
          if (!rec?.blob) {
            showPdfNotice(isBn ? 'PDF পাওয়া যায়নি — আবার আপলোড করুন।' : 'PDF not found — please re-upload.', 'err');
            return;
          }
          const url = URL.createObjectURL(rec.blob);
          chrome.tabs.create({ url });
        });

        const dlBtn = document.createElement('button');
        dlBtn.type = 'button';
        dlBtn.className = 'chip chip-xs';
        dlBtn.textContent = isBn ? 'ডাউনলোড' : 'Download';
        dlBtn.addEventListener('click', async () => {
          const rec = await getPdfRecord(slot.fileId).catch(() => null);
          if (!rec?.blob) return;
          const url = URL.createObjectURL(rec.blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = slot.fileName || \`webfile_\${num}.pdf\`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1200);
        });

        const rescanBtn = document.createElement('button');
        rescanBtn.type = 'button';
        rescanBtn.className = 'chip chip-xs';
        rescanBtn.textContent = isBn ? 'রিস্ক্যান' : 'Rescan';
        rescanBtn.addEventListener('click', async () => {
          const rec = await getPdfRecord(slot.fileId).catch(() => null);
          if (!rec?.blob) return;
          await parseAndApplyPdf(slot.slotIndex, rec.blob, slot.fileName || \`webfile_\${num}.pdf\`);
        });

        const attachBtn = document.createElement('button');
        attachBtn.type = 'button';
        attachBtn.className = 'chip chip-xs chip-emerald';
        attachBtn.textContent = isBn ? 'IVAC-এ যুক্ত' : 'Attach IVAC';
        attachBtn.addEventListener('click', async () => {
          const rec = await getPdfRecord(slot.fileId).catch(() => null);
          if (!rec?.buffer) return;
          const b64 = arrayBufferToBase64(rec.buffer);
          const resp = await sendMsg({
            type: 'ATTACH_PDF_ACTIVE_TAB',
            slotIndex: slot.slotIndex,
            fileName: slot.fileName || \`webfile_\${num}.pdf\`,
            base64: b64,
          });
          showPdfNotice(
            resp.ok
              ? (isBn ? \`PDF #\${num} অ্যাক্টিভ IVAC ট্যাবে যুক্ত হয়েছে!\` : \`PDF #\${num} attached to active IVAC tab!\`)
              : (resp.error || (isBn ? 'আগে IVAC ফাইল আপলোড পেজ খুলুন।' : 'Open IVAC upload page first.')),
            resp.ok ? 'ok' : 'warn'
          );
        });

        btns.append(viewBtn, dlBtn, rescanBtn, attachBtn);
      }

      const remBtn = document.createElement('button');
      remBtn.type = 'button';
      remBtn.className = 'chip chip-xs chip-danger';
      remBtn.textContent = isBn ? 'মুছুন' : 'Remove';
      remBtn.addEventListener('click', async () => {
        if (slot.fileId) await deletePdfRecord(slot.fileId);
        editorWebfiles[slot.slotIndex] = {
          slotIndex: slot.slotIndex,
          fileId: null,
          fileName: null,
          fileSize: 0,
          fileHash: null,
          extractedName: '',
          extractedBgdr: '',
        };
        if (slot.slotIndex === 0) showMainPdfFeedback('', 'ok');
        renderPdfSlots();
      });

      btns.appendChild(remBtn);
      card.appendChild(btns);
    }

    wrap.appendChild(card);
  });
}

async function parseAndApplyPdf(slotIndex, blob, fileName) {
  const isBn = lang === 'bn';
  const num = slotIndex + 1;
  if (!window.SlotPdfParser) return;
  try {
    const info = await window.SlotPdfParser.extractApplicantFromPdfBlob(blob, fileName, catalog);
    editorWebfiles[slotIndex].extractedName = info.fullName || '';
    editorWebfiles[slotIndex].extractedBgdr = info.bgdrNo || '';

    if (slotIndex === 0) {
      if (info.fullName) $('edName').value = info.fullName;
      if (info.bgdrNo) $('edBgdr').value = info.bgdrNo;
      if (info.passportNo) $('edPassport').value = info.passportNo;
      if (info.dateOfBirth) $('edDob').value = info.dateOfBirth;
      if (info.email) $('edEmail').value = info.email;
      if (info.mobileNo) $('edPhone').value = info.mobileNo;
      if (info.matchedMissionId) {
        const prevVisa = $('edVisa').value;
        const prevPay = $('edPayment').value;
        populateEditorCatalogSelects(info.matchedMissionId, info.matchedCenterId || '');
        if (prevVisa) $('edVisa').value = prevVisa;
        if (prevPay) $('edPayment').value = prevPay;
      }
      if (info.matchedVisaCategory) {
        $('edVisa').value = info.matchedVisaCategory;
      }

      if (info.extractedCount > 0) {
        beep(2);
        const msg = isBn
          ? \`✓ PDF #1 থেকে \${info.extractedCount}টি তথ্য অটো-ফিলাপ হয়েছে\${info.bgdrNo ? ' (' + info.bgdrNo + ')' : ''}\`
          : \`✓ Auto-filled \${info.extractedCount} field(s) from PDF #1\${info.bgdrNo ? ' (' + info.bgdrNo + ')' : ''}\`;
        showMainPdfFeedback(msg, 'ok');
        showPdfNotice(msg, 'ok');
      } else {
        const msg = isBn
          ? \`PDF #1 (\${fileName}) সেভ হয়েছে। স্ক্যানড PDF হলে নাম/BGDR ম্যানুয়ালি লিখুন।\`
          : \`PDF #1 (\${fileName}) saved. If scanned PDF, fill name/BGDR manually.\`;
        showMainPdfFeedback(msg, 'warn');
        showPdfNotice(msg, 'warn');
      }
    } else {
      const summary = [info.fullName, info.bgdrNo].filter(Boolean).join(' · ');
      showPdfNotice(
        summary
          ? (isBn ? \`✓ PDF #\${num} সেভ ও স্ক্যান সম্পন্ন: \${summary}\` : \`✓ PDF #\${num} saved & parsed: \${summary}\`)
          : (isBn ? \`✓ PDF #\${num} (\${fileName}) সেভ হয়েছে।\` : \`✓ PDF #\${num} (\${fileName}) saved.\`),
        'ok'
      );
    }
    renderPdfSlots();
    await appendLog(\`PDF #\${num} saved: \${fileName}\`);
  } catch (_err) {
    showPdfNotice(isBn ? \`PDF #\${num} সেভ হয়েছে (টেক্সট পড়া যায়নি)।\` : \`PDF #\${num} saved (text unreadable).\`, 'warn');
    renderPdfSlots();
  }
}

async function handlePdfFileSelected(slotIndex, file) {
  if (!file) return;
  const isBn = lang === 'bn';
  showPdfNotice('', 'ok');

  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    const errText = isBn ? \`শুধুমাত্র PDF ফাইল আপলোড করা যাবে: \${file.name}\` : \`Only PDF files are allowed: \${file.name}\`;
    if (slotIndex === 0) showMainPdfFeedback(errText, 'err');
    showPdfNotice(errText, 'err');
    return;
  }

  try {
    const fileHash = window.SlotPdfParser ? await window.SlotPdfParser.computeSha256(file) : null;
    const dup = editorWebfiles.find((w) => {
      if (!w || (!w.fileId && !w.fileName)) return false;
      if (fileHash && w.fileHash && w.fileHash === fileHash) return true;
      if (!w.fileHash && w.fileName && w.fileName.toLowerCase() === file.name.toLowerCase() && w.fileSize === file.size) return true;
      return false;
    });
    if (dup) {
      const dupNum = dup.slotIndex + 1;
      const warnText = isBn
        ? \`একই PDF ২ বার দেওয়া যাবে না! "\${file.name}" ইতিমধ্যে PDF #\${dupNum}-এ আছে।\`
        : \`Duplicate blocked: "\${file.name}" is already in PDF #\${dupNum}.\`;
      if (slotIndex === 0) showMainPdfFeedback(warnText, 'warn');
      showPdfNotice(warnText, 'warn');
      return;
    }

    const oldId = editorWebfiles[slotIndex]?.fileId;
    const profileKey = $('editId').value.trim() || 'draft';
    const fileId = \`ext-pdf-\${profileKey}-\${slotIndex}-\${Date.now()}\`;
    await savePdfBlob(fileId, file);
    if (oldId) await deletePdfRecord(oldId);

    editorWebfiles[slotIndex] = {
      slotIndex,
      fileId,
      fileName: file.name,
      fileSize: file.size,
      fileHash,
      extractedName: '',
      extractedBgdr: '',
    };

    if (slotIndex === 0) {
      showMainPdfFeedback(isBn ? 'PDF #1 পড়া হচ্ছে...' : 'Reading PDF #1...', 'ok');
    }
    renderPdfSlots();
    await parseAndApplyPdf(slotIndex, file, file.name);

    // Auto-persist if editing an existing saved profile so PDF is never lost
    const existingId = $('editId').value.trim();
    if (existingId) {
      const idx = profiles.findIndex((p) => p.id === existingId);
      if (idx >= 0) {
        profiles[idx] = { ...profiles[idx], webfiles: normalizeWebfiles(editorWebfiles) };
        await persistProfiles();
        renderProfileDropdown();
        renderProfileList();
      }
    }
  } catch (_err) {
    const errText = isBn ? 'ব্রাউজার স্টোরেজে PDF সেভ করা যায়নি।' : 'Could not save PDF locally.';
    if (slotIndex === 0) showMainPdfFeedback(errText, 'err');
    showPdfNotice(errText, 'err');
  }
}

function triggerPdfPickForSlot(slotIndex) {
  if (!isStandaloneWindow) {
    openStandaloneWindow({ tab: 'profiles', wantPdf: slotIndex });
    return;
  }
  $('uploadMainPdfBtn').classList.remove('pulse-highlight');
  const slotBtn = $('uploadSlotPdfBtn_' + slotIndex);
  if (slotBtn) slotBtn.classList.remove('pulse-highlight');

  if (slotIndex === 0) {
    $('mainPdfFileInput').click();
  } else {
    pendingPdfSlotIndex = slotIndex;
    $('slotPdfFileInput').click();
  }
}

$('uploadMainPdfBtn').addEventListener('click', () => triggerPdfPickForSlot(0));
$('mainPdfFileInput').addEventListener('change', async (e) => {
  const file = e.target.files?.[0] || null;
  e.target.value = '';
  if (file) await handlePdfFileSelected(0, file);
});
$('slotPdfFileInput').addEventListener('change', async (e) => {
  const file = e.target.files?.[0] || null;
  e.target.value = '';
  if (file) await handlePdfFileSelected(pendingPdfSlotIndex, file);
});

function openProfileEditor(profile, draftOverride) {
  const isNew = !profile && !draftOverride?.id;
  $('editorTitle').textContent = isNew
    ? (lang === 'en' ? 'New Profile' : 'নতুন প্রোফাইল')
    : (lang === 'en' ? 'Edit Profile' : 'প্রোফাইল এডিট');

  const src = draftOverride || profile || {};
  $('editId').value = src.id || '';
  $('edLabel').value = src.label || \`Person \${profiles.length + 1}\`;
  $('edName').value = src.applicantName || '';
  $('edDob').value = src.dateOfBirth || '';
  $('edBgdr').value = src.bgdrNo || '';
  $('edPassport').value = src.passportNo || '';
  $('edEmail').value = src.email || '';
  $('edPhone').value = src.phone || '';
  populateEditorCatalogSelects(src.missionId || 'dhaka', src.centerId || 'dhaka-jfp');
  $('edVisa').value = src.visaCategory || 'medical';
  $('edPayment').value = src.paymentProvider || 'bkash';
  $('edInterval').value = String(src.retryIntervalSec || 2);
  $('edPairing').value = src.androidPairingCode || genPairingCode();
  $('edDates').value =
    typeof src.preferredDatesText === 'string'
      ? src.preferredDatesText
      : Array.isArray(src.preferredDates)
      ? src.preferredDates.join(', ')
      : '';

  editorWebfiles = normalizeWebfiles(src.webfiles);
  showMainPdfFeedback(
    editorWebfiles[0]?.fileName
      ? (lang === 'bn'
          ? \`সংযুক্ত PDF #1: \${editorWebfiles[0].fileName}\`
          : \`Attached PDF #1: \${editorWebfiles[0].fileName}\`)
      : '',
    'ok'
  );
  showPdfNotice('', 'ok');
  renderPdfSlots();

  $('profileEditor').classList.remove('hidden');
  $('mainScroll').scrollTop = 0;
}

$('edMission').addEventListener('change', (e) => {
  const mObj = getMissionObj(e.target.value);
  const prevVisa = $('edVisa').value;
  const prevPay = $('edPayment').value;
  populateEditorCatalogSelects(e.target.value, mObj?.centers?.[0]?.id || '');
  if (prevVisa) $('edVisa').value = prevVisa;
  if (prevPay) $('edPayment').value = prevPay;
});

$('addDatePickBtn').addEventListener('click', () => {
  const val = $('edDatePick').value.trim();
  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(val)) return;
  const existing = $('edDates')
    .value.split(/[,\\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!existing.includes(val)) existing.push(val);
  existing.sort();
  $('edDates').value = existing.join(', ');
  $('edDatePick').value = '';
});

$('profileSearch').addEventListener('input', (e) => {
  profileSearchTerm = e.target.value || '';
  renderProfileList();
});

$('addProfileBtn').addEventListener('click', () => openProfileEditor(null));
$('closeEditorBtn').addEventListener('click', () => $('profileEditor').classList.add('hidden'));
$('cancelEditorBtn').addEventListener('click', () => $('profileEditor').classList.add('hidden'));

$('saveProfileBtn').addEventListener('click', async () => {
  const existingId = $('editId').value.trim();
  const missionId = $('edMission').value || 'dhaka';
  const centerId = $('edCenter').value || '';
  const mObj = getMissionObj(missionId);
  const cObj = mObj?.centers?.find((c) => c.id === centerId);
  const dates = $('edDates')
    .value.split(/[,\\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const item = {
    id: existingId || 'profile-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    label: $('edLabel').value.trim() || 'Profile',
    applicantName: $('edName').value.trim(),
    dateOfBirth: $('edDob').value.trim(),
    bgdrNo: $('edBgdr').value.trim().toUpperCase(),
    passportNo: $('edPassport').value.trim().toUpperCase(),
    email: $('edEmail').value.trim(),
    phone: $('edPhone').value.trim(),
    missionId,
    missionName: mObj?.nameEn || missionId,
    centerId,
    centerName: cObj?.nameEn || centerId,
    visaCategory: $('edVisa').value || 'medical',
    paymentProvider: $('edPayment').value || 'bkash',
    retryIntervalSec: Math.max(1, Math.min(60, Number($('edInterval').value) || 2)),
    androidPairingCode: $('edPairing').value.trim().toUpperCase() || genPairingCode(),
    preferredDates: dates,
    webfiles: normalizeWebfiles(editorWebfiles),
  };

  if (existingId) {
    profiles = profiles.map((p) => (p.id === existingId ? item : p));
  } else {
    profiles.push(item);
    activeProfileId = item.id;
  }

  await persistProfiles();
  $('profileEditor').classList.add('hidden');
  renderProfileDropdown();
  renderProfileList();
  beep(1);
  await appendLog(\`Saved profile: \${item.label}\`);
});

// ---- Vault Tab (Mobile Banking + Card Extras) ----
function updateVaultProviderExtras() {
  const isCard = $('vaultProvider').value === 'card';
  $('vaultCardExtras').classList.toggle('hidden', !isCard);
}
$('vaultProvider').addEventListener('change', updateVaultProviderExtras);

function showVaultMsg(text) {
  const el = $('vaultStatusMsg');
  if (!text) {
    el.classList.add('hidden');
    return;
  }
  el.textContent = text;
  el.classList.remove('hidden');
}

function renderVaultList() {
  const wrap = $('vaultList');
  $('vaultCountBadge').textContent = \`\${vaultItems.length} \${lang === 'en' ? 'saved' : 'টি সেভ'}\`;
  wrap.innerHTML = '';
  if (vaultItems.length === 0) {
    wrap.innerHTML = \`<div class="meta-line">\${lang === 'en' ? 'No payment credentials saved yet.' : 'এখনো কোনো পেমেন্ট পিন সেভ করা হয়নি।'}</div>\`;
    return;
  }
  vaultItems.forEach((v) => {
    const revealed = revealedVaultIds.has(v.id);
    const card = document.createElement('div');
    card.className = 'item-card';
    const top = document.createElement('div');
    top.className = 'row';
    const t = document.createElement('div');
    t.className = 'item-title';
    t.textContent = \`\${v.label} (\${(v.provider || 'bkash').toUpperCase()})\`;
    const sub = document.createElement('div');
    sub.className = 'item-sub mono';
    const cardInfo = v.provider === 'card' && (v.expiry || v.cvv)
      ? \` · Exp: \${v.expiry || '—'} · CVV: \${revealed ? (v.cvv || '—') : '•••'}\`
      : '';
    sub.textContent = \`Acc: \${v.account || '—'} · PIN: \${revealed ? (v.pin || '—') : '•••••'}\${cardInfo}\`;

    const acts = document.createElement('div');
    acts.className = 'btn-group wrap';

    const btnFill = document.createElement('button');
    btnFill.type = 'button';
    btnFill.className = 'chip chip-emerald';
    btnFill.textContent = lang === 'en' ? 'Fill Payment' : 'পেমেন্ট ফিলাপ';
    btnFill.addEventListener('click', async () => {
      const resp = await sendMsg({
        type: 'FILL_PIN_ACTIVE_TAB',
        account: v.account,
        pin: v.pin,
        expiry: v.expiry || '',
        cvv: v.cvv || '',
      });
      showVaultMsg(
        resp.ok
          ? (lang === 'bn' ? \`\${v.label} পেমেন্ট ট্যাবে ফিলাপ হয়েছে।\` : \`Filled \${v.label} on active payment tab.\`)
          : (resp.error || (lang === 'bn' ? 'আগে পেমেন্ট পেজ খুলুন।' : 'Open payment page first.'))
      );
      await appendLog(resp.ok ? \`Filled \${v.label} on active payment tab.\` : \`Fill failed: \${resp.error || 'open payment page'}\`);
    });

    const btnShow = document.createElement('button');
    btnShow.type = 'button';
    btnShow.className = 'chip';
    btnShow.textContent = revealed ? (lang === 'en' ? 'Hide' : 'লুকান') : (lang === 'en' ? 'Show' : 'দেখুন');
    btnShow.addEventListener('click', () => {
      if (revealedVaultIds.has(v.id)) revealedVaultIds.delete(v.id);
      else revealedVaultIds.add(v.id);
      renderVaultList();
    });

    const btnDel = document.createElement('button');
    btnDel.type = 'button';
    btnDel.className = 'chip chip-danger';
    btnDel.textContent = lang === 'en' ? 'Del' : 'মুছুন';
    btnDel.addEventListener('click', async () => {
      vaultItems = vaultItems.filter((x) => x.id !== v.id);
      await chrome.storage.local.set({ vaultItems });
      renderVaultList();
    });

    top.appendChild(t);
    acts.append(btnFill, btnShow, btnDel);
    card.append(top, sub, acts);
    wrap.appendChild(card);
  });
}

$('saveVaultBtn').addEventListener('click', async () => {
  const provider = $('vaultProvider').value;
  const label = $('vaultLabel').value.trim() || provider.toUpperCase();
  const account = $('vaultAccount').value.trim();
  const pin = $('vaultPin').value.trim();
  const expiry = $('vaultExpiry').value.trim();
  const cvv = $('vaultCvv').value.trim();
  if (!account && !pin) {
    showVaultMsg(lang === 'bn' ? 'আগে অ্যাকাউন্ট নম্বর বা পিন লিখুন।' : 'Enter wallet/card number or PIN first.');
    return;
  }
  vaultItems.unshift({ id: 'v-' + Date.now(), provider, label, account, pin, expiry, cvv });
  await chrome.storage.local.set({ vaultItems });
  $('vaultLabel').value = '';
  $('vaultAccount').value = '';
  $('vaultPin').value = '';
  $('vaultExpiry').value = '';
  $('vaultCvv').value = '';
  renderVaultList();
  showVaultMsg(lang === 'bn' ? \`\${label} সেভ হয়েছে!\` : \`Saved \${label}!\`);
  await appendLog(\`Saved vault credential: \${label}\`);
});

async function fetchIvacCookies() {
  let cookies = await chrome.cookies.getAll({ domain: 'ivacbd.com' });
  if (!cookies || cookies.length === 0) {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tabs[0]?.url && tabs[0].url.startsWith('http')) {
      cookies = await chrome.cookies.getAll({ url: tabs[0].url });
    }
  }
  return cookies || [];
}

async function refreshCookieCount() {
  try {
    const list = await fetchIvacCookies();
    $('cookieCountBadge').textContent = \`\${list.length} \${lang === 'en' ? 'cookies' : 'টি কুকি'}\`;
  } catch (_e) {}
}

$('fetchCookiesBtn').addEventListener('click', async () => {
  try {
    const list = await fetchIvacCookies();
    $('cookieCountBadge').textContent = \`\${list.length} \${lang === 'en' ? 'cookies' : 'টি কুকি'}\`;
    $('cookieTextarea').value = JSON.stringify(list, null, 2);
    $('cookieStatusMsg').textContent =
      list.length > 0
        ? lang === 'en' ? \`Fetched \${list.length} cookie(s).\` : \`\${list.length}টি কুকি লোড হয়েছে।\`
        : lang === 'en' ? 'No cookies found. Open payment.ivacbd.com first.' : 'কোনো কুকি পাওয়া যায়নি। আগে payment.ivacbd.com খুলুন।';
  } catch (err) {
    $('cookieStatusMsg').textContent = 'Error: ' + (err?.message || 'failed');
  }
});

$('copyCookieBtn').addEventListener('click', async () => {
  try {
    let text = $('cookieTextarea').value.trim();
    if (!text) {
      const list = await fetchIvacCookies();
      text = JSON.stringify(list, null, 2);
      $('cookieTextarea').value = text;
      $('cookieCountBadge').textContent = \`\${list.length} \${lang === 'en' ? 'cookies' : 'টি কুকি'}\`;
    }
    await navigator.clipboard.writeText(text);
    $('cookieStatusMsg').textContent = lang === 'en' ? 'Copied cookie JSON to clipboard!' : 'কুকি JSON ক্লিপবোর্ডে কপি হয়েছে!';
    await appendLog('Copied IVAC session cookies JSON.');
  } catch (_err) {
    $('cookieStatusMsg').textContent = lang === 'en' ? 'Copy blocked — select text in box and press Ctrl+C.' : 'কপি ব্লক হয়েছে — বক্স থেকে সিলেক্ট করে Ctrl+C দিন।';
  }
});

$('importCookieBtn').addEventListener('click', async () => {
  try {
    const raw = $('cookieTextarea').value.trim();
    if (!raw) {
      $('cookieStatusMsg').textContent = lang === 'en' ? 'Paste JSON cookie array into the box first.' : 'আগে নিচের বক্সে JSON কুকি পেস্ট করুন।';
      return;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error('Expected JSON array');
    let imported = 0;
    for (const c of parsed) {
      if (!c || !c.name || !c.domain) continue;
      const cleanDomain = String(c.domain).replace(/^\\./, '');
      const url = \`https://\${cleanDomain}\${c.path || '/'}\`;
      await chrome.cookies
        .set({
          url,
          name: c.name,
          value: String(c.value ?? ''),
          domain: c.domain,
          path: c.path || '/',
          secure: c.secure !== false,
          httpOnly: Boolean(c.httpOnly),
          expirationDate: c.expirationDate || Math.floor(Date.now() / 1000) + 86400 * 7,
        })
        .then(() => { imported += 1; })
        .catch(() => {});
    }
    $('cookieStatusMsg').textContent =
      lang === 'en' ? \`Imported \${imported} cookie(s). Reload IVAC tab.\` : \`\${imported}টি কুকি ইমপোর্ট হয়েছে। IVAC ট্যাব রিলোড দিন।\`;
    await appendLog(\`Imported \${imported} cookies.\`);
    refreshCookieCount();
  } catch (_e) {
    $('cookieStatusMsg').textContent = lang === 'en' ? 'Invalid JSON format.' : 'ভুল JSON ফরম্যাট।';
  }
});

$('clearCookieBtn').addEventListener('click', async () => {
  try {
    const list = await chrome.cookies.getAll({ domain: 'ivacbd.com' });
    let removed = 0;
    for (const c of list) {
      const cleanDomain = String(c.domain).replace(/^\\./, '');
      await chrome.cookies.remove({ url: \`https://\${cleanDomain}\${c.path || '/'}\`, name: c.name }).then(() => { removed++; }).catch(() => {});
    }
    $('cookieTextarea').value = '';
    $('cookieStatusMsg').textContent =
      lang === 'en' ? \`Cleared \${removed} IVAC cookie(s).\` : \`\${removed}টি IVAC কুকি মুছে ফেলা হয়েছে।\`;
    refreshCookieCount();
  } catch (err) {
    $('cookieStatusMsg').textContent = 'Clear error: ' + (err?.message || '');
  }
});

function renderOtpUI(rec, autoOn) {
  const dotClass = !appEnabled || !autoOn
    ? 'dot off'
    : relayStatus === 'error'
    ? 'dot err'
    : relayStatus === 'connected'
    ? 'dot'
    : 'dot warn';

  $('otpDot').className = dotClass;
  $('runOtpDot').className = dotClass;

  if (rec && rec.otpCode) {
    latestOtpRecord = rec;
    const kindLbl = rec.kind === 'payment'
      ? (lang === 'en' ? 'Payment OTP' : 'পেমেন্ট OTP')
      : (lang === 'en' ? 'Login OTP' : 'লগইন OTP');
    const timeStr = rec.receivedAt ? new Date(rec.receivedAt).toLocaleTimeString() : '';
    const line = \`\${kindLbl} · \${rec.sender || 'SMS'} · \${timeStr}\`;
    $('otpStatusText').textContent = line;
    $('runOtpStatus').textContent = line;
    $('otpCodeVal').textContent = rec.otpCode;
    $('runOtpVal').textContent = rec.otpCode;
    $('otpCodeRow').classList.remove('hidden');
    $('runOtpRow').classList.remove('hidden');
  } else {
    let statusMsg;
    if (!appEnabled) statusMsg = lang === 'en' ? 'Extension is OFF' : 'এক্সটেনশন বন্ধ আছে';
    else if (!autoOn) statusMsg = lang === 'en' ? 'Auto-OTP paused' : 'অটো-OTP বন্ধ আছে';
    else if (relayStatus === 'error') statusMsg = relayError || (lang === 'en' ? 'Relay unreachable — check URL' : 'রিলে সার্ভার সংযোগ বিচ্ছিন্ন');
    else if (relayStatus === 'connected') statusMsg = lang === 'en' ? 'Connected · Listening every 2s' : 'সংযুক্ত · প্রতি ২ সেকেন্ডে চেক চলছে';
    else statusMsg = lang === 'en' ? 'Connecting to OTP relay...' : 'OTP সার্ভারের সাথে সংযোগ হচ্ছে...';

    $('otpStatusText').textContent = statusMsg;
    $('runOtpStatus').textContent = statusMsg;
    $('otpCodeRow').classList.add('hidden');
    $('runOtpRow').classList.add('hidden');
  }
}

function maskPopupPhone(raw) {
  const d = String(raw || '').replace(/\\D/g, '');
  if (d.length < 10) return '';
  const p = d.length >= 11 ? d.slice(-11) : '0' + d.slice(-10);
  return \`\${p.slice(0, 3)}••••\${p.slice(-4)}\`;
}

function renderOtpByProfile() {
  const wrap = $('otpByProfileList');
  if (!wrap) return;
  wrap.innerHTML = '';
  if (!Array.isArray(profiles) || profiles.length === 0) {
    wrap.innerHTML = \`<div class="meta-line">\${lang === 'en' ? 'No profiles saved yet.' : 'এখনো কোনো প্রোফাইল নেই।'}</div>\`;
    return;
  }
  profiles.forEach((p) => {
    const pid = String(p.id || '');
    const rec = otpByProfile && typeof otpByProfile === 'object' ? otpByProfile[pid] : null;
    const rawSim = p.simPhone || p.phone || (p.extractedApplicant && p.extractedApplicant.mobileNo) || '';
    const maskedSim = maskPopupPhone(rawSim);
    const row = document.createElement('div');
    row.className = 'item-card';
    const top = document.createElement('div');
    top.className = 'row';
    const left = document.createElement('div');
    left.style.minWidth = '0';
    const nameEl = document.createElement('strong');
    nameEl.style.fontSize = '11.5px';
    nameEl.textContent = String(p.label || p.applicantName || pid);
    const simEl = document.createElement('div');
    simEl.className = 'item-sub mono';
    simEl.textContent = maskedSim ? \`SIM: \${maskedSim}\` : (lang === 'en' ? 'SIM: Not set' : 'SIM: সেট নেই');
    left.append(nameEl, simEl);

    const right = document.createElement('div');
    right.className = 'btn-group';
    if (rec && rec.otpCode) {
      const otpBadge = document.createElement('strong');
      otpBadge.className = 'mono';
      otpBadge.style.fontSize = '12.5px';
      otpBadge.style.color = rec.consumed ? '#94a3b8' : '#34d399';
      otpBadge.textContent = String(rec.otpCode);
      const fillBtn = document.createElement('button');
      fillBtn.type = 'button';
      fillBtn.className = 'chip chip-emerald';
      fillBtn.textContent = lang === 'en' ? 'Fill' : 'ফিল';
      fillBtn.addEventListener('click', () =>
        sendMsg({ type: 'FILL_OTP_ACTIVE_TAB', otpCode: rec.otpCode, profileId: pid })
      );
      right.append(otpBadge, fillBtn);
    } else {
      const waitTag = document.createElement('span');
      waitTag.className = 'hint-tag';
      waitTag.textContent = lang === 'en' ? 'Waiting' : 'অপেক্ষায়';
      right.append(waitTag);
    }
    top.append(left, right);
    row.append(top);
    if (rec && rec.otpCode) {
      const sub = document.createElement('div');
      sub.className = 'item-sub';
      const tsLabel = rec.receivedAt ? new Date(rec.receivedAt).toLocaleTimeString() : '';
      const statusTxt = rec.consumed
        ? (lang === 'en' ? 'Used' : 'ব্যবহৃত')
        : (lang === 'en' ? 'Ready' : 'প্রস্তুত');
      sub.textContent = \`\${rec.kind || 'login'} · \${statusTxt}\${tsLabel ? ' · ' + tsLabel : ''}\`;
      row.append(sub);
    }
    wrap.appendChild(row);
  });
}

function renderPopupHealSummary(logs) {
  const countsEl = $('healSummaryCounts');
  const listEl = $('healSummaryList');
  if (!countsEl || !listEl) return;
  const arr = Array.isArray(logs) ? logs.map((x) => String(x || '')) : [];
  const healLines = arr.filter((l) => /heal|recover|auto-retry|retried|reloaded|update|resolved|resumed/i.test(l));
  const blockedLines = arr.filter((l) => /blocked otp|mismatch|ambiguous/i.test(l));
  const errLines = arr.filter((l) => /error|http 5|502|503|504|429|timeout|expired/i.test(l));
  countsEl.textContent =
    lang === 'bn'
      ? \`\${healLines.length} সমাধান · \${blockedLines.length} ব্লক · \${errLines.length} ইরর\`
      : \`\${healLines.length} healed · \${blockedLines.length} blocked · \${errLines.length} err\`;
  listEl.innerHTML = '';
  const highlights = arr
    .filter((l) => /heal|recover|auto-retry|blocked otp|update|resolved|expired|error|429|500|502|503|504/i.test(l))
    .slice(0, 2);
  if (highlights.length === 0) {
    listEl.innerHTML = \`<div class="meta-line">\${lang === 'en' ? 'No errors or auto-heals logged yet.' : 'এখনো কোনো ইরর বা অটো-সমাধান লগ হয়নি।'}</div>\`;
    return;
  }
  highlights.forEach((line) => {
    const div = document.createElement('div');
    div.className = 'item-sub mono';
    div.style.padding = '3px 6px';
    div.style.borderRadius = '6px';
    div.style.background = 'rgba(15,23,42,.65)';
    div.style.border = '1px solid #1e3a5f';
    div.style.wordBreak = 'break-word';
    div.textContent = line;
    listEl.appendChild(div);
  });
}

function renderOtpHistory() {
  renderOtpByProfile();
  const wrap = $('otpHistoryList');
  wrap.innerHTML = '';
  if (!Array.isArray(otpHistory) || otpHistory.length === 0) {
    wrap.innerHTML = \`<div class="meta-line">\${lang === 'en' ? 'No OTP received yet.' : 'এখনো কোনো OTP আসেনি।'}</div>\`;
    return;
  }
  otpHistory.slice(0, 8).forEach((item) => {
    const row = document.createElement('div');
    row.className = 'item-card';
    const top = document.createElement('div');
    top.className = 'row';
    const code = document.createElement('strong');
    code.className = 'mono';
    code.style.fontSize = '14px';
    code.style.color = '#34d399';
    code.textContent = item.otpCode;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip chip-emerald';
    btn.textContent = lang === 'en' ? 'Fill' : 'ফিল';
    btn.addEventListener('click', () =>
      sendMsg({
        type: 'FILL_OTP_ACTIVE_TAB',
        otpCode: item.otpCode,
        ...(item.targetProfileId ? { profileId: item.targetProfileId } : {}),
      })
    );
    top.append(code, btn);

    const meta = document.createElement('div');
    meta.className = 'item-sub';
    meta.textContent = \`\${item.targetProfileLabel ? item.targetProfileLabel + ' · ' : ''}\${item.sender || 'Android'} · \${item.kind || 'login'} · \${item.receivedAt ? new Date(item.receivedAt).toLocaleTimeString() : ''}\`;
    row.append(top, meta);
    wrap.appendChild(row);
  });
}

async function refreshPortalStatus() {
  const res = await sendMsg({ type: 'GET_PORTAL_STATUS' });
  const badge = $('portalConnBadge');
  if (res && res.connected) {
    badge.className = 'status-pill ok';
    badge.textContent = lang === 'en' ? \`Connected (\${res.count} tab)\` : \`সংযুক্ত (\${res.count} ট্যাব)\`;
  } else {
    badge.className = 'status-pill warn';
    badge.textContent = lang === 'en' ? 'Not Open' : 'খোলা নেই';
  }
}

function updatePushPreview() {
  const clean = ($('relayUrlInput').value.trim() || relayBaseUrl || '').replace(/\\/+$/, '');
  $('pushEndpointPreview').textContent = clean ? \`POST \${clean}/api/otp/push\` : 'POST /api/otp/push';
}

function applyLanguageUI() {
  const isBn = lang === 'bn';
  const isLight = document.documentElement.classList.contains('light');
  $('themeBtn').textContent = isLight ? (isBn ? 'ডার্ক' : 'Dark') : (isBn ? 'লাইট' : 'Light');
  $('popoutBtn').title = isBn ? 'বড় উইন্ডোতে খুলুন (PDF আপলোডের জন্য)' : 'Open Full Window (Stays open during PDF upload)';
  $('popoutBtn').classList.toggle('hidden', isStandaloneWindow);

  $('tabRun').textContent = isBn ? '▶ রান' : '▶ Run';
  $('tabProfiles').textContent = isBn ? '👥 প্রোফাইল' : '👥 Profiles';
  $('tabVault').textContent = isBn ? '🛡 ভল্ট' : '🛡 Vault';
  $('tabAndroid').textContent = isBn ? '📱 OTP' : '📱 OTP';
  $('tabSettings').textContent = isBn ? '⚙ সেটিংস' : '⚙ Settings';

  $('powerBtn').textContent = appEnabled ? (isBn ? 'চালু' : 'ON') : (isBn ? 'বন্ধ' : 'OFF');
  $('powerBtn').className = 'chip chip-power ' + (appEnabled ? 'on' : 'off');
  if ($('checkSmsOtpBtn')) $('checkSmsOtpBtn').textContent = isBn ? 'OTP চেক' : 'Check OTP';
  $('powerBanner').classList.toggle('hidden', appEnabled);
  $('powerBannerText').textContent = isBn
    ? 'এক্সটেনশন বন্ধ আছে। চালু করতে ডানপাশের বাটনে ক্লিক করুন।'
    : 'Extension is OFF. Turn ON to run automation & OTP sync.';
  $('powerResumeBtn').textContent = isBn ? 'চালু করুন' : 'Turn ON';

  // Run Tab
  $('lblActiveProfile').textContent = isBn ? 'সক্রিয় প্রোফাইল' : 'Active Profile';
  $('openIvacBtn').textContent = isBn ? 'IVAC খুলুন' : 'Open IVAC';
  $('fillPageBtn').textContent = isBn ? 'ফর্ম ফিলাপ' : 'Fill Form';
  $('lblPortalConn').textContent = isBn ? 'IVAC পোর্টাল ট্যাব' : 'IVAC Portal Tab';
  $('lblStage').textContent = isBn ? 'অবস্থা' : 'Status';
  $('lblAtt').textContent = isBn ? 'চেষ্টা' : 'Attempts';
  $('lblCyc').textContent = isBn ? 'সাইকেল' : 'Cycle';
  $('lblDat').textContent = isBn ? 'তারিখ' : 'Dates';
  $('lblNxt').textContent = isBn ? 'বিরতি' : 'Interval';
  $('lblLog').textContent = isBn ? 'কার্যক্রমের লগ' : 'Activity Log';
  $('clearLogBtn').textContent = isBn ? 'ক্লিয়ার' : 'Clear';
  $('runSyncOtpBtn').textContent = isBn ? 'সিঙ্ক' : 'Sync';
  $('runCopyOtpBtn').textContent = isBn ? 'কপি' : 'Copy';
  $('runFillOtpBtn').textContent = isBn ? 'ফিল ট্যাব' : 'Fill Tab';
  $('startBtn').textContent = ivacState === 'running' ? (isBn ? 'চলছে' : 'RUNNING') : (isBn ? 'স্টার্ট' : 'START');
  $('pauseBtn').textContent = isBn ? 'পজ' : 'PAUSE';
  $('stopBtn').textContent = isBn ? 'স্টপ' : 'STOP';
  $('stageText').textContent = stageLabel;
  if ($('lblStuckUrl')) $('lblStuckUrl').textContent = isBn ? 'আটকে যাওয়া পেজের URL' : 'Stuck Page URL';
  if ($('stuckGrabTabBtn')) $('stuckGrabTabBtn').textContent = isBn ? 'বর্তমান ট্যাব' : 'Active Tab';
  if ($('stuckOpenNewTabBtn')) $('stuckOpenNewTabBtn').textContent = isBn ? 'নতুন ট্যাব' : 'New Tab';
  if ($('stuckOpenWithCookiesBtn')) $('stuckOpenWithCookiesBtn').textContent = isBn ? 'কুকিসহ ওপেন' : 'Open + Cookies';
  if ($('stuckCopyCookiesBtn')) $('stuckCopyCookiesBtn').textContent = isBn ? 'কুকি কপি' : 'Copy Cookies';
  if ($('stuckPageUrlInput')) {
    $('stuckPageUrlInput').placeholder = isBn
      ? 'পেমেন্ট বা আটকে যাওয়া পেজের লিংক দিন...'
      : 'Paste stuck payment/IVAC page URL...';
  }

  // Profiles Tab & Editor
  $('lblProfilesHeading').textContent = isBn ? 'সেভ করা প্রোফাইলসমূহ' : 'Saved Profiles';
  $('addProfileBtn').textContent = isBn ? '+ নতুন প্রোফাইল' : '+ New Profile';
  $('profileSearch').placeholder = isBn ? 'প্রোফাইল, নাম, BGDR বা ফোন খুঁজুন...' : 'Search profile, name, BGDR, phone...';
  $('closeEditorBtn').textContent = isBn ? 'বন্ধ' : 'Close';
  $('lblEdName').textContent = isBn ? 'মেইন আবেদনকারীর পূর্ণ নাম' : 'Main Applicant Full Name';
  $('edName').placeholder = isBn ? 'নাম লিখুন বা PDF #1 আপলোড দিন' : 'Enter name or upload PDF #1';
  $('lblUploadMainPdf').textContent = isBn ? 'PDF #1 আপলোড' : 'Upload PDF #1';
  $('lblEdLabel').textContent = isBn ? 'প্রোফাইল লেবেল' : 'Profile Label';
  $('lblEdDob').textContent = isBn ? 'জন্মতারিখ' : 'Date of Birth';
  $('lblEdBgdr').textContent = isBn ? 'ওয়েবফাইল / BGDR নং' : 'Webfile / BGDR No';
  $('lblEdPassport').textContent = isBn ? 'পাসপোর্ট নং' : 'Passport No';
  $('lblEdEmail').textContent = isBn ? 'ইমেইল ঠিকানা' : 'Email';
  $('lblEdPhone').textContent = isBn ? 'মোবাইল নম্বর (OTP)' : 'Mobile No (OTP)';
  $('lblEdMission').textContent = isBn ? 'ইন্ডিয়ান মিশন' : 'Indian Mission';
  $('lblEdCenter').textContent = isBn ? 'আবেদন সেন্টার (আইভ্যাক)' : 'IVAC Center';
  $('lblEdVisa').textContent = isBn ? 'ভিসা ক্যাটাগরি' : 'Visa Category';
  $('lblEdPayment').textContent = isBn ? 'পেমেন্ট মাধ্যম' : 'Payment Method';
  $('lblEdInterval').textContent = isBn ? 'রিট্রাই বিরতি (সেকেন্ড)' : 'Retry Interval (sec)';
  $('lblEdPairing').textContent = isBn ? 'এন্ড্রোয়েড পিয়ারিং কোড' : 'Android Pairing Code';
  $('lblEdDates').textContent = isBn ? 'পছন্দের তারিখসমূহ (YYYY-MM-DD)' : 'Preferred Dates (YYYY-MM-DD)';
  $('addDatePickBtn').textContent = isBn ? '+ যুক্ত' : '+ Add';
  $('lblPdfSection').textContent = isBn ? 'ওয়েবফাইল PDF (মেইন #1 + #2, #3, #4)' : 'Webfile PDFs (4 Total: #1 Main + #2, #3, #4)';
  $('cancelEditorBtn').textContent = isBn ? 'বাতিল' : 'Cancel';
  $('saveProfileBtn').textContent = isBn ? 'প্রোফাইল সেভ করুন' : 'Save Profile';

  // Vault Tab
  $('lblVaultTitle').textContent = isBn ? 'পেমেন্ট পিন ভল্ট (লোকাল)' : 'Payment PIN Vault (Local)';
  $('lblVaultProvider').textContent = isBn ? 'মাধ্যম' : 'Provider';
  $('lblVaultLabel').textContent = isBn ? 'লেবেল' : 'Label';
  $('lblVaultAcc').textContent = isBn ? 'ওয়ালেট / মোবাইল / কার্ড নং' : 'Wallet / Mobile / Card No';
  $('lblVaultPin').textContent = isBn ? 'পিন / পাসওয়ার্ড' : 'PIN / Password';
  $('lblVaultExpiry').textContent = isBn ? 'মেয়াদ (MM/YY)' : 'Expiry (MM/YY)';
  $('lblVaultCvv').textContent = isBn ? 'CVV / CVC' : 'CVV / CVC';
  $('lblVaultHint').textContent = isBn ? 'শুধুমাত্র আপনার ব্রাউজারে লোকালি সংরক্ষিত।' : 'Stored locally inside Chrome extension storage.';
  $('saveVaultBtn').textContent = isBn ? '+ সেভ' : '+ Save';
  $('lblCookiesTitle').textContent = isBn ? 'IVAC সেশন কুকি' : 'IVAC Session Cookies';
  $('fetchCookiesBtn').textContent = isBn ? 'IVAC থেকে আনুন' : 'Fetch IVAC';
  $('copyCookieBtn').textContent = isBn ? 'JSON কপি' : 'Copy JSON';
  $('importCookieBtn').textContent = isBn ? 'নিচেরটি ইমপোর্ট' : 'Import Below';
  $('clearCookieBtn').textContent = isBn ? 'কুকি মুছুন' : 'Clear IVAC';

  // OTP Tab
  $('lblPairing').textContent = isBn ? 'এন্ড্রোয়েড OTP পিয়ারিং (২ সেকেন্ড)' : 'Android OTP Pairing (2s Live)';
  $('lblAutoOtp').textContent = isBn ? 'অটো সিঙ্ক' : 'Auto Sync';
  $('genPairBtn').textContent = isBn ? 'নতুন কোড' : 'Random';
  $('savePairingBtn').textContent = isBn ? 'সেভ' : 'Save';
  $('syncNowBtn').textContent = isBn ? 'সিঙ্ক' : 'Sync';
  $('copyOtpBtn').textContent = isBn ? 'কপি' : 'Copy';
  $('fillOtpBtn').textContent = isBn ? 'ফিল ট্যাব' : 'Fill Tab';
  $('lblServerToggle').textContent = isBn ? 'রিলে সার্ভার URL (SMS অ্যাপ)' : 'Relay Server URL (Custom SMS App)';
  $('testRelayBtn').textContent = isBn ? 'টেস্ট' : 'Test';
  $('copyPushApiBtn').textContent = isBn ? 'API কপি' : 'Copy API';
  $('lblManualOtp').textContent = isBn ? 'ম্যানুয়াল OTP অটো-ফিল (টেস্ট)' : 'Quick Manual OTP Fill (Test / Direct)';
  $('manualFillOtpBtn').textContent = isBn ? 'অ্যাক্টিভ ট্যাবে ফিল' : 'Fill Active Tab';
  $('lblOtpHist').textContent = isBn ? 'সর্বশেষ OTP হিস্ট্রি' : 'Recent OTP History';
  $('clearOtpHistBtn').textContent = isBn ? 'ক্লিয়ার' : 'Clear';

  // Settings Tab
  $('lblAudioNotif').textContent = isBn ? 'সাউন্ড ও অটোমেশন সেটিংস' : 'Audio & Automation Preferences';
  $('lblSound').textContent = isBn ? 'অ্যালার্ট সাউন্ড' : 'Alert Sound';
  $('testSoundBtn').textContent = isBn ? 'টেস্ট সাউন্ড' : 'Test Beep';
  $('lblVol').textContent = isBn ? 'ভলিউম' : 'Volume';
  $('lblNotif').textContent = isBn ? 'ডেস্কটপ ব্রাউজার নোটিফিকেশন' : 'Desktop Browser Notifications';
  $('lblAutoFillLoad').textContent = isBn ? 'IVAC পেজ খুললেই অটো ফর্ম ফিলাপ' : 'Auto-Fill Profile when IVAC Page Opens';
  $('lblHudToggle').textContent = isBn ? 'IVAC পেজে ফ্লোটিং অ্যাসিস্ট্যান্ট দেখাও' : 'Show Floating Assistant HUD on IVAC Page';
  $('lblTgTitle').textContent = isBn ? 'টেলিগ্রাম অ্যালার্ট ওয়েবহুক' : 'Telegram Slot Alert Webhook';
  $('lblTgEnable').textContent = isBn ? 'চালু' : 'Enable';
  $('saveTgBtn').textContent = isBn ? 'সেভ' : 'Save';
  $('testTgBtn').textContent = isBn ? 'টেস্ট' : 'Test';
  $('lblBackupTitle').textContent = isBn ? 'ব্যাকআপ ও রিস্টোর (JSON)' : 'Backup & Restore (JSON)';
  $('exportJsonBtn').textContent = isBn ? 'JSON ব্যাকআপ এক্সপোর্ট' : 'Export JSON Backup';
  $('importJsonBtn').textContent = isBn ? 'JSON রিস্টোর' : 'Restore JSON';
  $('openOptionsBtn').textContent = isBn ? 'ফুল অপশন' : 'Full Options';

  if (!$('profileEditor').classList.contains('hidden')) {
    const curM = $('edMission').value;
    const curC = $('edCenter').value;
    const curV = $('edVisa').value;
    const curP = $('edPayment').value;
    populateEditorCatalogSelects(curM, curC);
    if (curV) $('edVisa').value = curV;
    if (curP) $('edPayment').value = curP;
    renderPdfSlots();
  }

  renderProfileDropdown();
  renderProfileList();
  renderVaultList();
  renderOtpUI(latestOtpRecord, $('autoOtpToggle').checked);
  renderOtpHistory();
}

async function applyPairingCode(code, silent) {
  const cleaned = String(code || '').trim().toUpperCase();
  if (!cleaned) return;
  $('pairingInput').value = cleaned;
  const resp = await sendMsg({ type: 'SET_PAIRING_CODE', pairingCode: cleaned });
  if (!silent) {
    await appendLog(resp.ok ? \`Pairing code saved: \${cleaned}\` : \`Pairing error: \${resp.error || 'failed'}\`);
  }
}

async function initPopup() {
  const [presetProfiles, bridgeCfg, catalogJson] = await Promise.all([
    fetch(chrome.runtime.getURL('presets/profiles.json')).then((r) => r.json()).catch(() => []),
    fetch(chrome.runtime.getURL('presets/bridge.json')).then((r) => r.json()).catch(() => ({})),
    fetch(chrome.runtime.getURL('presets/catalog.json')).then((r) => r.json()).catch(() => ({ missions: [], visaCategories: [], paymentProviders: [] })),
  ]);

  catalog = catalogJson;

  const store = await chrome.storage.local.get([
    'savedProfiles',
    'activeProfileId',
    'vaultItems',
    'pairingCode',
    'relayBaseUrl',
    'autoOtpSync',
    'lastReceivedOtp',
    'otpHistory',
    'otpByProfile',
    'relayStatus',
    'relayError',
    'appEnabled',
    'ivacState',
    'attempts',
    'cycle',
    'stageLabel',
    'activityLogs',
    'uiLang',
    'uiTheme',
    'soundEnabled',
    'soundVolume',
    'notifEnabled',
    'autoFillOnLoad',
    'showFloatingHud',
    'telegramConfig',
    'lastPopupTab',
    'pendingEditorDraft',
  ]);

  const rawLoadedProfiles = Array.isArray(store.savedProfiles) && store.savedProfiles.length > 0
    ? store.savedProfiles
    : (Array.isArray(presetProfiles) ? presetProfiles : []);
  profiles = rawLoadedProfiles
    .filter((p) => {
      if (!p || typeof p !== 'object') return false;
      if (p.isDemo === true) return false;
      const pid = String(p.id || '').trim().toLowerCase();
      if (pid === 'profile-demo-sandbox' || pid.startsWith('demo-')) return false;
      const pem = String(p.email || '').trim().toLowerCase();
      if (pem === 'demo.test@slotmaster.local' || pem.endsWith('@example.com')) return false;
      const pph = String(p.phone || '').replace(/\\D/g, '');
      if (pph.length >= 10 && pph.slice(-10) === '1700000000') return false;
      const plbl = String(p.label || '').trim().toLowerCase();
      if (/demo\\s*test\\s*profile|demo\\s*sandbox/.test(plbl)) return false;
      return true;
    })
    .map((p) => ({ ...p, webfiles: normalizeWebfiles(p.webfiles) }));
  if ((!store.savedProfiles || profiles.length !== rawLoadedProfiles.length) && profiles.length > 0) {
    await chrome.storage.local.set({ savedProfiles: profiles, profiles });
  }

  activeProfileId = store.activeProfileId || profiles[0]?.id || '';
  vaultItems = Array.isArray(store.vaultItems) ? store.vaultItems : [];
  otpHistory = Array.isArray(store.otpHistory) ? store.otpHistory : [];
  otpByProfile = store.otpByProfile && typeof store.otpByProfile === 'object' ? store.otpByProfile : {};

  lang = store.uiLang === 'bn' ? 'bn' : 'en';
  if (store.uiTheme === 'light') {
    document.documentElement.classList.add('light');
  }

  appEnabled = store.appEnabled !== false;
  soundEnabled = store.soundEnabled !== false;
  volume = typeof store.soundVolume === 'number' ? store.soundVolume : 0.7;
  notifEnabled = store.notifEnabled !== false;
  autoFillOnLoad = Boolean(store.autoFillOnLoad);
  showFloatingHud = store.showFloatingHud !== false;

  $('soundToggle').checked = soundEnabled;
  $('volRange').value = String(volume);
  $('volPercent').textContent = Math.round(volume * 100) + '%';
  $('notifToggle').checked = notifEnabled;
  $('autoFillLoadToggle').checked = autoFillOnLoad;
  $('hudToggle').checked = showFloatingHud;
  updateVaultProviderExtras();

  const tg = store.telegramConfig || {};
  $('tgEnabledToggle').checked = Boolean(tg.enabled);
  $('tgTokenInput').value = tg.botToken || '';
  $('tgChatInput').value = tg.chatId || '';

  ivacState = store.ivacState || 'idle';
  attempts = Number(store.attempts || 0);
  cycle = Number(store.cycle || 1);
  stageLabel = store.stageLabel || 'Idle · Ready';
  relayStatus = store.relayStatus || 'idle';
  relayError = store.relayError || '';
  latestOtpRecord = store.lastReceivedOtp || null;

  $('mAttempts').textContent = String(attempts);
  $('mCycle').textContent = String(cycle);

  const selected = getActiveProfile();
  if (selected) {
    await chrome.storage.local.set({ activeProfile: selected, activeProfileId: selected.id });
  }

  const initialCode = store.pairingCode || selected?.androidPairingCode || bridgeCfg.defaultPairingCode || '';
  relayBaseUrl = (store.relayBaseUrl || bridgeCfg.relayBaseUrl || '').replace(/\\/+$/, '');
  $('pairingInput').value = initialCode;
  $('relayUrlInput').value = relayBaseUrl;
  updatePushPreview();

  const autoOn = store.autoOtpSync !== false;
  $('autoOtpToggle').checked = autoOn;
  if ($('stuckPageUrlInput')) {
    const initialStuckUrl =
      (store.autoStuckPageInfo && store.autoStuckPageInfo.url) ||
      (typeof store.lastStuckPageUrl === 'string' && store.lastStuckPageUrl) ||
      (typeof store.lastLiveIvacTabUrl === 'string' ? store.lastLiveIvacTabUrl : '');
    if (initialStuckUrl) {
      $('stuckPageUrlInput').value = initialStuckUrl;
    } else {
      sendMsg({ type: 'GET_ACTIVE_LIVE_TAB_URL' })
        .then((res) => {
          if (res && res.ok && res.url && $('stuckPageUrlInput') && !$('stuckPageUrlInput').value) {
            $('stuckPageUrlInput').value = res.url;
          }
        })
        .catch(() => {});
    }
    if (typeof renderStuckAutoBadge === 'function') {
      renderStuckAutoBadge(store.autoStuckPageInfo || null);
    }
    if (typeof renderStuckUrlHistory === 'function') {
      renderStuckUrlHistory(Array.isArray(store.stuckUrlHistory) ? store.stuckUrlHistory : []);
    }
  }

  applyLanguageUI();
  updateProgressBar();
  renderLogs(store.activityLogs || []);
  renderPopupHealSummary(store.activityLogs || []);
  renderOtpByProfile();
  refreshPortalStatus();

  const reqTab = urlParams.get('tab') || store.lastPopupTab;
  if (reqTab && $('panel-' + reqTab)) {
    switchTab(reqTab);
  }

  // Restore editor draft & highlight target upload button when opened in Full Window Mode
  if (isStandaloneWindow) {
    const wantPdfParam = urlParams.get('wantPdf');
    const wantRestore = urlParams.get('wantRestore') === '1';
    if (store.pendingEditorDraft) {
      openProfileEditor(null, store.pendingEditorDraft);
      await chrome.storage.local.remove(['pendingEditorDraft']);
    }
    if (wantPdfParam !== null) {
      const slotIdx = Number(wantPdfParam);
      $('windowGuideBanner').classList.remove('hidden');
      $('windowGuideText').textContent =
        lang === 'bn'
          ? \`ফুল উইন্ডো চালু আছে (ফাইল নিলে বন্ধ হবে না) — এখন PDF #\${slotIdx + 1} আপলোড বাটনে ক্লিক করুন।\`
          : \`Full Window Mode (won't close on file dialog) — click the highlighted PDF #\${slotIdx + 1} button now.\`;
      if (slotIdx === 0) {
        $('uploadMainPdfBtn').classList.add('pulse-highlight');
      } else {
        const b = $('uploadSlotPdfBtn_' + slotIdx);
        if (b) b.classList.add('pulse-highlight');
      }
    } else if (wantRestore) {
      $('windowGuideBanner').classList.remove('hidden');
      $('windowGuideText').textContent =
        lang === 'bn'
          ? 'ফুল উইন্ডো চালু আছে — এখন "JSON রিস্টোর" বাটনে ক্লিক করে ব্যাকআপ ফাইল সিলেক্ট করুন।'
          : 'Full Window Mode active — click "Restore JSON" to pick your backup file.';
      $('importJsonBtn').classList.add('pulse-highlight');
    }
  }

  if (initialCode && !store.pairingCode) {
    await applyPairingCode(initialCode, true);
  }
  if (appEnabled && autoOn) {
    sendMsg({ type: 'POLL_OTP_NOW' });
  }

  popupPollTimer = setInterval(() => {
    if (appEnabled && $('autoOtpToggle').checked) {
      sendMsg({ type: 'POLL_OTP_NOW' });
    }
  }, 2000);
}

initPopup();

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.lastReceivedOtp && changes.lastReceivedOtp.newValue) {
    latestOtpRecord = changes.lastReceivedOtp.newValue;
  }
  if (changes.livePaymentLinkAlert && changes.livePaymentLinkAlert.newValue) {
    const payAlert = changes.livePaymentLinkAlert.newValue;
    if (payAlert.active && payAlert.url && payAlert.id && payAlert.id !== lastPopupPayAlarmId) {
      lastPopupPayAlarmId = payAlert.id;
      playPaymentPageAlarm(false);
    }
  }
  if (changes.otpHistory) {
    otpHistory = Array.isArray(changes.otpHistory.newValue) ? changes.otpHistory.newValue : [];
    renderOtpHistory();
  }
  if (changes.otpByProfile) {
    otpByProfile =
      changes.otpByProfile.newValue && typeof changes.otpByProfile.newValue === 'object'
        ? changes.otpByProfile.newValue
        : {};
    renderOtpByProfile();
  }
  if (changes.relayStatus) relayStatus = changes.relayStatus.newValue || 'idle';
  if (changes.relayError) relayError = changes.relayError.newValue || '';
  if (changes.appEnabled) {
    appEnabled = changes.appEnabled.newValue !== false;
    $('powerBtn').textContent = appEnabled ? (lang === 'bn' ? 'চালু' : 'ON') : (lang === 'bn' ? 'বন্ধ' : 'OFF');
    $('powerBtn').className = 'chip chip-power ' + (appEnabled ? 'on' : 'off');
    $('powerBanner').classList.toggle('hidden', appEnabled);
  }
  if (changes.ivacState) ivacState = changes.ivacState.newValue || 'idle';
  if (changes.attempts) {
    attempts = Number(changes.attempts.newValue || 0);
    $('mAttempts').textContent = String(attempts);
  }
  if (changes.cycle) {
    cycle = Number(changes.cycle.newValue || 1);
    $('mCycle').textContent = String(cycle);
  }
  if (changes.stageLabel) {
    stageLabel = changes.stageLabel.newValue || 'Idle · Ready';
    $('stageText').textContent = stageLabel;
  }
  if (changes.activityLogs) {
    renderLogs(changes.activityLogs.newValue || []);
    renderPopupHealSummary(changes.activityLogs.newValue || []);
  }
  if (changes.stopPaymentAlarmNonce && sharedAudioCtx) {
    try { sharedAudioCtx.close(); } catch (_e) {}
    sharedAudioCtx = null;
  }
  if (changes.stuckUrlHistory && typeof renderStuckUrlHistory === 'function') {
    renderStuckUrlHistory(Array.isArray(changes.stuckUrlHistory.newValue) ? changes.stuckUrlHistory.newValue : []);
  }
  if (changes.autoStuckPageInfo && changes.autoStuckPageInfo.newValue) {
    const info = changes.autoStuckPageInfo.newValue;
    if (info && typeof info.url === 'string' && info.url && $('stuckPageUrlInput')) {
      $('stuckPageUrlInput').value = info.url;
    }
    if (typeof renderStuckAutoBadge === 'function') {
      renderStuckAutoBadge(info);
    }
  } else if (changes.lastStuckPageUrl && $('stuckPageUrlInput')) {
    const nextUrl = String(changes.lastStuckPageUrl.newValue || '');
    if (document.activeElement !== $('stuckPageUrlInput')) {
      $('stuckPageUrlInput').value = nextUrl;
    }
  }
  updateProgressBar();
  renderOtpUI(latestOtpRecord, $('autoOtpToggle').checked);
  $('startBtn').textContent = ivacState === 'running' ? (lang === 'bn' ? 'চলছে' : 'RUNNING') : (lang === 'bn' ? 'স্টার্ট' : 'START');
});

$('popoutBtn').addEventListener('click', () => openStandaloneWindow({ tab: activeTab }));
$('dismissGuideBtn').addEventListener('click', () => $('windowGuideBanner').classList.add('hidden'));

async function setPowerState(nextOn) {
  appEnabled = nextOn;
  await sendMsg({ type: 'TOGGLE_APP_POWER', enabled: nextOn });
  applyLanguageUI();
  await appendLog(nextOn ? 'Extension powered ON.' : 'Extension powered OFF.');
}

$('powerBtn').addEventListener('click', () => setPowerState(!appEnabled));
$('powerResumeBtn').addEventListener('click', () => setPowerState(true));

$('langBtn').addEventListener('click', async () => {
  lang = lang === 'en' ? 'bn' : 'en';
  await chrome.storage.local.set({ uiLang: lang });
  applyLanguageUI();
});

$('themeBtn').addEventListener('click', async () => {
  const isLight = document.documentElement.classList.toggle('light');
  $('themeBtn').textContent = isLight ? (lang === 'bn' ? 'ডার্ক' : 'Dark') : (lang === 'bn' ? 'লাইট' : 'Light');
  await chrome.storage.local.set({ uiTheme: isLight ? 'light' : 'dark' });
});

$('profileSelect').addEventListener('change', async (e) => {
  const chosen = profiles.find((p) => p.id === e.target.value);
  if (!chosen) return;
  activeProfileId = chosen.id;
  await chrome.storage.local.set({ activeProfileId: chosen.id, activeProfile: chosen });
  renderProfileDropdown();
  renderProfileList();
  if (chosen.androidPairingCode) await applyPairingCode(chosen.androidPairingCode, true);
  await sendMsg({ type: 'SYNC_PROFILE_TO_TABS', profile: chosen });
});

$('openIvacBtn').addEventListener('click', async () => {
  await sendMsg({ type: 'OPEN_IVAC_TAB' });
});

$('fillPageBtn').addEventListener('click', async () => {
  const chosen = getActiveProfile();
  if (!chosen) return;
  const resp = await sendMsg({ type: 'FILL_PROFILE_ACTIVE_TAB', profile: chosen });
  if (resp.ok) {
    beep(1);
    await appendLog(
      lang === 'en'
        ? \`Filled \${resp.filledCount || 0} field(s) on active IVAC tab.\`
        : \`অ্যাক্টিভ IVAC ট্যাবে \${resp.filledCount || 0}টি ফিল্ড ফিলাপ হয়েছে।\`
    );
  } else {
    await appendLog(\`Open payment.ivacbd.com tab first (\${resp.error || 'no tab'}).\`);
  }
});

$('startBtn').addEventListener('click', async () => {
  if (!appEnabled) await setPowerState(true);
  const chosen = getActiveProfile();
  const pairingCode = $('pairingInput').value.trim();
  const rUrl = $('relayUrlInput').value.trim().replace(/\\/+$/, '');
  const resp = await sendMsg({
    type: 'START_ASSISTANT',
    profileId: chosen?.id || '',
    profile: chosen,
    pairingCode,
    relayBaseUrl: rUrl,
  });
  beep(1);
  if (resp.ok) {
    const tabNote = resp.portalTabs > 0
      ? \`(\${resp.portalTabs} IVAC tab connected)\`
      : '(Open payment.ivacbd.com to auto-scan)';
    await appendLog(\`Started \${chosen?.label || 'Profile'} \${tabNote}\`);
    refreshPortalStatus();
  } else {
    await appendLog(\`Start error: \${resp.error || 'unknown'}\`);
  }
});

$('pauseBtn').addEventListener('click', async () => {
  await sendMsg({ type: 'PAUSE_ASSISTANT' });
  await appendLog(lang === 'en' ? 'Workflow paused.' : 'ওয়ার্কফ্লো পজ করা হয়েছে।');
});

$('stopBtn').addEventListener('click', async () => {
  await sendMsg({ type: 'STOP_ASSISTANT' });
  await appendLog(lang === 'en' ? 'Workflow stopped.' : 'ওয়ার্কফ্লো বন্ধ করা হয়েছে।');
});

function normalizePopupHttpUrl(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (/^(javascript|data|vbscript|file|blob):/i.test(trimmed)) return '';
  const candidate = /^https?:\\/\\//i.test(trimmed) ? trimmed : 'https://' + trimmed;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    if (!parsed.hostname || !parsed.hostname.includes('.')) return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

function renderStuckAutoBadge(info) {
  const badge = $('stuckAutoBadge');
  const card = $('stuckUrlCard');
  if (!badge || !card) return;
  const fresh =
    info &&
    typeof info === 'object' &&
    typeof info.url === 'string' &&
    info.url.length > 0 &&
    Date.now() - Number(info.capturedAt || 0) < 30 * 60 * 1000;
  if (!fresh) {
    badge.classList.add('hidden');
    card.classList.remove('auto-captured');
    return;
  }
  const label = lang === 'bn'
    ? (info.reasonBn || 'অটো ধরা হয়েছে')
    : (info.reasonEn || 'Auto-captured');
  badge.textContent = lang === 'bn' ? \`অটো · \${label}\` : \`Auto · \${label}\`;
  badge.title = info.url;
  badge.classList.remove('hidden');
  card.classList.add('auto-captured');
}

if ($('stuckPageUrlInput')) {
  $('stuckPageUrlInput').addEventListener('input', (e) => {
    const val = e.target.value || '';
    chrome.storage.local.set({ lastStuckPageUrl: val });
    if (!val.trim()) renderStuckAutoBadge(null);
  });
}

if ($('stuckGrabTabBtn')) {
  $('stuckGrabTabBtn').addEventListener('click', async () => {
    try {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      const activeUrl = tabs && tabs[0] && tabs[0].url ? String(tabs[0].url) : '';
      const safe = normalizePopupHttpUrl(activeUrl);
      if (!safe) {
        await appendLog(
          lang === 'en'
            ? 'Active tab does not have an http(s) URL.'
            : 'বর্তমান ট্যাবে বৈধ http/https লিংক পাওয়া যায়নি।'
        );
        return;
      }
      $('stuckPageUrlInput').value = safe;
      await chrome.storage.local.set({ lastStuckPageUrl: safe });
      await appendLog(
        lang === 'en'
          ? \`Captured active tab URL: \${safe}\`
          : \`বর্তমান ট্যাবের লিংক নেওয়া হয়েছে: \${safe}\`
      );
    } catch {
      await appendLog(lang === 'en' ? 'Could not read active tab URL.' : 'বর্তমান ট্যাবের লিংক পড়া যায়নি।');
    }
  });
}

if ($('stuckOpenNewTabBtn')) {
  $('stuckOpenNewTabBtn').addEventListener('click', async () => {
    const raw = $('stuckPageUrlInput') ? $('stuckPageUrlInput').value : '';
    const safeUrl = normalizePopupHttpUrl(raw);
    if (!safeUrl) {
      await appendLog(
        lang === 'en'
          ? 'Paste a valid http:// or https:// page URL first.'
          : 'আগে একটি সঠিক http:// বা https:// লিংক বক্সে দিন।'
      );
      return;
    }
    $('stuckPageUrlInput').value = safeUrl;
    await chrome.storage.local.set({ lastStuckPageUrl: safeUrl });
    const resp = await sendMsg({ type: 'OPEN_URL_NEW_TAB', url: safeUrl });
    if (resp && resp.ok) {
      beep(1);
      await appendLog(
        lang === 'en'
          ? \`Opened stuck URL in new tab: \${safeUrl}\`
          : \`আটকে যাওয়া লিংক নতুন ট্যাবে খোলা হয়েছে: \${safeUrl}\`
      );
    } else {
      await appendLog(
        lang === 'en'
          ? \`Could not open new tab (\${(resp && resp.error) || 'error'}).\`
          : \`নতুন ট্যাব খোলা যায়নি (\${(resp && resp.error) || 'error'})।\`
      );
    }
  });
}

function renderStuckUrlHistory(list) {
  const row = $('stuckHistoryRow');
  if (!row) return;
  const items = Array.isArray(list) ? list.filter((it) => it && typeof it.url === 'string' && it.url).slice(0, 5) : [];
  if (items.length === 0) {
    row.classList.add('hidden');
    row.innerHTML = '';
    return;
  }
  row.classList.remove('hidden');
  row.innerHTML = '';
  for (const item of items) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'stuck-hist-chip';
    let shortLabel = item.url;
    try {
      const u = new URL(item.url);
      const pathShort = u.pathname && u.pathname !== '/' ? u.pathname.slice(0, 18) : '';
      shortLabel = u.hostname.replace(/^www\\./, '') + pathShort;
    } catch (_e) {}
    const tag = lang === 'bn' ? (item.reasonBn || '') : (item.reasonEn || '');
    btn.textContent = tag ? \`\${shortLabel} · \${tag}\` : shortLabel;
    btn.title = item.url;
    btn.addEventListener('click', () => {
      if ($('stuckPageUrlInput')) $('stuckPageUrlInput').value = item.url;
      chrome.storage.local.set({ lastStuckPageUrl: item.url });
    });
    row.appendChild(btn);
  }
}

if ($('stuckOpenWithCookiesBtn')) {
  $('stuckOpenWithCookiesBtn').addEventListener('click', async () => {
    const raw = $('stuckPageUrlInput') ? $('stuckPageUrlInput').value : '';
    const safeUrl = normalizePopupHttpUrl(raw);
    if (!safeUrl) {
      await appendLog(
        lang === 'en'
          ? 'Paste a valid http:// or https:// page URL first.'
          : 'আগে একটি সঠিক http:// বা https:// লিংক বক্সে দিন।'
      );
      return;
    }
    $('stuckPageUrlInput').value = safeUrl;
    await chrome.storage.local.set({ lastStuckPageUrl: safeUrl });
    const btn = $('stuckOpenWithCookiesBtn');
    btn.textContent = lang === 'bn' ? 'খুলছে...' : 'Opening...';
    const activeCookieStr = (selected && selected.cookieString) || '';
    const resp = await sendMsg({ type: 'OPEN_URL_WITH_COOKIES', url: safeUrl, cookieString: activeCookieStr });
    btn.textContent = lang === 'bn' ? 'সেশন কুকি সহ ওপেন' : 'Open + Cookies';
    if (resp && resp.ok) {
      await appendLog(
        lang === 'en'
          ? \`Opened new tab with \${resp.restoredCookies || 0} session cookie(s): \${safeUrl}\`
          : \`\${resp.restoredCookies || 0}টি কুকিসহ নতুন ট্যাবে পেজ খোলা হয়েছে: \${safeUrl}\`
      );
    } else {
      await appendLog(
        lang === 'en'
          ? \`Could not open with cookies (\${(resp && resp.error) || 'error'}).\`
          : \`কুকিসহ ওপেন করা যায়নি (\${(resp && resp.error) || 'error'})।\`
      );
    }
  });
}

if ($('stuckCopyCookiesBtn')) {
  $('stuckCopyCookiesBtn').addEventListener('click', async () => {
    const raw = $('stuckPageUrlInput') ? $('stuckPageUrlInput').value : '';
    const safeUrl = normalizePopupHttpUrl(raw);
    const resp = await sendMsg({ type: 'CAPTURE_URL_COOKIES', url: safeUrl });
    const payload = (resp && (resp.json || resp.header)) || '';
    if (resp && resp.ok && payload) {
      try {
        await navigator.clipboard.writeText(payload);
        const btn = $('stuckCopyCookiesBtn');
        btn.textContent = lang === 'bn' ? \`কপি (\${resp.count})\` : \`Copied (\${resp.count})\`;
        setTimeout(() => {
          btn.textContent = lang === 'bn' ? 'কুকি কপি' : 'Copy Cookies';
        }, 2000);
        await appendLog(
          lang === 'en'
            ? \`Copied \${resp.count} cookie(s) for manual tab recovery.\`
            : \`ম্যানুয়াল ট্যাব রিকভারির জন্য \${resp.count}টি কুকি কপি করা হয়েছে।\`
        );
      } catch {
        await appendLog(
          lang === 'en' ? 'Clipboard permission blocked.' : 'ক্লিপবোর্ডে কপি করা যায়নি।'
        );
      }
    } else {
      await appendLog(
        lang === 'en'
          ? 'No active cookies found for this URL or ivacbd.com.'
          : 'এই URL বা ivacbd.com-এর কোনো অ্যাক্টিভ কুকি পাওয়া যায়নি।'
      );
    }
  });
}

$('clearLogBtn').addEventListener('click', async () => {
  await chrome.storage.local.set({ activityLogs: [] });
  renderLogs([]);
});

$('genPairBtn').addEventListener('click', () => {
  $('pairingInput').value = genPairingCode();
});

$('savePairingBtn').addEventListener('click', async () => {
  const rUrl = $('relayUrlInput').value.trim().replace(/\\/+$/, '');
  if (rUrl) {
    relayBaseUrl = rUrl;
    await chrome.storage.local.set({ relayBaseUrl: rUrl });
    updatePushPreview();
  }
  await applyPairingCode($('pairingInput').value, false);
});

async function triggerSyncNow() {
  const rUrl = $('relayUrlInput').value.trim().replace(/\\/+$/, '');
  if (rUrl) await chrome.storage.local.set({ relayBaseUrl: rUrl });
  const code = $('pairingInput').value.trim();
  if (code) await applyPairingCode(code, true);
  const resp = await sendMsg({ type: 'POLL_OTP_NOW' });
  await appendLog(resp.ok ? 'Synced with OTP relay server.' : \`Sync error: \${resp.error || 'unreachable'}\`);
}

$('syncNowBtn').addEventListener('click', triggerSyncNow);
$('runSyncOtpBtn').addEventListener('click', triggerSyncNow);
if ($('checkSmsOtpBtn')) {
  $('checkSmsOtpBtn').addEventListener('click', async () => {
    const out = $('smsBridgeCheckResult');
    const code = ($('pairingInput').value || '').trim();
    if (out) {
      out.classList.remove('hidden');
      out.textContent = lang === 'bn' ? 'SMS Sender App → এক্সটেনশন চেক হচ্ছে...' : 'Checking SMS Sender App → Extension...';
    }
    const res = await sendMsg({ type: 'CHECK_SMS_OTP_BRIDGE', pairingCode: code });
    if (out) {
      out.classList.remove('hidden');
      if (!res || !res.ok) {
        out.textContent = lang === 'bn'
          ? \`❌ চেক ব্যর্থ: \${res?.error || 'সার্ভার সংযোগ নেই'}\`
          : \`❌ Check failed: \${res?.error || 'Relay unreachable'}\`;
      } else if (res.extensionReceived && res.extLatestOtp?.otpCode) {
        out.textContent = lang === 'bn'
          ? \`✅ এক্সটেনশনে OTP এসেছে (\${res.extLatestOtp.otpCode} · \${res.extLatestOtp.sender || 'SMS App'}) · সার্ভার \${res.latencyMs || 0}ms\`
          : \`✅ OTP reached Extension (\${res.extLatestOtp.otpCode} · \${res.extLatestOtp.sender || 'SMS App'}) · \${res.latencyMs || 0}ms\`;
      } else if (res.lastBlockedOtp?.otpCode) {
        out.textContent = lang === 'bn'
          ? \`⚠ SMS App থেকে OTP (\${res.lastBlockedOtp.otpCode}) এসেছে কিন্তু ব্লক হয়েছে: \${res.lastBlockedOtp.reason}\`
          : \`⚠ OTP (\${res.lastBlockedOtp.otpCode}) arrived from SMS App but blocked: \${res.lastBlockedOtp.reason}\`;
      } else if (!res.autoSyncEnabled) {
        out.textContent = lang === 'bn'
          ? '⚠ এক্সটেনশনে Auto Sync বন্ধ আছে — চালু করুন!'
          : '⚠ Auto Sync is OFF in Extension — enable it!';
      } else if (res.smsAppOnline) {
        out.textContent = lang === 'bn'
          ? \`✅ SMS Sender App অনলাইন (\${res.device?.deviceName || 'Phone'}) · নতুন OTP আসার অপেক্ষায়\`
          : \`✅ SMS Sender App Online (\${res.device?.deviceName || 'Phone'}) · Ready for OTP\`;
      } else {
        out.textContent = lang === 'bn'
          ? \`⏳ সার্ভার চালু (\${res.latencyMs || 0}ms), তবে এখনো SMS Sender App থেকে OTP/হার্টবিট আসেনি\`
          : \`⏳ Relay OK (\${res.latencyMs || 0}ms), waiting for SMS Sender App OTP/heartbeat\`;
      }
    }
    await appendLog(res?.ok ? \`SMS→Ext Check: relay=\${res.relayReachable ? 'OK' : 'ERR'}, extOtp=\${res.extLatestOtp?.otpCode || 'none'}\` : \`SMS→Ext Check failed: \${res?.error || 'err'}\`);
  });
}
$('relayUrlInput').addEventListener('input', updatePushPreview);

$('copyPushApiBtn').addEventListener('click', async () => {
  const clean = ($('relayUrlInput').value.trim() || relayBaseUrl || '').replace(/\\/+$/, '');
  if (!clean) return;
  try {
    await navigator.clipboard.writeText(\`\${clean}/api/otp/push\`);
    await appendLog('Copied POST /api/otp/push API URL.');
  } catch (_e) {}
});

$('testRelayBtn').addEventListener('click', async () => {
  const rUrl = $('relayUrlInput').value.trim().replace(/\\/+$/, '');
  if (!rUrl) return;
  relayBaseUrl = rUrl;
  await chrome.storage.local.set({ relayBaseUrl: rUrl });
  updatePushPreview();
  const resp = await sendMsg({ type: 'TEST_RELAY_SERVER', relayBaseUrl: rUrl });
  await appendLog(resp.ok ? 'Relay server connected!' : \`Relay failed: \${resp.error || 'HTTP error'}\`);
});

$('autoOtpToggle').addEventListener('change', async (e) => {
  const enabled = e.target.checked;
  await chrome.storage.local.set({ autoOtpSync: enabled });
  await sendMsg({ type: 'TOGGLE_AUTO_OTP', enabled });
  renderOtpUI(latestOtpRecord, enabled);
});

async function copyLatestOtp() {
  if (!latestOtpRecord?.otpCode) return;
  try {
    await navigator.clipboard.writeText(String(latestOtpRecord.otpCode));
    await appendLog(\`Copied OTP \${latestOtpRecord.otpCode}\`);
  } catch (_e) {}
}

async function fillLatestOtp() {
  if (!latestOtpRecord?.otpCode) return;
  const resp = await sendMsg({ type: 'FILL_OTP_ACTIVE_TAB', otpCode: latestOtpRecord.otpCode });
  await appendLog(resp.ok ? \`Filled OTP \${latestOtpRecord.otpCode} to tab.\` : \`Fill failed: \${resp.error || 'open IVAC/payment tab'}\`);
}

$('copyOtpBtn').addEventListener('click', copyLatestOtp);
$('runCopyOtpBtn').addEventListener('click', copyLatestOtp);
$('fillOtpBtn').addEventListener('click', fillLatestOtp);
$('runFillOtpBtn').addEventListener('click', fillLatestOtp);

$('manualFillOtpBtn').addEventListener('click', async () => {
  const code = $('manualOtpInput').value.trim();
  if (!code) return;
  const resp = await sendMsg({ type: 'FILL_OTP_ACTIVE_TAB', otpCode: code });
  if (resp.ok) beep(1);
  await appendLog(resp.ok ? \`Filled manual OTP \${code} into active tab.\` : \`Manual fill error: \${resp.error || 'open portal tab'}\`);
});

$('clearOtpHistBtn').addEventListener('click', async () => {
  otpHistory = [];
  otpByProfile = {};
  await chrome.storage.local.set({ otpHistory: [], otpByProfile: {}, lastReceivedOtp: null });
  latestOtpRecord = null;
  renderOtpHistory();
  renderOtpUI(null, $('autoOtpToggle').checked);
});

$('soundToggle').addEventListener('change', async (e) => {
  soundEnabled = e.target.checked;
  await chrome.storage.local.set({ soundEnabled });
});
$('testSoundBtn').addEventListener('click', () => playPaymentPageAlarm(true));
$('volRange').addEventListener('input', async (e) => {
  volume = parseFloat(e.target.value);
  $('volPercent').textContent = Math.round(volume * 100) + '%';
  await chrome.storage.local.set({ soundVolume: volume });
});
$('notifToggle').addEventListener('change', async (e) => {
  notifEnabled = e.target.checked;
  await chrome.storage.local.set({ notifEnabled });
});
$('autoFillLoadToggle').addEventListener('change', async (e) => {
  autoFillOnLoad = e.target.checked;
  await chrome.storage.local.set({ autoFillOnLoad });
  await sendMsg({ type: 'SYNC_SETTINGS_TO_TABS', autoFillOnLoad, showFloatingHud });
});
$('hudToggle').addEventListener('change', async (e) => {
  showFloatingHud = e.target.checked;
  await chrome.storage.local.set({ showFloatingHud });
  await sendMsg({ type: 'SYNC_SETTINGS_TO_TABS', autoFillOnLoad, showFloatingHud });
});

async function saveTelegramSettings() {
  const cfg = {
    enabled: $('tgEnabledToggle').checked,
    botToken: $('tgTokenInput').value.trim(),
    chatId: $('tgChatInput').value.trim(),
  };
  await chrome.storage.local.set({ telegramConfig: cfg });
  return cfg;
}

$('saveTgBtn').addEventListener('click', async () => {
  await saveTelegramSettings();
  $('tgStatusMsg').textContent = lang === 'en' ? 'Telegram settings saved.' : 'টেলিগ্রাম সেটিংস সেভ হয়েছে।';
});

$('testTgBtn').addEventListener('click', async () => {
  const cfg = await saveTelegramSettings();
  $('tgStatusMsg').textContent = lang === 'en' ? 'Sending test message...' : 'টেস্ট মেসেজ পাঠানো হচ্ছে...';
  const resp = await sendMsg({ type: 'TEST_TELEGRAM', telegramConfig: cfg });
  $('tgStatusMsg').textContent = resp.ok
    ? lang === 'en' ? 'Telegram test message sent!' : 'টেলিগ্রাম টেস্ট মেসেজ পাঠানো হয়েছে!'
    : 'Error: ' + (resp.error || 'Check Bot Token & Chat ID');
});

$('exportJsonBtn').addEventListener('click', async () => {
  const telegramConfig = await saveTelegramSettings();
  const payload = {
    app: '${EXT_BRAND}',
    exportedAt: new Date().toISOString(),
    profiles,
    relayBaseUrl: $('relayUrlInput').value.trim(),
    pairingCode: $('pairingInput').value.trim(),
    soundEnabled,
    soundVolume: volume,
    notifEnabled,
    autoFillOnLoad,
    showFloatingHud,
    telegramConfig,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'slot-master-extension-backup.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  $('backupStatusMsg').textContent = lang === 'en' ? 'Backup JSON downloaded.' : 'ব্যাকআপ JSON ডাউনলোড হয়েছে।';
});

$('importJsonBtn').addEventListener('click', () => {
  if (!isStandaloneWindow) {
    openStandaloneWindow({ tab: 'settings', wantRestore: true });
    return;
  }
  $('importJsonBtn').classList.remove('pulse-highlight');
  $('importJsonFile').click();
});

$('importJsonFile').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (Array.isArray(data.profiles) && data.profiles.length > 0) {
      profiles = data.profiles.map((p) => ({ ...p, webfiles: normalizeWebfiles(p.webfiles) }));
      activeProfileId = profiles[0].id;
      await persistProfiles();
    }
    if (data.relayBaseUrl) {
      relayBaseUrl = String(data.relayBaseUrl).replace(/\\/+$/, '');
      $('relayUrlInput').value = relayBaseUrl;
      updatePushPreview();
      await chrome.storage.local.set({ relayBaseUrl });
    }
    if (data.pairingCode) await applyPairingCode(data.pairingCode, true);

    const restoredPrefs = {};
    if (typeof data.soundEnabled === 'boolean') {
      soundEnabled = data.soundEnabled;
      $('soundToggle').checked = soundEnabled;
      restoredPrefs.soundEnabled = soundEnabled;
    }
    if (typeof data.soundVolume === 'number') {
      volume = Math.max(0, Math.min(1, data.soundVolume));
      $('volRange').value = String(volume);
      $('volPercent').textContent = Math.round(volume * 100) + '%';
      restoredPrefs.soundVolume = volume;
    }
    if (typeof data.notifEnabled === 'boolean') {
      notifEnabled = data.notifEnabled;
      $('notifToggle').checked = notifEnabled;
      restoredPrefs.notifEnabled = notifEnabled;
    }
    if (typeof data.autoFillOnLoad === 'boolean') {
      autoFillOnLoad = data.autoFillOnLoad;
      $('autoFillLoadToggle').checked = autoFillOnLoad;
      restoredPrefs.autoFillOnLoad = autoFillOnLoad;
    }
    if (typeof data.showFloatingHud === 'boolean') {
      showFloatingHud = data.showFloatingHud;
      $('hudToggle').checked = showFloatingHud;
      restoredPrefs.showFloatingHud = showFloatingHud;
    }
    if (data.telegramConfig && typeof data.telegramConfig === 'object') {
      $('tgEnabledToggle').checked = Boolean(data.telegramConfig.enabled);
      $('tgTokenInput').value = data.telegramConfig.botToken || '';
      $('tgChatInput').value = data.telegramConfig.chatId || '';
      restoredPrefs.telegramConfig = data.telegramConfig;
    }
    if (Object.keys(restoredPrefs).length > 0) {
      await chrome.storage.local.set(restoredPrefs);
      await sendMsg({ type: 'SYNC_SETTINGS_TO_TABS', autoFillOnLoad, showFloatingHud });
    }

    renderProfileDropdown();
    renderProfileList();
    $('backupStatusMsg').textContent = lang === 'en' ? \`Restored \${profiles.length} profile(s) & settings.\` : \`\${profiles.length}টি প্রোফাইল ও সেটিংস রিস্টোর হয়েছে।\`;
  } catch (_err) {
    $('backupStatusMsg').textContent = lang === 'en' ? 'Invalid backup JSON file.' : 'সঠিক ব্যাকআপ JSON ফাইল নয়।';
  }
  e.target.value = '';
});

$('openOptionsBtn').addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});

window.addEventListener('pagehide', () => {
  if (popupPollTimer) clearInterval(popupPollTimer);
});
`
  );

  zip.file('background.js', getExtensionBackgroundJs(relayOrigin));
  zip.file('content.js', getExtensionContentJs());

  zip.file(
    'options.html',
    `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${EXT_BRAND} — Settings</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #070e17; color: #f1f5f9; padding: 28px; max-width: 640px; margin: 0 auto; }
    .card { background: #0d1624; border: 1px solid #1e293b; border-radius: 12px; padding: 18px; margin-top: 16px; }
    label { display: block; font-size: 12px; color: #94a3b8; font-weight: 600; margin-bottom: 6px; }
    input { width: 100%; box-sizing: border-box; padding: 9px 11px; border-radius: 8px; border: 1px solid #334155; background: #070e17; color: #f8fafc; font-family: monospace; font-size: 13px; margin-bottom: 12px; }
    button { border: 0; border-radius: 999px; padding: 8px 16px; font-weight: 700; cursor: pointer; background: #10b981; color: #fff; margin-right: 8px; }
    .sec { background: #1e293b; color: #e2e8f0; }
    .msg { margin-top: 10px; font-size: 12px; color: #34d399; }
  </style>
</head>
<body>
  <h2>${EXT_BRAND} — Extension Options</h2>
  <div class="card">
    <label for="relayUrl">Android OTP Relay Base URL (Use Public ais-pre URL)</label>
    <input id="relayUrl" type="url" />
    <label for="pairingCode">Default Android Pairing Code</label>
    <input id="pairingCode" type="text" />
    <button id="saveBtn" type="button">Save &amp; Reconnect</button>
    <button id="testBtn" class="sec" type="button">Test Server</button>
    <div id="status" class="msg"></div>
  </div>
  <script src="options.js"></script>
</body>
</html>
`
  );

  zip.file(
    'options.js',
    `async function loadOptions() {
  try {
    if (!chrome?.runtime?.id) return;
    const store = await chrome.storage.local.get(['relayBaseUrl', 'pairingCode']);
    const cfg = await fetch(chrome.runtime.getURL('presets/bridge.json')).then((r) => r.json()).catch(() => ({}));
    document.getElementById('relayUrl').value = store.relayBaseUrl || cfg.relayBaseUrl || '';
    document.getElementById('pairingCode').value = store.pairingCode || cfg.defaultPairingCode || '';
  } catch (_e) {}
}

document.getElementById('saveBtn').addEventListener('click', async () => {
  try {
    if (!chrome?.runtime?.id) {
      document.getElementById('status').textContent = 'Extension reloaded — please refresh this page.';
      return;
    }
    const relayBaseUrl = document.getElementById('relayUrl').value.trim().replace(/\\/+$/, '');
    const pairingCode = document.getElementById('pairingCode').value.trim().toUpperCase();
    await chrome.storage.local.set({ relayBaseUrl, pairingCode, lastOtpTs: 0, lastOtpId: '' });
    chrome.runtime.sendMessage({ type: 'SET_PAIRING_CODE', pairingCode }, () => {
      void chrome.runtime.lastError;
      document.getElementById('status').textContent = 'Settings saved and OTP sync restarted.';
    });
  } catch (_e) {
    document.getElementById('status').textContent = 'Could not save settings. Please refresh and retry.';
  }
});

document.getElementById('testBtn').addEventListener('click', () => {
  try {
    if (!chrome?.runtime?.id) {
      document.getElementById('status').textContent = 'Extension reloaded — please refresh this page.';
      return;
    }
    const relayBaseUrl = document.getElementById('relayUrl').value.trim().replace(/\\/+$/, '');
    document.getElementById('status').textContent = 'Testing connection...';
    chrome.runtime.sendMessage({ type: 'TEST_RELAY_SERVER', relayBaseUrl }, (res) => {
      if (chrome.runtime.lastError || !res?.ok) {
        document.getElementById('status').textContent =
          'Connection failed: ' + (res?.error || chrome.runtime.lastError?.message || 'Check URL');
        return;
      }
      document.getElementById('status').textContent = 'Connected: ' + (res.service || 'OTP Relay Online');
    });
  } catch (_e) {
    document.getElementById('status').textContent = 'Connection check failed. Please refresh and retry.';
  }
});

loadOptions();
`
  );

  zip.file('README.md', getExtensionReadmeMd());

  const blob = await zip.generateAsync({type: 'blob'});
  triggerDownload(blob, `Slot-Master-Pro-${EXT_VERSION}-Chrome-Extension.zip`);
}

export function getExtensionBackgroundJs(relayOrigin: string): string {
  return `const DEFAULT_RELAY_BASE_URL = '${relayOrigin}';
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
    const cleanTitle = String(title || '${EXT_BRAND}');
    const cleanMsg = String(message || '');
    const sig = \`\${cleanTitle}|\${cleanMsg}\`;
    const now = Date.now();
    if (sig === lastNotifSig && now - lastNotifAt < 15000) return;
    lastNotifSig = sig;
    lastNotifAt = now;

    const idToUse = notifId ? String(notifId) : \`smp-\${now}\`;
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
    const relayBase = (cfg.relayBaseUrl || DEFAULT_RELAY_BASE_URL).replace(/\\/+$/, '');
    const candidates = [];
    const pushBase = (u) => {
      const c = String(u || '').trim().replace(/\\/+$/, '');
      if (c && /^https?:\\/\\//i.test(c) && !candidates.includes(c)) candidates.push(c);
    };
    if (preferredOrigin) pushBase(preferredOrigin);
    if (relayBase.includes('ais-pre-')) pushBase(relayBase.replace('ais-pre-', 'ais-dev-'));
    pushBase(relayBase);
    if (relayBase.includes('ais-dev-')) pushBase(relayBase.replace('ais-dev-', 'ais-pre-'));

    let bestData = null;
    for (const base of candidates) {
      try {
        const resp = await fetch(\`\${base}/api/extension/live-rules?t=\${Date.now()}\`, {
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
          const baseName = fname.split(/[\\\\/]/).pop() || '';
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
          const refId = \`IVAC-\${Date.now().toString(36).toUpperCase()}\`;
          const slipEvt = {
            id: \`dl-slip-\${delta.id}-\${Date.now()}\`,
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
            slipFileName: baseName || \`IVAC-Payment-Slip-\${refId}.pdf\`,
            autoDownloaded: true,
            ts: Date.now(),
          };
          await chrome.storage.local.set({ livePaymentSlipEvent: slipEvt }).catch(() => {});
          updateBadge('paid');
          await appendBgLog(\`Payment slip downloaded from server: \${baseName}\`);
        } catch (_e2) {}
      });
    });
  }
} catch (_e) {}

async function appendBgLog(msg) {
  try {
    const line = \`[\${new Date().toLocaleTimeString()}] \${msg}\`;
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
  let relayBaseUrl = (store.relayBaseUrl || '').replace(/\\/+$/, '');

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
        relayBaseUrl = String(cfg.relayBaseUrl).trim().replace(/\\/+$/, '');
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
        const ver = chrome.runtime.getManifest?.()?.version || '${EXT_VERSION}';
        const vName = chrome.runtime.getManifest?.()?.version_name || ver;
        await chrome.storage.local.remove(['liveAutomationRules', 'liveRulesVersion']).catch(() => {});
        await syncLiveAutomationRules();
        await appendBgLog(\`Extension updated in-place to \${vName} (all profiles & slips preserved).\`);
        await safeNotify(
          \`Slot Master Pro v\${ver} Updated!\`,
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
  const d = String(raw || '').replace(/\\D/g, '');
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
              const t = String(b.innerText || b.textContent || b.value || b.getAttribute('aria-label') || '').replace(/\\s+/g, ' ').trim().toLowerCase();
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
    const resp = await fetch(\`https://api.telegram.org/bot\${encodeURIComponent(tgCfg.botToken)}/sendMessage\`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: tgCfg.chatId, text }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok) {
      return { ok: false, error: data.description || \`HTTP \${resp.status}\` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'Network error' };
  }
}

async function testRelayServer(urlOverride) {
  const cfg = await getRelayConfig();
  const base = (urlOverride || cfg.relayBaseUrl || DEFAULT_RELAY_BASE_URL).replace(/\\/+$/, '');
  try {
    const resp = await fetch(\`\${base}/api/otp/health\`, {
      cache: 'no-store',
      credentials: 'include',
      redirect: 'manual',
    });
    const isAuthRedirect = resp.type === 'opaqueredirect' || (resp.status >= 300 && resp.status < 400);
    const ct = isAuthRedirect ? '' : (resp.headers.get('content-type') || '').toLowerCase();
    if (isAuthRedirect || !resp.ok || !ct.includes('application/json')) {
      const errMsg = isAuthRedirect || resp.status === 401 || resp.status === 403 || ct.includes('text/html')
        ? 'Auth required — open Web Portal once to refresh session'
        : \`HTTP \${resp.status}\`;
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
  const clean = String(preferredBase || DEFAULT_RELAY_BASE_URL).trim().replace(/\\/+$/, '');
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
  const preferredBase = (relayBaseUrlOverride || cfg.relayBaseUrl || DEFAULT_RELAY_BASE_URL).replace(/\\/+$/, '');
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
      const resp = await fetch(\`\${cand}/api/otp/diagnostic?pairingCode=\${encodeURIComponent(targetCode)}\`, {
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
          : \`Relay HTTP \${resp.status}\`;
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
      const resp2 = await fetch(\`\${activeBase}/api/otp/diagnostic?pairingCode=\${encodeURIComponent(targetCode)}\`, {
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
  const preferredBase = (msg?.relayBaseUrl || cfg.relayBaseUrl || DEFAULT_RELAY_BASE_URL).replace(/\\/+$/, '');
  const targetCode = normalizeBgPairingCode(msg?.pairingCode || cfg.pairingCode || '');
  const otpCode = String(msg?.otpCode || '').trim() || String(Math.floor(100000 + Math.random() * 899999));
  const simPhone = String(msg?.simPhone || '').replace(/[^\\d+]/g, '').slice(0, 20);
  if (!targetCode) {
    return { ok: false, error: 'Valid pairing code is required.' };
  }

  const candidates = getRelayBaseCandidates(preferredBase);
  let lastError = 'Network error';
  for (const cand of candidates) {
    try {
      const resp = await fetch(\`\${cand}/api/otp/push\`, {
        method: 'POST',
        credentials: 'include',
        redirect: 'manual',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pairingCode: targetCode,
          sender: 'SMS-CHECK',
          message: \`Slot Master SMS-to-Extension live check OTP is \${otpCode}.\`,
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
          : \`HTTP \${resp.status}\`;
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
  return cleaned.length === 6 ? \`\${cleaned.slice(0, 3)}-\${cleaned.slice(3)}\` : cleaned;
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
          ? String(codeProfiles[0]?.simPhone || codeProfiles[0]?.phone || '').replace(/\\D/g, '')
          : '';
      const expectedParam =
        expectedPhoneDigits.length >= 10
          ? \`&expectedPhone=\${encodeURIComponent(expectedPhoneDigits.slice(-11))}\`
          : '';
      const url = \`\${cfg.relayBaseUrl}/api/otp/latest?pairingCode=\${encodeURIComponent(code)}&since=0\${expectedParam}\`;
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
          : \`Relay HTTP \${resp.status}\`;
        continue;
      }

      const data = await resp.json();
      anySuccess = true;
      const serverNow = Number(data?.serverTime || Date.now());

      if (data.ok && Array.isArray(data.messages) && data.messages.length > 0) {
        for (const candidate of data.messages) {
          if (!candidate || !candidate.otpCode) continue;
          const candId = String(candidate.id || \`otp-\${candidate.otpCode}-\${candidate.receivedAt || 0}\`);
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
          \`Blocked OTP \${latest.otpCode} (\${matchRes.reason}) — SIM \${String(latest.simPhone || 'none').slice(-11)} did not uniquely match any profile.\`
        );
        continue;
      }

      const matchedProfile = matchRes.profile;
      const targetProfileId = String(matchedProfile.id || '');
      const targetPhoneDigits = String(matchedProfile.simPhone || matchedProfile.phone || '').replace(/\\D/g, '');
      const targetWalletDigits = String(matchedProfile.paymentWalletNumber || matchedProfile.simPhone || '').replace(/\\D/g, '');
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
          \`OTP \${otpRecord.otpCode} → \${otpRecord.targetProfileLabel} (\${otpRecord.simPhone || otpRecord.sender})\`,
          2,
          'smp-otp-notif',
          4000
        );
        await appendBgLog(\`OTP \${otpRecord.otpCode} strictly routed to \${otpRecord.targetProfileLabel} (\${matchRes.reason}).\`);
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
          \`OTP \${otpRecord.otpCode} → \${otpRecord.targetProfileLabel} (Manual mode)\`,
          1,
          'smp-otp-notif',
          4000
        );
        await appendBgLog(\`OTP \${otpRecord.otpCode} routed to \${otpRecord.targetProfileLabel} (Manual OTP mode).\`);
      }

      if (latest.id) {
        fetch(\`\${cfg.relayBaseUrl}/api/otp/ack\`, {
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
  return /bkash|nagad|rocket|sslcommerz|shurjopay|checkout|\\/payment|\\/pay\\b|gateway/.test(u);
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
  const candidate = /^https?:\\/\\//i.test(trimmed) ? trimmed : 'https://' + trimmed;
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
  const sig = \`\${safeUrl}|\${reasonKey}\`;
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
          chrome.notifications?.create(\`preDropSession_\${now}\`, {
            type: 'basic',
            iconUrl: 'icons/icon128.png',
            title: 'Pre-12:00 Session Expired',
            message: \`Profile \${pId} needs re-login before the 12:00 PM BST slot drop!\`,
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
            reasonEn: pLoadSec >= 12 ? \`Payment loading (\${pLoadSec}s)\` : 'Payment page stuck',
            reasonBn: pLoadSec >= 12 ? \`পেমেন্ট লোডিং (\${pLoadSec}s)\` : 'পেমেন্ট পেজ আটকে আছে',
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
        const candidate = /^https?:\\/\\//i.test(trimmed) ? trimmed : 'https://' + trimmed;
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
        const key = \`\${c.domain || ''}|\${c.path || '/'}|\${c.name || ''}\`;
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
      const header = deduped.map((c) => \`\${c.name}=\${c.value}\`).join('; ');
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
      const candidate = /^https?:\\/\\//i.test(trimmed) ? trimmed : 'https://' + trimmed;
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
          const key = \`\${c.domain || targetParsed.hostname}|\${c.path || '/'}|\${c.name}\`;
          if (seen.has(key)) continue;
          seen.add(key);
          try {
            const cookieDomain = String(c.domain || targetParsed.hostname).replace(/^\\./, '');
            const scheme = c.secure === false ? 'http' : 'https';
            const cookieUrl = \`\${scheme}://\${cookieDomain}\${c.path || '/'}\`;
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
      await appendBgLog(\`Opened \${safeUrl} in new tab with \${restoredCookies} session cookie(s) injected.\`);
      return { ok: true, tabId: (tab && tab.id) || 0, restoredCookies, url: safeUrl };
    }, sendResponse);
  }

  if (msg.type === 'GET_ACTIVE_LIVE_TAB_URL') {
    return runMessageAsync(async () => {
      try {
        const tabs = await chrome.tabs.query({});
        const httpTabs = (tabs || []).filter((t) => t && typeof t.url === 'string' && /^https?:\\/\\//i.test(t.url));
        const payRe = /pay|payment|checkout|gateway|bkash|nagad|sslcommerz|shurjopay|upay|rocket/i;
        const ivacRe = /ivacbd\\.com/i;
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

      await appendBgLog(\`Multi-Tab Sign-In HIT dispatched across \${results.length} live IVAC tab(s) simultaneously.\`);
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
      if (msg.relayBaseUrl) updates.relayBaseUrl = String(msg.relayBaseUrl).trim().replace(/\\/+$/, '');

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
      const nextUrl = String(msg.relayBaseUrl || '').trim().replace(/\\/+$/, '');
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
              id: \`\${source}-\${cleanOtp}-\${ts}\`,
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
          : \`Resend OTP skipped: \${res?.reason || res?.error || 'button not active yet'}\`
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
      const dateUrlRe = /time-slot|appointment[-_]?date|select[-_]?date|booking[-_]?date|schedule|\bslots?\b/i;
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
        id: \`step-\${ts}-\${Math.random().toString(36).slice(2, 6)}\`,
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
            ? \`HTTP \${msg.errorCode} error\`
            : normalizedStage === 'captcha'
            ? 'Captcha waiting'
            : normalizedStage === 'payment'
            ? 'Payment Page'
            : 'Error / Recovery page';
          const autoBn = msg.errorCode
            ? \`HTTP \${msg.errorCode} এরর\`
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
        id: \`cap-\${tabId}-\${Date.now()}\`,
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
      await appendBgLog(\`CAPTCHA alert on \${alertObj.profileLabel || 'IVAC tab'} — paused until solved.\`);
      return { ok: true };
    }, sendResponse);
  }

  if (msg.type === 'CAPTCHA_CLEARED') {
    return runMessageAsync(async () => {
      const tabId = sender?.tab?.id || 0;
      await chrome.storage.local
        .set({
          liveCaptchaAlert: {
            id: \`cap-clr-\${tabId}-\${Date.now()}\`,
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
        id: \`logout-\${Date.now()}\`,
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
      await appendBgLog(\`Session logout warning on \${alertObj.profileLabel || 'IVAC tab'} — re-sign-in needed.\`);
      return { ok: true };
    }, sendResponse);
  }

  if (msg.type === 'CLEAR_SESSION_LOGOUT_ALERT') {
    return runMessageAsync(async () => {
      await chrome.storage.local
        .set({
          liveSessionLogoutAlert: {
            id: \`logout-clr-\${Date.now()}\`,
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
          '${EXT_BRAND} — Test notification from Chrome Extension!'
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
          const k = \`\${String(c.domain).toLowerCase()}|\${c.path || '/'}|\${c.name}\`;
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
      const domains = Array.from(new Set(finalCookies.map((c) => String(c.domain || '').replace(/^\\./, '')).filter(Boolean))).slice(0, 8);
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
        id: sameRecoveryTarget && prevSnap.id ? prevSnap.id : \`payrec-\${now}-\${Math.random().toString(36).slice(2, 6)}\`,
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
      const cleanDomain = String(c.domain).replace(/^\\./, '');
      const proto = c.secure === false ? 'http' : 'https';
      const url = \`\${proto}://\${cleanDomain}\${c.path || '/'}\`;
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
              slotKey: \`\${String(snap.date || new Date(now).toISOString().slice(0, 10)).split('(')[0].trim().toUpperCase()}|PAY\`,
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
        \`PAYMENT RECOVERY #\${nextRetry}: Restored \${cookieRes.restored}/\${cookieRes.total} session cookie(s) and retried locked payment page (\${errCode}).\`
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
      const header = vault.filter((c) => c && c.name).map((c) => \`\${c.name}=\${c.value}\`).join('; ');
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
      const m = /(\\d{1,2}):(\\d{2})\\s*(am|pm)?/i.exec(slotStr);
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
      const slotKey = \`\${cleanDateKey}|\${slotMins}\`;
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
      const slotInfo = openSlots.length > 0 ? \` · Slots (\${openSlots.length}): \${openSlots.slice(0, 4).join(', ')}\` : '';
      const dateListInfo = openDates.length > 0 ? \` · Open dates: \${openDates.slice(0, 4).join(', ')}\` : '';
      const missionInfo = missionLabel ? \`\${missionLabel} · \` : '';
      // Keep global runner hot while attempting to lock the slot (do NOT prematurely pause ivacState before payment confirmation!)
      const rawClaims = s.slotLockClaims && typeof s.slotLockClaims === 'object' ? s.slotLockClaims : {};
      const nextClaims = {};
      for (const [k, v] of Object.entries(rawClaims)) {
        if (v && Number(v.expiresAt) > ts) nextClaims[k] = v;
      }
      const dateOnly = String(msg.date || '').split('(')[0].trim();
      const dateKey = dateOnly.toUpperCase();
      const foundProfileId = String(msg.profileId || s.activeProfile?.id || '');
      const claimKey = \`\${dateKey}|ANY\`;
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
        stageLabel: \`Locking Slot: \${msg.date || 'Available'}\`,
        slotLockClaims: nextClaims,
        liveSlotFoundEvent: {
          id: \`slot-\${ts}-\${Math.random().toString(36).slice(2, 6)}\`,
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
        \`\${missionInfo}Date \${msg.date || 'available'} selected\${slotInfo}\${dateListInfo}. Advancing straight to payment.\`,
        2
      );
      await appendBgLog(\`SLOT LOCK ATTEMPT: \${missionInfo}\${msg.date || 'Available'}\${slotInfo}\${dateListInfo} — advancing immediately to payment!\`);
      if (s.telegramConfig?.enabled) {
        await sendTelegramAlert(
          s.telegramConfig,
          \`[SLOT LOCKING] ${EXT_BRAND}\\nProfile: \${s.activeProfile?.label || 'Active'}\${missionLabel ? '\\nCenter: ' + missionLabel : ''}\\nDate: \${msg.date || 'Available'}\${openSlots.length > 0 ? '\\nOpen Slots (' + openSlots.length + '): ' + openSlots.join(', ') : ''}\${openDates.length > 0 ? '\\nAvailable Dates: ' + openDates.join(', ') : ''}\`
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
          .map((d) => (dateSlotCounts[d] ? \`\${d} (\${dateSlotCounts[d]})\` : d))
          .join(', ');
        const extraDates = nextStatus.availableDates.length > 5 ? \` +\${nextStatus.availableDates.length - 5}\` : '';
        const slotText = nextStatus.availableSlots.length > 0
          ? \` · Open Slots (\${nextStatus.availableSlots.length}): \${nextStatus.availableSlots.slice(0, 4).join(', ')}\`
          : '';
        const centerPrefix = nextStatus.missionLabel ? \`\${nextStatus.missionLabel} · \` : '';
        await safeNotify(
          'Live Date Server OPEN!',
          \`\${centerPrefix}\${nextStatus.availableDates.length} date(s) open: \${dateText}\${extraDates}\${slotText}\`,
          2
        );
        await appendBgLog(\`LIVE DATE SERVER OPEN · \${centerPrefix}\${nextStatus.availableDates.length} dates (\${openSlotCount} slots): \${dateText}\${extraDates}\${slotText}\`);
        if (prevStore.telegramConfig?.enabled) {
          const tgDates = nextStatus.availableDates
            .map((d) => (dateSlotCounts[d] ? \`\${d} (\${dateSlotCounts[d]} slots)\` : d))
            .join(', ');
          await sendTelegramAlert(
            prevStore.telegramConfig,
            \`[DATE OPEN] ${EXT_BRAND}\${nextStatus.missionLabel ? '\\nCenter: ' + nextStatus.missionLabel : ''}\\nOpen Dates (\${nextStatus.availableDates.length}): \${tgDates}\${nextStatus.availableSlots.length > 0 ? '\\nOpen Slots (' + nextStatus.availableSlots.length + '): ' + nextStatus.availableSlots.join(', ') : ''}\`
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
                .map((d) => (dateSlotCounts[d] ? \`\${d} (\${dateSlotCounts[d]})\` : d))
                .join(', ');
              const extraDates = nextStatus.availableDates.length > 5 ? \` +\${nextStatus.availableDates.length - 5}\` : '';
              const slotText = nextStatus.availableSlots.length > 0
                ? \` · Open Slots (\${nextStatus.availableSlots.length}): \${nextStatus.availableSlots.slice(0, 4).join(', ')}\`
                : '';
              const centerPrefix = nextStatus.missionLabel ? \`\${nextStatus.missionLabel} · \` : '';
              await safeNotify(
                'Live Date Server OPEN!',
                \`\${centerPrefix}\${nextStatus.availableDates.length} date(s) open: \${dateText}\${extraDates}\${slotText}\`,
                2
              );
              await appendBgLog(\`LIVE DATE SERVER OPEN · \${centerPrefix}\${nextStatus.availableDates.length} dates (\${openSlotCount} slots): \${dateText}\${extraDates}\${slotText}\`);
              if (prevStore.telegramConfig?.enabled) {
                const tgDates = nextStatus.availableDates
                  .map((d) => (dateSlotCounts[d] ? \`\${d} (\${dateSlotCounts[d]} slots)\` : d))
                  .join(', ');
                await sendTelegramAlert(
                  prevStore.telegramConfig,
                  \`[DATE OPEN] ${EXT_BRAND}\${nextStatus.missionLabel ? '\\nCenter: ' + nextStatus.missionLabel : ''}\\nOpen Dates (\${nextStatus.availableDates.length}): \${tgDates}\${nextStatus.availableSlots.length > 0 ? '\\nOpen Slots (' + nextStatus.availableSlots.length + '): ' + nextStatus.availableSlots.join(', ') : ''}\`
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
            ? \`Live IVAC server HTTP \${httpStatus} (\${latencyMs}ms · Cloudflare/Busy). Open & sign in on appointment.ivacbd.com to monitor date release live.\`
            : \`Live IVAC portal reachable (HTTP \${httpStatus}, \${latencyMs}ms). Open & sign in on appointment.ivacbd.com so the extension triggers Date Open Signal the moment dates appear.\`,
          noteBn: isCf
            ? \`লাইভ IVAC সার্ভার HTTP \${httpStatus} (\${latencyMs}ms · Cloudflare/ব্যস্ত)। ডেট ছাড়া মাত্র সিগনাল পেতে ক্রোমে appointment.ivacbd.com লগইন করে খোলা রাখুন।\`
            : \`লাইভ IVAC পোর্টাল অনলাইন (HTTP \${httpStatus}, \${latencyMs}ms)। ডেট ছাড়া মাত্র এক্সটেনশনে ওপেন সিগনাল পেতে appointment.ivacbd.com লগইন করে খোলা রাখুন।\`,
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
          noteEn: \`Could not reach appointment.ivacbd.com (\${err?.message || 'network error'}). No dates open.\`,
          noteBn: \`appointment.ivacbd.com সার্ভারে সংযোগ পাওয়া যায়নি (\${err?.message || 'নেটওয়ার্ক সমস্যা'})। কোনো ডেট ওপেন নেই।\`,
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
      const dedupKey = \`\${tabId}|\${safeUrl.slice(0, 180)}\`;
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
        slotKey: \`\${lockedDate.split('(')[0].trim().toUpperCase()}|PAY\`,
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
        id: \`paylink-\${ts}-\${Math.random().toString(36).slice(2, 6)}\`,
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
        stageLabel: \`Locked → Payment (\${provider})\`,
      }).catch(() => {});

      // Pre-populate the Stuck Page URL box with the live payment URL so it's ready immediately if payment freezes
      await recordAutoStuckPageUrlBg(safeUrl, 'payment_page', {
        tabId,
        profileId: String(msg.profileId || prof.id || ''),
        profileLabel,
        reasonEn: \`Payment (\${provider})\`,
        reasonBn: \`পেমেন্ট (\${provider})\`,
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

      const notifId = \`smp-paylink-\${ts}\`;
      notifActionTargets.set(notifId, { tabId, url: safeUrl });
      try {
        const ns = await chrome.storage.local.get(['notifEnabled']);
        if (ns.notifEnabled !== false) {
          chrome.notifications.create(
            notifId,
            {
              type: 'basic',
              iconUrl: chrome.runtime.getURL('icons/icon-128.png'),
              title: \`🔒 Slot Locked — Complete Payment (\${provider})!\`,
              message: \`\${applicantName}\${bgdrNo ? ' (' + bgdrNo + ')' : ''} — Payment tab brought forward. Finish before hold expires!\`,
              priority: 2,
              requireInteraction: true,
              silent: false,
            },
            () => { void chrome.runtime.lastError; }
          );
        }
      } catch (_e) {}

      await appendBgLog(\`SLOT LOCKED → PAYMENT (\${provider}): \${applicantName} — \${safeUrl.slice(0, 90)}\`);
      if (s.telegramConfig?.enabled) {
        await sendTelegramAlert(
          s.telegramConfig,
          \`[SLOT LOCKED — PAY NOW] Slot Master Pro\\nApplicant: \${applicantName}\\nGateway: \${provider}\\nLink: \${safeUrl}\`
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
            id: \`paylink-clr-\${Date.now()}\`,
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
        id: \`payfail-\${tabId}-\${now}\`,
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
        reasonEn: \`Payment \${reason} (\${provider})\`,
        reasonBn: \`পেমেন্ট সমস্যা (\${provider})\`,
      });
      try {
        chrome.action.setBadgeText({ text: autoRetrying ? 'RTY' : 'ERR' });
        chrome.action.setBadgeBackgroundColor({ color: '#e11d48' });
      } catch (_e) {}
      const retryNote = autoRetrying ? \` [Auto-Retry \${retryAttempt}/\${maxRetries}]\` : '';
      await appendBgLog(
        \`PAYMENT \${reason.toUpperCase()} (\${provider}) on \${profileLabel || 'tab #' + tabId}: \${alertObj.message}\${retryNote}\`
      );
      await safeNotify(
        \`Payment \${reason === 'timeout' ? 'Timed Out' : 'Failed'} (\${provider})\`,
        \`\${profileLabel || 'IVAC Tab'} — \${alertObj.message}\${autoRetrying ? \` · Auto-retrying (\${retryAttempt}/\${maxRetries})...\` : '. Open tab or retry payment now.'}\`,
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
            id: \`payfail-clr-\${Date.now()}\`,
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
      const refId = String(msg.refId || \`IVAC-\${Date.now().toString(36).toUpperCase()}\`).slice(0, 64);
      const safeSlipUrl = isSafeHttpsUrlBg(msg.slipUrl || '');
      const rawDataUrl = typeof msg.slipDataUrl === 'string' ? msg.slipDataUrl : '';
      const validDataUrl =
        /^data:(application\\/pdf|image\\/(?:png|jpeg|jpg|webp));base64,[A-Za-z0-9+/=\\s]+$/i.test(rawDataUrl) &&
        rawDataUrl.length <= 4800000
          ? rawDataUrl
          : '';
      const dedupKey = \`\${refId}|\${safeSlipUrl.slice(0, 120)}\`;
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
          \`IVAC-Payment-Slip-\${safeSlug}.\${ext}\`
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
        id: \`slip-\${Date.now()}-\${Math.random().toString(36).slice(2, 6)}\`,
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
        \`\${applicantName} (\${refId}) — Slip downloaded & ready on Profile (Download / Print / Share).\`,
        2,
        \`smp-slip-\${Date.now()}\`,
        9000
      );
      await appendBgLog(\`PAYMENT COMPLETED & SLIP CAPTURED: \${applicantName} (\${refId})\${autoDownloaded ? ' [Auto-Downloaded]' : ''}\`);
      if (s.telegramConfig?.enabled) {
        await sendTelegramAlert(
          s.telegramConfig,
          \`[PAYMENT CONFIRMED] Slot Master Pro\\nApplicant: \${applicantName}\\nRef ID: \${refId}\\nDate: \${slipEvt.date}\\nSlip Auto-Downloaded: \${autoDownloaded ? 'Yes' : 'Ready in Profile'}\`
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
        id: \`idblock-\${ts}-\${Math.random().toString(36).slice(2, 6)}\`,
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
        \`Identity Mismatch BLOCKED (\${alertObj.profileLabel}): \${alertObj.mismatches.join(' | ') || 'Passport/DOB mismatch'}\`
      );
      return { ok: true, alert: alertObj };
    }, sendResponse);
  }

  if (msg.type === 'CLEAR_LIVE_IDENTITY_MISMATCH') {
    return runMessageAsync(async () => {
      await chrome.storage.local.set({
        liveIdentityMismatchAlert: {
          id: \`idclear-\${Date.now()}\`,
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
        return id === 'demo-sandbox' || id.startsWith('demo-') || email.endsWith('@demo.local') || /demo\\s*test\\s*profile|demo\\s*sandbox/.test(lbl);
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
          \`Live Auto-Failover skipped for \${fromLabel}: no verified standby profile (\${skippedForIdentityCount} blocked for Passport/DOB mismatch).\`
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
        id: \`live-rot-\${now}-\${Math.random().toString(36).slice(2, 6)}\`,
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
        \`Live Auto-Failover (\${safeReason}): \${fromLabel} → \${evt.toLabel} (\${detailEn})\`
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
      await appendBgLog(\`Mapped custom button selector for step "\${stepKey}": \${selector}\`);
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
      await appendBgLog(\`Direct extension update activated (\${updatedId}) — new features live on open IVAC tabs.\`);
    }
  } catch (_e) {}
})();
`;
}

export function getExtensionContentJs(): string {
  return `// ${EXT_BRAND} Live Auto-Fill, Auto-Login, Auto-OTP & Multi-Step Content Script
// Runs STRICTLY on appointment.ivacbd.com + official IVAC/BD payment gateways ONLY
(function () {
  const hostLower = String(location.hostname || '').toLowerCase();
  const isAllowedAppointmentHost = hostLower === 'appointment.ivacbd.com';
  const PAYMENT_GATEWAY_HOSTS = [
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
  const isAllowedPaymentHost = PAYMENT_GATEWAY_HOSTS.some(
    (d) => hostLower === d || hostLower.endsWith('.' + d)
  );
  if (!isAllowedAppointmentHost && !isAllowedPaymentHost) return;

  if (window.__SLOT_MASTER_PRO_LOADED__) {
    try {
      if (typeof window.__SLOT_MASTER_PRO_IS_ALIVE__ === 'function' && window.__SLOT_MASTER_PRO_IS_ALIVE__()) {
        return;
      }
    } catch (_e) {}
    try {
      if (typeof window.__SLOT_MASTER_PRO_CLEANUP__ === 'function') {
        window.__SLOT_MASTER_PRO_CLEANUP__();
      }
    } catch (_e) {}
    try {
      document.getElementById('slot-master-pro-hud')?.remove();
      document.getElementById('slot-master-pro-login-bar')?.remove();
      document.getElementById('smp-phone-guard-toast')?.remove();
    } catch (_e) {}
  }
  window.__SLOT_MASTER_PRO_LOADED__ = true;

  const isTopFrame = window === window.top;
  const isIvacSite = isAllowedAppointmentHost;
  const isPaymentGatewaySite = isAllowedPaymentHost;

  let contextAlive = true;
  let paymentWalletFilled = false;
  let paymentHudMounted = false;
  let paymentCountdownStartedAt = 0;
  let paymentCountdownTimer = null;
  let sessionLogoutNotifiedAt = 0;
  let appEnabled = true;
  let showFloatingHud = true;
  let autoFillOnLoad = true;
  let autoAdvanceSteps = true;
  let turboMode = false;
  let antiBlockStaggerMs = 450;
  let slotLockConfig = { enabled: true, preferredTimeWindow: 'earliest', collisionGuard: true, autoFocusPaymentTab: true, preserveSessionCookieOnLock: true, autoRetryPaymentLoad: true, paymentAutoRetryMax: 3, paymentAutoRetryDelaySec: 3, holdDurationSec: 300 };
  let slotLockClaimsCache = {};
  let currentState = 'idle';
  let activeProfile = null;
  let cachedProfiles = [];
  let cachedProfilePdfs = null;
  let cachedProfilePdfsMap = {};
  let attachedPdfKeys = new Set();
  let lastPdfAttachedAt = 0;
  let lastModalDismissAt = 0;
  let lastConfirmModalAt = 0;
  let lastDateConfirmModalClickAt = 0;
  let lastDateConfirmModalKey = '';
  let confirmModalRetryCount = 0;
  let mainWorldActionSeq = 0;
  let lastConfirmDetailsClickAt = 0;
  let autoSignInAttemptedAt = 0;
  let autoSignInClickCount = 0;
  let lastWebfileRetryAt = 0;
  let webfileRetryCount = 0;
  let lastSelectedSlotSig = '';
  let lastCalendarNavAt = 0;
  let calendarNavCount = 0;
  let calendarNavDirection = 'next';
  let exhaustedDates = new Map();
  let exhaustedDateHits = new Map();
  let latestDateSlotCountsMap = {};
  let lastBlockedOtpNotice = { at: 0, text: '' };
  let activeHuntedDateIso = '';

  function getBstDropWindowPhase() {
    const bst = new Date(Date.now() + 6 * 60 * 60 * 1000);
    const sec = bst.getUTCHours() * 3600 + bst.getUTCMinutes() * 60 + bst.getUTCSeconds();
    if (sec >= 11 * 3600 + 59 * 60 + 30 && sec <= 12 * 3600 + 20 * 60) return 'golden_rush';
    if (sec > 12 * 3600 + 20 * 60 && sec <= 14 * 3600 + 30 * 60) return 'open_window';
    if (sec >= 11 * 3600 + 50 * 60 && sec < 11 * 3600 + 59 * 60 + 30) return 'pre_drop_warmup';
    return 'outside';
  }
  let activeHuntedDateClickedAt = 0;
  let activeDateContinueClickedAt = 0;
  let activeDateContinueClickCount = 0;
  let activeDateToastBaseline = '';
  let activeDateCycleCount = 0;
  let consecutiveEmptyDateCycles = 0;
  let lastDateHuntStepAt = 0;
  let lastOtpWakePingAt = 0;
  let lastNoPdfHintAt = 0;
  let identityMismatchOverrideSig = '';
  let lastIdentityMismatchReportedSig = '';
  let activeIdentityMismatchState = null;
  let lastLiveFailoverRequestAt = 0;
  let captchaPaused = false;
  let captchaSoundMuted = false;
  let masterSoundEnabled = true;

  function normalizePassportLive(raw) {
    return String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  function isValidPassportLive(code) {
    if (!/^[A-Z0-9]{6,15}$/.test(code)) return false;
    if (!/\\d/.test(code)) return false;
    if (/^([A-Z0-9])\\1{5,}$/.test(code)) return false;
    if (['000000', '0000000', '00000000', '123456', '1234567', '12345678', 'SAMPLE', 'TEST123', 'TEST1234'].includes(code)) {
      return false;
    }
    return true;
  }

  function normalizeIsoDateLive(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    let y = 0, m = 0, d = 0;
    let match = /^(\\d{4})[\\/\\-.](\\d{1,2})[\\/\\-.](\\d{1,2})$/.exec(s);
    if (match) {
      y = Number(match[1]); m = Number(match[2]); d = Number(match[3]);
    } else {
      match = /^(\\d{1,2})[\\/\\-.](\\d{1,2})[\\/\\-.](\\d{4})$/.exec(s);
      if (match) {
        d = Number(match[1]); m = Number(match[2]); y = Number(match[3]);
      } else {
        const months = {
          jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
          may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8,
          sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
        };
        const m1 = /^(\\d{1,2})[\\s\\-,]+([A-Za-z]{3,9})[\\s\\-,]+(\\d{4})$/.exec(s);
        const m2 = /^([A-Za-z]{3,9})[\\s\\-,]+(\\d{1,2})[\\s\\-,]+(\\d{4})$/.exec(s);
        if (m1 && months[m1[2].toLowerCase()]) {
          d = Number(m1[1]); m = months[m1[2].toLowerCase()]; y = Number(m1[3]);
        } else if (m2 && months[m2[1].toLowerCase()]) {
          m = months[m2[1].toLowerCase()]; d = Number(m2[2]); y = Number(m2[3]);
        } else {
          return '';
        }
      }
    }
    if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return '';
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return '';
    return \`\${String(y).padStart(4, '0')}-\${String(m).padStart(2, '0')}-\${String(d).padStart(2, '0')}\`;
  }

  function requestLiveAutoFailover(prof, reason, detailEn, detailBn, forceManual) {
    if (!prof || isDemoAccountProfile(prof) || !isContextValid()) return false;
    if (!forceManual && prof.autoFailoverOnBlock === false) return false;
    const now = Date.now();
    if (!forceManual && now - lastLiveFailoverRequestAt < 15000) return false;
    lastLiveFailoverRequestAt = now;
    try {
      chrome.runtime.sendMessage(
        {
          type: 'REQUEST_LIVE_AUTO_FAILOVER',
          profileId: prof.id || '',
          profileLabel: prof.label || prof.applicantName || '',
          reason: reason || 'tab_error',
          detailEn: detailEn || 'Auto-failover triggered on live IVAC tab',
          detailBn: detailBn || 'লাইভ IVAC ট্যাবে অটো-ফেইলওভার চালু হয়েছে',
          url: location.href,
        },
        (resp) => {
          void chrome.runtime.lastError;
          if (resp && resp.ok && resp.switched && resp.candidate) {
            const nextProf = resp.candidate;
            activeProfile = nextProf;
            upsertCachedProfile(nextProf);
            exhaustedDates.clear();
            exhaustedDateHits.clear();
            activeDateCycleCount = 0;
            consecutiveEmptyDateCycles = 0;
            activeHuntedDateIso = '';
            identityMismatchOverrideSig = '';
            activeIdentityMismatchState = null;
            attachedPdfKeys.clear();
            webfileRetryCount = 0;
            flashHud(\`FAILOVER → \${String(nextProf.label || 'STANDBY').slice(0, 14)}\`);
            setHudHint(\`Auto-Failover switched to \${nextProf.label || nextProf.applicantName || 'standby profile'}\`);
            updateHud();
            setTimeout(() => runAutoAssistPass(true).catch(() => {}), 260);
          } else if (forceManual) {
            const skipped = Number(resp?.skippedForIdentityCount || 0);
            flashHud('NO STANDBY');
            setHudHint(
              skipped > 0
                ? \`No verified standby profile (\${skipped} blocked for Passport/DOB mismatch)\`
                : 'No standby profile available for failover'
            );
          }
        }
      );
      return true;
    } catch (_e) {
      return false;
    }
  }

  function scanLiveDomIdentityValues() {
    const result = { passports: [], dobs: [] };
    if (!isIvacSite || !isTopFrame || isSignInScreen()) return result;
    const seenPass = new Set();
    const seenDob = new Set();
    try {
      // 1. Check visible Passport / DOB form inputs that already contain a non-empty value
      const inputs = queryAllDeep('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="submit"]):not([type="button"])').filter(
        (el) => isVisible(el) && !el.closest?.('#slot-master-pro-hud') && !el.closest?.('#slot-master-pro-login-bar')
      );
      for (const el of inputs) {
        const val = String(el.value || '').trim();
        if (!val) continue;
        const ctx = getFieldContext(el);
        if (ctx.includes('passport') && !ctx.includes('issue') && !ctx.includes('expir')) {
          const normP = normalizePassportLive(val);
          if (isValidPassportLive(normP) && !seenPass.has(normP)) {
            seenPass.add(normP);
            result.passports.push(normP);
          }
        } else if (ctx.includes('birth') || /\\bdob\\b/.test(ctx)) {
          const normD = normalizeIsoDateLive(val);
          if (normD && !seenDob.has(normD)) {
            seenDob.add(normD);
            result.dobs.push(normD);
          }
        }
      }

      // 2. Check post-upload confirmation / applicant review text ("Please confirm your details", summary rows)
      const bodyText = String(document.body?.innerText || '').slice(0, 12000);
      if (/confirm your details|applicant details|passport\\s*(no|number|#)|date of birth|\\bdob\\b/i.test(bodyText)) {
        const passRe = /passport(?:\\s*(?:no\\.?|number|#))?\\s*[:\\-#]?\\s*([A-Z]{1,3}[0-9]{6,9}|[A-Z0-9]{7,12})/gi;
        let pm;
        while ((pm = passRe.exec(bodyText)) !== null) {
          const normP = normalizePassportLive(pm[1]);
          if (isValidPassportLive(normP) && !seenPass.has(normP)) {
            seenPass.add(normP);
            result.passports.push(normP);
          }
        }
        const dobRe = /(?:date\\s*of\\s*birth|\\bdob\\b|birth\\s*date)\\s*[:\\-#]?\\s*(\\d{4}[\\/\\-.]\\d{1,2}[\\/\\-.]\\d{1,2}|\\d{1,2}[\\/\\-.]\\d{1,2}[\\/\\-.]\\d{4}|\\d{1,2}[\\s\\-,]+[A-Za-z]{3,9}[\\s\\-,]+\\d{4}|[A-Za-z]{3,9}[\\s\\-,]+\\d{1,2}[\\s\\-,]+\\d{4})/gi;
        let dm;
        while ((dm = dobRe.exec(bodyText)) !== null) {
          const normD = normalizeIsoDateLive(dm[1]);
          if (normD && !seenDob.has(normD)) {
            seenDob.add(normD);
            result.dobs.push(normD);
          }
        }
      }
    } catch (_e) {}
    return result;
  }

  function checkLivePassportDobMismatch(prof) {
    if (!prof || isDemoAccountProfile(prof) || !isIvacSite || !isTopFrame) {
      activeIdentityMismatchState = null;
      return { blocked: false, mismatches: [] };
    }
    const mismatches = [];
    let source = 'profile_check';
    const expectedPassport = normalizePassportLive(prof.extractedPassportNo || prof.passportNo);
    const expectedDob = normalizeIsoDateLive(prof.extractedDateOfBirth || prof.dateOfBirth);
    const profDob = normalizeIsoDateLive(prof.profileDateOfBirth || prof.dateOfBirth);
    const allowedPassports = new Set(
      [expectedPassport, ...(Array.isArray(prof.additionalPassports) ? prof.additionalPassports : []).map(normalizePassportLive)].filter(Boolean)
    );
    let detectedPassport = '';
    let detectedDob = '';

    // Layer 1: Profile vs PDF pre-upload mismatch blocker
    if (prof.identityMismatchBlocked === true) {
      const reasons = Array.isArray(prof.identityMismatchReasons) && prof.identityMismatchReasons.length > 0
        ? prof.identityMismatchReasons
        : ['Profile Passport / Date of Birth mismatch with uploaded Webfile PDF'];
      for (const r of reasons) {
        if (r && !mismatches.includes(r)) mismatches.push(String(r));
      }
    } else if (profDob && expectedDob && profDob !== expectedDob) {
      mismatches.push(\`Date of Birth mismatch: Profile has \${profDob} vs PDF has \${expectedDob}\`);
    }

    // Layer 2: Live IVAC DOM cross-check on post-login form/review screens
    if (!isSignInScreen() && !isPaymentGatewaySite) {
      const domId = scanLiveDomIdentityValues();
      if (isValidPassportLive(expectedPassport) && domId.passports.length > 0) {
        const foreignPass = domId.passports.find((p) => !allowedPassports.has(p));
        if (foreignPass) {
          source = 'live_dom';
          detectedPassport = foreignPass;
          mismatches.push(\`Live IVAC Passport mismatch: Portal shows \${foreignPass} vs Profile \${expectedPassport}\`);
        }
      }
      if (expectedDob && domId.dobs.length > 0) {
        const foreignDob = domId.dobs.find((d) => d !== expectedDob);
        if (foreignDob) {
          source = 'live_dom';
          detectedDob = foreignDob;
          mismatches.push(\`Live IVAC DOB mismatch: Portal shows \${foreignDob} vs Profile \${expectedDob}\`);
        }
      }
    }

    if (mismatches.length === 0) {
      if (activeIdentityMismatchState) {
        activeIdentityMismatchState = null;
        updateHud();
      }
      return { blocked: false, mismatches: [] };
    }

    const sig = \`\${prof.id || ''}|\${mismatches.join('||')}\`;
    if (identityMismatchOverrideSig && identityMismatchOverrideSig === sig) {
      activeIdentityMismatchState = null;
      return { blocked: false, overridden: true, mismatches };
    }

    activeIdentityMismatchState = {
      sig,
      profileId: prof.id || '',
      profileLabel: prof.label || prof.applicantName || 'IVAC Profile',
      source,
      mismatches,
      expectedPassport,
      detectedPassport,
      expectedDob,
      detectedDob,
    };

    flashHud('ID MISMATCH!');
    setHudHint(\`BLOCKED: \${mismatches[0].slice(0, 72)}\`);
    updateHud();

    if (lastIdentityMismatchReportedSig !== sig) {
      lastIdentityMismatchReportedSig = sig;
      safeSendMessage({
        type: 'LIVE_IDENTITY_MISMATCH_BLOCK',
        profileId: prof.id || '',
        profileLabel: prof.label || prof.applicantName || '',
        source,
        mismatches,
        expectedPassport,
        detectedPassport,
        expectedDob,
        detectedDob,
        url: location.href,
      });
      reportLiveStep(
        'identity_mismatch_blocked',
        \`HARD-BLOCKED auto-submit for \${prof.label || 'profile'}: \${mismatches[0]}\`,
        \`পাসপোর্ট/জন্মতারিখ গরমিল শনাক্ত — \${prof.label || 'প্রোফাইল'} এর অটো-সাবমিট ব্লক করা হয়েছে: \${mismatches[0]}\`,
        'error'
      );
      if (currentState === 'running' && prof.autoFailoverOnBlock !== false) {
        requestLiveAutoFailover(
          prof,
          'identity_mismatch',
          \`Passport/DOB mismatch blocked (\${mismatches[0].slice(0, 64)})\`,
          \`পাসপোর্ট/জন্মতারিখ গরমিলের কারণে ব্লক হয়েছে (\${mismatches[0].slice(0, 64)})\`,
          false
        );
      }
    }

    return { blocked: true, mismatches, sig };
  }
  let masterSoundVolume = 0.8;
  let lastCaptchaBeepAt = 0;
  let continueBookingRetryTimers = [];
  let currentTabStage = 'signin';
  let lastTabStageSig = '';
  let lastTabStageSentAt = 0;
  let serverErrorReloadTimer = null;
  let serverErrorActiveCode = '';
  let latestOtpCodeDisplay = '';
  let activePairingCode = '';
  let pendingOtp = null;
  let pendingOtpExpiresAt = 0;
  let pendingOtpForceManual = false;
  let lastSubmittedOtp = '';
  let lastUsedOtpId = '';
  let lastOtpSubmittedAt = 0;
  let otpSubmitLockUntil = 0;
  let otpBarDismissed = false;
  let otpBarSuppressedUntil = 0;
  let lastKnownPathname = String(location.pathname || '');
  let lastAdvanceAt = 0;
  let lastAdvanceSig = '';
  let lastCaptchaNoticeAt = 0;
  let lastHudHint = 'Initializing...';
  let checkTimer = null;
  let checkLoopActive = false;
  let checkCycleInFlight = false;
  let visibilityLoopBound = false;
  let autoFlowTimer = null;
  let autoFlowActive = false;
  let autoFlowInFlight = false;
  let otpTimerWatcher = null;
  let mutationDebounceTimer = null;
  let lastOtpTimerSig = '';
  let lastOtpTimerSentAt = 0;
  let latestOtpTimerState = null;
  let smsSentNoticeAt = 0;
  let hudRefs = null;
  let hudHost = null;
  let hudFlashTimer = null;
  let loginBarHost = null;
  let loginBarSig = '';
  let loginBarAnchor = null;
  let loginBarFlashId = '';
  let loginBarFlashTimer = null;
  let lastAutoFilledLoginSig = '';
  let uiLang = 'bn';
  let observer = null;
  let liveAutomationRules = null;
  let lastServerUpdateHealAt = 0;
  let lastServerToastHealAt = 0;
  let lastServerToastSig = '';
  let blankPageDetectedAt = 0;
  let lastAdaptiveFallbackAt = 0;
  let lastAdaptiveFallbackSig = '';
  let lastUnknownModalHealAt = 0;
  let lastRuleRefreshOnStallAt = 0;
  let lastPageEnterAt = Date.now();
  let activePdfExpectedCount = 0;
  let activePdfConfirmedCount = 0;
  let activePdfUploadBusy = false;
  let pdfUploadItemStates = new Map();
  let lastAddMemberClickAt = 0;
  let lastCalendarMonthKey = '';
  let lastNoSlotMutationAt = 0;
  let lastNoSlotMutationText = '';
  let lastDismissedNoSlotAt = 0;
  let lastDismissedNoSlotText = '';
  let activeDateRetryClickDone = false;
  let notifiedPayLinks = new Set();
  let capturedPaymentSlipKeys = new Set();
  let slipButtonClickedAt = 0;
  let customSelectorMap = {};
  let pickerCleanup = null;
  let lastStepDebugSig = '';
  let lastStepDebugAt = 0;
  let stepRetryCounts = {};
  let stepStuckNotified = {};
  let hudServerStatus = null;
  let hudLastServerOpenState = false;
  let hudServerBannerDismissedKey = '';
  let hudLiveStepDebug = null;
  let hudSelectedDebugStep = 'confirm_modal';
  let hudPassVisible = false;

  let lastReportedStuckSig = '';
  let lastReportedStuckAt = 0;

  function reportStuckPageUrl(reason, reasonEn, reasonBn) {
    try {
      const curUrl = String(location.href || '');
      if (!/^https?:\\/\\//i.test(curUrl)) return;
      const sig = \`\${curUrl}|\${reason || 'stuck'}\`;
      const now = Date.now();
      if (sig === lastReportedStuckSig && now - lastReportedStuckAt < 12000) return;
      lastReportedStuckSig = sig;
      lastReportedStuckAt = now;
      safeSendMessage({
        type: 'REPORT_STUCK_PAGE_URL',
        url: curUrl,
        reason: String(reason || 'page_stuck'),
        reasonEn: String(reasonEn || ''),
        reasonBn: String(reasonBn || reasonEn || ''),
        profileId: activeProfile?.id || '',
        profileLabel: activeProfile?.label || '',
      });
    } catch (_e) {}
  }

  let stuckWatchUrl = '';
  let stuckWatchSig = '';
  let stuckWatchSince = 0;
  let stuckSpinnerSince = 0;

  function trackStuckPageStall() {
    try {
      if (!isTopFrame) return;
      if (!isIvacSite && !isPaymentGatewaySite) return;
      const curUrl = String(location.href || '');
      if (!/^https?:\\/\\//i.test(curUrl)) return;
      const now = Date.now();
      const lowerUrl = curUrl.toLowerCase();
      const isPayPage =
        isPaymentGatewaySite ||
        /pay|payment|checkout|gateway|bkash|nagad|sslcommerz|shurjopay|upay|rocket/.test(lowerUrl);

      const bodySample = String(document.body?.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 260);
      const hasHardError =
        Boolean(serverErrorActiveCode) ||
        /\\b(403|429|500|502|503|504)\\b|bad gateway|service unavailable|too many requests|access denied|cloudflare|gateway time-?out/i.test(
          bodySample
        );
      if (hasHardError) {
        const codeTag = serverErrorActiveCode ? \`HTTP \${serverErrorActiveCode}\` : 'Server Error';
        reportStuckPageUrl('page_stuck', \`\${codeTag} detected\`, \`\${codeTag} আটকে গেছে\`);
        return;
      }

      const hasSpinner = Boolean(
        document.querySelector(
          '.animate-spin, [role="progressbar"], .spinner, .loading, .loader, [class*="spinner"], [class*="loader"]'
        )
      ) || /please wait|loading|processing|অপেক্ষা করুন|লোড হচ্ছে/i.test(bodySample);

      const curSig = \`\${curUrl}|\${bodySample.slice(0, 120)}\`;
      if (curUrl !== stuckWatchUrl || curSig !== stuckWatchSig) {
        stuckWatchUrl = curUrl;
        stuckWatchSig = curSig;
        stuckWatchSince = now;
        stuckSpinnerSince = hasSpinner ? now : 0;
        return;
      }

      if (hasSpinner) {
        if (!stuckSpinnerSince) stuckSpinnerSince = now;
      } else {
        stuckSpinnerSince = 0;
      }

      const elapsedMs = now - stuckWatchSince;
      const spinnerMs = stuckSpinnerSince ? now - stuckSpinnerSince : 0;

      if (isPayPage) {
        if (spinnerMs >= 4000 || elapsedMs >= 7000) {
          reportStuckPageUrl(
            'payment_stuck',
            spinnerMs >= 4000 ? 'Payment loading stuck' : 'Payment page waiting',
            spinnerMs >= 4000 ? 'পেমেন্ট লোডিং আটকে আছে' : 'পেমেন্ট পেজে আটকে আছে'
          );
        }
        return;
      }

      // Skip capturing idle homepage unless a spinner is stuck
      const isIdleHome = location.pathname === '/' || location.pathname === '';
      if (isIdleHome && spinnerMs < 6000) return;

      if (spinnerMs >= 6000) {
        reportStuckPageUrl('page_stuck', 'Page loading stuck', 'পেজ লোডিং আটকে গেছে');
      } else if (appEnabled && currentState === 'running' && elapsedMs >= 12000) {
        reportStuckPageUrl('page_stuck', 'Page stalled (12s+)', 'পেজ আটকে আছে (১২সে+)');
      }
    } catch (_e) {}
  }

  function reportStepDebug(stepKey, status, hintEn, hintBn, retryCount) {
    try {
      const count = typeof retryCount === 'number' ? retryCount : Number(stepRetryCounts[stepKey] || 0);
      const sig = \`\${stepKey}|\${status}|\${count}|\${hintEn || ''}\`;
      const now = Date.now();
      if (sig === lastStepDebugSig && now - lastStepDebugAt < 1800) return;
      lastStepDebugSig = sig;
      lastStepDebugAt = now;
      if (status === 'stuck' && !stepStuckNotified[stepKey]) {
        stepStuckNotified[stepKey] = true;
        reportStuckPageUrl('step_stuck', hintEn || 'Step stuck', hintBn || 'ধাপে আটকে গেছে');
        try {
          if (typeof playUrgentCaptchaBeep === 'function') playUrgentCaptchaBeep();
        } catch (_b) {}
      } else if (status === 'ok' || status === 'idle') {
        delete stepStuckNotified[stepKey];
      }
      safeSendMessage({
        type: 'REPORT_STEP_DEBUG',
        state: {
          stepKey,
          status,
          hintEn: String(hintEn || ''),
          hintBn: String(hintBn || hintEn || ''),
          retryCount: count,
          url: location.href,
          updatedAt: now,
        },
      });
    } catch (_e) {}
  }

  function tryClickCustomMappedSelector(stepKey, labelHint) {
    try {
      const sel = customSelectorMap && customSelectorMap[stepKey];
      if (!sel || typeof sel !== 'string') return false;
      const el = document.querySelector(sel);
      if (!el || !isVisible(el) || el.disabled || el.getAttribute?.('aria-disabled') === 'true') return false;
      if (el.closest?.('#slot-master-pro-hud') || el.closest?.('#slot-master-pro-login-bar') || el.closest?.('#smp-selector-picker-banner')) return false;
      triggerMainWorldClick(el, { forceReact: true });
      stepRetryCounts[stepKey] = 0;
      delete stepStuckNotified[stepKey];
      flashHud('MAPPED CLICK');
      setHudHint(\`Clicked mapped "\${labelHint || stepKey}" button\`);
      reportStepDebug(stepKey, 'ok', \`Clicked mapped \${labelHint || stepKey} button.\`, \`ম্যাপ করা \${labelHint || stepKey} বাটনে ক্লিক করা হয়েছে।\`, 0);
      return true;
    } catch (_e) {
      return false;
    }
  }

  function buildResilientSelector(el) {
    if (!el || el.nodeType !== 1) return '';
    if (el.id && /^[A-Za-z][A-Za-z0-9_-]*$/.test(el.id)) {
      return '#' + el.id;
    }
    const testId = el.getAttribute?.('data-testid') || el.getAttribute?.('data-test');
    if (testId) return \`[data-testid="\${testId.replace(/"/g, '\\\\"')}"]\`;
    const nameAttr = el.getAttribute?.('name');
    const tag = String(el.tagName || 'div').toLowerCase();
    if (nameAttr && /^[A-Za-z0-9_.:-]+$/.test(nameAttr)) {
      return \`\${tag}[name="\${nameAttr}"]\`;
    }
    const aria = el.getAttribute?.('aria-label');
    if (aria && aria.length <= 48) {
      const cand = \`\${tag}[aria-label="\${aria.replace(/"/g, '\\\\"')}"]\`;
      try {
        if (document.querySelectorAll(cand).length === 1) return cand;
      } catch (_e) {}
    }
    const parts = [];
    let cur = el;
    let depth = 0;
    while (cur && cur.nodeType === 1 && depth < 5 && cur !== document.body && cur !== document.documentElement) {
      const cTag = String(cur.tagName || 'div').toLowerCase();
      if (cur.id && /^[A-Za-z][A-Za-z0-9_-]*$/.test(cur.id)) {
        parts.unshift('#' + cur.id);
        break;
      }
      let seg = cTag;
      const parent = cur.parentElement;
      if (parent) {
        const sameTag = Array.from(parent.children).filter((ch) => ch.tagName === cur.tagName);
        if (sameTag.length > 1) {
          seg += \`:nth-of-type(\${sameTag.indexOf(cur) + 1})\`;
        }
      }
      parts.unshift(seg);
      cur = parent;
      depth += 1;
    }
    return parts.join(' > ');
  }

  function startSelectorPicker(stepKey) {
    try {
      if (typeof pickerCleanup === 'function') {
        pickerCleanup();
        pickerCleanup = null;
      }
      let hoveredEl = null;
      let prevOutline = '';

      const banner = document.createElement('div');
      banner.id = 'smp-selector-picker-banner';
      banner.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483647;background:#0f172a;color:#ecfdf5;border:2px solid #10b981;border-radius:12px;padding:10px 16px;font:600 13px/1.3 system-ui,-apple-system,sans-serif;box-shadow:0 12px 32px rgba(0,0,0,0.45);display:flex;align-items:center;gap:12px;';
      const textSpan = document.createElement('span');
      textSpan.textContent = uiLang === 'en'
        ? \`Click the target button for "\${stepKey}" (Esc to cancel)\`
        : \`"\${stepKey}" ধাপের বাটনটিতে ক্লিক করুন (বাতিল করতে Esc)\`;
      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.textContent = uiLang === 'en' ? 'Cancel' : 'বাতিল';
      cancelBtn.style.cssText = 'background:#334155;color:#fff;border:0;border-radius:8px;padding:4px 10px;font-size:12px;font-weight:700;cursor:pointer;';
      banner.appendChild(textSpan);
      banner.appendChild(cancelBtn);
      document.documentElement.appendChild(banner);

      const clearHover = () => {
        if (hoveredEl && hoveredEl.style) {
          hoveredEl.style.outline = prevOutline;
        }
        hoveredEl = null;
      };

      const onMove = (ev) => {
        const target = ev.target;
        if (!target || target.closest?.('#smp-selector-picker-banner') || target.closest?.('#slot-master-pro-hud')) return;
        if (target !== hoveredEl) {
          clearHover();
          hoveredEl = target;
          prevOutline = target.style?.outline || '';
          if (target.style) target.style.outline = '3px solid #10b981';
        }
      };

      const onKey = (ev) => {
        if (ev.key === 'Escape') {
          ev.preventDefault();
          cleanup();
        }
      };

      const onClick = (ev) => {
        const target = ev.target;
        if (!target) return;
        if (target.closest?.('#smp-selector-picker-banner')) return;
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        const clickable = target.closest?.('button, a, input, [role="button"], [role="tab"]') || target;
        const selector = buildResilientSelector(clickable);
        cleanup();
        if (selector) {
          customSelectorMap = { ...(customSelectorMap || {}), [stepKey]: selector };
          safeSendMessage({ type: 'SAVE_CUSTOM_SELECTOR', stepKey, selector });
          flashHud('MAPPED!');
          setHudHint(\`Mapped "\${stepKey}" button!\`);
          reportStepDebug(stepKey, 'ok', 'Custom button mapped — retrying step.', 'কাস্টম বাটন ম্যাপ হয়েছে — আবার চেষ্টা হচ্ছে।', 0);
          setTimeout(() => runAutoAssistPass(true).catch(() => {}), 220);
        }
      };

      const cleanup = () => {
        clearHover();
        document.removeEventListener('mousemove', onMove, true);
        document.removeEventListener('click', onClick, true);
        document.removeEventListener('keydown', onKey, true);
        banner.remove();
        pickerCleanup = null;
      };

      cancelBtn.addEventListener('click', cleanup);
      document.addEventListener('mousemove', onMove, true);
      document.addEventListener('click', onClick, true);
      document.addEventListener('keydown', onKey, true);
      pickerCleanup = cleanup;
    } catch (_e) {}
  }

  function isContextValid() {
    if (!contextAlive) return false;
    try {
      return Boolean(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id);
    } catch (_e) {
      return false;
    }
  }

  function setHudHint(text) {
    lastHudHint = String(text || '');
    if (hudRefs?.hint) {
      hudRefs.hint.textContent = lastHudHint;
    }
  }

  function teardownDeadContext() {
    contextAlive = false;
    stopLoop();
    autoFlowActive = false;
    if (autoFlowTimer) {
      clearTimeout(autoFlowTimer);
      autoFlowTimer = null;
    }
    if (otpTimerWatcher) {
      clearInterval(otpTimerWatcher);
      otpTimerWatcher = null;
    }
    if (mutationDebounceTimer) {
      clearTimeout(mutationDebounceTimer);
      mutationDebounceTimer = null;
    }
    try {
      if (observer) {
        observer.disconnect();
        observer = null;
      }
    } catch (_e) {}
    removeInlineLoginAccountBar();
    if (hudRefs?.status) hudRefs.status.textContent = 'RELOAD TAB';
    if (hudRefs?.dot) hudRefs.dot.style.background = '#f59e0b';
    setHudHint('Extension updated — reload this tab (F5)');
  }
  window.__SLOT_MASTER_PRO_IS_ALIVE__ = () => contextAlive && isContextValid();
  window.__SLOT_MASTER_PRO_CLEANUP__ = teardownDeadContext;

  async function safeStorageGet(keys) {
    if (!isContextValid()) {
      teardownDeadContext();
      return null;
    }
    try {
      const res = await chrome.storage.local.get(keys);
      return res && typeof res === 'object' ? res : {};
    } catch (err) {
      const msg = String(err?.message || err || '');
      if (msg.toLowerCase().includes('invalidated') || !isContextValid()) {
        teardownDeadContext();
      }
      return null;
    }
  }

  async function safeStorageSet(items) {
    if (!isContextValid()) {
      teardownDeadContext();
      return false;
    }
    try {
      await chrome.storage.local.set(items);
      return true;
    } catch (err) {
      const msg = String(err?.message || err || '');
      if (msg.toLowerCase().includes('invalidated') || !isContextValid()) {
        teardownDeadContext();
      }
      return false;
    }
  }

  function safeSendMessage(payload, cb) {
    if (!isContextValid()) {
      teardownDeadContext();
      return false;
    }
    try {
      chrome.runtime.sendMessage(payload, (resp) => {
        try {
          if (!isContextValid()) {
            teardownDeadContext();
            return;
          }
          const lastErr = chrome.runtime?.lastError;
          if (lastErr && String(lastErr.message || '').toLowerCase().includes('invalidated')) {
            teardownDeadContext();
            return;
          }
          if (typeof cb === 'function') cb(resp);
        } catch (_inner) {}
      });
      return true;
    } catch (err) {
      const msg = String(err?.message || err || '');
      if (msg.toLowerCase().includes('invalidated') || !isContextValid()) {
        teardownDeadContext();
      }
      return false;
    }
  }

  function reportLiveStep(step, detailEn, detailBn, level) {
    safeSendMessage({
      type: 'REPORT_LIVE_STEP',
      step,
      detailEn,
      detailBn,
      level: level || 'info',
    });
  }

  function setNativeValue(el, value) {
    if (!el) return;
    const strVal = String(value ?? '');
    try {
      el.focus({ preventScroll: true });
    } catch (_e) {}
    const proto = Object.getPrototypeOf(el);
    const desc =
      Object.getOwnPropertyDescriptor(proto, 'value') ||
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value') ||
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value') ||
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');
    if (desc && desc.set) desc.set.call(el, strVal);
    else el.value = strVal;
    try {
      el.dispatchEvent(new InputEvent('input', { bubbles: true, data: strVal, inputType: 'insertText' }));
    } catch (_e) {
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
    try {
      el.dispatchEvent(new Event('blur', { bubbles: true }));
    } catch (_e) {}
    el.style.outline = '2px solid #10b981';
    setTimeout(() => { el.style.outline = ''; }, 2400);
  }

  function isVisible(el) {
    if (!el || el.disabled || el.readOnly) return false;
    if (el.type === 'hidden') return false;
    if (el.getAttribute && el.getAttribute('aria-disabled') === 'true') return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function smartClickElement(el) {
    if (!el) return false;
    try {
      const rect = el.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > window.innerHeight) {
        el.scrollIntoView({ behavior: 'instant', block: 'center' });
      }
    } catch (_e) {}
    try {
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const opts = { bubbles: true, cancelable: true, composed: true, view: window, clientX: cx, clientY: cy };
      el.dispatchEvent(new PointerEvent('pointerdown', { ...opts, isPrimary: true, button: 0, buttons: 1 }));
      el.dispatchEvent(new MouseEvent('mousedown', { ...opts, button: 0, buttons: 1 }));
      el.dispatchEvent(new PointerEvent('pointerup', { ...opts, isPrimary: true, button: 0, buttons: 0 }));
      el.dispatchEvent(new MouseEvent('mouseup', { ...opts, button: 0, buttons: 0 }));
      el.click();
      return true;
    } catch (_e) {
      try {
        el.click();
        return true;
      } catch (_e2) {
        return false;
      }
    }
  }

  function triggerMainWorldClick(el, opts) {
    if (!el) return false;
    const forceReact = Boolean(opts && opts.forceReact);
    const escalateAll = Boolean(opts && opts.escalateAll);
    const clickId = \`smpc-\${Date.now()}-\${++mainWorldActionSeq}\`;
    try {
      el.setAttribute('data-smp-click-id', clickId);
    } catch (_e) {
      return smartClickElement(el);
    }
    const sent = safeSendMessage(
      {
        type: 'BG_MAIN_WORLD_CLICK',
        clickId,
        forceReact,
        escalateAll,
      },
      (resp) => {
        try {
          if (el.getAttribute && el.getAttribute('data-smp-click-id') === clickId) {
            el.removeAttribute('data-smp-click-id');
          }
        } catch (_e) {}
        if (!resp || !resp.ok) {
          smartClickElement(el);
        }
      }
    );
    if (!sent) {
      try { el.removeAttribute('data-smp-click-id'); } catch (_e) {}
      return smartClickElement(el);
    }
    return true;
  }

  function attachFilesViaMainWorld(target, pdfSpecs, isDropzone, forceReact) {
    return new Promise((resolve) => {
      if (!target || !Array.isArray(pdfSpecs) || pdfSpecs.length === 0) {
        resolve({ ok: false, error: 'Missing target or files' });
        return;
      }
      const targetId = \`smpp-\${Date.now()}-\${++mainWorldActionSeq}\`;
      try {
        target.setAttribute('data-smp-pdf-target', targetId);
      } catch (_e) {
        resolve({ ok: false, error: 'Could not tag PDF target' });
        return;
      }
      let settled = false;
      const done = (res) => {
        if (settled) return;
        settled = true;
        try {
          if (target.getAttribute && target.getAttribute('data-smp-pdf-target') === targetId) {
            target.removeAttribute('data-smp-pdf-target');
          }
        } catch (_e) {}
        resolve(res || { ok: false });
      };
      const timer = setTimeout(() => done({ ok: false, error: 'MAIN world PDF attach timeout' }), 3500);
      const sent = safeSendMessage(
        {
          type: 'BG_MAIN_WORLD_ATTACH_PDF',
          targetId,
          isDropzone: Boolean(isDropzone),
          forceReact: Boolean(forceReact),
          files: pdfSpecs.map((item) => ({
            fileName: item.fileName || 'webfile.pdf',
            base64: item.base64 || '',
          })),
        },
        (resp) => {
          clearTimeout(timer);
          done(resp && resp.ok ? resp : { ok: false, error: resp?.error || 'MAIN world PDF attach failed' });
        }
      );
      if (!sent) {
        clearTimeout(timer);
        done({ ok: false, error: 'Messaging unavailable' });
      }
    });
  }

  function normalizeBdPhone11(raw) {
    const digits = String(raw || '').replace(/\\D/g, '');
    if (!digits) return '';
    if (digits.length === 10 && digits.startsWith('1')) return \`0\${digits}\`;
    if (digits.length >= 11 && digits.slice(-11).startsWith('01')) return digits.slice(-11);
    if (digits.length >= 10 && digits.slice(-10).startsWith('1')) return \`0\${digits.slice(-10)}\`;
    return digits;
  }

  function getProfilePrimaryPhone11(profile) {
    if (!profile) return '';
    return normalizeBdPhone11(profile.phone || profile.extractedApplicant?.mobileNo || '');
  }

  function findVisiblePagePhoneInput() {
    const inputs = Array.from(
      document.querySelectorAll('input[type="tel"], input[type="text"], input[type="number"], input:not([type])')
    ).filter((el) => {
      if (!isVisible(el) || el.closest('#slot-master-pro-hud')) return false;
      const ctx = getFieldContext(el).toLowerCase();
      if (
        el.hasAttribute('data-input-otp') ||
        ctx.includes('otp') ||
        ctx.includes('captcha') ||
        ctx.includes('password') ||
        ctx.includes('passport') ||
        ctx.includes('bgdr') ||
        ctx.includes('webfile') ||
        ctx.includes('search')
      ) {
        return false;
      }
      return (
        el.type === 'tel' ||
        ctx.includes('mobile') ||
        ctx.includes('phone') ||
        ctx.includes('01x') ||
        ctx.includes('880') ||
        hasBdPhonePrefix(el)
      );
    });
    return inputs[0] || null;
  }

  function showPhoneMismatchGuardBanner(entered11, expected11, profileLabel, phoneInputEl) {
    try {
      const existing = document.getElementById('smp-phone-guard-toast');
      if (existing) existing.remove();
      const toast = document.createElement('div');
      toast.id = 'smp-phone-guard-toast';
      toast.style.cssText =
        'position:fixed;top:16px;left:50%;transform:translateX(-50%);z-index:2147483647;max-width:460px;width:92%;background:#1e0a12;color:#ffe4e6;border:2px solid #f43f5e;border-radius:12px;padding:12px 14px;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;font-size:12px;box-shadow:0 14px 36px rgba(0,0,0,0.55);';
      const titleDiv = document.createElement('div');
      titleDiv.style.cssText = 'font-weight:800;color:#fda4af;margin-bottom:4px;';
      titleDiv.textContent = '⛔ অন্য মোবাইল নাম্বারে OTP পাঠানো ব্লক করা হয়েছে!';
      const bodyDiv = document.createElement('div');
      bodyDiv.style.cssText = 'line-height:1.45;color:#fecdd3;margin-bottom:8px;';
      bodyDiv.textContent = \`সক্রিয় প্রোফাইল (\${profileLabel || 'Profile'})-এর মূল মোবাইল নাম্বার \${expected11}। আপনি \${entered11} দিয়েছেন—শুধু মূল নাম্বার দিলেই এই প্রোফাইলে OTP যাবে।\`;
      const btnRow = document.createElement('div');
      btnRow.style.cssText = 'display:flex;gap:8px;';
      const fixBtn = document.createElement('button');
      fixBtn.type = 'button';
      fixBtn.style.cssText =
        'flex:1;background:#10b981;color:#022c22;border:none;border-radius:8px;padding:6px 10px;font-size:11px;font-weight:800;cursor:pointer;';
      fixBtn.textContent = \`মূল নাম্বার বসান (\${expected11})\`;
      fixBtn.addEventListener('click', () => {
        if (phoneInputEl) {
          setNativeValue(phoneInputEl, normalizePhoneForInput(phoneInputEl, expected11));
          phoneInputEl.style.outline = '2px solid #10b981';
        }
        toast.remove();
      });
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.style.cssText =
        'background:rgba(255,255,255,0.1);color:#ffe4e6;border:1px solid rgba(255,255,255,0.2);border-radius:8px;padding:6px 10px;font-size:11px;font-weight:700;cursor:pointer;';
      closeBtn.textContent = 'বন্ধ';
      closeBtn.addEventListener('click', () => toast.remove());
      btnRow.appendChild(fixBtn);
      btnRow.appendChild(closeBtn);
      toast.appendChild(titleDiv);
      toast.appendChild(bodyDiv);
      toast.appendChild(btnRow);
      document.documentElement.appendChild(toast);
      setTimeout(() => {
        try { toast.remove(); } catch (_e) {}
      }, 9000);
    } catch (_e) {}
  }

  function verifyPagePhoneMatchesActiveProfile(profile, showAlert) {
    const expected11 = getProfilePrimaryPhone11(profile || activeProfile);
    if (!expected11 || expected11.length < 10) return { ok: true };
    const phoneEl = findVisiblePagePhoneInput();
    if (!phoneEl) return { ok: true };
    const enteredRaw = String(phoneEl.value || '').trim();
    const entered11 = normalizeBdPhone11(enteredRaw);
    if (!entered11 || entered11.length < 10) return { ok: true };
    if (entered11.slice(-10) !== expected11.slice(-10)) {
      try {
        phoneEl.style.outline = '2px solid #f43f5e';
        phoneEl.scrollIntoView({ behavior: 'instant', block: 'center' });
      } catch (_e) {}
      if (showAlert) {
        const label = String((profile || activeProfile)?.label || 'Profile');
        flashHud('WRONG PHONE!');
        setHudHint(\`Only \${expected11} allowed for \${label}\`);
        showPhoneMismatchGuardBanner(entered11, expected11, label, phoneEl);
        reportLiveStep(
          'otp_phone_blocked',
          \`Blocked OTP send: entered phone \${entered11} does not match active profile primary phone \${expected11}.\`,
          \`অন্য মোবাইল নাম্বার (\${entered11}) দেওয়ায় OTP পাঠানো ব্লক করা হয়েছে। এই প্রোফাইলের মূল নাম্বার \${expected11} দিতে হবে।\`,
          'warn'
        );
      }
      return { ok: false, entered11, expected11, phoneEl };
    }
    return { ok: true, entered11, expected11, phoneEl };
  }

  function getFieldContext(el) {
    if (!el) return '';
    const parts = [
      el.name || '',
      el.id || '',
      el.placeholder || '',
      el.type || '',
      el.getAttribute('aria-label') || '',
      el.getAttribute('autocomplete') || '',
      el.getAttribute('inputmode') || '',
      el.getAttribute('data-field') || '',
      el.getAttribute('data-testid') || '',
    ];
    try {
      if (el.labels && el.labels.length > 0) {
        for (const l of Array.from(el.labels)) {
          if (l && l.textContent) parts.push(l.textContent);
        }
      }
      if (el.id) {
        const lbl = document.querySelector(\`label[for="\${CSS.escape(el.id)}"]\`);
        if (lbl && lbl.textContent) parts.push(lbl.textContent);
      }
      const ariaBy = el.getAttribute('aria-labelledby');
      if (ariaBy) {
        ariaBy.split(/\\s+/).forEach((refId) => {
          const refEl = document.getElementById(refId);
          if (refEl && refEl.textContent) parts.push(refEl.textContent);
        });
      }
      const closestLabel = el.closest('label');
      if (closestLabel && closestLabel.textContent) parts.push(closestLabel.textContent);

      // Walk UP up to 4 ancestor wrappers (for React/Next.js/Tailwind/MUI/Vue forms)
      // Stop before crossing into a container holding multiple distinct fields.
      let parent = el.parentElement;
      for (let depth = 0; depth < 4 && parent && parent.tagName !== 'FORM' && parent.tagName !== 'BODY'; depth++) {
        const fieldCount = parent.querySelectorAll('input:not([type="hidden"]), select, textarea, [role="combobox"]').length;
        if (fieldCount > 2) break;
        const lbls = parent.querySelectorAll('label, .form-label, .control-label, [class*="label" i], legend, span, p');
        for (const node of Array.from(lbls)) {
          if (node.contains(el)) continue;
          const t = String(node.textContent || '').trim();
          if (t && t.length <= 75) parts.push(t);
        }
        const prev = parent.previousElementSibling;
        if (prev && (prev.tagName === 'LABEL' || prev.tagName === 'SPAN' || prev.tagName === 'P' || prev.tagName === 'DIV')) {
          const pt = String(prev.textContent || '').trim();
          if (pt && pt.length <= 75 && !prev.querySelector('input,select,textarea')) {
            parts.push(pt);
          }
        }
        parent = parent.parentElement;
      }

      const prevSib = el.previousElementSibling;
      if (prevSib && prevSib.textContent && prevSib.textContent.length <= 75) {
        parts.push(prevSib.textContent);
      }
    } catch (_e) {}
    return parts.join(' ').replace(/\\s+/g, ' ').trim().toLowerCase();
  }

  function hasBdPhonePrefix(el) {
    try {
      let node = el?.parentElement;
      for (let i = 0; i < 2 && node; i++) {
        const txt = String(node.textContent || '').replace(/\\s+/g, '');
        if (txt.includes('+880') || txt.startsWith('880')) return true;
        node = node.parentElement;
      }
    } catch (_e) {}
    return false;
  }

  function isTurnstileUnlockedDateButtonReady() {
    try {
      if (!isAppointmentDatePage()) return false;
      const btns = queryAllDeep('button, [role="button"], input[type="submit"], a[role="button"]').filter((b) => {
        if (!b || b.disabled || b.getAttribute?.('aria-disabled') === 'true') return false;
        if (b.closest?.('#slot-master-pro-hud') || b.closest?.('#slot-master-pro-login-bar')) return false;
        const t = normalizeModalBtnText(b);
        if (!t || !/(?:continue\\s+booking|confirm\\s+booking|proceed\\s+to\\s+booking|book\\s+now|proceed\\s+to\\s+payment)/.test(t)) {
          return false;
        }
        const st = window.getComputedStyle(b);
        if (st.display === 'none' || st.visibility === 'hidden' || st.pointerEvents === 'none' || st.cursor === 'not-allowed') return false;
        const op = parseFloat(st.opacity || '1');
        if (op < 0.78) return false;
        // Skip faded pale peach buttons (e.g. rgb(247, 187, 155) / low saturation) while Turnstile is verifying
        const bgMatch = String(st.backgroundColor || '').match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/);
        if (bgMatch) {
          const r = Number(bgMatch[1]), g = Number(bgMatch[2]), bl = Number(bgMatch[3]);
          const a = bgMatch[4] === undefined ? 1 : Number(bgMatch[4]);
          if (a > 0 && a < 0.78) return false;
          // Reject washed-out disabled peach (high green+blue alongside orange red)
          if (r >= 220 && g >= 165 && bl >= 135 && bl < 220) return false;
        }
        const rect = b.getBoundingClientRect();
        return rect.width >= 40 && rect.height >= 24;
      });
      return btns.length > 0;
    } catch (_e) {
      return false;
    }
  }

  function hasUnsolvedCaptcha() {
    const turnstile = document.querySelector('iframe[src*="challenges.cloudflare.com"], .cf-turnstile, [data-sitekey]');
    if (turnstile && document.querySelector('iframe[src*="challenges.cloudflare.com"], .cf-turnstile')) {
      const resp = document.querySelector('input[name="cf-turnstile-response"]');
      const hasToken = Boolean(resp && String(resp.value || '').trim());
      if (!hasToken) {
        // On React/Next.js /appointment/time-slot, Turnstile may store token in React state without populating cf-turnstile-response;
        // if Continue Booking is already enabled & vivid orange, treat Turnstile as solved!
        if (isTurnstileUnlockedDateButtonReady()) {
          return false;
        }
        return true;
      }
    }
    const recaptcha = document.querySelector('iframe[src*="recaptcha/api2/anchor"], .g-recaptcha');
    if (recaptcha) {
      const resp = document.querySelector('textarea[name="g-recaptcha-response"]');
      if (!resp || !String(resp.value || '').trim()) return true;
    }
    const hcaptcha = document.querySelector('iframe[src*="hcaptcha.com"], .h-captcha');
    if (hcaptcha) {
      const resp = document.querySelector('textarea[name="h-captcha-response"]');
      if (!resp || !String(resp.value || '').trim()) return true;
    }
    return false;
  }

  function isExcludedNonOtpContext(ctx) {
    return (
      ctx.includes('postal') ||
      ctx.includes('zip') ||
      ctx.includes('country') ||
      ctx.includes('coupon') ||
      ctx.includes('promo') ||
      ctx.includes('captcha') ||
      ctx.includes('webfile') ||
      ctx.includes('web file') ||
      ctx.includes('bgdr') ||
      ctx.includes('passport') ||
      ctx.includes('center') ||
      ctx.includes('centre') ||
      ctx.includes('branch') ||
      ctx.includes('visa') ||
      ctx.includes('tracking') ||
      ctx.includes('referral') ||
      ctx.includes('phone') ||
      ctx.includes('mobile') ||
      ctx.includes('cvv') ||
      ctx.includes('cvc') ||
      ctx.includes('card')
    );
  }

  function findOtpInputs() {
    // 1. Multi-box OTP inputs (4-8 single-char inputs)
    const singleBoxes = Array.from(
      document.querySelectorAll('input[maxlength="1"], input[aria-label*="digit" i], input[data-testid*="otp" i]')
    ).filter((el) => {
      if (!isVisible(el) || el.closest('#slot-master-pro-hud')) return false;
      if (el.type === 'checkbox' || el.type === 'radio') return false;
      const ctx = getFieldContext(el);
      return !ctx.includes('captcha') && !ctx.includes('pin');
    });
    if (singleBoxes.length >= 4 && singleBoxes.length <= 8) {
      return { kind: 'boxes', inputs: singleBoxes };
    }

    // 2. Modern Radix/Shadcn input-otp or explicit OTP attributes
    const selectors = [
      'input[data-input-otp="true"]',
      'input[data-input-otp]',
      'input[autocomplete="one-time-code"]',
      'input[name*="otp" i]',
      'input[id*="otp" i]',
      'input[placeholder*="otp" i]',
      'input[name*="verification" i]',
      'input[id*="verification" i]',
      'input[placeholder*="verification" i]',
      'input[placeholder*="passcode" i]',
      'input[name*="passcode" i]',
      'input[placeholder*="enter code" i]',
      'input[placeholder*="sms code" i]',
      'input[placeholder*="6-digit" i]',
      'input[placeholder*="6 digit" i]',
      'input[inputmode="numeric"][maxlength="6"]',
      'input[inputmode="numeric"][maxlength="4"]',
      'input[type="tel"][maxlength="6"]',
      'input[type="number"][maxlength="6"]',
    ];
    for (const sel of selectors) {
      const input = Array.from(document.querySelectorAll(sel)).find((el) => {
        if (!el || el.disabled || el.readOnly || el.closest('#slot-master-pro-hud')) return false;
        // input-otp often keeps opacity 0 but remains interactive inside container
        const isInputOtp = el.hasAttribute('data-input-otp');
        if (!isInputOtp && !isVisible(el)) return false;
        const ctx = getFieldContext(el);
        return !isExcludedNonOtpContext(ctx);
      });
      if (input) return { kind: 'single', inputs: [input] };
    }

    // 3. Fallback: label-based OTP field match (strictly requires OTP / verification cue)
    const allInputs = Array.from(
      document.querySelectorAll('input[type="text"], input[type="tel"], input[type="number"], input:not([type])')
    ).filter((el) => isVisible(el) && !el.closest('#slot-master-pro-hud'));
    for (const el of allInputs) {
      const ctx = getFieldContext(el);
      if (
        (ctx.includes('otp') ||
          ctx.includes('one time') ||
          ctx.includes('one-time') ||
          ctx.includes('verification code') ||
          ctx.includes('verify code') ||
          ctx.includes('enter code') ||
          ctx.includes('sms code') ||
          ctx.includes('ওটিপি')) &&
        !isExcludedNonOtpContext(ctx)
      ) {
        return { kind: 'single', inputs: [el] };
      }
    }
    return null;
  }

  function clearOtpUiAfterSubmit(reason) {
    pendingOtp = null;
    pendingOtpForceManual = false;
    latestOtpCodeDisplay = '';
    otpBarDismissed = true;
    otpBarSuppressedUntil = Date.now() + 12000;
    if (reason === 'submitted' || reason === 'manual_page_submit') {
      lastOtpSubmittedAt = Date.now();
      otpSubmitLockUntil = Date.now() + 6000;
    }
    if (hudRefs?.liveOtpRow) hudRefs.liveOtpRow.style.display = 'none';
    if (hudRefs?.otpBar) hudRefs.otpBar.style.display = 'none';
    latestOtpTimerState = {
      profileId: activeProfile?.id || '',
      active: false,
      otpInputVisible: false,
      remainingSec: 0,
      expiresAt: null,
      expired: false,
      resendAvailable: false,
      portalUrl: location.href,
      updatedAt: Date.now(),
    };
    lastOtpTimerSig = '0|0|0|0|0|';
    lastOtpTimerSentAt = Date.now();
    safeSendMessage({
      type: 'MARK_OTP_CONSUMED',
      profileId: activeProfile?.id || '',
      reason: reason || 'done',
    });
    updateHud();
  }

  function hasEmptyOtpField() {
    const found = findOtpInputs();
    if (!found) return false;
    return found.inputs.some((el) => !String(el.value || '').trim());
  }

  function getEffectiveZIndex(el) {
    let cur = el;
    let best = 0;
    let depth = 0;
    while (cur && cur !== document.body && depth < 12) {
      try {
        const z = parseInt(window.getComputedStyle(cur).zIndex || '0', 10);
        if (!Number.isNaN(z) && z > best) best = z;
      } catch (_e) {}
      cur = cur.parentElement;
      depth++;
    }
    return best;
  }

  function isNoticeModalText(rawText) {
    const t = String(rawText || '').replace(/\\s+/g, ' ').trim().toLowerCase();
    if (!t || t.length < 18 || t.length > 3500) return false;
    if (
      t.includes('enter otp') ||
      t.includes('verification code') ||
      t.includes('enter password') ||
      t.includes('confirm payment')
    ) {
      return false;
    }
    return (
      t.includes('important notice') ||
      t.includes('visa undertaking form') ||
      t.includes('mandatory submission of visa undertaking') ||
      t.includes('appointment booking shall remain open') ||
      t.includes('uploaded webfiles must be original') ||
      t.includes('altered, edited, or tampered files') ||
      (t.includes('advisory') &&
        (t.includes('undertaking') || t.includes('mandatory') || t.includes('high commission') || t.includes('visa application'))) ||
      (t.includes('notice') && (t.includes('12:00') || t.includes('webfile') || t.includes('undertaking')))
    );
  }

  function findModalCloseButton(modalEl) {
    if (!modalEl) return null;
    const cardRect = modalEl.getBoundingClientRect();
    const btns = Array.from(modalEl.querySelectorAll('button, [role="button"], a')).filter((el) => {
      if (!isVisible(el)) return false;
      if (el.closest('#slot-master-pro-hud')) return false;
      const label = String(
        el.innerText || el.textContent || el.getAttribute('aria-label') || el.getAttribute('title') || ''
      )
        .replace(/\\s+/g, ' ')
        .trim()
        .toLowerCase();
      const href = String(el.getAttribute('href') || '').toLowerCase();
      if (
        el.hasAttribute('download') ||
        label.includes('download') ||
        label.includes('undertaking') ||
        label.includes('pdf') ||
        label.includes('form') ||
        href.includes('.pdf') ||
        href.includes('download')
      ) {
        return false;
      }
      return true;
    });

    // Priority 1: Explicit close aria-label / title / symbol text
    for (const btn of btns) {
      const aria = String(btn.getAttribute('aria-label') || btn.getAttribute('title') || '').toLowerCase();
      const txt = String(btn.innerText || btn.textContent || '').replace(/\\s+/g, ' ').trim();
      if (
        /close|dismiss/.test(aria) ||
        /^[×✕✖╳x]$/i.test(txt)
      ) {
        return btn;
      }
    }

    // Priority 2: Icon-only (SVG) button in the top-right corner of the notice card
    for (const btn of btns) {
      const txt = String(btn.innerText || btn.textContent || '').replace(/\\s+/g, ' ').trim();
      const hasIcon = Boolean(btn.querySelector('svg, i, path, img'));
      const rect = btn.getBoundingClientRect();
      const isSmall = rect.width <= 72 && rect.height <= 72;
      const isTopRight =
        cardRect.width > 0 &&
        rect.top <= cardRect.top + 130 &&
        rect.right >= cardRect.left + cardRect.width * 0.5;
      if (!txt && hasIcon && isSmall && isTopRight) {
        return btn;
      }
    }

    // Priority 3: Explicit Close / OK / Got it button inside verified notice card
    for (const btn of btns) {
      const txt = String(btn.innerText || btn.textContent || '').replace(/\\s+/g, ' ').trim().toLowerCase();
      if (/^(close|ok|okay|got it|i understand|dismiss)$/.test(txt)) {
        return btn;
      }
    }

    // Priority 4: Any small icon-only button inside modal
    for (const btn of btns) {
      const txt = String(btn.innerText || btn.textContent || '').replace(/\\s+/g, ' ').trim();
      const rect = btn.getBoundingClientRect();
      if (!txt && btn.querySelector('svg') && rect.width <= 64 && rect.height <= 64) {
        return btn;
      }
    }

    return null;
  }

  function findVisibleIvacNoticeModals() {
    if (!isIvacSite) return [];
    const seen = new Set();
    const candidates = [];

    const addCandidate = (el) => {
      if (!el || el === document.body || el === document.documentElement || seen.has(el)) return;
      if (el.closest('#slot-master-pro-hud')) return;
      if (!isVisible(el)) return;
      // Never dismiss modals containing user inputs, selects, or captchas
      const hasInteractiveFields = Array.from(el.querySelectorAll('input, select, textarea')).some((f) =>
        isVisible(f)
      );
      if (hasInteractiveFields) return;
      if (el.querySelector('iframe[src*="challenges.cloudflare.com"], iframe[src*="recaptcha"], iframe[src*="hcaptcha"]')) {
        return;
      }
      const txt = String(el.innerText || el.textContent || '');
      if (!isNoticeModalText(txt)) return;
      const closeBtn = findModalCloseButton(el);
      if (!closeBtn) return;
      seen.add(el);
      candidates.push({ el, closeBtn, z: getEffectiveZIndex(el) });
    };

    // 1. Standard modal/dialog/fixed overlay containers
    const overlayNodes = document.querySelectorAll(
      '[role="dialog"], [aria-modal="true"], .modal, [class*="modal" i], [class*="dialog" i], [class*="popup" i], [class*="overlay" i], div[class*="fixed"]'
    );
    for (const node of Array.from(overlayNodes)) {
      addCandidate(node);
    }

    // 2. Fallback: locate notice/advisory headings and walk up to the card container
    if (candidates.length === 0) {
      const headings = document.querySelectorAll('h1, h2, h3, h4, strong, b, p, div');
      for (const h of Array.from(headings)) {
        if (h.closest('#slot-master-pro-hud')) continue;
        const ht = String(h.textContent || '').replace(/\\s+/g, ' ').trim().toLowerCase();
        if (
          ht.length > 120 ||
          !(
            ht.includes('important notice') ||
            ht.includes('advisory') ||
            ht.includes('visa undertaking form')
          )
        ) {
          continue;
        }
        let anc = h.parentElement;
        for (let d = 0; d < 7 && anc && anc !== document.body; d++) {
          const rect = anc.getBoundingClientRect();
          const st = window.getComputedStyle(anc);
          if (
            rect.width >= 240 &&
            rect.height >= 100 &&
            (st.position === 'fixed' ||
              st.position === 'absolute' ||
              anc.getAttribute('role') === 'dialog' ||
              anc.getAttribute('aria-modal') === 'true' ||
              rect.width <= window.innerWidth * 0.94)
          ) {
            addCandidate(anc);
          }
          anc = anc.parentElement;
        }
      }
    }

    // Deduplicate nested wrappers: keep innermost card if both parent & child matched
    const deduped = candidates.filter(
      (item) => !candidates.some((other) => other !== item && item.el.contains(other.el))
    );

    // Sort topmost modal first (highest z-index, then later in DOM order)
    deduped.sort((a, b) => {
      if (b.z !== a.z) return b.z - a.z;
      const pos = a.el.compareDocumentPosition(b.el);
      return pos & Node.DOCUMENT_POSITION_FOLLOWING ? 1 : -1;
    });
    return deduped;
  }

  function dismissIvacNoticeModals() {
    if (!isIvacSite || !isTopFrame || !appEnabled) return false;
    if (!(autoAdvanceSteps || autoFillOnLoad || currentState === 'running')) return false;
    if (Date.now() - lastModalDismissAt < 260) return false;

    const modals = findVisibleIvacNoticeModals();
    if (modals.length === 0) return false;

    const topModal = modals[0];
    try {
      lastModalDismissAt = Date.now();
      topModal.closeBtn.click();
      flashHud('NOTICE CLOSED');
      setHudHint('Auto-closed IVAC notice popup');
      reportLiveStep(
        'notice_closed',
        'Auto-closed IVAC notice/advisory popup.',
        'IVAC পোর্টালের নোটিশ/অ্যাডভাইজরি পপআপ স্বয়ংক্রিয়ভাবে বন্ধ করা হয়েছে।',
        'info'
      );
      setTimeout(() => {
        runAutoAssistPass(true).catch(() => {});
      }, 320);
      return true;
    } catch (_e) {
      return false;
    }
  }

  function isElementBlockedByOverlay(el) {
    try {
      const rect = el.getBoundingClientRect();
      if (
        rect.width <= 0 ||
        rect.height <= 0 ||
        rect.bottom < 0 ||
        rect.top > window.innerHeight ||
        rect.right < 0 ||
        rect.left > window.innerWidth
      ) {
        return false;
      }
      const cx = Math.min(Math.max(rect.left + rect.width / 2, 1), window.innerWidth - 1);
      const cy = Math.min(Math.max(rect.top + rect.height / 2, 1), window.innerHeight - 1);
      const hit = document.elementFromPoint(cx, cy);
      if (!hit || hit === el || el.contains(hit) || hit.contains(el)) return false;
      if (hit.closest('#slot-master-pro-hud') || hit.closest('#slot-master-pro-login-bar')) return false;
      const hitModal = hit.closest('[role="dialog"], [aria-modal="true"], .modal, [class*="modal" i], [class*="overlay" i], [class*="backdrop" i]');
      if (hitModal) return true;
      const st = window.getComputedStyle(hit);
      if (st.position === 'fixed') return true;
    } catch (_e) {}
    return false;
  }

  function findActionButton(positiveKeywords) {
    const negativeKeywords = [
      'cancel',
      'back',
      'previous',
      'logout',
      'log out',
      'sign out',
      'sign up',
      'signup',
      'register',
      'create account',
      'forgot',
      'reset',
      'clear',
      'delete',
      'remove',
      'resend',
      'close',
      'edit',
      'download',
      'undertaking',
      'choose file',
      'select file',
      'browse',
      'click to upload',
      'drag and drop',
      'add file',
      'add webfile',
      'add more',
      'add another',
      'guideline',
      'sample',
      'template',
    ];
    const candidates = queryAllDeep(
      'button, input[type="submit"], input[type="button"], a[href], a.btn, a[role="button"], [role="button"]'
    ).filter((el) => {
      if (!isVisible(el)) return false;
      if (el.disabled || el.getAttribute?.('aria-disabled') === 'true') return false;
      if (el.closest?.('#slot-master-pro-hud') || el.closest?.('#slot-master-pro-login-bar')) return false;
      if (el.hasAttribute?.('download')) return false;
      if (el.querySelector?.('input[type="file"]')) return false;
      const href = String(el.getAttribute?.('href') || '').toLowerCase();
      if (href.includes('.pdf') || href.includes('download')) return false;
      const st = window.getComputedStyle(el);
      if (st.pointerEvents === 'none' || st.cursor === 'not-allowed') return false;
      if (parseFloat(st.opacity || '1') < 0.55) return false;
      if (isElementBlockedByOverlay(el)) return false;
      return true;
    });

    for (const kw of positiveKeywords) {
      for (const btn of candidates) {
        const txt = normalizeModalBtnText(btn);
        if (!txt || txt.length > 65) continue;
        if (negativeKeywords.some((neg) => txt.includes(neg))) continue;
        if (txt === kw || txt.includes(kw)) return { btn, label: txt };
      }
    }
    return null;
  }

  function tryClickOtpSubmit(cleanOtp, forceManual) {
    if (!forceManual) {
      if (!appEnabled || !autoAdvanceSteps) return false;
      if (activeProfile && activeProfile.autoFillOtp === false) return false;
    }
    // Strict cooldown lock prevents double/triple clicking Verify/Sign-In on the same OTP
    if (Date.now() < otpSubmitLockUntil) return false;
    if (cleanOtp && lastSubmittedOtp === cleanOtp && Date.now() - lastOtpSubmittedAt < 15000) {
      return false;
    }
    if (hasUnsolvedCaptcha()) {
      flashHud('SOLVE CAPTCHA');
      setHudHint('OTP filled — solve Captcha to auto-verify');
      return false;
    }

    const submitKeywords = [
      'verify otp',
      'submit otp',
      'confirm otp',
      'verify & sign in',
      'verify & login',
      'verify & continue',
      'verify',
      'sign in',
      'signin',
      'log in',
      'login',
      'confirm',
      'submit',
      'proceed',
      'continue',
      'next',
    ];

    otpSubmitLockUntil = Date.now() + 4500;

    const attemptClick = (delayMs, attemptNo) => {
      setTimeout(() => {
        try {
          if (!findOtpInputs()) {
            clearOtpUiAfterSubmit('submitted');
            return;
          }
          const target = findActionButton(submitKeywords);
          if (!target) {
            if (attemptNo < 3) attemptClick(attemptNo === 1 ? 520 : 850, attemptNo + 1);
            else otpSubmitLockUntil = 0;
            return;
          }
          const isDisabled =
            Boolean(target.btn.disabled) ||
            target.btn.getAttribute('aria-disabled') === 'true' ||
            target.btn.classList.contains('disabled');
          if (isDisabled) {
            if (attemptNo < 3) attemptClick(attemptNo === 1 ? 520 : 850, attemptNo + 1);
            else otpSubmitLockUntil = 0;
            return;
          }
          lastSubmittedOtp = cleanOtp || 'submitted';
          lastOtpSubmittedAt = Date.now();
          lastAdvanceAt = Date.now();
          target.btn.click();
          clearOtpUiAfterSubmit('submitted');
          flashHud('OTP SIGN-IN');
          setHudHint(\`OTP verified · clicked "\${target.label}"\`);
          reportLiveStep(
            'otp_submit',
            \`\${forceManual ? 'Manual' : 'Auto'} OTP filled on live IVAC page and clicked "\${target.label}".\`,
            \`\${forceManual ? 'ম্যানুয়াল' : 'অটো'} OTP লাইভ IVAC পেজে ফিলাপ করে "\${target.label}" বাটনে ক্লিক করা হয়েছে।\`,
            'otp'
          );
        } catch (_e) {
          otpSubmitLockUntil = 0;
        }
      }, delayMs);
    };

    attemptClick(240, 1);
    return true;
  }

  function fillOtpInDocument(rawOtp, allowAutoSubmit, forceManual) {
    const cleanOtp = String(rawOtp || '').trim();
    if (!cleanOtp) return false;
    if (!forceManual && activeProfile && activeProfile.autoFillOtp === false) {
      return false;
    }
    if (!forceManual && cleanOtp === lastSubmittedOtp && Date.now() - lastOtpSubmittedAt < 15000) {
      return false;
    }

    const found = findOtpInputs();
    if (!found) return false;

    latestOtpCodeDisplay = cleanOtp;
    otpBarDismissed = false;
    otpBarSuppressedUntil = 0;

    if (found.kind === 'boxes') {
      cleanOtp.split('').forEach((ch, idx) => {
        if (found.inputs[idx]) {
          try { found.inputs[idx].focus({ preventScroll: true }); } catch (_e) {}
          setNativeValue(found.inputs[idx], ch);
          found.inputs[idx].dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: ch }));
          found.inputs[idx].dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: ch }));
        }
      });
    } else {
      try { found.inputs[0].focus({ preventScroll: true }); } catch (_e) {}
      setNativeValue(found.inputs[0], cleanOtp);
      found.inputs[0].dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
    }

    updateHud();
    flashHud(forceManual ? 'OTP SENT' : 'OTP OK');
    setHudHint(\`Filled OTP \${cleanOtp} (\${forceManual ? 'Manual' : 'Auto'})\`);
    if (allowAutoSubmit !== false) {
      tryClickOtpSubmit(cleanOtp, Boolean(forceManual));
    } else {
      clearOtpUiAfterSubmit('filled');
    }
    return true;
  }

  function toAsciiDigits(str) {
    const bn = '০১২৩৪৫৬৭৮৯';
    return String(str || '').replace(/[০-৯]/g, (d) => String(bn.indexOf(d)));
  }

  function parseOtpCountdownSeconds(rawText, requireTimerContext) {
    const text = toAsciiDigits(rawText).replace(/\\s+/g, ' ').trim();
    if (!text || text.length > 180) return null;
    const lower = text.toLowerCase();
    const hasCtx = /expir|resend|remaining|left|valid|otp|sms|code|wait|retry|timer|countdown|sent|মেয়াদ|রিসেন্ড|বাকি|অপেক্ষা|কোড|ওটিপি/.test(lower);

    if (/(otp|code|sms|time|মেয়াদ)\\s*(has\\s+)?(expired|শেষ)|\\bexpired\\b/.test(lower) && !/\\d\\s*:\\s*\\d/.test(lower) && !/\\d+\\s*(s|sec|second|সেকেন্ড)/.test(lower)) {
      return 0;
    }

    const mmss = text.match(/(?:^|\\D)(\\d{1,2})\\s*:\\s*([0-5]\\d)(?:\\D|$)/);
    if (mmss) {
      const mins = parseInt(mmss[1], 10);
      const secs = parseInt(mmss[2], 10);
      const total = mins * 60 + secs;
      if (total <= 900 && (mins <= 10 || hasCtx) && (!requireTimerContext || hasCtx || mins <= 5)) {
        return total;
      }
    }

    const minSec = text.match(/(\\d{1,2})\\s*(?:m|min|mins|minute|minutes|মিনিট)\\s*(\\d{1,2})\\s*(?:s|sec|secs|second|seconds|সেকেন্ড)/i);
    if (minSec) {
      const total = parseInt(minSec[1], 10) * 60 + parseInt(minSec[2], 10);
      if (total <= 900) return total;
    }

    const secOnly = text.match(/(?:^|\\D)(\\d{1,3})\\s*(?:s|sec|secs|second|seconds|সেকেন্ড)(?:\\b|$|\\))/i);
    if (secOnly && (!requireTimerContext || hasCtx)) {
      const total = parseInt(secOnly[1], 10);
      if (total >= 0 && total <= 900) return total;
    }

    const minOnly = text.match(/(?:^|\\D)(\\d{1,2})\\s*(?:m|min|mins|minute|minutes|মিনিট)(?:\\b|$)/i);
    if (minOnly && hasCtx) {
      const total = parseInt(minOnly[1], 10) * 60;
      if (total > 0 && total <= 900) return total;
    }

    return null;
  }

  function isElementActionable(el) {
    if (!el || !isVisible(el)) return false;
    if (el.disabled) return false;
    if (el.getAttribute('aria-disabled') === 'true') return false;
    if (el.classList.contains('disabled') || el.classList.contains('cursor-not-allowed') || el.classList.contains('pointer-events-none')) {
      return false;
    }
    try {
      const st = window.getComputedStyle(el);
      if (st.pointerEvents === 'none') return false;
      const op = parseFloat(st.opacity || '1');
      if (!Number.isNaN(op) && op < 0.45) return false;
    } catch (_e) {}
    return true;
  }

  function findResendOtpButton() {
    const keywords = [
      'resend otp',
      'resend sms',
      'resend code',
      'resend verification',
      'send otp again',
      'send code again',
      'send again',
      'get new otp',
      're-send',
      'resend',
      'রিসেন্ড',
      'পুনরায় পাঠান',
    ];
    const candidates = Array.from(
      document.querySelectorAll('button, a, [role="button"], input[type="button"], input[type="submit"], span[role="button"]')
    ).filter((el) => {
      if (!el || el.closest('#slot-master-pro-hud')) return false;
      return isVisible(el);
    });

    for (const kw of keywords) {
      for (const el of candidates) {
        const rawLabel = String(el.innerText || el.textContent || el.value || el.getAttribute('aria-label') || el.getAttribute('title') || '')
          .replace(/\\s+/g, ' ')
          .trim();
        const lower = rawLabel.toLowerCase();
        if (!lower || lower.length > 70) continue;
        if (lower.includes(kw)) {
          const embeddedSec = parseOtpCountdownSeconds(rawLabel, false);
          const actionable = isElementActionable(el) && !(embeddedSec !== null && embeddedSec > 0);
          return {
            btn: el,
            label: rawLabel,
            enabled: actionable,
            embeddedSec,
          };
        }
      }
    }
    return null;
  }

  function formatMmSs(totalSec) {
    const s = Math.max(0, Math.floor(Number(totalSec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return \`\${String(m).padStart(2, '0')}:\${String(r).padStart(2, '0')}\`;
  }

  function scanLiveOtpTimerState() {
    const otpInputVisible = Boolean(findOtpInputs());
    const resendInfo = findResendOtpButton();

    // If user dismissed the OTP bar OR just submitted OTP, keep bar OFF until a fresh Sign-In / Resend
    if (otpBarDismissed || Date.now() < otpBarSuppressedUntil) {
      if (!otpInputVisible && !resendInfo) {
        // Once the OTP screen itself disappears, reset dismissed flag cleanly for future OTPs
        otpBarDismissed = false;
        latestOtpCodeDisplay = '';
      }
      return {
        profileId: activeProfile?.id || '',
        active: false,
        otpInputVisible: false,
        remainingSec: 0,
        expiresAt: null,
        expired: false,
        resendAvailable: false,
        portalUrl: location.href,
        updatedAt: Date.now(),
      };
    }

    // Require an actual visible OTP input box OR Resend OTP button — never trigger from stray body text!
    if (!otpInputVisible && !resendInfo) {
      if (latestOtpCodeDisplay) {
        latestOtpCodeDisplay = '';
        if (hudRefs?.liveOtpRow) hudRefs.liveOtpRow.style.display = 'none';
      }
      return {
        profileId: activeProfile?.id || '',
        active: false,
        otpInputVisible: false,
        remainingSec: 0,
        expiresAt: null,
        expired: false,
        resendAvailable: false,
        portalUrl: location.href,
        updatedAt: Date.now(),
      };
    }

    let bestSec = null;
    let bestRaw = '';
    let bestScore = -1;

    if (resendInfo && resendInfo.embeddedSec !== null) {
      bestSec = resendInfo.embeddedSec;
      bestRaw = resendInfo.label;
      bestScore = 100;
    }

    const nodes = Array.from(
      document.querySelectorAll(
        '[class*="timer" i], [class*="countdown" i], [class*="expire" i], [class*="resend" i], [id*="timer" i], [id*="countdown" i], [id*="expire" i], form p, form span, form div, form small, form label, form button, form a, p, span, small, strong, b, label, div'
      )
    );
    const visited = new Set();
    for (const el of nodes) {
      if (!el || visited.has(el) || el.closest('#slot-master-pro-hud')) continue;
      visited.add(el);
      if (!isVisible(el)) continue;
      if (el.children && el.children.length > 4) continue;
      const txt = String(el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim();
      if (!txt || txt.length > 140) continue;

      const cls = \`\${el.className || ''} \${el.id || ''}\`.toLowerCase();
      const isTimerEl = /timer|countdown|expir|resend|otp|clock|valid/.test(cls);
      const sec = parseOtpCountdownSeconds(txt, !isTimerEl && !otpInputVisible);
      if (sec === null) continue;

      const lower = txt.toLowerCase();
      let score = 10;
      if (isTimerEl) score += 30;
      if (/expir|মেয়াদ/.test(lower)) score += 40;
      if (/resend|রিসেন্ড/.test(lower)) score += 35;
      if (/otp|sms|code|ওটিপি/.test(lower)) score += 20;
      if (/remaining|left|valid|বাকি/.test(lower)) score += 15;
      if (txt.length <= 45) score += 10;

      if (score > bestScore) {
        bestScore = score;
        bestSec = sec;
        bestRaw = txt;
      }
    }

    const remainingSec = bestSec !== null ? bestSec : 0;
    const expired =
      (bestSec !== null && bestSec === 0) ||
      Boolean(resendInfo && resendInfo.enabled && (bestSec === null || bestSec === 0));
    const resendAvailable = Boolean(resendInfo && resendInfo.enabled);

    return {
      profileId: activeProfile?.id || '',
      active: true,
      otpInputVisible,
      remainingSec,
      expiresAt: remainingSec > 0 ? Date.now() + remainingSec * 1000 : null,
      expired,
      resendAvailable,
      resendButtonText: resendInfo?.label || undefined,
      rawTimerText: bestRaw || undefined,
      portalUrl: location.href,
      updatedAt: Date.now(),
    };
  }

  function updateHudOtpBar(state) {
    if (!hudRefs?.otpBar || !hudRefs?.otpTimer || !hudRefs?.resendBtn) return;
    if (!state || !state.active || otpBarDismissed || Date.now() < otpBarSuppressedUntil) {
      hudRefs.otpBar.style.display = 'none';
      return;
    }
    hudRefs.otpBar.style.display = 'flex';
    if (state.remainingSec > 0 && !state.expired) {
      hudRefs.otpTimer.textContent = \`OTP মেয়াদ: \${formatMmSs(state.remainingSec)}\`;
      hudRefs.otpTimer.style.color = state.remainingSec <= 20 ? '#fbbf24' : '#38bdf8';
    } else if (state.expired || state.resendAvailable) {
      hudRefs.otpTimer.textContent = 'OTP মেয়াদ শেষ (00:00)';
      hudRefs.otpTimer.style.color = '#fb7185';
    } else {
      hudRefs.otpTimer.textContent = 'OTP সক্রিয়';
      hudRefs.otpTimer.style.color = '#34d399';
    }
    hudRefs.resendBtn.disabled = !state.resendAvailable;
    hudRefs.resendBtn.textContent = state.resendAvailable
      ? 'Resend OTP'
      : state.remainingSec > 0
      ? \`Resend (\${formatMmSs(state.remainingSec)})\`
      : 'Resend OTP';
    hudRefs.resendBtn.style.opacity = state.resendAvailable ? '1' : '0.45';
    hudRefs.resendBtn.style.borderColor = state.resendAvailable ? '#f59e0b' : '#334155';
    hudRefs.resendBtn.style.color = state.resendAvailable ? '#fde68a' : '#94a3b8';
  }

  function pushLiveOtpTimerState(force) {
    if (!isTopFrame || !isIvacSite || !contextAlive || !isContextValid()) return null;
    const state = scanLiveOtpTimerState();
    latestOtpTimerState = state;
    updateHudOtpBar(state);

    const sig = \`\${state.active ? 1 : 0}|\${state.otpInputVisible ? 1 : 0}|\${state.remainingSec}|\${state.expired ? 1 : 0}|\${state.resendAvailable ? 1 : 0}|\${state.resendButtonText || ''}\`;
    const now = Date.now();
    const shouldSend =
      Boolean(force) ||
      sig !== lastOtpTimerSig ||
      (state.active && now - lastOtpTimerSentAt >= 3000);

    if (shouldSend) {
      lastOtpTimerSig = sig;
      lastOtpTimerSentAt = now;
      safeSendMessage({ type: 'REPORT_LIVE_OTP_TIMER', state });
    }
    return state;
  }

  function executeResendOtpOnPage() {
    const phoneCheck = verifyPagePhoneMatchesActiveProfile(activeProfile, true);
    if (!phoneCheck.ok) {
      flashHud('WRONG PHONE');
      setHudHint(\`Blocked Resend OTP: expected \${phoneCheck.expected11}, got \${phoneCheck.entered11}\`);
      return {
        ok: false,
        reason: \`Profile mobile mismatch: only \${phoneCheck.expected11} can receive OTP for this profile (found \${phoneCheck.entered11})\`,
      };
    }

    const resendInfo = findResendOtpButton();
    if (!resendInfo) {
      flashHud('NO RESEND');
      setHudHint('Resend OTP button not visible on IVAC page yet');
      return { ok: false, reason: 'Resend OTP button not visible on live IVAC page' };
    }
    if (!resendInfo.enabled) {
      const waitSec = resendInfo.embeddedSec || latestOtpTimerState?.remainingSec || 0;
      flashHud('WAIT TIMER');
      setHudHint(waitSec > 0 ? \`Wait \${formatMmSs(waitSec)} to resend OTP\` : 'Resend OTP button is disabled on IVAC server');
      return {
        ok: false,
        waiting: true,
        remainingSec: waitSec,
        reason: waitSec > 0 ? \`Wait \${formatMmSs(waitSec)} before resending OTP\` : 'Resend OTP button still disabled on server',
      };
    }

    try {
      lastSubmittedOtp = '';
      lastUsedOtpId = '';
      lastOtpSubmittedAt = 0;
      otpSubmitLockUntil = 0;
      otpBarDismissed = false;
      otpBarSuppressedUntil = 0;
      smsSentNoticeAt = Date.now();
      resendInfo.btn.click();
      flashHud('RESEND HIT');
      setHudHint(\`Clicked "\${resendInfo.label}" · waiting new SMS OTP...\`);
      reportLiveStep(
        'otp_resend',
        \`Clicked "\${resendInfo.label}" on live IVAC server. Waiting for fresh SMS OTP...\`,
        \`লাইভ IVAC সার্ভারে "\${resendInfo.label}" বাটনে ক্লিক করা হয়েছে। নতুন SMS OTP আসার অপেক্ষায়...\`,
        'otp'
      );
      setTimeout(() => pushLiveOtpTimerState(true), 450);
      setTimeout(() => pushLiveOtpTimerState(true), 1500);
      return { ok: true, buttonLabel: resendInfo.label };
    } catch (err) {
      return { ok: false, reason: err?.message || 'Failed to click Resend OTP button' };
    }
  }

  function selectBestOption(selectEl, keywords) {
    if (!selectEl || !selectEl.options || selectEl.options.length === 0) return false;
    const cleanKeys = keywords
      .filter(Boolean)
      .map((k) => String(k).toLowerCase().trim())
      .filter((k) => k.length >= 2);
    if (cleanKeys.length === 0) return false;

    const curOpt = selectEl.options[selectEl.selectedIndex];
    if (curOpt && curOpt.value) {
      const curText = (curOpt.textContent || '').toLowerCase();
      const curVal = (curOpt.value || '').toLowerCase();
      if (!curText.includes('select') && cleanKeys.some((k) => curText.includes(k) || curVal.includes(k))) {
        return false;
      }
    }

    for (const opt of Array.from(selectEl.options)) {
      if (opt.disabled) continue;
      const text = (opt.textContent || '').toLowerCase().trim();
      const val = (opt.value || '').toLowerCase().trim();
      if (!val || text.includes('select') || text.includes('choose')) continue;
      if (cleanKeys.some((k) => text.includes(k) || val.includes(k))) {
        setNativeValue(selectEl, opt.value);
        return true;
      }
    }
    return false;
  }

  function expandIvacLocationKeywords(rawValues) {
    const aliasGroups = [
      ['dhaka', 'jamuna future park', 'jfp', 'dhaka (jfp)', 'ivac dhaka'],
      ['chattogram', 'chittagong', 'ctg'],
      ['rajshahi', 'ivac rajshahi'],
      ['sylhet', 'ivac sylhet'],
      ['khulna', 'ivac khulna'],
      ['rangpur', 'ivac rangpur'],
      ['bogura', 'bogra'],
      ['jashore', 'jessore'],
      ['barishal', 'barisal'],
      ['cumilla', 'comilla'],
      ['mymensingh', 'ivac mymensingh'],
      ['noakhali', 'ivac noakhali'],
      ['kushtia', 'ivac kushtia'],
      ['satkhira', 'ivac satkhira'],
      ['thakurgaon', 'ivac thakurgaon'],
      ['brahmanbaria', 'ivac brahmanbaria'],
    ];
    const out = [];
    const seen = new Set();
    const pushKey = (val) => {
      const k = String(val || '').toLowerCase().trim();
      if (k.length >= 2 && !seen.has(k)) {
        seen.add(k);
        out.push(k);
      }
    };
    for (const raw of rawValues) {
      if (!raw) continue;
      const base = String(raw).toLowerCase().trim();
      pushKey(base);
      const withoutIvac = base.replace(/^ivac\\s*/i, '').replace(/\\s*ivac$/i, '').trim();
      if (withoutIvac) pushKey(withoutIvac);
      for (const grp of aliasGroups) {
        if (grp.some((g) => base.includes(g) || g.includes(withoutIvac || base))) {
          for (const g of grp) pushKey(g);
        }
      }
    }
    return out;
  }

  function findIvacCardDropdownTriggers() {
    // Handles appointment.ivacbd.com custom dropdown cards ("Select a mission" / "Select your IVAC center")
    // which are often styled div/button cards without role="combobox"
    const found = { mission: null, center: null };
    const candidates = Array.from(
      document.querySelectorAll('button, [role="button"], [role="combobox"], [aria-haspopup], [tabindex="0"], div')
    ).filter((el) => {
      if (!el || !isVisible(el) || el.closest('#slot-master-pro-hud')) return false;
      const rect = el.getBoundingClientRect();
      if (rect.height < 34 || rect.height > 155 || rect.width < 140) return false;
      if (el.querySelector('select, input[type="file"]')) return false;
      const txt = String(el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim();
      if (!txt || txt.length > 120) return false;
      const lower = txt.toLowerCase();
      if (lower.includes('confirm mission') || lower.includes('ensure you select')) return false;
      const isMissionCard = lower.includes('select a mission') || lower.includes('select mission');
      const isCenterCard = lower.includes('select your ivac center') || lower.includes('select ivac center') || lower.includes('select center');
      if (!isMissionCard && !isCenterCard) return false;
      // Avoid outer wrapper containing both cards
      if (isMissionCard && isCenterCard) return false;
      return true;
    });

    // Prefer clickable buttons or innermost card container containing a chevron/svg
    const pickBest = (list) => {
      if (list.length === 0) return null;
      const sorted = [...list].sort((a, b) => {
        const aIsBtn = a.tagName === 'BUTTON' || a.getAttribute('role') === 'combobox' || a.getAttribute('role') === 'button' ? 1 : 0;
        const bIsBtn = b.tagName === 'BUTTON' || b.getAttribute('role') === 'combobox' || b.getAttribute('role') === 'button' ? 1 : 0;
        if (bIsBtn !== aIsBtn) return bIsBtn - aIsBtn;
        const aArea = a.getBoundingClientRect().width * a.getBoundingClientRect().height;
        const bArea = b.getBoundingClientRect().width * b.getBoundingClientRect().height;
        // Prefer innermost card with icon/chevron
        const aSvg = a.querySelector('svg') ? 1 : 0;
        const bSvg = b.querySelector('svg') ? 1 : 0;
        if (bSvg !== aSvg) return bSvg - aSvg;
        return aArea - bArea;
      });
      return sorted[0];
    };

    const missionCards = candidates.filter((el) => {
      const lower = String(el.innerText || el.textContent || '').toLowerCase();
      return lower.includes('select a mission') || lower.includes('select mission');
    });
    const centerCards = candidates.filter((el) => {
      const lower = String(el.innerText || el.textContent || '').toLowerCase();
      return lower.includes('select your ivac center') || lower.includes('select ivac center') || lower.includes('select center');
    });

    found.mission = pickBest(missionCards);
    found.center = pickBest(centerCards);
    return found;
  }

  function extractCardDropdownValue(el, labelPrefixPattern) {
    if (!el) return '';
    const lines = String(el.innerText || el.textContent || '')
      .split(/\\r?\\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (lines.length >= 2) {
      return lines[lines.length - 1].toLowerCase();
    }
    return String(el.innerText || el.textContent || '')
      .replace(labelPrefixPattern, '')
      .replace(/\\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function isPlaceholderDropdownVal(val) {
    const v = String(val || '').trim().toLowerCase();
    return (
      !v ||
      v === 'select' ||
      v.startsWith('select ') ||
      v.startsWith('choose ') ||
      v.includes('select ivac') ||
      v.includes('select mission') ||
      v.includes('select a mission') ||
      v.includes('select your ivac')
    );
  }

  function isMissionCenterSelectionIncomplete() {
    if (!isIvacSite) return false;
    const bodyLower = String(document.body?.innerText || '').toLowerCase();
    if (!bodyLower.includes('confirm mission') && !bodyLower.includes('select your ivac center')) {
      return false;
    }
    const cards = findIvacCardDropdownTriggers();
    if (cards.mission) {
      const mv = extractCardDropdownValue(cards.mission, /select\\s+a?\\s*mission/i);
      if (isPlaceholderDropdownVal(mv)) return true;
    }
    if (cards.center) {
      const cv = extractCardDropdownValue(cards.center, /select\\s+your\\s+ivac\\s+center/i);
      if (isPlaceholderDropdownVal(cv)) return true;
    }
    return false;
  }

  function pickVisibleDropdownOption(triggerEl, cleanKeys, allowSingleFallback) {
    const normTxt = (s) =>
      String(s || '')
        .toLowerCase()
        .replace(/[,().\\-_/]+/g, ' ')
        .replace(/\\s+/g, ' ')
        .trim();

    const selectors =
      '[role="option"], [role="menuitem"], .vs__dropdown-option, .ant-select-item-option, [data-radix-collection-item], [data-radix-popper-content-wrapper] button, [data-radix-popper-content-wrapper] div, [data-headlessui-state] button, [data-headlessui-state] li, ul li, [role="listbox"] button, [role="listbox"] div, [class*="dropdown" i] li, [class*="dropdown" i] button, [class*="dropdown" i] div, [class*="menu" i] button, [class*="menu" i] div, [class*="option" i], [class*="popover" i] button, [class*="popover" i] div, [class*="absolute" i] button, [class*="absolute" i] li, [class*="absolute" i] div';

    const trigRect = triggerEl ? triggerEl.getBoundingClientRect() : null;
    const rawOpts = Array.from(document.querySelectorAll(selectors)).filter((opt) => {
      if (!opt || opt === triggerEl || (triggerEl && (triggerEl.contains(opt) || opt.contains(triggerEl)))) {
        return false;
      }
      if (!isVisible(opt) || opt.closest('#slot-master-pro-hud')) return false;
      const rect = opt.getBoundingClientRect();
      if (rect.height < 20 || rect.height > 96 || rect.width < 55) return false;
      const ot = String(opt.innerText || opt.textContent || '').replace(/\\s+/g, ' ').trim();
      if (!ot || ot.length > 75) return false;
      const lower = normTxt(ot);
      if (
        lower.includes('confirm mission') ||
        lower.includes('select a mission') ||
        lower.includes('select your ivac') ||
        lower.includes('select ivac center') ||
        lower.includes('ensure you select') ||
        lower.includes('cannot be changed') ||
        lower === 'logout' ||
        lower === 'sign out' ||
        lower === 'home' ||
        lower === 'dashboard'
      ) {
        return false;
      }
      // Prefer leaf-ish option elements
      if (opt.querySelector('ul, table, form, [role="option"]')) return false;
      // For generic absolute/div elements, verify they look like an actual dropdown option (cursor:pointer or inside listbox/ul/popover or near trigger)
      const isExplicitOpt =
        opt.getAttribute('role') === 'option' ||
        opt.getAttribute('role') === 'menuitem' ||
        opt.tagName === 'LI' ||
        opt.tagName === 'BUTTON' ||
        Boolean(opt.closest('[role="listbox"], [role="menu"], [data-radix-popper-content-wrapper], ul'));
      if (!isExplicitOpt) {
        const st = window.getComputedStyle(opt);
        if (st.cursor !== 'pointer') return false;
        if (trigRect && (Math.abs(rect.left - trigRect.left) > 220 || rect.top < trigRect.top - 360 || rect.top > trigRect.bottom + 520)) {
          return false;
        }
      }
      return true;
    });

    // Deduplicate nested elements keeping innermost clickable option
    const leafOpts = rawOpts.filter((o) => !rawOpts.some((other) => other !== o && o.contains(other)));
    const normKeys = cleanKeys.map((k) => normTxt(k)).filter(Boolean);

    // Pass 1: exact normalized match
    for (const k of normKeys) {
      const exact = leafOpts.find((o) => normTxt(o.innerText || o.textContent) === k);
      if (exact) {
        smartClickElement(exact);
        return true;
      }
    }
    // Pass 2: includes match
    for (const k of normKeys) {
      const partial = leafOpts.find((o) => {
        const nt = normTxt(o.innerText || o.textContent);
        return nt.includes(k) || (nt.length >= 4 && k.includes(nt));
      });
      if (partial) {
        smartClickElement(partial);
        return true;
      }
    }
    // Pass 3: If only 1 genuine center option exists in an opened listbox (e.g. Rajshahi / Sylhet), select it!
    if (allowSingleFallback) {
      const listboxOpts = leafOpts.filter((o) =>
        Boolean(
          o.closest(
            '[role="listbox"], [role="menu"], [data-radix-popper-content-wrapper], ul, [class*="dropdown" i], [class*="popover" i], [class*="menu" i], [class*="absolute" i]'
          )
        )
      );
      if (listboxOpts.length === 1) {
        smartClickElement(listboxOpts[0]);
        return true;
      }
    }
    return false;
  }

  function trySelectCustomDropdowns(profile) {
    if (!profile || profile.autoSelectMission === false) return 0;
    let changed = 0;

    // 1. Dedicated handler for appointment.ivacbd.com Mission & IVAC Center card dropdowns
    const cards = findIvacCardDropdownTriggers();
    if (cards.mission) {
      const missionKeys = expandIvacLocationKeywords([profile.missionName, profile.missionId]);
      const curMission = extractCardDropdownValue(cards.mission, /select\\s+a?\\s*mission/i);
      const missionMatched = !isPlaceholderDropdownVal(curMission) && (missionKeys.length === 0 || missionKeys.some((k) => curMission.includes(k)));
      const triedAt = Number(cards.mission.getAttribute('data-sm-tried') || 0);
      if (!missionMatched && missionKeys.length > 0 && Date.now() - triedAt > 2000) {
        cards.mission.setAttribute('data-sm-tried', String(Date.now()));
        try {
          smartClickElement(cards.mission);
          const attemptMissionPick = (retryLeft) => {
            if (pickVisibleDropdownOption(cards.mission, missionKeys, false)) {
              setHudHint(\`Selected Mission: \${profile.missionName || profile.missionId}\`);
              setTimeout(() => runAutoAssistPass(true).catch(() => {}), 360);
            } else if (retryLeft > 0) {
              setTimeout(() => attemptMissionPick(retryLeft - 1), 260);
            }
          };
          setTimeout(() => attemptMissionPick(2), 200);
          return 1; // Wait for mission selection to populate IVAC center options before clicking center
        } catch (_e) {}
      }
    }

    if (cards.center) {
      const centerKeys = expandIvacLocationKeywords([
        profile.centerName,
        String(profile.centerName || '').replace(/ivac/i, '').trim(),
        profile.centerId,
        profile.missionName,
        profile.missionId,
      ]);
      const curCenter = extractCardDropdownValue(cards.center, /select\\s+your\\s+ivac\\s+center/i);
      const centerNeedsSelect = isPlaceholderDropdownVal(curCenter) || (centerKeys.length > 0 && !centerKeys.some((k) => curCenter.includes(k)));
      const triedAt = Number(cards.center.getAttribute('data-sm-tried') || 0);
      if (centerNeedsSelect && Date.now() - triedAt > 2000) {
        cards.center.setAttribute('data-sm-tried', String(Date.now()));
        try {
          smartClickElement(cards.center);
          const attemptCenterPick = (retryLeft) => {
            if (pickVisibleDropdownOption(cards.center, centerKeys, true)) {
              flashHud('CENTER OK');
              setHudHint(\`Selected IVAC Center: \${profile.centerName || profile.missionName || 'Center'}\`);
              lastAdvanceAt = 0;
              setTimeout(() => runAutoAssistPass(true).catch(() => {}), 340);
              setTimeout(() => runAutoAssistPass(true).catch(() => {}), 780);
            } else if (retryLeft > 0) {
              setTimeout(() => attemptCenterPick(retryLeft - 1), 280);
            }
          };
          setTimeout(() => attemptCenterPick(2), 220);
          return 1;
        } catch (_e) {}
      }
    }

    // 2. Standard ARIA/library custom comboboxes (Radix, AntD, MUI, Vue-Select)
    const combos = Array.from(
      document.querySelectorAll('button[role="combobox"], [aria-haspopup="listbox"], .vs__dropdown-toggle, .ant-select-selector, .MuiSelect-select')
    ).filter((el) => isVisible(el) && !el.closest('#slot-master-pro-hud'));

    for (const combo of combos) {
      if (combo === cards.mission || combo === cards.center) continue;
      const triedAt = Number(combo.getAttribute('data-sm-tried') || 0);
      if (Date.now() - triedAt < 3500) continue;

      const curTxt = String(combo.textContent || '').trim().toLowerCase();
      const ctx = \`\${getFieldContext(combo)} \${curTxt}\`;
      let keywords = [];
      let isCenterCombo = false;

      if (ctx.includes('mission') || ctx.includes('high com')) {
        keywords = expandIvacLocationKeywords([profile.missionName, profile.missionId]);
      } else if (ctx.includes('ivac') || ctx.includes('center') || ctx.includes('centre')) {
        isCenterCombo = true;
        const cleanCenter = String(profile.centerName || '').replace(/ivac/i, '').trim();
        keywords = expandIvacLocationKeywords([profile.centerName, cleanCenter, profile.centerId, profile.missionName, profile.missionId]);
      } else if (ctx.includes('visa') || ctx.includes('category')) {
        keywords = [
          profile.visaCategory,
          ...String(profile.visaCategory || '')
            .split(/[/()\\-,]+/)
            .map((s) => s.trim())
            .filter((s) => s.length >= 3),
        ]
          .filter(Boolean)
          .map((k) => String(k).toLowerCase().trim())
          .filter((k) => k.length >= 2);
      }
      if (keywords.length === 0) continue;
      if (!isPlaceholderDropdownVal(curTxt) && keywords.some((k) => curTxt.includes(k))) {
        continue;
      }

      combo.setAttribute('data-sm-tried', String(Date.now()));
      try {
        combo.click();
        setTimeout(() => {
          if (pickVisibleDropdownOption(combo, keywords, isCenterCombo)) {
            setTimeout(() => runAutoAssistPass(true).catch(() => {}), 350);
          }
        }, 220);
        changed++;
      } catch (_e) {}
    }
    return changed;
  }

  function formatDobForInput(el, isoDob) {
    const clean = String(isoDob || '').trim();
    if (!clean) return '';
    if (el.type === 'date') return clean;
    const m = clean.match(/^(\\d{4})-(\\d{2})-(\\d{2})$/);
    if (!m) return clean;
    const ctx = getFieldContext(el);
    if (ctx.includes('dd/mm/yyyy') || ctx.includes('dd-mm-yyyy')) {
      return ctx.includes('dd-mm-yyyy') ? \`\${m[3]}-\${m[2]}-\${m[1]}\` : \`\${m[3]}/\${m[2]}/\${m[1]}\`;
    }
    return clean;
  }

  function normalizePhoneForInput(el, phone) {
    const digits = String(phone || '').replace(/\\D/g, '');
    if (!digits) return '';
    const maxLen = Number(el.getAttribute('maxlength') || 0);
    const hasPrefix = hasBdPhonePrefix(el);
    const ctx = getFieldContext(el);
    const placeholderStarts1 = /^1[3-9]/.test(String(el.placeholder || '').replace(/\\D/g, ''));

    if ((hasPrefix || maxLen === 10 || placeholderStarts1) && digits.startsWith('01') && digits.length === 11) {
      return digits.slice(1);
    }
    if ((hasPrefix || maxLen === 10 || placeholderStarts1) && digits.startsWith('8801') && digits.length === 13) {
      return digits.slice(3);
    }
    if (digits.startsWith('8801') && (!maxLen || maxLen <= 11) && !ctx.includes('+880')) {
      return digits.slice(2);
    }
    return digits;
  }

  function selectPaymentProviderOnPage(profile) {
    if (!profile || !profile.paymentProvider) return false;
    const prov = String(profile.paymentProvider).toLowerCase();
    const keyMap = {
      bkash: ['bkash', 'b-kash'],
      nagad: ['nagad'],
      rocket: ['rocket', 'dbbl'],
      upay: ['upay'],
      card: ['visa', 'mastercard', 'debit', 'credit', 'card'],
    };
    const keys = keyMap[prov] || [prov];

    const radios = Array.from(document.querySelectorAll('input[type="radio"]')).filter((r) => !r.disabled);
    for (const r of radios) {
      const ctx = \`\${getFieldContext(r)} \${r.value || ''}\`.toLowerCase();
      if (keys.some((k) => ctx.includes(k))) {
        if (!r.checked) {
          r.click();
          r.dispatchEvent(new Event('change', { bubbles: true }));
          return true;
        }
        return false;
      }
    }

    const payCards = Array.from(
      document.querySelectorAll('[data-payment], [data-gateway], .payment-method, .gateway-card, button, label')
    ).filter((el) => isVisible(el) && !el.closest('#slot-master-pro-hud'));
    for (const card of payCards) {
      const text = \`\${card.textContent || ''} \${card.getAttribute('data-payment') || ''} \${card.getAttribute('data-gateway') || ''}\`.toLowerCase();
      const imgAlt = (card.querySelector('img')?.alt || '').toLowerCase();
      const combined = \`\${text} \${imgAlt}\`;
      if (combined.length < 80 && keys.some((k) => combined.includes(k))) {
        if (!card.classList.contains('active') && !card.classList.contains('selected')) {
          card.click();
          return true;
        }
      }
    }
    return false;
  }

  function fillProfileFields(profile) {
    if (!profile) return { filled: 0, missingPassword: false };
    let filled = 0;
    let missingPassword = false;

    // 1. Cascading <select> dropdowns (Mission -> IVAC Center -> Visa Category)
    if (profile.autoSelectMission !== false) {
      const selects = Array.from(document.querySelectorAll('select')).filter(isVisible);
      for (const sel of selects) {
        const firstOpt = (sel.options[0]?.textContent || '').toLowerCase();
        const ctx = \`\${getFieldContext(sel)} \${firstOpt}\`;

        if (ctx.includes('mission') || ctx.includes('high com') || ctx.includes('high_com')) {
          if (selectBestOption(sel, [profile.missionName, profile.missionId])) filled++;
        } else if (ctx.includes('ivac') || ctx.includes('center') || ctx.includes('centre')) {
          const centerClean = String(profile.centerName || '').replace(/ivac/i, '').trim();
          if (selectBestOption(sel, [profile.centerName, centerClean, profile.centerId, profile.missionId])) filled++;
        } else if (ctx.includes('visa') || ctx.includes('type') || ctx.includes('category')) {
          const visaTokens = String(profile.visaCategory || '')
            .split(/[/()\\-,]+/)
            .map((s) => s.trim())
            .filter((s) => s.length >= 3);
          if (selectBestOption(sel, [profile.visaCategory, ...visaTokens])) filled++;
        }
      }
      filled += trySelectCustomDropdowns(profile);
    }

    // 2. All visible text/email/tel/password/date inputs matched by attribute OR ancestor label text
    const inputs = Array.from(
      document.querySelectorAll('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="submit"]):not([type="button"]):not([type="file"])')
    ).filter((el) => isVisible(el) && !el.closest('#slot-master-pro-hud') && !el.closest('#slot-master-pro-login-bar'));

    const extraBgdrs = Array.isArray(profile.additionalBgdrNos) ? profile.additionalBgdrNos : [];
    let extraBgdrCursor = 0;
    const onSignInPage = /signin|sign-in|login|log-in|auth/i.test(location.pathname);

    for (const el of inputs) {
      const ctx = getFieldContext(el);

      // Skip OTP / Captcha / Search inputs in profile fill
      if (
        el.hasAttribute('data-input-otp') ||
        ctx.includes('otp') ||
        ctx.includes('verification code') ||
        ctx.includes('passcode') ||
        ctx.includes('captcha') ||
        ctx.includes('search')
      ) {
        continue;
      }

      // Handle Password input on appointment.ivacbd.com/signin
      if (isPasswordLoginInput(el, ctx)) {
        if (!String(el.value || '').trim()) {
          if (profile.portalPassword) {
            setNativeValue(el, String(profile.portalPassword));
            filled++;
          } else {
            missingPassword = true;
          }
        }
        continue;
      }

      if (String(el.value || '').trim()) continue;

      if (
        profile.bgdrNo &&
        (ctx.includes('webfile') || ctx.includes('web file') || ctx.includes('bgdr') || ctx.includes('application id'))
      ) {
        const isRepeat = ctx.includes('repeat') || ctx.includes('confirm') || ctx.includes('re-enter') || ctx.includes('again');
        const isAdditional = ctx.includes('family') || ctx.includes('member') || ctx.includes('additional') || ctx.includes('2') || ctx.includes('3') || ctx.includes('4');
        if (isAdditional && !isRepeat && extraBgdrs[extraBgdrCursor]) {
          setNativeValue(el, extraBgdrs[extraBgdrCursor++]);
        } else {
          setNativeValue(el, profile.bgdrNo);
        }
        filled++;
        continue;
      }

      if (profile.passportNo && ctx.includes('passport')) {
        setNativeValue(el, profile.passportNo);
        filled++;
        continue;
      }

      if (profile.dateOfBirth && (el.type === 'date' || ctx.includes('dob') || ctx.includes('birth'))) {
        setNativeValue(el, formatDobForInput(el, profile.dateOfBirth));
        filled++;
        continue;
      }

      if (profile.email && (el.type === 'email' || ctx.includes('email') || ctx.includes('e-mail'))) {
        setNativeValue(el, profile.email);
        filled++;
        continue;
      }

      if (
        profile.phone &&
        (el.type === 'tel' ||
          ctx.includes('mobile') ||
          ctx.includes('phone') ||
          ctx.includes('contact') ||
          ctx.includes('01x') ||
          ctx.includes('880') ||
          (onSignInPage && (ctx.includes('username') || ctx.includes('login') || ctx.includes('number') || inputs.length <= 2)))
      ) {
        setNativeValue(el, normalizePhoneForInput(el, profile.phone));
        filled++;
        continue;
      }

      if (
        profile.applicantName &&
        (ctx.includes('full name') || ctx.includes('full_name') || ctx.includes('applicant') || (ctx.includes('name') && !ctx.includes('file') && !ctx.includes('user') && !ctx.includes('father') && !ctx.includes('mother')))
      ) {
        setNativeValue(el, profile.applicantName);
        filled++;
        continue;
      }
    }

    // 3. Auto-check consent / terms / declaration checkboxes when auto-advancing
    if (autoAdvanceSteps) {
      const checkboxes = Array.from(document.querySelectorAll('input[type="checkbox"]')).filter(
        (cb) => isVisible(cb) && !cb.checked && !cb.closest('#slot-master-pro-hud')
      );
      for (const cb of checkboxes) {
        const ctx = getFieldContext(cb);
        if (
          ctx.includes('agree') ||
          ctx.includes('terms') ||
          ctx.includes('confirm') ||
          ctx.includes('declaration') ||
          ctx.includes('accept') ||
          ctx.includes('remember') ||
          cb.required
        ) {
          cb.click();
          filled++;
        }
      }
    }

    // 4. Auto-select payment gateway option if on payment screen
    if (selectPaymentProviderOnPage(profile)) {
      filled++;
    }

    return { filled, missingPassword };
  }

  function base64ToPdfFile(fileName, base64) {
    const bin = atob(String(base64 || ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new File([bytes], String(fileName || 'webfile.pdf'), {
      type: 'application/pdf',
      lastModified: Date.now(),
    });
  }

  function queryAllDeep(selector, rootNode) {
    const out = [];
    const visited = new Set();
    const walk = (root) => {
      if (!root || visited.has(root)) return;
      visited.add(root);
      try {
        const matched = root.querySelectorAll(selector);
        for (const el of Array.from(matched)) out.push(el);
        const all = root.querySelectorAll('*');
        for (const el of Array.from(all)) {
          if (el.shadowRoot && el.id !== 'slot-master-pro-hud') {
            walk(el.shadowRoot);
          }
        }
      } catch (_e) {}
    };
    walk(rootNode || document);
    return out;
  }

  function assignFilesToInput(target, filesArray) {
    const dt = new DataTransfer();
    for (const f of filesArray) dt.items.add(f);
    // Reset value & React valueTracker first so re-uploading the same PDF always fires React onChange
    try { target.value = ''; } catch (_e) {}
    try {
      const tracker = target._valueTracker;
      if (tracker && typeof tracker.setValue === 'function') tracker.setValue('');
    } catch (_e) {}
    try {
      const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'files');
      if (desc && desc.set) desc.set.call(target, dt.files);
      else target.files = dt.files;
    } catch (_e) {
      target.files = dt.files;
    }
    target.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    target.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    const dropTarget = target.closest('label, [class*="upload" i], [class*="drop" i], [role="button"], form');
    const highlightTarget =
      isVisible(target) ? target : dropTarget || target.closest('form') || target;
    try {
      highlightTarget.style.outline = '2px solid #10b981';
      setTimeout(() => { highlightTarget.style.outline = ''; }, 2800);
    } catch (_e) {}
  }

  function dispatchDropFilesToElement(dropEl, filesArray) {
    if (!dropEl || !filesArray || filesArray.length === 0) return false;
    try {
      const dt = new DataTransfer();
      for (const f of filesArray) dt.items.add(f);
      for (const evtType of ['dragenter', 'dragover', 'drop']) {
        let evt;
        try {
          evt = new DragEvent(evtType, { bubbles: true, cancelable: true, composed: true, dataTransfer: dt });
        } catch (_e) {
          evt = new Event(evtType, { bubbles: true, cancelable: true, composed: true });
        }
        try {
          if (!evt.dataTransfer || evt.dataTransfer.files.length === 0) {
            Object.defineProperty(evt, 'dataTransfer', { value: dt, configurable: true });
          }
        } catch (_e2) {}
        dropEl.dispatchEvent(evt);
      }
      try {
        dropEl.style.outline = '2px solid #10b981';
        setTimeout(() => { dropEl.style.outline = ''; }, 2800);
      } catch (_e) {}
      return true;
    } catch (_e) {
      return false;
    }
  }

  function getDisplayedApplicantCount() {
    const txt = String(document.body?.innerText || '');
    const patterns = [
      /total\\s+number\\s+of\\s+applicants\\s*[:\\-]?\\s*(\\d+)/i,
      /number\\s+of\\s+applicants\\s*[:\\-]?\\s*(\\d+)/i,
      /total\\s+applicants?\\s*[:\\-]?\\s*(\\d+)/i,
      /applicants?\\s+(?:added|uploaded|found)\\s*[:\\-]?\\s*(\\d+)/i,
      /uploaded\\s+(?:files?|pdfs?|webfiles?)\\s*[:\\-]?\\s*(\\d+)/i,
    ];
    for (const re of patterns) {
      const m = txt.match(re);
      if (m) {
        const n = parseInt(m[1], 10);
        if (!Number.isNaN(n)) return n;
      }
    }
    return null;
  }

  function isElementInsideInactiveTabOrHiddenPanel(el) {
    const isFileInput = Boolean(el && el.tagName === 'INPUT' && el.type === 'file');
    let cur = el?.parentElement || null;
    let depth = 0;
    while (cur && cur !== document.body && cur !== document.documentElement && depth < 14) {
      const role = String(cur.getAttribute?.('role') || '').toLowerCase();
      const dataState = String(cur.getAttribute?.('data-state') || '').toLowerCase();
      if (dataState === 'inactive' || dataState === 'closed') {
        return true;
      }
      const isHiddenAttr = cur.hasAttribute?.('hidden');
      const isAriaHidden = cur.getAttribute?.('aria-hidden') === 'true';
      let isCssHidden = false;
      try {
        const st = window.getComputedStyle(cur);
        isCssHidden = st.display === 'none' || st.visibility === 'hidden';
      } catch (_e) {}

      if (isFileInput) {
        // Never reject a file input merely because react-dropzone/Tailwind wraps it in a tiny hidden/sr-only <div> or <label>
        if ((role === 'tabpanel' || role === 'dialog' || cur.tagName === 'DIALOG' || cur.getAttribute?.('aria-modal') === 'true') && (isHiddenAttr || isAriaHidden || isCssHidden)) {
          return true;
        }
        // If a modal backdrop set aria-hidden="true" on the whole page container (#__next / main / body child), skip until modal closes
        if (isAriaHidden && (cur.parentElement === document.body || cur.id === '__next' || cur.tagName === 'MAIN')) {
          return true;
        }
        // Reject only if a large ancestor panel (not an immediate small file-input wrapper) is display:none / hidden
        const isSmallWrapper = depth <= 2 && cur.children.length <= 3;
        if (!isSmallWrapper && (isHiddenAttr || isCssHidden)) {
          return true;
        }
      } else {
        if (isHiddenAttr || isAriaHidden || isCssHidden) {
          return true;
        }
      }
      cur = cur.parentElement;
      depth += 1;
    }
    return false;
  }

  function isConfirmDetailsScreenPresent() {
    if (!isIvacSite) return false;
    const bodyLower = String(document.body?.innerText || '')
      .replace(/\\s+/g, ' ')
      .trim()
      .toLowerCase();
    const hasDetailsHeading =
      bodyLower.includes('please confirm your details') ||
      bodyLower.includes('confirm your details') ||
      bodyLower.includes('review your details') ||
      bodyLower.includes('review applicant details') ||
      bodyLower.includes('verify your details');
    const hasSaveAndContinueBtn = queryAllDeep('button, [role="button"], input[type="submit"], input[type="button"], a').some((el) => {
      if (!isVisible(el) || el.disabled || el.getAttribute?.('aria-disabled') === 'true') return false;
      if (el.closest?.('#slot-master-pro-hud') || el.closest?.('#slot-master-pro-login-bar')) return false;
      const t = normalizeModalBtnText(el);
      return (
        t === 'save and continue' ||
        t === 'save & continue' ||
        t === 'save and next' ||
        t === 'save & next' ||
        t.includes('save and continue') ||
        t.includes('save & continue')
      );
    });
    if (!hasDetailsHeading && !hasSaveAndContinueBtn) return false;
    // If active visible dropzone or visible upload prompt is still open on screen, not yet on details confirmation
    if (findPdfDropzoneTargets().length > 0) return false;
    return true;
  }

  function isPdfUploadScreenPresent() {
    if (!isIvacSite) return false;
    if (isConfirmDetailsScreenPresent()) return false;
    if (findPdfFileInputs().length > 0 || findPdfDropzoneTargets().length > 0) return true;
    const count = getDisplayedApplicantCount();
    if (count !== null) return true;
    const lower = String(document.body?.innerText || '').slice(0, 4000).toLowerCase();
    return (
      lower.includes('upload primary applicant') ||
      lower.includes('upload family member') ||
      lower.includes('drag and drop') ||
      lower.includes('total number of applicants')
    );
  }

  function normalizeUploadMatchToken(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/\\.pdf$/i, '')
      .replace(/[\\s_\\-.]+/g, '')
      .trim();
  }

  function isPdfItemConfirmedOnPage(pdfItem, pageTextLower, allPdfItems) {
    if (!pdfItem) return false;
    const bgdr = String(pdfItem.bgdrNo || '').trim().toLowerCase();
    // Guard against legacy synced bundles where secondary slots inherited slot 0's BGDR:
    // only trust a BGDR match if that BGDR is unique among the profile's PDF items.
    const isUniqueBgdr = (() => {
      if (!bgdr || bgdr.length < 6) return false;
      if (!Array.isArray(allPdfItems) || allPdfItems.length <= 1) return true;
      let count = 0;
      for (const other of allPdfItems) {
        if (String(other?.bgdrNo || '').trim().toLowerCase() === bgdr) count += 1;
      }
      return count === 1;
    })();
    if (isUniqueBgdr && pageTextLower.includes(bgdr)) return true;

    const fn = String(pdfItem.fileName || '').trim().toLowerCase();
    if (fn) {
      if (fn.length >= 8 && pageTextLower.includes(fn)) return true;
      const base = fn.replace(/\\.pdf$/i, '');
      if (base.length >= 8 && pageTextLower.includes(base)) return true;
      // Handle normalized spacing/dash/underscore differences on live IVAC cards
      const normBase = normalizeUploadMatchToken(fn);
      if (normBase.length >= 8) {
        const normPage = pageTextLower.replace(/[\\s_\\-.]+/g, '');
        if (normPage.includes(normBase)) return true;
      }
      // Handle short filenames (e.g. "p1.pdf", "doc.pdf") via word-boundary exact filename match
      if (fn.length >= 4 && fn.length < 8) {
        const escaped = fn.replace(/[.*+?^\${}()|[\\]\\\\]/g, '\\\\$&');
        try {
          if (new RegExp(\`(?:^|[\\\\s/\\\\\\\\:,(\\\\[])\` + escaped + \`(?=$|[\\\\s,.)\\\\]])\`, 'i').test(pageTextLower)) {
            return true;
          }
        } catch (_e) {}
      }
    }
    return false;
  }

  function isWebfileUploadIncomplete() {
    if (!isIvacSite) return false;
    if (isConfirmDetailsScreenPresent()) return false;
    if (!isPdfUploadScreenPresent()) return false;
    const count = getDisplayedApplicantCount();
    if (count === 0) return true;
    if (activePdfUploadBusy) return true;
    if (activePdfExpectedCount > 0) {
      // Strictly block leaving the upload page until ALL PDFs saved on this account are confirmed uploaded!
      if (count !== null && count < activePdfExpectedCount) return true;
      if (activePdfConfirmedCount < activePdfExpectedCount) return true;
    }
    return false;
  }

  function normalizeModalBtnText(el) {
    if (!el) return '';
    let raw = '';
    try {
      // Clone without nested SVG/title nodes so arrow icons never corrupt "Confirm" text matching
      const clone = el.cloneNode(true);
      clone.querySelectorAll?.('svg, title, desc').forEach((n) => n.remove());
      raw = clone.innerText || clone.textContent || '';
    } catch (_e) {
      raw = el.innerText || el.textContent || '';
    }
    raw = String(raw || el.value || el.getAttribute?.('aria-label') || '')
      .replace(/(?:->|=>|[→➜➔⟶▶►»›•·]+)/g, ' ')
      .replace(/\\s+/g, ' ')
      .trim()
      .toLowerCase();
    return raw;
  }

  function checkUncheckedConsentBoxesInside(scope) {
    if (!scope) return 0;
    let checked = 0;
    const nativeBoxes = Array.from(scope.querySelectorAll('input[type="checkbox"]'));
    for (const cb of nativeBoxes) {
      if (cb.checked || cb.disabled || cb.closest?.('#slot-master-pro-hud') || cb.closest?.('#slot-master-pro-login-bar')) continue;
      // Support Shadcn/Radix/Tailwind sr-only or opacity-0 checkboxes wrapped inside a visible <label>
      const enclosingLabel = cb.id
        ? scope.querySelector(\`label[for="\${CSS.escape ? CSS.escape(cb.id) : cb.id}"]\`) || cb.closest?.('label')
        : cb.closest?.('label');
      const cbVisible = isVisible(cb);
      const labelVisible = Boolean(enclosingLabel && isVisible(enclosingLabel));
      if (!cbVisible && !labelVisible) continue;
      try {
        const clickTarget = cbVisible ? cb : enclosingLabel;
        smartClickElement(clickTarget);
        if (!cb.checked) {
          cb.click();
        }
        if (!cb.checked) {
          cb.checked = true;
          cb.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
          cb.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
        } else {
          cb.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
        }
        checked += 1;
      } catch (_e) {}
    }
    const ariaBoxes = Array.from(scope.querySelectorAll('[role="checkbox"][aria-checked="false"]'));
    for (const cb of ariaBoxes) {
      if (cb.getAttribute('aria-disabled') === 'true' || cb.closest?.('#slot-master-pro-hud') || cb.closest?.('#slot-master-pro-login-bar')) continue;
      if (!isVisible(cb)) continue;
      try {
        triggerMainWorldClick(cb, { forceReact: true });
        checked += 1;
      } catch (_e) {}
    }
    return checked;
  }

  function isConfirmModalActionButton(el) {
    if (!el || el.closest?.('#slot-master-pro-hud') || el.closest?.('#slot-master-pro-login-bar')) return false;
    if (!isVisible(el) || el.disabled || el.getAttribute?.('aria-disabled') === 'true') return false;
    // Never re-click an already-active wizard tab header!
    if (
      el.getAttribute?.('role') === 'tab' &&
      (el.getAttribute?.('aria-selected') === 'true' || el.getAttribute?.('data-state') === 'active')
    ) {
      return false;
    }
    const t = normalizeModalBtnText(el);
    if (!t || t.length > 64) return false;
    // Never click cancel/close/back/download/delete/remove or raw file picker buttons
    if (
      t.includes('cancel') ||
      t.includes('close') ||
      t.includes('back') ||
      t.includes('download') ||
      t.includes('delete') ||
      t.includes('remove') ||
      t.includes('browse') ||
      t.includes('choose file') ||
      t.includes('select file') ||
      t.includes('upload pdf') ||
      t.includes('upload webfile') ||
      t.includes('upload web file') ||
      t.includes('upload primary') ||
      t.includes('upload family') ||
      t.includes('mission') ||
      t.includes('ivac center') ||
      t.includes('all information')
    ) {
      return false;
    }
    if (
      t === 'confirm' ||
      t === 'confirm now' ||
      t === 'confirm to continue' ||
      t === 'i confirm to continue' ||
      t === 'confirm & continue' ||
      t === 'confirm and continue' ||
      t === 'confirm & proceed' ||
      t === 'confirm and proceed' ||
      t === 'confirm & upload' ||
      t === 'confirm and upload' ||
      t === 'confirm to upload' ||
      t === 'proceed to upload' ||
      t === 'continue to upload' ||
      t === 'continue to webfile' ||
      t === 'save and continue' ||
      t === 'save & continue' ||
      t === 'save and next' ||
      t === 'save & next' ||
      t === 'yes, confirm' ||
      t === 'yes confirm' ||
      t === 'i confirm' ||
      t === 'i agree' ||
      t === 'agree & continue' ||
      t === 'agree and continue' ||
      t === 'accept & continue' ||
      t === 'accept and continue' ||
      t === 'continue' ||
      t === 'proceed' ||
      t === 'next' ||
      t === 'ok' ||
      t === 'okay' ||
      t === 'কনফার্ম' ||
      t === 'নিশ্চিত করুন' ||
      t.includes('confirm to continue') ||
      t.includes('confirm & continue') ||
      t.includes('confirm and continue') ||
      t.includes('confirm to upload') ||
      t.includes('proceed to upload')
    ) {
      return true;
    }
    return /^(?:confirm|i\\s+confirm|proceed|continue|save\\s+(?:and|&)\\s+continue|কনফার্ম|নিশ্চিত)\\b/.test(t) && t.length <= 44;
  }

  function handleIvacConfirmContinueModal(forceManualConfirm) {
    if (!isIvacSite || !isTopFrame) return false;
    if (!forceManualConfirm && !appEnabled) return false;
    const bodyPeek = String(document.body?.innerText || '').toLowerCase();
    const isExactFileUploadConfirmScreen =
      /file[-_]?upload|web[-_]?file|upload/i.test(String(location.pathname || '')) &&
      (bodyPeek.includes('confirm to continue') ||
        bodyPeek.includes('proceed to uploading your web') ||
        bodyPeek.includes('uploading your web files'));
    if (
      !forceManualConfirm &&
      !isExactFileUploadConfirmScreen &&
      !(autoAdvanceSteps || autoFillOnLoad || currentState === 'running')
    ) {
      return false;
    }
    if (!forceManualConfirm && Date.now() - lastConfirmModalAt < 220) return false;
    if (tryClickCustomMappedSelector('confirm_modal', 'Confirm')) {
      lastConfirmModalAt = Date.now();
      lastAdvanceAt = Date.now();
      setTimeout(() => runAutoAssistPass(true).catch(() => {}), 350);
      return true;
    }

    const matchModalText = (txt) =>
      txt.includes('confirm to continue') ||
      txt.includes('confirm & continue') ||
      txt.includes('confirm and continue') ||
      txt.includes('proceed to uploading your web files') ||
      txt.includes('proceed to uploading your webfile') ||
      txt.includes('proceed to upload') ||
      txt.includes('continue to upload') ||
      txt.includes('ready to upload') ||
      txt.includes('before uploading') ||
      txt.includes('confirm to proceed') ||
      txt.includes('click confirm') ||
      (txt.includes('uploading your web') && txt.includes('confirm'));

    const bodyTextLower = String(document.body?.innerText || '')
      .replace(/\\s+/g, ' ')
      .trim()
      .toLowerCase();
    const hasConfirmTab = queryAllDeep('[role="tab"]').some((tab) => {
      if (
        !isVisible(tab) ||
        tab.getAttribute('aria-disabled') === 'true' ||
        tab.getAttribute('aria-selected') === 'true' ||
        tab.getAttribute('data-state') === 'active'
      ) {
        return false;
      }
      const tt = normalizeModalBtnText(tab);
      return tt.includes('confirm to continue') || tt.includes('confirm & continue') || tt.includes('confirm and continue');
    });
    const hasDirectConfirmContinueBtn = queryAllDeep(
      'button, [role="button"], [role="tab"], input[type="submit"], input[type="button"], a'
    ).some((b) => {
      if (!isConfirmModalActionButton(b)) return false;
      const tt = normalizeModalBtnText(b);
      return (
        tt.includes('confirm to continue') ||
        tt.includes('confirm & continue') ||
        tt.includes('confirm and continue') ||
        tt.includes('i confirm to continue') ||
        tt.includes('confirm & proceed') ||
        tt.includes('confirm and proceed') ||
        tt.includes('proceed to upload') ||
        tt.includes('continue to upload') ||
        tt.includes('confirm to upload')
      );
    });
    // If a "Confirm to continue" button is present on screen but currently DISABLED,
    // auto-check any unchecked consent checkbox inside its enclosing card/form/modal first!
    const disabledConfirmContinueBtn = queryAllDeep(
      'button[disabled], button[aria-disabled="true"], [role="button"][aria-disabled="true"], input[type="submit"][disabled]'
    ).find((b) => {
      if (b.closest?.('#slot-master-pro-hud') || b.closest?.('#slot-master-pro-login-bar')) return false;
      const tt = normalizeModalBtnText(b);
      return (
        tt.includes('confirm to continue') ||
        tt.includes('confirm & continue') ||
        tt.includes('confirm and continue') ||
        tt.includes('proceed to upload') ||
        tt.includes('continue to upload') ||
        tt.includes('confirm to upload')
      );
    });
    if (disabledConfirmContinueBtn) {
      const scope =
        disabledConfirmContinueBtn.closest?.('[role="dialog"], [aria-modal="true"], [role="tabpanel"], form, section, main') ||
        document;
      const checkedCount =
        checkUncheckedConsentBoxesInside(scope) ||
        (scope !== document ? checkUncheckedConsentBoxesInside(document) : 0);
      if (checkedCount > 0) {
        lastConfirmModalAt = Date.now();
        setHudHint('Checked confirmation box — clicking Confirm to continue...');
        setTimeout(() => runAutoAssistPass(true).catch(() => {}), 180);
        return true;
      }
    }
    if (!matchModalText(bodyTextLower) && !hasConfirmTab && !hasDirectConfirmContinueBtn) return false;

    const clickableSelector =
      'button, [role="button"], [role="tab"], a, input[type="submit"], input[type="button"], div[class*="cursor-pointer"], div[class*="bg-orange"], div[class*="bg-emerald"], div[class*="bg-green"], div[class*="bg-primary"], div[class*="bg-blue"], span[class*="cursor-pointer"]';

    const scoreBtn = (btn) => {
      const t = normalizeModalBtnText(btn);
      const st = window.getComputedStyle(btn);
      const bg = String(st.backgroundColor || '');
      const hasVividBg = bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'rgb(255, 255, 255)';
      return (
        (t === 'confirm to continue' || t === 'confirm & continue' || t === 'confirm and continue' || t.includes('confirm to continue')
          ? 30
          : t === 'confirm'
          ? 24
          : t.includes('proceed to upload') || t.includes('continue to upload') || t.includes('confirm to upload')
          ? 26
          : t.startsWith('confirm') || t.includes('confirm & proceed') || t.includes('confirm and proceed')
          ? 18
          : 6) +
        (btn.tagName === 'BUTTON' ? 10 : btn.getAttribute?.('role') === 'tab' ? 8 : 0) +
        (hasVividBg ? 6 : 0)
      );
    };

    const findBestBtnInScope = (scope) => {
      const rawBtns = Array.from(scope.querySelectorAll(clickableSelector)).filter((b) => {
        if (!isConfirmModalActionButton(b)) return false;
        const tag = String(b.tagName || '').toLowerCase();
        if (tag === 'div' || tag === 'span') {
          if (b.querySelector('button, [role="button"], a')) return false;
          const st = window.getComputedStyle(b);
          const bg = String(st.backgroundColor || '');
          const isStyledCta =
            st.cursor === 'pointer' ||
            (bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'rgb(255, 255, 255)');
          if (!isStyledCta) return false;
        }
        return true;
      });
      if (rawBtns.length === 0) return null;
      rawBtns.sort((a, b) => {
        const sb = scoreBtn(b);
        const sa = scoreBtn(a);
        if (sb !== sa) return sb - sa;
        const zb = getEffectiveZIndex(b);
        const za = getEffectiveZIndex(a);
        if (zb !== za) return zb - za;
        const pos = a.compareDocumentPosition(b);
        return pos & Node.DOCUMENT_POSITION_FOLLOWING ? 1 : -1;
      });
      return rawBtns[0];
    };

    // Tier 1: Find the innermost high-z modal card (or inline tab/panel card) containing modal text
    let targetBtn = null;
    let targetInsideModal = false;
    const modalCandidates = [];
    const containers = queryAllDeep(
      '[role="dialog"], [aria-modal="true"], [role="tabpanel"], dialog[open], .modal, [class*="modal" i], [class*="dialog" i], [class*="popup" i], [class*="card" i], div[class*="fixed"], div[class*="z-50"], div[class*="z-40"], div[class*="rounded"], section, form'
    );
    for (const el of containers) {
      if (!isVisible(el) || el.closest?.('#slot-master-pro-hud') || el.closest?.('#slot-master-pro-login-bar')) continue;
      const txt = String(el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim().toLowerCase();
      if (!txt || txt.length > 5000 || !matchModalText(txt)) continue;
      // Check any unchecked checkbox inside this modal FIRST (often enables the Confirm button!)
      if (checkUncheckedConsentBoxesInside(el) > 0) {
        lastConfirmModalAt = Date.now();
        setTimeout(() => runAutoAssistPass(true).catch(() => {}), 150);
        return true;
      }
      const btn = findBestBtnInScope(el);
      if (!btn) continue;
      const rect = el.getBoundingClientRect();
      const isDialogLike = Boolean(
        el.matches?.('[role="dialog"], [aria-modal="true"], dialog[open], .modal, [class*="modal" i], [class*="dialog" i], [class*="popup" i]') ||
          getEffectiveZIndex(el) >= 20
      );
      modalCandidates.push({
        el,
        btn,
        isDialogLike,
        z: getEffectiveZIndex(el),
        area: Math.max(1, rect.width * rect.height),
      });
    }

    if (modalCandidates.length > 0) {
      const deduped = modalCandidates.filter(
        (c) => !modalCandidates.some((o) => o !== c && c.el.contains(o.el))
      );
      deduped.sort((a, b) => {
        if (a.isDialogLike !== b.isDialogLike) return a.isDialogLike ? -1 : 1;
        if (b.z !== a.z) return b.z - a.z;
        return a.area - b.area;
      });
      targetBtn = deduped[0].btn;
      targetInsideModal = deduped[0].isDialogLike;
    }

    // Tier 2: Direct button/tab-first fallback across document & Shadow Roots
    if (!targetBtn) {
      const allBtns = queryAllDeep(clickableSelector).filter((b) => {
        if (!isConfirmModalActionButton(b)) return false;
        if (b.tagName === 'DIV' || b.tagName === 'SPAN') {
          if (b.querySelector('button, [role="button"], a')) return false;
        }
        return true;
      });
      if (allBtns.length > 0) {
        allBtns.sort((a, b) => {
          const sb = scoreBtn(b);
          const sa = scoreBtn(a);
          if (sb !== sa) return sb - sa;
          const zb = getEffectiveZIndex(b);
          const za = getEffectiveZIndex(a);
          if (zb !== za) return zb - za;
          const pos = a.compareDocumentPosition(b);
          return pos & Node.DOCUMENT_POSITION_FOLLOWING ? 1 : -1;
        });
        targetBtn = allBtns[0];
      }
    }

    // Tier 3: Exact heading-anchored fallback for the blurred "Confirm to continue / Please confirm to proceed to uploading your web files." modal
    if (!targetBtn && (matchModalText(bodyTextLower) || isExactFileUploadConfirmScreen)) {
      const headings = queryAllDeep('h1, h2, h3, h4, p, div, span').filter((el) => {
        if (!isVisible(el) || el.closest?.('#slot-master-pro-hud') || el.closest?.('#slot-master-pro-login-bar')) return false;
        const t = String(el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim().toLowerCase();
        return (
          t === 'confirm to continue' ||
          t.includes('please confirm to proceed to uploading') ||
          t.includes('proceed to uploading your web files')
        );
      });
      for (const h of headings) {
        let anc = h.parentElement;
        for (let d = 0; d < 6 && anc && anc !== document.body; d += 1) {
          const btn = Array.from(
            anc.querySelectorAll('button, [role="button"], a, input[type="submit"], input[type="button"]')
          ).find((b) => {
            if (!isVisible(b) || b.disabled || b.getAttribute?.('aria-disabled') === 'true') return false;
            if (b.closest?.('#slot-master-pro-hud') || b.closest?.('#slot-master-pro-login-bar')) return false;
            const bt = normalizeModalBtnText(b);
            return /^(?:confirm|continue|proceed|yes|ok|কনফার্ম|নিশ্চিত)\\b/.test(bt) && !/cancel|close|back|download|delete|remove/.test(bt);
          });
          if (btn) {
            targetBtn = btn;
            targetInsideModal = true;
            break;
          }
          anc = anc.parentElement;
        }
        if (targetBtn) break;
      }
    }

    if (!targetBtn) return false;
    const chosenLabel = normalizeModalBtnText(targetBtn);
    const isExplicitPreUploadConfirm =
      targetInsideModal ||
      isExactFileUploadConfirmScreen ||
      chosenLabel.includes('confirm to continue') ||
      chosenLabel.includes('confirm & continue') ||
      chosenLabel.includes('confirm and continue') ||
      chosenLabel.includes('proceed to upload') ||
      chosenLabel.includes('continue to upload') ||
      chosenLabel.includes('confirm to upload') ||
      bodyTextLower.includes('proceed to uploading your web') ||
      bodyTextLower.includes('proceed to upload');

    // Only gate non-modal generic "confirm/continue/next" buttons when PDF upload form is actively incomplete
    if (!isExplicitPreUploadConfirm && isPdfUploadScreenPresent() && isWebfileUploadIncomplete()) {
      return false;
    }

    const clickTarget = targetBtn.closest?.('button, [role="button"], [role="tab"], a') || targetBtn;
    const nowTs = Date.now();
    if (nowTs - lastConfirmModalAt > 12000) {
      confirmModalRetryCount = 0;
    }
    confirmModalRetryCount += 1;
    lastConfirmModalAt = nowTs;
    lastAdvanceAt = nowTs;
    lastAdvanceSig = '';
    try {
      // Escalate immediately (full pointer/mouse sequence + React onClick + native el.click() + form requestSubmit)
      // so Radix/Next.js/Tailwind "Confirm →" modals on /appointment/file-upload always fire on the VERY first pass!
      triggerMainWorldClick(clickTarget, {
        forceReact: true,
        escalateAll: true,
      });
      if (clickTarget !== targetBtn) {
        triggerMainWorldClick(targetBtn, { forceReact: true, escalateAll: true });
      }
      // Fast safety native click + Enter if the modal is still visible 160ms later
      setTimeout(() => {
        try {
          if (document.contains(clickTarget) && isVisible(clickTarget) && !clickTarget.disabled) {
            smartClickElement(clickTarget);
            clickTarget.focus?.();
            clickTarget.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true, composed: true }));
            clickTarget.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true, composed: true }));
          }
        } catch (_e3) {}
      }, 160);
      // Stall escalation: after 3+ attempts on the same modal, scroll into view, click inner span/icon, and flag stuck
      if (confirmModalRetryCount >= 3) {
        try {
          clickTarget.scrollIntoView?.({ behavior: 'instant', block: 'center' });
          const innerNode = clickTarget.querySelector?.('span, div, svg');
          if (innerNode) {
            innerNode.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
          }
        } catch (_e4) {}
        reportStepDebug(
          'confirm_modal',
          'stuck',
          \`Confirm modal still open after \${confirmModalRetryCount} clicks — retrying.\`,
          \`\${confirmModalRetryCount} বার ক্লিকের পরও কনফার্ম মডাল খোলা আছে — পুনরায় চেষ্টা চলছে।\`,
          confirmModalRetryCount
        );
      }
      flashHud(confirmModalRetryCount > 1 ? \`CONFIRM #\${confirmModalRetryCount}\` : 'CONFIRMED');
      setHudHint(\`Auto-clicked "\${chosenLabel || 'Confirm to continue'}"\`);
      reportLiveStep(
        'confirm_modal',
        \`Auto-clicked "\${chosenLabel || 'Confirm to continue'}" on IVAC portal.\`,
        \`"\${chosenLabel || 'Confirm to continue'}" বাটনে স্বয়ংক্রিয়ভাবে ক্লিক করা হয়েছে।\`,
        'success'
      );
      setTimeout(() => runAutoAssistPass(true).catch(() => {}), 180);
      setTimeout(() => runAutoAssistPass(true).catch(() => {}), 450);
      return true;
    } catch (_e) {
      return false;
    }
  }

  function handleConfirmDetailsSaveAndContinue(prof) {
    if (!isIvacSite || !isTopFrame || !appEnabled) return false;
    if (!(autoAdvanceSteps || autoFillOnLoad || currentState === 'running')) return false;
    if (isSignInScreen() || hasEmptyOtpField() || hasUnsolvedCaptcha()) return false;
    const idCheck = checkLivePassportDobMismatch(prof || activeProfile);
    if (idCheck.blocked) return false;
    if (Date.now() - lastConfirmDetailsClickAt < 1100) return false;
    if (!isConfirmDetailsScreenPresent()) return false;
    if (tryClickCustomMappedSelector('confirm_details_save', 'Save & Continue')) {
      lastConfirmDetailsClickAt = Date.now();
      lastAdvanceAt = Date.now();
      setTimeout(() => runAutoAssistPass(true).catch(() => {}), 350);
      return true;
    }

    // 1. Auto-check any unchecked confirmation checkboxes on the "Please confirm your details" tab first
    const activePanel =
      queryAllDeep('[role="tabpanel"][data-state="active"], [role="tabpanel"]:not([hidden])').find((p) =>
        isVisible(p)
      ) || document;
    const checkedBoxes =
      checkUncheckedConsentBoxesInside(activePanel) ||
      (activePanel !== document ? checkUncheckedConsentBoxesInside(document) : 0);
    if (checkedBoxes > 0) {
      lastConfirmDetailsClickAt = Date.now() - 800;
      setHudHint('Checked details confirmation box...');
      setTimeout(() => runAutoAssistPass(true).catch(() => {}), 180);
      return true;
    }

    // 2. Locate the visible enabled "Save and Continue" / "Save & Continue" button
    const saveKeywords = [
      'save and continue',
      'save & continue',
      'save and next',
      'save & next',
      'confirm and continue',
      'confirm & continue',
      'confirm to continue',
    ];
    const candidates = queryAllDeep(
      'button, [role="button"], input[type="submit"], input[type="button"], a[role="button"], a.btn'
    ).filter((el) => {
      if (!isVisible(el) || el.disabled || el.getAttribute?.('aria-disabled') === 'true') return false;
      if (el.closest?.('#slot-master-pro-hud') || el.closest?.('#slot-master-pro-login-bar')) return false;
      const st = window.getComputedStyle(el);
      if (st.pointerEvents === 'none' || st.cursor === 'not-allowed' || parseFloat(st.opacity || '1') < 0.5) {
        return false;
      }
      const t = normalizeModalBtnText(el);
      if (!t || t.length > 56) return false;
      if (/cancel|back|previous|edit|delete|remove|close|download|print|upload/.test(t)) return false;
      return saveKeywords.some((kw) => t === kw || t.includes(kw));
    });

    if (candidates.length === 0) return false;
    candidates.sort((a, b) => {
      const ta = normalizeModalBtnText(a);
      const tb = normalizeModalBtnText(b);
      const sa = ta.includes('save') ? 20 : 10;
      const sb = tb.includes('save') ? 20 : 10;
      if (sb !== sa) return sb - sa;
      return getEffectiveZIndex(b) - getEffectiveZIndex(a);
    });

    const btn = candidates[0];
    const lbl = normalizeModalBtnText(btn) || 'save and continue';
    lastConfirmDetailsClickAt = Date.now();
    lastAdvanceAt = Date.now();
    lastAdvanceSig = '';
    try {
      triggerMainWorldClick(btn, { forceReact: true });
      if (btn.getAttribute?.('type') === 'submit' && btn.form && typeof btn.form.requestSubmit === 'function') {
        try {
          setTimeout(() => {
            if (document.contains(btn) && isVisible(btn) && !btn.disabled && isConfirmDetailsScreenPresent()) {
              try { btn.form.requestSubmit(btn); } catch (_e3) {}
            }
          }, 260);
        } catch (_e4) {}
      }
      flashHud('SAVED & NEXT');
      setHudHint(\`Auto-clicked "\${lbl}"\`);
      reportLiveStep(
        'confirm_details_save',
        \`Auto-clicked "\${lbl}" on "Please confirm your details" tab.\`,
        \`"Please confirm your details" ট্যাবে স্বয়ংক্রিয়ভাবে "\${lbl}" ক্লিক করা হয়েছে।\`,
        'success'
      );
      setTimeout(() => runAutoAssistPass(true).catch(() => {}), 300);
      setTimeout(() => runAutoAssistPass(true).catch(() => {}), 850);
      return true;
    } catch (_e) {
      return false;
    }
  }

  function findPdfFileInputs() {
    const allInputs = queryAllDeep('input[type="file"]').filter((el) => {
      if (el.disabled || el.closest?.('#slot-master-pro-hud')) return false;
      if (isElementInsideInactiveTabOrHiddenPanel(el)) return false;
      const accept = String(el.accept || '').toLowerCase();
      // Skip image-only photo/avatar upload inputs
      if (accept && accept.includes('image') && !accept.includes('pdf') && !accept.includes('*')) return false;
      return true;
    });
    const pdfInputs = allInputs.filter((el) => {
      const accept = String(el.accept || '').toLowerCase();
      const ctx = getFieldContext(el);
      return (
        accept.includes('pdf') ||
        ctx.includes('pdf') ||
        ctx.includes('webfile') ||
        ctx.includes('web file') ||
        ctx.includes('applicant') ||
        ctx.includes('application') ||
        ctx.includes('document')
      );
    });
    return pdfInputs.length > 0 ? pdfInputs : allInputs;
  }

  function findPdfDropzoneTargets() {
    const candidates = queryAllDeep('label, [role="button"], button, div, section').filter((el) => {
      if (!isVisible(el) || el.closest?.('#slot-master-pro-hud') || el.closest?.('#slot-master-pro-login-bar')) return false;
      const txt = String(el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim().toLowerCase();
      if (!txt || txt.length > 220) return false;
      return (
        txt.includes('upload primary applicant') ||
        txt.includes('upload family member') ||
        txt.includes('upload webfile') ||
        txt.includes('upload web file') ||
        txt.includes('upload applicant') ||
        txt.includes('upload pdf') ||
        txt.includes('drag and drop') ||
        txt.includes('drag & drop') ||
        txt.includes('click to upload') ||
        txt.includes('choose pdf') ||
        txt.includes('select pdf') ||
        txt.includes('drop your file') ||
        txt.includes('drop pdf') ||
        txt.includes('browse file') ||
        txt.includes('add webfile') ||
        (txt.includes('webfile') && (txt.includes('upload') || txt.includes('drop') || txt.includes('browse'))) ||
        (txt.includes('pdf') && (txt.includes('upload') || txt.includes('drop') || txt.includes('choose') || txt.includes('browse')))
      );
    });
    // Keep innermost matching upload card(s)
    return candidates.filter((el) => !candidates.some((other) => other !== el && el.contains(other)));
  }

  function attachPdfToFileInput(slotIndex, fileName, base64) {
    try {
      const file = base64ToPdfFile(fileName, base64);
      const spec = [{ fileName, base64 }];
      const pool = findPdfFileInputs();
      if (pool.length > 0) {
        const target = pool[Number(slotIndex)] || pool[0];
        attachFilesViaMainWorld(target, spec, false, true).then((res) => {
          if (!res || !res.ok) assignFilesToInput(target, [file]);
        }).catch(() => {
          assignFilesToInput(target, [file]);
        });
        lastPdfAttachedAt = Date.now();
        return { ok: true };
      }
      const dropzones = findPdfDropzoneTargets();
      if (dropzones.length > 0) {
        const dz = dropzones[Number(slotIndex)] || dropzones[0];
        attachFilesViaMainWorld(dz, spec, true, true).then((res) => {
          if (!res || !res.ok) dispatchDropFilesToElement(dz, [file]);
        }).catch(() => {
          dispatchDropFilesToElement(dz, [file]);
        });
        lastPdfAttachedAt = Date.now();
        return { ok: true };
      }
      return { ok: false, error: 'No PDF file upload input found on this page' };
    } catch (err) {
      return { ok: false, error: err?.message || 'PDF attach failed' };
    }
  }

  function pickNonEmptyPdfList(profile) {
    const pid = String(profile?.id || '');
    const bgdr = String(profile?.bgdrNo || '').trim().toUpperCase();
    const filterValid = (arr) => (Array.isArray(arr) ? arr.filter((item) => item && item.base64) : []);

    if (pid && cachedProfilePdfsMap && cachedProfilePdfsMap[pid]) {
      const list = filterValid(cachedProfilePdfsMap[pid].files);
      if (list.length > 0) return list;
    }
    if (cachedProfilePdfs && (!pid || cachedProfilePdfs.profileId === pid)) {
      const list = filterValid(cachedProfilePdfs.files);
      if (list.length > 0) return list;
    }
    // Fallback by BGDR match across profilePdfsMap
    if (bgdr && cachedProfilePdfsMap && typeof cachedProfilePdfsMap === 'object') {
      for (const bundle of Object.values(cachedProfilePdfsMap)) {
        const list = filterValid(bundle?.files);
        if (list.some((f) => String(f.bgdrNo || '').trim().toUpperCase() === bgdr)) {
          return list;
        }
      }
    }
    // Final fallback: if activeProfilePdfs has valid PDFs (e.g. tab bound before profile ID sync), use it
    if (cachedProfilePdfs) {
      const list = filterValid(cachedProfilePdfs.files);
      if (list.length > 0) return list;
    }
    return [];
  }

  async function getSyncedPdfsForProfile(profile) {
    const fromCache = pickNonEmptyPdfList(profile);
    if (fromCache.length > 0) return fromCache;

    const store = await safeStorageGet(['activeProfilePdfs', 'profilePdfsMap']);
    if (store?.profilePdfsMap && typeof store.profilePdfsMap === 'object') {
      cachedProfilePdfsMap = store.profilePdfsMap;
    }
    if (store?.activeProfilePdfs) {
      cachedProfilePdfs = store.activeProfilePdfs;
    }
    return pickNonEmptyPdfList(profile);
  }

  function findAddApplicantSlotButton() {
    const btns = queryAllDeep('button, [role="button"], a').filter((el) => {
      if (!isVisible(el) || el.disabled || el.getAttribute('aria-disabled') === 'true') return false;
      if (el.closest?.('#slot-master-pro-hud') || el.closest?.('#slot-master-pro-login-bar')) return false;
      const t = normalizeModalBtnText(el);
      if (!t || t.length > 52) return false;
      if (/cancel|remove|delete|close|back|download|print/.test(t)) return false;
      return /(?:add\\s+(?:another|more|new|member|family|co-?applicant|applicant|file|document|web\\s*file|pdf)|upload\\s+(?:another|more|additional|next)|next\\s+applicant|\\+\\s*(?:add|member|applicant|web\\s*file|file))/.test(t);
    });
    return btns[0] || null;
  }

  async function autoAttachProfilePdfs(profile, forceManual) {
    if (!isIvacSite || !profile) {
      activePdfExpectedCount = 0;
      activePdfConfirmedCount = 0;
      activePdfUploadBusy = false;
      return { attached: 0, hasInputs: false, incomplete: false };
    }
    if (!forceManual && (!appEnabled || !(autoFillOnLoad || autoAdvanceSteps || currentState === 'running'))) {
      return { attached: 0, hasInputs: false, incomplete: false };
    }
    if (!forceManual) {
      const idGuard = checkLivePassportDobMismatch(profile);
      if (idGuard.blocked) {
        return { attached: 0, hasInputs: true, incomplete: false, blockedByIdentity: true };
      }
    }

    let pool = findPdfFileInputs();
    const dropzones = findPdfDropzoneTargets();
    const applicantCount = getDisplayedApplicantCount();
    if (pool.length === 0 && (dropzones.length > 0 || applicantCount !== null)) {
      // Broad fallback: grab any non-image file input inside the active upload screen
      pool = queryAllDeep('input[type="file"]').filter((el) => {
        if (el.disabled || el.closest?.('#slot-master-pro-hud')) return false;
        const accept = String(el.accept || '').toLowerCase();
        if (accept && accept.includes('image') && !accept.includes('pdf') && !accept.includes('*')) return false;
        return true;
      });
    }
    if (pool.length === 0 && dropzones.length === 0 && applicantCount === null) {
      activePdfExpectedCount = 0;
      activePdfConfirmedCount = 0;
      activePdfUploadBusy = false;
      return { attached: 0, hasInputs: false, incomplete: false };
    }

    const pdfItems = await getSyncedPdfsForProfile(profile);
    activePdfExpectedCount = pdfItems.length;
    if (pdfItems.length === 0) {
      activePdfConfirmedCount = applicantCount !== null ? applicantCount : 0;
      activePdfUploadBusy = false;
      if (forceManual || Date.now() - lastNoPdfHintAt > 15000) {
        lastNoPdfHintAt = Date.now();
        setHudHint('Add Webfile PDF in Extension Profile for auto-upload');
      }
      return { attached: 0, hasInputs: true, noPdfStored: true, incomplete: applicantCount === 0 };
    }

    const pageTextLower = String(document.body?.innerText || '').toLowerCase();
    const isCurrentlyUploading =
      pageTextLower.includes('uploading...') ||
      pageTextLower.includes('processing pdf') ||
      pageTextLower.includes('verifying webfile') ||
      pageTextLower.includes('please wait while uploading');
    activePdfUploadBusy = isCurrentlyUploading;
    if (!forceManual && isCurrentlyUploading) {
      setHudHint(\`Uploading PDFs (\${Math.max(0, applicantCount ?? 0)}/\${pdfItems.length})...\`);
      return { attached: 0, hasInputs: true, incomplete: true, busy: true };
    }

    const matchedUploadErrorReason = (() => {
      if (pageTextLower.includes('too many requests') || pageTextLower.includes('rate limit') || pageTextLower.includes('429')) return 'RATE_LIMIT_429';
      if (pageTextLower.includes('file size') || pageTextLower.includes('too large') || pageTextLower.includes('413')) return 'FILE_SIZE';
      if (pageTextLower.includes('invalid pdf') || pageTextLower.includes('unsupported format')) return 'INVALID_PDF';
      if (pageTextLower.includes('appointment not found') || pageTextLower.includes('webfile not found')) return 'APPOINTMENT_NOT_FOUND';
      if (pageTextLower.includes('session expired') || pageTextLower.includes('please login')) return 'SESSION_EXPIRED';
      if (pageTextLower.includes('timed out') || pageTextLower.includes('timeout')) return 'TIMEOUT';
      if (pageTextLower.includes('failed to upload') || pageTextLower.includes('upload failed') || pageTextLower.includes('could not upload')) return 'UPLOAD_FAILED';
      if (pageTextLower.includes('something went wrong') || pageTextLower.includes('try again')) return 'SERVER_5XX';
      return '';
    })();
    const hasUploadErrorMsg = Boolean(matchedUploadErrorReason);

    const pid = String(profile.id || 'default');
    const pathKey = String(location.pathname || '/');
    const confirmedItems = pdfItems.filter((item) => isPdfItemConfirmedOnPage(item, pageTextLower, pdfItems));
    const confirmedCount = Math.max(
      confirmedItems.length,
      applicantCount !== null ? applicantCount : 0
    );
    activePdfConfirmedCount = confirmedCount;

    // ALL PDFs on this account are confirmed uploaded -> release strict gate!
    if (!forceManual && confirmedCount >= pdfItems.length) {
      webfileRetryCount = 0;
      activePdfUploadBusy = false;
      setHudHint(\`All \${pdfItems.length}/\${pdfItems.length} PDFs uploaded ✓\`);
      return { attached: 0, hasInputs: true, incomplete: false, allUploaded: true, confirmedCount, expectedCount: pdfItems.length };
    }

    // Build exact list of missing PDFs still NOT confirmed uploaded on the page
    let missingItems = pdfItems.filter((item) => !isPdfItemConfirmedOnPage(item, pageTextLower, pdfItems));
    if (missingItems.length === 0 && applicantCount !== null && applicantCount < pdfItems.length) {
      // Fallback if page hides filenames/BGDRs: slice starting after applicantCount
      missingItems = pdfItems.slice(Math.max(0, applicantCount));
    }

    if (forceManual) {
      webfileRetryCount = 0;
      pdfUploadItemStates.clear();
      for (const k of Array.from(attachedPdfKeys)) {
        if (k.startsWith(\`\${pathKey}|\`)) attachedPdfKeys.delete(k);
      }
      missingItems = [...pdfItems];
    }

    // If fewer dedicated file inputs exist than total PDFs, click "+ Add Applicant / Family Member"
    // so the live portal opens the next upload slot for PDF #2, #3, #4.
    if (
      missingItems.length > 0 &&
      pool.length > 0 &&
      !pool[0].multiple &&
      confirmedCount > 0 &&
      pool.length < pdfItems.length &&
      Date.now() - lastAddMemberClickAt > 750
    ) {
      const addBtn = findAddApplicantSlotButton();
      if (addBtn) {
        lastAddMemberClickAt = Date.now();
        triggerMainWorldClick(addBtn, { forceReact: true, escalateAll: true });
        setHudHint(\`Adding slot for PDF \${confirmedCount + 1}/\${pdfItems.length}...\`);
        setTimeout(() => runAutoAssistPass(true).catch(() => {}), 150);
        return { attached: 0, hasInputs: true, incomplete: true, confirmedCount, expectedCount: pdfItems.length };
      }
    }

    const now = Date.now();
    // Ultra-fast PDF upload retry/advance pacing (zero sluggish 3s stalls!)
    const baseRetryWaitMs = hasUploadErrorMsg ? 650 : 950;
    const retryWaitMs = Math.max(420, Math.round(baseRetryWaitMs * (0.85 + Math.random() * 0.25)));
    let attached = 0;
    let retriedAny = false;

    const uploadOneItem = async (pdfItem, slotIdxHint) => {
      const itemKey = \`\${pathKey}|\${pid}|\${pdfItem.fileId || pdfItem.slotIndex || 0}|\${pdfItem.fileName || 'pdf'}\`;
      const prevSt = pdfUploadItemStates.get(itemKey) || { attempts: 0, lastAt: 0 };
      if (!forceManual && prevSt.attempts > 0 && now - prevSt.lastAt < retryWaitMs) {
        return false;
      }
      if (!forceManual && prevSt.attempts >= 15) {
        return false;
      }
      const nextAttempt = prevSt.attempts + 1;
      const useDrop =
        (pool.length === 0 && dropzones.length > 0) ||
        (nextAttempt > 1 && nextAttempt % 2 === 0 && dropzones.length > 0);
      const spec = [{ fileName: pdfItem.fileName, base64: pdfItem.base64 }];
      try {
        let ok = false;
        if (useDrop) {
          const dz = dropzones[Math.min(slotIdxHint, dropzones.length - 1)] || dropzones[0];
          const mainRes = await attachFilesViaMainWorld(dz, spec, true, nextAttempt >= 2);
          if (mainRes && mainRes.ok) {
            ok = true;
          } else {
            const file = base64ToPdfFile(pdfItem.fileName, pdfItem.base64);
            ok = dispatchDropFilesToElement(dz, [file]);
          }
        } else if (pool.length > 0) {
          const target = pool[Math.min(slotIdxHint, pool.length - 1)] || pool[0];
          // Attach in MAIN world first so Next.js/Zod/React Hook Form receives genuine window.File & _valueTracker reset
          const mainRes = await attachFilesViaMainWorld(target, spec, false, nextAttempt >= 2);
          if (mainRes && mainRes.ok) {
            ok = true;
          } else {
            const file = base64ToPdfFile(pdfItem.fileName, pdfItem.base64);
            assignFilesToInput(target, [file]);
            ok = true;
          }
        }
        if (ok) {
          pdfUploadItemStates.set(itemKey, { attempts: nextAttempt, lastAt: Date.now() });
          attachedPdfKeys.add(itemKey);
          if (nextAttempt > 1) {
            retriedAny = true;
            webfileRetryCount += 1;
          }
          return true;
        }
      } catch (_e) {}
      pdfUploadItemStates.set(itemKey, { attempts: nextAttempt, lastAt: Date.now() });
      return false;
    };

    if (pool.length === 1 && pool[0].multiple && missingItems.length > 0) {
      // Multi-file input: try sending all missing PDFs once; if a subsequent retry is needed because
      // the live server only processed e.target.files[0], switch cleanly to one-by-one sequential upload!
      const batchKey = \`\${pathKey}|\${pid}|multi|\${missingItems.map((p) => p.fileId || p.fileName).join(',')}\`;
      const prevBatchSt = pdfUploadItemStates.get(batchKey) || { attempts: 0, lastAt: 0 };
      let latestMultiAt = prevBatchSt.lastAt || 0;
      let multiTriedBefore = prevBatchSt.attempts > 0;
      for (const [k, st] of pdfUploadItemStates.entries()) {
        if (k.startsWith(\`\${pathKey}|\${pid}|multi|\`)) {
          multiTriedBefore = true;
          if (st && st.lastAt > latestMultiAt) latestMultiAt = st.lastAt;
        }
      }
      if (multiTriedBefore && !forceManual) {
        if (now - latestMultiAt >= retryWaitMs) {
          const nextItem = missingItems[0];
          if (await uploadOneItem(nextItem, 0)) attached += 1;
        }
      } else if (forceManual || prevBatchSt.attempts === 0) {
        try {
          const specs = missingItems.map((item) => ({ fileName: item.fileName, base64: item.base64 }));
          const mainRes = await attachFilesViaMainWorld(pool[0], specs, false, prevBatchSt.attempts >= 1);
          if (!mainRes || !mainRes.ok) {
            const files = missingItems.map((item) => base64ToPdfFile(item.fileName, item.base64));
            assignFilesToInput(pool[0], files);
          }
          pdfUploadItemStates.set(batchKey, { attempts: prevBatchSt.attempts + 1, lastAt: Date.now() });
          attached = specs.length;
        } catch (_e) {}
      }
    } else if (pool.length >= pdfItems.length && missingItems.length > 0) {
      // Dedicated input slot per PDF: upload ONE missing PDF per pass sequentially so React/Next.js
      // upload handlers never race, abort, or overwrite PDF #2/#3/#4 during simultaneous onChange calls!
      const nextItem = missingItems[0];
      const idx = Math.max(0, pdfItems.indexOf(nextItem));
      if (await uploadOneItem(nextItem, idx)) {
        attached += 1;
      } else {
        // Only skip ahead if the first missing item has exhausted max retries — never jump over
        // an item that is still processing inside its active cooldown window.
        const firstKey = \`\${pathKey}|\${pid}|\${nextItem.fileId || nextItem.slotIndex || 0}|\${nextItem.fileName || 'pdf'}\`;
        const firstSt = pdfUploadItemStates.get(firstKey) || { attempts: 0, lastAt: 0 };
        if (firstSt.attempts >= 15) {
          for (let m = 1; m < missingItems.length; m += 1) {
            const altItem = missingItems[m];
            const altIdx = Math.max(0, pdfItems.indexOf(altItem));
            if (await uploadOneItem(altItem, altIdx)) {
              attached += 1;
              break;
            }
          }
        }
      }
    } else if (missingItems.length > 0) {
      // Single non-multiple input or fewer inputs than PDFs: strictly upload the NEXT missing PDF one-by-one until ALL are confirmed!
      const nextItem = missingItems[0];
      const slotIdx = Math.min(Math.max(0, pdfItems.indexOf(nextItem)), Math.max(0, pool.length - 1));
      if (await uploadOneItem(nextItem, slotIdx)) attached += 1;
    }

    if (attached > 0) {
      lastPdfAttachedAt = Date.now();
      const progressLabel = \`\${Math.min(pdfItems.length, confirmedCount + attached)}/\${pdfItems.length}\`;
      const reasonTag = matchedUploadErrorReason ? \` [\${matchedUploadErrorReason}]\` : '';
      flashHud(retriedAny ? \`RETRY PDF \${progressLabel}\${reasonTag}\` : \`PDF \${progressLabel}\`);
      setHudHint(
        retriedAny
          ? \`Retrying missing PDF (\${progressLabel})\${reasonTag} — waiting all \${pdfItems.length}...\`
          : \`Uploading Webfile PDF \${progressLabel}...\`
      );
      reportLiveStep(
        'pdf_upload',
        retriedAny
          ? \`Auto-retrying Webfile PDF upload (\${progressLabel})\${reasonTag} until all \${pdfItems.length} PDFs succeed.\`
          : \`Auto-uploaded Webfile PDF (\${progressLabel}) on IVAC portal.\`,
        retriedAny
          ? \`মিসিং Webfile PDF পুনরায় অটো-আপলোড করা হচ্ছে (\${progressLabel})\${reasonTag} — সব \${pdfItems.length}টি আপলোড না হওয়া পর্যন্ত পরবর্তী পেজে যাবে না।\`
          : \`লাইভ IVAC পেজে Webfile PDF অটো-আপলোড হয়েছে (\${progressLabel})।\`,
        retriedAny ? 'warn' : 'success'
      );
    } else if (confirmedCount < pdfItems.length) {
      const waitTag = matchedUploadErrorReason ? \` [\${matchedUploadErrorReason}]\` : '';
      setHudHint(\`Waiting PDF upload (\${confirmedCount}/\${pdfItems.length})\${waitTag} — retrying...\`);
    }

    return {
      attached,
      hasInputs: true,
      incomplete: confirmedCount < pdfItems.length,
      confirmedCount,
      expectedCount: pdfItems.length,
    };
  }

  // Silenced: alarm rings ONLY when slot is confirmed and payment page opens
  function playUrgentCaptchaBeep() {
    return;
  }

  function detectServerErrorCode() {
    if ((!isIvacSite && !isPaymentGatewaySite) || !isTopFrame) return '';
    // Never treat an interactive Captcha screen as a reloadable error page
    if (hasUnsolvedCaptcha()) return '';
    const title = String(document.title || '').toLowerCase();
    const bodyText = String(document.body?.innerText || '').replace(/\\s+/g, ' ').trim();
    const lower = \`\${title} \${bodyText.slice(0, 1400)}\`.toLowerCase();

    if (/\\b408\\b|request time[- ]?out/.test(lower)) return '408';
    if (/\\b429\\b|too many requests|rate limit(?:ed)?(?:\\s+exceeded)?/.test(lower)) return '429';
    if (/\\b502\\b|bad gateway/.test(lower)) return '502';
    if (/\\b503\\b|service unavailable|temporarily unavailable/.test(lower)) return '503';
    if (/\\b504\\b|gateway time[- ]?out/.test(lower)) return '504';
    if (/\\b520\\b|\\b521\\b|\\b522\\b|\\b523\\b|\\b524\\b|cloudflare ray id|error 52\\d/.test(lower)) {
      const m = lower.match(/\\b(52\\d)\\b/);
      return m ? m[1] : 'CF-52X';
    }
    if (
      /application error: a client-side exception|500 internal server error|error establishing a database connection|internal server error/.test(lower) &&
      bodyText.length < 1800
    ) {
      return '500';
    }
    if (
      (/under maintenance|maintenance mode|site is temporarily down|server is (?:too )?busy|high traffic|too many users|সার্ভার ব্যস্ত|রক্ষণাবেক্ষণ|সাময়িকভাবে বন্ধ/.test(lower)) &&
      bodyText.length < 1000
    ) {
      return 'MAINT';
    }
    if (
      (lower.includes('checking your browser') || lower.includes('just a moment')) &&
      bodyText.length < 400
    ) {
      return 'CF-WAIT';
    }
    if (
      isIvacSite &&
      document.readyState === 'complete' &&
      document.visibilityState === 'visible' &&
      bodyText.length === 0 &&
      location.pathname &&
      location.pathname !== '/'
    ) {
      if (!blankPageDetectedAt) {
        blankPageDetectedAt = Date.now();
        return '';
      }
      if (Date.now() - blankPageDetectedAt >= 3200) {
        blankPageDetectedAt = 0;
        return 'BLANK';
      }
      return '';
    }
    blankPageDetectedAt = 0;
    return '';
  }

  function checkAndRecoverServerError() {
    if ((!isIvacSite && !isPaymentGatewaySite) || !isTopFrame || !appEnabled) return false;
    const code = detectServerErrorCode();
    if (!code) {
      serverErrorActiveCode = '';
      if (serverErrorReloadTimer) {
        clearTimeout(serverErrorReloadTimer);
        serverErrorReloadTimer = null;
      }
      try {
        if (sessionStorage.getItem('smp_err_retry_count')) {
          sessionStorage.removeItem('smp_err_retry_count');
        }
      } catch (_e) {}
      return false;
    }

    serverErrorActiveCode = code;
    reportStuckPageUrl(
      'http_' + code,
      \`Stuck (\${code})\`,
      \`পেজ আটকে গেছে (\${code})\`
    );
    if (serverErrorReloadTimer) return true;

    let retries = 0;
    try {
      retries = Number(sessionStorage.getItem('smp_err_retry_count') || '0');
    } catch (_e) {}
    if (retries >= 18) {
      setHudHint(\`Error \${code} — max auto-reloads reached (click reload)\`);
      reportLiveTabStage('error_recovery', code, retries);
      return true;
    }

    const nextRetries = retries + 1;
    const hostPathLower = \`\${location.hostname}\${location.pathname}\`.toLowerCase();
    const isPaymentContext =
      isPaymentGatewaySite ||
      /pay|payment|checkout|gateway|bkash|nagad|sslcommerz|shurjopay/.test(hostPathLower);
    const shouldRestoreCookiesFirst =
      isPaymentContext &&
      slotLockConfig?.preserveSessionCookieOnLock !== false &&
      slotLockConfig?.autoRetryPaymentLoad !== false;

    const baseDelayMs = code === 'CF-WAIT'
      ? 12000
      : code === '429'
      ? Math.min(14000, 8500 + retries * 1500)
      : code === 'MAINT'
      ? Math.min(16000, 9500 + retries * 1500)
      : code === 'BLANK'
      ? 3800
      : shouldRestoreCookiesFirst
      ? Math.min(4200, 1200 + retries * 650)
      : Math.min(5500, 1800 + retries * 650);
    // Apply ±22% jitter so multiple open IVAC tabs never reload in lockstep
    const delayMs = code === 'CF-WAIT'
      ? Math.round(baseDelayMs + Math.random() * 3200)
      : code === '429' || code === 'MAINT'
      ? Math.round(baseDelayMs + Math.random() * 2800)
      : Math.max(1100, Math.round(baseDelayMs * (0.78 + Math.random() * 0.44)));
    const delaySec = (delayMs / 1000).toFixed(1);
    flashHud(shouldRestoreCookiesFirst ? \`PAY ERR \${code}\` : \`ERR \${code}\`);
    setHudHint(
      shouldRestoreCookiesFirst
        ? \`Payment load error \${code} — restoring session cookies & retrying in \${delaySec}s (#\${nextRetries})\`
        : \`Error \${code} detected — jitter reload in \${delaySec}s (#\${nextRetries}/18)\`
    );
    reportLiveTabStage('error_recovery', code, nextRetries);
    reportLiveStep(
      'error_recovery',
      shouldRestoreCookiesFirst
        ? \`Payment page returned \${code} — restoring preserved session cookies & retrying in \${delaySec}s (#\${nextRetries}).\`
        : \`IVAC server returned \${code} — jittered auto-reload in \${delaySec}s (retry #\${nextRetries}/18).\`,
      shouldRestoreCookiesFirst
        ? \`পেমেন্ট পেজ লোডে \${code} ত্রুটি — কপি রাখা সেশন কুকি রিস্টোর করে \${delaySec} সেকেন্ডে পুনরায় ট্রাই হচ্ছে (#\${nextRetries})।\`
        : \`IVAC সার্ভারে \${code} এরর এসেছে — \${delaySec} সেকেন্ডে জিটার অটো রিলোড হচ্ছে (চেষ্টা #\${nextRetries}/১৮)।\`,
      'warn'
    );
    // Live Auto-Failover on repeated Cloudflare / 403 / 429 / 503 / server errors (never during active payment)
    const isCfOrRateBlock = code === '403' || code === '429' || code === '503' || code === 'CF-WAIT';
    if (
      !isPaymentContext &&
      activeProfile &&
      activeProfile.autoFailoverOnBlock !== false &&
      currentState === 'running' &&
      ((isCfOrRateBlock && nextRetries >= 2) || nextRetries >= 4)
    ) {
      requestLiveAutoFailover(
        activeProfile,
        isCfOrRateBlock ? 'cloudflare_block' : 'tab_error',
        \`Live IVAC error \${code} (#\${nextRetries}) — auto-switching to verified standby profile\`,
        \`লাইভ IVAC ত্রুটি \${code} (#\${nextRetries}) — ভেরিফায়েড স্ট্যান্ডবাই প্রোফাইলে অটো-সুইচ হচ্ছে\`,
        false
      );
    }
    serverErrorReloadTimer = setTimeout(() => {
      serverErrorReloadTimer = null;
      try {
        sessionStorage.setItem('smp_err_retry_count', String(nextRetries));
      } catch (_e) {}
      if (shouldRestoreCookiesFirst && isContextValid()) {
        try {
          chrome.runtime.sendMessage(
            {
              type: 'RESTORE_PAYMENT_SESSION_AND_RETRY',
              errorCode: code,
              url: location.href,
            },
            (resp) => {
              void chrome.runtime.lastError;
              if (!resp || !resp.ok) {
                location.reload();
              }
            }
          );
          return;
        } catch (_e) {}
      }
      location.reload();
    }, delayMs);
    return true;
  }

  function computeCurrentTabStage() {
    if (serverErrorActiveCode) return 'error_recovery';
    if (hasUnsolvedCaptcha()) return 'captcha';
    if (findOtpInputs()) return 'otp';
    if (isSignInScreen()) return 'signin';
    if (findVisibleIvacNoticeModals().length > 0) return 'notice';
    if (findPdfFileInputs().length > 0) return 'pdf_upload';
    const hostPath = \`\${location.hostname}\${location.pathname}\`.toLowerCase();
    if (
      hostPath.includes('payment') ||
      hostPath.includes('bkash') ||
      hostPath.includes('nagad') ||
      hostPath.includes('sslcommerz') ||
      /pay now|proceed to payment|bkash|nagad/.test(String(document.body?.innerText || '').slice(0, 1500).toLowerCase())
    ) {
      return 'payment';
    }
    if (findActionButton(['take your appointment', 'take appointment', 'book your appointment'])) {
      return 'landing';
    }
    if (/slot|time|appointment date|select date/.test(String(document.body?.innerText || '').slice(0, 2000).toLowerCase())) {
      return 'slot_check';
    }
    return 'form_fill';
  }

  let baseDocumentTitle = '';
  let lastAppliedTabTitle = '';

  function syncDynamicTabTitle(stage) {
    try {
      if (!isTopFrame) return;
      if (!isIvacSite && !isPaymentGatewaySite) return;
      const curTitle = String(document.title || '').trim();
      const cleaned = curTitle.replace(/^\\[[^\\]]{1,40}\\]\\s*/, '').trim();
      if (cleaned && cleaned !== baseDocumentTitle) {
        baseDocumentTitle = cleaned;
      }
      const profNameRaw = String(activeProfile?.label || activeProfile?.applicantName || '').trim();
      const profShort = profNameRaw ? profNameRaw.slice(0, 14) : 'IVAC';
      const st = String(stage || currentTabStage || (isPaymentGatewaySite ? 'payment' : 'idle')).toLowerCase();
      const stageBadgeMap = {
        payment: 'PAY',
        slot_check: 'SLOT',
        otp: 'OTP',
        captcha: 'CAPTCHA',
        pdf_upload: 'PDF',
        error_recovery: 'ERR',
        signin: 'LOGIN',
        notice: 'NOTICE',
        form_fill: 'FORM',
        landing: 'READY',
      };
      const stageBadge =
        stageBadgeMap[st] || (currentState === 'running' ? 'RUN' : 'IDLE');
      const nextTitle = \`[\${profShort} · \${stageBadge}] \${baseDocumentTitle || location.hostname}\`;
      if (nextTitle !== lastAppliedTabTitle && document.title !== nextTitle) {
        lastAppliedTabTitle = nextTitle;
        document.title = nextTitle;
      }
    } catch (_e) {}
  }

  function reportLiveTabStage(stageOverride, errorCode, retryCount) {
    if (!isIvacSite || !isTopFrame || !isContextValid()) return;
    const stage = stageOverride || computeCurrentTabStage();
    currentTabStage = stage;
    syncDynamicTabTitle(stage);
    if (stage === 'payment' && !paymentHudMounted) {
      mountPaymentCheckoutHud();
    }
    const pid = String(activeProfile?.id || '');
    const pLabel = String(activeProfile?.label || '');
    const sig = \`\${stage}|\${pid}|\${location.pathname}|\${errorCode || ''}|\${captchaPaused ? 1 : 0}\`;
    const now = Date.now();
    if (sig === lastTabStageSig && now - lastTabStageSentAt < 4500) {
      updateHudStepTracker(stage);
      return;
    }
    lastTabStageSig = sig;
    lastTabStageSentAt = now;
    updateHudStepTracker(stage);
    // Track authenticated session state to detect sudden pre-drop logouts
    if (
      stage === 'notice' ||
      stage === 'landing' ||
      stage === 'pdf_upload' ||
      stage === 'form_fill' ||
      stage === 'slot_check' ||
      stage === 'payment'
    ) {
      try {
        sessionStorage.setItem('smp_was_authed', '1');
      } catch (_e) {}
      if (sessionLogoutNotifiedAt > 0) {
        sessionLogoutNotifiedAt = 0;
        safeSendMessage({ type: 'CLEAR_SESSION_LOGOUT_ALERT' });
      }
    } else if (stage === 'signin') {
      let wasAuthed = false;
      try {
        wasAuthed = sessionStorage.getItem('smp_was_authed') === '1';
      } catch (_e) {}
      if (wasAuthed && now - sessionLogoutNotifiedAt > 15000) {
        sessionLogoutNotifiedAt = now;
        try {
          sessionStorage.removeItem('smp_was_authed');
        } catch (_e) {}
        playUrgentCaptchaBeep();
        flashHud('SESSION OUT!');
        setHudHint('Session logged out — click Sign-In now!');
        safeSendMessage({
          type: 'SESSION_LOGOUT_DETECTED',
          profileId: pid,
          profileLabel: pLabel,
          url: location.href,
          reason: 'IVAC session expired and returned to Sign-In screen',
        });
        reportLiveStep(
          'session_logout',
          \`Session logged out on "\${pLabel || 'IVAC Tab'}" — re-sign-in immediately before drop!\`,
          \`"\${pLabel || 'IVAC ট্যাব'}"-এ সেশন লগআউট হয়ে গেছে — ড্রপের আগে এখনই পুনরায় সাইন-ইন করুন!\`,
          'warn'
        );
      }
    }
    safeSendMessage({
      type: 'REPORT_TAB_STAGE',
      profileId: pid,
      profileLabel: pLabel,
      stage,
      url: location.href,
      hostname: location.hostname,
      hint: lastHudHint,
      captchaActive: Boolean(captchaPaused || stage === 'captcha'),
      errorCode: errorCode || '',
      retryCount: retryCount || 0,
    });
  }

  // ---- Live bKash / Nagad / SSLCommerz Checkout Auto-Fill & 3:00 Session Countdown HUD ----
  function getActivePaymentWalletNumber() {
    const rawNum = String(
      activeProfile?.paymentWalletNumber || activeProfile?.simPhone || activeProfile?.phone || ''
    ).replace(/[^\\d]/g, '');
    return rawNum.length >= 11 ? rawNum.slice(-11) : rawNum;
  }

  function autoFillPaymentWalletNumber(force) {
    if (!isPaymentGatewaySite && computeCurrentTabStage() !== 'payment') return false;
    if (paymentWalletFilled && !force) return false;
    const wallet11 = getActivePaymentWalletNumber();
    if (wallet11.length < 10) return false;

    const inputs = Array.from(
      document.querySelectorAll('input[type="tel"], input[type="text"], input[type="number"], input:not([type])')
    ).filter((el) => {
      if (!isVisible(el) || el.disabled || el.readOnly) return false;
      const ctx = getFieldContext(el).toLowerCase();
      if (/otp|code|pin|password|pass|cvv|captcha/.test(ctx)) return false;
      return /bkash|nagad|wallet|account|mobile|phone|number|01x|017|018|019|016|015|013|014/.test(ctx);
    });

    if (inputs.length === 0) return false;
    const target = inputs[0];
    if (!force && String(target.value || '').trim().length >= 10) {
      paymentWalletFilled = true;
      return false;
    }
    setNativeValue(target, wallet11);
    target.focus();
    paymentWalletFilled = true;
    reportLiveStep(
      'payment_autofill',
      \`Auto-filled \${location.hostname} wallet number (\${wallet11.slice(0, 5)}****\${wallet11.slice(-2)}).\`,
      \`\${location.hostname} পেমেন্ট পেজে ওয়ালেট নাম্বার (\${wallet11.slice(0, 5)}****\${wallet11.slice(-2)}) অটো বসানো হয়েছে।\`,
      'payment'
    );
    return true;
  }

  function focusPaymentPinInput() {
    const candidates = Array.from(
      document.querySelectorAll(
        'input[type="password"], input[name*="pin" i], input[id*="pin" i], input[placeholder*="pin" i]'
      )
    ).filter((el) => isVisible(el) && !el.disabled && !el.readOnly);
    if (candidates.length === 0) return false;
    const target = candidates[0];
    try {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (_e) {}
    target.focus();
    if (typeof target.select === 'function') {
      try {
        target.select();
      } catch (_e) {}
    }
    const prevOutline = target.style.outline;
    const prevOffset = target.style.outlineOffset;
    target.style.outline = '2px solid #10b981';
    target.style.outlineOffset = '2px';
    setTimeout(() => {
      try {
        target.style.outline = prevOutline;
        target.style.outlineOffset = prevOffset;
      } catch (_e) {}
    }, 1800);
    return true;
  }

  function clickPaymentConfirmButton() {
    const btns = Array.from(
      document.querySelectorAll('button, input[type="submit"], input[type="button"], a[role="button"]')
    ).filter((el) => {
      if (!isVisible(el) || el.disabled) return false;
      if (el.getAttribute('aria-disabled') === 'true') return false;
      const text = String(el.innerText || el.textContent || el.value || el.getAttribute('aria-label') || '')
        .replace(/\\s+/g, ' ')
        .trim()
        .toLowerCase();
      if (!text || text.length > 42) return false;
      if (/cancel|close|back|resend|reset|change|edit|clear|no\\b/.test(text)) return false;
      return /^(confirm|proceed|verify|submit|pay\\b|pay now|next|continue|ok\\b)/.test(text) ||
        /\\b(confirm|proceed|verify|pay now|submit payment)\\b/.test(text);
    });
    if (btns.length === 0) return '';
    const target = btns[0];
    const label = String(target.innerText || target.textContent || target.value || 'Confirm')
      .replace(/\\s+/g, ' ')
      .trim();
    target.focus();
    target.click();
    return label;
  }

  async function copyTextSafely(text) {
    if (!text) return false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_e) {}
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0;';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return Boolean(ok);
    } catch (_e) {
      return false;
    }
  }

  let payTurboObserver = null;
  let payTurboTimer = null;

  function mountPaymentCheckoutHud() {
    if (!isTopFrame || paymentHudMounted) return;
    const onPaymentContext = isPaymentGatewaySite || computeCurrentTabStage() === 'payment';
    if (!onPaymentContext) return;
    if (document.getElementById('smp-pay-hud')) return;
    paymentHudMounted = true;
    paymentCountdownStartedAt = Date.now();
    syncDynamicTabTitle('payment');
    const host = location.hostname || '';
    const providerLabel = /bkash|bka\\.sh/i.test(host)
      ? 'bKash Checkout'
      : /nagad/i.test(host)
      ? 'Nagad Checkout'
      : /sslcommerz/i.test(host)
      ? 'SSLCommerz'
      : /shurjopay/i.test(host)
      ? 'ShurjoPay'
      : /aamarpay/i.test(host)
      ? 'aamarPay'
      : /portwallet/i.test(host)
      ? 'PortWallet'
      : /upaybd/i.test(host)
      ? 'Upay Checkout'
      : /dutchbanglabank/i.test(host)
      ? 'DBBL Checkout'
      : 'Payment Checkout';

    const box = document.createElement('div');
    box.id = 'smp-pay-hud';
    box.style.cssText =
      'position:fixed;top:14px;right:14px;z-index:2147483647;background:#0b1322;color:#f8fafc;border:1px solid rgba(16,185,129,0.7);border-radius:12px;padding:10px 12px;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;font-size:12px;box-shadow:0 12px 28px rgba(0,0,0,0.48);min-width:265px;max-width:295px;';
    box.innerHTML = \`
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:5px;">
        <span style="font-weight:800;color:#34d399;letter-spacing:0.2px;">\${providerLabel}</span>
        <span id="smp-pay-timer" style="font-family:ui-monospace,monospace;font-variant-numeric:tabular-nums;font-weight:800;font-size:13px;color:#38bdf8;">03:00</span>
      </div>
      <div id="smp-pay-status" style="font-size:11px;color:#cbd5e1;margin-bottom:7px;">Ready · Turbo Wallet, OTP & Safe Reload</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-bottom:6px;">
        <button id="smp-pay-stop-alarm-btn" type="button" style="background:#f59e0b;color:#1c1917;border:none;border-radius:6px;padding:5px 7px;font-size:11px;font-weight:800;cursor:pointer;">🔇 Stop Alarm</button>
        <button id="smp-pay-safe-reload-btn" type="button" style="background:#0ea5e9;color:#ffffff;border:none;border-radius:6px;padding:5px 7px;font-size:11px;font-weight:800;cursor:pointer;">🔄 Safe Reload</button>
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:5px;margin-bottom:5px;">
        <button id="smp-pay-fill-btn" type="button" style="background:#10b981;color:#022c22;border:none;border-radius:6px;padding:5px 6px;font-size:11px;font-weight:800;cursor:pointer;">Fill #</button>
        <button id="smp-pay-copy-btn" type="button" style="background:#334155;color:#f8fafc;border:1px solid #475569;border-radius:6px;padding:5px 6px;font-size:11px;font-weight:700;cursor:pointer;">Copy #</button>
        <button id="smp-pay-pin-btn" type="button" style="background:#f59e0b;color:#1e1b04;border:none;border-radius:6px;padding:5px 6px;font-size:11px;font-weight:800;cursor:pointer;">PIN</button>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:5px;">
        <button id="smp-pay-otp-btn" type="button" style="background:#0284c7;color:#ffffff;border:none;border-radius:6px;padding:5px 6px;font-size:11px;font-weight:800;cursor:pointer;">OTP</button>
        <button id="smp-pay-confirm-btn" type="button" style="background:#059669;color:#ffffff;border:none;border-radius:6px;padding:5px 6px;font-size:11px;font-weight:800;cursor:pointer;">Confirm</button>
        <button id="smp-pay-retry-btn" type="button" style="background:#e11d48;color:#ffffff;border:none;border-radius:6px;padding:5px 6px;font-size:11px;font-weight:800;cursor:pointer;">Retry</button>
      </div>
    \`;
    document.documentElement.appendChild(box);

    const stopAlarmBtn = box.querySelector('#smp-pay-stop-alarm-btn');
    const safeReloadBtn = box.querySelector('#smp-pay-safe-reload-btn');
    const fillBtn = box.querySelector('#smp-pay-fill-btn');
    const copyBtn = box.querySelector('#smp-pay-copy-btn');
    const pinBtn = box.querySelector('#smp-pay-pin-btn');
    const otpBtn = box.querySelector('#smp-pay-otp-btn');
    const confirmBtn = box.querySelector('#smp-pay-confirm-btn');
    const retryBtn = box.querySelector('#smp-pay-retry-btn');
    const timerEl = box.querySelector('#smp-pay-timer');
    const statusEl = box.querySelector('#smp-pay-status');

    stopAlarmBtn?.addEventListener('click', () => {
      if (typeof stopLocalPaymentAlarm === 'function') stopLocalPaymentAlarm();
      safeSendMessage({ type: 'STOP_PAYMENT_ALARM' });
      if (stopAlarmBtn) {
        stopAlarmBtn.textContent = '✓ Alarm Off';
        stopAlarmBtn.style.background = '#334155';
        stopAlarmBtn.style.color = '#e2e8f0';
      }
      if (statusEl) statusEl.textContent = 'Payment alarm silenced across tabs.';
    });

    safeReloadBtn?.addEventListener('click', () => {
      if (statusEl) statusEl.textContent = 'Restoring session cookies & reloading...';
      safeSendMessage({
        type: 'RESTORE_PAYMENT_SESSION_AND_RETRY',
        url: location.href,
        errorCode: 'MANUAL_SAFE_RELOAD',
        manual: true,
      }, (resp) => {
        if (!resp || !resp.ok) {
          location.reload();
        }
      });
    });

    fillBtn?.addEventListener('click', () => {
      const ok = autoFillPaymentWalletNumber(true);
      if (statusEl) {
        statusEl.textContent = ok
          ? 'Wallet number filled!'
          : 'No empty wallet input detected on this step.';
      }
    });
    copyBtn?.addEventListener('click', async () => {
      const wallet = getActivePaymentWalletNumber();
      if (!wallet) {
        if (statusEl) statusEl.textContent = 'No wallet number saved on active profile.';
        return;
      }
      const ok = await copyTextSafely(wallet);
      if (statusEl) {
        statusEl.textContent = ok
          ? \`Copied \${wallet.slice(0, 5)}****\${wallet.slice(-2)}\`
          : 'Copy blocked — use Fill # instead.';
      }
    });
    pinBtn?.addEventListener('click', () => {
      const focused = focusPaymentPinInput();
      if (statusEl) {
        statusEl.textContent = focused
          ? 'PIN box focused — type PIN now!'
          : 'No visible PIN box on this step yet.';
      }
    });
    otpBtn?.addEventListener('click', () => {
      if (latestOtpCodeDisplay) {
        const ok = fillOtpInDocument(latestOtpCodeDisplay, false, true);
        if (statusEl) {
          statusEl.textContent = ok
            ? \`Filled OTP \${latestOtpCodeDisplay}\`
            : \`OTP \${latestOtpCodeDisplay} ready — focus OTP box\`;
        }
      } else if (statusEl) {
        statusEl.textContent = 'Waiting for incoming payment SMS OTP...';
      }
    });
    confirmBtn?.addEventListener('click', () => {
      const clickedLabel = clickPaymentConfirmButton();
      if (statusEl) {
        statusEl.textContent = clickedLabel
          ? \`Clicked "\${clickedLabel}"\`
          : 'No enabled Confirm/Pay button found yet.';
      }
    });
    retryBtn?.addEventListener('click', () => {
      if (payAutoRetryInterval) {
        cancelPaymentAutoRetry('Auto-retry paused — click Retry anytime.');
        return;
      }
      if (statusEl) statusEl.textContent = 'Retrying payment checkout...';
      void executePaymentRetryAction();
    });

    // Sync countdown with live slot lock hold if available, otherwise default 180s
    let holdExpiresAt = paymentCountdownStartedAt + 180 * 1000;
    try {
      chrome.storage.local.get(['liveSlotLockHold', 'livePaymentRecoverySnapshot'], (st) => {
        const exp =
          Number(st?.liveSlotLockHold?.expiresAt || 0) ||
          Number(st?.livePaymentRecoverySnapshot?.expiresAt || 0);
        if (exp > Date.now() + 5000 && exp < Date.now() + 20 * 60 * 1000) {
          holdExpiresAt = exp;
        }
      });
    } catch (_e) {}

    let timeoutAlertSent = false;
    paymentCountdownTimer = setInterval(() => {
      if (!contextAlive || !document.getElementById('smp-pay-hud')) {
        if (paymentCountdownTimer) clearInterval(paymentCountdownTimer);
        return;
      }
      const rem = Math.max(0, Math.ceil((holdExpiresAt - Date.now()) / 1000));
      const mm = String(Math.floor(rem / 60)).padStart(2, '0');
      const ss = String(rem % 60).padStart(2, '0');
      if (timerEl) {
        timerEl.textContent = rem === 0 ? 'EXP' : \`\${mm}:\${ss}\`;
        timerEl.style.color = rem <= 20 ? '#fb7185' : rem <= 45 ? '#fbbf24' : '#38bdf8';
      }
      if (rem === 30) {
        if (statusEl) statusEl.textContent = 'Hurry — 30s left before payment timeout!';
      }
      if (rem === 0 && !timeoutAlertSent) {
        timeoutAlertSent = true;
        const retryMeta = schedulePaymentAutoRetry('timeout', statusEl, retryBtn);
        safeSendMessage({
          type: 'PAYMENT_FAIL_ALERT',
          reason: 'timeout',
          provider: providerLabel,
          message: 'Payment checkout countdown reached 00:00 (timeout).',
          url: location.href,
          profileId: activeProfile?.id || '',
          profileLabel: activeProfile?.label || '',
          autoRetrying: retryMeta.autoRetrying,
          retryAttempt: retryMeta.retryAttempt,
          maxRetries: retryMeta.maxRetries || PAY_AUTO_RETRY_MAX,
        });
      }
    }, 1000);

    // Turbo Wallet Number & Payment OTP Auto-Fill (MutationObserver + 350ms rapid pass)
    const runTurboPaymentAutofill = () => {
      if (!contextAlive || !document.getElementById('smp-pay-hud')) return;
      if (!paymentWalletFilled) {
        const filled = autoFillPaymentWalletNumber(false);
        if (filled && statusEl) {
          statusEl.textContent = 'Turbo: Wallet auto-filled · Ready for PIN/OTP';
        }
      }
      if (latestOtpCodeDisplay && findOtpInputs()) {
        const filledOtp = fillOtpInDocument(latestOtpCodeDisplay, false, false);
        if (filledOtp && statusEl) {
          statusEl.textContent = \`Turbo: Payment OTP \${latestOtpCodeDisplay} auto-filled!\`;
        }
      }
    };

    runTurboPaymentAutofill();
    let turboTicks = 0;
    if (payTurboTimer) clearInterval(payTurboTimer);
    payTurboTimer = setInterval(() => {
      turboTicks += 1;
      if (turboTicks > 180 || !contextAlive || !document.getElementById('smp-pay-hud')) {
        clearInterval(payTurboTimer);
        payTurboTimer = null;
        return;
      }
      runTurboPaymentAutofill();
    }, 350);

    try {
      if (payTurboObserver) payTurboObserver.disconnect();
      payTurboObserver = new MutationObserver(() => {
        runTurboPaymentAutofill();
      });
      if (document.body) {
        payTurboObserver.observe(document.body, { childList: true, subtree: true });
      }
      setTimeout(() => {
        try { payTurboObserver?.disconnect(); } catch (_e) {}
        payTurboObserver = null;
      }, 90000);
    } catch (_e) {}
  }

  const PAY_AUTO_RETRY_KEY = 'smp_pay_auto_retry_v1';
  const PAY_AUTO_RETRY_MAX = 3;
  let payAutoRetryInterval = null;

  function readPayRetryState() {
    try {
      const raw = sessionStorage.getItem(PAY_AUTO_RETRY_KEY);
      if (!raw) return { count: 0, lastAt: 0 };
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return { count: 0, lastAt: 0 };
      if (Date.now() - Number(parsed.lastAt || 0) > 10 * 60 * 1000) {
        sessionStorage.removeItem(PAY_AUTO_RETRY_KEY);
        return { count: 0, lastAt: 0 };
      }
      return {
        count: Math.max(0, Math.round(Number(parsed.count) || 0)),
        lastAt: Number(parsed.lastAt || 0),
      };
    } catch (_e) {
      return { count: 0, lastAt: 0 };
    }
  }

  function writePayRetryState(count) {
    try {
      sessionStorage.setItem(
        PAY_AUTO_RETRY_KEY,
        JSON.stringify({ count, lastAt: Date.now() })
      );
    } catch (_e) {}
  }

  function clearPayRetryState() {
    try {
      sessionStorage.removeItem(PAY_AUTO_RETRY_KEY);
    } catch (_e) {}
  }

  function cancelPaymentAutoRetry(msg) {
    if (payAutoRetryInterval) {
      clearInterval(payAutoRetryInterval);
      payAutoRetryInterval = null;
    }
    const retryBtn = document.getElementById('smp-pay-retry-btn');
    if (retryBtn) retryBtn.textContent = 'Retry';
    const statusEl = document.getElementById('smp-pay-status');
    if (statusEl && msg) {
      statusEl.textContent = msg;
      statusEl.style.color = '#fbbf24';
    }
  }

  function findInPagePaymentRetryButton() {
    const candidates = Array.from(
      document.querySelectorAll('button, a[href], input[type="button"], input[type="submit"]')
    ).filter((el) => {
      if (!isVisible(el) || el.disabled) return false;
      if (el.closest && el.closest('#smp-pay-hud')) return false;
      if (el.getAttribute && el.getAttribute('aria-disabled') === 'true') return false;
      const txt = String(el.innerText || el.textContent || el.value || el.getAttribute?.('aria-label') || '')
        .replace(/\\s+/g, ' ')
        .trim()
        .toLowerCase();
      if (!txt || txt.length > 44) return false;
      if (/cancel|close|back|home|logout|sign out|delete|remove/.test(txt)) return false;
      return /(try again|retry payment|pay again|proceed again|\\bretry\\b|পুনরায় চেষ্টা|আবার চেষ্টা|আবার পেমেন্ট)/.test(txt);
    });
    return candidates[0] || null;
  }

  async function executePaymentRetryAction() {
    cancelPaymentAutoRetry('');
    const inPageBtn = findInPagePaymentRetryButton();
    if (inPageBtn) {
      try {
        inPageBtn.focus?.();
        inPageBtn.click();
        return 'clicked_button';
      } catch (_e) {}
    }
    try {
      const store = await chrome.storage.local.get([
        'livePaymentLinkAlert',
        'livePaymentRecoverySnapshot',
      ]);
      const savedUrl =
        String(store?.livePaymentLinkAlert?.url || '') ||
        String(store?.livePaymentRecoverySnapshot?.paymentUrl || '');
      if (
        savedUrl &&
        /^https?:\\/\\//i.test(savedUrl) &&
        isAllowedPaymentOrPortalUrlClient(savedUrl) &&
        savedUrl !== location.href
      ) {
        location.href = savedUrl;
        return 'reopened_saved_url';
      }
    } catch (_e) {}
    location.reload();
    return 'reloaded';
  }

  function isAllowedPaymentOrPortalUrlClient(urlStr) {
    try {
      const h = new URL(urlStr).hostname.toLowerCase();
      if (h === 'appointment.ivacbd.com' || h === 'payment.ivacbd.com') return true;
      const allowed = [
        'bka.sh', 'bkash.com', 'mynagad.com', 'nagad.com.bd',
        'sslcommerz.com', 'shurjopay.com', 'shurjopay.com.bd',
        'aamarpay.com', 'portwallet.com', 'upaybd.com', 'dutchbanglabank.com',
      ];
      return allowed.some((d) => h === d || h.endsWith('.' + d));
    } catch (_e) {
      return false;
    }
  }

  function getPaymentRetryPolicy() {
    const enabled = slotLockConfig?.autoRetryPaymentLoad !== false;
    const rawMax = Number(slotLockConfig?.paymentAutoRetryMax);
    const maxRetries = Number.isFinite(rawMax) ? Math.max(1, Math.min(10, Math.round(rawMax))) : PAY_AUTO_RETRY_MAX;
    const rawDelay = Number(slotLockConfig?.paymentAutoRetryDelaySec);
    const delaySec = Number.isFinite(rawDelay) ? Math.max(1, Math.min(15, Math.round(rawDelay))) : 3;
    return { enabled, maxRetries, delaySec };
  }

  function schedulePaymentAutoRetry(reason, statusEl, retryBtn) {
    const policy = getPaymentRetryPolicy();
    if (!policy.enabled) {
      if (statusEl) {
        statusEl.textContent = \`⚠ Payment \${reason} — auto-retry is OFF, click Retry.\`;
        statusEl.style.color = '#fb7185';
      }
      return { autoRetrying: false, retryAttempt: 0, maxRetries: policy.maxRetries };
    }
    // Safety: NEVER auto-retry insufficient balance or wrong PIN/OTP to avoid locking the wallet
    if (reason === 'balance' || reason === 'credentials') {
      if (statusEl) {
        statusEl.textContent =
          reason === 'balance'
            ? '⚠ Insufficient balance — check wallet & click Retry.'
            : '⚠ Wrong PIN/OTP — fix & click Retry.';
        statusEl.style.color = '#fb7185';
      }
      return { autoRetrying: false, retryAttempt: 0, maxRetries: policy.maxRetries };
    }
    const st = readPayRetryState();
    if (st.count >= policy.maxRetries) {
      if (statusEl) {
        statusEl.textContent = \`⚠ Max auto-retries (\${policy.maxRetries}/\${policy.maxRetries}) hit — click Retry.\`;
        statusEl.style.color = '#fb7185';
      }
      return { autoRetrying: false, retryAttempt: st.count, maxRetries: policy.maxRetries };
    }
    if (payAutoRetryInterval) {
      clearInterval(payAutoRetryInterval);
      payAutoRetryInterval = null;
    }
    const nextAttempt = st.count + 1;
    let countdown = policy.delaySec;
    const btnEl = retryBtn || document.getElementById('smp-pay-retry-btn');
    const stEl = statusEl || document.getElementById('smp-pay-status');
    const paint = () => {
      if (stEl) {
        stEl.textContent = \`⚠ Payment \${reason} — auto-retry \${nextAttempt}/\${policy.maxRetries} in \${countdown}s...\`;
        stEl.style.color = '#fb7185';
      }
      if (btnEl) {
        btnEl.textContent = \`Stop (\${countdown}s)\`;
      }
    };
    paint();
    payAutoRetryInterval = setInterval(() => {
      countdown -= 1;
      if (countdown <= 0) {
        clearInterval(payAutoRetryInterval);
        payAutoRetryInterval = null;
        writePayRetryState(nextAttempt);
        if (stEl) stEl.textContent = \`Auto-retrying payment (\${nextAttempt}/\${policy.maxRetries})...\`;
        if (btnEl) btnEl.textContent = 'Retry';
        void executePaymentRetryAction();
        return;
      }
      paint();
    }, 1000);
    return { autoRetrying: true, retryAttempt: nextAttempt, maxRetries: policy.maxRetries };
  }

  let lastPayFailAlertKey = '';
  let lastPayFailAlertAt = 0;
  function detectPaymentFailOrTimeout(profile) {
    if (!isTopFrame) return false;
    if (!isPaymentGatewaySite && computeCurrentTabStage() !== 'payment') return false;
    const hrefLower = String(location.href || '').toLowerCase();
    const bodyLower = String(document.body?.innerText || '').slice(0, 4500).toLowerCase();

    const urlLooksFail = /\\/(failed|fail|cancel|cancelled|canceled|declined|expired|timeout|payment-fail|payment-error)/i.test(hrefLower);
    const failRules = [
      { key: 'timeout', re: /(session expired|payment expired|transaction expired|timed out|request timeout|link expired)/i, msg: 'Payment session expired / timed out.' },
      { key: 'cancelled', re: /(payment cancelled|payment canceled|transaction cancelled|transaction canceled|cancelled by user)/i, msg: 'Payment was cancelled.' },
      { key: 'balance', re: /(insufficient balance|insufficient fund|not enough balance)/i, msg: 'Insufficient wallet balance.' },
      { key: 'credentials', re: /(invalid pin|wrong pin|incorrect pin|invalid otp|wrong otp|otp expired)/i, msg: 'Wrong PIN or expired OTP.' },
      { key: 'failed', re: /(payment failed|transaction failed|payment declined|card declined|gateway error|unable to process payment)/i, msg: 'Payment transaction failed or declined.' },
    ];
    let matched = failRules.find((r) => r.re.test(bodyLower)) || null;
    if (!matched && urlLooksFail) {
      matched = {
        key: /expired|timeout/.test(hrefLower) ? 'timeout' : /cancel/.test(hrefLower) ? 'cancelled' : 'failed',
        re: /./,
        msg: 'Gateway returned a failed/cancelled payment page.',
      };
    }
    if (!matched) return false;

    const dedupKey = \`\${location.pathname}|\${matched.key}\`;
    const now = Date.now();
    if (dedupKey === lastPayFailAlertKey && now - lastPayFailAlertAt < 15000) {
      return false;
    }
    lastPayFailAlertKey = dedupKey;
    lastPayFailAlertAt = now;

    const host = location.hostname || '';
    const provider = /bkash|bka\\.sh/i.test(host)
      ? 'bKash'
      : /nagad/i.test(host)
      ? 'Nagad'
      : /sslcommerz/i.test(host)
      ? 'SSLCommerz'
      : /shurjopay/i.test(host)
      ? 'ShurjoPay'
      : /aamarpay/i.test(host)
      ? 'aamarPay'
      : /portwallet/i.test(host)
      ? 'PortWallet'
      : /upaybd/i.test(host)
      ? 'Upay'
      : /dutchbanglabank/i.test(host)
      ? 'DBBL'
      : 'Payment Gateway';

    playUrgentCaptchaBeep();
    const retryMeta = schedulePaymentAutoRetry(
      matched.key,
      document.getElementById('smp-pay-status'),
      document.getElementById('smp-pay-retry-btn')
    );
    safeSendMessage({
      type: 'PAYMENT_FAIL_ALERT',
      reason: matched.key,
      provider,
      message: matched.msg,
      url: location.href,
      profileId: profile?.id || activeProfile?.id || '',
      profileLabel: profile?.label || activeProfile?.label || '',
      autoRetrying: retryMeta.autoRetrying,
      retryAttempt: retryMeta.retryAttempt,
      maxRetries: retryMeta.maxRetries || PAY_AUTO_RETRY_MAX,
    });
    return true;
  }

  function handleCaptchaSafeguard() {
    if (!isIvacSite || !isTopFrame) return false;
    const hasCap = hasUnsolvedCaptcha();
    if (hasCap) {
      const newlyDetected = !captchaPaused;
      captchaPaused = true;
      playUrgentCaptchaBeep();
      setHudHint('CAPTCHA PAUSED — Solve now, auto-resumes instantly!');
      if (newlyDetected || Date.now() - lastCaptchaNoticeAt > 12000) {
        lastCaptchaNoticeAt = Date.now();
        flashHud('CAPTCHA!');
        safeSendMessage({
          type: 'CAPTCHA_ALERT',
          profileId: activeProfile?.id || '',
          profileLabel: activeProfile?.label || '',
          url: location.href,
        });
        reportLiveStep(
          'captcha',
          'CAPTCHA detected — auto-paused with audio alert. Solve once and automation resumes automatically.',
          'ক্যাপচা এসেছে — অটোমেশন পজ করা হয়েছে ও অ্যালার্ট বাজেছে। ক্যাপচা সমাধান করলেই আবার অটো চালু হবে।',
          'warn'
        );
      }
      reportLiveTabStage('captcha');
      updateHud();
      return true;
    } else if (captchaPaused) {
      captchaPaused = false;
      flashHud('CAPTCHA OK!');
      setHudHint('Captcha solved — resuming automation...');
      safeSendMessage({
        type: 'CAPTCHA_CLEARED',
        profileId: activeProfile?.id || '',
        profileLabel: activeProfile?.label || '',
      });
      updateHud();
      setTimeout(() => {
        runAutoAssistPass(true).catch(() => {});
      }, 250);
    }
    return false;
  }

  function parseSlotMinutesBg(label) {
    const m = /(\\d{1,2}):(\\d{2})\\s*(am|pm)?/i.exec(String(label || ''));
    if (!m) return 24 * 60;
    let hh = Number(m[1]);
    const mm = Number(m[2]);
    const mer = (m[3] || '').toLowerCase();
    if (mer === 'pm' && hh < 12) hh += 12;
    if (mer === 'am' && hh === 12) hh = 0;
    if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return 24 * 60;
    return hh * 60 + mm;
  }

  function rankByTimeWindow(items, getLabel, windowPref) {
    const pref = windowPref || slotLockConfig?.preferredTimeWindow || 'earliest';
    return items
      .map((item, idx) => {
        const mins = parseSlotMinutesBg(getLabel(item));
        const inWin =
          pref === 'morning'
            ? mins >= 360 && mins < 720
            : pref === 'midday'
            ? mins >= 720 && mins < 900
            : pref === 'afternoon'
            ? mins >= 900 && mins <= 1260
            : true;
        return { item, idx, mins, inWin };
      })
      .sort((a, b) => {
        if (pref !== 'any' && pref !== 'earliest' && a.inWin !== b.inWin) {
          return a.inWin ? -1 : 1;
        }
        if (a.mins !== b.mins) return a.mins - b.mins;
        return a.idx - b.idx;
      })
      .map((x) => x.item);
  }

  let gatewayPreconnectDone = false;
  function warmPaymentGatewayConnections() {
    if (gatewayPreconnectDone || !document.head) return;
    gatewayPreconnectDone = true;
    const origins = [
      'https://payment.ivacbd.com',
      'https://securepay.sslcommerz.com',
      'https://tokenized.pay.bka.sh',
      'https://api.mynagad.com',
      'https://pay.aamarpay.com',
      'https://engine.shurjopayment.com',
    ];
    for (const origin of origins) {
      try {
        if (!document.querySelector(\`link[rel="preconnect"][href="\${origin}"]\`)) {
          const pc = document.createElement('link');
          pc.rel = 'preconnect';
          pc.href = origin;
          pc.crossOrigin = 'anonymous';
          document.head.appendChild(pc);
        }
        if (!document.querySelector(\`link[rel="dns-prefetch"][href="\${origin}"]\`)) {
          const dp = document.createElement('link');
          dp.rel = 'dns-prefetch';
          dp.href = origin;
          document.head.appendChild(dp);
        }
      } catch (_e) {}
    }
  }

  function selectAvailableTimeSlot(windowPref) {
    const timeSelects = Array.from(document.querySelectorAll('select')).filter((sel) => {
      if (!isVisible(sel)) return false;
      const ctx = \`\${getFieldContext(sel)} \${sel.options[0]?.textContent || ''}\`.toLowerCase();
      return ctx.includes('time') || ctx.includes('slot') || ctx.includes('hour');
    });
    for (const sel of timeSelects) {
      const validOpts = Array.from(sel.options).filter((opt) => {
        if (opt.disabled) return false;
        const txt = (opt.textContent || '').toLowerCase().trim();
        return Boolean(opt.value) && !txt.includes('select') && !txt.includes('no slot') && !txt.includes('unavailable') && !txt.includes('full');
      });
      if (validOpts.length > 0) {
        const ranked = rankByTimeWindow(validOpts, (opt) => opt.textContent || opt.value, windowPref);
        const best = ranked[0];
        if (sel.value !== best.value) {
          setNativeValue(sel, best.value);
        }
        return best.textContent.trim();
      }
    }

    const slotInputs = Array.from(
      document.querySelectorAll('input[type="radio"][name*="time" i], input[type="radio"][name*="slot" i], button[data-time], button[data-slot], [role="radio"][data-time], [role="radio"][data-slot]')
    ).filter((el) => isVisible(el) && !el.disabled && el.getAttribute('aria-disabled') !== 'true' && !el.closest('#slot-master-pro-hud'));
    if (slotInputs.length > 0) {
      const getLbl = (el) => el.getAttribute('data-time') || el.getAttribute('data-slot') || el.value || el.textContent?.trim() || 'Available Slot';
      const ranked = rankByTimeWindow(slotInputs, getLbl, windowPref);
      const target = ranked[0];
      const lbl = getLbl(target);
      const alreadyPicked = target.checked || target.getAttribute('aria-checked') === 'true' || target.getAttribute('aria-selected') === 'true';
      if (!alreadyPicked) {
        try {
          triggerMainWorldClick(target, { forceReact: true });
        } catch (_e) {
          smartClickElement(target);
        }
      }
      return lbl;
    }

    // Modern time slot buttons/chips/cards matching HH:MM (e.g. "09:00 AM - 10:00 AM", "10:30")
    const chipBtns = Array.from(document.querySelectorAll('button, label, [role="radio"], [role="option"], [role="button"]')).filter((el) => {
      if (!isVisible(el) || el.disabled || el.getAttribute('aria-disabled') === 'true' || el.closest('#slot-master-pro-hud')) return false;
      const st = window.getComputedStyle(el);
      if (st.pointerEvents === 'none' || st.cursor === 'not-allowed' || parseFloat(st.opacity || '1') < 0.45) return false;
      const t = String(el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim();
      if (!t || t.length > 48) return false;
      const tl = t.toLowerCase();
      if (tl.includes('full') || tl.includes('unavailable') || tl.includes('booked') || tl.includes('0 slot') || tl.includes('closed')) return false;
      return /\\b\\d{1,2}:\\d{2}\\b/.test(t);
    });
    if (chipBtns.length > 0) {
      const getChipTxt = (el) => String(el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim();
      const ranked = rankByTimeWindow(chipBtns, getChipTxt, windowPref);
      const first = ranked[0];
      const alreadyChecked =
        first.getAttribute('aria-checked') === 'true' ||
        first.getAttribute('aria-selected') === 'true' ||
        first.getAttribute('aria-pressed') === 'true' ||
        first.getAttribute('data-state') === 'checked';
      if (!alreadyChecked) {
        try {
          triggerMainWorldClick(first, { forceReact: true });
        } catch (_e) {
          smartClickElement(first);
        }
      }
      return getChipTxt(first);
    }
    return null;
  }

  function parseMonthYearLabel(rawText) {
    const months = {
      january: 1, jan: 1,
      february: 2, feb: 2,
      march: 3, mar: 3,
      april: 4, apr: 4,
      may: 5,
      june: 6, jun: 6,
      july: 7, jul: 7,
      august: 8, aug: 8,
      september: 9, sep: 9, sept: 9,
      october: 10, oct: 10,
      november: 11, nov: 11,
      december: 12, dec: 12,
    };
    const cleaned = String(rawText || '').replace(/\\s+/g, ' ').trim();
    const m1 = cleaned.match(/\\b(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)[.,]?\\s+(20\\d{2})\\b/i);
    if (m1) {
      const month = months[m1[1].toLowerCase()];
      const year = parseInt(m1[2], 10);
      if (month && year) return { year, month };
    }
    const m2 = cleaned.match(/\\b(20\\d{2})\\s+(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)\\b/i);
    if (m2) {
      const year = parseInt(m2[1], 10);
      const month = months[m2[2].toLowerCase()];
      if (month && year) return { year, month };
    }
    return null;
  }

  function normalizePreferredDateIso(raw) {
    const s = String(raw || '').trim();
    const iso = s.match(/^(\\d{4})-(\\d{1,2})-(\\d{1,2})$/);
    if (iso) {
      return \`\${iso[1]}-\${iso[2].padStart(2, '0')}-\${iso[3].padStart(2, '0')}\`;
    }
    const dmy = s.match(/^(\\d{1,2})[/-](\\d{1,2})[/-](\\d{4})$/);
    if (dmy) {
      return \`\${dmy[3]}-\${dmy[2].padStart(2, '0')}-\${dmy[1].padStart(2, '0')}\`;
    }
    return '';
  }

  function isAppointmentDatePage() {
    if (!isIvacSite) return false;
    const pathLower = String(location.pathname || '').toLowerCase();
    if (/time-slot|appointment[-_]?date|select[-_]?date|date[-_]?select|booking[-_]?date|schedule|\\bslots?\\b/i.test(pathLower)) {
      return true;
    }
    const bodyLower = String(document.body?.innerText || '').slice(0, 5000).toLowerCase();
    return (
      bodyLower.includes('select an appointment date') ||
      bodyLower.includes('select appointment date') ||
      bodyLower.includes('choose an appointment date') ||
      bodyLower.includes('choose appointment date') ||
      bodyLower.includes('select preferred date') ||
      bodyLower.includes('available dates') ||
      bodyLower.includes('appointment time will be provided') ||
      (bodyLower.includes('select date') && (bodyLower.includes('appointment') || bodyLower.includes('slot') || bodyLower.includes('booking') || bodyLower.includes('confirm') || bodyLower.includes('continue') || bodyLower.includes('202'))) ||
      (bodyLower.includes('appointment date') && (bodyLower.includes('continue booking') || bodyLower.includes('confirm') || bodyLower.includes('202'))) ||
      (bodyLower.includes('continue booking') && (bodyLower.includes('202') || bodyLower.includes('slot') || bodyLower.includes('date') || bodyLower.includes('appointment')))
    );
  }

  function resetDateHunterState(clearExhausted) {
    activeHuntedDateIso = '';
    activeHuntedDateClickedAt = 0;
    activeDateContinueClickedAt = 0;
    activeDateContinueClickCount = 0;
    activeDateToastBaseline = '';
    lastSelectedSlotSig = '';
    calendarNavCount = 0;
    calendarNavDirection = 'next';
    if (clearExhausted) {
      exhaustedDates.clear();
      activeDateCycleCount = 0;
    }
    for (const tid of continueBookingRetryTimers) clearTimeout(tid);
    continueBookingRetryTimers = [];
  }

  const NO_SLOT_ERROR_REGEX = /(no\\s+(?:available\\s+)?slots?|slots?\\s+(?:are\\s+|is\\s+)?(?:not\\s+available|full|booked|unavailable|closed|exhausted)|no\\s+appointment(?:s)?\\s+(?:found|available)|appointment\\s+not\\s+found|fully\\s+booked|all\\s+slots?\\s+(?:are\\s+)?(?:booked|full|taken)|sold\\s+out|quota\\s+(?:is\\s+)?full|capacity\\s+(?:is\\s+)?full|limit\\s+reached|date\\s+(?:is\\s+)?(?:full|not\\s+available|unavailable|closed)|(?:try|select|choose|pick)\\s+another\\s+date|different\\s+date|currently\\s+unavailable|not\\s+available\\s+for\\s+this\\s+date|please\\s+try\\s+again\\s+later|slot\\s+has\\s+expired|already\\s+booked|কোনো?\\s*স্লট\\s*নেই|স্লট\\s*ফাঁকা\\s*নেই)/i;

  function detectNoSlotErrorSignal() {
    const ignoreRegex = /(payment\\s+invoice|will\\s+be\\s+provided\\s+in\\s+the|registered\\s+email\\s+address|cannot\\s+be\\s+changed\\s+after\\s+submission|total\\s+number\\s+of\\s+applicants)/i;

    const selectors = '[role="alert"], [role="status"], [data-sonner-toast], [data-radix-toast-root], .toast, .Toastify__toast, .swal2-popup, .swal2-html-container, .ant-message, .ant-notification, .text-red-500, .text-red-600, .text-red-700, .text-rose-500, .text-rose-600, .text-rose-700, [class*="error" i], [class*="alert" i], [class*="danger" i], [class*="warning" i], p, div';
    const nodes = Array.from(document.querySelectorAll(selectors));
    for (const el of nodes) {
      if (!el || el.closest('#slot-master-pro-hud')) continue;
      if (el.children && el.children.length > 3) continue;
      if (!isVisible(el)) continue;
      const tag = String(el.tagName || '');
      if (tag === 'DIV' || tag === 'P') {
        const cls = String(el.className || '').toLowerCase();
        const role = String(el.getAttribute('role') || '').toLowerCase();
        const isAlertLike =
          role === 'alert' ||
          role === 'status' ||
          el.hasAttribute('data-sonner-toast') ||
          cls.includes('toast') ||
          cls.includes('alert') ||
          cls.includes('error') ||
          cls.includes('danger') ||
          cls.includes('red-') ||
          cls.includes('rose-') ||
          cls.includes('amber-') ||
          cls.includes('orange-');
        if (!isAlertLike) {
          const quickTxt = String(el.innerText || el.textContent || '').trim();
          if (quickTxt.length > 160 || !NO_SLOT_ERROR_REGEX.test(quickTxt)) continue;
        }
      }
      const txt = String(el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim();
      if (!txt || txt.length > 240) continue;
      if (ignoreRegex.test(txt)) continue;
      if (NO_SLOT_ERROR_REGEX.test(txt)) {
        return txt.slice(0, 140);
      }
    }
    return '';
  }

  let cssColorCanvasCtx = null;
  const cssColorCache = new Map();

  function parseRgbColor(rawColor) {
    const raw = String(rawColor || '').trim();
    if (!raw || raw === 'transparent' || raw === 'none') {
      return { r: 0, g: 0, b: 0, a: 0 };
    }
    if (cssColorCache.has(raw)) {
      return cssColorCache.get(raw);
    }
    // Fast path for standard rgb()/rgba()
    const m = raw.match(/^rgba?\\(\\s*(\\d+(?:\\.\\d+)?)\\s*,\\s*(\\d+(?:\\.\\d+)?)\\s*,\\s*(\\d+(?:\\.\\d+)?)(?:\\s*,\\s*([\\d.]+))?\\s*\\)$/i);
    if (m) {
      const parsed = {
        r: Math.round(parseFloat(m[1])),
        g: Math.round(parseFloat(m[2])),
        b: Math.round(parseFloat(m[3])),
        a: m[4] === undefined ? 1 : parseFloat(m[4]),
      };
      if (cssColorCache.size < 400) cssColorCache.set(raw, parsed);
      return parsed;
    }
    // Space-separated modern rgb(255 100 0 / 0.5)
    const m2 = raw.match(/^rgba?\\(\\s*(\\d+(?:\\.\\d+)?)\\s+(\\d+(?:\\.\\d+)?)\\s+(\\d+(?:\\.\\d+)?)(?:\\s*\\/\\s*([\\d.]+%?))?\\s*\\)$/i);
    if (m2) {
      let a = 1;
      if (m2[4] !== undefined) {
        a = m2[4].endsWith('%') ? parseFloat(m2[4]) / 100 : parseFloat(m2[4]);
      }
      const parsed = {
        r: Math.round(parseFloat(m2[1])),
        g: Math.round(parseFloat(m2[2])),
        b: Math.round(parseFloat(m2[3])),
        a,
      };
      if (cssColorCache.size < 400) cssColorCache.set(raw, parsed);
      return parsed;
    }
    // Universal fallback for CSS Color 4 (oklch, oklab, lab, lch, color(srgb ...), color-mix, hsl, hex, named)
    try {
      if (!cssColorCanvasCtx) {
        const cvs = document.createElement('canvas');
        cvs.width = 1;
        cvs.height = 1;
        cssColorCanvasCtx = cvs.getContext('2d', { willReadFrequently: true });
      }
      if (cssColorCanvasCtx) {
        cssColorCanvasCtx.clearRect(0, 0, 1, 1);
        cssColorCanvasCtx.fillStyle = 'rgba(0,0,0,0)';
        cssColorCanvasCtx.fillStyle = raw;
        cssColorCanvasCtx.fillRect(0, 0, 1, 1);
        const px = cssColorCanvasCtx.getImageData(0, 0, 1, 1).data;
        const parsed = {
          r: px[0],
          g: px[1],
          b: px[2],
          a: Math.round((px[3] / 255) * 1000) / 1000,
        };
        if (cssColorCache.size < 400) cssColorCache.set(raw, parsed);
        return parsed;
      }
    } catch (_e) {}
    return null;
  }

  function hasNonWhiteColoredBg(st) {
    if (!st) return false;
    const rgb = parseRgbColor(st.backgroundColor);
    if (!rgb || rgb.a < 0.15) return false;
    // Exclude pure white / ultra-light neutral gray tints
    const isNearWhite = rgb.r >= 242 && rgb.g >= 242 && rgb.b >= 242;
    return !isNearWhite;
  }

  function splitBoxShadowLayers(bs) {
    const layers = [];
    let cur = '';
    let depth = 0;
    for (let i = 0; i < bs.length; i++) {
      const ch = bs[i];
      if (ch === '(') depth += 1;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      if (ch === ',' && depth === 0) {
        if (cur.trim()) layers.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) layers.push(cur.trim());
    return layers;
  }

  function isOrangeOrWarmColor(rgb) {
    if (!rgb || rgb.a < 0.25) return false;
    // Matches Tailwind orange/amber/deep-orange (#FB923C, #F97316, #EA580C, #C2410C, #F59E0B, #FF6B00, etc.)
    return rgb.r >= 165 && rgb.g >= 35 && rgb.g <= 215 && rgb.b <= 155 && (rgb.r - rgb.b) >= 40;
  }

  function hasStrongColoredBorderOrOutline(st) {
    if (!st) return false;
    const sides = [
      [parseFloat(st.borderTopWidth || '0'), st.borderTopColor, st.borderTopStyle],
      [parseFloat(st.borderRightWidth || '0'), st.borderRightColor, st.borderRightStyle],
      [parseFloat(st.borderBottomWidth || '0'), st.borderBottomColor, st.borderBottomStyle],
      [parseFloat(st.borderLeftWidth || '0'), st.borderLeftColor, st.borderLeftStyle],
    ];
    for (const [w, c, styleName] of sides) {
      if (w >= 0.7 && styleName !== 'none' && styleName !== 'hidden') {
        const rgb = parseRgbColor(c);
        if (!rgb || rgb.a < 0.22) continue;
        const sat = Math.max(rgb.r, rgb.g, rgb.b) - Math.min(rgb.r, rgb.g, rgb.b);
        const lum = 0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b;
        // Colored ring (orange/amber/green/blue/etc.) OR crisp high-contrast dark ring (lum < 155), excluding faint gray table dividers
        if (sat >= 24 || w >= 1.5 || lum < 155) return true;
      }
    }
    const outlineW = parseFloat(st.outlineWidth || '0');
    if (outlineW >= 0.7 && st.outlineStyle && st.outlineStyle !== 'none') {
      const rgb = parseRgbColor(st.outlineColor);
      if (rgb && rgb.a >= 0.22) return true;
    }
    return hasBoxShadowRing(st);
  }

  function hasBoxShadowRing(st) {
    const bs = String(st?.boxShadow || '');
    if (!bs || bs === 'none') return false;
    const layers = splitBoxShadowLayers(bs);
    for (const layer of layers) {
      const withoutInset = layer.replace(/\\binset\\b/gi, '').trim();
      const colorMatch = withoutInset.match(/(?:rgba?|oklch|oklab|lab|lch|color|hsla?)\\([^)]*\\)|#[0-9a-f]{3,8}/i);
      const numsStr = colorMatch ? withoutInset.replace(colorMatch[0], ' ') : withoutInset;
      const lengths = numsStr.match(/-?\\d*\\.?\\d+(?:px)?/gi) || [];
      if (lengths.length >= 4) {
        const ox = Math.abs(parseFloat(lengths[0]));
        const oy = Math.abs(parseFloat(lengths[1]));
        const blur = Math.abs(parseFloat(lengths[2]));
        const spread = parseFloat(lengths[3]);
        if (ox <= 0.5 && oy <= 0.5 && blur <= 3 && spread >= 0.5) {
          if (colorMatch) {
            const rgb = parseRgbColor(colorMatch[0]);
            if (rgb && rgb.a >= 0.15) return true;
          } else {
            return true;
          }
        }
      }
    }
    return false;
  }

  function hasVisibleRingOrBorder(st, el) {
    if (!st) return false;
    const sides = [
      [parseFloat(st.borderTopWidth || '0'), st.borderTopColor, st.borderTopStyle],
      [parseFloat(st.borderRightWidth || '0'), st.borderRightColor, st.borderRightStyle],
      [parseFloat(st.borderBottomWidth || '0'), st.borderBottomColor, st.borderBottomStyle],
      [parseFloat(st.borderLeftWidth || '0'), st.borderLeftColor, st.borderLeftStyle],
    ];
    for (const [w, c, styleName] of sides) {
      if (w >= 0.7 && styleName !== 'none' && styleName !== 'hidden') {
        const rgb = parseRgbColor(c);
        if (rgb && rgb.a >= 0.18 && !(rgb.r >= 245 && rgb.g >= 245 && rgb.b >= 245)) {
          return true;
        }
      }
    }
    // Ignore our own temporary click outline so it never pollutes calendar detection
    const isSelfOutline = Boolean(el && el.dataset && el.dataset.smpOutline === '1');
    if (!isSelfOutline) {
      const outlineW = parseFloat(st.outlineWidth || '0');
      if (outlineW >= 0.7 && st.outlineStyle && st.outlineStyle !== 'none') {
        const rgb = parseRgbColor(st.outlineColor);
        if (rgb && rgb.a >= 0.18) return true;
      }
    }
    return hasBoxShadowRing(st);
  }

  function inspectPseudoElementIndicators(el) {
    let hasColoredBg = false;
    let hasRing = false;
    let isVivid = false;
    let isOrange = false;
    if (!el) return { hasColoredBg, hasRing, isVivid, isOrange };
    for (const pseudo of ['::before', '::after']) {
      try {
        const ps = window.getComputedStyle(el, pseudo);
        if (!ps || ps.content === 'none' || ps.content === '' || ps.display === 'none' || ps.visibility === 'hidden') continue;
        if (parseFloat(ps.opacity || '1') < 0.2) continue;
        const rgb = parseRgbColor(ps.backgroundColor);
        if (rgb && rgb.a >= 0.15 && !(rgb.r >= 242 && rgb.g >= 242 && rgb.b >= 242)) {
          hasColoredBg = true;
          const sat = Math.max(rgb.r, rgb.g, rgb.b) - Math.min(rgb.r, rgb.g, rgb.b);
          if (rgb.a >= 0.35 && sat >= 38) isVivid = true;
          if (isOrangeOrWarmColor(rgb)) isOrange = true;
        }
        if (hasStrongColoredBorderOrOutline(ps)) {
          hasRing = true;
          const bRgb = parseRgbColor(ps.borderTopColor || ps.outlineColor);
          if (isOrangeOrWarmColor(bRgb)) isOrange = true;
        }
      } catch (_e) {}
    }
    return { hasColoredBg, hasRing, isVivid, isOrange };
  }

  function hasSvgRingIndicator(el) {
    if (!el || !el.querySelectorAll) return false;
    const shapes = el.querySelectorAll('svg circle, svg ellipse, svg rect');
    for (let i = 0; i < shapes.length && i < 3; i++) {
      const sh = shapes[i];
      const stroke = String(sh.getAttribute('stroke') || '').trim().toLowerCase();
      if (stroke && stroke !== 'none' && stroke !== 'transparent') {
        const sw = parseFloat(sh.getAttribute('stroke-width') || '1');
        if (sw >= 0.5) return true;
      }
      const st = window.getComputedStyle(sh);
      if (st.stroke && st.stroke !== 'none' && parseFloat(st.strokeWidth || '0') >= 0.5) {
        const rgb = parseRgbColor(st.stroke);
        if (rgb && rgb.a >= 0.2) return true;
      }
    }
    return false;
  }

  function isDarkOrCrispText(st) {
    if (!st) return false;
    const rgb = parseRgbColor(st.color);
    if (!rgb || rgb.a < 0.4) return false;
    // Perceived luminance: disabled gray text on IVAC is ~#9CA3AF-#CBD5E1 (lum > 160)
    const lum = 0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b;
    return lum < 145;
  }

  function isDisabledCalendarAncestor(el, stopNode) {
    let cur = el;
    for (let d = 0; d < 4 && cur && cur !== stopNode && cur !== document.body; d++) {
      if (cur.disabled || cur.getAttribute?.('aria-disabled') === 'true') return true;
      if (cur.getAttribute?.('data-disabled') === 'true' || cur.getAttribute?.('data-disabled') === '') return true;
      const st = window.getComputedStyle(cur);
      if (st.pointerEvents === 'none' || st.cursor === 'not-allowed') return true;
      if (parseFloat(st.opacity || '1') < 0.45) return true;
      const rawCls = String(cur.className || '').toLowerCase();
      const activeTokens = rawCls.split(/\\s+/).filter((tok) => tok && !tok.includes(':'));
      const hasRealDisabledClass = activeTokens.some((tok) =>
        tok === 'disabled' ||
        tok === 'is-disabled' ||
        tok === 'rdp-disabled' ||
        tok === 'flatpickr-disabled' ||
        tok === 'day-disabled' ||
        tok === 'react-datepicker__day--disabled' ||
        tok === 'ant-picker-cell-disabled' ||
        tok === 'line-through'
      );
      if (hasRealDisabledClass) return true;
      if (String(st.textDecorationLine || '').includes('line-through')) return true;
      const tag = String(cur.tagName || '').toUpperCase();
      if (tag === 'BUTTON' || tag === 'TD' || cur.getAttribute?.('role') === 'gridcell' || cur.getAttribute?.('role') === 'button') {
        break;
      }
      cur = cur.parentElement;
    }
    return false;
  }

  function isOutsideMonthCell(el, stopNode) {
    let cur = el;
    for (let d = 0; d < 3 && cur && cur !== stopNode && cur !== document.body; d++) {
      if (cur.getAttribute?.('data-outside-month') === 'true' || cur.getAttribute?.('data-outside') === 'true') return true;
      const rawCls = String(cur.className || '').toLowerCase();
      const tokens = rawCls.split(/\\s+/).filter((tok) => tok && !tok.includes(':'));
      if (tokens.some((tok) => tok === 'outside' || tok === 'rdp-outside' || tok === 'rdp-day_outside' || tok === 'old' || tok === 'new' || tok === 'prevmonthday' || tok === 'nextmonthday' || tok === 'react-datepicker__day--outside-month')) {
        return true;
      }
      const tag = String(cur.tagName || '').toUpperCase();
      if (tag === 'BUTTON' || tag === 'TD' || cur.getAttribute?.('role') === 'gridcell') break;
      cur = cur.parentElement;
    }
    return false;
  }

  function extractExplicitDateFromElement(el) {
    const attrs = [
      el.getAttribute?.('data-date'),
      el.getAttribute?.('data-day'),
      el.getAttribute?.('data-value'),
      el.getAttribute?.('aria-label'),
      el.getAttribute?.('title'),
    ];
    for (const raw of attrs) {
      if (!raw) continue;
      const s = String(raw).trim();
      const iso = s.match(/(20\\d{2})[-/](\\d{1,2})[-/](\\d{1,2})/);
      if (iso) {
        return \`\${iso[1]}-\${iso[2].padStart(2, '0')}-\${iso[3].padStart(2, '0')}\`;
      }
      const dmy = s.match(/\\b(\\d{1,2})[-/](\\d{1,2})[-/](20\\d{2})\\b/);
      if (dmy) {
        return \`\${dmy[3]}-\${dmy[2].padStart(2, '0')}-\${dmy[1].padStart(2, '0')}\`;
      }
      const monthDayYear = s.match(/\\b(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)[a-z]*\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(20\\d{2})\\b/i);
      if (monthDayYear) {
        const my = parseMonthYearLabel(\`\${monthDayYear[1]} \${monthDayYear[3]}\`);
        if (my) {
          return \`\${my.year}-\${String(my.month).padStart(2, '0')}-\${String(parseInt(monthDayYear[2], 10)).padStart(2, '0')}\`;
        }
      }
      const dayMonthYear = s.match(/\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)[a-z]*,?\\s+(20\\d{2})\\b/i);
      if (dayMonthYear) {
        const my = parseMonthYearLabel(\`\${dayMonthYear[2]} \${dayMonthYear[3]}\`);
        if (my) {
          return \`\${my.year}-\${String(my.month).padStart(2, '0')}-\${String(parseInt(dayMonthYear[1], 10)).padStart(2, '0')}\`;
        }
      }
    }
    return '';
  }

  function extractDayNumber(el) {
    const raw = String(el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim();
    if (/^(?:[1-9]|[12]\\d|3[01])$/.test(raw)) return parseInt(raw, 10);
    // Tolerate a single tiny dot/bullet or short symbol attached to the day number (e.g. "28 •" or "28*")
    const lead = raw.match(/^([1-9]|[12]\\d|3[01])(?:\\s*[•·.*●])?$/);
    if (lead) return parseInt(lead[1], 10);
    return 0;
  }

  function countDistinctDayNumbers(container) {
    const nums = new Set();
    const cells = container.querySelectorAll('button, [role="button"], [role="gridcell"], td, span, div');
    for (let i = 0; i < cells.length && i < 260; i++) {
      const c = cells[i];
      if (!c || (c.children && c.children.length > 2)) continue;
      const n = extractDayNumber(c);
      if (n >= 1 && n <= 31) {
        nums.add(n);
        if (nums.size >= 20) return nums.size;
      }
    }
    return nums.size;
  }

  function hasActiveBorderOrRingClass(activeClsStr) {
    const tokens = activeClsStr.split(/\\s+/).filter(Boolean);
    for (const tok of tokens) {
      if (tok === 'border-0' || tok === 'border-none' || tok === 'border-transparent' || tok === 'ring-0' || tok === 'ring-none' || tok === 'ring-transparent' || tok.startsWith('ring-offset') || tok === 'outline-none' || tok === 'outline-0') {
        continue;
      }
      if (
        tok === 'border' ||
        /^border-(?:[1-8]|\\[[\\d.]+px\\])$/.test(tok) ||
        /^border-(?:orange|amber|emerald|green|teal|blue|sky|indigo|primary|red|rose|lime|yellow|black|slate|gray|zinc|neutral|\\[#)/.test(tok) ||
        tok === 'ring' ||
        /^ring-(?:[1-8]|inset|\\[[\\d.]+px\\])$/.test(tok) ||
        /^ring-(?:orange|amber|emerald|green|teal|blue|sky|indigo|primary|red|rose|lime|yellow|\\[#)/.test(tok) ||
        /^outline-(?:[1-8]|\\[[\\d.]+px\\])$/.test(tok)
      ) {
        return true;
      }
    }
    return false;
  }

  function isCalendarNavArrow(btn, direction) {
    if (!btn || !isVisible(btn) || btn.disabled || btn.getAttribute('aria-disabled') === 'true') return false;
    if (btn.closest('#slot-master-pro-hud')) return false;
    const label = String(btn.getAttribute('aria-label') || btn.getAttribute('title') || btn.innerText || btn.textContent || '')
      .replace(/\\s+/g, ' ')
      .trim()
      .toLowerCase();
    if (direction === 'next') {
      return label.includes('next') || label.includes('forward') || label === '>' || label === '›' || label === '→' || label === '❯';
    }
    return label.includes('prev') || label.includes('back') || label === '<' || label === '‹' || label === '←' || label === '❮';
  }

  function findCalendarMonthNavButton(headerNode, direction) {
    let container = headerNode?.parentElement || null;
    for (let d = 0; d < 4 && container && container !== document.body; d++) {
      const rect = container.getBoundingClientRect();
      if (rect.height > 140) break;
      const navBtns = Array.from(container.querySelectorAll('button, [role="button"], a')).filter((b) => {
        if (!isVisible(b) || b.disabled || b.getAttribute('aria-disabled') === 'true') return false;
        if (b.closest('#slot-master-pro-hud')) return false;
        const br = b.getBoundingClientRect();
        if (br.width < 12 || br.width > 90 || br.height < 12 || br.height > 90) return false;
        const txt = String(b.innerText || b.textContent || '').trim();
        const hasSvg = Boolean(b.querySelector('svg'));
        return hasSvg || txt.length <= 2 || /next|prev|month|forward|back/i.test(String(b.getAttribute('aria-label') || b.getAttribute('title') || txt));
      });
      const explicit = navBtns.find((b) => isCalendarNavArrow(b, direction));
      if (explicit) return explicit;
      if (navBtns.length >= 2) {
        const sorted = [...navBtns].sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
        return direction === 'next' ? sorted[sorted.length - 1] : sorted[0];
      }
      container = container.parentElement;
    }
    return null;
  }

  function scanAppointmentCalendarDates() {
    const result = {
      hasCalendar: false,
      displayedSelectedIso: '',
      monthYear: null,
      visibleMonthKeys: [],
      nextMonthBtn: null,
      prevMonthBtn: null,
      items: [],
    };
    if (!isIvacSite) return result;

    const bodyText = String(document.body?.innerText || '');
    const isDatePage = isAppointmentDatePage();

    // Read any already-displayed selected date near "Select an Appointment Date" / "Selected Date" (e.g., "28-12-2026" or "2026-12-28")
    const selMatchDmy = bodyText.match(/(?:select(?:ed)?\\s+(?:an?\\s+)?(?:appointment\\s+)?date|appointment\\s+date)[\\s\\S]{0,140}?(\\d{1,2}[-/]\\d{1,2}[-/]20\\d{2})/i);
    const selMatchIso = bodyText.match(/(?:select(?:ed)?\\s+(?:an?\\s+)?(?:appointment\\s+)?date|appointment\\s+date)[\\s\\S]{0,140}?(20\\d{2}[-/]\\d{1,2}[-/]\\d{1,2})/i);
    if (selMatchDmy) {
      result.displayedSelectedIso = normalizePreferredDateIso(selMatchDmy[1]);
    } else if (selMatchIso) {
      result.displayedSelectedIso = normalizePreferredDateIso(selMatchIso[1].replace(/\\//g, '-'));
    }

    // Collect ALL visible Month + Year calendar panels (supports dual-month desktop views, single-month mobile views & Shadow DOM!)
    const rawPanels = [];
    const headerNodes = queryAllDeep('h1, h2, h3, h4, h5, p, span, div, button, caption').filter(
      (el) => isVisible(el) && !el.closest?.('#slot-master-pro-hud') && (!el.children || el.children.length <= 4)
    );
    for (const node of headerNodes) {
      const txt = String(node.innerText || node.textContent || '').replace(/\\s+/g, ' ').trim();
      if (txt.length < 7 || txt.length > 36) continue;
      const parsed = parseMonthYearLabel(txt);
      if (!parsed) continue;
      let matchedRoot = null;
      let anc = node.parentElement;
      for (let depth = 0; depth < 7 && anc && anc !== document.body; depth++) {
        if (countDistinctDayNumbers(anc) >= 18) {
          matchedRoot = anc;
          break;
        }
        anc = anc.parentElement;
      }
      if (matchedRoot) {
        const key = \`\${parsed.year}-\${String(parsed.month).padStart(2, '0')}\`;
        const rect = matchedRoot.getBoundingClientRect();
        rawPanels.push({
          key,
          monthYear: parsed,
          root: matchedRoot,
          headerNode: node,
          area: Math.max(1, rect.width * rect.height),
        });
      }
    }

    // Dedupe panels: keep smallest root per month-year key, and avoid grabbing a shared wrapper covering 2 different months
    const panelsByKey = new Map();
    for (const p of rawPanels) {
      const prev = panelsByKey.get(p.key);
      if (!prev || p.area < prev.area) {
        panelsByKey.set(p.key, p);
      }
    }
    let calendarPanels = Array.from(panelsByKey.values()).sort((a, b) => a.key.localeCompare(b.key));
    if (calendarPanels.length > 1) {
      calendarPanels = calendarPanels.filter(
        (p) => !calendarPanels.some((o) => o !== p && p.root.contains(o.root))
      );
    }

    // Find Next/Prev month buttons across individual panel headers OR their shared dual-month header
    for (const p of calendarPanels) {
      if (!result.nextMonthBtn) result.nextMonthBtn = findCalendarMonthNavButton(p.headerNode, 'next');
      if (!result.prevMonthBtn) result.prevMonthBtn = findCalendarMonthNavButton(p.headerNode, 'prev');
    }
    if ((!result.nextMonthBtn || !result.prevMonthBtn) && calendarPanels.length > 0) {
      const sharedParent = calendarPanels[0].root.parentElement;
      if (sharedParent && sharedParent !== document.body) {
        if (!result.nextMonthBtn) result.nextMonthBtn = findCalendarMonthNavButton(sharedParent.firstElementChild || sharedParent, 'next');
        if (!result.prevMonthBtn) result.prevMonthBtn = findCalendarMonthNavButton(sharedParent.firstElementChild || sharedParent, 'prev');
      }
    }

    // Fallback: if month header wasn't matched as one string (e.g. separate Month/Year <select> or spans), find the smallest card with >=20 day numbers
    if (calendarPanels.length === 0 && isDatePage) {
      const candidates = Array.from(document.querySelectorAll('[role="grid"], table, section, div')).filter((el) => {
        if (!isVisible(el) || el.closest('#slot-master-pro-hud')) return false;
        const r = el.getBoundingClientRect();
        if (r.width < 160 || r.width > 1280 || r.height < 140 || r.height > 920) return false;
        return countDistinctDayNumbers(el) >= 20;
      });
      if (candidates.length > 0) {
        candidates.sort((a, b) => {
          const ra = a.getBoundingClientRect();
          const rb = b.getBoundingClientRect();
          return ra.width * ra.height - rb.width * rb.height;
        });
        const fallbackRoot = candidates[0];
        let fallbackMonthYear = parseMonthYearLabel(String(fallbackRoot.innerText || '').slice(0, 180));
        if (!fallbackMonthYear && result.displayedSelectedIso) {
          const parts = result.displayedSelectedIso.split('-');
          fallbackMonthYear = { year: parseInt(parts[0], 10), month: parseInt(parts[1], 10) };
        }
        if (!fallbackMonthYear) {
          const nowDt = new Date();
          fallbackMonthYear = { year: nowDt.getFullYear(), month: nowDt.getMonth() + 1 };
        }
        const fKey = \`\${fallbackMonthYear.year}-\${String(fallbackMonthYear.month).padStart(2, '0')}\`;
        calendarPanels = [{
          key: fKey,
          monthYear: fallbackMonthYear,
          root: fallbackRoot,
          headerNode: fallbackRoot.firstElementChild || fallbackRoot,
          area: 1,
        }];
        if (!result.nextMonthBtn) result.nextMonthBtn = findCalendarMonthNavButton(fallbackRoot.firstElementChild || fallbackRoot, 'next');
        if (!result.prevMonthBtn) result.prevMonthBtn = findCalendarMonthNavButton(fallbackRoot.firstElementChild || fallbackRoot, 'prev');
      }
    }

    if (calendarPanels.length > 0) {
      result.hasCalendar = true;
      result.monthYear = calendarPanels[0].monthYear;
      result.visibleMonthKeys = calendarPanels.map((p) => p.key);
    }

    const byIso = new Map();
    const registerDayItem = (el, isoDate, labelText, isSelected, score, isOrangeOrRing) => {
      if (!el || !isoDate) return;
      const existing = byIso.get(isoDate);
      if (existing) {
        if (score > existing.score) {
          byIso.set(isoDate, {
            el,
            isoDate,
            labelText,
            isSelected: Boolean(isSelected || existing.isSelected),
            score,
            isOrangeOrRing: Boolean(isOrangeOrRing || existing.isOrangeOrRing),
          });
        } else {
          if (isSelected && !existing.isSelected) existing.isSelected = true;
          if (isOrangeOrRing && !existing.isOrangeOrRing) existing.isOrangeOrRing = true;
        }
        return;
      }
      byIso.set(isoDate, {
        el,
        isoDate,
        labelText,
        isSelected: Boolean(isSelected),
        score,
        isOrangeOrRing: Boolean(isOrangeOrRing),
      });
    };

    // 1. Custom React/Tailwind Calendar (v3 & v4 oklch, pseudo-elements, SVG rings, mobile + ultra-wide + dual-month!)
    for (const panel of calendarPanels) {
      const calendarRoot = panel.root;
      const panelMonthYear = panel.monthYear;
      const rawCells = Array.from(
        calendarRoot.querySelectorAll('button, [role="button"], [role="gridcell"], td, div, span')
      ).filter((el) => {
        if (!el || !isVisible(el) || el.closest('#slot-master-pro-hud')) return false;
        if (el.children && el.children.length > 3) return false;
        const explicitIso = extractExplicitDateFromElement(el);
        const dayNum = extractDayNumber(el);
        if (!dayNum && !explicitIso) return false;
        if (el.tagName === 'DIV' || el.tagName === 'SPAN') {
          const innerBtns = el.querySelectorAll('button, [role="button"]');
          if (innerBtns.length > 1) return false;
        }
        const rect = el.getBoundingClientRect();
        // Responsive bounds: works from compact 320px phones up to wide 4K monitors
        if (rect.width < 12 || rect.width > 260 || rect.height < 12 || rect.height > 180) return false;
        if (isDisabledCalendarAncestor(el, calendarRoot)) return false;
        if (!explicitIso && isOutsideMonthCell(el, calendarRoot)) return false;
        return true;
      });

      const styledDays = rawCells.map((el) => {
        const st = window.getComputedStyle(el);
        const childEls = Array.from(el.children || []).slice(0, 2);
        const childStyles = childEls.map((c) => window.getComputedStyle(c));
        const closestInteractive = el.closest?.('button, [role="button"], [role="gridcell"], td');
        const parentBtn = closestInteractive && closestInteractive !== el && calendarRoot.contains(closestInteractive)
          ? closestInteractive
          : null;
        const pst = parentBtn ? window.getComputedStyle(parentBtn) : null;
        let outerSingle = null;
        const upStart = parentBtn || el;
        if (upStart.parentElement && calendarRoot.contains(upStart.parentElement) && upStart.parentElement !== calendarRoot) {
          const up = upStart.parentElement;
          const ur = up.getBoundingClientRect();
          if (ur.width <= 260 && ur.height <= 180) {
            outerSingle = up;
          }
        }
        const ost = outerSingle ? window.getComputedStyle(outerSingle) : null;

        const pseudoSelf = inspectPseudoElementIndicators(el);
        const pseudoParent = parentBtn ? inspectPseudoElementIndicators(parentBtn) : { hasColoredBg: false, hasRing: false, isVivid: false, isOrange: false };
        const hasSvgRing = hasSvgRingIndicator(el) || Boolean(parentBtn && hasSvgRingIndicator(parentBtn));

        const activeClsStr = [
          String(el.className || ''),
          ...childEls.map((c) => String(c.className || '')),
          parentBtn ? String(parentBtn.className || '') : '',
          outerSingle ? String(outerSingle.className || '') : '',
        ]
          .join(' ')
          .toLowerCase()
          .split(/\\s+/)
          .filter((tok) => tok && !tok.includes(':'))
          .join(' ');

        const hasColoredBg =
          hasNonWhiteColoredBg(st) ||
          childStyles.some((cs) => hasNonWhiteColoredBg(cs)) ||
          hasNonWhiteColoredBg(pst) ||
          hasNonWhiteColoredBg(ost) ||
          pseudoSelf.hasColoredBg ||
          pseudoParent.hasColoredBg;

        const hasStrongBorder =
          hasStrongColoredBorderOrOutline(st) ||
          childStyles.some((cs) => hasStrongColoredBorderOrOutline(cs)) ||
          hasStrongColoredBorderOrOutline(pst) ||
          hasStrongColoredBorderOrOutline(ost) ||
          pseudoSelf.hasRing ||
          pseudoParent.hasRing ||
          hasSvgRing ||
          hasActiveBorderOrRingClass(activeClsStr);

        const hasVisibleBorder =
          hasStrongBorder ||
          hasVisibleRingOrBorder(st, el) ||
          childStyles.some((cs, idx) => hasVisibleRingOrBorder(cs, childEls[idx])) ||
          hasVisibleRingOrBorder(pst, parentBtn) ||
          hasVisibleRingOrBorder(ost, outerSingle);

        const isDarkText =
          isDarkOrCrispText(st) ||
          childStyles.some((cs) => isDarkOrCrispText(cs)) ||
          isDarkOrCrispText(pst);

        const isButton =
          el.tagName === 'BUTTON' ||
          el.getAttribute('role') === 'button' ||
          Boolean(parentBtn && (parentBtn.tagName === 'BUTTON' || parentBtn.getAttribute('role') === 'button'));
        const innerBtn = el.querySelector?.('button:not([disabled]), [role="button"]:not([aria-disabled="true"])');
        const clickTarget =
          innerBtn && isVisible(innerBtn)
            ? innerBtn
            : parentBtn && (parentBtn.tagName === 'BUTTON' || parentBtn.getAttribute('role') === 'button')
            ? parentBtn
            : el;
        const isPointer =
          st.cursor === 'pointer' ||
          Boolean(pst && pst.cursor === 'pointer') ||
          Boolean(ost && ost.cursor === 'pointer') ||
          childStyles.some((cs) => cs.cursor === 'pointer');
        const cls = activeClsStr;

        const checkSelectedFill = (styleObj) => {
          if (!styleObj) return false;
          const rgb = parseRgbColor(styleObj.backgroundColor);
          if (!rgb || rgb.a < 0.35) return false;
          const sat = Math.max(rgb.r, rgb.g, rgb.b) - Math.min(rgb.r, rgb.g, rgb.b);
          return sat >= 36;
        };
        const checkOrangeStyle = (styleObj) => {
          if (!styleObj) return false;
          return (
            isOrangeOrWarmColor(parseRgbColor(styleObj.backgroundColor)) ||
            isOrangeOrWarmColor(parseRgbColor(styleObj.borderTopColor)) ||
            isOrangeOrWarmColor(parseRgbColor(styleObj.outlineColor))
          );
        };
        const isVividSelected =
          checkSelectedFill(st) ||
          childStyles.some((cs) => checkSelectedFill(cs)) ||
          checkSelectedFill(pst) ||
          checkSelectedFill(ost) ||
          pseudoSelf.isVivid ||
          pseudoParent.isVivid;
        const isOrangeIndicator =
          checkOrangeStyle(st) ||
          childStyles.some((cs) => checkOrangeStyle(cs)) ||
          checkOrangeStyle(pst) ||
          checkOrangeStyle(ost) ||
          pseudoSelf.isOrange ||
          pseudoParent.isOrange ||
          cls.includes('bg-orange') ||
          cls.includes('border-orange') ||
          cls.includes('ring-orange') ||
          cls.includes('bg-amber') ||
          cls.includes('border-amber') ||
          cls.includes('ring-amber');

        const isSelected =
          isVividSelected ||
          el.getAttribute('aria-selected') === 'true' ||
          el.getAttribute('aria-pressed') === 'true' ||
          el.getAttribute('aria-current') === 'date' ||
          el.getAttribute('data-selected') === 'true' ||
          el.getAttribute('data-state') === 'selected' ||
          Boolean(parentBtn && (
            parentBtn.getAttribute('aria-selected') === 'true' ||
            parentBtn.getAttribute('aria-pressed') === 'true' ||
            parentBtn.getAttribute('aria-current') === 'date' ||
            parentBtn.getAttribute('data-selected') === 'true' ||
            parentBtn.getAttribute('data-state') === 'selected'
          )) ||
          cls.includes('selected') ||
          cls.includes('bg-orange') ||
          cls.includes('bg-amber') ||
          cls.includes('bg-primary');

        const hasStrongIndicator = isOrangeIndicator || isVividSelected || hasStrongBorder || hasSvgRing;
        const looksAvailableClass =
          hasActiveBorderOrRingClass(cls) ||
          cls.includes('rounded-full') ||
          cls.includes('available') ||
          cls.includes('cursor-pointer');

        const explicitIso =
          extractExplicitDateFromElement(clickTarget) ||
          extractExplicitDateFromElement(el) ||
          (parentBtn ? extractExplicitDateFromElement(parentBtn) : '');
        const fallbackDayNum = extractDayNumber(el) || extractDayNumber(clickTarget);

        const score =
          (clickTarget.tagName === 'BUTTON' ? 20 : 0) +
          (isOrangeIndicator ? 16 : 0) +
          (isVividSelected ? 12 : 0) +
          (hasColoredBg ? 10 : 0) +
          (hasStrongBorder ? 10 : hasVisibleBorder ? 5 : 0) +
          (hasSvgRing ? 8 : 0) +
          (isPointer ? 4 : 0) +
          (isDarkText ? 3 : 0);

        return {
          el: clickTarget,
          fallbackDayNum,
          explicitIso,
          hasColoredBg,
          hasVisibleBorder,
          hasStrongIndicator,
          isOrangeIndicator,
          isVividSelected,
          isDarkText,
          isButton,
          isPointer,
          isSelected,
          looksAvailableClass,
          score,
        };
      });

      // Count how many calendar day cells are explicitly disabled/muted inside this panel.
      // When the calendar uses real disabled states (>=3 disabled day buttons/cells), EVERY remaining enabled clickable day cell IS an open selectable date!
      const disabledDayCount = Array.from(
        calendarRoot.querySelectorAll('button, [role="button"], [role="gridcell"], td')
      ).filter((el) => {
        if (!el || !isVisible(el) || el.closest?.('#slot-master-pro-hud')) return false;
        if (!extractDayNumber(el) && !extractExplicitDateFromElement(el)) return false;
        return isDisabledCalendarAncestor(el, calendarRoot);
      }).length;

      const strongCount = styledDays.filter((d) => d.hasStrongIndicator).length;
      const anyHighlightedOrBordered = styledDays.some((d) => d.hasColoredBg || d.hasVisibleBorder);
      const borderedOrColoredCount = styledDays.filter((d) => d.hasColoredBg || d.hasVisibleBorder).length;

      // Only narrow strictly by strong visual ring/fill when the calendar does NOT mark unavailable days as disabled!
      // Otherwise (when unavailable days are disabled buttons), keep all enabled dark/clickable dates so open dates are never dropped.
      const calendarUsesExplicitDisabled = disabledDayCount >= 3;
      const useStrongFilter = !calendarUsesExplicitDisabled && strongCount > 0 && strongCount < styledDays.length;

      for (const d of styledDays) {
        if (calendarUsesExplicitDisabled) {
          if (!d.isButton && !d.isPointer && !d.hasStrongIndicator && !d.hasColoredBg && !d.isDarkText && !d.looksAvailableClass) {
            continue;
          }
        } else if (useStrongFilter) {
          if (!d.hasStrongIndicator && !d.hasColoredBg) {
            const keepDarkClickable = strongCount <= 2 && d.isButton && d.isDarkText && d.isPointer;
            if (!keepDarkClickable) continue;
          }
        } else if (anyHighlightedOrBordered) {
          if (!(d.hasColoredBg || d.hasVisibleBorder)) {
            const keepDarkClickable = borderedOrColoredCount <= 2 && d.isButton && d.isDarkText && d.isPointer;
            if (!keepDarkClickable) continue;
          }
        } else {
          if (!d.isButton && !d.isPointer && !d.isDarkText && !d.looksAvailableClass) continue;
        }

        let isoDate = d.explicitIso;
        if (!isoDate) {
          const dayNum = d.fallbackDayNum || extractDayNumber(d.el);
          if (!dayNum || dayNum < 1 || dayNum > 31) continue;
          isoDate = \`\${panelMonthYear.year}-\${String(panelMonthYear.month).padStart(2, '0')}-\${String(dayNum).padStart(2, '0')}\`;
        }
        const selected = d.isSelected || Boolean(result.displayedSelectedIso && result.displayedSelectedIso === isoDate);
        registerDayItem(d.el, isoDate, isoDate, selected, d.score, d.hasStrongIndicator);
      }
    }

    // 2. Traditional <select> / library datepickers fallback
    if (byIso.size === 0 && (isDatePage || queryAllDeep('select[name*="date" i], select[id*="date" i], [data-date], .rdp-day, .flatpickr-day, .react-datepicker__day').length > 0)) {
      const legacyControls = queryAllDeep(
        'select[name*="date" i] option, select[id*="date" i] option, button[data-date], td[data-date], button[name="day"]:not([disabled]), .rdp-day:not([disabled]), [role="gridcell"] button:not([disabled]), .flatpickr-day:not(.flatpickr-disabled), .react-datepicker__day:not(.react-datepicker__day--disabled), .datepicker-days td.day:not(.disabled), .ant-picker-cell:not(.ant-picker-cell-disabled), [data-available="true"]'
      );
      for (const el of legacyControls) {
        if (el.disabled || el.getAttribute?.('aria-disabled') === 'true' || el.classList?.contains('disabled') || el.classList?.contains('flatpickr-disabled')) continue;
        if (el.closest && el.closest('#slot-master-pro-hud')) continue;
        if (el.tagName !== 'OPTION' && !isVisible(el)) continue;
        const explicitIso = extractExplicitDateFromElement(el);
        const text = (explicitIso || el.getAttribute('data-date') || el.getAttribute('aria-label') || el.value || el.textContent || '').trim();
        if (!text || text.toLowerCase().includes('select') || text.toLowerCase().includes('no date')) continue;
        const isoGuess = explicitIso || normalizePreferredDateIso(text) || text;
        const isSel =
          (el.tagName === 'OPTION' && Boolean(el.selected)) ||
          el.getAttribute('aria-selected') === 'true' ||
          el.classList?.contains('selected') ||
          el.classList?.contains('active');
        registerDayItem(el, isoGuess, text, isSel, el.tagName === 'BUTTON' ? 20 : 10, isSel);
      }
    }

    // 3. Date cards / chips / radio buttons / combobox options showing full formatted dates (e.g., "29 Dec 2026", "29-12-2026")
    if (byIso.size === 0 && isDatePage) {
      const dateCards = queryAllDeep('button, [role="button"], [role="option"], [role="radio"], label, div[class*="cursor-pointer"]').filter((el) => {
        if (!el || !isVisible(el) || el.closest?.('#slot-master-pro-hud')) return false;
        if (el.disabled || el.getAttribute?.('aria-disabled') === 'true') return false;
        if (el.tagName === 'DIV' && el.querySelector('button, [role="button"], a')) return false;
        const st = window.getComputedStyle(el);
        if (st.pointerEvents === 'none' || st.cursor === 'not-allowed' || parseFloat(st.opacity || '1') < 0.45) return false;
        const raw = String(el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim();
        if (!raw || raw.length > 64) return false;
        const low = raw.toLowerCase();
        if (/full|booked|unavailable|sold out|0 slot|closed|continue|confirm|cancel|back|next|prev/.test(low)) return false;
        return Boolean(
          extractExplicitDateFromElement(el) ||
          /\\b20\\d{2}[-/]\\d{1,2}[-/]\\d{1,2}\\b/.test(raw) ||
          /\\b\\d{1,2}[-/]\\d{1,2}[-/]20\\d{2}\\b/.test(raw) ||
          /\\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+20\\d{2}\\b/i.test(raw) ||
          /\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*,?\\s+20\\d{2}\\b/i.test(raw)
        );
      });
      for (const el of dateCards) {
        const raw = String(el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim();
        let iso = extractExplicitDateFromElement(el);
        if (!iso) {
          const isoM = raw.match(/(20\\d{2})[-/](\\d{1,2})[-/](\\d{1,2})/);
          const dmyM = raw.match(/\\b(\\d{1,2})[-/](\\d{1,2})[-/](20\\d{2})\\b/);
          const mdyM = raw.match(/\\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(20\\d{2})\\b/i);
          const dMonY = raw.match(/\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*,?\\s+(20\\d{2})\\b/i);
          if (isoM) iso = \`\${isoM[1]}-\${isoM[2].padStart(2, '0')}-\${isoM[3].padStart(2, '0')}\`;
          else if (dmyM) iso = \`\${dmyM[3]}-\${dmyM[2].padStart(2, '0')}-\${dmyM[1].padStart(2, '0')}\`;
          else if (mdyM) {
            const my = parseMonthYearLabel(\`\${mdyM[1]} \${mdyM[3]}\`);
            if (my) iso = \`\${my.year}-\${String(my.month).padStart(2, '0')}-\${String(parseInt(mdyM[2], 10)).padStart(2, '0')}\`;
          } else if (dMonY) {
            const my = parseMonthYearLabel(\`\${dMonY[2]} \${dMonY[3]}\`);
            if (my) iso = \`\${my.year}-\${String(my.month).padStart(2, '0')}-\${String(parseInt(dMonY[1], 10)).padStart(2, '0')}\`;
          }
        }
        if (!iso) continue;
        const isSel =
          el.getAttribute('aria-selected') === 'true' ||
          el.getAttribute('aria-checked') === 'true' ||
          el.getAttribute('aria-pressed') === 'true' ||
          el.getAttribute('data-state') === 'checked' ||
          el.getAttribute('data-state') === 'selected' ||
          Boolean(result.displayedSelectedIso && result.displayedSelectedIso === iso);
        registerDayItem(el, iso, raw, isSel, 18, isSel);
      }
      if (byIso.size > 0) result.hasCalendar = true;
    }

    result.items = Array.from(byIso.values())
      .map(({ el, isoDate, labelText, isSelected }) => ({ el, isoDate, labelText, isSelected }))
      .sort((a, b) => String(a.isoDate).localeCompare(String(b.isoDate)));

    return result;
  }

  function buildPrioritizedDateCandidates(calItems, profile) {
    const preferredRaw = Array.isArray(profile?.preferredDates) ? profile.preferredDates : [];
    const preferredIso = preferredRaw.map((d) => normalizePreferredDateIso(d)).filter(Boolean);
    const smartRotationEnabled = profile?.smartDateRotation !== false;
    const ordered = [];
    const seen = new Set();

    // 1. User's preferred dates that are open on this calendar (in exact user priority order)
    for (const pref of preferredIso) {
      const exact = calItems.find((it) => it.isoDate === pref || it.labelText.includes(pref));
      if (exact && !seen.has(exact.isoDate)) {
        seen.add(exact.isoDate);
        const knownCount = Number(latestDateSlotCountsMap?.[exact.isoDate] || latestDateSlotCountsMap?.[exact.labelText] || 0);
        const recentHits = Number(exhaustedDateHits.get(exact.isoDate)?.count || 0);
        ordered.push({ ...exact, isPreferred: true, knownSlotCount: knownCount, recentFailHits: recentHits });
      }
    }

    // Strictly honor Smart Date Rotation = OFF when user specified preferred dates
    if (!smartRotationEnabled && preferredIso.length > 0) {
      return ordered;
    }

    // 2. Smart Date Rotation backup pool: prioritize higher known open slot counts and fewer recent misses
    const rest = [];
    for (const it of calItems) {
      if (!seen.has(it.isoDate)) {
        seen.add(it.isoDate);
        const knownCount = Number(latestDateSlotCountsMap?.[it.isoDate] || latestDateSlotCountsMap?.[it.labelText] || 0);
        const recentHits = Number(exhaustedDateHits.get(it.isoDate)?.count || 0);
        rest.push({ ...it, isPreferred: false, knownSlotCount: knownCount, recentFailHits: recentHits });
      }
    }
    const inGoldenRush = getBstDropWindowPhase() === 'golden_rush';
    rest.sort((a, b) => {
      if (inGoldenRush || a.knownSlotCount !== b.knownSlotCount) {
        const ac = a.knownSlotCount >= 2 ? a.knownSlotCount : 0;
        const bc = b.knownSlotCount >= 2 ? b.knownSlotCount : 0;
        if (bc !== ac) return bc - ac;
      }
      if (a.recentFailHits !== b.recentFailHits) {
        return a.recentFailHits - b.recentFailHits;
      }
      return String(a.isoDate || '').localeCompare(String(b.isoDate || ''));
    });
    for (const it of rest) ordered.push(it);
    return ordered;
  }

  function handleDatePageConfirmModal(profile) {
    if (!appEnabled || !isTopFrame) return false;
    if (hasUnsolvedCaptcha() || hasEmptyOtpField()) return false;
    const rawModals = queryAllDeep(
      '[role="dialog"], [aria-modal="true"], dialog[open], .modal.show, .swal2-popup, [class*="modal" i], [class*="dialog" i], div[class*="fixed"][class*="inset-0"]'
    ).filter((el) => {
      if (!isVisible(el) || el.closest?.('#slot-master-pro-hud') || el.closest?.('#slot-master-pro-login-bar')) return false;
      const r = el.getBoundingClientRect();
      if (r.width < 180 || r.height < 80) return false;
      const isExplicit = el.matches?.('[role="dialog"], [aria-modal="true"], dialog[open], .modal.show, .swal2-popup');
      if (!isExplicit && getEffectiveZIndex(el) < 20) return false;
      const txt = String(el.innerText || el.textContent || '').trim();
      if (!txt || txt.length < 4 || txt.length > 2500) return false;
      const low = txt.toLowerCase();
      if (low.includes('captcha') || low.includes('verify you are human') || low.includes('enter otp') || low.includes('verification code')) return false;
      return true;
    });
    if (rawModals.length === 0) return false;

    const leaf = rawModals.filter((m) => !rawModals.some((o) => o !== m && m.contains(o)));
    leaf.sort((a, b) => getEffectiveZIndex(b) - getEffectiveZIndex(a));
    const modal = leaf[0];
    if (!modal) return false;

    const modalTextLower = String(modal.innerText || modal.textContent || '').replace(/\\s+/g, ' ').trim().toLowerCase();
    // If this is a "No slot / Full" alert modal, dismiss it immediately so we rotate to the next date
    if (NO_SLOT_ERROR_REGEX.test(modalTextLower)) {
      const okBtn = Array.from(modal.querySelectorAll('button, [role="button"], a')).find((b) => {
        if (!isVisible(b) || b.disabled) return false;
        const t = normalizeModalBtnText(b);
        return t === 'ok' || t === 'okay' || t === 'close' || t === 'dismiss' || t === 'got it' || t === '×' || t === 'x' || t === 'try again';
      });
      if (okBtn) {
        lastDismissedNoSlotAt = Date.now();
        lastDismissedNoSlotText = modalTextLower.slice(0, 140);
        smartClickElement(okBtn);
        setTimeout(() => runAutoAssistPass(true).catch(() => {}), 35);
        return true;
      }
      return false;
    }

    // Check any consent/declaration checkboxes inside the Date Confirm modal first
    if (checkUncheckedConsentBoxesInside(modal) > 0) {
      setTimeout(() => runAutoAssistPass(true).catch(() => {}), 140);
      return true;
    }

    const confirmKeywords = [
      'confirm booking',
      'confirm appointment',
      'confirm date',
      'confirm slot',
      'confirm & continue',
      'confirm and continue',
      'confirm to continue',
      'confirm & proceed',
      'confirm and proceed',
      'confirm & pay',
      'confirm and pay',
      'continue booking',
      'yes, confirm',
      'yes',
      'confirm',
      'proceed',
      'continue',
      'কনফার্ম',
      'নিশ্চিত করুন',
    ];
    const btns = Array.from(modal.querySelectorAll('button, [role="button"], input[type="submit"], input[type="button"], a[role="button"], a')).filter((b) => {
      if (!isVisible(b) || b.disabled || b.getAttribute?.('aria-disabled') === 'true') return false;
      const st = window.getComputedStyle(b);
      if (st.pointerEvents === 'none' || st.cursor === 'not-allowed' || parseFloat(st.opacity || '1') < 0.35) return false;
      const t = normalizeModalBtnText(b);
      if (!t || t.length > 52) return false;
      if (/cancel|back|close|no|dismiss|edit|delete|remove|download|print/.test(t)) return false;
      if ((t.includes('pay') || t.includes('payment')) && profile && profile.autoJumpToPayment === false) return false;
      return confirmKeywords.some((kw) => t === kw || t.includes(kw));
    });
    if (btns.length === 0) return false;

    btns.sort((a, b) => {
      const ta = normalizeModalBtnText(a);
      const tb = normalizeModalBtnText(b);
      const ia = confirmKeywords.findIndex((kw) => ta === kw || ta.includes(kw));
      const ib = confirmKeywords.findIndex((kw) => tb === kw || tb.includes(kw));
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });

    const target = btns[0];
    const lbl = normalizeModalBtnText(target) || 'confirm';
    const modalKey = \`\${activeHuntedDateIso || 'any'}|\${lbl}\`;
    const nowModalMs = Date.now();
    // Prevent duplicate rapid clicks while the server processes the confirmation modal
    if (lastDateConfirmModalKey === modalKey && nowModalMs - lastDateConfirmModalClickAt < 220) {
      return true;
    }
    lastDateConfirmModalKey = modalKey;
    lastDateConfirmModalClickAt = nowModalMs;
    lastAdvanceAt = nowModalMs;
    activeDateContinueClickedAt = nowModalMs;
    if (activeHuntedDateIso) {
      safeSendMessage({
        type: 'SLOT_CLAIM',
        date: activeHuntedDateIso,
        timeSlot: '',
        status: 'locking',
        profileId: profile?.id || '',
        profileLabel: profile?.label || '',
      });
    }
    triggerMainWorldClick(target, { forceReact: true, escalateAll: true });
    flashHud('CONFIRMED!');
    setHudHint(\`Auto-clicked modal "\${lbl}"\`);
    reportLiveStep(
      'date_confirm_modal',
      \`Auto-clicked "\${lbl}" inside Date Confirmation modal for \${activeHuntedDateIso || 'selected date'}.\`,
      \`ডেট কনফার্মেশন পপআপে স্বয়ংক্রিয়ভাবে "\${lbl}" ক্লিক করা হয়েছে।\`,
      'slot'
    );
    try {
      requestAnimationFrame(() => {
        if (contextAlive && appEnabled) scanAndNotifyPaymentLink(profile);
      });
    } catch (_e) {}
    for (const ms of [35, 110, 260, 550, 950]) {
      setTimeout(() => {
        if (contextAlive && appEnabled) scanAndNotifyPaymentLink(profile);
      }, ms);
    }
    setTimeout(() => runAutoAssistPass(true).catch(() => {}), 60);
    return true;
  }

  function findBookingActionButton() {
    const priorityKeywords = [
      'continue booking',
      'proceed to booking',
      'confirm booking',
      'confirm & book',
      'confirm and book',
      'book appointment',
      'book now',
      'book slot',
      'confirm appointment',
      'confirm date',
      'confirm slot',
      'proceed to payment',
      'make payment',
      'go to payment',
      'pay now',
      'confirm & pay',
      'confirm and pay',
      'confirm & proceed',
      'confirm and proceed',
      'confirm & continue',
      'confirm and continue',
      'confirm to continue',
      'save & continue',
      'save and continue',
      'continue to payment',
      'confirm',
      'continue',
      'proceed',
      'কনফার্ম',
      'নিশ্চিত করুন',
    ];
    const negativeKeywords = [
      'cancel',
      'back',
      'previous',
      'logout',
      'log out',
      'sign out',
      'delete',
      'remove',
      'close',
      'download',
      'print',
      'edit',
      'reset',
      'clear',
      'resend',
    ];

    const candidates = queryAllDeep(
      'button, input[type="submit"], input[type="button"], a[role="button"], a[href], [role="button"], div[class*="cursor-pointer"]'
    ).filter((el) => {
      if (!el || el.closest?.('#slot-master-pro-hud') || el.closest?.('#slot-master-pro-login-bar')) return false;
      if (el.disabled || el.getAttribute?.('aria-disabled') === 'true') return false;
      if (el.hasAttribute?.('download') || el.querySelector?.('input[type="file"]')) return false;
      const tag = String(el.tagName || '').toLowerCase();
      if (tag === 'div' && el.querySelector('button, [role="button"], a')) return false;
      const st = window.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || st.pointerEvents === 'none' || st.cursor === 'not-allowed') return false;
      const op = parseFloat(st.opacity || '1');
      if (op < 0.35) return false;
      if (document.querySelector('iframe[src*="challenges.cloudflare.com"], .cf-turnstile')) {
        if (op < 0.78) return false;
        const bgMatch = String(st.backgroundColor || '').match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/);
        if (bgMatch) {
          const r = Number(bgMatch[1]), g = Number(bgMatch[2]), bl = Number(bgMatch[3]);
          const a = bgMatch[4] === undefined ? 1 : Number(bgMatch[4]);
          if (a > 0 && a < 0.78) return false;
          if (r >= 220 && g >= 165 && bl >= 135 && bl < 220) return false;
        }
      }
      const rect = el.getBoundingClientRect();
      if (rect.width < 30 || rect.height < 20) return false;
      return true;
    });

    const matches = [];
    for (const btn of candidates) {
      const txt = normalizeModalBtnText(btn);
      if (!txt || txt.length > 60) continue;
      if (/^\\d{1,2}$/.test(txt)) continue;
      if (negativeKeywords.some((neg) => txt.includes(neg))) continue;
      let bestKwIdx = -1;
      for (let i = 0; i < priorityKeywords.length; i++) {
        const kw = priorityKeywords[i];
        if (txt === kw || txt.includes(kw)) {
          bestKwIdx = i;
          break;
        }
      }
      if (bestKwIdx === -1) continue;
      const inModal = Boolean(
        btn.closest?.('[role="dialog"], [aria-modal="true"], dialog[open], .modal, [class*="modal" i], [class*="dialog" i]') ||
        getEffectiveZIndex(btn) >= 20
      );
      const isExact = txt === priorityKeywords[bestKwIdx];
      matches.push({
        btn,
        label: txt,
        inModal,
        z: getEffectiveZIndex(btn),
        kwIdx: bestKwIdx,
        isExact,
        isButtonTag: btn.tagName === 'BUTTON' || btn.tagName === 'INPUT',
      });
    }
    if (matches.length === 0) return null;

    matches.sort((a, b) => {
      // 1. Buttons inside an open topmost modal/dialog ALWAYS win over underlying page buttons
      if (a.inModal !== b.inModal) return a.inModal ? -1 : 1;
      if (a.inModal && b.z !== a.z) return b.z - a.z;
      // 2. Keyword priority ("continue booking" > "confirm booking" > "confirm date" > "confirm" > "continue")
      if (a.kwIdx !== b.kwIdx) return a.kwIdx - b.kwIdx;
      // 3. Exact label match & native <button>
      if (a.isExact !== b.isExact) return a.isExact ? -1 : 1;
      if (a.isButtonTag !== b.isButtonTag) return a.isButtonTag ? -1 : 1;
      return 0;
    });
    return { btn: matches[0].btn, label: matches[0].label, inModal: matches[0].inModal };
  }

  function clickContinueBookingButton(profile) {
    if (!appEnabled || !isTopFrame) return false;
    if (hasUnsolvedCaptcha()) return false;
    // Always handle any open Date Confirmation modal first
    if (handleDatePageConfirmModal(profile)) return true;
    if (tryClickCustomMappedSelector('date_booking', 'Continue Booking')) {
      lastAdvanceAt = Date.now();
      activeDateContinueClickedAt = Date.now();
      activeDateContinueClickCount += 1;
      return true;
    }
    const bookingBtn = findBookingActionButton();
    if (!bookingBtn) {
      stepRetryCounts.date_booking = Number(stepRetryCounts.date_booking || 0) + 1;
      if (stepRetryCounts.date_booking >= 5) {
        reportStepDebug(
          'date_booking',
          'stuck',
          'Date/Booking button not found — click Map Button or Retry.',
          'তারিখ/বুকিং বাটন পাওয়া যায়নি — বাটন ম্যাপ বা রিট্রাই করুন।',
          stepRetryCounts.date_booking
        );
      }
      return false;
    }
    stepRetryCounts.date_booking = 0;
    reportStepDebug('date_booking', 'running', \`Clicking "\${bookingBtn.label}"...\`, \`"\${bookingBtn.label}" ক্লিক হচ্ছে...\`, 0);
    if ((bookingBtn.label.includes('pay') || bookingBtn.label.includes('payment')) && profile && profile.autoJumpToPayment === false) {
      return false;
    }
    lastAdvanceAt = Date.now();
    activeDateContinueClickedAt = Date.now();
    activeDateContinueClickCount += 1;
    triggerMainWorldClick(bookingBtn.btn, { forceReact: true, escalateAll: true });
    if (bookingBtn.btn.getAttribute?.('type') === 'submit' && bookingBtn.btn.form && typeof bookingBtn.btn.form.requestSubmit === 'function') {
      const targetBtn = bookingBtn.btn;
      setTimeout(() => {
        if (contextAlive && appEnabled && document.contains(targetBtn) && isVisible(targetBtn) && !targetBtn.disabled && isAppointmentDatePage()) {
          try { targetBtn.form.requestSubmit(targetBtn); } catch (_e3) {}
        }
      }, slotLockConfig?.enabled !== false ? 85 : 180);
    }
    flashHud('BOOKING!');
    setHudHint(\`Booked \${activeHuntedDateIso || 'date'} → "\${bookingBtn.label}"\`);
    reportLiveStep(
      'continue_booking',
      \`Rapidly clicked "\${bookingBtn.label}" for date \${activeHuntedDateIso || 'selected'} — advancing to payment.\`,
      \`তারিখ \${activeHuntedDateIso || 'নির্বাচিত'} এর জন্য দ্রুত "\${bookingBtn.label}" ক্লিক করা হয়েছে — পেমেন্ট পেজে নেওয়া হচ্ছে।\`,
      'slot'
    );
    // Immediately check for newly opened Confirm modal OR payment gateway link right after clicking Continue Booking
    try {
      requestAnimationFrame(() => {
        if (!contextAlive || !appEnabled) return;
        handleDatePageConfirmModal(profile);
        scanAndNotifyPaymentLink(profile);
      });
    } catch (_e) {}
    const fastDelays = slotLockConfig?.enabled !== false ? [30, 80, 160, 300, 550, 900] : [60, 180, 420, 850];
    for (const ms of fastDelays) {
      setTimeout(() => {
        if (!contextAlive || !appEnabled) return;
        handleDatePageConfirmModal(profile);
        scanAndNotifyPaymentLink(profile);
      }, ms);
    }
    return true;
  }

  function scheduleContinueBookingRetries(profile) {
    for (const tid of continueBookingRetryTimers) clearTimeout(tid);
    continueBookingRetryTimers = [];
    const startPath = location.pathname;
    const startDate = activeHuntedDateIso;
    // Try synchronously right away before queuing retry timers (avoids browser timer clamping)
    try {
      selectAvailableTimeSlot(slotLockConfig?.preferredTimeWindow);
      if (clickContinueBookingButton(profile)) return;
    } catch (_e) {}
    const delays = [25, 65, 130, 220, 360, 550, 820];
    for (const ms of delays) {
      const tid = setTimeout(() => {
        if (!contextAlive || !appEnabled) return;
        if (location.pathname !== startPath) return;
        if (startDate && activeHuntedDateIso !== startDate) return;
        const err = detectNoSlotErrorSignal();
        const freshErr =
          (err && err !== activeDateToastBaseline) ||
          lastNoSlotMutationAt > activeHuntedDateClickedAt ||
          lastDismissedNoSlotAt > activeHuntedDateClickedAt;
        if (freshErr) {
          for (const rem of continueBookingRetryTimers) clearTimeout(rem);
          continueBookingRetryTimers = [];
          runAutoAssistPass(true).catch(() => {});
          return;
        }
        // Re-try time slot selection in case time slots loaded asynchronously after date click
        selectAvailableTimeSlot(slotLockConfig?.preferredTimeWindow);
        if (clickContinueBookingButton(profile)) {
          for (const rem of continueBookingRetryTimers) clearTimeout(rem);
          continueBookingRetryTimers = [];
        }
      }, ms);
      continueBookingRetryTimers.push(tid);
    }
  }

  function clickCalendarDateCandidate(chosen) {
    if (!chosen || !chosen.el) return false;
    try {
      if (chosen.el.tagName === 'OPTION' && chosen.el.parentElement && chosen.el.parentElement.tagName === 'SELECT') {
        setNativeValue(chosen.el.parentElement, chosen.el.value);
      } else {
        const el = chosen.el;
        const prevOutline = el.style.outline;
        el.dataset.smpOutline = '1';
        el.style.outline = '3px solid #10b981';
        triggerMainWorldClick(el, { forceReact: true });
        setTimeout(() => {
          try {
            if (el.dataset) delete el.dataset.smpOutline;
            el.style.outline = prevOutline || '';
          } catch (_e) {}
        }, 450);
      }
      return true;
    } catch (_e) {
      return false;
    }
  }

  function markDateExhausted(isoDate, reason) {
    if (!isoDate) return;
    const now = Date.now();
    const prevHit = exhaustedDateHits.get(isoDate);
    const hits = prevHit && now - prevHit.lastAt < 25000 ? prevHit.count + 1 : 1;
    exhaustedDateHits.set(isoDate, { count: hits, lastAt: now });
    const inRush = getBstDropWindowPhase() === 'golden_rush';
    // Fast re-check on first 2 misses so fresh cancellations get caught; back off briefly after 3+ misses in rush
    const cooldownMs =
      inRush && hits >= 3
        ? 6000
        : inRush
        ? 2200
        : turboMode || slotLockConfig?.enabled !== false
        ? 2500
        : 4000;
    exhaustedDates.set(isoDate, { until: now + cooldownMs, reason: String(reason || 'No slot') });
  }

  function pruneExhaustedDates(nowMs) {
    for (const [iso, meta] of exhaustedDates.entries()) {
      if (!meta || nowMs >= meta.until) {
        exhaustedDates.delete(iso);
      }
    }
    for (const [iso, hit] of exhaustedDateHits.entries()) {
      if (!hit || nowMs - hit.lastAt > 60000) {
        exhaustedDateHits.delete(iso);
      }
    }
  }

  function huntAndBookAvailableSlot(profile) {
    const idGuard = checkLivePassportDobMismatch(profile);
    if (idGuard.blocked) {
      return { handled: true, blockedByIdentity: true };
    }
    const now = Date.now();
    const minStepGap = turboMode || slotLockConfig?.enabled !== false ? 12 : 28;
    if (now - lastDateHuntStepAt < minStepGap) return { handled: true };
    lastDateHuntStepAt = now;

    // 0. If a Date Confirmation modal or No-Slot modal is currently open on top, handle it FIRST!
    if (handleDatePageConfirmModal(profile)) {
      return { handled: true, date: activeHuntedDateIso || 'confirmed' };
    }

    const canAutoBook = Boolean(autoAdvanceSteps || currentState === 'running' || autoFillOnLoad);
    const smartRotationEnabled = profile?.smartDateRotation !== false;
    const cal = scanAppointmentCalendarDates();
    if (!cal.hasCalendar && cal.items.length === 0) {
      // Fallback: if on a Date page with a native <input type="date"> or unopened date dropdown trigger, fill/open it!
      if (isAppointmentDatePage()) {
        const nativeDateInput = queryAllDeep('input[type="date"]').find((el) => isVisible(el) && !el.disabled && !el.closest?.('#slot-master-pro-hud'));
        const prefIso = normalizePreferredDateIso((profile?.preferredDates || [])[0] || '');
        if (nativeDateInput && prefIso && nativeDateInput.value !== prefIso) {
          setNativeValue(nativeDateInput, prefIso);
          activeHuntedDateIso = prefIso;
          if (canAutoBook && profile?.autoJumpToPayment !== false) {
            scheduleContinueBookingRetries(profile);
          }
          return { handled: true, date: prefIso };
        }
        const dateDropdownTrigger = queryAllDeep('button[role="combobox"], [role="combobox"], button[aria-haspopup="listbox"]').find((el) => {
          if (!isVisible(el) || el.disabled || el.closest?.('#slot-master-pro-hud')) return false;
          const ctx = \`\${getFieldContext(el)} \${el.innerText || ''}\`.toLowerCase();
          return ctx.includes('date') && el.getAttribute('aria-expanded') !== 'true';
        });
        if (dateDropdownTrigger) {
          smartClickElement(dateDropdownTrigger);
          setTimeout(() => runAutoAssistPass(true).catch(() => {}), 180);
          return { handled: true, waiting: true };
        }
        // If a Confirm / Continue Booking button is already enabled on the Date page, still click it!
        if (canAutoBook && profile?.autoJumpToPayment !== false && now - activeDateContinueClickedAt >= 750) {
          if (clickContinueBookingButton(profile)) {
            return { handled: true, date: activeHuntedDateIso || 'selected' };
          }
        }
      }
      return { handled: false };
    }

    const curMonthKey = Array.isArray(cal.visibleMonthKeys) && cal.visibleMonthKeys.length > 0
      ? cal.visibleMonthKeys.join('|')
      : cal.monthYear
      ? \`\${cal.monthYear.year}-\${String(cal.monthYear.month).padStart(2, '0')}\`
      : '';
    if (curMonthKey && curMonthKey !== lastCalendarMonthKey) {
      lastCalendarMonthKey = curMonthKey;
      activeHuntedDateIso = '';
      activeDateContinueClickedAt = 0;
      activeDateContinueClickCount = 0;
      activeHuntedDateClickedAt = 0;
      activeDateRetryClickDone = false;
    }

    pruneExhaustedDates(now);
    const allCandidates = buildPrioritizedDateCandidates(cal.items, profile);
    const currentError = detectNoSlotErrorSignal();
    const hasMutatedError = Boolean(activeHuntedDateClickedAt > 0 && lastNoSlotMutationAt > activeHuntedDateClickedAt);
    const hasDismissedModalError = Boolean(activeHuntedDateClickedAt > 0 && lastDismissedNoSlotAt > activeHuntedDateClickedAt);
    const hasFreshNoSlotError = Boolean(
      (currentError && currentError !== activeDateToastBaseline) ||
      hasMutatedError ||
      hasDismissedModalError
    );
    // Rotate INSTANTLY on an explicit No-Slot error; tighten waits slightly during 12:00-12:20 BST golden rush
    const inGoldenRush = getBstDropWindowPhase() === 'golden_rush';
    const failWaitMs = inGoldenRush ? 2100 : turboMode ? 2800 : 4000;
    const noBtnWaitMs = inGoldenRush ? 1600 : turboMode ? 2200 : 3200;
    const waitingTurnstile = hasUnsolvedCaptcha();
    const clickedContinueTimedOut =
      !waitingTurnstile &&
      Boolean(activeHuntedDateIso) &&
      activeDateContinueClickedAt > 0 &&
      now - activeDateContinueClickedAt >= failWaitMs;
    const clickedDateTimedOut =
      !waitingTurnstile &&
      Boolean(activeHuntedDateIso) &&
      activeDateContinueClickedAt === 0 &&
      activeHuntedDateClickedAt > 0 &&
      now - activeHuntedDateClickedAt >= noBtnWaitMs;

    // 1. If our currently hunted date showed "No slot / Full / Try another date" (even identical toast text!),
    //    OR Continue Booking didn't advance after realistic server wait -> mark exhausted and jump to NEXT date!
    const canRotate = allCandidates.length > 1 || (smartRotationEnabled && Boolean(cal.nextMonthBtn && calendarNavCount < 3));
    if (activeHuntedDateIso && canRotate && (hasFreshNoSlotError || clickedContinueTimedOut || clickedDateTimedOut)) {
      const failReason = hasDismissedModalError
        ? lastDismissedNoSlotText || 'No slot popup'
        : hasMutatedError
        ? lastNoSlotMutationText || 'No slot error'
        : hasFreshNoSlotError
        ? currentError
        : clickedContinueTimedOut
        ? 'No slot response after Continue Booking'
        : 'Continue Booking unavailable for date';
      markDateExhausted(activeHuntedDateIso, failReason);
      const skippedIso = activeHuntedDateIso;
      activeHuntedDateIso = '';
      activeDateContinueClickedAt = 0;
      activeDateContinueClickCount = 0;
      activeHuntedDateClickedAt = 0;
      activeDateRetryClickDone = false;
      for (const tid of continueBookingRetryTimers) clearTimeout(tid);
      continueBookingRetryTimers = [];
      reportLiveStep(
        'date_skip_no_slot',
        \`No open slot on \${skippedIso} (\${String(failReason).slice(0, 60)}) — \${smartRotationEnabled ? 'Smart Date Rotation jumping to next date immediately.' : 'rotating to next preferred date.'}\`,
        \`\${skippedIso} তারিখে ফাঁকা স্লট নেই — \${smartRotationEnabled ? 'স্মার্ট ডেট রোটেশনে পরবর্তী তারিখে যাওয়া হচ্ছে।' : 'পরবর্তী পছন্দের তারিখে যাওয়া হচ্ছে।'}\`,
        'warn'
      );
      setTimeout(() => runAutoAssistPass(true).catch(() => {}), 25);
    }

    // 2. If Smart Date Rotation is OFF and none of the user's preferred dates are open in this calendar view:
    if (allCandidates.length === 0 && !smartRotationEnabled && cal.items.length > 0) {
      const prefList = Array.isArray(profile?.preferredDates) ? profile.preferredDates.map((d) => normalizePreferredDateIso(d)).filter(Boolean) : [];
      const curYm = cal.monthYear ? \`\${cal.monthYear.year}-\${String(cal.monthYear.month).padStart(2, '0')}\` : '';
      const hasFuturePref = Boolean(curYm && prefList.some((p) => p.slice(0, 7) > curYm));
      if (hasFuturePref && cal.nextMonthBtn && calendarNavCount < 3 && now - lastCalendarNavAt > 650) {
        calendarNavCount += 1;
        lastCalendarNavAt = now;
        smartClickElement(cal.nextMonthBtn);
        flashHud('PREF MONTH →');
        setHudHint('Preferred Only: advancing to preferred date month...');
        setTimeout(() => runAutoAssistPass(true).catch(() => {}), 180);
        return { handled: true, waiting: true };
      }
      flashHud('PREF ONLY');
      setHudHint(\`Preferred Only (Smart Rotate OFF) — waiting for \${prefList.slice(0, 2).join(', ') || 'preferred date'}\`);
      return { handled: true, waiting: true };
    }

    // 3. If there are available calendar dates, hunt strictly through every non-exhausted date in priority order!
    if (allCandidates.length > 0) {
      let availablePool = allCandidates.filter((it) => !exhaustedDates.has(it.isoDate));
      // Multi-tab Collision Guard: prefer dates not currently claimed/locked (ANY, PAY, or specific time slot) by another own profile
      if (slotLockConfig?.collisionGuard !== false && availablePool.length > 1) {
        const myId = String(profile?.id || '');
        const claimsArr = Object.entries(slotLockClaimsCache || {});
        const uncollided = availablePool.filter((it) => {
          const targetDateKey = String(it.isoDate || '').split('(')[0].trim().toUpperCase();
          return !claimsArr.some(([k, claim]) => {
            if (!claim || Number(claim.expiresAt) <= now) return false;
            if (!claim.profileId || claim.profileId === myId) return false;
            const cKey = String(claim.slotKey || k || '').toUpperCase();
            const cDate = String(claim.date || cKey.split('|')[0] || '').split('(')[0].trim().toUpperCase();
            return cDate === targetDateKey && (claim.status === 'payment_locked' || cKey.endsWith('|ANY') || cKey.endsWith('|PAY') || cKey.startsWith(\`\${targetDateKey}|\`));
          });
        });
        if (uncollided.length > 0) availablePool = uncollided;
      }

      // If every open date in THIS month view was tried and failed:
      if (availablePool.length === 0) {
        // Bi-directional continuous sweep across months ONLY when Smart Date Rotation is enabled
        if (smartRotationEnabled && now - lastCalendarNavAt > 550) {
          if (calendarNavDirection === 'next' && cal.nextMonthBtn && calendarNavCount < 3) {
            calendarNavCount += 1;
            lastCalendarNavAt = now;
            activeHuntedDateIso = '';
            activeDateContinueClickedAt = 0;
            activeDateContinueClickCount = 0;
            activeHuntedDateClickedAt = 0;
            activeDateRetryClickDone = false;
            smartClickElement(cal.nextMonthBtn);
            flashHud('SMART NEXT MO');
            setHudHint('Smart Rotate: all dates full — checking next month...');
            setTimeout(() => runAutoAssistPass(true).catch(() => {}), 150);
            return { handled: true, waiting: true };
          }
          if (cal.prevMonthBtn && calendarNavCount > 0) {
            calendarNavDirection = 'prev';
            calendarNavCount = Math.max(0, calendarNavCount - 1);
            if (calendarNavCount === 0) calendarNavDirection = 'next';
            lastCalendarNavAt = now;
            activeHuntedDateIso = '';
            activeDateContinueClickedAt = 0;
            activeDateContinueClickCount = 0;
            activeHuntedDateClickedAt = 0;
            activeDateRetryClickDone = false;
            smartClickElement(cal.prevMonthBtn);
            flashHud('SMART PREV MO');
            setHudHint('Smart Rotate: rechecking earlier month for newly opened slots...');
            setTimeout(() => runAutoAssistPass(true).catch(() => {}), 150);
            return { handled: true, waiting: true };
          }
          if (cal.nextMonthBtn && calendarNavCount >= 3) {
            calendarNavDirection = 'prev';
          }
        }
        // Reset exhaustion and immediately sweep again; count empty cycles for Auto-Failover!
        exhaustedDates.clear();
        activeDateCycleCount += 1;
        consecutiveEmptyDateCycles += 1;
        lastSelectedSlotSig = '';
        availablePool = allCandidates;

        const maxCyclesBeforeFailover = Math.max(2, Math.min(8, Number(profile?.maxAttemptsPerDate) || 3));
        if (
          consecutiveEmptyDateCycles >= maxCyclesBeforeFailover &&
          profile?.autoFailoverOnBlock !== false &&
          currentState === 'running'
        ) {
          const completedCycles = consecutiveEmptyDateCycles;
          consecutiveEmptyDateCycles = 0;
          requestLiveAutoFailover(
            profile,
            'empty_cycles',
            \`Completed \${completedCycles} empty date rotation cycles — auto-switching to standby profile\`,
            \`\${completedCycles} বার খালি ডেট রোটেশন সাইকেল শেষ — স্ট্যান্ডবাই প্রোফাইলে অটো-সুইচ হচ্ছে\`,
            false
          );
        }
      }

      // If currently actively booking a valid non-exhausted date, finish time-slot + Confirm / Continue Booking before rotating
      if (activeHuntedDateIso && !exhaustedDates.has(activeHuntedDateIso)) {
        const currentCand = availablePool.find((it) => it.isoDate === activeHuntedDateIso);
        if (currentCand) {
          // If the calendar still highlights a different date after 120ms and Continue Booking wasn't clicked yet, re-click immediately!
          if (
            !activeDateRetryClickDone &&
            activeDateContinueClickedAt === 0 &&
            now - activeHuntedDateClickedAt >= 120 &&
            cal.displayedSelectedIso &&
            cal.displayedSelectedIso !== currentCand.isoDate
          ) {
            activeDateRetryClickDone = true;
            clickCalendarDateCandidate(currentCand);
          }
          const timeChosen = selectAvailableTimeSlot(slotLockConfig?.preferredTimeWindow);
          if (timeChosen || now - activeHuntedDateClickedAt >= 20) {
            if (profile?.autoJumpToPayment !== false && canAutoBook && activeDateContinueClickCount < 5) {
              const btnGap = activeDateContinueClickCount === 0 ? 0 : (turboMode || slotLockConfig?.enabled !== false ? 110 : 200);
              if (now - activeDateContinueClickedAt >= btnGap) {
                if (!clickContinueBookingButton(profile)) {
                  scheduleContinueBookingRetries(profile);
                }
              }
            }
          }
          return { handled: true, date: currentCand.isoDate };
        }
      }

      // Pick the NEXT best candidate date (preferred first, then Smart Date Rotation backup pool)
      const chosen = availablePool[0];
      const chosenIndex = allCandidates.findIndex((it) => it.isoDate === chosen.isoDate) + 1;
      const alreadySelected = Boolean(
        chosen.isSelected || (cal.displayedSelectedIso && cal.displayedSelectedIso === chosen.isoDate)
      );

      activeDateToastBaseline = currentError || '';
      activeHuntedDateIso = chosen.isoDate;
      activeHuntedDateClickedAt = now;
      activeDateContinueClickedAt = 0;
      activeDateContinueClickCount = 0;
      activeDateRetryClickDone = false;

      if (!alreadySelected) {
        clickCalendarDateCandidate(chosen);
      }

      const timeChosen = selectAvailableTimeSlot(slotLockConfig?.preferredTimeWindow);
      const label = timeChosen ? \`\${chosen.isoDate} (\${timeChosen})\` : chosen.isoDate;
      const slotSig = \`\${location.pathname}|\${chosen.isoDate}|R\${activeDateCycleCount}\`;
      const newlySelected = slotSig !== lastSelectedSlotSig;
      lastSelectedSlotSig = slotSig;

      const cycleTag = activeDateCycleCount > 0 ? \` R\${activeDateCycleCount + 1}\` : '';
      const modeTag = smartRotationEnabled
        ? (chosen.isPreferred ? 'SMART·PREF' : 'SMART·BACKUP')
        : 'PREF ONLY';
      flashHud(\`\${modeTag} \${chosenIndex}/\${allCandidates.length}\`);
      setHudHint(\`\${modeTag}: Locking \${chosen.isoDate} (\${chosenIndex}/\${allCandidates.length}\${cycleTag}) → Payment...\`);
      reportLiveTabStage('slot_check');

      if (newlySelected) {
        const detectedOpenSlots = scanOpenTimeSlots();
        const missionLabel = String(profile?.centerName || profile?.missionName || profile?.missionId || '').trim();
        safeSendMessage({
          type: 'SLOT_CLAIM',
          date: chosen.isoDate,
          timeSlot: timeChosen || detectedOpenSlots[0] || '',
          status: 'locking',
          profileId: profile?.id || '',
          profileLabel: profile?.label || '',
        });
        safeSendMessage({
          type: 'SLOT_FOUND',
          date: label,
          availableSlots: detectedOpenSlots,
          openDates: allCandidates.slice(0, 8).map((c) => c.isoDate),
          missionLabel,
          profileId: profile?.id || '',
          profileLabel: profile?.label || '',
        });
        reportLiveStep(
          'slot_selected',
          \`Fast-locking date \${label} (\${chosenIndex}/\${allCandidates.length}\${chosen.isPreferred ? ' · preferred' : ''}) — rushing to payment!\`,
          \`তারিখ \${label} (\${chosenIndex}/\${allCandidates.length}) দ্রুত লক করে পেমেন্ট পেজে নেওয়া হচ্ছে...\`,
          'slot'
        );
      }

      // Click Confirm / Continue Booking right after date click (with automatic retries while IVAC loads time slots)
      if (profile?.autoJumpToPayment !== false && canAutoBook) {
        if (alreadySelected || timeChosen) {
          if (!clickContinueBookingButton(profile)) {
            scheduleContinueBookingRetries(profile);
          }
        } else {
          scheduleContinueBookingRetries(profile);
        }
      }
      // Guarantee ultra-fast follow-up tick even when currentState !== 'running'
      setTimeout(() => {
        if (contextAlive && appEnabled && isAppointmentDatePage() && activeHuntedDateIso === chosen.isoDate) {
          runAutoAssistPass(true).catch(() => {});
        }
      }, turboMode || slotLockConfig?.enabled !== false ? 85 : 160);
      return { handled: true, date: label, newlySelected };
    }

    // 3. No open dates visible in current month view: sweep forward up to 3 subsequent months rapidly, then cycle back continuously
    const monthNavGap = turboMode || slotLockConfig?.enabled !== false ? 380 : 600;
    if (now - lastCalendarNavAt > monthNavGap) {
      if (calendarNavDirection === 'next' && cal.nextMonthBtn && calendarNavCount < 3) {
        calendarNavCount += 1;
        lastCalendarNavAt = now;
        smartClickElement(cal.nextMonthBtn);
        flashHud('NEXT MONTH');
        setHudHint('No open date here — checking next month...');
        setTimeout(() => runAutoAssistPass(true).catch(() => {}), 60);
        return { handled: true, waiting: true };
      }
      if (cal.prevMonthBtn && calendarNavCount > 0) {
        calendarNavDirection = 'prev';
        calendarNavCount = Math.max(0, calendarNavCount - 1);
        if (calendarNavCount === 0) calendarNavDirection = 'next';
        lastCalendarNavAt = now;
        smartClickElement(cal.prevMonthBtn);
        flashHud('PREV MONTH');
        setHudHint('No open date ahead — rechecking earlier month...');
        setTimeout(() => runAutoAssistPass(true).catch(() => {}), 60);
        return { handled: true, waiting: true };
      }
      if (calendarNavCount >= 3 && !cal.prevMonthBtn) {
        calendarNavCount = 0;
        calendarNavDirection = 'next';
      }
    }

    // 4. Calendar already displays a selected date header (e.g. "28-12-2026") — still trigger Confirm / Continue Booking!
    if (cal.displayedSelectedIso && cal.hasCalendar && profile?.autoJumpToPayment !== false && canAutoBook) {
      activeHuntedDateIso = cal.displayedSelectedIso;
      if (now - activeDateContinueClickedAt >= (turboMode ? 320 : 520)) {
        if (!clickContinueBookingButton(profile)) {
          scheduleContinueBookingRetries(profile);
        }
      }
      return { handled: true, date: cal.displayedSelectedIso };
    }

    return { handled: false };
  }

  function checkForAvailableSlots(profile) {
    const res = huntAndBookAvailableSlot(profile);
    if (res && res.date) {
      return { date: res.date, alreadySelected: false, newlySelected: Boolean(res.newlySelected) };
    }
    return null;
  }

  function hasUnfilledRequiredFields() {
    const required = Array.from(document.querySelectorAll('input[required], select[required], textarea[required], input[aria-required="true"], select[aria-required="true"]')).filter(
      (el) => isVisible(el) && !el.closest('#slot-master-pro-hud')
    );
    for (const el of required) {
      if (el.type === 'checkbox' || el.type === 'radio') {
        if (!el.checked) return true;
      } else if (!String(el.value || '').trim()) {
        return true;
      }
    }
    // Also check if a visible password input on /signin is still empty
    const emptyPass = Array.from(document.querySelectorAll('input[type="password"]')).find(
      (el) => isVisible(el) && !el.closest('#slot-master-pro-hud') && !String(el.value || '').trim()
    );
    if (emptyPass) return true;
    return false;
  }

  function isOtpPayloadForActiveProfile(meta) {
    if (!meta || typeof meta !== 'object') return false;
    const myPid = String((activeProfile && activeProfile.id) || '');
    const targetPid = String(meta.targetProfileId || '');
    // 1. Explicit profile ID match is mandatory whenever both sides know their profile ID
    if (targetPid && myPid && targetPid !== myPid) return false;

    const myPhones10 = [];
    const addMyPhone = (val) => {
      const d = String(val || '').replace(/\\D/g, '');
      if (d.length >= 10) myPhones10.push(d.slice(-10));
    };
    if (activeProfile) {
      addMyPhone(activeProfile.simPhone);
      addMyPhone(activeProfile.phone);
      addMyPhone(activeProfile.extractedApplicant && activeProfile.extractedApplicant.mobileNo);
      if (meta.kind === 'payment' || !meta.kind) addMyPhone(activeProfile.paymentWalletNumber);
    }

    // 2. Incoming SIM phone must match this profile's SIM/phone/wallet
    const recSimDigits = String(meta.simPhone || '').replace(/\\D/g, '');
    if (recSimDigits.length >= 10 && myPhones10.length > 0 && !myPhones10.includes(recSimDigits.slice(-10))) {
      return false;
    }

    // 3. Target phone metadata must match this profile if both sides have phones
    const targetDigits = String(
      meta.kind === 'payment' ? (meta.targetWalletPhone || meta.targetPhone || '') : (meta.targetPhone || '')
    ).replace(/\\D/g, '');
    if (targetDigits.length >= 10 && myPhones10.length > 0 && !myPhones10.includes(targetDigits.slice(-10))) {
      return false;
    }

    // 4. Pairing code mismatch guard
    const recPair = String(meta.pairingCode || '').trim().toUpperCase();
    const myPair = String((activeProfile && activeProfile.androidPairingCode) || '').trim().toUpperCase();
    if (recPair && myPair && recPair !== myPair) return false;

    return true;
  }

  async function tryConsumeStoredOtp() {
    if (!hasEmptyOtpField()) return false;
    const store = await safeStorageGet(['otpByProfile', 'lastReceivedOtp']);
    if (!store) return false;
    const myPid = String((activeProfile && activeProfile.id) || '');
    const rec =
      (myPid && store.otpByProfile && store.otpByProfile[myPid]) ||
      store.lastReceivedOtp;
    if (!rec || !rec.otpCode) return false;
    if (rec.consumed) return false;
    if (!isOtpPayloadForActiveProfile(rec)) return false;
    const forceManual = Boolean(rec.forceManual);
    if (!forceManual && activeProfile && activeProfile.autoFillOtp === false) return false;
    const ageMs = Date.now() - Number(rec.receivedAt || 0);
    if (ageMs > 2.5 * 60 * 1000) return false;
    const recId = rec.id || \`\${rec.otpCode}-\${rec.receivedAt || 0}\`;
    if (recId === lastUsedOtpId) return false;

    const ok = fillOtpInDocument(rec.otpCode, true, forceManual);
    if (ok) {
      lastUsedOtpId = recId;
      pendingOtp = null;
      pendingOtpForceManual = false;
      return true;
    }
    return false;
  }

  function isPasswordLoginInput(el, ctx) {
    if (!el) return false;
    const ac = String(el.getAttribute?.('autocomplete') || '').toLowerCase();
    if (el.type === 'password' || ac.includes('current-password') || ac.includes('new-password')) {
      return true;
    }
    const c = String(ctx || '');
    if (
      c.includes('otp') ||
      c.includes('pin') ||
      c.includes('captcha') ||
      c.includes('search') ||
      c.includes('passcode') ||
      c.includes('passport')
    ) {
      return false;
    }
    return c.includes('password') || c.includes('passwd') || /\\bpwd\\b|\\bpass\\b/.test(c);
  }

  function isDemoAccountProfile(p) {
    if (!p || typeof p !== 'object') return true;
    if (p.isDemo === true) return true;
    const id = String(p.id || '').trim().toLowerCase();
    if (id === 'profile-demo-sandbox' || id.startsWith('demo-')) return true;
    const email = String(p.email || '').trim().toLowerCase();
    if (email === 'demo.test@slotmaster.local' || email.endsWith('@example.com')) return true;
    const phoneDigits = String(p.phone || '').replace(/\\D/g, '');
    if (phoneDigits.length >= 10 && phoneDigits.slice(-10) === '1700000000') return true;
    const label = String(p.label || '').trim().toLowerCase();
    if (/demo\\s*test\\s*profile|demo\\s*sandbox/.test(label)) return true;
    return false;
  }

  function upsertCachedProfile(profile) {
    if (!profile || isDemoAccountProfile(profile)) return;
    const idx = cachedProfiles.findIndex((p) => p && p.id === profile.id);
    if (idx >= 0) {
      cachedProfiles[idx] = { ...cachedProfiles[idx], ...profile };
    } else {
      cachedProfiles = [profile, ...cachedProfiles.filter((p) => !isDemoAccountProfile(p))];
    }
  }

  function isSignInScreen() {
    if (/signin|sign-in|login|log-in|auth/i.test(String(location.pathname || ''))) return true;
    const hasPass = Array.from(document.querySelectorAll('input')).some((el) => {
      if (!isVisible(el) || el.closest('#slot-master-pro-hud') || el.closest('#slot-master-pro-login-bar')) return false;
      return isPasswordLoginInput(el, getFieldContext(el));
    });
    return hasPass && Boolean(findActionButton(['sign in', 'signin', 'log in', 'login', 'send otp', 'get otp']));
  }

  function extractProfilesList(store) {
    const raw =
      store && Array.isArray(store.savedProfiles) && store.savedProfiles.length > 0
        ? store.savedProfiles
        : store && Array.isArray(store.profiles) && store.profiles.length > 0
        ? store.profiles
        : [];
    return raw.filter((p) => !isDemoAccountProfile(p));
  }

  function autoFillLoginFieldsOnLoad(profile) {
    if (!autoFillOnLoad || !profile || isDemoAccountProfile(profile)) return false;
    if (!isSignInScreen() || hasEmptyOtpField()) return false;
    const inputs = Array.from(
      document.querySelectorAll('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="submit"]):not([type="button"]):not([type="file"])')
    ).filter((el) => isVisible(el) && !el.closest('#slot-master-pro-hud') && !el.closest('#slot-master-pro-login-bar'));
    if (inputs.length === 0) return false;

    const sig = \`\${profile.id || ''}|\${profile.phone || ''}|\${profile.email || ''}|\${profile.portalPassword || ''}|\${location.pathname || ''}\`;
    let filledAny = false;
    let needsRetryLater = false;
    const hasPassField = inputs.some((el) => isPasswordLoginInput(el, getFieldContext(el)));
    const hasPassVal = inputs.some((el) => isPasswordLoginInput(el, getFieldContext(el)) && String(el.value || '').trim().length > 0);
    if (sig === lastAutoFilledLoginSig && (!hasPassField || !profile.portalPassword || hasPassVal)) {
      return false;
    }

    let phoneFilled = false;
    let emailFilled = false;
    const fallbackIdCandidates = [];
    for (const el of inputs) {
      if (document.activeElement === el) {
        needsRetryLater = true;
        continue;
      }
      const ctx = getFieldContext(el);
      if (
        el.hasAttribute('data-input-otp') ||
        ctx.includes('otp') ||
        ctx.includes('verification code') ||
        ctx.includes('passcode') ||
        ctx.includes('captcha') ||
        ctx.includes('search')
      ) {
        continue;
      }
      if (isPasswordLoginInput(el, ctx)) {
        if (profile.portalPassword && !String(el.value || '').trim()) {
          setNativeValue(el, String(profile.portalPassword));
          flashFilledLoginInput(el);
          filledAny = true;
        }
        continue;
      }
      if (
        profile.phone &&
        (el.type === 'tel' ||
          ctx.includes('mobile') ||
          ctx.includes('phone') ||
          ctx.includes('contact') ||
          ctx.includes('01x') ||
          ctx.includes('880') ||
          hasBdPhonePrefix(el))
      ) {
        if (!String(el.value || '').trim()) {
          const formatted = normalizePhoneForInput(el, profile.phone);
          if (formatted) {
            setNativeValue(el, formatted);
            flashFilledLoginInput(el);
            filledAny = true;
            phoneFilled = true;
          }
        } else {
          phoneFilled = true;
        }
        continue;
      }
      if (profile.email && (el.type === 'email' || ctx.includes('email') || ctx.includes('e-mail'))) {
        if (!String(el.value || '').trim()) {
          setNativeValue(el, String(profile.email));
          flashFilledLoginInput(el);
          filledAny = true;
          emailFilled = true;
        } else {
          emailFilled = true;
        }
        continue;
      }
      if (el.type === 'text' || el.type === 'number' || !el.type) {
        fallbackIdCandidates.push(el);
      }
    }
    if (!phoneFilled && !emailFilled && fallbackIdCandidates.length > 0) {
      const target = fallbackIdCandidates[0];
      if (document.activeElement !== target && !String(target.value || '').trim()) {
        const signInId = profile.phone
          ? normalizePhoneForInput(target, profile.phone)
          : String(profile.email || '');
        if (signInId) {
          setNativeValue(target, signInId);
          flashFilledLoginInput(target);
          filledAny = true;
        }
      }
    }
    if (!needsRetryLater) {
      lastAutoFilledLoginSig = sig;
    }
    if (filledAny) {
      setHudHint(\`\${profile.label || 'Profile'}: mobile & password auto-filled\`);
    }
    return filledAny;
  }

  function flashFilledLoginInput(el) {
    try {
      const prevOutline = el.style.outline;
      const prevOffset = el.style.outlineOffset;
      const prevTransition = el.style.transition;
      el.style.transition = 'outline-color 160ms ease';
      el.style.outline = '2px solid #10b981';
      el.style.outlineOffset = '1px';
      setTimeout(() => {
        try {
          el.style.outline = prevOutline;
          el.style.outlineOffset = prevOffset;
          el.style.transition = prevTransition;
        } catch (_e) {}
      }, 1150);
    } catch (_e) {}
  }

  function removeInlineLoginAccountBar() {
    if (loginBarFlashTimer) {
      clearTimeout(loginBarFlashTimer);
      loginBarFlashTimer = null;
    }
    if (loginBarHost && loginBarHost.parentNode) {
      try {
        loginBarHost.parentNode.removeChild(loginBarHost);
      } catch (_e) {}
    }
    loginBarHost = null;
    loginBarAnchor = null;
    loginBarSig = '';
    loginBarFlashId = '';
  }

  function findLoginFormAnchor() {
    const inputs = Array.from(
      document.querySelectorAll('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="submit"]):not([type="button"]):not([type="file"])')
    ).filter((el) => {
      if (!isVisible(el)) return false;
      if (el.closest('#slot-master-pro-hud') || el.closest('#slot-master-pro-login-bar')) return false;
      const ctx = getFieldContext(el);
      if (el.hasAttribute('data-input-otp') || ctx.includes('otp') || ctx.includes('captcha') || ctx.includes('search')) {
        return false;
      }
      return true;
    });
    if (inputs.length === 0) return null;
    const phoneOrPass =
      inputs.find((el) => {
        const ctx = getFieldContext(el);
        return el.type === 'tel' || ctx.includes('mobile') || ctx.includes('phone') || hasBdPhonePrefix(el);
      }) ||
      inputs.find((el) => isPasswordLoginInput(el, getFieldContext(el))) ||
      inputs[0];
    const formEl = phoneOrPass.closest('form');
    if (formEl && formEl.parentNode) return formEl;
    let node = phoneOrPass.parentElement;
    for (let i = 0; i < 4 && node && node.parentElement && node !== document.body; i++) {
      const box = node.getBoundingClientRect();
      if (box.width >= 260 && box.height >= 120) {
        return node;
      }
      node = node.parentElement;
    }
    return phoneOrPass.parentElement && phoneOrPass.parentElement.parentNode
      ? phoneOrPass.parentElement
      : null;
  }

  function fillLoginCredentialsNow(profile, overwriteExisting) {
    if (!profile) {
      return { ok: false, filled: 0, phoneFilled: false, emailFilled: false, passwordFilled: false, missingPassword: false };
    }
    const shouldOverwrite = overwriteExisting !== false;
    const prevId = activeProfile?.id;
    activeProfile = profile;
    if (prevId && prevId !== profile.id) {
      attachedPdfKeys.clear();
      webfileRetryCount = 0;
      autoSignInAttemptedAt = 0;
      autoSignInClickCount = 0;
      resetDateHunterState(true);
    }
    if (profile.androidPairingCode) {
      activePairingCode = String(profile.androidPairingCode);
    }
    safeStorageSet({
      activeProfile: profile,
      activeProfileId: profile.id || '',
      ...(profile.androidPairingCode ? { pairingCode: String(profile.androidPairingCode) } : {}),
    });
    if (profile.androidPairingCode) {
      safeSendMessage({ type: 'SET_PAIRING_CODE', pairingCode: String(profile.androidPairingCode) });
    }
    try {
      const guardToast = document.getElementById('smp-phone-guard-toast');
      if (guardToast && guardToast.parentNode) guardToast.parentNode.removeChild(guardToast);
    } catch (_e) {}

    const inputs = Array.from(
      document.querySelectorAll('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="submit"]):not([type="button"]):not([type="file"])')
    ).filter((el) => isVisible(el) && !el.closest('#slot-master-pro-hud') && !el.closest('#slot-master-pro-login-bar'));

    let filled = 0;
    let phoneFilled = false;
    let emailFilled = false;
    let passwordFilled = false;
    let missingPassword = false;
    const fallbackIdCandidates = [];

    for (const el of inputs) {
      const ctx = getFieldContext(el);
      if (
        el.hasAttribute('data-input-otp') ||
        ctx.includes('otp') ||
        ctx.includes('verification code') ||
        ctx.includes('passcode') ||
        ctx.includes('captcha') ||
        ctx.includes('search')
      ) {
        continue;
      }

      if (isPasswordLoginInput(el, ctx)) {
        if (profile.portalPassword) {
          if (shouldOverwrite || !String(el.value || '').trim()) {
            setNativeValue(el, String(profile.portalPassword));
            flashFilledLoginInput(el);
            filled++;
            passwordFilled = true;
          }
        } else {
          missingPassword = true;
        }
        continue;
      }

      if (
        profile.phone &&
        (el.type === 'tel' ||
          ctx.includes('mobile') ||
          ctx.includes('phone') ||
          ctx.includes('contact') ||
          ctx.includes('01x') ||
          ctx.includes('880') ||
          hasBdPhonePrefix(el))
      ) {
        const formatted = normalizePhoneForInput(el, profile.phone);
        if (formatted && (shouldOverwrite || !String(el.value || '').trim())) {
          setNativeValue(el, formatted);
          flashFilledLoginInput(el);
          filled++;
          phoneFilled = true;
        }
        continue;
      }

      if (profile.email && (el.type === 'email' || ctx.includes('email') || ctx.includes('e-mail'))) {
        if (shouldOverwrite || !String(el.value || '').trim()) {
          setNativeValue(el, String(profile.email));
          flashFilledLoginInput(el);
          filled++;
          emailFilled = true;
        }
        continue;
      }

      if (el.type === 'text' || el.type === 'number' || !el.type) {
        fallbackIdCandidates.push(el);
      }
    }

    if (!phoneFilled && !emailFilled && fallbackIdCandidates.length > 0) {
      const target = fallbackIdCandidates[0];
      const signInId = profile.phone
        ? normalizePhoneForInput(target, profile.phone)
        : String(profile.email || '');
      if (signInId && (shouldOverwrite || !String(target.value || '').trim())) {
        setNativeValue(target, signInId);
        flashFilledLoginInput(target);
        filled++;
        if (profile.phone) phoneFilled = true;
        else emailFilled = true;
      }
    }

    if (filled > 0) {
      flashHud(missingPassword ? 'MOBILE OK · NO PW' : 'LOGIN FILLED');
      setHudHint(
        missingPassword
          ? \`\${profile.label}: mobile filled (add password)\`
          : \`\${profile.label}: mobile & password filled\`
      );
      reportLiveStep(
        'quick_login_fill',
        \`1-click login fill applied for \${profile.label} (\${filled} field(s)).\`,
        \`\${profile.label}: এক ক্লিকে মোবাইল ও পাসওয়ার্ড লগইন ফিল্ডে ফিলাপ হয়েছে (\${filled}টি ফিল্ড)।\`,
        missingPassword ? 'warn' : 'success'
      );
    } else if (missingPassword) {
      flashHud('NO PW SAVED');
      setHudHint(\`\${profile.label}: save mobile/password in Profile\`);
    }

    loginBarFlashId = String(profile.id || '');
    if (loginBarFlashTimer) clearTimeout(loginBarFlashTimer);
    loginBarFlashTimer = setTimeout(() => {
      loginBarFlashId = '';
      renderInlineLoginAccountBar();
    }, 1400);
    lastAutoFilledLoginSig = \`\${profile.id || ''}|\${profile.phone || ''}|\${profile.email || ''}|\${profile.portalPassword || ''}|\${location.pathname || ''}\`;
    upsertCachedProfile(profile);
    updateHud();
    reportLiveTabStage();
    renderInlineLoginAccountBar();
    return {
      ok: filled > 0,
      filled,
      phoneFilled,
      emailFilled,
      passwordFilled,
      missingPassword,
    };
  }

  function renderInlineLoginAccountBar() {
    if (!contextAlive || !isIvacSite || !isTopFrame || !appEnabled || !isSignInScreen()) {
      removeInlineLoginAccountBar();
      return;
    }
    const anchor = findLoginFormAnchor();
    if (!anchor || !anchor.parentNode) return;

    const realCached = cachedProfiles.filter((p) => p && !isDemoAccountProfile(p));
    const listRaw =
      realCached.length > 0
        ? realCached
        : activeProfile && !isDemoAccountProfile(activeProfile)
        ? [activeProfile]
        : [];
    const accounts = listRaw.filter(
      (p) => p && !isDemoAccountProfile(p) && (p.phone || p.email || p.portalPassword || p.label)
    );
    if (accounts.length === 0) {
      removeInlineLoginAccountBar();
      return;
    }

    const sig =
      \`\${uiLang}|\${activeProfile?.id || ''}|\${loginBarFlashId}|\` +
      accounts
        .map((p) => \`\${p.id}:\${p.label || ''}:\${p.phone || ''}:\${p.portalPassword ? 1 : 0}\`)
        .join('|');

    if (loginBarHost && loginBarHost.isConnected && loginBarAnchor === anchor && loginBarSig === sig) {
      return;
    }

    if (!loginBarHost) {
      loginBarHost = document.createElement('div');
      loginBarHost.id = 'slot-master-pro-login-bar';
      loginBarHost.style.cssText = 'display:block;width:100%;max-width:560px;margin:0 auto 12px auto;position:relative;z-index:20;';
      loginBarHost.attachShadow({ mode: 'open' });
    }
    if (loginBarAnchor !== anchor || !loginBarHost.isConnected) {
      try {
        anchor.parentNode.insertBefore(loginBarHost, anchor);
        loginBarAnchor = anchor;
      } catch (_e) {
        return;
      }
    }
    loginBarSig = sig;

    const shadow = loginBarHost.shadowRoot;
    if (!shadow) return;

    const titleText = uiLang === 'en' ? '1-Click Login Fill' : '১-ক্লিকে লগইন ফিলাপ';
    const subText = uiLang === 'en' ? 'Mobile + Password' : 'মোবাইল + পাসওয়ার্ড';

    shadow.innerHTML = '';
    const style = document.createElement('style');
    style.textContent = \`
      * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
      .wrap {
        background: rgba(11, 18, 28, 0.94);
        border: 1px solid rgba(16, 185, 129, 0.45);
        border-radius: 12px;
        padding: 10px 11px;
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.28);
        color: #ecfdf5;
      }
      .head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 8px;
      }
      .head-left {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
      }
      .dot {
        width: 8px;
        height: 8px;
        border-radius: 999px;
        background: #10b981;
        box-shadow: 0 0 8px rgba(16, 185, 129, 0.9);
        flex-shrink: 0;
      }
      .title {
        font-size: 12px;
        font-weight: 700;
        color: #ffffff;
        letter-spacing: 0.01em;
      }
      .count {
        font-size: 10px;
        font-weight: 700;
        color: #6ee7b7;
        background: rgba(16, 185, 129, 0.16);
        border: 1px solid rgba(16, 185, 129, 0.4);
        border-radius: 6px;
        padding: 1px 5px;
      }
      .sub {
        font-size: 10px;
        color: #94a3b8;
        font-weight: 600;
        white-space: nowrap;
      }
      .list {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        max-height: 128px;
        overflow-y: auto;
        padding-right: 2px;
      }
      .acct {
        appearance: none;
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 2px;
        min-width: 124px;
        max-width: 210px;
        flex: 1 1 138px;
        padding: 6px 8px;
        border-radius: 9px;
        border: 1px solid rgba(148, 163, 184, 0.28);
        background: rgba(30, 41, 59, 0.85);
        color: #f8fafc;
        cursor: pointer;
        text-align: left;
        transition: border-color 140ms ease, background 140ms ease, transform 100ms ease;
      }
      .acct:hover {
        border-color: #10b981;
        background: rgba(16, 185, 129, 0.2);
        transform: translateY(-1px);
      }
      .acct.active {
        border-color: #10b981;
        background: rgba(16, 185, 129, 0.22);
        box-shadow: inset 0 0 0 1px rgba(16, 185, 129, 0.45);
      }
      .acct.flashed {
        border-color: #34d399;
        background: rgba(16, 185, 129, 0.42);
      }
      .acct-top {
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 4px;
      }
      .acct-name {
        font-size: 11px;
        font-weight: 700;
        color: #ffffff;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .tag {
        font-size: 9px;
        font-weight: 700;
        padding: 1px 4px;
        border-radius: 4px;
        flex-shrink: 0;
        text-transform: uppercase;
      }
      .tag-ok {
        background: rgba(16, 185, 129, 0.24);
        color: #6ee7b7;
        border: 1px solid rgba(16, 185, 129, 0.45);
      }
      .tag-warn {
        background: rgba(245, 158, 11, 0.2);
        color: #fcd34d;
        border: 1px solid rgba(245, 158, 11, 0.45);
      }
      .acct-phone {
        font-size: 10.5px;
        font-weight: 600;
        color: #cbd5e1;
        font-variant-numeric: tabular-nums;
      }
    \`;
    shadow.appendChild(style);

    const wrap = document.createElement('div');
    wrap.className = 'wrap';

    const head = document.createElement('div');
    head.className = 'head';
    const headLeft = document.createElement('div');
    headLeft.className = 'head-left';
    const dot = document.createElement('span');
    dot.className = 'dot';
    const title = document.createElement('span');
    title.className = 'title';
    title.textContent = titleText;
    const count = document.createElement('span');
    count.className = 'count';
    count.textContent = String(accounts.length);
    headLeft.append(dot, title, count);

    const sub = document.createElement('span');
    sub.className = 'sub';
    sub.textContent = subText;
    head.append(headLeft, sub);
    wrap.appendChild(head);

    const list = document.createElement('div');
    list.className = 'list';

    accounts.forEach((prof) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isAct = Boolean(activeProfile?.id && prof.id === activeProfile.id);
      const isFlashed = Boolean(loginBarFlashId && prof.id === loginBarFlashId);
      btn.className = 'acct' + (isAct ? ' active' : '') + (isFlashed ? ' flashed' : '');

      const top = document.createElement('div');
      top.className = 'acct-top';
      const name = document.createElement('span');
      name.className = 'acct-name';
      name.textContent = String(prof.label || prof.applicantName || prof.phone || 'Account');

      const tag = document.createElement('span');
      if (isFlashed) {
        tag.className = 'tag tag-ok';
        tag.textContent = uiLang === 'en' ? 'FILLED' : 'ফিলাপ';
      } else if (prof.portalPassword) {
        tag.className = 'tag tag-ok';
        tag.textContent = 'PW';
      } else {
        tag.className = 'tag tag-warn';
        tag.textContent = 'NO PW';
      }
      top.append(name, tag);

      const phone = document.createElement('span');
      phone.className = 'acct-phone';
      phone.textContent = String(prof.phone || prof.email || '—');

      btn.append(top, phone);
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        fillLoginCredentialsNow(prof, true);
      });
      list.appendChild(btn);
    });

    wrap.appendChild(list);
    shadow.appendChild(wrap);
  }

  function executeManualSignInHit(profile) {
    if (!profile) return { ok: false, filled: 0, clicked: false, reason: 'No profile' };
    activeProfile = profile;
    updateHud();

    const inputs = Array.from(
      document.querySelectorAll('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="submit"]):not([type="button"]):not([type="file"])')
    ).filter((el) => isVisible(el) && !el.closest('#slot-master-pro-hud') && !el.closest('#slot-master-pro-login-bar'));

    let filled = 0;
    let missingPassword = false;
    let phoneOrEmailFilled = false;

    for (const el of inputs) {
      const ctx = getFieldContext(el);
      if (
        el.hasAttribute('data-input-otp') ||
        ctx.includes('otp') ||
        ctx.includes('verification code') ||
        ctx.includes('passcode') ||
        ctx.includes('captcha') ||
        ctx.includes('search')
      ) {
        continue;
      }

      if (isPasswordLoginInput(el, ctx)) {
        if (profile.portalPassword) {
          setNativeValue(el, String(profile.portalPassword));
          filled++;
        } else {
          missingPassword = true;
        }
        continue;
      }

      if (profile.phone && (el.type === 'tel' || ctx.includes('mobile') || ctx.includes('phone') || ctx.includes('01x') || hasBdPhonePrefix(el))) {
        const formatted = normalizePhoneForInput(el, profile.phone);
        if (formatted) {
          setNativeValue(el, formatted);
          filled++;
          phoneOrEmailFilled = true;
        }
        continue;
      }

      if (profile.email && (el.type === 'email' || ctx.includes('email') || ctx.includes('e-mail'))) {
        setNativeValue(el, profile.email);
        filled++;
        phoneOrEmailFilled = true;
        continue;
      }

      if (!phoneOrEmailFilled && (el.type === 'text' || el.type === 'number' || !el.type)) {
        const signInId = profile.phone ? normalizePhoneForInput(el, profile.phone) : profile.email || '';
        if (signInId) {
          setNativeValue(el, signInId);
          filled++;
          phoneOrEmailFilled = true;
        }
      }
    }

    if (hasUnsolvedCaptcha()) {
      flashHud('SOLVE CAPTCHA');
      setHudHint('Credentials filled — solve Captcha then Sign-In hits');
      reportLiveStep(
        'manual_signin_captcha',
        \`Manual Sign-In hit filled \${filled} field(s) for \${profile.label}. Solve Captcha to continue.\`,
        \`\${profile.label} এর সাইন-ইন তথ্য (\${filled}টি ফিল্ড) বসানো হয়েছে। ক্যাপচা ক্লিক করে সাইন-ইন সম্পন্ন করুন।\`,
        'warn'
      );
      return { ok: true, filled, clicked: false, missingPassword, needsCaptcha: true };
    }

    const signInBtn = findActionButton([
      'sign in',
      'signin',
      'log in',
      'login',
      'send otp',
      'get otp',
      'request otp',
      'continue',
      'submit',
    ]);

    if (signInBtn) {
      // Strictly verify the entered mobile number matches the active profile's primary phone before sending OTP!
      const phoneCheck = verifyPagePhoneMatchesActiveProfile(profile, true);
      if (!phoneCheck.ok) {
        return {
          ok: false,
          filled,
          clicked: false,
          reason: \`Phone mismatch: expected \${phoneCheck.expected11}\`,
        };
      }
      try {
        lastSubmittedOtp = '';
        lastOtpSubmittedAt = 0;
        otpSubmitLockUntil = 0;
        otpBarDismissed = false;
        otpBarSuppressedUntil = 0;
        smsSentNoticeAt = Date.now();
        smartClickElement(signInBtn.btn);
        flashHud('SIGN-IN HIT');
        setHudHint(\`Hit "\${signInBtn.label}" · waiting SMS OTP...\`);
        reportLiveStep(
          'manual_signin_hit',
          \`Manual Sign-In HIT on \${location.hostname} for \${profile.label} (clicked "\${signInBtn.label}"). Waiting for SMS OTP...\`,
          \`\${profile.label} এর সাইন-ইন লাইভ সার্ভারে হিট করা হয়েছে ("\${signInBtn.label}")। SMS OTP ও মেয়াদ টাইমারের অপেক্ষায়...\`,
          'success'
        );
        setTimeout(() => pushLiveOtpTimerState(true), 850);
        setTimeout(() => pushLiveOtpTimerState(true), 2200);
        return { ok: true, filled, clicked: true, buttonLabel: signInBtn.label, missingPassword };
      } catch (_e) {}
    }

    flashHud(filled > 0 ? \`FILLED (\${filled})\` : 'NO SIGN-IN');
    setHudHint(missingPassword ? 'Enter IVAC Password in Profile' : 'Filled Sign-In fields on live page');
    return { ok: filled > 0, filled, clicked: false, missingPassword };
  }

  function executeAutoSignInOnStart(profile, forceHit) {
    if (!profile || !isIvacSite || !isTopFrame || !appEnabled) return false;
    if (!isSignInScreen()) return false;
    if (hasEmptyOtpField() || Date.now() - lastOtpSubmittedAt < 10000) return false;
    if (hasUnsolvedCaptcha()) return false;
    const now = Date.now();
    if (!forceHit && autoSignInAttemptedAt > 0 && now - autoSignInAttemptedAt < 15000) {
      return false;
    }
    if (!forceHit && autoSignInClickCount >= 2) {
      return false;
    }
    // Check if page has a visible empty password box AND profile has no saved password
    const emptyPassEl = Array.from(document.querySelectorAll('input')).find(
      (el) =>
        isVisible(el) &&
        !el.closest('#slot-master-pro-hud') &&
        !el.closest('#slot-master-pro-login-bar') &&
        isPasswordLoginInput(el, getFieldContext(el)) &&
        !String(el.value || '').trim()
    );
    if (emptyPassEl && !String(profile.portalPassword || '').trim()) {
      fillProfileFields(profile);
      setHudHint('Enter IVAC Password in Profile to auto sign-in');
      return false;
    }
    autoSignInAttemptedAt = now;
    const res = executeManualSignInHit(profile);
    if (res && res.clicked) {
      autoSignInClickCount += 1;
      return true;
    }
    return false;
  }

  function tryAutoAdvanceStep(profile) {
    if (!appEnabled || !autoAdvanceSteps || !isTopFrame) return false;
    if (Date.now() - lastAdvanceAt < 1800) return false;
    // Wait briefly right after attaching a PDF so IVAC finishes parsing/uploading before Next is clicked
    if (Date.now() - lastPdfAttachedAt < 1100) return false;

    // Only apply post-OTP submit cooldown while still on Sign-In or while an OTP box is visible
    // (once redirected to the post-login landing/booking page, proceed immediately!)
    if (isSignInScreen() || Boolean(findOtpInputs())) {
      if (Date.now() < otpSubmitLockUntil || Date.now() - lastOtpSubmittedAt < 10000) return false;
      return false;
    }

    // Do not click background buttons while an Important Notice / Advisory popup is still visible
    if (findVisibleIvacNoticeModals().length > 0) {
      return false;
    }

    // Wait until Mission AND IVAC Center are both selected before clicking "Confirm Mission & IVAC Center"
    if (isMissionCenterSelectionIncomplete()) {
      setHudHint('Selecting Mission & IVAC Center...');
      return false;
    }

    // Wait until at least 1 applicant Webfile is accepted before clicking "Confirm All Information is Correct"
    if (isWebfileUploadIncomplete()) {
      return false;
    }

    if (hasUnsolvedCaptcha()) {
      setHudHint('Solve Captcha — auto continues right after');
      if (Date.now() - lastCaptchaNoticeAt > 12000) {
        lastCaptchaNoticeAt = Date.now();
        flashHud('SOLVE CAPTCHA');
        reportLiveStep(
          'captcha',
          'Captcha detected on IVAC page — solve once and automation will continue automatically.',
          'IVAC পেজে ক্যাপচা এসেছে — একবার ক্যাপচা ক্লিক করলেই অটোমেশন নিজে থেকে পরবর্তী ধাপে এগিয়ে যাবে।',
          'warn'
        );
      }
      return false;
    }

    if (hasEmptyOtpField()) {
      setHudHint(\`Waiting SMS OTP\${activePairingCode ? ' (' + activePairingCode + ')' : ''}...\`);
      return false;
    }

    // Auto-check any visible unchecked declaration/consent checkbox BEFORE checking required fields
    if (checkUncheckedConsentBoxesInside(document) > 0) {
      setTimeout(() => runAutoAssistPass(true).catch(() => {}), 180);
      return true;
    }

    if (hasUnfilledRequiredFields()) {
      return false;
    }

    const activeTabTxt =
      queryAllDeep('[role="tab"][aria-selected="true"], [role="tab"][data-state="active"]')
        .map((t) => normalizeModalBtnText(t))
        .filter(Boolean)
        .join(',') || '';
    const sig = \`\${location.pathname}|\${location.search}|\${activeTabTxt}|\${document.querySelectorAll('input,select').length}|\${getDisplayedApplicantCount() ?? ''}\`;
    if (sig === lastAdvanceSig && Date.now() - lastAdvanceAt < 4500) {
      return false;
    }

    const extraServerLabels = Array.isArray(liveAutomationRules?.extraAdvanceLabels)
      ? liveAutomationRules.extraAdvanceLabels.map((s) => String(s || '').toLowerCase()).filter(Boolean)
      : [];

    const target = findActionButton([
      ...extraServerLabels,
      'take your appointment',
      'take appointment',
      'book your appointment',
      'get appointment',
      'start appointment',
      'new appointment',
      'apply for appointment',
      'continue booking',
      'start booking',
      'confirm mission & ivac center',
      'confirm mission',
      'confirm all information is correct',
      'confirm all information',
      'confirm appointment',
      'confirm date',
      'confirm slot',
      'confirm to continue',
      'confirm & proceed',
      'confirm and proceed',
      'confirm & pay',
      'confirm and pay',
      'confirm & continue',
      'confirm and continue',
      'verify webfile',
      'upload & continue',
      'upload and continue',
      'upload & next',
      'upload and next',
      'verify otp',
      'submit otp',
      'verify & sign in',
      'verify & continue',
      'save and next',
      'save & next',
      'save and continue',
      'save & continue',
      'confirm & move',
      'confirm and move',
      'book appointment',
      'book slot',
      'confirm booking',
      'proceed to payment',
      'make payment',
      'go to payment',
      'pay now',
      'get time',
      'check slot',
      'check availability',
      'confirm',
      'next',
      'continue',
      'proceed',
      'submit',
    ]);

    if (!target) {
      // Adaptive server-update fallback: if IVAC updated button wording or added a new consent step, safely detect & advance
      return tryAdaptiveNextPageFallback(profile, sig);
    }

    if ((target.label.includes('pay') || target.label.includes('payment')) && profile && profile.autoJumpToPayment === false) {
      return false;
    }

    lastAdvanceAt = Date.now();
    lastAdvanceSig = sig;
    try {
      smartClickElement(target.btn);
      flashHud('AUTO NEXT');
      setHudHint(\`Auto clicked "\${target.label}"\`);
      reportLiveStep(
        'auto_advance',
        \`Auto-progressed on IVAC page: clicked "\${target.label}".\`,
        \`লাইভ সার্ভারে স্বয়ংক্রিয়ভাবে "\${target.label}" ধাপে এগিয়ে যাওয়া হয়েছে।\`,
        'success'
      );
      return true;
    } catch (_e) {
      return false;
    }
  }

  function isSafeHttpsUrlClient(raw) {
    try {
      const u = new URL(String(raw || ''), location.href);
      return u.protocol === 'https:' ? u.toString() : '';
    } catch (_e) {
      return '';
    }
  }

  let activePayAlarmCtx = null;

  function stopLocalPaymentAlarm() {
    try {
      if (activePayAlarmCtx) {
        activePayAlarmCtx.close().catch(() => {});
        activePayAlarmCtx = null;
      }
    } catch (_e) {
      activePayAlarmCtx = null;
    }
  }

  // ONLY active sound in content.js: rings urgent alarm when slot is confirmed & payment page opens
  function playUrgentPaymentChime() {
    if (!masterSoundEnabled || masterSoundVolume <= 0.01) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      stopLocalPaymentAlarm();
      const ctx = new AudioCtx();
      activePayAlarmCtx = ctx;
      const peakGain = Math.max(0.08, Math.min(0.55, 0.48 * masterSoundVolume));
      for (let c = 0; c < 3; c++) {
        const start = ctx.currentTime + c * 0.9;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(620, start);
        osc.frequency.exponentialRampToValueAtTime(1440, start + 0.42);
        osc.frequency.exponentialRampToValueAtTime(620, start + 0.82);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(peakGain, start + 0.04);
        gain.gain.setValueAtTime(peakGain, start + 0.72);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.84);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.86);
      }
      setTimeout(() => {
        if (activePayAlarmCtx === ctx) {
          stopLocalPaymentAlarm();
        }
      }, 3200);
    } catch (_e) {}
  }

  function resolveUnknownServerUpdateModal(profile) {
    if (!isIvacSite || !isTopFrame || !appEnabled) return false;
    if (hasUnsolvedCaptcha() || hasEmptyOtpField() || isSignInScreen()) return false;
    if (Date.now() - lastUnknownModalHealAt < 900) return false;

    const modalNodes = queryAllDeep(
      '[role="dialog"], [aria-modal="true"], dialog[open], .modal.show, .swal2-popup, [class*="modal" i], [class*="dialog" i], div[class*="fixed"][class*="inset-0"]'
    ).filter((el) => {
      if (!isVisible(el) || el.closest?.('#slot-master-pro-hud') || el.closest?.('#slot-master-pro-login-bar')) return false;
      const r = el.getBoundingClientRect();
      if (r.width < 180 || r.height < 80) return false;
      const isExplicit = el.matches?.('[role="dialog"], [aria-modal="true"], dialog[open], .modal.show, .swal2-popup');
      if (!isExplicit && getEffectiveZIndex(el) < 20) return false;
      const txt = String(el.innerText || el.textContent || '').trim();
      if (!txt || txt.length < 4 || txt.length > 2500) return false;
      // Never auto-dismiss Captcha, OTP, or file-picker modals
      const lower = txt.toLowerCase();
      if (lower.includes('captcha') || lower.includes('verify you are human') || lower.includes('enter otp') || lower.includes('verification code')) return false;
      if (el.querySelector?.('input[type="file"]') && isWebfileUploadIncomplete()) return false;
      return true;
    });

    if (modalNodes.length === 0) return false;
    // Pick innermost highest-z modal
    const leaf = modalNodes.filter((m) => !modalNodes.some((o) => o !== m && m.contains(o)));
    leaf.sort((a, b) => getEffectiveZIndex(b) - getEffectiveZIndex(a));
    const modal = leaf[0];
    if (!modal) return false;

    // 1. Check any unchecked native or ARIA checkboxes inside this new server popup
    if (checkUncheckedConsentBoxesInside(modal) > 0) {
      lastUnknownModalHealAt = Date.now();
      setTimeout(() => runAutoAssistPass(true).catch(() => {}), 180);
      return true;
    }

    const modalTextLower = String(modal.innerText || modal.textContent || '').replace(/\\s+/g, ' ').trim().toLowerCase();
    const isNoSlotModal = isAppointmentDatePage() && NO_SLOT_ERROR_REGEX.test(modalTextLower);
    const recordNoSlotIfMatched = () => {
      if (isNoSlotModal) {
        lastDismissedNoSlotAt = Date.now();
        lastDismissedNoSlotText = modalTextLower.slice(0, 140);
      }
    };

    // 2. Click safe forward/confirm/acknowledge/dismiss CTA inside this popup
    const allowWords = /^(?:confirm(?:\\s+to\\s+continue|\\s*&\\s*continue|\\s+and\\s+continue|\\s*&\\s*proceed|\\s+now)?|continue|proceed|i\\s+agree|agree(?:\\s*&\\s*continue)?|accept(?:\\s*&\\s*continue)?|acknowledge|i\\s+understand|understood|understand|got\\s+it|ok(?:ay)?|yes(?:,\\s*confirm)?|next|done|dismiss|skip|close|update\\s+now|reload|refresh|try\\s+again|retry|কনফার্ম|নিশ্চিত\\s*করুন|পরবর্তী|ঠিক\\s*আছে|চালিয়ে\\s*যান|এগিয়ে\\s*যান)$/;
    const btns = Array.from(modal.querySelectorAll('button, [role="button"], [role="tab"], a, input[type="submit"], input[type="button"]')).filter((b) => {
      if (!isVisible(b) || b.disabled || b.getAttribute('aria-disabled') === 'true') return false;
      const t = normalizeModalBtnText(b);
      if (!t || t.length > 44) return false;
      if (/cancel|back|logout|log out|sign out|delete|remove|download|print|reset|clear/.test(t)) return false;
      if ((t.includes('pay') || t.includes('payment')) && profile && profile.autoJumpToPayment === false) return false;
      return allowWords.test(t) || /confirm|proceed|continue|agree|accept|acknowledge|got it|understand|reload|refresh|retry|try again|কনফার্ম|নিশ্চিত/.test(t);
    });
    if (btns.length > 0) {
      btns.sort((a, b) => {
        const ta = normalizeModalBtnText(a);
        const tb = normalizeModalBtnText(b);
        const sa = /confirm|proceed|continue|agree|accept|update|reload|retry/.test(ta) ? 10 : 4;
        const sb = /confirm|proceed|continue|agree|accept|update|reload|retry/.test(tb) ? 10 : 4;
        return sb - sa;
      });
      const chosen = btns[0];
      const lbl = normalizeModalBtnText(chosen);
      // Do not click a modal button that skips incomplete PDF uploads, unless it is an explicit pre-upload Confirm to Continue / Proceed to Upload modal
      const isPreUploadConfirmModal =
        lbl.includes('confirm to continue') ||
        lbl.includes('confirm & continue') ||
        lbl.includes('confirm and continue') ||
        lbl.includes('proceed to upload') ||
        modalTextLower.includes('confirm to continue') ||
        modalTextLower.includes('proceed to upload');
      if (isWebfileUploadIncomplete() && /confirm|proceed|continue|next|done/.test(lbl) && !isPreUploadConfirmModal) {
        return false;
      }
      recordNoSlotIfMatched();
      lastUnknownModalHealAt = Date.now();
      triggerMainWorldClick(chosen, { forceReact: true });
      flashHud(isNoSlotModal ? 'SKIP DATE' : 'AUTO RESOLVED');
      setHudHint(isNoSlotModal ? 'No slot popup closed — jumping to next date...' : \`Resolved new server popup → "\${lbl}"\`);
      if (!isNoSlotModal) {
        reportLiveStep(
          'server_update_modal',
          \`Auto-detected new server modal/update and resolved via "\${lbl}".\`,
          \`সার্ভারের নতুন পপআপ/আপডেট নিজে থেকেই ডিটেক্ট করে "\${lbl}" ক্লিক করে সমাধান করা হয়েছে।\`,
          'success'
        );
      }
      setTimeout(() => runAutoAssistPass(true).catch(() => {}), isNoSlotModal ? 25 : 260);
      return true;
    }

    // 3. Fallback close icon button (aria-label="close" / "×")
    const closeBtn = Array.from(modal.querySelectorAll('button, [role="button"]')).find((b) => {
      if (!isVisible(b) || b.disabled) return false;
      const al = String(b.getAttribute('aria-label') || b.getAttribute('title') || b.innerText || '').trim().toLowerCase();
      return al === 'close' || al === '×' || al === 'x' || al === 'dismiss';
    });
    if (closeBtn) {
      recordNoSlotIfMatched();
      lastUnknownModalHealAt = Date.now();
      smartClickElement(closeBtn);
      setTimeout(() => runAutoAssistPass(true).catch(() => {}), isNoSlotModal ? 25 : 260);
      return true;
    }
    return false;
  }

  function detectAndResolveServerUpdate() {
    if (!isTopFrame) return false;
    if (hasUnsolvedCaptcha() || hasEmptyOtpField()) return false;
    if (Date.now() - lastServerUpdateHealAt < 8000) return false;
    const rawText = String(document.body?.innerText || '').slice(0, 4500).toLowerCase();
    if (!rawText) return false;

    const phrases = [
      'new version available',
      'update available',
      'app updated',
      'version updated',
      'newer version',
      'outdated version',
      'version mismatch',
      'deployment mismatch',
      'stale deployment',
      'build changed',
      'server restarted',
      'maintenance complete',
      'service worker',
      'hard refresh',
      'please refresh',
      'please reload',
      'reload the page',
      'refresh the page',
      'loading chunk',
      'failed to fetch dynamically imported module',
      'chunkloaderror',
      'application error: a client-side exception',
      'unexpected application error',
      'hydration failed',
      'session updated',
      'server updated',
      'system update',
      'new update',
      'নতুন আপডেট',
      'নতুন ভার্সন',
      'সার্ভার আপডেট',
      'রিলোড করুন',
      'রিফ্রেশ করুন',
      ...(Array.isArray(liveAutomationRules?.serverUpdatePhrases) ? liveAutomationRules.serverUpdatePhrases : []),
    ];

    const matchedPhrase = phrases.find((p) => p && rawText.includes(String(p).toLowerCase()));
    if (!matchedPhrase) return false;
    // On active payment checkout, only auto-reload for fatal chunk/app crash errors
    if (isPaymentGatewaySite && !/chunk|dynamically imported|application error|hydration failed/.test(matchedPhrase)) {
      return false;
    }

    lastServerUpdateHealAt = Date.now();
    flashHud('AUTO HEAL');
    setHudHint('Server update detected — resolving...');
    reportLiveStep(
      'server_update_heal',
      \`Detected server/app update ("\${matchedPhrase}") — auto-resolving and continuing.\`,
      \`সার্ভারে নতুন আপডেট ডিটেক্ট হয়েছে ("\${matchedPhrase}") — স্বয়ংক্রিয়ভাবে সমাধান করা হচ্ছে।\`,
      'warn'
    );
    safeSendMessage({ type: 'SYNC_LIVE_RULES_NOW' });

    const refreshBtn = findActionButton([
      'update now',
      'reload page',
      'refresh page',
      'reload',
      'refresh',
      'try again',
      'retry',
      'continue',
      'ok',
    ]);
    if (refreshBtn && refreshBtn.btn) {
      try {
        smartClickElement(refreshBtn.btn);
        return true;
      } catch (_e) {}
    }

    try {
      if ('caches' in window && window.caches?.keys) {
        window.caches.keys().then((ks) => Promise.all(ks.map((k) => window.caches.delete(k)))).catch(() => {});
      }
    } catch (_e) {}

    setTimeout(() => {
      try {
        location.reload();
      } catch (_e) {}
    }, 850);
    return true;
  }

  function detectAndResolveLiveServerToast() {
    if (!isIvacSite || !isTopFrame) return false;
    if (hasUnsolvedCaptcha() || hasEmptyOtpField()) return false;
    const now = Date.now();
    if (now - lastServerToastHealAt < 2200) return false;
    const nodes = document.querySelectorAll('[role="alert"], .swal2-popup, [data-sonner-toast], .toast, .Toastify__toast, .ant-notification-notice');
    for (const el of nodes) {
      if (!isVisible(el) || (hudHost && hudHost.contains(el))) continue;
      const txt = String(el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim();
      if (!txt || txt.length > 420) continue;
      const low = txt.toLowerCase();
      if (NO_SLOT_ERROR_REGEX.test(low)) continue;
      const isTransientServerErr = /request failed|network error|failed to fetch|internal server error|server error|something went wrong|gateway timeout|service unavailable|timed out|timeout|unexpected error|please try again|সার্ভার এরর|নেটওয়ার্ক সমস্যা|আবার চেষ্টা করুন/.test(low);
      if (!isTransientServerErr) continue;
      const sig = low.slice(0, 90);
      if (sig === lastServerToastSig && now - lastServerToastHealAt < 6500) continue;
      const actionBtn = Array.from(el.querySelectorAll('button, [role="button"], a')).find((b) => {
        if (!isVisible(b) || b.disabled) return false;
        const bt = normalizeModalBtnText(b);
        return /^(retry|try again|reload|refresh|ok|okay|dismiss|close|আবার চেষ্টা|পুনরায় চেষ্টা|ঠিক আছে)$/.test(bt);
      });
      if (actionBtn) {
        lastServerToastHealAt = now;
        lastServerToastSig = sig;
        smartClickElement(actionBtn);
        flashHud('ERR RETRY');
        setHudHint('Auto-retried transient server error...');
        reportLiveStep(
          'server_toast_heal',
          \`Auto-resolved live server toast ("\` + txt.slice(0, 70) + \`") and resumed.\`,
          \`লাইভ সার্ভার এরর নোটিশ ("\` + txt.slice(0, 70) + \`") স্বয়ংক্রিয়ভাবে সমাধান করে পুনরায় চালু হয়েছে।\`,
          'warn'
        );
        setTimeout(() => runAutoAssistPass(true).catch(() => {}), isAppointmentDatePage() ? 180 : 450);
        return true;
      }
    }
    return false;
  }

  function tryAdaptiveNextPageFallback(profile, sig) {
    if (!isIvacSite || !isTopFrame) return false;
    if (isWebfileUploadIncomplete()) return false;
    if (Date.now() - lastAdaptiveFallbackAt < 2200) return false;
    if (sig === lastAdaptiveFallbackSig && Date.now() - lastAdaptiveFallbackAt < 8000) return false;

    // 1. Auto-check any visible unchecked native OR ARIA consent / declaration checkbox on updated IVAC pages
    if (checkUncheckedConsentBoxesInside(document) > 0) {
      lastAdaptiveFallbackAt = Date.now();
      setHudHint('Checked updated consent/declaration box...');
      setTimeout(() => runAutoAssistPass(true).catch(() => {}), 220);
      return true;
    }

    // 2. Periodically refresh live rules from our server if the current step looks unfamiliar
    if (Date.now() - lastPageEnterAt > 4000 && Date.now() - lastRuleRefreshOnStallAt > 30000) {
      lastRuleRefreshOnStallAt = Date.now();
      safeSendMessage({ type: 'SYNC_LIVE_RULES_NOW' });
    }

    // 3. Score visible enabled primary forward CTA buttons (including below-the-fold buttons — smartClickElement scrolls!)
    const forbidden = /back|previous|cancel|logout|log out|sign out|delete|remove|reset|clear|edit|close|resend|download|print|privacy|policy|help|faq|language|sign in|login|register|upload pdf|upload webfile|choose file|browse/;
    const forwardWords = /confirm|continue|next|proceed|submit|verify|save|book|appointment|apply|start|pay|checkout|ok|yes|accept|agree|go|move|done|complete|কনফার্ম|নিশ্চিত|পরবর্তী|চালিয়ে|এগিয়ে|সাবমিট|পেমেন্ট/;
    const candidates = queryAllDeep('button, input[type="submit"], [role="button"], a[role="button"]');
    let best = null;
    let bestScore = 0;

    for (const el of candidates) {
      if (el.closest?.('#slot-master-pro-hud') || el.closest?.('#slot-master-pro-login-bar')) continue;
      if (el.disabled || el.getAttribute('aria-disabled') === 'true') continue;
      const r = el.getBoundingClientRect();
      if (r.width < 60 || r.height < 26) continue;
      const cs = window.getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.pointerEvents === 'none' || cs.cursor === 'not-allowed') continue;
      if (parseFloat(cs.opacity || '1') < 0.6) continue;

      const label = normalizeModalBtnText(el);
      if (!label || label.length > 65 || forbidden.test(label)) continue;

      let score = 0;
      if (forwardWords.test(label)) score += 6;
      if (el.getAttribute('type') === 'submit') score += 3;
      const bg = String(cs.backgroundColor || '').toLowerCase();
      if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent' && bg !== 'rgb(255, 255, 255)') {
        score += 3;
      }
      if (el.querySelector('svg') || String(el.innerText || '').includes('→')) score += 2;
      if (r.width >= 130) score += 2;
      if ((label.includes('pay') || label.includes('payment')) && profile && profile.autoJumpToPayment === false) {
        continue;
      }

      if (score >= 6 && score > bestScore) {
        bestScore = score;
        best = { btn: el, label };
      }
    }

    if (!best) return false;
    lastAdaptiveFallbackAt = Date.now();
    lastAdaptiveFallbackSig = sig;
    lastAdvanceAt = Date.now();
    lastAdvanceSig = sig;
    try {
      smartClickElement(best.btn);
      flashHud('ADAPTED NEXT');
      setHudHint(\`Auto-adapted → "\${best.label}"\`);
      reportLiveStep(
        'server_update_adapted',
        \`Server update detected — auto-adapted and clicked "\${best.label}" to advance.\`,
        \`সার্ভারে নতুন পেজ আপডেট ডিটেক্ট করে স্বয়ংক্রিয়ভাবে "\${best.label}" ক্লিক করে পরবর্তী পেজে যাওয়া হয়েছে।\`,
        'success'
      );
      return true;
    } catch (_e) {
      return false;
    }
  }

  function detectGatewayNameFromUrl(urlStr) {
    const u = String(urlStr || '').toLowerCase();
    if (u.includes('bkash') || u.includes('bka.sh')) return 'bKash';
    if (u.includes('nagad')) return 'Nagad';
    if (u.includes('sslcommerz')) return 'SSLCommerz';
    if (u.includes('upay')) return 'Upay';
    if (u.includes('dutchbangla') || u.includes('rocket')) return 'Rocket / DBBL';
    if (u.includes('aamarpay')) return 'aamarPay';
    if (u.includes('shurjopay')) return 'shurjoPay';
    if (u.includes('portwallet')) return 'PortWallet';
    return 'IVAC Payment';
  }

  function scanAndNotifyPaymentLink(profile) {
    if (!isTopFrame) return false;
    const hostPatterns = [
      'sslcommerz.com',
      'bka.sh',
      'bkash.com',
      'mynagad.com',
      'nagad.com.bd',
      'upaybd.com',
      'dutchbanglabank.com',
      'aamarpay.com',
      'shurjopay.com',
      'portwallet.com',
      ...(Array.isArray(liveAutomationRules?.paymentHostPatterns) ? liveAutomationRules.paymentHostPatterns : []),
    ];

    const isPayUrl = (raw) => {
      const safe = isSafeHttpsUrlClient(raw);
      if (!safe) return '';
      const lower = safe.toLowerCase();
      if (lower.includes('/signin') || lower.includes('/login')) return '';
      if (hostPatterns.some((h) => h && lower.includes(String(h).toLowerCase()))) return safe;
      if (
        lower.includes('payment.ivacbd.com') ||
        (lower.includes('ivacbd.com') && /\\/(payment|checkout|gateway|pay-now|make-payment|ssl|bkash|nagad)/i.test(lower))
      ) {
        return safe;
      }
      return '';
    };

    let foundUrl = isPayUrl(location.href);

    if (!foundUrl) {
      const linkNodes = document.querySelectorAll('a[href], iframe[src], form[action], [data-payment-url], [data-url]');
      for (const el of linkNodes) {
        if (hudHost && hudHost.contains(el)) continue;
        const candidate =
          el.getAttribute('href') ||
          el.getAttribute('src') ||
          el.getAttribute('action') ||
          el.getAttribute('data-payment-url') ||
          el.getAttribute('data-url') ||
          '';
        const matched = isPayUrl(candidate);
        if (matched) {
          foundUrl = matched;
          break;
        }
      }
    }

    if (!foundUrl) {
      const metaRefresh = document.querySelector('meta[http-equiv="refresh" i]');
      if (metaRefresh) {
        const contentVal = String(metaRefresh.getAttribute('content') || '');
        const urlMatch = /url\\s*=\\s*['"]?([^'">\\s]+)/i.exec(contentVal);
        if (urlMatch && urlMatch[1]) {
          const matched = isPayUrl(urlMatch[1]);
          if (matched) foundUrl = matched;
        }
      }
    }

    if (!foundUrl) return false;
    const dedupKey = foundUrl.slice(0, 180);
    if (notifiedPayLinks.has(dedupKey)) return false;
    notifiedPayLinks.add(dedupKey);

    const provider = detectGatewayNameFromUrl(foundUrl);
    playUrgentPaymentChime();
    flashHud(\`PAY LINK (\${provider})\`);
    setHudHint(\`Payment Link Found: \${provider}!\`);
    safeSendMessage({
      type: 'PAYMENT_LINK_FOUND',
      url: foundUrl,
      provider,
      date: activeHuntedDateIso || '',
      profileId: profile?.id || '',
      profileLabel: profile?.label || '',
      applicantName: profile?.applicantName || profile?.label || '',
      bgdrNo: profile?.bgdrNo || '',
    });
    return true;
  }

  async function detectPaymentCompletedAndCaptureSlip(profile) {
    if (!isTopFrame) return false;
    const hrefLower = String(location.href || '').toLowerCase();
    const bodyText = String(document.body?.innerText || '').slice(0, 6000);
    const bodyLower = bodyText.toLowerCase();

    const successPhrases = [
      'payment successful',
      'payment completed',
      'payment confirmed',
      'transaction successful',
      'appointment confirmed',
      'payment invoice',
      'download invoice',
      'download receipt',
      'download slip',
      'download appointment slip',
      'print invoice',
      'print receipt',
      'payment status: paid',
      'successfully paid',
      ...(Array.isArray(liveAutomationRules?.paymentSuccessPhrases) ? liveAutomationRules.paymentSuccessPhrases : []),
    ];

    const urlLooksSuccess = /\\/(success|payment-success|invoice|receipt|confirmation|appointment-slip|payment-complete)/i.test(hrefLower);
    const textLooksSuccess = successPhrases.some((p) => p && bodyLower.includes(String(p).toLowerCase()));
    if (!urlLooksSuccess && !textLooksSuccess) return false;

    // Extract Transaction / Reference ID from page text or URL
    const trxMatch =
      bodyText.match(/(?:transaction\\s*id|trx\\s*id|trxid|tran[_\\s-]*id|invoice\\s*(?:no|id|#)|receipt\\s*(?:no|id|#)|ref(?:erence)?\\s*(?:no|id))[:\\s#]*([A-Z0-9_-]{5,32})/i) ||
      location.search.match(/(?:tran_id|trxid|val_id|invoice|ref|receipt)=([A-Za-z0-9_-]{4,36})/i);
    const refId = (trxMatch && trxMatch[1]) || \`IVAC-\${Date.now().toString(36).toUpperCase()}\`;

    const slipKey = \`\${location.pathname}|\${refId}\`;
    if (capturedPaymentSlipKeys.has(slipKey)) return false;
    clearPayRetryState();
    cancelPaymentAutoRetry('');

    // Find direct server slip/invoice PDF or image URL
    const slipPatterns = [
      'invoice',
      'receipt',
      'slip',
      'voucher',
      'appointment-slip',
      'payment-slip',
      'download-pdf',
      '.pdf',
      ...(Array.isArray(liveAutomationRules?.slipLinkPatterns) ? liveAutomationRules.slipLinkPatterns : []),
    ];
    let slipUrl = '';
    const anchors = Array.from(document.querySelectorAll('a[href], iframe[src], embed[src], object[data]'));
    for (const el of anchors) {
      if (hudHost && hudHost.contains(el)) continue;
      const raw = el.getAttribute('href') || el.getAttribute('src') || el.getAttribute('data') || '';
      const safe = isSafeHttpsUrlClient(raw);
      if (!safe) continue;
      const lUrl = safe.toLowerCase();
      const lTxt = String(el.innerText || el.getAttribute('download') || '').toLowerCase();
      if (
        slipPatterns.some((pat) => lUrl.includes(String(pat).toLowerCase())) ||
        /download.*(slip|invoice|receipt)|print.*(slip|invoice|receipt)/i.test(lTxt)
      ) {
        slipUrl = safe;
        break;
      }
    }

    // Fetch actual PDF/image from IVAC server using active session cookies (max 3.5 MB)
    let slipDataUrl = '';
    let slipMime = '';
    let slipFileName = '';
    if (slipUrl) {
      try {
        const resp = await fetch(slipUrl, { credentials: 'include', cache: 'no-store' });
        if (resp.ok) {
          const ct = String(resp.headers.get('content-type') || '').toLowerCase();
          if (ct.includes('application/pdf') || ct.includes('image/png') || ct.includes('image/jpeg') || ct.includes('image/webp')) {
            const blob = await resp.blob();
            if (blob.size > 200 && blob.size <= 3_500_000) {
              slipMime = ct.split(';')[0].trim();
              slipDataUrl = await new Promise((resolve) => {
                const reader = new FileReader();
                reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : '');
                reader.onerror = () => resolve('');
                reader.readAsDataURL(blob);
              });
              const cd = String(resp.headers.get('content-disposition') || '');
              const fnMatch = cd.match(/filename\\*?=(?:UTF-8'')?"?([^";\\r\\n]+)"?/i);
              if (fnMatch && fnMatch[1]) {
                slipFileName = decodeURIComponent(fnMatch[1]).replace(/[^A-Za-z0-9._-]/g, '_');
              }
            }
          }
        }
      } catch (_e) {}
    } else if (Date.now() - slipButtonClickedAt > 15000) {
      // If there's a JS-driven Download Slip/Invoice button with no direct href, trigger it once so browser downloads it
      const dlBtn = findActionButton([
        'download appointment slip',
        'download payment slip',
        'download invoice',
        'download receipt',
        'download slip',
      ]);
      if (dlBtn && dlBtn.btn) {
        slipButtonClickedAt = Date.now();
        try {
          dlBtn.btn.click();
        } catch (_e) {}
      }
    }

    capturedPaymentSlipKeys.add(slipKey);

    const dateMatch = bodyText.match(/\\b(\\d{4}-\\d{2}-\\d{2}|\\d{2}[-/]\\d{2}[-/]\\d{4})\\b/);
    const timeMatch = bodyText.match(/\\b(\\d{1,2}:\\d{2}\\s*(?:AM|PM)?\\s*(?:-|to)\\s*\\d{1,2}:\\d{2}\\s*(?:AM|PM)?)\\b/i);
    const bgdrMatch = bodyText.match(/\\b(BGD[A-Z0-9]{6,16})\\b/i);
    const providerGuess = /nagad/i.test(bodyText + location.href)
      ? 'nagad'
      : /rocket|dbbl/i.test(bodyText + location.href)
      ? 'rocket'
      : /upay/i.test(bodyText + location.href)
      ? 'upay'
      : /visa|mastercard|card/i.test(bodyText)
      ? 'card'
      : profile?.paymentProvider || 'bkash';

    flashHud('SLIP SAVED!');
    setHudHint(\`Payment Completed (\${refId}) — Slip downloaded!\`);

    safeSendMessage({
      type: 'PAYMENT_SLIP_CAPTURED',
      profileId: profile?.id || '',
      profileLabel: profile?.label || '',
      applicantName: profile?.applicantName || profile?.label || '',
      bgdrNo: (bgdrMatch && bgdrMatch[1]) || profile?.bgdrNo || '',
      passportNo: profile?.passportNo || '',
      mobileNo: profile?.phone || '',
      email: profile?.email || '',
      refId,
      date: (dateMatch && dateMatch[1]) || new Date().toISOString().slice(0, 10),
      timeSlot: (timeMatch && timeMatch[1]) || 'Confirmed (See Invoice)',
      paymentProvider: providerGuess,
      missionName: profile?.missionName || profile?.missionId || '',
      centerName: profile?.centerName || profile?.centerId || '',
      visaCategory: profile?.visaCategory || '',
      slipUrl,
      slipDataUrl,
      slipMime,
      slipFileName,
    });
    return true;
  }

  async function ensureActiveProfileLoaded() {
    if (activeProfile && cachedProfiles.length > 0) return activeProfile;
    const store = await safeStorageGet(['activeProfile', 'savedProfiles', 'profiles', 'pairingCode', 'uiLang']);
    if (store?.uiLang === 'en' || store?.uiLang === 'bn') uiLang = store.uiLang;
    if (store?.pairingCode) activePairingCode = String(store.pairingCode);
    const list = extractProfilesList(store);
    if (list.length > 0) cachedProfiles = list;
    if (activeProfile && !isDemoAccountProfile(activeProfile)) return activeProfile;
    if (store?.activeProfile && !isDemoAccountProfile(store.activeProfile)) {
      activeProfile = store.activeProfile;
      updateHud();
      return activeProfile;
    }
    if (cachedProfiles.length > 0) {
      activeProfile = cachedProfiles[0];
      updateHud();
      return activeProfile;
    }
    try {
      const resp = await fetch(chrome.runtime.getURL('presets/profiles.json'));
      if (resp.ok) {
        const presetList = await resp.json();
        const realPresets = Array.isArray(presetList) ? presetList.filter((p) => !isDemoAccountProfile(p)) : [];
        if (realPresets.length > 0) {
          cachedProfiles = realPresets;
          activeProfile = realPresets[0];
          updateHud();
          return activeProfile;
        }
      }
    } catch (_e) {}
    return null;
  }

  let autoPassInFlight = false;
  let lastAutoPassAt = 0;

  async function runAutoAssistPass(forceRun) {
    if (!contextAlive || !appEnabled || !isContextValid()) return;
    const now = Date.now();
    const onDatePageFast = isAppointmentDatePage();
    const onUploadPageFast = /file[-_]?upload|web[-_]?file/i.test(String(location.pathname || '')) || isPdfUploadScreenPresent();
    const minGap = onDatePageFast
      ? (turboMode ? 40 : 80)
      : onUploadPageFast
      ? (turboMode ? 90 : 140)
      : (currentState === 'running' ? 160 : 420);
    if (autoPassInFlight) return;
    if (!forceRun && now - lastAutoPassAt < minGap) return;
    autoPassInFlight = true;
    lastAutoPassAt = now;
    try {
      const prof = await ensureActiveProfileLoaded();

      // Detect SPA route transitions (e.g. /signin -> /dashboard) and immediately clear any leftover OTP bar
      const curPath = String(location.pathname || '');
      if (curPath !== lastKnownPathname) {
        lastKnownPathname = curPath;
        lastPageEnterAt = Date.now();
        attachedPdfKeys.clear();
        pdfUploadItemStates.clear();
        activePdfExpectedCount = 0;
        activePdfConfirmedCount = 0;
        activePdfUploadBusy = false;
        webfileRetryCount = 0;
        lastAdvanceSig = '';
        lastCalendarMonthKey = '';
        lastNoSlotMutationAt = 0;
        lastNoSlotMutationText = '';
        lastDismissedNoSlotAt = 0;
        lastDismissedNoSlotText = '';
        activeDateRetryClickDone = false;
        autoSignInAttemptedAt = 0;
        autoSignInClickCount = 0;
        resetDateHunterState(true);
        if (!findOtpInputs()) {
          clearOtpUiAfterSubmit('route_changed');
        }
        // Immediately switch loop interval to ultra-fast date-hunting speed upon SPA entry to /appointment/time-slot
        if (appEnabled && currentState === 'running') {
          startLoop();
        }
      }

      // 1. Always check pending or freshly received OTP first & fill live server (respecting Auto vs Manual)!
      if (pendingOtp && Date.now() < pendingOtpExpiresAt) {
        if (fillOtpInDocument(pendingOtp, true, pendingOtpForceManual)) {
          pendingOtp = null;
          pendingOtpForceManual = false;
          return;
        }
      }
      if (await tryConsumeStoredOtp()) {
        return;
      }

      // Keep MV3 service worker wide awake & polling whenever an empty OTP field is waiting on this page
      if (hasEmptyOtpField() && Date.now() - lastOtpWakePingAt > 2200) {
        lastOtpWakePingAt = Date.now();
        safeSendMessage({ type: 'POLL_OTP_NOW' });
      }

      // Notify immediately whenever a Payment Gateway Link is found on IVAC or payment redirect pages
      scanAndNotifyPaymentLink(prof);

      // Automatically detect Payment Completed / Invoice screen and download slip from server
      if (await detectPaymentCompletedAndCaptureSlip(prof)) {
        return;
      }

      // Immediately alert & flag payment failures, declines, or session timeouts
      detectPaymentFailOrTimeout(prof);

      // Auto-capture stuck payment or IVAC page URL into the Run menu URL box
      trackStuckPageStall();

      // Recover payment gateway 5xx / timeout pages with preserved session cookies
      if (isPaymentGatewaySite && checkAndRecoverServerError()) {
        return;
      }

      if (!isIvacSite) return;

      // 0. Auto-recover from 408 / 429 / 500 / 502 / 503 / 504 / maintenance / Cloudflare / blank SPA stalls
      if (checkAndRecoverServerError()) {
        return;
      }

      // 0.25 Auto-detect & resolve IVAC server/SPA updates ("New version available", chunk errors, refresh prompts)
      if (detectAndResolveServerUpdate()) {
        return;
      }

      // 0.3 Auto-dismiss/retry transient in-page server error toasts without resetting live sessions
      if (detectAndResolveLiveServerToast()) {
        return;
      }

      // Show 1-click account login bar right above login form even if captcha is visible
      if (isSignInScreen()) {
        renderInlineLoginAccountBar();
      } else {
        removeInlineLoginAccountBar();
      }

      // 0.5 Auto-pause with loud audio alert & pulsing HUD banner if Captcha is active
      //     (On /appointment/time-slot, DO NOT block date selection while Cloudflare Turnstile verifies!)
      if (handleCaptchaSafeguard() && !isAppointmentDatePage()) {
        return;
      }

      // Report real live IVAC date-server status, SMS OTP expiry countdown & per-tab stage to background.js
      pushLiveDateServerReport(false);
      pushLiveOtpTimerState(false);
      reportLiveTabStage();
      if (!prof) {
        setHudHint('Open Extension once to sync profile');
        return;
      }

      // On Sign-In screen: show 1-click per-account mobile + password bar, and when running auto-hit Sign-In!
      if (isSignInScreen()) {
        renderInlineLoginAccountBar();
        if (Date.now() - lastOtpSubmittedAt < 10000) {
          setHudHint('OTP submitted · completing sign-in...');
        } else if (hasEmptyOtpField()) {
          setHudHint(\`Waiting Android OTP\${activePairingCode ? ' (' + activePairingCode + ')' : ''}...\`);
        } else if (currentState === 'running') {
          executeAutoSignInOnStart(prof, false);
        } else {
          autoFillLoginFieldsOnLoad(prof);
          setHudHint(
            prof.portalPassword
              ? 'Mobile & password auto-filled · click an account to switch'
              : 'Click an account above to fill mobile & password'
          );
        }
        return;
      } else {
        removeInlineLoginAccountBar();
      }

      // 1.5 Auto-close Important Notice & Advisory popups on post-login IVAC screens (never clicks Download)
      if (dismissIvacNoticeModals()) {
        return;
      }

      // 1.52 STRICT PASSPORT / DOB MISMATCH BLOCKER:
      //      Blocks auto-upload, auto-confirm ("Save & Continue"), and auto-booking if Profile/PDF/Portal identity mismatches!
      const liveIdentityCheck = checkLivePassportDobMismatch(prof);
      if (liveIdentityCheck.blocked) {
        return;
      }

      // 1.55 ULTRA-FAST PATH on Appointment Date / Time-Slot Page:
      //      Handles Date Confirmation modals, selects open/preferred dates, picks time slot, and clicks Confirm / Continue Booking!
      if (isAppointmentDatePage()) {
        const huntRes = huntAndBookAvailableSlot(prof);
        if (huntRes && huntRes.handled) {
          return;
        }
      }

      // 1.6 Auto-click "Confirm to continue" tab/modal (pre-upload confirmation)
      if (handleIvacConfirmContinueModal()) {
        return;
      }

      // 1.62 Auto-click "Save and Continue" on post-upload "Please confirm your details" tab
      if (handleConfirmDetailsSaveAndContinue(prof)) {
        return;
      }

      // 1.65 Autonomous unknown server-update popup/dialog resolver (handles newly introduced popups & consent modals automatically)
      if (resolveUnknownServerUpdateModal(prof)) {
        return;
      }

      // 2. Auto-fill visible post-login form/cascading dropdowns & checkboxes
      if (autoFillOnLoad || currentState === 'running') {
        const res = fillProfileFields(prof);
        if (res.filled > 0) {
          flashHud(\`FILLED (\${res.filled})\`);
          setHudHint(\`Auto-filled \${res.filled} field(s)\`);
          reportLiveStep(
            'auto_fill',
            \`Auto-filled \${res.filled} field(s) on \${location.hostname}.\`,
            \`\${location.hostname} পেজে \${res.filled}টি তথ্য অটো-ফিলাপ হয়েছে।\`,
            'info'
          );
          // Give custom Mission/Center dropdowns a brief tick to finish clicking their option before advancing
          if (isMissionCenterSelectionIncomplete()) {
            return;
          }
        }
      }

      // 2.5 Auto-upload ALL stored Webfile PDF(s) for this account & strictly gate advancing until ALL are confirmed!
      const pdfRes = await autoAttachProfilePdfs(prof, false);
      if (pdfRes.attached > 0) {
        stepRetryCounts.pdf_upload = 0;
        reportLiveTabStage('pdf_upload');
        reportStepDebug('pdf_upload', 'ok', \`Attached \${pdfRes.attached} PDF file(s).\`, \`\${pdfRes.attached}টি PDF আপলোড হচ্ছে।\`, 0);
        setTimeout(() => {
          runAutoAssistPass(true).catch(() => {});
        }, turboMode ? 220 : 350);
        return;
      }
      if (pdfRes.incomplete) {
        stepRetryCounts.pdf_upload = Number(stepRetryCounts.pdf_upload || 0) + 1;
        const pdfStuck = stepRetryCounts.pdf_upload >= 4;
        reportStepDebug(
          'pdf_upload',
          pdfStuck ? 'stuck' : 'running',
          pdfStuck
            ? \`PDF upload stalled (\${stepRetryCounts.pdf_upload} checks) — auto-retrying...\`
            : 'Uploading PDF files...',
          pdfStuck
            ? \`PDF আপলোড আটকে আছে (\${stepRetryCounts.pdf_upload} বার চেক) — অটো-রিট্রাই চলছে...\`
            : 'PDF ফাইল আপলোড হচ্ছে...',
          stepRetryCounts.pdf_upload
        );
        if (stepRetryCounts.pdf_upload > 0 && stepRetryCounts.pdf_upload % 6 === 0) {
          setTimeout(() => {
            autoAttachProfilePdfs(prof, true).catch(() => {});
          }, 120);
        }
        setTimeout(() => {
          runAutoAssistPass(true).catch(() => {});
        }, turboMode ? 240 : 400);
        return;
      }

      // 3. Check for open appointment dates & time slots (fallback if page didn't match isAppointmentDatePage)
      const slotHunt = huntAndBookAvailableSlot(prof);
      if (slotHunt && slotHunt.handled) {
        return;
      }

      // 4. Auto-progress to next step after Sign-In when enabled (strictly after ALL PDFs are confirmed uploaded!)
      if (autoAdvanceSteps && (currentState === 'running' || autoFillOnLoad)) {
        tryAutoAdvanceStep(prof);
      }
    } finally {
      autoPassInFlight = false;
    }
  }

  let cachedAttemptsCount = null;

  async function runCheckCycle() {
    try {
      if (!isContextValid()) {
        teardownDeadContext();
        return;
      }
      if (!appEnabled || currentState !== 'running' || !isTopFrame) return;

      if (cachedAttemptsCount === null || !activeProfile) {
        const store = await safeStorageGet(['attempts', 'activeProfile']);
        if (!store) return;
        if (cachedAttemptsCount === null) cachedAttemptsCount = Number(store.attempts || 0);
        if (!activeProfile) {
          activeProfile = store.activeProfile || (await ensureActiveProfileLoaded());
        }
      }
      const prof = activeProfile;
      cachedAttemptsCount += 1;
      const nextAttempts = cachedAttemptsCount;
      const nextCycle = Math.floor((nextAttempts - 1) / Math.max(1, (prof?.preferredDates || []).length || 1)) + 1;

      await runAutoAssistPass(true);

      if (hasUnsolvedCaptcha()) {
        await safeStorageSet({
          attempts: nextAttempts,
          cycle: nextCycle,
          stageLabel: 'Manual Captcha Required',
        });
        updateHud(nextAttempts);
        return;
      }

      const dateList = Array.isArray(prof?.preferredDates) ? prof.preferredDates : [];
      const curDate = dateList.length > 0 ? dateList[(nextAttempts - 1) % dateList.length] : 'Scanning';

      // Batch storage writes to keep live loop ultra-fast (every 2 attempts or first attempt)
      if (nextAttempts === 1 || nextAttempts % 2 === 0) {
        void safeStorageSet({
          attempts: nextAttempts,
          cycle: nextCycle,
          stageLabel: \`Checking \${curDate} (#\${nextAttempts})\`,
        });
      }
      updateHud(nextAttempts);
    } catch (_e) {
      if (!isContextValid()) teardownDeadContext();
    }
  }

  let lastDateReportAt = 0;
  let lastDateReportOpen = null;
  let lastDateCountsSig = '';

  function scanOpenTimeSlots() {
    const out = [];
    const seen = new Set();
    const pushSlot = (raw) => {
      const clean = String(raw || '').replace(/\\s+/g, ' ').trim();
      if (!clean || clean.length > 48) return;
      const lower = clean.toLowerCase();
      if (lower.includes('select') || lower.includes('choose') || lower.includes('unavailable') || lower.includes('full') || lower.includes('0 slot')) {
        return;
      }
      if (!seen.has(clean)) {
        seen.add(clean);
        out.push(clean);
      }
    };

    const slotCandidates = Array.from(
      document.querySelectorAll('button, label, [role="radio"], [role="option"], input[type="radio"]')
    ).filter((el) => {
      if (!isVisible(el) || el.disabled) return false;
      if (el.closest('#slot-master-pro-hud') || el.closest('#slot-master-pro-login-bar')) return false;
      if (el.getAttribute('aria-disabled') === 'true') return false;
      const st = window.getComputedStyle(el);
      if (st.pointerEvents === 'none') return false;
      return true;
    });

    for (const el of slotCandidates) {
      const txt = String(
        el.innerText ||
          el.textContent ||
          (el.tagName === 'INPUT' ? el.parentElement?.innerText || '' : '') ||
          ''
      )
        .replace(/\\s+/g, ' ')
        .trim();
      if (/\\b\\d{1,2}:\\d{2}\\s*(am|pm)?\\b/i.test(txt) || /\\b\\d+\\s*(slot|seat)s?\\s*(left|open|available)?\\b/i.test(txt)) {
        pushSlot(txt);
        if (out.length >= 12) break;
      }
    }

    if (out.length < 12) {
      const timeSelects = Array.from(document.querySelectorAll('select')).filter((sel) => {
        if (!isVisible(sel) || sel.closest('#slot-master-pro-hud') || sel.closest('#slot-master-pro-login-bar')) return false;
        const ctx = \`\${getFieldContext(sel)} \${sel.options[0]?.textContent || ''}\`.toLowerCase();
        return ctx.includes('time') || ctx.includes('slot');
      });
      for (const sel of timeSelects) {
        for (const opt of Array.from(sel.options)) {
          if (opt.disabled || !opt.value) continue;
          const label = String(opt.textContent || opt.value || '').trim();
          if (label) pushSlot(label);
          if (out.length >= 12) break;
        }
      }
    }

    return out;
  }

  function scanLiveDateServerStatus() {
    const started = Date.now();
    const pathLower = String(location.pathname || '').toLowerCase();
    const bodyText = String(document.body?.innerText || '').toLowerCase();

    if (/signin|sign-in|login|log-in|signup|register|forgot/i.test(pathLower)) {
      return {
        reachable: true,
        serverOpen: false,
        liveStatus: 'waiting_login',
        availableDates: [],
        availableSlots: [],
        openSlotCount: 0,
        portalUrl: location.href,
        httpStatus: 200,
        latencyMs: Math.max(1, Date.now() - started),
        noteEn: \`Connected to live \${location.hostname} (Sign-In screen). Sign in and open the appointment date page so live date release is detected instantly.\`,
        noteBn: \`লাইভ \${location.hostname} (সাইন-ইন পেজ) সংযুক্ত আছে। সাইন-ইন করে ডেট/স্লট পেজে গেলেই সার্ভার ডেট ছাড়া মাত্র ওপেন সিগনাল দেবে।\`,
      };
    }

    if (
      bodyText.includes('attention required') ||
      bodyText.includes('just a moment') ||
      bodyText.includes('service unavailable') ||
      bodyText.includes('too many requests') ||
      bodyText.includes('server busy')
    ) {
      return {
        reachable: true,
        serverOpen: false,
        liveStatus: 'cloudflare_or_busy',
        availableDates: [],
        availableSlots: [],
        openSlotCount: 0,
        portalUrl: location.href,
        httpStatus: 503,
        latencyMs: Math.max(1, Date.now() - started),
        noteEn: \`Live \${location.hostname} showing Cloudflare or high-traffic busy page — waiting for server recovery.\`,
        noteBn: \`লাইভ \${location.hostname} পেজে Cloudflare বা সার্ভার ব্যস্ততা দেখাচ্ছে — সার্ভার স্বাভাবিক হওয়ার অপেক্ষায় আছে।\`,
      };
    }

    // Collect ONLY genuinely enabled appointment dates (excluding DOB inputs) + per-date open slot counts
    const foundDates = [];
    const dateSlotCounts = {};
    const seen = new Set();
    const bnToAsciiDigits = (str) => String(str || '').replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
    const extractSlotCountFromText = (rawText) => {
      const cleaned = bnToAsciiDigits(rawText).replace(/\\s+/g, ' ').trim();
      if (!cleaned) return 0;
      const patterns = [
        /(?:slots?|available|avail|left|remaining|count|ফাঁকা|খালি)\\s*[:=-]?\\s*(\\d{1,3})\\b/i,
        /\\b(\\d{1,3})\\s*(?:slots?|available|avail|left|remaining|open|টি\\s*স্লট|টি\\s*ফাঁকা|টি)\\b/i,
        /[(\\[]\\s*(\\d{1,3})\\s*[)\\]]/,
      ];
      for (const re of patterns) {
        const m = re.exec(cleaned);
        if (m) {
          const n = Number(m[1]);
          if (Number.isFinite(n) && n > 0 && n <= 999) return Math.round(n);
        }
      }
      return 0;
    };
    const extractSlotCountFromElement = (el, fallbackText) => {
      if (el && typeof el.getAttribute === 'function') {
        const attrNames = ['data-slots', 'data-slot-count', 'data-available-slots', 'data-remaining', 'data-count'];
        for (const attr of attrNames) {
          const rawAttr = el.getAttribute(attr);
          if (rawAttr !== null && rawAttr !== '') {
            const n = Number(bnToAsciiDigits(rawAttr));
            if (Number.isFinite(n) && n > 0 && n <= 999) return Math.round(n);
          }
        }
        const badgeNode = el.querySelector?.('[class*="badge" i], [class*="count" i], [class*="slot" i], small, sup');
        if (badgeNode) {
          const bnTxt = bnToAsciiDigits(badgeNode.textContent || '').trim();
          const numOnly = /^(\\d{1,3})$/.exec(bnTxt);
          if (numOnly) {
            const n = Number(numOnly[1]);
            if (n > 0 && n <= 999) return n;
          }
          const fromBadge = extractSlotCountFromText(bnTxt);
          if (fromBadge > 0) return fromBadge;
        }
        const fromAttrs = extractSlotCountFromText(\`\${el.getAttribute('title') || ''} \${el.getAttribute('aria-label') || ''}\`);
        if (fromAttrs > 0) return fromAttrs;
      }
      return extractSlotCountFromText(fallbackText || el?.textContent || '');
    };
    const addDateToken = (raw, elRef) => {
      const clean = String(raw || '').trim();
      if (!clean) return;
      const lower = clean.toLowerCase();
      if (
        lower.includes('select') ||
        lower.includes('choose') ||
        lower.includes('no date') ||
        lower.includes('no slot') ||
        lower.includes('unavailable')
      ) {
        return;
      }
      const isoMatch = clean.match(/\\b(\\d{4}-\\d{2}-\\d{2})\\b/);
      const dmyMatch = clean.match(/\\b(\\d{1,2}[/-]\\d{1,2}[/-]\\d{4})\\b/);
      const labelVal = isoMatch ? isoMatch[1] : dmyMatch ? dmyMatch[1] : clean.length <= 24 ? clean : '';
      if (!labelVal) return;
      if (!seen.has(labelVal)) {
        seen.add(labelVal);
        foundDates.push(labelVal);
      }
      const cnt = extractSlotCountFromElement(elRef, clean);
      if (cnt > 0) {
        dateSlotCounts[labelVal] = Math.max(dateSlotCounts[labelVal] || 0, cnt);
      }
    };

    // Include dates from IVAC's modern /appointment/time-slot custom calendar
    const calSnap = scanAppointmentCalendarDates();
    for (const item of calSnap.items) {
      addDateToken(item.isoDate || item.labelText, item.el || null);
    }

    const dateSelects = Array.from(document.querySelectorAll('select')).filter((sel) => {
      if (!isVisible(sel) || sel.closest('#slot-master-pro-hud') || sel.closest('#slot-master-pro-login-bar')) return false;
      const ctx = \`\${getFieldContext(sel)} \${sel.options[0]?.textContent || ''}\`.toLowerCase();
      return (ctx.includes('date') || ctx.includes('appointment')) && !ctx.includes('birth') && !ctx.includes('dob') && !ctx.includes('issue') && !ctx.includes('expiry');
    });
    for (const sel of dateSelects) {
      for (const opt of Array.from(sel.options)) {
        if (opt.disabled || !opt.value) continue;
        addDateToken(opt.textContent || opt.value, opt);
      }
    }

    const calendarCells = Array.from(
      document.querySelectorAll(
        'button[data-date], td[data-date], button[name="day"]:not([disabled]), .rdp-day:not([disabled]), [role="gridcell"] button:not([disabled]), .flatpickr-day:not(.flatpickr-disabled), .react-datepicker__day:not(.react-datepicker__day--disabled), .datepicker-days td.day:not(.disabled), .ant-picker-cell:not(.ant-picker-cell-disabled), [data-available="true"]'
      )
    ).filter((el) => {
      if (!isVisible(el) || el.disabled || el.closest('#slot-master-pro-hud') || el.closest('#slot-master-pro-login-bar')) return false;
      if (el.classList.contains('disabled') || el.classList.contains('flatpickr-disabled')) return false;
      return true;
    });
    for (const cell of calendarCells) {
      addDateToken(cell.getAttribute('data-date') || cell.getAttribute('aria-label') || cell.textContent, cell);
    }

    if (foundDates.length > 0) {
      const openSlots = scanOpenTimeSlots();
      const activeKey = activeHuntedDateIso && seen.has(activeHuntedDateIso) ? activeHuntedDateIso : (foundDates.length === 1 ? foundDates[0] : '');
      if (activeKey && openSlots.length > 0) {
        dateSlotCounts[activeKey] = Math.max(dateSlotCounts[activeKey] || 0, openSlots.length);
      }
      const cappedDates = foundDates.slice(0, 20);
      const cappedCounts = {};
      let summedCounts = 0;
      for (const d of cappedDates) {
        if (dateSlotCounts[d] > 0) {
          cappedCounts[d] = dateSlotCounts[d];
          summedCounts += dateSlotCounts[d];
        }
      }
      latestDateSlotCountsMap = cappedCounts;
      const totalOpenCount = summedCounts > 0 ? summedCounts : (openSlots.length || cappedDates.length);
      const formatDateBrief = (d) => (cappedCounts[d] ? \`\${d} (\${cappedCounts[d]})\` : d);
      const missionLabel = String(
        activeProfile?.centerName || activeProfile?.missionName || activeProfile?.missionId || ''
      ).trim();
      const slotInfoEn =
        openSlots.length > 0
          ? \` Open slots (\${openSlots.length}): \${openSlots.slice(0, 4).join(', ')}.\`
          : '';
      const slotInfoBn =
        openSlots.length > 0
          ? \` ফাঁকা স্লট (\${openSlots.length}টি): \${openSlots.slice(0, 4).join(', ')}।\`
          : '';
      const centerTag = missionLabel ? \`\${missionLabel} · \` : '';
      return {
        reachable: true,
        serverOpen: true,
        liveStatus: 'dates_open',
        availableDates: cappedDates,
        availableSlots: openSlots,
        dateSlotCounts: cappedCounts,
        openSlotCount: totalOpenCount,
        missionLabel,
        portalUrl: location.href,
        httpStatus: 200,
        latencyMs: Math.max(1, Date.now() - started),
        noteEn: \`LIVE DATE SERVER OPEN on \${location.hostname}! \${centerTag}\${cappedDates.length} date(s), \${totalOpenCount} slot(s): \${cappedDates.slice(0, 4).map(formatDateBrief).join(', ')}.\${slotInfoEn}\`,
        noteBn: \`লাইভ \${location.hostname} সার্ভারে ডেট ওপেন হয়েছে! \${centerTag}\${cappedDates.length}টি তারিখ, \${totalOpenCount}টি স্লট খালি: \${cappedDates.slice(0, 4).map(formatDateBrief).join(', ')}।\${slotInfoBn}\`,
      };
    }

    const noSlotExplicit =
      bodyText.includes('no slot') ||
      bodyText.includes('no appointment') ||
      bodyText.includes('slot not available') ||
      bodyText.includes('currently unavailable') ||
      bodyText.includes('slots are full');

    return {
      reachable: true,
      serverOpen: false,
      liveStatus: 'no_slots_yet',
      availableDates: [],
      availableSlots: [],
      dateSlotCounts: {},
      openSlotCount: 0,
      portalUrl: location.href,
      httpStatus: 200,
      latencyMs: Math.max(1, Date.now() - started),
      noteEn: noSlotExplicit
        ? \`Live \${location.hostname} checked — server currently says NO slots available yet. Monitoring live...\`: \`Connected to live \${location.hostname} — no open appointment dates detected on this screen yet.\`,
      noteBn: noSlotExplicit
        ? \`লাইভ \${location.hostname} চেক করা হয়েছে — সার্ভারে এখনো কোনো স্লট ছাড়া হয়নি। লাইভ মনিটরিং চলছে...\`: \`লাইভ \${location.hostname} সংযুক্ত আছে — এই পেজে এখনো কোনো খালি ডেট শনাক্ত হয়নি।\`,
    };
  }

  function pushLiveDateServerReport(force) {
    if (!isTopFrame || !isIvacSite || !contextAlive || !isContextValid()) return;
    const now = Date.now();
    const snap = scanLiveDateServerStatus();
    const countsSig = snap.serverOpen
      ? \`\${(snap.availableDates || []).join(',')}| \${Object.entries(snap.dateSlotCounts || {}).map(([k, v]) => \`\${k}:\${v}\`).join(',')}\`
      : '';
    const countsChanged = countsSig !== lastDateCountsSig;
    if (!force && snap.serverOpen === lastDateReportOpen && !countsChanged && now - lastDateReportAt < 4500) {
      return;
    }
    lastDateReportAt = now;
    lastDateReportOpen = snap.serverOpen;
    lastDateCountsSig = countsSig;
    if (snap.serverOpen) {
      flashHud('DATE OPEN!');
      const dateBrief = snap.availableDates
        .slice(0, 3)
        .map((d) => (snap.dateSlotCounts && snap.dateSlotCounts[d] ? \`\${d}(\${snap.dateSlotCounts[d]})\` : d))
        .join(', ');
      const slotHint = Array.isArray(snap.availableSlots) && snap.availableSlots.length > 0
        ? \` · Slots: \${snap.availableSlots.slice(0, 2).join(', ')}\`
        : '';
      setHudHint(\`LIVE OPEN: \${dateBrief}\${slotHint}\`);
    }
    safeSendMessage({ type: 'REPORT_LIVE_DATE_SERVER_STATUS', status: snap });
  }

  function computeSlotCheckIntervalMs() {
    const onDatePage = isAppointmentDatePage();
    const rawMs = (Number(activeProfile?.retryIntervalSec) || (turboMode ? 0.35 : 0.7)) * 1000;
    const minMs = onDatePage ? (turboMode ? 180 : 280) : (turboMode ? 450 : 750);
    const maxMs = onDatePage ? (antiBlockStaggerMs >= 1000 ? 1800 : 850) : 60000;
    const baseVisibleMs = Math.max(minMs, Math.min(maxMs, turboMode ? Math.min(rawMs, onDatePage ? 220 : 550) : rawMs));
    // Anti-403/429 multi-tab stagger: offset each profile slightly so open IVAC tabs never fire in lockstep
    let staggerOffset = 0;
    if (antiBlockStaggerMs > 0) {
      const pid = String(activeProfile?.id || '');
      let hash = 0;
      for (let i = 0; i < pid.length; i++) hash = ((hash * 31) + pid.charCodeAt(i)) | 0;
      const slotBucket = Math.abs(hash) % 4;
      const scale = onDatePage ? (turboMode ? 0.12 : 0.35) : 0.5;
      staggerOffset = Math.round(slotBucket * antiBlockStaggerMs * scale + Math.random() * Math.min(260, antiBlockStaggerMs * 0.25));
    }
    const visibleMs = baseVisibleMs + staggerOffset;
    if (document.hidden) {
      return Math.max(Math.round(visibleMs * 2.5), onDatePage ? 1200 : 2500);
    }
    return visibleMs;
  }

  function scheduleNextCheckCycle() {
    if (!checkLoopActive || !appEnabled || !isTopFrame || !isIvacSite || !isContextValid()) {
      stopLoop();
      return;
    }
    if (checkTimer) clearTimeout(checkTimer);
    const delayMs = computeSlotCheckIntervalMs();
    checkTimer = setTimeout(() => {
      if (!checkLoopActive) return;
      if (checkCycleInFlight) {
        scheduleNextCheckCycle();
        return;
      }
      checkCycleInFlight = true;
      runCheckCycle()
        .catch(() => {})
        .finally(() => {
          checkCycleInFlight = false;
          if (checkLoopActive) scheduleNextCheckCycle();
        });
    }, delayMs);
  }

  function startLoop() {
    if (!appEnabled || !isTopFrame || !isIvacSite || !isContextValid()) return;
    stopLoop();
    checkLoopActive = true;
    if (!visibilityLoopBound) {
      visibilityLoopBound = true;
      document.addEventListener('visibilitychange', () => {
        if (!checkLoopActive || document.hidden || checkCycleInFlight) return;
        if (checkTimer) clearTimeout(checkTimer);
        checkCycleInFlight = true;
        runCheckCycle()
          .catch(() => {})
          .finally(() => {
            checkCycleInFlight = false;
            if (checkLoopActive) scheduleNextCheckCycle();
          });
      });

      const handleRuntimeChunkErr = (rawMsg) => {
        if (!contextAlive || !appEnabled || !isTopFrame) return;
        if (hasUnsolvedCaptcha() || hasEmptyOtpField()) return;
        const msgLower = String(rawMsg || '').toLowerCase();
        if (!msgLower) return;
        const isChunkOrDeployErr = /chunkloaderror|loading chunk .* failed|failed to fetch dynamically imported module|importing a module script failed|hydration failed|unexpected token '<'/.test(msgLower);
        if (!isChunkOrDeployErr) return;
        const nowErr = Date.now();
        if (nowErr - lastServerUpdateHealAt < 8000) return;
        lastServerUpdateHealAt = nowErr;
        flashHud('AUTO HEAL');
        setHudHint('Server chunk update detected — reloading cleanly...');
        reportLiveStep(
          'server_update_heal',
          \`Caught runtime server update error (\${msgLower.slice(0, 64)}) — refreshing rules & reloading.\`,
          \`রানটাইম সার্ভার আপডেট এরর ধরা পড়েছে (\${msgLower.slice(0, 64)}) — রুলস রিফ্রেশ করে অটো-রিলোড হচ্ছে।\`,
          'warn'
        );
        safeSendMessage({ type: 'SYNC_LIVE_RULES_NOW' });
        try {
          if ('caches' in window && window.caches?.keys) {
            window.caches.keys().then((ks) => Promise.all(ks.map((k) => window.caches.delete(k)))).catch(() => {});
          }
        } catch (_e) {}
        setTimeout(() => {
          if (contextAlive && appEnabled && !hasUnsolvedCaptcha() && !hasEmptyOtpField()) {
            try { location.reload(); } catch (_e) {}
          }
        }, 700 + Math.round(Math.random() * 500));
      };

      window.addEventListener('error', (ev) => {
        handleRuntimeChunkErr(ev?.message || ev?.error?.message || '');
      });
      window.addEventListener('unhandledrejection', (ev) => {
        const reason = ev?.reason;
        handleRuntimeChunkErr(typeof reason === 'string' ? reason : reason?.message || '');
      });
      window.addEventListener('online', () => {
        if (!contextAlive || !appEnabled || !isTopFrame) return;
        reportLiveStep(
          'error_recovery',
          'Connection restored — resuming live check immediately.',
          'ইন্টারনেট সংযোগ ফিরে এসেছে — সাথে সাথেই লাইভ চেক পুনরায় চালু হয়েছে।',
          'info'
        );
        runAutoAssistPass(true).catch(() => {});
      });
    }
    if (!checkCycleInFlight) {
      checkCycleInFlight = true;
      runCheckCycle()
        .catch(() => {})
        .finally(() => {
          checkCycleInFlight = false;
          if (checkLoopActive) scheduleNextCheckCycle();
        });
    } else {
      scheduleNextCheckCycle();
    }
  }

  function stopLoop() {
    checkLoopActive = false;
    if (checkTimer) {
      clearTimeout(checkTimer);
      checkTimer = null;
    }
  }

  function flashHud(text) {
    if (!hudRefs?.status) return;
    hudRefs.status.textContent = text;
    if (hudFlashTimer) clearTimeout(hudFlashTimer);
    hudFlashTimer = setTimeout(() => updateHud(), 2200);
  }

  function updateHudStepTracker(stage) {
    if (!hudRefs?.steps || hudRefs.steps.length === 0) return;
    const stageIdxMap = {
      signin: 0,
      otp: 0,
      notice: 1,
      landing: 1,
      pdf_upload: 2,
      form_fill: 2,
      captcha: 3,
      slot_check: 3,
      payment: 4,
      error_recovery: -1,
    };
    const activeIdx = stageIdxMap[stage] ?? 0;
    hudRefs.steps.forEach((node, i) => {
      node.classList.remove('done', 'active', 'warn');
      if (stage === 'error_recovery') {
        if (i === 0) node.classList.add('warn');
      } else if (i < activeIdx) {
        node.classList.add('done');
      } else if (i === activeIdx) {
        node.classList.add(stage === 'captcha' ? 'warn' : 'active');
      }
    });
  }

  function formatHudMaskedPhone(raw) {
    const d = String(raw || '').replace(/\\D/g, '');
    if (d.length < 10) return '';
    const last11 = d.length >= 11 ? d.slice(-11) : '0' + d.slice(-10);
    return \`\${last11.slice(0, 3)}••••\${last11.slice(-4)}\`;
  }

  function switchHudProfileById(targetId) {
    const chosen = cachedProfiles.find((p) => p && String(p.id) === String(targetId || ''));
    if (!chosen) return false;
    activeProfile = chosen;
    attachedPdfKeys.clear();
    lastBlockedOtpNotice = { at: 0, text: '' };
    safeStorageSet({ activeProfile: chosen, activeProfileId: chosen.id });
    flashHud('SWITCHED');
    setHudHint(\`Profile: \${chosen.label}\`);
    updateHud();
    reportLiveTabStage();
    scheduleAutoPass();
    return true;
  }

  function syncHudProfileDropdown() {
    if (!hudRefs?.profSelect || !hudRefs?.profile) return;
    const multi = cachedProfiles.length > 1;
    if (hudRefs.prevProfBtn) hudRefs.prevProfBtn.style.display = multi ? 'inline-flex' : 'none';
    if (hudRefs.nextProfBtn) hudRefs.nextProfBtn.style.display = multi ? 'inline-flex' : 'none';
    if (multi) {
      hudRefs.profSelect.style.display = 'inline-block';
      hudRefs.profile.style.display = 'none';
      const sig = cachedProfiles.map((p) => \`\${p.id}:\${p.label}\`).join('|');
      if (hudRefs.profSelect.dataset.sig !== sig) {
        hudRefs.profSelect.dataset.sig = sig;
        hudRefs.profSelect.innerHTML = '';
        cachedProfiles.forEach((p) => {
          const opt = document.createElement('option');
          opt.value = String(p.id || '');
          opt.textContent = String(p.label || p.applicantName || 'Profile');
          hudRefs.profSelect.appendChild(opt);
        });
      }
      if (activeProfile?.id) {
        hudRefs.profSelect.value = String(activeProfile.id);
      }
    } else {
      hudRefs.profSelect.style.display = 'none';
      hudRefs.profile.style.display = 'inline';
      hudRefs.profile.textContent = activeProfile?.label || 'Slot Master Pro';
    }
  }

  function updateHud(attemptsCount) {
    if (!hudHost) return;
    hudHost.style.display = showFloatingHud ? 'block' : 'none';
    if (!hudRefs) return;
    if (!contextAlive) {
      hudRefs.dot.style.background = '#f59e0b';
      hudRefs.status.textContent = 'RELOAD TAB';
      return;
    }
    hudRefs.dot.style.background = !appEnabled
      ? '#f43f5e'
      : captchaPaused
      ? '#f59e0b'
      : serverErrorActiveCode
      ? '#f43f5e'
      : currentState === 'running'
      ? (turboMode ? '#f59e0b' : '#10b981')
      : currentState === 'paused'
      ? '#f59e0b'
      : autoAdvanceSteps
      ? '#06b6d4'
      : '#64748b';
    hudRefs.status.textContent = !appEnabled
      ? 'OFF'
      : captchaPaused
      ? 'CAPTCHA!'
      : serverErrorActiveCode
      ? \`ERR \${serverErrorActiveCode}\`
      : currentState === 'running'
      ? (attemptsCount ? (turboMode ? \`⚡#\${attemptsCount}\` : \`RUN #\${attemptsCount}\`) : (turboMode ? 'TURBO' : 'RUNNING'))
      : currentState === 'paused'
      ? 'PAUSED'
      : currentState === 'stopped'
      ? 'STOPPED'
      : autoAdvanceSteps
      ? (turboMode ? 'TURBO READY' : 'AUTO ON')
      : 'READY';
    syncHudProfileDropdown();
    updateHudStepTracker(currentTabStage);
    if (hudRefs.captchaBanner) {
      hudRefs.captchaBanner.style.display = captchaPaused ? 'flex' : 'none';
    }
    if (hudRefs.mismatchBanner && hudRefs.mismatchText) {
      const hasMismatch = Boolean(activeIdentityMismatchState && activeIdentityMismatchState.mismatches?.length > 0);
      hudRefs.mismatchBanner.style.display = hasMismatch ? 'flex' : 'none';
      if (hasMismatch) {
        hudRefs.mismatchText.textContent = \`🛑 ID MISMATCH: \${activeIdentityMismatchState.mismatches[0]}\`;
      }
    }
    if (hudRefs.captchaMuteBtn) {
      hudRefs.captchaMuteBtn.textContent = captchaSoundMuted ? '🔇' : '🔊';
    }
    if (hudRefs.autoBtn) {
      hudRefs.autoBtn.textContent = autoAdvanceSteps ? 'Auto: ON' : 'Auto: OFF';
      hudRefs.autoBtn.style.borderColor = autoAdvanceSteps ? '#10b981' : '#334155';
      hudRefs.autoBtn.style.color = autoAdvanceSteps ? '#34d399' : '#94a3b8';
    }
    if (hudRefs.turboBtn) {
      hudRefs.turboBtn.textContent = turboMode ? '⚡ Turbo: ON' : '⚡ Turbo';
      hudRefs.turboBtn.style.borderColor = turboMode ? '#f59e0b' : '#334155';
      hudRefs.turboBtn.style.background = turboMode ? 'rgba(245,158,11,.2)' : '#111c2b';
      hudRefs.turboBtn.style.color = turboMode ? '#fcd34d' : '#94a3b8';
    }
    if (hudRefs.liveOtpRow && hudRefs.liveOtpVal) {
      const showLiveOtp =
        Boolean(latestOtpCodeDisplay) &&
        !otpBarDismissed &&
        Date.now() >= otpBarSuppressedUntil &&
        Boolean(findOtpInputs());
      if (showLiveOtp) {
        hudRefs.liveOtpRow.style.display = 'flex';
        hudRefs.liveOtpVal.textContent = latestOtpCodeDisplay;
      } else {
        hudRefs.liveOtpRow.style.display = 'none';
      }
    }
    if (hudRefs.hint && lastHudHint) {
      hudRefs.hint.textContent = lastHudHint;
    }
    if (hudRefs.phoneOtpPhone && hudRefs.phoneOtpStatus) {
      const boundRaw =
        activeProfile?.simPhone ||
        activeProfile?.phone ||
        activeProfile?.extractedApplicant?.mobileNo ||
        '';
      const masked = formatHudMaskedPhone(boundRaw);
      hudRefs.phoneOtpPhone.textContent = masked ? \`SIM: \${masked}\` : 'SIM: Not Set';
      hudRefs.phoneOtpPhone.style.color = masked ? '#e2e8f0' : '#fbbf24';
      const blockedFresh = lastBlockedOtpNotice.at > 0 && Date.now() - lastBlockedOtpNotice.at < 20000;
      if (blockedFresh) {
        hudRefs.phoneOtpStatus.textContent = lastBlockedOtpNotice.text || 'Blocked Foreign OTP';
        hudRefs.phoneOtpStatus.style.color = '#fda4af';
      } else if (latestOtpCodeDisplay && !otpBarDismissed) {
        hudRefs.phoneOtpStatus.textContent = \`OTP Ready: \${latestOtpCodeDisplay}\`;
        hudRefs.phoneOtpStatus.style.color = '#6ee7b7';
      } else if (activeProfile && activeProfile.autoFillOtp === false) {
        hudRefs.phoneOtpStatus.textContent = 'OTP: Manual';
        hudRefs.phoneOtpStatus.style.color = '#fcd34d';
      } else {
        hudRefs.phoneOtpStatus.textContent = 'Strict OTP · ON';
        hudRefs.phoneOtpStatus.style.color = '#38bdf8';
      }
    }
    syncHudServerOpenBanner();
    syncHudLoginOtpFields();
    syncHudStepDebugger();
  }

  function syncHudServerOpenBanner() {
    if (!hudRefs?.srvBanner || !hudRefs?.srvTitle || !hudRefs?.srvMeta) return;
    const st = hudServerStatus;
    const dates = Array.isArray(st?.availableDates) ? st.availableDates : [];
    const slotCount = Number(st?.openSlotCount || (Array.isArray(st?.availableSlots) ? st.availableSlots.length : 0) || 0);
    const isOpen = Boolean(st?.serverOpen && (dates.length > 0 || slotCount > 0));
    const sigKey = isOpen ? \`\${dates.join(',')}|s:\${slotCount}\` : '';
    if (isOpen && !hudLastServerOpenState) {
      hudServerBannerDismissedKey = '';
      flashHud('🔔 SERVER OPEN!');
      setHudHint(
        uiLang === 'bn'
          ? \`সার্ভার ওপেন! \${dates.length}টি ডেট · \${slotCount}টি স্লট পাওয়া গেছে\`
          : \`Server OPEN! \${dates.length} date(s) · \${slotCount} slot(s) available\`
      );
    }
    hudLastServerOpenState = isOpen;
    if (isOpen && hudServerBannerDismissedKey !== sigKey) {
      hudRefs.srvBanner.style.display = 'flex';
      hudRefs.srvTitle.textContent =
        uiLang === 'bn'
          ? \`🔔 সার্ভার ওপেন! \${dates.length} ডেট · \${slotCount} স্লট\`
          : \`🔔 SERVER OPEN! \${dates.length} Date · \${slotCount} Slot\`;
      hudRefs.srvMeta.textContent =
        dates.length > 0
          ? dates.slice(0, 3).join(', ') + (dates.length > 3 ? \` +\${dates.length - 3}\` : '')
          : (uiLang === 'bn' ? 'লাইভ স্লট পাওয়া গেছে' : 'Live slots ready');
    } else {
      hudRefs.srvBanner.style.display = 'none';
    }
  }

  function syncHudLoginOtpFields() {
    if (!hudRefs?.loginPhone || !hudRefs?.loginPass || !hudRefs?.otpInput) return;
    const rootDoc = hudHost && hudHost.shadowRoot ? hudHost.shadowRoot : null;
    const activeEl = rootDoc ? rootDoc.activeElement : null;
    if (hudRefs.loginProfTag) {
      hudRefs.loginProfTag.textContent = String(activeProfile?.label || activeProfile?.applicantName || 'Profile');
    }
    const desiredPhone = String(activeProfile?.simPhone || activeProfile?.phone || activeProfile?.extractedApplicant?.mobileNo || '');
    const desiredPass = String(activeProfile?.portalPassword || '');
    if (activeEl !== hudRefs.loginPhone && hudRefs.loginPhone.value !== desiredPhone) {
      hudRefs.loginPhone.value = desiredPhone;
    }
    if (activeEl !== hudRefs.loginPass && hudRefs.loginPass.value !== desiredPass) {
      hudRefs.loginPass.value = desiredPass;
    }
    if (latestOtpCodeDisplay && activeEl !== hudRefs.otpInput && !hudRefs.otpInput.value) {
      hudRefs.otpInput.value = latestOtpCodeDisplay;
    }
  }

  function syncHudStepDebugger() {
    if (!hudRefs?.dbgStatus || !hudRefs?.dbgHint || !hudRefs?.dbgSteps) return;
    const dbg = hudLiveStepDebug;
    const isStuck = dbg?.status === 'stuck';
    const isRunning = dbg?.status === 'running';
    const isOk = dbg?.status === 'ok';
    hudRefs.dbgStatus.textContent = isStuck
      ? (uiLang === 'bn' ? 'আটকে গেছে' : 'STUCK')
      : isRunning
      ? (uiLang === 'bn' ? 'চলছে' : 'RUN')
      : isOk
      ? 'OK'
      : (uiLang === 'bn' ? 'রেডি' : 'READY');
    hudRefs.dbgStatus.style.background = isStuck
      ? 'rgba(244,63,94,.22)'
      : isRunning
      ? 'rgba(245,158,11,.22)'
      : isOk
      ? 'rgba(16,185,129,.22)'
      : 'rgba(148,163,184,.16)';
    hudRefs.dbgStatus.style.color = isStuck
      ? '#fda4af'
      : isRunning
      ? '#fcd34d'
      : isOk
      ? '#6ee7b7'
      : '#cbd5e1';
    hudRefs.dbgSteps.forEach((btn) => {
      const key = btn.getAttribute('data-dbg-step') || '';
      const mapped = Boolean(customSelectorMap && customSelectorMap[key]);
      btn.classList.toggle('active', key === hudSelectedDebugStep);
      btn.classList.toggle('mapped', mapped);
      btn.classList.toggle('stuck', isStuck && dbg?.stepKey === key);
    });
    const hasCustom = Boolean(customSelectorMap && customSelectorMap[hudSelectedDebugStep]);
    if (hudRefs.dbgResetBtn) {
      hudRefs.dbgResetBtn.disabled = !hasCustom;
    }
    const hintText = dbg
      ? (uiLang === 'bn' ? (dbg.hintBn || dbg.hintEn) : (dbg.hintEn || dbg.hintBn))
      : '';
    hudRefs.dbgHint.textContent = hintText
      ? hintText
      : hasCustom
      ? (uiLang === 'bn' ? \`ম্যাপড: \${customSelectorMap[hudSelectedDebugStep]}\` : \`Mapped: \${customSelectorMap[hudSelectedDebugStep]}\`)
      : (uiLang === 'bn' ? 'অটো সিলেক্টর সক্রিয় · আটকালে Retry বা Map Btn দিন' : 'Auto selector active · Retry or Map Btn if stuck');
  }

  function mountFloatingHud() {
    if (!isTopFrame || !isIvacSite) return;
    const existingHud = document.getElementById('slot-master-pro-hud');
    if (existingHud) existingHud.remove();

    hudHost = document.createElement('div');
    hudHost.id = 'slot-master-pro-hud';
    hudHost.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;will-change:transform;';
    const shadow = hudHost.attachShadow({ mode: 'open' });
    shadow.innerHTML = \`
      <style>
        .box{font-family:system-ui,sans-serif;background:rgba(11,21,36,.96);backdrop-filter:blur(8px);color:#f1f5f9;border:1px solid #26456d;border-radius:14px;padding:9px 11px;box-shadow:0 12px 30px rgba(0,0,0,.5);min-width:292px;max-width:360px;font-size:12px;}
        .top{display:flex;align-items:center;justify-content:space-between;gap:7px;margin-bottom:6px;cursor:move;user-select:none;}
        .title{display:flex;align-items:center;gap:6px;font-weight:700;font-size:12px;min-width:0;flex:1;}
        .pname{max-width:155px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
        .pselect{display:none;max-width:160px;background:#0f1d31;color:#e2e8f0;border:1px solid #335580;border-radius:7px;padding:2px 6px;font-size:11px;font-weight:700;cursor:pointer;outline:none;}
        .pselect:focus{border-color:#10b981;}
        .pnav{display:none;padding:1px 5px;font-size:10px;border-radius:6px;border-color:#335580;background:#0f1d31;color:#cbd5e1;line-height:1.2;}
        .phonebar{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px;padding:3.5px 7px;border-radius:7px;background:rgba(15,23,42,.88);border:1px solid #1e3a5f;font-family:ui-monospace,monospace;font-size:10px;font-weight:700;}
        .dot{width:8px;height:8px;border-radius:999px;background:#64748b;flex-shrink:0;}
        .badge{font-size:10px;font-weight:800;padding:2px 7px;border-radius:999px;background:rgba(16,185,129,.18);color:#34d399;white-space:nowrap;}
        .steps{display:grid;grid-template-columns:repeat(5,1fr);gap:3px;margin-bottom:6px;}
        .step{text-align:center;font-size:9.5px;font-weight:700;padding:2.5px 3px;border-radius:6px;background:rgba(30,41,59,.7);color:#64748b;border:1px solid rgba(51,65,85,.6);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
        .step.done{background:rgba(16,185,129,.16);color:#6ee7b7;border-color:rgba(16,185,129,.4);}
        .step.active{background:rgba(14,165,233,.22);color:#7dd3fc;border-color:#38bdf8;}
        .step.warn{background:rgba(245,158,11,.24);color:#fde68a;border-color:#f59e0b;}
        .capbar{display:none;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px;padding:6px 8px;border-radius:8px;background:rgba(245,158,11,.22);border:1px solid #f59e0b;color:#fef3c7;font-size:11px;font-weight:800;animation:capPulse 1.1s infinite;}
        .mismatchbar{display:none;flex-direction:column;gap:5px;margin-bottom:6px;padding:6px 8px;border-radius:8px;background:rgba(244,63,94,.22);border:1px solid #f43f5e;color:#ffe4e6;font-size:10.5px;font-weight:700;}
        .mismatch-actions{display:flex;gap:5px;justify-content:flex-end;}
        .mismatch-actions button{padding:2.5px 7px;font-size:10px;border-radius:6px;}
        @keyframes capPulse{0%,100%{box-shadow:0 0 0 0 rgba(245,158,11,.45);}50%{box-shadow:0 0 0 5px rgba(245,158,11,0);}}
        .hint{font-size:10.5px;color:#94a3b8;margin-bottom:7px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
        .otpbar{display:none;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px;padding:5px 8px;border-radius:8px;background:rgba(15,23,42,.85);border:1px solid #1e3a5f;}
        .liveotp{display:none;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px;padding:5px 8px;border-radius:8px;background:rgba(16,185,129,.12);border:1px solid rgba(16,185,129,.4);}
        .otpcode{font-family:ui-monospace,monospace;font-size:13px;font-weight:800;letter-spacing:.12em;color:#6ee7b7;}
        .otptime{font-family:ui-monospace,monospace;font-size:11px;font-weight:700;color:#38bdf8;}
        .resend{padding:3px 8px;font-size:10px;border-radius:6px;}
        .xbtn{padding:2px 6px;font-size:11px;line-height:1;border-radius:6px;border-color:#334155;color:#94a3b8;background:transparent;}
        .xbtn:hover{border-color:#f43f5e;color:#fda4af;}
        .btns{display:flex;gap:4.5px;flex-wrap:wrap;}
        button{border:1px solid #334155;background:#111c2b;color:#e2e8f0;border-radius:8px;padding:4.5px 7.5px;font-size:11px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:4px;}
        button:hover:not(:disabled){border-color:#10b981;color:#fff;}
        button:disabled{cursor:not-allowed;opacity:.45;}
        .run{background:#059669;border-color:#34d399;color:#fff;}
        .stop{background:rgba(244,63,94,.16);border-color:#f43f5e;color:#fda4af;}
        .pdfbtn{background:rgba(14,165,233,.16);border-color:#0ea5e9;color:#7dd3fc;}
        .min{padding:2px 7px;font-size:11px;}
        .srvbanner{display:none;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px;padding:6px 8px;border-radius:8px;background:rgba(16,185,129,.22);border:1px solid #34d399;color:#ecfdf5;font-size:10.5px;font-weight:800;animation:srvPulse 1.2s infinite;}
        @keyframes srvPulse{0%,100%{box-shadow:0 0 0 0 rgba(16,185,129,.5);}50%{box-shadow:0 0 0 5px rgba(16,185,129,0);}}
        .srvmeta{font-size:9.5px;font-weight:600;color:#a7f3d0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:190px;}
        .loginbox,.dbgbox{margin-top:6px;padding:6px 7px;border-radius:8px;background:rgba(15,23,42,.86);border:1px solid #1e3a5f;}
        .sec-head{display:flex;align-items:center;justify-content:space-between;gap:5px;margin-bottom:5px;font-size:9.5px;font-weight:800;color:#94a3b8;letter-spacing:.02em;}
        .sec-tag{font-size:9px;font-weight:700;padding:1px 5px;border-radius:5px;background:rgba(56,189,248,.16);color:#7dd3fc;max-width:130px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
        .inprow{display:flex;align-items:center;gap:4px;margin-bottom:4px;}
        .inprow:last-child{margin-bottom:0;}
        .hudinp{flex:1;min-width:0;background:#0b1524;color:#f1f5f9;border:1px solid #334155;border-radius:6px;padding:3.5px 6px;font-size:10.5px;font-family:ui-monospace,monospace;outline:none;}
        .hudinp:focus{border-color:#10b981;}
        .hudinp::placeholder{color:#64748b;}
        .mini-btn{padding:3.5px 6px;font-size:10px;border-radius:6px;white-space:nowrap;}
        .dbgsteps{display:grid;grid-template-columns:repeat(5,1fr);gap:3px;margin-bottom:5px;}
        .dbgstep{justify-content:center;padding:2.5px 2px;font-size:9px;border-radius:5px;background:#0f172a;border-color:#334155;color:#94a3b8;}
        .dbgstep.active{background:rgba(14,165,233,.22);border-color:#38bdf8;color:#e0f2fe;}
        .dbgstep.mapped{border-color:#10b981;color:#6ee7b7;}
        .dbgstep.stuck{background:rgba(244,63,94,.22);border-color:#f43f5e;color:#fecdd3;}
        .dbghint{font-size:9.5px;color:#94a3b8;margin-bottom:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
        .dbgacts{display:flex;align-items:center;gap:4px;}
        .dbgacts button{flex:1;justify-content:center;padding:3px 5px;font-size:9.5px;border-radius:6px;}
        .collapsed .btns,.collapsed .hint,.collapsed .otpbar,.collapsed .liveotp,.collapsed .steps,.collapsed .phonebar,.collapsed .loginbox,.collapsed .dbgbox{display:none!important;}
        .collapsed{min-width:220px;}
      </style>
      <div class="box" id="hudBox">
        <div class="top" id="hudDragHandle" title="Drag to move HUD">
          <div class="title">
            <span class="dot" id="hudDot"></span>
            <span class="pname" id="hudProfile">Slot Master Pro</span>
            <button type="button" class="pnav" id="hudPrevProf" title="Previous profile">◀</button>
            <select class="pselect" id="hudProfSelect" title="Switch active profile"></select>
            <button type="button" class="pnav" id="hudNextProf" title="Next profile">▶</button>
          </div>
          <div style="display:flex;align-items:center;gap:5px;">
            <span class="badge" id="hudStatus">AUTO ON</span>
            <button type="button" class="min" id="hudMin" title="Compact mode">−</button>
          </div>
        </div>
        <div class="phonebar" id="hudPhoneOtp">
          <span id="hudBoundPhone" style="color:#e2e8f0;">SIM: Not Set</span>
          <span id="hudOtpGuardStatus" style="color:#38bdf8;">Strict OTP · ON</span>
        </div>
        <div class="srvbanner" id="hudServerOpenBanner">
          <div style="min-width:0;flex:1;">
            <div id="hudSrvTitle">🔔 সার্ভার ওপেন!</div>
            <div class="srvmeta" id="hudSrvMeta">লাইভ স্লট পাওয়া গেছে</div>
          </div>
          <div style="display:flex;align-items:center;gap:4px;">
            <button type="button" class="mini-btn run" id="hudSrvBookBtn">বুক</button>
            <button type="button" class="xbtn" id="hudSrvDismissBtn" title="Hide alert">×</button>
          </div>
        </div>
        <div class="capbar" id="hudCaptchaBanner">
          <span>⚠️ CAPTCHA! Solve now · Auto-resumes</span>
          <button type="button" class="xbtn" id="hudCapMute" title="Mute Captcha beep">🔊</button>
        </div>
        <div class="mismatchbar" id="hudMismatchBanner">
          <span id="hudMismatchText">🛑 Passport / DOB Mismatch Blocked</span>
          <div class="mismatch-actions">
            <button type="button" id="hudMismatchFailover" title="Switch to next verified standby profile">Failover →</button>
            <button type="button" class="stop" id="hudMismatchOverride" title="Bypass once after manual check">Override Once</button>
          </div>
        </div>
        <div class="steps" id="hudSteps">
          <span class="step" data-step="0">Login</span>
          <span class="step" data-step="1">Notice</span>
          <span class="step" data-step="2">PDF</span>
          <span class="step" data-step="3">Slot</span>
          <span class="step" data-step="4">Pay</span>
        </div>
        <div class="hint" id="hudHint">Ready on \${location.hostname}</div>
        <div class="liveotp" id="hudLiveOtpRow">
          <span style="font-size:10.5px;color:#a7f3d0;font-weight:700;">LIVE OTP: <span class="otpcode" id="hudLiveOtpVal">------</span></span>
          <div style="display:flex;align-items:center;gap:4px;">
            <button type="button" class="resend run" id="hudInstantOtpBtn">Fill OTP</button>
            <button type="button" class="xbtn" id="hudCloseLiveOtp" title="Hide OTP bar">×</button>
          </div>
        </div>
        <div class="otpbar" id="hudOtpBar">
          <span class="otptime" id="hudOtpTimer">OTP মেয়াদ: --:--</span>
          <div style="display:flex;align-items:center;gap:4px;">
            <button type="button" class="resend" id="hudResendBtn" disabled>Resend OTP</button>
            <button type="button" class="xbtn" id="hudCloseOtpBar" title="Hide OTP timer bar">×</button>
          </div>
        </div>
        <div class="btns">
          <button type="button" class="run" id="hudStart">Start</button>
          <button type="button" id="hudPause">Pause</button>
          <button type="button" class="stop" id="hudStop">Stop</button>
          <button type="button" class="pdfbtn" id="hudPdfBtn" title="Attach stored Webfile PDF immediately">PDF ↑</button>
          <button type="button" id="hudFill">Fill</button>
          <button type="button" id="hudOtp">OTP</button>
          <button type="button" id="hudTurbo">⚡ Turbo</button>
          <button type="button" id="hudAuto">Auto: ON</button>
        </div>
        <div class="loginbox" id="hudLoginOtpBox">
          <div class="sec-head">
            <span>লগইন · পাসওয়ার্ড · OTP</span>
            <span class="sec-tag" id="hudLoginProfTag">Profile</span>
          </div>
          <div class="inprow">
            <input class="hudinp" id="hudLoginPhone" type="text" placeholder="017XXXXXXXX" autocomplete="off" />
            <input class="hudinp" id="hudLoginPass" type="password" placeholder="পাসওয়ার্ড" autocomplete="off" />
            <button type="button" class="mini-btn" id="hudPassEye" title="Show/Hide password">👁</button>
            <button type="button" class="mini-btn run" id="hudQuickSignIn" title="Fill & Sign-In">সাইন-ইন</button>
          </div>
          <div class="inprow">
            <input class="hudinp" id="hudOtpInput" type="text" inputmode="numeric" maxlength="8" placeholder="OTP কোড (6 সংখ্যা)" autocomplete="off" />
            <button type="button" class="mini-btn pdfbtn" id="hudQuickOtpFill" title="Fill OTP on page">OTP বসান</button>
          </div>
        </div>
        <div class="dbgbox" id="hudStepDebugBox">
          <div class="sec-head">
            <span>লাইভ স্টেপ ডিবাগার</span>
            <span class="sec-tag" id="hudDbgStatus">READY</span>
          </div>
          <div class="dbgsteps" id="hudDbgSteps">
            <button type="button" class="dbgstep" data-dbg-step="otp_verify">OTP</button>
            <button type="button" class="dbgstep active" data-dbg-step="confirm_modal">Confirm</button>
            <button type="button" class="dbgstep" data-dbg-step="pdf_upload">PDF</button>
            <button type="button" class="dbgstep" data-dbg-step="save_next">Save</button>
            <button type="button" class="dbgstep" data-dbg-step="date_continue">Date</button>
          </div>
          <div class="dbghint" id="hudDbgHint">অটো সিলেক্টর সক্রিয়</div>
          <div class="dbgacts">
            <button type="button" id="hudDbgRetry">↻ Retry</button>
            <button type="button" class="pdfbtn" id="hudDbgMap">⌖ Map Btn</button>
            <button type="button" id="hudDbgReset">Reset</button>
          </div>
        </div>
      </div>
    \`;
    document.documentElement.appendChild(hudHost);

    const box = shadow.getElementById('hudBox');
    hudRefs = {
      dot: shadow.getElementById('hudDot'),
      profile: shadow.getElementById('hudProfile'),
      profSelect: shadow.getElementById('hudProfSelect'),
      prevProfBtn: shadow.getElementById('hudPrevProf'),
      nextProfBtn: shadow.getElementById('hudNextProf'),
      phoneOtpPhone: shadow.getElementById('hudBoundPhone'),
      phoneOtpStatus: shadow.getElementById('hudOtpGuardStatus'),
      status: shadow.getElementById('hudStatus'),
      hint: shadow.getElementById('hudHint'),
      autoBtn: shadow.getElementById('hudAuto'),
      turboBtn: shadow.getElementById('hudTurbo'),
      captchaBanner: shadow.getElementById('hudCaptchaBanner'),
      captchaMuteBtn: shadow.getElementById('hudCapMute'),
      mismatchBanner: shadow.getElementById('hudMismatchBanner'),
      mismatchText: shadow.getElementById('hudMismatchText'),
      steps: Array.from(shadow.querySelectorAll('#hudSteps .step')),
      liveOtpRow: shadow.getElementById('hudLiveOtpRow'),
      liveOtpVal: shadow.getElementById('hudLiveOtpVal'),
      otpBar: shadow.getElementById('hudOtpBar'),
      otpTimer: shadow.getElementById('hudOtpTimer'),
      resendBtn: shadow.getElementById('hudResendBtn'),
      srvBanner: shadow.getElementById('hudServerOpenBanner'),
      srvTitle: shadow.getElementById('hudSrvTitle'),
      srvMeta: shadow.getElementById('hudSrvMeta'),
      loginProfTag: shadow.getElementById('hudLoginProfTag'),
      loginPhone: shadow.getElementById('hudLoginPhone'),
      loginPass: shadow.getElementById('hudLoginPass'),
      otpInput: shadow.getElementById('hudOtpInput'),
      dbgStatus: shadow.getElementById('hudDbgStatus'),
      dbgHint: shadow.getElementById('hudDbgHint'),
      dbgSteps: Array.from(shadow.querySelectorAll('#hudDbgSteps .dbgstep')),
      dbgResetBtn: shadow.getElementById('hudDbgReset'),
    };

    // Lightweight drag support so HUD never blocks IVAC buttons or CAPTCHA
    const dragHandle = shadow.getElementById('hudDragHandle');
    let dragging = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let offsetX = 0;
    let offsetY = 0;
    if (dragHandle) {
      dragHandle.addEventListener('pointerdown', (ev) => {
        if (ev.target && (ev.target.tagName === 'BUTTON' || ev.target.tagName === 'SELECT' || ev.target.tagName === 'OPTION' || ev.target.tagName === 'INPUT')) return;
        dragging = true;
        dragStartX = ev.clientX - offsetX;
        dragStartY = ev.clientY - offsetY;
        try { dragHandle.setPointerCapture(ev.pointerId); } catch (_e) {}
      });
      dragHandle.addEventListener('pointermove', (ev) => {
        if (!dragging || !hudHost) return;
        offsetX = ev.clientX - dragStartX;
        offsetY = ev.clientY - dragStartY;
        hudHost.style.transform = \`translate3d(\${offsetX}px, \${offsetY}px, 0)\`;
      });
      const stopDrag = () => { dragging = false; };
      dragHandle.addEventListener('pointerup', stopDrag);
      dragHandle.addEventListener('pointercancel', stopDrag);
    }

    shadow.getElementById('hudMin').addEventListener('click', () => {
      box.classList.toggle('collapsed');
      const minBtn = shadow.getElementById('hudMin');
      if (minBtn) minBtn.textContent = box.classList.contains('collapsed') ? '+' : '−';
    });
    shadow.getElementById('hudCapMute').addEventListener('click', () => {
      captchaSoundMuted = !captchaSoundMuted;
      updateHud();
    });
    shadow.getElementById('hudMismatchOverride')?.addEventListener('click', () => {
      if (activeIdentityMismatchState?.sig) {
        identityMismatchOverrideSig = activeIdentityMismatchState.sig;
      }
      activeIdentityMismatchState = null;
      safeSendMessage({
        type: 'CLEAR_LIVE_IDENTITY_MISMATCH',
        profileId: activeProfile?.id || '',
        profileLabel: activeProfile?.label || '',
        url: location.href,
      });
      flashHud('OVERRIDE ONCE');
      setHudHint('Identity mismatch overridden manually — resuming...');
      updateHud();
      setTimeout(() => runAutoAssistPass(true).catch(() => {}), 150);
    });
    shadow.getElementById('hudMismatchFailover')?.addEventListener('click', () => {
      if (activeProfile) {
        requestLiveAutoFailover(
          activeProfile,
          'identity_mismatch',
          'Manual failover from Passport/DOB mismatch blocker',
          'পাসপোর্ট/জন্মতারিখ ব্লকার থেকে ম্যানুয়াল ফেইলওভার চালু হয়েছে',
          true
        );
      }
    });
    shadow.getElementById('hudProfSelect').addEventListener('change', (ev) => {
      switchHudProfileById(String(ev.target.value || ''));
    });
    shadow.getElementById('hudPrevProf').addEventListener('click', () => {
      if (cachedProfiles.length < 2) return;
      const idx = cachedProfiles.findIndex((p) => p && String(p.id) === String(activeProfile?.id || ''));
      const nextIdx = (idx <= 0 ? cachedProfiles.length : idx) - 1;
      if (cachedProfiles[nextIdx]) switchHudProfileById(cachedProfiles[nextIdx].id);
    });
    shadow.getElementById('hudNextProf').addEventListener('click', () => {
      if (cachedProfiles.length < 2) return;
      const idx = cachedProfiles.findIndex((p) => p && String(p.id) === String(activeProfile?.id || ''));
      const nextIdx = idx < 0 ? 0 : (idx + 1) % cachedProfiles.length;
      if (cachedProfiles[nextIdx]) switchHudProfileById(cachedProfiles[nextIdx].id);
    });
    shadow.getElementById('hudCloseLiveOtp').addEventListener('click', () => {
      clearOtpUiAfterSubmit('user_dismissed');
    });
    shadow.getElementById('hudCloseOtpBar').addEventListener('click', () => {
      clearOtpUiAfterSubmit('user_dismissed');
    });
    shadow.getElementById('hudResendBtn').addEventListener('click', () => {
      executeResendOtpOnPage();
    });
    shadow.getElementById('hudPdfBtn').addEventListener('click', async () => {
      const prof = await ensureActiveProfileLoaded();
      if (!prof) {
        flashHud('NO PROFILE');
        return;
      }
      if (handleIvacConfirmContinueModal(true)) {
        flashHud('CONFIRMED');
        setHudHint('Confirmed to continue — uploading PDFs sequentially...');
        setTimeout(() => runAutoAssistPass(true).catch(() => {}), 380);
        return;
      }
      const res = await autoAttachProfilePdfs(prof, true);
      if (res.attached > 0) {
        flashHud(\`PDF OK (\${res.attached})\`);
      } else if (!res.hasInputs) {
        flashHud('NO UPLOAD BOX');
        setHudHint('No PDF upload input found on this page');
      } else if (res.noPdfStored) {
        flashHud('NO PDF');
        setHudHint('Add Webfile PDF in Extension Profile first');
      } else {
        flashHud('PDF READY');
      }
    });
    shadow.getElementById('hudTurbo').addEventListener('click', () => {
      turboMode = !turboMode;
      safeStorageSet({ turboMode });
      flashHud(turboMode ? '⚡ TURBO ON' : 'NORMAL');
      setHudHint(turboMode ? 'Turbo Speed ON (0.7s + 900ms OTP sync)' : 'Normal speed mode');
      if (appEnabled && currentState === 'running') startLoop();
      updateHud();
    });
    shadow.getElementById('hudInstantOtpBtn').addEventListener('click', () => {
      if (!latestOtpCodeDisplay) return;
      const ok = fillOtpInDocument(latestOtpCodeDisplay, true, true);
      flashHud(ok ? 'OTP FILLED' : 'COPIED');
      if (!ok) {
        try { navigator.clipboard.writeText(latestOtpCodeDisplay); } catch (_e) {}
        setHudHint(\`OTP \${latestOtpCodeDisplay} copied — click OTP box\`);
      }
    });
    shadow.getElementById('hudStart').addEventListener('click', async () => {
      currentState = 'running';
      appEnabled = true;
      autoAdvanceSteps = true;
      autoFillOnLoad = true;
      autoSignInAttemptedAt = 0;
      autoSignInClickCount = 0;
      lastConfirmModalAt = 0;
      lastConfirmDetailsClickAt = 0;
      lastAdvanceAt = 0;
      lastAdvanceSig = '';
      lastAdaptiveFallbackAt = 0;
      lastAdaptiveFallbackSig = '';
      lastUnknownModalHealAt = 0;
      const prof = await ensureActiveProfileLoaded();
      safeStorageSet({ autoAdvanceSteps: true, autoFillOnLoad: true, ivacState: 'running', appEnabled: true });
      if (!safeSendMessage({ type: 'START_ASSISTANT', profile: prof })) {
        flashHud('RELOAD TAB');
      } else {
        startLoop();
        updateHud();
        if (prof && isSignInScreen()) {
          executeAutoSignInOnStart(prof, true);
        } else {
          runAutoAssistPass(true).catch(() => {});
        }
      }
    });
    shadow.getElementById('hudPause').addEventListener('click', () => {
      if (!safeSendMessage({ type: 'PAUSE_ASSISTANT' })) flashHud('RELOAD TAB');
    });
    shadow.getElementById('hudStop').addEventListener('click', () => {
      if (!safeSendMessage({ type: 'STOP_ASSISTANT' })) flashHud('RELOAD TAB');
    });
    shadow.getElementById('hudFill').addEventListener('click', async () => {
      const prof = await ensureActiveProfileLoaded();
      if (!prof) {
        flashHud('NO PROFILE');
        setHudHint('Open Extension once to sync your profile');
        return;
      }
      const res = fillProfileFields(prof);
      if (res.filled > 0) {
        flashHud(\`FILLED (\${res.filled})\`);
        setHudHint(res.missingPassword ? \`Filled \${res.filled} · enter IVAC password\` : \`Filled \${res.filled} field(s)\`);
      } else if (res.missingPassword) {
        flashHud('NEED PASS');
        setHudHint('Add IVAC Password in Profile (or type here)');
      } else {
        flashHud('NO FIELDS');
        setHudHint('Fields already filled or unrecognized on page');
      }
    });
    shadow.getElementById('hudOtp').addEventListener('click', async () => {
      try {
        const s = await safeStorageGet(['lastReceivedOtp']);
        if (!s) {
          flashHud('RELOAD TAB');
          return;
        }
        if (s.lastReceivedOtp?.otpCode) {
          latestOtpCodeDisplay = String(s.lastReceivedOtp.otpCode).trim();
          updateHud();
          const ok = fillOtpInDocument(latestOtpCodeDisplay, true, true);
          flashHud(ok ? 'OTP OK' : 'NO OTP BOX');
          if (!ok) setHudHint(\`Last OTP \${latestOtpCodeDisplay} — no OTP box visible\`);
        } else {
          flashHud('NO OTP');
          setHudHint(\`No SMS OTP yet\${activePairingCode ? ' (Pair: ' + activePairingCode + ')' : ''}\`);
        }
      } catch (_e) {
        flashHud('RELOAD TAB');
      }
    });
    shadow.getElementById('hudAuto').addEventListener('click', () => {
      autoAdvanceSteps = !autoAdvanceSteps;
      safeStorageSet({ autoAdvanceSteps });
      setHudHint(autoAdvanceSteps ? 'Auto-progression enabled' : 'Manual mode (Auto OFF)');
      updateHud();
    });

    const persistHudLoginEdits = () => {
      if (!activeProfile) return;
      const phoneVal = String(hudRefs.loginPhone?.value || '').trim();
      const passVal = String(hudRefs.loginPass?.value || '');
      const updated = {
        ...activeProfile,
        phone: phoneVal || activeProfile.phone || '',
        simPhone: phoneVal || activeProfile.simPhone || '',
        portalPassword: passVal,
      };
      activeProfile = updated;
      lastAutoFilledLoginSig = '';
      if (Array.isArray(cachedProfiles) && cachedProfiles.length > 0) {
        cachedProfiles = cachedProfiles.map((p) => (p && p.id === updated.id ? updated : p));
        safeStorageSet({ activeProfile: updated, savedProfiles: cachedProfiles });
      } else {
        safeStorageSet({ activeProfile: updated });
      }
    };

    shadow.getElementById('hudLoginPhone')?.addEventListener('change', persistHudLoginEdits);
    shadow.getElementById('hudLoginPass')?.addEventListener('change', persistHudLoginEdits);
    shadow.getElementById('hudPassEye')?.addEventListener('click', () => {
      hudPassVisible = !hudPassVisible;
      if (hudRefs.loginPass) hudRefs.loginPass.type = hudPassVisible ? 'text' : 'password';
    });
    shadow.getElementById('hudQuickSignIn')?.addEventListener('click', async () => {
      const prof = (await ensureActiveProfileLoaded()) || activeProfile;
      if (!prof) {
        flashHud('NO PROFILE');
        return;
      }
      persistHudLoginEdits();
      const curProf = activeProfile || prof;
      fillProfileFields(curProf);
      const hitOk = executeAutoSignInOnStart(curProf, true);
      flashHud(hitOk ? 'SIGN-IN HIT' : 'FILLED');
      setHudHint(hitOk ? 'Sign-In triggered from HUD' : 'Login fields filled from HUD');
    });
    const triggerHudOtpFill = () => {
      const code = String(hudRefs.otpInput?.value || latestOtpCodeDisplay || '').replace(/\\D/g, '').trim();
      if (!code || code.length < 4) {
        flashHud('ENTER OTP');
        setHudHint(uiLang === 'bn' ? 'আগে OTP কোড লিখুন' : 'Enter OTP code first');
        return;
      }
      latestOtpCodeDisplay = code;
      const ok = fillOtpInDocument(code, true, true);
      flashHud(ok ? 'OTP FILLED' : 'NO OTP BOX');
      if (ok && hudRefs.otpInput) hudRefs.otpInput.value = '';
    };
    shadow.getElementById('hudQuickOtpFill')?.addEventListener('click', triggerHudOtpFill);
    shadow.getElementById('hudOtpInput')?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        triggerHudOtpFill();
      }
    });

    shadow.getElementById('hudSrvBookBtn')?.addEventListener('click', async () => {
      const prof = (await ensureActiveProfileLoaded()) || activeProfile;
      autoAdvanceSteps = true;
      if (prof && isAppointmentDatePage()) {
        huntAndBookAvailableSlot(prof);
      } else {
        runAutoAssistPass(true).catch(() => {});
      }
      flashHud('BOOKING...');
    });
    shadow.getElementById('hudSrvDismissBtn')?.addEventListener('click', () => {
      const dates = Array.isArray(hudServerStatus?.availableDates) ? hudServerStatus.availableDates : [];
      const slotCount = Number(hudServerStatus?.openSlotCount || 0);
      hudServerBannerDismissedKey = \`\${dates.join(',')}|s:\${slotCount}\`;
      syncHudServerOpenBanner();
    });

    hudRefs.dbgSteps.forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-dbg-step');
        if (key) {
          hudSelectedDebugStep = key;
          syncHudStepDebugger();
        }
      });
    });
    shadow.getElementById('hudDbgRetry')?.addEventListener('click', () => {
      stepRetryCounts[hudSelectedDebugStep] = 0;
      delete stepStuckNotified[hudSelectedDebugStep];
      lastConfirmModalAt = 0;
      lastConfirmDetailsClickAt = 0;
      lastAdvanceAt = 0;
      lastAdvanceSig = '';
      reportStepDebug(hudSelectedDebugStep, 'running', 'Retrying step from HUD...', 'HUD থেকে ধাপটি আবার চেষ্টা হচ্ছে...', 0);
      flashHud('RETRYING');
      runAutoAssistPass(true).catch(() => {});
    });
    shadow.getElementById('hudDbgMap')?.addEventListener('click', () => {
      startSelectorPicker(hudSelectedDebugStep);
      flashHud('PICK BTN');
    });
    shadow.getElementById('hudDbgReset')?.addEventListener('click', () => {
      if (customSelectorMap && customSelectorMap[hudSelectedDebugStep]) {
        delete customSelectorMap[hudSelectedDebugStep];
      }
      safeSendMessage({ type: 'RESET_CUSTOM_SELECTOR', stepKey: hudSelectedDebugStep });
      flashHud('RESET OK');
      syncHudStepDebugger();
    });

    updateHud();
  }

  let lastInstantDateSniperAt = 0;
  function fireInstantDateSniper() {
    if (!contextAlive || !appEnabled || !activeProfile) return;
    const now = Date.now();
    // Non-starving throttle: fires immediately on burst mutations without debounce reset delays
    if (now - lastInstantDateSniperAt < 14) return;
    lastInstantDateSniperAt = now;
    try {
      warmPaymentGatewayConnections();
      if (scanAndNotifyPaymentLink(activeProfile)) return;
      if (handleDatePageConfirmModal(activeProfile)) return;
      huntAndBookAvailableSlot(activeProfile);
    } catch (_e) {}
  }

  function scheduleAutoPass() {
    if (!contextAlive || !appEnabled) return;
    const onDatePage = isAppointmentDatePage();
    // Never drop mutations on a live date page while Express Slot-Lock is active (even in background tabs)
    if (document.hidden && currentState !== 'running' && !(onDatePage && slotLockConfig?.enabled !== false)) {
      return;
    }
    if (onDatePage) {
      fireInstantDateSniper();
      if (mutationDebounceTimer) return;
      mutationDebounceTimer = setTimeout(() => {
        mutationDebounceTimer = null;
        runAutoAssistPass(false).catch(() => {});
      }, 24);
      return;
    }
    if (mutationDebounceTimer) clearTimeout(mutationDebounceTimer);
    const delayMs = turboMode
      ? (currentState === 'running' ? 70 : 150)
      : (currentState === 'running' ? 170 : 420);
    mutationDebounceTimer = setTimeout(() => {
      mutationDebounceTimer = null;
      runAutoAssistPass(false).catch(() => {});
    }, delayMs);
  }

  observer = new MutationObserver((mutations) => {
    if (!contextAlive || !appEnabled) return;
    // Ignore mutations coming exclusively from our own Floating HUD or 1-Click Login Bar
    if (
      mutations.length > 0 &&
      mutations.every(
        (m) =>
          (hudHost && (m.target === hudHost || hudHost.contains(m.target))) ||
          (loginBarHost && (m.target === loginBarHost || loginBarHost.contains(m.target)))
      )
    ) {
      return;
    }
    if (pendingOtp && Date.now() < pendingOtpExpiresAt) {
      if (fillOtpInDocument(pendingOtp, true, pendingOtpForceManual)) {
        pendingOtp = null;
        pendingOtpForceManual = false;
        return;
      }
    }
    const onDateNow = isAppointmentDatePage();
    // Instant no-slot error mutation capture on /appointment/time-slot so repeated identical error toasts trigger instant date rotation!
    if (onDateNow && activeHuntedDateIso) {
      for (const m of mutations) {
        if (!m.addedNodes || m.addedNodes.length === 0) continue;
        for (const node of m.addedNodes) {
          if (!node || (hudHost && hudHost.contains(node)) || (loginBarHost && loginBarHost.contains(node))) continue;
          const t = String(node.innerText || node.textContent || '').replace(/\\s+/g, ' ').trim();
          if (t && t.length <= 240 && NO_SLOT_ERROR_REGEX.test(t)) {
            lastNoSlotMutationAt = Date.now();
            lastNoSlotMutationText = t.slice(0, 140);
            break;
          }
        }
      }
    }
    // Zero-delay sniper when a date button or Continue Booking button flips from disabled -> enabled or mounts fresh
    if (onDateNow && activeProfile && (currentState === 'running' || slotLockConfig?.enabled !== false)) {
      fireInstantDateSniper();
    }
    scheduleAutoPass();
  });
  observer.observe(document.body || document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['disabled', 'aria-disabled', 'data-disabled'],
  });

  if (isContextValid()) {
    try {
      chrome.storage?.onChanged?.addListener((changes, areaName) => {
        if (!contextAlive || areaName !== 'local') return;
        if (changes.activeProfile?.newValue && !isDemoAccountProfile(changes.activeProfile.newValue)) {
          const nextProf = changes.activeProfile.newValue;
          if (nextProf.id !== activeProfile?.id || nextProf.portalPassword !== activeProfile?.portalPassword) {
            lastAutoFilledLoginSig = '';
          }
          if (nextProf.id !== activeProfile?.id) {
            attachedPdfKeys.clear();
            resetDateHunterState(true);
          }
          activeProfile = nextProf;
          upsertCachedProfile(nextProf);
          updateHud();
          if (isSignInScreen()) {
            renderInlineLoginAccountBar();
            autoFillLoginFieldsOnLoad(nextProf);
          }
          scheduleAutoPass();
        }
        if (changes.activeProfilePdfs?.newValue) {
          cachedProfilePdfs = changes.activeProfilePdfs.newValue;
          attachedPdfKeys.clear();
          webfileRetryCount = 0;
          runAutoAssistPass(true).catch(() => {});
        }
        if (changes.profilePdfsMap?.newValue && typeof changes.profilePdfsMap.newValue === 'object') {
          cachedProfilePdfsMap = changes.profilePdfsMap.newValue;
          attachedPdfKeys.clear();
          webfileRetryCount = 0;
          runAutoAssistPass(true).catch(() => {});
        }
        if (Array.isArray(changes.savedProfiles?.newValue)) {
          cachedProfiles = changes.savedProfiles.newValue.filter((p) => !isDemoAccountProfile(p));
          if (activeProfile?.id) {
            const match = cachedProfiles.find((p) => p && p.id === activeProfile.id);
            if (match) {
              if (match.portalPassword !== activeProfile.portalPassword) lastAutoFilledLoginSig = '';
              activeProfile = match;
            }
          } else if (cachedProfiles.length > 0) {
            activeProfile = cachedProfiles[0];
          }
          updateHud();
          if (isSignInScreen()) {
            renderInlineLoginAccountBar();
            if (activeProfile) autoFillLoginFieldsOnLoad(activeProfile);
          }
        } else if (Array.isArray(changes.profiles?.newValue)) {
          cachedProfiles = changes.profiles.newValue.filter((p) => !isDemoAccountProfile(p));
          if (activeProfile?.id) {
            const match = cachedProfiles.find((p) => p && p.id === activeProfile.id);
            if (match) {
              if (match.portalPassword !== activeProfile.portalPassword) lastAutoFilledLoginSig = '';
              activeProfile = match;
            }
          } else if (cachedProfiles.length > 0) {
            activeProfile = cachedProfiles[0];
          }
          updateHud();
          if (isSignInScreen()) {
            renderInlineLoginAccountBar();
            if (activeProfile) autoFillLoginFieldsOnLoad(activeProfile);
          }
        }
        if (changes.uiLang?.newValue === 'en' || changes.uiLang?.newValue === 'bn') {
          uiLang = changes.uiLang.newValue;
          if (isSignInScreen()) renderInlineLoginAccountBar();
        }
        if (changes.turboMode) {
          turboMode = Boolean(changes.turboMode.newValue);
          if (appEnabled && currentState === 'running') startLoop();
          updateHud();
        }
        if (changes.antiBlockStaggerMs) {
          antiBlockStaggerMs = Math.max(0, Math.min(3000, Number(changes.antiBlockStaggerMs.newValue) || 0));
          if (appEnabled && currentState === 'running') startLoop();
        }
        if (changes.slotLockConfig?.newValue && typeof changes.slotLockConfig.newValue === 'object') {
          slotLockConfig = { ...slotLockConfig, ...changes.slotLockConfig.newValue };
        }
        if (changes.slotLockClaims?.newValue && typeof changes.slotLockClaims.newValue === 'object') {
          slotLockClaimsCache = changes.slotLockClaims.newValue;
        }
        if (changes.liveDateServerStatus?.newValue && typeof changes.liveDateServerStatus.newValue === 'object') {
          hudServerStatus = changes.liveDateServerStatus.newValue;
          syncHudServerOpenBanner();
        }
        if (changes.liveStepDebug?.newValue && typeof changes.liveStepDebug.newValue === 'object') {
          hudLiveStepDebug = changes.liveStepDebug.newValue;
          if (hudLiveStepDebug.stepKey) {
            hudSelectedDebugStep = String(hudLiveStepDebug.stepKey);
          }
          syncHudStepDebugger();
        }
        if (changes.customSelectorMap?.newValue && typeof changes.customSelectorMap.newValue === 'object') {
          customSelectorMap = changes.customSelectorMap.newValue;
          syncHudStepDebugger();
        }
        if (changes.pairingCode?.newValue) {
          activePairingCode = String(changes.pairingCode.newValue);
        }
        if (changes.soundEnabled) {
          masterSoundEnabled = changes.soundEnabled.newValue !== false;
          captchaSoundMuted = !masterSoundEnabled;
          updateHud();
        }
        if (typeof changes.soundVolume?.newValue === 'number') {
          masterSoundVolume = Math.max(0, Math.min(1, Number(changes.soundVolume.newValue)));
        }
        if (changes.lastReceivedOtp?.newValue?.otpCode) {
          const rec = changes.lastReceivedOtp.newValue;
          if (!isOtpPayloadForActiveProfile(rec)) {
            return;
          }
          if (rec.consumed) {
            latestOtpCodeDisplay = '';
            updateHud();
            return;
          }
          const ageMs = Date.now() - Number(rec.receivedAt || 0);
          if (ageMs > 2 * 60 * 1000) return;

          // Fresh incoming OTP clears previous dismissal if an OTP box is visible
          if (findOtpInputs()) {
            otpBarDismissed = false;
            otpBarSuppressedUntil = 0;
          }
          latestOtpCodeDisplay = String(rec.otpCode).trim();
          updateHud();

          // When dispatched via direct EXT_FILL_OTP message, skip duplicate storage-listener auto-fill
          if (rec.skipAutoListener) return;

          const forceManual = Boolean(rec.forceManual);
          if (!forceManual && activeProfile && activeProfile.autoFillOtp === false) {
            return;
          }
          const recId = rec.id || \`\${rec.otpCode}-\${rec.receivedAt || 0}\`;
          if (recId !== lastUsedOtpId) {
            pendingOtp = String(rec.otpCode).trim();
            pendingOtpExpiresAt = Date.now() + 120000;
            pendingOtpForceManual = forceManual;
            if (fillOtpInDocument(pendingOtp, true, forceManual)) {
              lastUsedOtpId = recId;
              pendingOtp = null;
              pendingOtpForceManual = false;
            }
          }
        }
      });
    } catch (_e) {}

    // Strict Profile Phone Guard + Manual OTP Submit Detection on IVAC Pages
    if (isIvacSite) {
      document.addEventListener(
        'click',
        (ev) => {
          if (!contextAlive) return;
          const btn = ev.target && ev.target.closest
            ? ev.target.closest('button, input[type="submit"], [role="button"]')
            : null;
          if (!btn || btn.closest('#slot-master-pro-hud') || btn.closest('#slot-master-pro-login-bar') || btn.closest('#smp-phone-guard-toast')) return;
          const label = String(btn.innerText || btn.textContent || btn.value || '').toLowerCase();

          // Block sending OTP if user typed a different mobile number than the active profile's primary mobile number!
          if (
            appEnabled &&
            activeProfile &&
            (isSignInScreen() || /send\\s*otp|get\\s*otp|request\\s*otp|resend\\s*otp|sign\\s*in|log\\s*in/.test(label)) &&
            /send\\s*otp|get\\s*otp|request\\s*otp|resend\\s*otp|sign\\s*in|log\\s*in|continue|submit/.test(label)
          ) {
            const phoneCheck = verifyPagePhoneMatchesActiveProfile(activeProfile, true);
            if (!phoneCheck.ok) {
              ev.preventDefault();
              ev.stopPropagation();
              ev.stopImmediatePropagation();
              return;
            }
          }

          if (!findOtpInputs()) return;
          if (label.includes('resend') || label.includes('রিসেন্ড')) {
            otpBarDismissed = false;
            otpBarSuppressedUntil = 0;
            lastSubmittedOtp = '';
            return;
          }
          if (
            !hasEmptyOtpField() &&
            /verify|submit|confirm|sign\\s*in|log\\s*in|continue|proceed/.test(label)
          ) {
            setTimeout(() => clearOtpUiAfterSubmit('manual_page_submit'), 250);
          }
        },
        true
      );
      document.addEventListener(
        'submit',
        (ev) => {
          if (!contextAlive || !appEnabled || !activeProfile) return;
          if (isSignInScreen()) {
            const phoneCheck = verifyPagePhoneMatchesActiveProfile(activeProfile, true);
            if (!phoneCheck.ok) {
              ev.preventDefault();
              ev.stopPropagation();
              ev.stopImmediatePropagation();
            }
          }
        },
        true
      );
      document.addEventListener(
        'keydown',
        (ev) => {
          if (!contextAlive || ev.key !== 'Enter') return;
          const found = findOtpInputs();
          if (!found) return;
          if (found.inputs.includes(ev.target) && !hasEmptyOtpField()) {
            setTimeout(() => clearOtpUiAfterSubmit('manual_page_submit'), 250);
          }
        },
        true
      );
    }

    try {
      chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
        if (!msg || !msg.type) return false;
        const reply = (payload) => {
          try { sendResponse(payload); } catch (_e) {}
        };

        if (msg.type === 'WATCHDOG_PING') {
          reply({ ok: true, ts: Date.now(), url: location.href });
          return false;
        }

        if (msg.type === 'EXT_FILL_OTP' && msg.otp) {
          if (!isOtpPayloadForActiveProfile(msg)) {
            lastBlockedOtpNotice = { at: Date.now(), text: 'Blocked Mismatch' };
            updateHud();
            reply({ ok: false, filled: false, skipped: 'profile_mismatch' });
            return false;
          }
          const forceManual = Boolean(msg.forceManual);
          pendingOtp = String(msg.otp).trim();
          pendingOtpExpiresAt = Date.now() + 120000;
          pendingOtpForceManual = forceManual;
          latestOtpCodeDisplay = pendingOtp;
          otpBarDismissed = false;
          otpBarSuppressedUntil = 0;
          updateHud();
          const filled = fillOtpInDocument(pendingOtp, msg.autoSubmit !== false, forceManual);
          if (filled) {
            pendingOtp = null;
            pendingOtpForceManual = false;
          }
          reply({ ok: true, filled });
          return false;
        }

        if (msg.type === 'EXT_RESEND_OTP') {
          if (msg.profile) activeProfile = msg.profile;
          const res = executeResendOtpOnPage();
          reply(res);
          return false;
        }

        if (msg.type === 'EXT_FILL_PROFILE' && msg.profile) {
          activeProfile = msg.profile;
          let res;
          if (msg.overwriteLogin || isSignInScreen()) {
            res = fillLoginCredentialsNow(msg.profile, true);
          } else {
            res = fillProfileFields(msg.profile);
          }
          updateHud();
          reply({
            ok: true,
            filledCount: res.filled,
            missingPassword: res.missingPassword,
            phoneFilled: Boolean(res.phoneFilled),
            passwordFilled: Boolean(res.passwordFilled),
          });
          return false;
        }

        if (msg.type === 'EXT_HIT_SIGNIN' && msg.profile) {
          const res = executeManualSignInHit(msg.profile);
          reply(res);
          return false;
        }

        if (msg.type === 'EXT_ATTACH_PDF' && msg.base64) {
          const res = attachPdfToFileInput(msg.slotIndex, msg.fileName, msg.base64);
          if (res.ok) flashHud('PDF OK');
          reply(res);
          return false;
        }

        if (msg.type === 'EXT_PROFILE_UPDATED' && msg.profile && !isDemoAccountProfile(msg.profile)) {
          const nextProf = msg.profile;
          if (nextProf.id !== activeProfile?.id || nextProf.portalPassword !== activeProfile?.portalPassword) {
            lastAutoFilledLoginSig = '';
          }
          if (nextProf.id !== activeProfile?.id) {
            attachedPdfKeys.clear();
            webfileRetryCount = 0;
            consecutiveEmptyDateCycles = 0;
            identityMismatchOverrideSig = '';
            activeIdentityMismatchState = null;
            exhaustedDates.clear();
          }
          activeProfile = nextProf;
          upsertCachedProfile(nextProf);
          updateHud();
          if (isSignInScreen()) {
            renderInlineLoginAccountBar();
            autoFillLoginFieldsOnLoad(nextProf);
          }
          runAutoAssistPass(true).catch(() => {});
          reply({ ok: true });
          return false;
        }

        if (msg.type === 'EXT_PDFS_UPDATED' && msg.activeProfilePdfs) {
          cachedProfilePdfs = msg.activeProfilePdfs;
          if (msg.activeProfilePdfs.profileId) {
            cachedProfilePdfsMap[msg.activeProfilePdfs.profileId] = msg.activeProfilePdfs;
          }
          attachedPdfKeys.clear();
          pdfUploadItemStates.clear();
          webfileRetryCount = 0;
          if (msg.forceConfirmContinue || msg.autoUploadQueue) {
            lastConfirmModalAt = 0;
            handleIvacConfirmContinueModal(true);
          }
          runAutoAssistPass(true).catch(() => {});
          reply({ ok: true });
          return false;
        }

        if (msg.type === 'EXT_SETTINGS_UPDATED') {
          autoFillOnLoad = msg.autoFillOnLoad !== false;
          if (typeof msg.autoAdvanceSteps === 'boolean') autoAdvanceSteps = msg.autoAdvanceSteps;
          showFloatingHud = msg.showFloatingHud !== false;
          updateHud();
          reply({ ok: true });
          return false;
        }

        if (msg.type === 'EXT_LIVE_RULES_UPDATED' && msg.rules) {
          liveAutomationRules = msg.rules;
          scheduleAutoPass();
          reply({ ok: true });
          return false;
        }

        if (msg.type === 'EXT_CUSTOM_SELECTORS_UPDATED') {
          customSelectorMap = msg.selectors && typeof msg.selectors === 'object' ? msg.selectors : {};
          scheduleAutoPass();
          reply({ ok: true });
          return false;
        }

        if (msg.type === 'EXT_START_SELECTOR_PICKER' && msg.stepKey) {
          startSelectorPicker(String(msg.stepKey));
          reply({ ok: true });
          return false;
        }

        if (msg.type === 'EXT_RETRY_CURRENT_STEP') {
          const sk = String(msg.stepKey || '');
          if (sk) {
            stepRetryCounts[sk] = 0;
            delete stepStuckNotified[sk];
          } else {
            stepRetryCounts = {};
            stepStuckNotified = {};
          }
          lastConfirmModalAt = 0;
          lastConfirmDetailsClickAt = 0;
          lastAdvanceAt = 0;
          lastAdvanceSig = '';
          lastAdaptiveFallbackAt = 0;
          lastUnknownModalHealAt = 0;
          autoSignInAttemptedAt = 0;
          reportStepDebug(sk || 'confirm_modal', 'running', 'Retrying step now...', 'ধাপটি আবার চেষ্টা করা হচ্ছে...', 0);
          runAutoAssistPass(true).catch(() => {});
          reply({ ok: true });
          return false;
        }

        if (msg.type === 'EXT_HUNT_DATE_NOW') {
          if (!appEnabled) {
            reply({ ok: false, reason: 'powered_off' });
            return false;
          }
          const targetId = String(msg.profileId || '');
          const isMatchedProfile = !targetId || !activeProfile?.id || activeProfile.id === targetId;
          if (!isMatchedProfile && !isAppointmentDatePage()) {
            reply({ ok: false, reason: 'profile_mismatch' });
            return false;
          }
          if (msg.forceBook !== false) {
            autoAdvanceSteps = true;
          }
          const nowMs = Date.now();
          lastDateHuntStepAt = 0;
          lastAutoPassAt = 0;
          const onDate = isAppointmentDatePage();
          let huntRes = null;
          if (onDate) {
            warmPaymentGatewayConnections();
            if (!hasUnsolvedCaptcha() && activeDateContinueClickedAt > 0 && nowMs - activeDateContinueClickedAt >= 220) {
              activeDateContinueClickedAt = 0;
            }
            const prof = activeProfile || null;
            if (prof) {
              if (!scanAndNotifyPaymentLink(prof) && !handleDatePageConfirmModal(prof)) {
                huntRes = huntAndBookAvailableSlot(prof);
              } else {
                huntRes = { handled: true, date: activeHuntedDateIso || '' };
              }
            }
            for (const ms of [40, 105]) {
              setTimeout(() => {
                if (contextAlive && appEnabled && isAppointmentDatePage()) {
                  if (prof) {
                    scanAndNotifyPaymentLink(prof);
                    handleDatePageConfirmModal(prof);
                  }
                  runAutoAssistPass(true).catch(() => {});
                }
              }, ms);
            }
          } else {
            runAutoAssistPass(true).catch(() => {});
          }
          reply({ ok: true, onDate, handled: Boolean(huntRes?.handled), date: huntRes?.date || '' });
          return false;
        }

        if (msg.type === 'EXT_SCAN_DATE_SERVER') {
          const status = scanLiveDateServerStatus();
          reply({ ok: true, status });
          return false;
        }

        if (msg.type === 'EXT_STATE_CHANGED') {
          if (typeof msg.appEnabled === 'boolean') appEnabled = msg.appEnabled;
          currentState = msg.state || 'idle';
          if (msg.profile) activeProfile = msg.profile;
          if (appEnabled && currentState === 'running') {
            autoAdvanceSteps = true;
            autoFillOnLoad = true;
            autoSignInAttemptedAt = 0;
            autoSignInClickCount = 0;
            lastConfirmModalAt = 0;
            lastConfirmDetailsClickAt = 0;
            lastAdvanceAt = 0;
            lastAdvanceSig = '';
            lastAdaptiveFallbackAt = 0;
            lastAdaptiveFallbackSig = '';
            lastUnknownModalHealAt = 0;
            startLoop();
            if (activeProfile && msg.forceAutoSignIn && isSignInScreen()) {
              executeAutoSignInOnStart(activeProfile, true);
            } else {
              runAutoAssistPass(true).catch(() => {});
            }
          } else {
            stopLoop();
          }
          updateHud();
          reply({ ok: true });
          return false;
        }

        return false;
      });
    } catch (_e) {
      teardownDeadContext();
    }
  }

  window.addEventListener('message', (event) => {
    if (!contextAlive) return;
    if (event.source !== window || !event.data || event.data.source !== 'IVAC_PRO_EXT') return;
    const { action, payload } = event.data;
    if (action === 'FILL_OTP' && payload?.otp) {
      pendingOtp = String(payload.otp).trim();
      pendingOtpExpiresAt = Date.now() + 120000;
      pendingOtpForceManual = Boolean(payload.forceManual);
      if (fillOtpInDocument(pendingOtp, true, pendingOtpForceManual)) {
        pendingOtp = null;
        pendingOtpForceManual = false;
      }
    }
    if (action === 'RETRY_UPLOAD') {
      const fileInput = document.querySelector('input[type="file"][accept*="pdf" i], input[type="file"]');
      if (fileInput) fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });

  (async () => {
    const store = await safeStorageGet([
      'appEnabled',
      'ivacState',
      'activeProfile',
      'activeProfilePdfs',
      'profilePdfsMap',
      'savedProfiles',
      'profiles',
      'uiLang',
      'pairingCode',
      'showFloatingHud',
      'autoFillOnLoad',
      'autoAdvanceSteps',
      'turboMode',
      'antiBlockStaggerMs',
      'slotLockConfig',
      'slotLockClaims',
      'lastReceivedOtp',
      'liveAutomationRules',
      'customSelectorMap',
      'liveDateServerStatus',
      'liveStepDebug',
      'soundEnabled',
      'soundVolume',
    ]);
    if (!store) return;
    if (store.customSelectorMap && typeof store.customSelectorMap === 'object') {
      customSelectorMap = store.customSelectorMap;
    }
    if (store.liveDateServerStatus && typeof store.liveDateServerStatus === 'object') {
      hudServerStatus = store.liveDateServerStatus;
      const dCount = Array.isArray(hudServerStatus.availableDates) ? hudServerStatus.availableDates.length : 0;
      const sCount = Number(hudServerStatus.openSlotCount || 0);
      hudLastServerOpenState = Boolean(hudServerStatus.serverOpen && (dCount > 0 || sCount > 0));
    }
    if (store.liveStepDebug && typeof store.liveStepDebug === 'object') {
      hudLiveStepDebug = store.liveStepDebug;
      if (hudLiveStepDebug.stepKey) hudSelectedDebugStep = String(hudLiveStepDebug.stepKey);
    }
    if (store.uiLang === 'en' || store.uiLang === 'bn') uiLang = store.uiLang;
    appEnabled = store.appEnabled !== false;
    currentState = store.ivacState || 'idle';
    cachedProfiles = extractProfilesList(store);
    activeProfile =
      store.activeProfile && !isDemoAccountProfile(store.activeProfile)
        ? store.activeProfile
        : cachedProfiles[0] || null;
    cachedProfilePdfs = store.activeProfilePdfs || null;
    cachedProfilePdfsMap = store.profilePdfsMap && typeof store.profilePdfsMap === 'object' ? store.profilePdfsMap : {};
    activePairingCode = String(store.pairingCode || activeProfile?.androidPairingCode || '');
    showFloatingHud = store.showFloatingHud !== false;
    autoFillOnLoad = store.autoFillOnLoad !== false;
    autoAdvanceSteps = store.autoAdvanceSteps !== false;
    turboMode = Boolean(store.turboMode);
    if (typeof store.antiBlockStaggerMs === 'number') {
      antiBlockStaggerMs = Math.max(0, Math.min(3000, Number(store.antiBlockStaggerMs) || 0));
    }
    if (store.slotLockConfig && typeof store.slotLockConfig === 'object') {
      slotLockConfig = { ...slotLockConfig, ...store.slotLockConfig };
    }
    if (store.slotLockClaims && typeof store.slotLockClaims === 'object') {
      slotLockClaimsCache = store.slotLockClaims;
    }
    masterSoundEnabled = store.soundEnabled !== false;
    captchaSoundMuted = !masterSoundEnabled;
    masterSoundVolume =
      typeof store.soundVolume === 'number'
        ? Math.max(0, Math.min(1, Number(store.soundVolume)))
        : 0.8;
    if (store.liveAutomationRules && typeof store.liveAutomationRules === 'object') {
      liveAutomationRules = store.liveAutomationRules;
    }
    if (
      store.lastReceivedOtp?.otpCode &&
      !store.lastReceivedOtp.consumed &&
      Date.now() - Number(store.lastReceivedOtp.receivedAt || 0) < 2 * 60 * 1000 &&
      findOtpInputs()
    ) {
      latestOtpCodeDisplay = String(store.lastReceivedOtp.otpCode).trim();
    } else {
      latestOtpCodeDisplay = '';
    }

    mountFloatingHud();
    syncDynamicTabTitle();
    if (isPaymentGatewaySite || computeCurrentTabStage() === 'payment') {
      mountPaymentCheckoutHud();
    }
    if (isIvacSite) {
      setTimeout(() => {
        pushLiveDateServerReport(true);
        pushLiveOtpTimerState(true);
      }, 450);
      if (isTopFrame) {
        let otpTickParity = 0;
        otpTimerWatcher = setInterval(() => {
          if (!contextAlive || !isContextValid() || document.hidden) return;
          otpTickParity = (otpTickParity + 1) % 2;
          // Scan every 1s only while an OTP countdown is active; otherwise scan every 2s to save CPU
          if (latestOtpTimerState?.active || otpTickParity === 0) {
            pushLiveOtpTimerState(false);
          }
        }, 1000);
      }
    }
    if (!activeProfile) {
      await ensureActiveProfileLoaded();
    }

    if (appEnabled) {
      setTimeout(() => runAutoAssistPass(true).catch(() => {}), 250);
      autoFlowActive = true;
      const scheduleAutoFlow = () => {
        if (!autoFlowActive || !contextAlive || !appEnabled) return;
        const delayMs = document.hidden ? 3500 : currentState === 'running' ? 3000 : 1500;
        if (autoFlowTimer) clearTimeout(autoFlowTimer);
        autoFlowTimer = setTimeout(() => {
          if (!autoFlowActive || !contextAlive || !appEnabled) return;
          if (document.hidden || currentState === 'running' || autoFlowInFlight) {
            scheduleAutoFlow();
            return;
          }
          autoFlowInFlight = true;
          runAutoAssistPass(false)
            .catch(() => {})
            .finally(() => {
              autoFlowInFlight = false;
              scheduleAutoFlow();
            });
        }, delayMs);
      };
      scheduleAutoFlow();
    }

    if (appEnabled && currentState === 'running') {
      startLoop();
    }
  })().catch(() => {});
})();
`;
}

export function getExtensionReadmeMd(): string {
  return `# ${EXT_BRAND} (Chrome Extension — Manifest V3)

## Browser Installation
1. Unzip this archive to a permanent folder on your computer.
2. Open \`chrome://extensions\` (or \`edge://extensions\`, \`brave://extensions\`).
3. Turn ON **Developer mode**.
4. Click **Load unpacked** and select the extracted folder (containing \`manifest.json\`).
5. Pin **${EXT_BRAND}** to your toolbar and reload \`payment.ivacbd.com\`.
6. Tip: You can open the extension from the toolbar icon, Chrome Side Panel, or Extension Options (full tab).

## Developer Details
- **Name:** মোঃ মনিরুজ্জামান রাসেল
- **Email:** 017rasel@gmail.com
- **WhatsApp:** 01740610375 (০১৭৪০৬১০৩৭৫)
`;
}

export async function exportAndroidKotlinZip(
  pairingCode: string,
  serverBaseUrl?: string
): Promise<void> {
  const zip = new JSZip();
  const {relayOrigin} = resolvePublicRelayOrigin(serverBaseUrl);
  const baseUrl = relayOrigin;
  const pushEndpoint = `${baseUrl}/api/otp/push`;
  const healthEndpoint = `${baseUrl}/api/otp/health`;

  const launcherIcon = await fetchImageBlob('/pwa-192x192.png', true);
  if (launcherIcon) {
    zip.file('app/src/main/res/mipmap-xxxhdpi/ic_launcher.png', launcherIcon);
    zip.file('app/src/main/res/mipmap-xxhdpi/ic_launcher.png', launcherIcon);
    zip.file('app/src/main/res/mipmap-xhdpi/ic_launcher.png', launcherIcon);
  }

  zip.file(
    'README.md',
    `# Slot Master OTP Bridge — Android App (Kotlin / Gradle)

Complete Android Studio project built to forward **IVAC** and **Mobile Banking (bKash / Nagad / Rocket / Upay)** OTP codes directly from your Android phone to **${EXT_BRAND}** (both the Web App and Chrome Extension).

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
        versionName = "${EXT_VERSION}"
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
            android:text="v${EXT_VERSION} · Auto SMS &amp; Payment OTP Forwarder"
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
