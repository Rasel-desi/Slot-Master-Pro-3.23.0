import express, {type Request, type Response} from 'express';
import path from 'path';
import fs from 'fs';
import os from 'os';
import {fileURLToPath} from 'url';
import crypto from 'crypto';
import vm from 'vm';
import JSZip from 'jszip';
import nodemailer from 'nodemailer';
import {GoogleGenAI, ThinkingLevel, Type} from '@google/genai';
import {IVAC_MISSIONS, PAYMENT_PROVIDERS, VISA_CATEGORIES} from './src/data/ivacCatalog.ts';
import {
  getExtensionBackgroundJs,
  getExtensionContentJs,
  getExtensionReadmeMd,
} from './src/utils/bundleExporter.ts';
import {BUILD_APP_VERSION, formatBrandTitle} from './src/utils/appVersion.ts';

const SERVER_APP_VERSION = BUILD_APP_VERSION;
const SERVER_APP_BRAND = formatBrandTitle(SERVER_APP_VERSION);

function createGeminiClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// ---- In-memory OTP Relay Store (TTL: 3 minutes, zero plaintext disk persistence) ----
interface StoredOtpMessage {
  id: string;
  pairingCode: string;
  sender: string;
  otpCode: string;
  kind: 'login' | 'payment';
  simPhone?: string;
  preview: string;
  receivedAt: number; // epoch ms
  consumed: boolean;
  source?: 'push' | 'webhook';
}

interface DeviceHeartbeatRecord {
  pairingCode: string;
  deviceName: string;
  simPhone: string;
  batteryLevel: number | null;
  lastSeenMs: number;
}

const OTP_TTL_MS = 3 * 60 * 1000;
const HEARTBEAT_ONLINE_WINDOW_MS = 45 * 1000;
const HEARTBEAT_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_MESSAGES_PER_CODE = 15;
const otpStore = new Map<string, StoredOtpMessage[]>();
const deviceHeartbeats = new Map<string, DeviceHeartbeatRecord>();

function upsertDeviceHeartbeat(
  pairingCode: string,
  opts?: {deviceName?: string; simPhone?: string; batteryLevel?: number | null}
): DeviceHeartbeatRecord {
  const existing = deviceHeartbeats.get(pairingCode);
  const cleanSim = (opts?.simPhone ?? existing?.simPhone ?? '').replace(/[^\d+]/g, '').slice(0, 20);
  const cleanName = (opts?.deviceName ?? existing?.deviceName ?? '').trim().slice(0, 60);
  const bat =
    typeof opts?.batteryLevel === 'number' && Number.isFinite(opts.batteryLevel)
      ? Math.max(0, Math.min(100, Math.round(opts.batteryLevel)))
      : existing?.batteryLevel ?? null;
  const next: DeviceHeartbeatRecord = {
    pairingCode,
    deviceName: cleanName || 'Android Phone',
    simPhone: cleanSim,
    batteryLevel: bat,
    lastSeenMs: Date.now(),
  };
  deviceHeartbeats.set(pairingCode, next);
  return next;
}

// Simple per-IP rate limiter for OTP push endpoint (max 30 requests / min)
const rateLimits = new Map<string, {count: number; resetAt: number}>();
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_REQUESTS = 30;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimits.get(ip);
  if (!entry || now > entry.resetAt) {
    rateLimits.set(ip, {count: 1, resetAt: now + RATE_WINDOW_MS});
    return true;
  }
  if (entry.count >= RATE_MAX_REQUESTS) {
    return false;
  }
  entry.count += 1;
  return true;
}

function normalizePairingCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.length < 4 || cleaned.length > 12) return null;
  return cleaned.length === 6 ? `${cleaned.slice(0, 3)}-${cleaned.slice(3)}` : cleaned;
}

function bengaliToEnglishDigits(input: string): string {
  const bnDigits = '০১২৩৪৫৬৭৮৯';
  return input.replace(/[০-৯]/g, (d) => String(bnDigits.indexOf(d)));
}

function extractOtp(
  sender: string,
  message: string,
  explicitOtp?: string
): {otpCode: string; kind: 'login' | 'payment'} | null {
  const lower = `${sender} ${message}`.toLowerCase();
  const isPayment =
    lower.includes('bkash') ||
    lower.includes('nagad') ||
    lower.includes('rocket') ||
    lower.includes('upay') ||
    lower.includes('payment') ||
    lower.includes('card') ||
    lower.includes('বিকাশ') ||
    lower.includes('নগদ') ||
    lower.includes('রকেট');

  const kind: 'login' | 'payment' = isPayment ? 'payment' : 'login';

  if (explicitOtp) {
    const cleanExplicit = bengaliToEnglishDigits(String(explicitOtp)).trim();
    const explicitMatch = cleanExplicit.match(/\b(\d{4,8})\b/) || cleanExplicit.match(/(\d{4,8})/);
    if (explicitMatch) {
      return {otpCode: explicitMatch[1], kind};
    }
  }

  const normalized = bengaliToEnglishDigits(String(message || ''));
  if (!normalized.trim()) return null;

  // 1. Highest priority: digits directly adjacent to OTP / verification / code / pin keywords
  const afterKw = normalized.match(
    /(?:otp|one[- ]?time\s*(?:password|passcode|code)|verification\s*code|verify\s*code|security\s*code|passcode|login\s*code|sms\s*code|code|pin|ওটিপি|কোড|পিন)[^\d]{0,24}(\d{4,8})(?!\d)/i
  );
  if (afterKw) {
    return {otpCode: afterKw[1], kind};
  }
  const beforeKw = normalized.match(
    /(?<!\d)(\d{4,8})\b[^\d]{0,24}(?:is\s+your|your\s+ivac|otp|verification|passcode|security\s*code|ওটিপি|কোড|পিন)/i
  );
  if (beforeKw) {
    return {otpCode: beforeKw[1], kind};
  }

  // 2. Strip dates, timestamps, phone numbers, currency amounts, and calendar years so they aren't mistaken for OTP
  const stripped = normalized
    .replace(/\b\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ')
    .replace(/(?:\+?880|01)\d{8,11}\b/g, ' ')
    .replace(/\b(?:bdt|tk|taka)\.?\s*\d+(?:\.\d+)?/gi, ' ')
    .replace(/\b20\d{2}\b/g, ' ');

  // Prefer 6-digit OTPs first (standard for IVAC, bKash, Nagad), then 4-8 digit codes
  const sixDigit = stripped.match(/(?<!\d)(\d{6})(?!\d)/);
  if (sixDigit) {
    return {otpCode: sixDigit[1], kind};
  }
  const anyClean = stripped.match(/(?<!\d)(\d{4,8})(?!\d)/);
  if (anyClean) {
    return {otpCode: anyClean[1], kind};
  }

  // 3. Final fallback if the entire SMS was just a 4-8 digit number
  const fallback = normalized.match(/(?<!\d)(\d{4,8})(?!\d)/);
  if (!fallback) return null;

  return {
    otpCode: fallback[1],
    kind,
  };
}

function pruneExpired() {
  const cutoff = Date.now() - OTP_TTL_MS;
  for (const [code, list] of otpStore.entries()) {
    const alive = list.filter((m) => m.receivedAt >= cutoff);
    if (alive.length === 0) {
      otpStore.delete(code);
    } else {
      otpStore.set(code, alive);
    }
  }
}

setInterval(pruneExpired, 30 * 1000).unref();

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  const smallJsonParser = express.json({limit: '32kb'});
  const smallUrlEncodedParser = express.urlencoded({extended: false, limit: '32kb'});
  const smallTextParser = express.text({type: ['text/plain', 'text/html'], limit: '32kb'});
  const tolerantRawOtpParser = express.raw({type: '*/*', limit: '32kb'});
  app.use((req: Request, res: Response, next) => {
    if (
      req.path === '/api/pdf/extract-applicant' ||
      req.path === '/api/extension/build-zip' ||
      req.path === '/api/extension/download-zip' ||
      req.path === '/Slot-Master-Pro-Extension.zip'
    ) {
      next();
      return;
    }
    // Universal SMS Forwarder apps often omit Content-Type or send malformed JSON/multipart/plain text.
    // Parse /api/otp/receive payloads tolerantly so forwarded SMS never fail with HTTP 400 parse errors.
    if (req.path.startsWith('/api/otp/receive') && req.method === 'POST') {
      tolerantRawOtpParser(req, res, (err) => {
        if (err) {
          res.status(400).json({ok: false, error: 'Payload too large or unreadable.'});
          return;
        }
        const rawStr = Buffer.isBuffer(req.body)
          ? req.body.toString('utf8').trim()
          : typeof req.body === 'string'
          ? req.body.trim()
          : '';
        if (!rawStr) {
          req.body = {};
          next();
          return;
        }
        const ct = String(req.headers['content-type'] || '').toLowerCase();
        // 1. Try JSON (also tolerate raw unescaped newlines inside JSON string values from Android forwarders)
        if (ct.includes('json') || rawStr.startsWith('{') || rawStr.startsWith('[')) {
          try {
            req.body = JSON.parse(rawStr);
            next();
            return;
          } catch {
            try {
              const sanitized = rawStr.replace(/\r?\n/g, ' ');
              req.body = JSON.parse(sanitized);
              next();
              return;
            } catch {
              // Fall through to form/plain-text extraction
            }
          }
        }
        // 2. Try application/x-www-form-urlencoded
        if (ct.includes('application/x-www-form-urlencoded') || (/^[^=\s]+=/.test(rawStr) && !rawStr.includes('\n'))) {
          try {
            const params = new URLSearchParams(rawStr);
            const obj: Record<string, string> = {};
            for (const [k, v] of params.entries()) {
              if (k) obj[k] = v;
            }
            if (Object.keys(obj).length > 0) {
              req.body = obj;
              next();
              return;
            }
          } catch {
            // Fall through to plain text
          }
        }
        // 3. Try lightweight multipart/form-data text field extraction
        if (ct.includes('multipart/form-data')) {
          const obj: Record<string, string> = {};
          const partRegex = /name="([^"]+)"\r?\n\r?\n([\s\S]*?)(?:\r?\n--|$)/g;
          let m: RegExpExecArray | null;
          while ((m = partRegex.exec(rawStr)) !== null) {
            if (m[1]) obj[m[1]] = m[2].trim();
          }
          if (Object.keys(obj).length > 0) {
            req.body = obj;
            next();
            return;
          }
        }
        // 4. Plain text fallback
        req.body = rawStr;
        next();
      });
      return;
    }
    const ct = String(req.headers['content-type'] || '').toLowerCase();
    if (ct.includes('application/x-www-form-urlencoded')) {
      smallUrlEncodedParser(req, res, next);
      return;
    }
    if (ct.startsWith('text/')) {
      smallTextParser(req, res, next);
      return;
    }
    smallJsonParser(req, res, next);
  });

  // CORS for Chrome Extension (chrome-extension://*) and paired Android clients across all /api/* routes
  app.use('/api', (req: Request, res: Response, next) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');
    } else {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Pairing-Code, Authorization');
    res.setHeader(
      'Access-Control-Expose-Headers',
      'X-Extension-Build-Id, X-Extension-Manifest-Version, X-Extension-Built-At, Content-Disposition'
    );
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // 1. Health check for Android APK "Test Connection" button
  app.get('/api/otp/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: `${SERVER_APP_BRAND} OTP Relay`,
      timestamp: Date.now(),
    });
  });

  // 2. Push OTP from Android app (SmsOtpReceiver / NotificationListener / Mobile Sender PWA)
  app.post('/api/otp/push', (req: Request, res: Response) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(ip)) {
      res.status(429).json({ok: false, error: 'Too many requests. Please wait a moment.'});
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const pairingCode = normalizePairingCode(body?.pairingCode);
    if (!pairingCode) {
      res.status(400).json({ok: false, error: 'Valid pairing code is required.'});
      return;
    }

    const senderRaw = typeof body?.sender === 'string' ? body.sender.trim().slice(0, 60) : 'Android';
    const messageRaw = typeof body?.message === 'string' ? body.message.trim().slice(0, 500) : '';
    const simPhoneRaw = typeof body?.simPhone === 'string' ? body.simPhone.replace(/[^\d+]/g, '').slice(0, 20) : '';
    const deviceNameRaw = typeof body?.deviceName === 'string' ? body.deviceName.trim().slice(0, 60) : '';
    const explicitOtp =
      typeof body?.otp === 'string' || typeof body?.otp === 'number'
        ? String(body.otp).trim().slice(0, 12)
        : undefined;

    const extracted = extractOtp(senderRaw, messageRaw, explicitOtp);
    if (!extracted) {
      res.status(400).json({ok: false, error: 'No 4–8 digit OTP found in message.'});
      return;
    }

    const kindOverride =
      body?.kind === 'payment' || body?.kind === 'login' ? body.kind : extracted.kind;

    // Mask preview so raw SMS doesn't expose extra sensitive details beyond the OTP summary
    const safePreview = messageRaw
      ? messageRaw.slice(0, 140)
      : `OTP ${extracted.otpCode} received from ${senderRaw}`;

    const entry: StoredOtpMessage = {
      id: `otp-${crypto.randomUUID()}`,
      pairingCode,
      sender: senderRaw || 'Android',
      otpCode: extracted.otpCode,
      kind: kindOverride,
      simPhone: simPhoneRaw || undefined,
      preview: safePreview,
      receivedAt: Date.now(),
      consumed: false,
      source: 'push',
    };

    pruneExpired();
    upsertDeviceHeartbeat(pairingCode, {
      deviceName: deviceNameRaw || undefined,
      simPhone: simPhoneRaw || undefined,
    });
    const list = otpStore.get(pairingCode) || [];
    const updated = [entry, ...list].slice(0, MAX_MESSAGES_PER_CODE);
    otpStore.set(pairingCode, updated);

    res.status(201).json({
      ok: true,
      id: entry.id,
      pairingCode: entry.pairingCode,
      otpCode: entry.otpCode,
      kind: entry.kind,
      simPhone: entry.simPhone || '',
      receivedAt: entry.receivedAt,
    });
  });

  // 2b. Android phone live heartbeat endpoint (shows Online/Offline & SIM health in Run Console)
  app.post('/api/otp/heartbeat', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    const pairingCode = normalizePairingCode(body?.pairingCode);
    if (!pairingCode) {
      res.status(400).json({ok: false, error: 'Valid pairingCode is required.'});
      return;
    }
    const deviceName = typeof body?.deviceName === 'string' ? body.deviceName.trim().slice(0, 60) : undefined;
    const simPhone = typeof body?.simPhone === 'string' ? body.simPhone.replace(/[^\d+]/g, '').slice(0, 20) : undefined;
    const batteryLevel = typeof body?.batteryLevel === 'number' ? body.batteryLevel : null;
    const rec = upsertDeviceHeartbeat(pairingCode, {deviceName, simPhone, batteryLevel});
    res.json({
      ok: true,
      heartbeat: {
        ...rec,
        online: true,
      },
    });
  });

  // 2c. Query live online/offline heartbeat status for one or more pairing codes
  app.get('/api/otp/heartbeats', (req: Request, res: Response) => {
    const now = Date.now();
    for (const [k, v] of deviceHeartbeats.entries()) {
      if (now - v.lastSeenMs > HEARTBEAT_TTL_MS) {
        deviceHeartbeats.delete(k);
      }
    }
    const rawCodes = typeof req.query.codes === 'string' ? req.query.codes : '';
    const requestedCodes = rawCodes
      .split(',')
      .map((c) => normalizePairingCode(c))
      .filter((c): c is string => Boolean(c));

    const items = requestedCodes.map((code) => {
      const rec = deviceHeartbeats.get(code);
      if (!rec) {
        return {
          pairingCode: code,
          deviceName: '',
          simPhone: '',
          batteryLevel: null,
          lastSeenMs: 0,
          online: false,
        };
      }
      return {
        ...rec,
        online: now - rec.lastSeenMs <= HEARTBEAT_ONLINE_WINDOW_MS,
      };
    });

    res.json({
      ok: true,
      serverTime: now,
      devices: items,
    });
  });

  // 3. Poll latest OTPs from Web App or Chrome Extension
  app.get('/api/otp/latest', (req: Request, res: Response) => {
    const pairingCode = normalizePairingCode(req.query.pairingCode);
    if (!pairingCode) {
      res.status(400).json({ok: false, error: 'Valid pairingCode query parameter required.'});
      return;
    }

    pruneExpired();
    const now = Date.now();
    const rawSince = Number(req.query.since || 0);
    // Protect against client PCs whose clock is ahead of server time (which otherwise filters out every fresh OTP)
    const effectiveSince =
      Number.isFinite(rawSince) && rawSince > 0 && rawSince <= now + 5000 ? rawSince : 0;
    const unconsumedOnly = String(req.query.unconsumedOnly || '') === '1';
    const expectedPhoneDigits = String(req.query.expectedPhone || '').replace(/\D/g, '');
    const expectedTail10 = expectedPhoneDigits.length >= 10 ? expectedPhoneDigits.slice(-10) : '';
    const list = otpStore.get(pairingCode) || [];
    const filtered = list.filter((m) => {
      if (unconsumedOnly && m.consumed) return false;
      if (expectedTail10 && m.simPhone) {
        const simDigits = String(m.simPhone).replace(/\D/g, '');
        if (simDigits.length >= 10 && simDigits.slice(-10) !== expectedTail10) {
          return false;
        }
      }
      return effectiveSince > 0 ? m.receivedAt > effectiveSince : true;
    });

    res.json({
      ok: true,
      pairingCode,
      messages: filtered,
      serverTime: now,
    });
  });

  // 4. Acknowledge OTP consumed after auto-fill
  app.post('/api/otp/ack', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    const pairingCode = normalizePairingCode(body?.pairingCode);
    const id = typeof body?.id === 'string' ? body.id : '';
    if (!pairingCode || !id) {
      res.status(400).json({ok: false, error: 'pairingCode and id are required.'});
      return;
    }

    const list = otpStore.get(pairingCode) || [];
    const updated = list.map((m) => (m.id === id ? {...m, consumed: true} : m));
    otpStore.set(pairingCode, updated);
    res.json({ok: true});
  });

  // 4b. Universal SMS / OTP Forwarder Webhook Endpoint (GET & POST — JSON, Form, Plain Text, Query Params)
  // Users can paste https://<origin>/api/otp/receive/<PAIRING_CODE> into ANY Android/iOS OTP Forwarder app.
  const handleUniversalOtpReceive = (req: Request, res: Response) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(ip)) {
      res.status(429).json({ok: false, error: 'Too many requests. Please wait a moment.'});
      return;
    }

    const rawBody = req.body;
    const bodyObj: Record<string, unknown> =
      rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)
        ? (rawBody as Record<string, unknown>)
        : {};
    const queryObj = (req.query || {}) as Record<string, unknown>;

    const rawCode =
      req.params?.pairingCode ||
      queryObj.pairingCode ||
      queryObj.pair ||
      queryObj.code ||
      bodyObj.pairingCode ||
      bodyObj.pair ||
      req.headers['x-pairing-code'];

    const pairingCode = normalizePairingCode(rawCode);
    if (!pairingCode) {
      res.status(400).json({ok: false, error: 'Valid pairing code is required in URL path.'});
      return;
    }

    // Flatten nested JSON objects (up to depth 3) so apps sending { data: { sms: "..." } } work seamlessly
    const flatBody: Record<string, string> = {};
    const flattenInto = (obj: unknown, depth: number) => {
      if (!obj || typeof obj !== 'object' || depth > 3) return;
      if (Array.isArray(obj)) {
        for (const item of obj.slice(0, 10)) flattenInto(item, depth + 1);
        return;
      }
      for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
        const lowerKey = k.toLowerCase();
        if (typeof v === 'string' && v.trim()) {
          if (!flatBody[lowerKey]) flatBody[lowerKey] = v.trim();
        } else if (typeof v === 'number' && Number.isFinite(v)) {
          if (!flatBody[lowerKey]) flatBody[lowerKey] = String(v);
        } else if (v && typeof v === 'object') {
          flattenInto(v, depth + 1);
        }
      }
    };
    flattenInto(bodyObj, 0);

    const flatQuery: Record<string, string> = {};
    for (const [k, v] of Object.entries(queryObj)) {
      if (typeof v === 'string' && v.trim()) flatQuery[k.toLowerCase()] = v.trim();
    }

    const pickString = (keys: string[], maxLen: number): string => {
      for (const k of keys) {
        const lk = k.toLowerCase();
        if (flatBody[lk]) return flatBody[lk].slice(0, maxLen);
        if (flatQuery[lk]) return flatQuery[lk].slice(0, maxLen);
      }
      return '';
    };

    const senderRaw =
      pickString(
        ['sender', 'from', 'from_number', 'sender_name', 'address', 'title', 'app', 'source', 'contact'],
        60
      ) || 'OTP Forwarder';

    let messageRaw = pickString(
      [
        'message',
        'sms_body',
        'smsbody',
        'message_body',
        'msg_body',
        'content_text',
        'text',
        'body',
        'sms',
        'msg',
        'in_msg',
        'content',
        'notification',
        'payload',
        'value',
        'data',
        'raw',
      ],
      600
    );
    if (!messageRaw && typeof rawBody === 'string' && rawBody.trim()) {
      messageRaw = rawBody.trim().slice(0, 600);
    }
    if (!messageRaw && Object.keys(flatBody).length > 0) {
      // Fallback: prefer fields containing OTP keywords or 4-8 digits over timestamps/metadata
      const ignoredKeys = new Set([
        'pairingcode',
        'pair',
        'token',
        'time',
        'timestamp',
        'date',
        'received_at',
        'sent_at',
        'sim',
        'sim_slot',
        'slot',
        'device',
        'devicename',
      ]);
      const values = Object.entries(flatBody)
        .filter(([k]) => !ignoredKeys.has(k))
        .map(([, v]) => v)
        .filter(Boolean);
      const otpFirst = values.find((v) => /otp|code|verify|ivac|bkash|nagad|\b\d{6}\b/i.test(v));
      messageRaw = (otpFirst || values.join(' ')).trim().slice(0, 600);
    }
    if (!messageRaw && Object.keys(flatQuery).length > 0) {
      const ignoredQuery = new Set(['pairingcode', 'pair', 'code', 'token', 'time', 'timestamp', 'date']);
      const qVals = Object.entries(flatQuery)
        .filter(([k]) => !ignoredQuery.has(k))
        .map(([, v]) => v)
        .filter(Boolean);
      if (qVals.length > 0) messageRaw = qVals.join(' ').slice(0, 600);
    }

    const explicitOtp =
      pickString(['otp', 'otpcode', 'otp_code', 'pin', 'verificationcode', 'verification_code'], 12) ||
      undefined;

    // If a forwarder app sends an empty GET request to test connectivity, respond 200 OK
    const hasAnyInput = Boolean(messageRaw || explicitOtp);
    if (req.method === 'GET' && !hasAnyInput) {
      res.json({
        ok: true,
        ready: true,
        pairingCode,
        service: `${SERVER_APP_BRAND} Universal OTP Receiver`,
        usage:
          'Configure your SMS/OTP Forwarder app to send GET or POST (JSON, Form, or Plain Text) to this URL.',
      });
      return;
    }

    const extracted = extractOtp(senderRaw, messageRaw, explicitOtp);
    if (!extracted) {
      // Return 200 ignored so SMS forwarder apps do not endlessly retry non-OTP promotional messages
      res.status(200).json({
        ok: true,
        ignored: true,
        pairingCode,
        reason: 'No 4–8 digit OTP found in forwarded message.',
      });
      return;
    }

    const kindParam = pickString(['kind', 'type'], 16).toLowerCase();
    const kindOverride: 'login' | 'payment' =
      kindParam === 'payment' || kindParam === 'login' ? kindParam : extracted.kind;
    const simPhoneRaw = pickString(['simPhone', 'sim', 'phone', 'receiver', 'to'], 20).replace(
      /[^\d+]/g,
      ''
    );
    const deviceNameRaw = pickString(['deviceName', 'device'], 60);

    const safePreview = messageRaw
      ? messageRaw.slice(0, 140)
      : `OTP ${extracted.otpCode} received from ${senderRaw}`;

    const entry: StoredOtpMessage = {
      id: `otp-${crypto.randomUUID()}`,
      pairingCode,
      sender: senderRaw,
      otpCode: extracted.otpCode,
      kind: kindOverride,
      simPhone: simPhoneRaw || undefined,
      preview: safePreview,
      receivedAt: Date.now(),
      consumed: false,
      source: 'webhook',
    };

    pruneExpired();
    upsertDeviceHeartbeat(pairingCode, {
      deviceName: deviceNameRaw || undefined,
      simPhone: simPhoneRaw || undefined,
    });
    const list = otpStore.get(pairingCode) || [];
    otpStore.set(pairingCode, [entry, ...list].slice(0, MAX_MESSAGES_PER_CODE));

    res.status(201).json({
      ok: true,
      id: entry.id,
      pairingCode: entry.pairingCode,
      otpCode: entry.otpCode,
      kind: entry.kind,
      sender: entry.sender,
      simPhone: entry.simPhone || '',
      receivedAt: entry.receivedAt,
    });
  };

  app.get('/api/otp/receive/:pairingCode', handleUniversalOtpReceive);
  app.post('/api/otp/receive/:pairingCode', handleUniversalOtpReceive);
  app.get('/api/otp/receive', handleUniversalOtpReceive);
  app.post('/api/otp/receive', handleUniversalOtpReceive);

  // 4c. Live SMS Sender App -> Relay -> Extension Arrival Diagnostic Endpoint (read-only)
  app.get('/api/otp/diagnostic', (req: Request, res: Response) => {
    const pairingCode = normalizePairingCode(req.query.pairingCode);
    if (!pairingCode) {
      res.status(400).json({ok: false, error: 'Valid pairingCode query parameter required.'});
      return;
    }

    pruneExpired();
    const now = Date.now();
    const hb = deviceHeartbeats.get(pairingCode);
    const deviceOnline = Boolean(hb && now - hb.lastSeenMs <= HEARTBEAT_ONLINE_WINDOW_MS);
    const list = otpStore.get(pairingCode) || [];
    const recentOtps = list.slice(0, 5).map((m) => ({
      id: m.id,
      otpCode: m.otpCode,
      sender: m.sender,
      kind: m.kind,
      simPhone: m.simPhone || '',
      source: m.source || 'push',
      preview: m.preview,
      receivedAt: m.receivedAt,
      ageSec: Math.max(0, Math.floor((now - m.receivedAt) / 1000)),
      consumed: m.consumed,
    }));

    res.json({
      ok: true,
      pairingCode,
      serverTime: now,
      device: hb
        ? {
            online: deviceOnline,
            deviceName: hb.deviceName,
            simPhone: hb.simPhone,
            batteryLevel: hb.batteryLevel,
            lastSeenMs: hb.lastSeenMs,
            lastSeenSecAgo: Math.max(0, Math.floor((now - hb.lastSeenMs) / 1000)),
          }
        : {
            online: false,
            deviceName: '',
            simPhone: '',
            batteryLevel: null,
            lastSeenMs: 0,
            lastSeenSecAgo: null,
          },
      recentCount: list.length,
      latestOtp: recentOtps[0] || null,
      recentOtps,
    });
  });

  // ---- Date Server Auto-Sync & Update Detection State ----
  interface DateServerState {
    schemaVersion: number;
    endpointRevision: string;
    availableDates: string[];
    recommendedRetrySec: number;
    lastChangeType: 'initial' | 'dates_updated' | 'endpoint_shifted' | 'session_refresh' | 'slot_opened';
    noteEn: string;
    noteBn: string;
    updatedAt: number;
  }

  const dateServerState: DateServerState = {
    schemaVersion: 1,
    endpointRevision: 'v3.26-rev1',
    availableDates: [
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-20',
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
      '2026-12-24',
    ],
    recommendedRetrySec: 2,
    lastChangeType: 'initial',
    noteEn: 'Date server online and synchronized.',
    noteBn: 'ডেট সার্ভার সচল ও সিঙ্ক করা আছে।',
    updatedAt: Date.now(),
  };

  let simCycle = 0;

  interface LiveProbeCache {
    checkedAt: number;
    portalUrl: string;
    httpStatus: number;
    latencyMs: number;
    reachable: boolean;
    liveStatus: 'no_slots_yet' | 'waiting_login' | 'cloudflare_or_busy' | 'offline' | 'open_ivac_tab';
    noteEn: string;
    noteBn: string;
  }

  let liveProbeCache: LiveProbeCache | null = null;

  async function probeRealLiveIvacServer(): Promise<LiveProbeCache> {
    if (liveProbeCache && Date.now() - liveProbeCache.checkedAt < 8000) {
      return liveProbeCache;
    }
    const targetUrl = 'https://appointment.ivacbd.com/signin';
    const startedAt = Date.now();
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4500);
      const resp = await fetch(targetUrl, {
        method: 'GET',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
      });
      clearTimeout(timeoutId);
      const latencyMs = Math.max(1, Date.now() - startedAt);
      const httpStatus = resp.status;

      if (httpStatus === 403 || httpStatus === 429 || httpStatus === 503) {
        liveProbeCache = {
          checkedAt: Date.now(),
          portalUrl: targetUrl,
          httpStatus,
          latencyMs,
          reachable: true,
          liveStatus: 'cloudflare_or_busy',
          noteEn: `Real IVAC server responded HTTP ${httpStatus} (${latencyMs}ms · Cloudflare/Traffic Guard). Keep appointment.ivacbd.com logged in inside Chrome so the extension reads real open dates directly from your live tab.`,
          noteBn: `রিয়াল IVAC সার্ভার HTTP ${httpStatus} রেসপন্স দিয়েছে (${latencyMs}ms · Cloudflare/সার্ভার সুরক্ষা)। আসল ডেট ওপেন সিগনাল পেতে ক্রোমে appointment.ivacbd.com লগইন করে খোলা রাখুন—এক্সটেনশন সরাসরি লাইভ ট্যাব থেকে ডেট ওপেন হলেই সিগনাল দেবে।`,
        };
      } else if (httpStatus >= 200 && httpStatus < 400) {
        liveProbeCache = {
          checkedAt: Date.now(),
          portalUrl: targetUrl,
          httpStatus,
          latencyMs,
          reachable: true,
          liveStatus: 'open_ivac_tab',
          noteEn: `Real IVAC portal online (HTTP ${httpStatus}, ${latencyMs}ms). Sign in on appointment.ivacbd.com in Chrome so the extension detects real date release live.`,
          noteBn: `রিয়াল IVAC পোর্টাল অনলাইন (HTTP ${httpStatus}, ${latencyMs}ms)। আসল ডেট ছাড়া মাত্র সিগনাল পেতে ক্রোমে appointment.ivacbd.com লগইন করে খোলা রাখুন।`,
        };
      } else {
        liveProbeCache = {
          checkedAt: Date.now(),
          portalUrl: targetUrl,
          httpStatus,
          latencyMs,
          reachable: false,
          liveStatus: 'offline',
          noteEn: `Real IVAC server returned HTTP ${httpStatus} (${latencyMs}ms). No live dates open right now.`,
          noteBn: `রিয়াল IVAC সার্ভার থেকে HTTP ${httpStatus} পাওয়া গেছে (${latencyMs}ms)। এই মুহূর্তে কোনো লাইভ ডেট ওপেন নেই।`,
        };
      }
      return liveProbeCache;
    } catch {
      const latencyMs = Math.max(1, Date.now() - startedAt);
      liveProbeCache = {
        checkedAt: Date.now(),
        portalUrl: targetUrl,
        httpStatus: 0,
        latencyMs,
        reachable: false,
        liveStatus: 'offline',
        noteEn: `Could not reach appointment.ivacbd.com (${latencyMs}ms timeout). Keep the live IVAC tab open in Chrome to detect date release directly.`,
        noteBn: `appointment.ivacbd.com সার্ভারে সংযোগ পাওয়া যায়নি (${latencyMs}ms)। সরাসরি ডেট ওপেন শনাক্ত করতে ক্রোমে লাইভ IVAC ট্যাব খোলা রাখুন।`,
      };
      return liveProbeCache;
    }
  }

  app.get('/api/dates/status', async (_req: Request, res: Response) => {
    const probe = await probeRealLiveIvacServer();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      serverOpen: false,
      availableDates: [],
      source: 'relay_probe',
      portalUrl: probe.portalUrl,
      httpStatus: probe.httpStatus,
      latencyMs: probe.latencyMs,
      liveStatus: probe.liveStatus,
      schemaVersion: dateServerState.schemaVersion,
      endpointRevision: probe.httpStatus ? `IVAC HTTP ${probe.httpStatus}` : 'IVAC Live Check',
      recommendedRetrySec: dateServerState.recommendedRetrySec,
      lastChangeType: 'initial',
      noteEn: probe.noteEn,
      noteBn: probe.noteBn,
      updatedAt: probe.checkedAt,
    });
  });

  app.post('/api/dates/simulate-update', (_req: Request, res: Response) => {
    simCycle += 1;
    dateServerState.schemaVersion += 1;
    dateServerState.updatedAt = Date.now();
    dateServerState.endpointRevision = `v3.26-rev${dateServerState.schemaVersion}`;

    const mode = simCycle % 4;
    if (mode === 1) {
      // Newly opened date window added by server
      const extraDay = 25 + ((dateServerState.schemaVersion) % 5);
      const addedDate = `2026-12-${String(extraDay).padStart(2, '0')}`;
      dateServerState.availableDates = Array.from(
        new Set([...dateServerState.availableDates.slice(-8), addedDate])
      ).sort();
      dateServerState.lastChangeType = 'dates_updated';
      dateServerState.noteEn = `New date ${addedDate} published on server (v${dateServerState.schemaVersion}). Syncing queues automatically.`;
      dateServerState.noteBn = `সার্ভারে নতুন তারিখ ${addedDate} যুক্ত হয়েছে (v${dateServerState.schemaVersion})। সকল প্রোফাইলে স্বয়ংক্রিয়ভাবে আপডেট হচ্ছে।`;
    } else if (mode === 2) {
      // Endpoint revision changed + retry pacing adjusted
      dateServerState.recommendedRetrySec = dateServerState.recommendedRetrySec === 2 ? 3 : 2;
      dateServerState.lastChangeType = 'endpoint_shifted';
      dateServerState.noteEn = `Endpoint revision switched to ${dateServerState.endpointRevision}. Auto-switched route & backoff to ${dateServerState.recommendedRetrySec}s.`;
      dateServerState.noteBn = `সার্ভার এন্ডপয়েন্ট ${dateServerState.endpointRevision} এ পরিবর্তিত হয়েছে। অটো-সুইচ ও বিরতি ${dateServerState.recommendedRetrySec} সেকেন্ডে সেট করা হলো।`;
    } else if (mode === 3) {
      // Session schema token refresh
      dateServerState.lastChangeType = 'session_refresh';
      dateServerState.noteEn = `Server requested fresh session handshake (v${dateServerState.schemaVersion}). Auto-renewing active profile tokens.`;
      dateServerState.noteBn = `সার্ভার নতুন সেশন টোকেন চেয়েছে (v${dateServerState.schemaVersion})। চলমান প্রোফাইলগুলোর টোকেন অটো-রিনিউ হচ্ছে।`;
    } else {
      // Slot wave opened on server
      dateServerState.lastChangeType = 'slot_opened';
      dateServerState.noteEn = `Server slot wave refreshed (v${dateServerState.schemaVersion}). Prioritizing fastest available date.`;
      dateServerState.noteBn = `সার্ভারে নতুন স্লট আপডেট হয়েছে (v${dateServerState.schemaVersion})। সবচেয়ে দ্রুত খালি তারিখটিতে অগ্রাধিকার দেওয়া হচ্ছে।`;
    }

    res.json({
      ok: true,
      serverOpen: dateServerState.availableDates.length > 0,
      ...dateServerState,
    });
  });

  // 3. Date Booking Demo Test Checking Endpoint
  app.post('/api/dates/demo-check', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    const rawDate = typeof body?.date === 'string' ? body.date.trim() : '';
    const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
      ? rawDate
      : dateServerState.availableDates[0] || '2026-12-15';
    const scenario =
      body?.scenario === 'open' ||
      body?.scenario === 'full' ||
      body?.scenario === 'server_update'
        ? body.scenario
        : 'auto';

    const allSlots = ['08:30 - 09:30', '09:30 - 10:30', '10:30 - 11:30', '11:30 - 12:30'];
    const latencyMs = 110 + Math.floor(Math.random() * 260);
    const seed = date.split('-').reduce((acc, part) => acc + Number(part || 0), 0) + Math.floor(Math.random() * 10);

    let resultStatus: 'open' | 'full' | 'retry' | 'server_update' = 'full';
    let openSlots = 0;
    let timeSlots: string[] = [];
    let messageEn = '';
    let messageBn = '';

    if (scenario === 'open' || (scenario === 'auto' && seed % 4 === 0)) {
      resultStatus = 'open';
      openSlots = 2 + (seed % 5);
      timeSlots = allSlots.slice(0, Math.min(allSlots.length, openSlots));
      messageEn = `Demo check: ${openSlots} slot(s) open on ${date} (${timeSlots[0]}). Ready for payment test.`;
      messageBn = `ডেমো চেক: ${date} তারিখে ${openSlots}টি স্লট খালি পাওয়া গেছে (${timeSlots[0]})। পেমেন্ট টেস্টের জন্য প্রস্তুত।`;
    } else if (scenario === 'server_update') {
      resultStatus = 'server_update';
      messageEn = `Demo check: Server update response simulated (${dateServerState.endpointRevision}). Auto-heal ready.`;
      messageBn = `ডেমো চেক: সার্ভারে আপডেট রেসপন্স শনাক্ত হয়েছে (${dateServerState.endpointRevision})। অটো-সমাধান প্রস্তুত।`;
    } else if (scenario === 'auto' && seed % 7 === 0) {
      resultStatus = 'retry';
      messageEn = `Demo check: High traffic timeout on ${date}. Scheduled auto-retry in ${dateServerState.recommendedRetrySec}s.`;
      messageBn = `ডেমো চেক: ${date} তারিখে সার্ভারে ব্যস্ততা — ${dateServerState.recommendedRetrySec} সেকেন্ড পর অটো-রিট্রাই হবে।`;
    } else {
      resultStatus = 'full';
      messageEn = `Demo check: No open slots on ${date} yet. Continue round-robin scan.`;
      messageBn = `ডেমো চেক: ${date} তারিখে এখনো কোনো স্লট খালি নেই। পরবর্তী তারিখে চেক চলবে।`;
    }

    res.json({
      ok: true,
      date,
      status: resultStatus,
      openSlots,
      timeSlots,
      latencyMs,
      serverRevision: dateServerState.endpointRevision,
      checkedAt: Date.now(),
      messageEn,
      messageBn,
    });
  });

  // 4. Server-side PDF Applicant Details & Photo Bounding Box Extraction
  app.post(
    '/api/pdf/extract-applicant',
    express.json({limit: '12mb'}),
    async (req: Request, res: Response) => {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          ok: false,
          error: 'Extraction service key is not configured on the server.',
        });
        return;
      }

      const body = req.body as Record<string, unknown> | undefined;
      const imageBase64Raw = typeof body?.imageBase64 === 'string' ? body.imageBase64.trim() : '';
      const secondaryImageBase64Raw =
        typeof body?.secondaryImageBase64 === 'string' ? body.secondaryImageBase64.trim() : '';
      const rawText =
        typeof body?.rawText === 'string' ? body.rawText.trim().slice(0, 12000) : '';
      const mimeType =
        body?.mimeType === 'image/png' ||
        body?.mimeType === 'image/jpeg' ||
        body?.mimeType === 'application/pdf'
          ? body.mimeType
          : 'image/jpeg';

      if (!imageBase64Raw) {
        res.status(400).json({ok: false, error: 'PDF page image or file data is required.'});
        return;
      }

      const cleanedBase64 = imageBase64Raw.replace(/^data:[^;]+;base64,/, '');
      const cleanedSecondaryBase64 = secondaryImageBase64Raw
        ? secondaryImageBase64Raw.replace(/^data:[^;]+;base64,/, '')
        : '';

      try {
        const ai = createGeminiClient();
        const promptText =
          'Extract the MAIN VISA APPLICANT details from this Indian Visa / IVAC webfile PDF' +
          (cleanedSecondaryBase64 ? ' (Page 1 image and Page 2 image are both attached)' : ' page') +
          '. ' +
          'Return exact values for:\n' +
          '- givenName (STRICTLY the main applicant\'s "Given Name" / "Given Name/s" / "First Name" from Personal Particulars; exact letter-for-letter spelling as printed on the PDF; "" if not split)\n' +
          '- surname (STRICTLY the main applicant\'s "Surname" / "Last Name" from Personal Particulars; return "" if blank, NIL, N/A, NONE, or dashes)\n' +
          '- fullName (STRICTLY the MAIN VISA APPLICANT\'s exact full name as printed on the PDF: combine Given Name + " " + Surname in that exact order, or copy the exact single "Applicant\'s Name" / "Full Name" field. Copy EVERY letter/prefix like MD, MD., MST, MOHAMMAD, SK verbatim — NEVER invent, abbreviate, or alter letters. NEVER use Father\'s Name, Mother\'s Name, Spouse\'s Name, Previous/Changed Name, Reference Name, or form labels like "as in Passport".)\n' +
          '- bgdrNo (the BGDR / webfile registration number starting with BGD if present)\n' +
          '- mobileNo (Bangladesh phone number)\n' +
          '- email\n' +
          '- passportNo\n' +
          '- dateOfBirth (look carefully for "Date of Birth", "DOB", or birth date; return strictly in YYYY-MM-DD format if clearly readable, e.g. 15-DEC-1992 -> 1992-12-15, 05/03/1995 -> 1995-03-05)\n' +
          '- missionName (Indian Mission city such as Dhaka, Chattogram/Chittagong, Rajshahi, Khulna, or Sylhet)\n' +
          '- centerName (IVAC center name such as Jamuna Future Park, Motijheel, Cumilla, Noakhali, Brahmanbaria, Bogura, Rangpur, Thakurgaon, Kushtia, Jashore, Satkhira, Barishal, or Mymensingh)\n' +
          '- visaCategory (STRICTLY the CURRENT applied "Type of Visa" / "Visa Category" from "Details of Visa Sought" — check Page 1, Page 2 image if attached, AND the full multi-page rawText below! NEVER return generic form headers like "Regular Visa", "Regular/Paper Visa", "Paper Visa", "Online Visa", or "E-Visa". If Type of Visa is Medical and Sub-Type/Purpose is Attendant / Medical Attendant / Accompanying Patient / MX, return "Medical Attendant". Valid values include: Medical, Medical Attendant, Tourist, Business, Student, Entry Visa (X), Double Entry, Transit, Employment, Conference, Research, Journalist, Others. NEVER read from "Previous Visa" / "Have you ever visited India" and NEVER confuse "No. of Entries" like Single/Multiple with Visa Type unless the Visa Type itself is Double Entry.)\n' +
          'If a field is not visible or unreadable, return an empty string "".\n' +
          'PHOTO LOCATION (CRITICAL): Locate ONLY the real human applicant\'s rectangular passport-style photograph on PAGE 1 showing a PERSON\'S FACE, HEAD, AND SHOULDERS (on Indian Visa / IVAC webfile forms this is commonly directly BELOW the top-left logo/emblem, or in the top-right photo box). ' +
          'NEVER select any logo, emblem, Ashoka pillar/lion symbol, Indian flag, IVAC badge, watermark, signature, stamp, QR code, or barcode. ' +
          'Return photoBox with normalized coordinates ymin, xmin, ymax, xmax on a 0 to 1000 scale (top-left origin of Page 1). If no real human portrait photo is visible, set photoBoxFound to false and zeros.' +
          (rawText ? `\n\nEmbedded PDF text (Page 1 & Page 2 combined, for exact reading):\n"""\n${rawText}\n"""` : '');

        const contentParts: Array<
          | {inlineData: {mimeType: string; data: string}}
          | {text: string}
        > = [
          {
            inlineData: {
              mimeType,
              data: cleanedBase64,
            },
          },
        ];
        if (cleanedSecondaryBase64) {
          contentParts.push({
            inlineData: {
              mimeType: 'image/jpeg',
              data: cleanedSecondaryBase64,
            },
          });
        }
        contentParts.push({
          text: promptText,
        });

        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: {
            parts: contentParts,
          },
          config: {
            systemInstruction:
              'You are a precise document data extractor for Indian Visa webfile forms. Extract only the MAIN VISA APPLICANT\'s visible text verbatim without inventing, expanding, or guessing letters. Never confuse Father/Mother/Spouse/Reference names with the Applicant\'s Name. Always combine Given Name + Surname in Given-First order while ignoring NIL/N/A/NONE. Always convert Date of Birth to YYYY-MM-DD when readable, never confuse Visa Type with Number of Entries, and for photoBox locate ONLY the real human face/head-and-shoulders passport photograph — NEVER a logo, emblem, seal, barcode, or QR code.',
            thinkingConfig: {thinkingLevel: ThinkingLevel.MINIMAL},
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                givenName: {type: Type.STRING},
                surname: {type: Type.STRING},
                fullName: {type: Type.STRING},
                bgdrNo: {type: Type.STRING},
                mobileNo: {type: Type.STRING},
                email: {type: Type.STRING},
                passportNo: {type: Type.STRING},
                dateOfBirth: {type: Type.STRING},
                missionName: {type: Type.STRING},
                centerName: {type: Type.STRING},
                visaCategory: {type: Type.STRING},
                photoBoxFound: {type: Type.BOOLEAN},
                photoBox: {
                  type: Type.OBJECT,
                  properties: {
                    ymin: {type: Type.NUMBER},
                    xmin: {type: Type.NUMBER},
                    ymax: {type: Type.NUMBER},
                    xmax: {type: Type.NUMBER},
                  },
                },
              },
            },
          },
        });

        const rawJson = (response.text ?? '{}').trim();
        let parsed: Record<string, unknown> = {};
        try {
          parsed = JSON.parse(rawJson) as Record<string, unknown>;
        } catch {
          res.status(502).json({
            ok: false,
            error: 'Could not parse structured applicant details from document.',
          });
          return;
        }

        const photoBoxRaw = parsed.photoBox as Record<string, unknown> | undefined;
        let ymin = Number(photoBoxRaw?.ymin);
        let xmin = Number(photoBoxRaw?.xmin);
        let ymax = Number(photoBoxRaw?.ymax);
        let xmax = Number(photoBoxRaw?.xmax);

        let normalizedBox: {ymin: number; xmin: number; ymax: number; xmax: number} | null = null;
        if (
          photoBoxRaw &&
          Number.isFinite(ymin) &&
          Number.isFinite(xmin) &&
          Number.isFinite(ymax) &&
          Number.isFinite(xmax) &&
          (ymax !== 0 || xmax !== 0 || ymin !== 0 || xmin !== 0)
        ) {
          // Auto-scale 0..1 coordinates up to 0..1000 if model returned fractional coordinates
          const maxCoord = Math.max(Math.abs(ymin), Math.abs(xmin), Math.abs(ymax), Math.abs(xmax));
          if (maxCoord > 0 && maxCoord <= 1.05) {
            ymin *= 1000;
            xmin *= 1000;
            ymax *= 1000;
            xmax *= 1000;
          }
          // Ensure min <= max
          if (ymin > ymax) [ymin, ymax] = [ymax, ymin];
          if (xmin > xmax) [xmin, xmax] = [xmax, xmin];
          ymin = Math.max(0, Math.min(1000, ymin));
          xmin = Math.max(0, Math.min(1000, xmin));
          ymax = Math.max(0, Math.min(1000, ymax));
          xmax = Math.max(0, Math.min(1000, xmax));

          const boxW = xmax - xmin;
          const boxH = ymax - ymin;
          const areaFraction = (boxW * boxH) / 1_000_000;
          const looksValid =
            boxW >= 25 &&
            boxH >= 25 &&
            areaFraction <= 0.6 &&
            parsed.photoBoxFound !== false;
          // Accept even if photoBoxFound was omitted whenever coordinates look realistic
          if (looksValid) {
            normalizedBox = {
              ymin: Math.round(ymin),
              xmin: Math.round(xmin),
              ymax: Math.round(ymax),
              xmax: Math.round(xmax),
            };
          }
        }

        const cleanNamePart = (raw: unknown): string => {
          if (typeof raw !== 'string') return '';
          const cleaned = raw
            .replace(/\([^)]*(?:passport|block\s*letter|if\s*any)[^)]*\)/gi, ' ')
            .replace(/^[\s:;\-–—.,/|]+|[\s:;\-–—,|/]+$/g, '')
            .replace(/\s{2,}/g, ' ')
            .trim();
          if (!cleaned || /^(?:nil|n\/a|na|none|not\s+applicable|as\s+in\s+passport)$/i.test(cleaned)) {
            return '';
          }
          return cleaned;
        };
        const parsedGiven = cleanNamePart(parsed.givenName);
        const parsedSurname = cleanNamePart(parsed.surname);
        const parsedFull = cleanNamePart(parsed.fullName);
        let resolvedFullName = parsedFull;
        if (parsedGiven && parsedSurname) {
          const gUp = parsedGiven.toUpperCase();
          const sUp = parsedSurname.toUpperCase();
          const combined =
            gUp === sUp ||
            gUp.endsWith(` ${sUp}`) ||
            gUp.includes(` ${sUp} `) ||
            gUp.startsWith(`${sUp} `)
              ? parsedGiven
              : sUp.startsWith(`${gUp} `)
              ? parsedSurname
              : `${parsedGiven} ${parsedSurname}`;
          const fUp = parsedFull.toUpperCase();
          const fullHasBothInOrder =
            parsedFull.length > combined.length &&
            fUp.includes(gUp) &&
            fUp.includes(sUp) &&
            fUp.indexOf(gUp) < fUp.lastIndexOf(sUp);
          resolvedFullName = fullHasBothInOrder ? parsedFull : combined;
        } else if (parsedFull && parsedSurname && !parsedGiven) {
          const fUp = parsedFull.toUpperCase();
          const sUp = parsedSurname.toUpperCase();
          resolvedFullName =
            fUp === sUp ||
            fUp.endsWith(` ${sUp}`) ||
            fUp.includes(` ${sUp} `) ||
            fUp.startsWith(`${sUp} `)
              ? parsedFull
              : `${parsedFull} ${parsedSurname}`;
        } else if (!resolvedFullName) {
          resolvedFullName = parsedGiven || parsedSurname;
        }

        res.json({
          ok: true,
          applicant: {
            fullName: resolvedFullName,
            bgdrNo: typeof parsed.bgdrNo === 'string' ? parsed.bgdrNo.trim() : '',
            mobileNo: typeof parsed.mobileNo === 'string' ? parsed.mobileNo.trim() : '',
            email: typeof parsed.email === 'string' ? parsed.email.trim() : '',
            passportNo: typeof parsed.passportNo === 'string' ? parsed.passportNo.trim() : '',
            dateOfBirth: typeof parsed.dateOfBirth === 'string' ? parsed.dateOfBirth.trim() : '',
            missionName: typeof parsed.missionName === 'string' ? parsed.missionName.trim() : '',
            centerName: typeof parsed.centerName === 'string' ? parsed.centerName.trim() : '',
            visaCategory: typeof parsed.visaCategory === 'string' ? parsed.visaCategory.trim() : '',
            photoBox: normalizedBox,
          },
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'PDF extraction failed.';
        const isQuota =
          message.includes('RESOURCE_EXHAUSTED') ||
          message.includes('429') ||
          message.toLowerCase().includes('quota');
        const statusCode =
          message.includes('PERMISSION_DENIED') || message.includes('403')
            ? 403
            : isQuota
            ? 429
            : 500;
        res.status(statusCode).json({
          ok: false,
          code: isQuota ? 'QUOTA_EXCEEDED' : 'EXTRACTION_FAILED',
          error: isQuota
            ? 'Server OCR daily quota reached — using local PDF extraction.'
            : message.slice(0, 220),
        });
      }
    }
  );

  // 5. Hardened Webhook Relay for Telegram Bot API & Discord Webhooks
  const webhookRateLimits = new Map<string, {count: number; resetAt: number}>();
  const WEBHOOK_RATE_MAX = 20;
  function checkWebhookRateLimit(ip: string): boolean {
    const now = Date.now();
    const entry = webhookRateLimits.get(ip);
    if (!entry || now > entry.resetAt) {
      webhookRateLimits.set(ip, {count: 1, resetAt: now + RATE_WINDOW_MS});
      return true;
    }
    if (entry.count >= WEBHOOK_RATE_MAX) return false;
    entry.count += 1;
    return true;
  }

  const DISCORD_WEBHOOK_HOSTS = new Set([
    'discord.com',
    'discordapp.com',
    'ptb.discord.com',
    'canary.discord.com',
  ]);
  const DISCORD_WEBHOOK_PATH_RE = /^\/api(\/v\d+)?\/webhooks\/\d{15,22}\/[A-Za-z0-9_-]{30,120}$/;
  const TG_TOKEN_RE = /^\d{6,12}:[A-Za-z0-9_-]{30,60}$/;
  const TG_CHAT_ID_RE = /^-?\d{4,20}$|^@[A-Za-z0-9_]{5,32}$/;

  function sanitizeWebhookField(value: unknown, maxLen = 120): string {
    if (typeof value !== 'string') return '';
    return value.replace(/[\r\n\0]+/g, ' ').trim().slice(0, maxLen);
  }

  function validateDiscordUrl(rawUrl: unknown): string | null {
    if (typeof rawUrl !== 'string') return null;
    const trimmed = rawUrl.trim();
    if (!trimmed) return null;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:') return null;
      if (!DISCORD_WEBHOOK_HOSTS.has(parsed.hostname.toLowerCase())) return null;
      if (!DISCORD_WEBHOOK_PATH_RE.test(parsed.pathname)) return null;
      if (parsed.username || parsed.password) return null;
      // Rebuild canonical URL without query/hash overrides
      return `https://${parsed.hostname.toLowerCase()}${parsed.pathname}`;
    } catch {
      return null;
    }
  }

  app.post('/api/webhooks/notify', async (req: Request, res: Response) => {
    const ip = req.ip || 'unknown';
    if (!checkWebhookRateLimit(ip)) {
      res.status(429).json({
        ok: false,
        results: [],
        error: 'Too many webhook requests. Please wait a minute.',
      });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const targetChannel =
      body?.targetChannel === 'telegram' || body?.targetChannel === 'discord'
        ? body.targetChannel
        : 'all';

    const rawPayload = (body?.payload && typeof body.payload === 'object'
      ? body.payload
      : {}) as Record<string, unknown>;
    const eventType =
      rawPayload.eventType === 'slot_found' ||
      rawPayload.eventType === 'booking_confirmed' ||
      rawPayload.eventType === 'otp_delayed' ||
      rawPayload.eventType === 'test'
        ? rawPayload.eventType
        : 'slot_found';

    const profileLabel = sanitizeWebhookField(rawPayload.profileLabel, 80) || 'Profile';
    const applicantName = sanitizeWebhookField(rawPayload.applicantName, 100);
    const missionName = sanitizeWebhookField(rawPayload.missionName, 80);
    const centerName = sanitizeWebhookField(rawPayload.centerName, 80);
    const visaCategory = sanitizeWebhookField(rawPayload.visaCategory, 60);
    const date = sanitizeWebhookField(rawPayload.date, 32);
    const timeSlot = sanitizeWebhookField(rawPayload.timeSlot, 40);
    const paymentProvider = sanitizeWebhookField(rawPayload.paymentProvider, 32);
    const bgdrNo = sanitizeWebhookField(rawPayload.bgdrNo, 48);
    const passportNo = sanitizeWebhookField(rawPayload.passportNo, 40);
    const triggeredAt = sanitizeWebhookField(rawPayload.triggeredAt, 48) || new Date().toISOString();

    const titleMap = {
      slot_found: 'Appointment Slot Found',
      booking_confirmed: 'Appointment Booking Confirmed',
      otp_delayed: 'OTP Delayed Alert (Check SIM / Resend)',
      test: 'Webhook Test Notification',
    } as const;
    const colorMap = {
      slot_found: 0x10b981, // emerald
      booking_confirmed: 0x06b6d4, // cyan
      otp_delayed: 0xf43f5e, // rose
      test: 0xf59e0b, // amber
    } as const;
    const title = titleMap[eventType];

    const detailLines: [string, string][] = [['Profile', profileLabel]];
    if (applicantName) detailLines.push(['Applicant', applicantName]);
    if (bgdrNo) detailLines.push(['BGDR NO', bgdrNo]);
    if (passportNo) detailLines.push(['Passport', passportNo]);
    if (missionName) detailLines.push(['Mission', missionName]);
    if (centerName) detailLines.push(['Center', centerName]);
    if (visaCategory) detailLines.push(['Category', visaCategory]);
    if (date) detailLines.push(['Date', date]);
    if (timeSlot) detailLines.push(['Time Slot', timeSlot]);
    if (paymentProvider) detailLines.push(['Payment', paymentProvider.toUpperCase()]);
    detailLines.push(['Time', triggeredAt]);

    const telegramText = [
      `[${title}]`,
      SERVER_APP_BRAND,
      '',
      ...detailLines.map(([label, val]) => `${label}: ${val}`),
    ].join('\n');

    const tgRaw = body?.telegram as Record<string, unknown> | undefined;
    const dcRaw = body?.discord as Record<string, unknown> | undefined;

    const wantTelegram =
      (targetChannel === 'telegram' || targetChannel === 'all') && Boolean(tgRaw?.enabled);
    const wantDiscord =
      (targetChannel === 'discord' || targetChannel === 'all') && Boolean(dcRaw?.enabled);

    if (!wantTelegram && !wantDiscord) {
      res.status(400).json({
        ok: false,
        results: [],
        error: 'Enable at least one webhook channel (Telegram or Discord).',
      });
      return;
    }

    const results: {channel: 'telegram' | 'discord'; ok: boolean; error?: string}[] = [];

    if (wantTelegram) {
      const botToken = typeof tgRaw?.botToken === 'string' ? tgRaw.botToken.trim() : '';
      const chatId = typeof tgRaw?.chatId === 'string' ? tgRaw.chatId.trim() : '';
      if (!TG_TOKEN_RE.test(botToken) || !TG_CHAT_ID_RE.test(chatId)) {
        results.push({
          channel: 'telegram',
          ok: false,
          error: 'Invalid Telegram Bot Token or Chat ID format.',
        });
      } else {
        try {
          const tgUrl = `https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`;
          const tgRes = await fetch(tgUrl, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            redirect: 'error',
            signal: AbortSignal.timeout(8000),
            body: JSON.stringify({
              chat_id: chatId,
              text: telegramText,
              disable_web_page_preview: true,
            }),
          });
          if (!tgRes.ok) {
            const errJson = (await tgRes.json().catch(() => null)) as {description?: string} | null;
            results.push({
              channel: 'telegram',
              ok: false,
              error: errJson?.description
                ? String(errJson.description).slice(0, 120)
                : `Telegram API returned HTTP ${tgRes.status}`,
            });
          } else {
            results.push({channel: 'telegram', ok: true});
          }
        } catch (err) {
          results.push({
            channel: 'telegram',
            ok: false,
            error: err instanceof Error && err.name === 'TimeoutError'
              ? 'Telegram request timed out.'
              : 'Could not reach Telegram Bot API.',
          });
        }
      }
    }

    if (wantDiscord) {
      const canonicalDiscordUrl = validateDiscordUrl(dcRaw?.webhookUrl);
      if (!canonicalDiscordUrl) {
        results.push({
          channel: 'discord',
          ok: false,
          error: 'Invalid Discord Webhook URL. Use https://discord.com/api/webhooks/...',
        });
      } else {
        try {
          const dcRes = await fetch(canonicalDiscordUrl, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            redirect: 'error',
            signal: AbortSignal.timeout(8000),
            body: JSON.stringify({
              username: SERVER_APP_BRAND,
              allowed_mentions: {parse: []},
              embeds: [
                {
                  title,
                  color: colorMap[eventType],
                  fields: detailLines.slice(0, 20).map(([name, value]) => ({
                    name,
                    value,
                    inline: name !== 'Applicant' && name !== 'Time',
                  })),
                  footer: {text: SERVER_APP_BRAND},
                },
              ],
            }),
          });
          if (!dcRes.ok) {
            results.push({
              channel: 'discord',
              ok: false,
              error: `Discord webhook returned HTTP ${dcRes.status}`,
            });
          } else {
            results.push({channel: 'discord', ok: true});
          }
        } catch (err) {
          results.push({
            channel: 'discord',
            ok: false,
            error: err instanceof Error && err.name === 'TimeoutError'
              ? 'Discord request timed out.'
              : 'Could not reach Discord webhook.',
          });
        }
      }
    }

    const anyOk = results.some((r) => r.ok);
    res.status(anyOk ? 200 : 502).json({
      ok: anyOk,
      results,
      error: anyOk ? undefined : results.map((r) => `${r.channel}: ${r.error}`).join(' | '),
    });
  });

  // 6. Build 1:1 Identical React-Powered Chrome Extension ZIP (MV3)
  let extBuildPromise: Promise<string> | null = null;
  const EXT_SOURCE_STAMP_FILE = '.ext-src-stamp.json';

  function computeExtensionSourceFingerprint(): string {
    const hash = crypto.createHash('sha256');
    const walkSrc = (dir: string) => {
      if (!fs.existsSync(dir)) return;
      const entries = fs.readdirSync(dir, {withFileTypes: true}).sort((a, b) => a.name.localeCompare(b.name));
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === 'node_modules' || entry.name === 'aistudio') continue;
          walkSrc(full);
        } else {
          const rel = path.relative(__dirname, full).replace(/\\/g, '/');
          hash.update(`FILE:${rel}\n`);
          hash.update(fs.readFileSync(full));
          hash.update('\n');
        }
      }
    };

    walkSrc(path.resolve(__dirname, 'src'));
    walkSrc(path.resolve(__dirname, 'public/pdfjs-wasm'));
    walkSrc(path.resolve(__dirname, 'public/pdfjs-iccs'));
    for (const rootFile of ['index.html', 'vite.config.ts', 'server.ts', 'public/manifest.webmanifest', 'public/icon-16.png', 'public/icon-48.png', 'public/icon-128.png']) {
      const p = path.resolve(__dirname, rootFile);
      if (fs.existsSync(p)) {
        hash.update(`FILE:${rootFile}\n`);
        hash.update(fs.readFileSync(p));
        hash.update('\n');
      }
    }
    return hash.digest('hex');
  }

  function isExtensionDistFresh(distExtDir: string, expectedFingerprint: string): boolean {
    const indexHtmlPath = path.join(distExtDir, 'index.html');
    const stampPath = path.join(distExtDir, EXT_SOURCE_STAMP_FILE);
    if (!fs.existsSync(indexHtmlPath) || !fs.existsSync(stampPath)) {
      return false;
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(stampPath, 'utf-8')) as {
        sourceFingerprint?: string;
      };
      if (parsed?.sourceFingerprint !== expectedFingerprint) {
        return false;
      }
      // Verify the entry script referenced in dist-ext/index.html actually exists on disk
      const html = fs.readFileSync(indexHtmlPath, 'utf-8');
      const scriptMatch = html.match(/src=["']\.\/(assets\/[^"']+\.js)["']/i);
      if (!scriptMatch) return false;
      return fs.existsSync(path.join(distExtDir, scriptMatch[1]));
    } catch {
      return false;
    }
  }

  async function ensureExtensionDistBuilt(forceRebuild = false): Promise<string> {
    // Build into an isolated OS temp directory so workspace sync never merges stale chunks back in
    const distExtDir = path.join(os.tmpdir(), 'slot-master-ext-dist');
    const sourceFingerprint = computeExtensionSourceFingerprint();
    if (!forceRebuild && isExtensionDistFresh(distExtDir, sourceFingerprint)) {
      return distExtDir;
    }
    if (!extBuildPromise) {
      extBuildPromise = (async () => {
        try {
          fs.rmSync(distExtDir, {recursive: true, force: true});
        } catch {
          // Ignore cleanup errors
        }
        const prevTarget = process.env.BUILD_TARGET;
        process.env.BUILD_TARGET = 'extension';
        try {
          const {build: viteBuild} = await import('vite');
          await viteBuild({
            configFile: path.resolve(__dirname, 'vite.config.ts'),
            logLevel: 'warn',
            build: {
              outDir: distExtDir,
              emptyOutDir: true,
              sourcemap: false,
              assetsInlineLimit: 0,
            },
          });
          // Remove user-uploaded chat screenshots copied from public/assets/aistudio if present
          const aistudioAssets = path.join(distExtDir, 'assets', 'aistudio');
          if (fs.existsSync(aistudioAssets)) {
            fs.rmSync(aistudioAssets, {recursive: true, force: true});
          }
          fs.writeFileSync(
            path.join(distExtDir, EXT_SOURCE_STAMP_FILE),
            JSON.stringify(
              {
                sourceFingerprint,
                builtAt: new Date().toISOString(),
              },
              null,
              2
            )
          );
        } finally {
          if (prevTarget === undefined) delete process.env.BUILD_TARGET;
          else process.env.BUILD_TARGET = prevTarget;
        }
        return distExtDir;
      })().finally(() => {
        extBuildPromise = null;
      });
    }
    return extBuildPromise;
  }

  const GENERATED_EXT_ROOT_FILES = new Set([
    'index.html',
    'manifest.json',
    'popup.html',
    'ext-boot.js',
    'background.js',
    'content.js',
    'README.md',
  ]);

  function addDirectoryToZip(zip: JSZip, rootDir: string, currentDir: string, skipRootIndex = true) {
    if (!fs.existsSync(currentDir)) return;
    for (const entry of fs.readdirSync(currentDir, {withFileTypes: true})) {
      const fullPath = path.join(currentDir, entry.name);
      const relPath = path.relative(rootDir, fullPath).replace(/\\/g, '/');
      if (entry.isDirectory()) {
        if (relPath === 'assets/aistudio' || relPath.startsWith('assets/aistudio/')) continue;
        addDirectoryToZip(zip, rootDir, fullPath, skipRootIndex);
      } else {
        if (skipRootIndex && GENERATED_EXT_ROOT_FILES.has(relPath)) continue;
        if (relPath === EXT_SOURCE_STAMP_FILE) continue;
        if (relPath.endsWith('.map')) continue;
        zip.file(relPath, fs.readFileSync(fullPath));
      }
    }
  }

  function computeExtensionBuildMeta(distExtDir: string): {
    buildId: string;
    manifestVersion: string;
    builtAt: string;
    fileCount: number;
    entryScript: string;
  } {
    const hash = crypto.createHash('sha256');
    let latestMtime = 0;
    let fileCount = 0;

    const walk = (dir: string) => {
      if (!fs.existsSync(dir)) return;
      const entries = fs.readdirSync(dir, {withFileTypes: true}).sort((a, b) => a.name.localeCompare(b.name));
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        const rel = path.relative(distExtDir, full).replace(/\\/g, '/');
        if (entry.isDirectory()) {
          if (rel === 'assets/aistudio' || rel.startsWith('assets/aistudio/')) continue;
          walk(full);
        } else {
          if (entry.name.endsWith('.map') || rel === EXT_SOURCE_STAMP_FILE) continue;
          const stat = fs.statSync(full);
          if (stat.mtimeMs > latestMtime) latestMtime = stat.mtimeMs;
          fileCount += 1;
          hash.update(`${rel}:${stat.size}:`);
          hash.update(fs.readFileSync(full));
          hash.update('|');
        }
      }
    };
    walk(distExtDir);

    // Also include server extension runtime script templates so any background/content change bumps buildId
    hash.update(getExtensionContentJs());
    hash.update(getExtensionBackgroundJs('default'));
    const digest = hash.digest('hex').slice(0, 8);
    // Deterministic 4-digit Chrome MV3 4th-octet build revision (1000..59999) so manifest.json version changes on EVERY update
    const buildRev = 1000 + (parseInt(digest.slice(0, 4), 16) % 59000);
    const manifestVersion = `${SERVER_APP_VERSION}.${buildRev}`;

    let entryScript = '';
    try {
      const html = fs.readFileSync(path.join(distExtDir, 'index.html'), 'utf-8');
      const m = html.match(/src=["']\.\/(assets\/[^"']+\.js)["']/i);
      if (m) entryScript = m[1];
    } catch {
      entryScript = '';
    }

    return {
      buildId: `${manifestVersion}-${digest.slice(0, 4)}`,
      manifestVersion,
      builtAt: new Date(latestMtime || Date.now()).toISOString(),
      fileCount,
      entryScript,
    };
  }

  // 6a. Live Extension Version & Build Metadata Endpoint (for In-Extension Update Checker)
  app.get('/api/extension/version', async (req: Request, res: Response) => {
    try {
      const force = req.query.force === '1' || req.query.force === 'true';
      const distExtDir = await ensureExtensionDistBuilt(force);
      const meta = computeExtensionBuildMeta(distExtDir);
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      const smokeChecks: Array<{name: string; ok: boolean; detail?: string}> = [];
      const checkScriptSyntax = (name: string, src: string) => {
        try {
          new vm.Script(src, {filename: name});
          smokeChecks.push({name, ok: true});
        } catch (synErr) {
          smokeChecks.push({
            name,
            ok: false,
            detail: synErr instanceof Error ? synErr.message.slice(0, 120) : 'Syntax error',
          });
        }
      };
      const entryPath = path.join(distExtDir, meta.entryScript);
      smokeChecks.push({
        name: 'entryScript',
        ok: Boolean(meta.entryScript) && fs.existsSync(entryPath),
        detail: meta.entryScript || 'missing',
      });
      checkScriptSyntax('background.js', getExtensionBackgroundJs('https://example.invalid'));
      checkScriptSyntax('content.js', getExtensionContentJs());
      const smokeOk = smokeChecks.every((c) => c.ok);
      res.json({
        ok: true,
        appName: SERVER_APP_BRAND,
        appVersion: SERVER_APP_VERSION,
        manifestVersion: meta.manifestVersion,
        buildId: meta.buildId,
        builtAt: meta.builtAt,
        fileCount: meta.fileCount,
        entryScript: meta.entryScript,
        liveRulesVersion: `rules-${SERVER_APP_VERSION}-r1`,
        smokeCheck: {
          ok: smokeOk,
          checks: smokeChecks,
        },
        dateServer: {
          schemaVersion: dateServerState.schemaVersion,
          endpointRevision: dateServerState.endpointRevision,
          availableDates: [],
          recommendedRetrySec: dateServerState.recommendedRetrySec,
        },
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Could not inspect extension build metadata.',
      });
    }
  });

  // 6a-2. Declarative Live IVAC Automation Rules (zero remote code execution; synced automatically by extension)
  app.get('/api/extension/live-rules', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.json({
      ok: true,
      rulesVersion: `rules-${SERVER_APP_VERSION}-r3`,
      appVersion: SERVER_APP_VERSION,
      updatedAt: Date.now(),
      serverUpdatePhrases: [
        'new version available',
        'update available',
        'app updated',
        'version updated',
        'please refresh',
        'please reload',
        'reload the page',
        'refresh the page',
        'newer version',
        'outdated version',
        'version mismatch',
        'service worker',
        'hard refresh',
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
        'something went wrong',
        'নতুন আপডেট',
        'রিলোড করুন',
        'রিফ্রেশ করুন',
      ],
      extraAdvanceLabels: [
        'continue booking',
        'proceed to booking',
        'confirm booking',
        'confirm & book',
        'confirm and book',
        'book appointment',
        'book now',
        'book slot',
        'confirm mission & ivac center',
        'confirm mission',
        'confirm all information is correct',
        'confirm all information',
        'confirm to continue',
        'confirm & continue',
        'confirm and continue',
        'confirm & upload',
        'proceed to upload',
        'continue to upload',
        'confirm appointment',
        'confirm date',
        'confirm slot',
        'confirm & proceed',
        'confirm & pay',
        'proceed to payment',
        'make payment',
        'go to payment',
        'pay now',
        'take your appointment',
        'verify & continue',
        'save & continue',
        'save and continue',
        'agree & continue',
        'accept & continue',
        'verify & proceed',
        'confirm details',
        'confirm',
        'কনফার্ম',
        'নিশ্চিত করুন',
        'পরবর্তী',
      ],
      extraNoticeDismissLabels: [
        'ok, got it',
        'i understand',
        'i agree',
        'agree & continue',
        'accept & continue',
        'close notice',
        'acknowledge',
        'got it',
        'understood',
        'understand',
        'okay',
        'dismiss',
      ],
      paymentHostPatterns: [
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
      ],
      paymentSuccessPhrases: [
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
      ],
      slipLinkPatterns: [
        'invoice',
        'receipt',
        'slip',
        'voucher',
        'appointment-slip',
        'payment-slip',
        'download-pdf',
        '.pdf',
      ],
    });
  });

  async function buildExtensionZipPackage(opts: {
    forceRebuild: boolean;
    relayOriginInput?: string;
    rawOriginInput?: string;
    profilesInput?: unknown;
    prefsInput?: unknown;
  }) {
    const distExtDir = await ensureExtensionDistBuilt(opts.forceRebuild);
    const indexHtmlPath = path.join(distExtDir, 'index.html');
    if (!fs.existsSync(indexHtmlPath)) {
      throw new Error('Extension build output not found.');
    }
    const buildMeta = computeExtensionBuildMeta(distExtDir);

    const rawRelay =
      typeof opts.relayOriginInput === 'string' &&
      /^https?:\/\//i.test(opts.relayOriginInput.trim())
        ? opts.relayOriginInput.trim().replace(/\/+$/, '')
        : 'https://ais-pre-2dbncrn7wj7ufgxnr5pyhz-984495279464.asia-southeast1.run.app';
    const relayOrigin = rawRelay.includes('ais-dev-')
      ? rawRelay.replace('ais-dev-', 'ais-pre-')
      : rawRelay;
    const rawOrigin =
      typeof opts.rawOriginInput === 'string' && /^https?:\/\//i.test(opts.rawOriginInput.trim())
        ? opts.rawOriginInput.trim().replace(/\/+$/, '')
        : relayOrigin;
    // Always default embedded updateOrigin to the public zero-login origin (ais-pre-*) so extension updates never require Web Portal login
    const updateOrigin = rawOrigin.includes('ais-dev-')
      ? rawOrigin.replace('ais-dev-', 'ais-pre-')
      : rawOrigin;
    const peerUpdateOrigin = updateOrigin.includes('ais-pre-')
      ? updateOrigin.replace('ais-pre-', 'ais-dev-')
      : updateOrigin.includes('ais-dev-')
      ? updateOrigin.replace('ais-dev-', 'ais-pre-')
      : '';

    const rawProfiles = (Array.isArray(opts.profilesInput)
      ? (opts.profilesInput as Record<string, unknown>[])
      : []
    ).filter((p) => {
      if (!p || typeof p !== 'object') return false;
      if (p.isDemo === true) return false;
      const id = String(p.id || '').trim().toLowerCase();
      if (id === 'profile-demo-sandbox' || id.startsWith('demo-')) return false;
      const email = String(p.email || '').trim().toLowerCase();
      if (email === 'demo.test@slotmaster.local' || email.endsWith('@example.com')) return false;
      const phoneDigits = String(p.phone || '').replace(/\D/g, '');
      if (phoneDigits.length >= 10 && phoneDigits.slice(-10) === '1700000000') return false;
      const label = String(p.label || '').trim().toLowerCase();
      if (/demo\s*test\s*profile|demo\s*sandbox/.test(label)) return false;
      return true;
    });

    const enrichedProfiles: Record<string, unknown>[] = rawProfiles.map((p) => {
      const mission = IVAC_MISSIONS.find((m) => m.id === p.missionId);
      const center = mission?.centers.find((c) => c.id === p.centerId);
      const webfiles = Array.isArray(p.webfiles)
        ? (p.webfiles as Record<string, unknown>[]).map((slot, idx) => ({
            ...slot,
            slotIndex: typeof slot.slotIndex === 'number' ? slot.slotIndex : idx,
            // IndexedDB file blobs are local to each origin; reset slot cleanly for extension
            fileId: null,
            fileName: null,
            fileSize: 0,
            fileHash: null,
            uploadedAt: null,
            status: 'empty',
            attempts: 0,
            maxRetries: typeof slot.maxRetries === 'number' ? slot.maxRetries : 3,
            lastError: null,
          }))
        : [0, 1, 2, 3].map((idx) => ({
            slotIndex: idx,
            fileId: null,
            fileName: null,
            fileSize: 0,
            fileHash: null,
            uploadedAt: null,
            status: 'empty',
            attempts: 0,
            maxRetries: 3,
            lastError: null,
          }));

      return {
        ...p,
        missionName: mission?.nameEn || String(p.missionId || ''),
        centerName: center?.nameEn || String(p.centerId || ''),
        webfiles,
      };
    });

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
        'https://discord.com/*',
        'https://firestore.googleapis.com/*',
        'https://identitytoolkit.googleapis.com/*',
        'https://securetoken.googleapis.com/*',
        `${relayOrigin}/*`,
        `${rawOrigin}/*`,
        ...(peerUpdateOrigin ? [`${peerUpdateOrigin}/*`] : []),
      ])
    );

    const manifest = {
      manifest_version: 3,
      name: SERVER_APP_BRAND,
      version: buildMeta.manifestVersion,
      version_name: buildMeta.buildId,
      author: 'মোঃ মনিরুজ্জামান রাসেল (017rasel@gmail.com | WhatsApp: 01740610375)',
      description: `${SERVER_APP_BRAND} — Exact 1:1 Indian Visa appointment assistant, analytics dashboard, multi-profile webfile PDF uploader, encrypted payment vault, payment slip generator, and Android OTP bridge.`,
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
        default_title: SERVER_APP_BRAND,
        default_icon: {
          '16': 'icons/icon-16.png',
          '48': 'icons/icon-48.png',
          '128': 'icons/icon-128.png',
        },
      },
      side_panel: {
        default_path: 'popup.html?mode=sidepanel',
      },
      options_page: 'popup.html?mode=tab',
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
      content_security_policy: {
        extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';",
      },
      web_accessible_resources: [
        {
          resources: ['assets/*', 'icons/*', 'presets/*', 'pdfjs-wasm/*', 'pdfjs-iccs/*'],
          matches: portalMatches,
        },
      ],
    };

    const zip = new JSZip();
    zip.file('manifest.json', JSON.stringify(manifest, null, 2));

    // Package the exact compiled React app as popup.html + all ./assets/*
    // Remove external render-blocking Google Fonts <link> in extension popup for instant 0ms First Paint
    const compiledHtml = fs.readFileSync(indexHtmlPath, 'utf-8');
    const extPopupHtml = compiledHtml
      .replace(/<link[^>]+fonts\.(?:googleapis|gstatic)\.com[^>]*>\s*/gi, '')
      .replace(
        '</head>',
        `    <script src="./ext-boot.js?v=${encodeURIComponent(buildMeta.buildId)}"></script>\n  </head>`
      );
    zip.file('popup.html', extPopupHtml);
    addDirectoryToZip(zip, distExtDir, distExtDir, true);

    // External MV3-CSP-compliant boot script (zero inline JS; sets popup width, build ID & theme BEFORE first paint)
    zip.file(
      'ext-boot.js',
      `window.__SLOT_MASTER_IS_EXT__ = true;\n` +
        `window.__SLOT_MASTER_API_BASE__ = ${JSON.stringify(relayOrigin)};\n` +
        `window.__SLOT_MASTER_UPDATE_ORIGIN__ = ${JSON.stringify(updateOrigin)};\n` +
        `window.__SLOT_MASTER_BUILD_ID__ = ${JSON.stringify(buildMeta.buildId)};\n` +
        `window.__SLOT_MASTER_MANIFEST_VERSION__ = ${JSON.stringify(buildMeta.manifestVersion)};\n` +
        `window.__SLOT_MASTER_BUILT_AT__ = ${JSON.stringify(buildMeta.builtAt)};\n` +
        `(function(){try{document.documentElement.classList.add('ext-mode');var p=new URLSearchParams(location.search).get('mode');` +
        `if(p!=='window'&&p!=='tab'&&p!=='sidepanel'){document.documentElement.classList.add('ext-popup-mode');}` +
        `var raw=localStorage.getItem('ivac_pro_prefs_v1');` +
        `if(raw){var pr=JSON.parse(raw);if(pr&&pr.theme==='light'){document.documentElement.classList.remove('dark');}}` +
        `}catch(e){}})();\n`
    );

    // Guaranteed crisp PNG extension icons under icons/
    const publicDir = path.resolve(__dirname, 'public');
    for (const sz of [16, 48, 128]) {
      const iconPath = path.join(publicDir, `icon-${sz}.png`);
      if (fs.existsSync(iconPath)) {
        zip.file(`icons/icon-${sz}.png`, fs.readFileSync(iconPath));
      }
    }

    // Seed user's exact profiles, prefs, bridge, and IVAC catalog
    zip.file('presets/profiles.json', JSON.stringify(enrichedProfiles, null, 2));
    zip.file(
      'presets/prefs.json',
      JSON.stringify(
        opts.prefsInput && typeof opts.prefsInput === 'object' ? opts.prefsInput : {},
        null,
        2
      )
    );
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
          buildId: buildMeta.buildId,
          builtAt: buildMeta.builtAt,
          defaultPairingCode: String(enrichedProfiles[0]?.androidPairingCode || ''),
          pollIntervalMs: 2000,
          profilePairingCodes: Object.fromEntries(
            enrichedProfiles.map((p) => [String(p.id || ''), String(p.androidPairingCode || '')])
          ),
        },
        null,
        2
      )
    );

    // Live MV3 Service Worker + IVAC Content Script + README
    zip.file('background.js', getExtensionBackgroundJs(relayOrigin));
    zip.file('content.js', getExtensionContentJs());
    zip.file('README.md', getExtensionReadmeMd());

    const zipBuffer = await zip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
      compressionOptions: {level: 6},
    });
    return {zipBuffer, buildMeta};
  }

  function sendExtensionZipResponse(
    res: Response,
    zipBuffer: Buffer,
    buildMeta: {buildId: string; manifestVersion: string; builtAt: string}
  ) {
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('X-Extension-Build-Id', buildMeta.buildId);
    res.setHeader('X-Extension-Manifest-Version', buildMeta.manifestVersion);
    res.setHeader('X-Extension-Built-At', buildMeta.builtAt);
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="Slot-Master-Pro-Extension.zip"'
    );
    res.send(zipBuffer);
  }

  function resolveRequestOrigin(req: Request): string | undefined {
    const host = (req.get('x-forwarded-host') || req.get('host') || '').trim();
    if (!host || /^(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i.test(host)) {
      return undefined;
    }
    const proto = (req.get('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim();
    return `${proto}://${host}`;
  }

  // Preflight-free GET endpoint for 1-click direct folder updates & browser-tab downloads
  app.get('/api/extension/download-zip', async (req: Request, res: Response) => {
    try {
      const forceRebuild = req.query.force === '1';
      const reqOrigin = resolveRequestOrigin(req);
      const relayOriginInput =
        typeof req.query.relayOrigin === 'string' ? req.query.relayOrigin : reqOrigin;
      const rawOriginInput =
        typeof req.query.rawOrigin === 'string' ? req.query.rawOrigin : reqOrigin;
      const {zipBuffer, buildMeta} = await buildExtensionZipPackage({
        forceRebuild,
        relayOriginInput,
        rawOriginInput,
      });
      sendExtensionZipResponse(res, zipBuffer, buildMeta);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to package extension ZIP.';
      console.error('[extension/download-zip] error:', msg);
      res.status(500).json({ok: false, error: msg});
    }
  });

  // Direct public zero-login download route for Slot-Master-Pro-Extension.zip (always fresh + CORS enabled)
  app.options('/Slot-Master-Pro-Extension.zip', (req: Request, res: Response) => {
    const origin = req.headers.origin;
    res.setHeader('Access-Control-Allow-Origin', origin || '*');
    if (origin) {
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader(
      'Access-Control-Expose-Headers',
      'X-Extension-Build-Id, X-Extension-Manifest-Version, X-Extension-Built-At, Content-Disposition'
    );
    res.status(204).end();
  });

  app.get('/Slot-Master-Pro-Extension.zip', async (req: Request, res: Response) => {
    try {
      const origin = req.headers.origin;
      res.setHeader('Access-Control-Allow-Origin', origin || '*');
      if (origin) {
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Vary', 'Origin');
      }
      res.setHeader(
        'Access-Control-Expose-Headers',
        'X-Extension-Build-Id, X-Extension-Manifest-Version, X-Extension-Built-At, Content-Disposition'
      );
      const reqOrigin = resolveRequestOrigin(req);
      const {zipBuffer, buildMeta} = await buildExtensionZipPackage({
        forceRebuild: false,
        relayOriginInput: reqOrigin,
        rawOriginInput: reqOrigin,
      });
      sendExtensionZipResponse(res, zipBuffer, buildMeta);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to serve extension ZIP.';
      console.error('[Slot-Master-Pro-Extension.zip] error:', msg);
      res.status(500).json({ok: false, error: msg});
    }
  });

  // Accepts both application/json and preflight-free text/plain JSON payloads
  app.post(
    '/api/extension/build-zip',
    express.json({limit: '12mb', type: ['application/json', 'text/plain']}),
    async (req: Request, res: Response) => {
      try {
        const body = (req.body && typeof req.body === 'object'
          ? req.body
          : {}) as Record<string, unknown>;
        const forceRebuild = req.query.force === '1' || body.forceRebuild === true;
        const reqOrigin = resolveRequestOrigin(req);
        const {zipBuffer, buildMeta} = await buildExtensionZipPackage({
          forceRebuild,
          relayOriginInput:
            typeof body.relayOrigin === 'string' ? body.relayOrigin : reqOrigin,
          rawOriginInput:
            typeof body.rawOrigin === 'string' ? body.rawOrigin : reqOrigin,
          profilesInput: body.profiles,
          prefsInput: body.prefs,
        });
        sendExtensionZipResponse(res, zipBuffer, buildMeta);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to package extension ZIP.';
        console.error('[extension/build-zip] error:', msg);
        res.status(500).json({ok: false, error: msg});
      }
    }
  );

  // ---- Signed Chrome Extension Subscription Pass & 1-PC/1-Browser/1-Tab Session Guard ----
  const OWNER_ADMIN_EMAIL = '017rasel@gmail.com';
  const SUB_PASS_SECRET =
    process.env.SUBSCRIPTION_TOKEN_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
  const revokedExtUids = new Set<string>();
  const forcedLogoutAtMsByUid = new Map<string, number>();

  interface LiveQuotaOverride {
    allowMultiBrowser: boolean;
    maxBrowsers: number;
    allowMultiTab: boolean;
    maxTabs: number;
    updatedAtMs: number;
  }

  interface ActiveSessionState {
    boundDeviceId: string;
    boundDeviceLabel: string;
    devices: Map<string, {label: string; lastSeenMs: number}>;
    tabs: Map<string, {deviceId: string; lastSeenMs: number}>;
  }

  const liveQuotaOverrides = new Map<string, LiveQuotaOverride>();
  const activeSessionsByUid = new Map<string, ActiveSessionState>();
  const DEVICE_LEASE_TTL_MS = 90_000;
  const TAB_LEASE_TTL_MS = 65_000;

  function getOrCreateSessionState(uid: string): ActiveSessionState {
    let state = activeSessionsByUid.get(uid);
    if (!state) {
      state = {
        boundDeviceId: '',
        boundDeviceLabel: '',
        devices: new Map(),
        tabs: new Map(),
      };
      activeSessionsByUid.set(uid, state);
    }
    const now = Date.now();
    for (const [dId, info] of state.devices.entries()) {
      if (now - info.lastSeenMs > DEVICE_LEASE_TTL_MS) {
        state.devices.delete(dId);
      }
    }
    for (const [tId, info] of state.tabs.entries()) {
      if (now - info.lastSeenMs > TAB_LEASE_TTL_MS) {
        state.tabs.delete(tId);
      }
    }
    return state;
  }

  interface FirebaseConfigFile {
    projectId: string;
    apiKey: string;
    firestoreDatabaseId: string;
  }

  function loadFirebaseConfigFile(): FirebaseConfigFile | null {
    try {
      const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
      if (!fs.existsSync(cfgPath)) return null;
      return JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as FirebaseConfigFile;
    } catch {
      return null;
    }
  }

  async function verifyFirebaseIdTokenOnServer(idToken: string): Promise<{
    uid: string;
    email: string;
    emailVerified: boolean;
    displayName: string;
  } | null> {
    const cfg = loadFirebaseConfigFile();
    if (!cfg?.apiKey || !idToken || idToken.length > 4096) return null;
    try {
      const resp = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(cfg.apiKey)}`,
        {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({idToken}),
        }
      );
      if (!resp.ok) return null;
      const data = (await resp.json()) as {
        users?: Array<{
          localId?: string;
          email?: string;
          emailVerified?: boolean;
          displayName?: string;
        }>;
      };
      const user = data.users?.[0];
      if (!user?.localId || !user?.email) return null;
      return {
        uid: user.localId,
        email: user.email,
        emailVerified: Boolean(user.emailVerified),
        displayName: user.displayName || user.email.split('@')[0],
      };
    } catch {
      return null;
    }
  }

  interface SubscriberEntitlement {
    status: string;
    planId: string;
    expiresAtMs: number;
    allowMultiBrowser: boolean;
    maxBrowsers: number;
    allowMultiTab: boolean;
    maxTabs: number;
    boundDeviceId: string;
    boundDeviceLabel: string;
  }

  async function fetchSubscriberEntitlementViaCallerToken(
    uid: string,
    idToken: string
  ): Promise<SubscriberEntitlement | null> {
    const cfg = loadFirebaseConfigFile();
    if (!cfg?.projectId || !cfg?.firestoreDatabaseId) return null;
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) return null;
    try {
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        cfg.projectId
      )}/databases/${encodeURIComponent(
        cfg.firestoreDatabaseId
      )}/documents/subscriptions/${encodeURIComponent(uid)}`;
      const resp = await fetch(url, {
        method: 'GET',
        headers: {Authorization: `Bearer ${idToken}`},
      });
      if (!resp.ok) return null;
      const docData = (await resp.json()) as {
        fields?: Record<
          string,
          {
            stringValue?: string;
            integerValue?: string;
            doubleValue?: number;
            booleanValue?: boolean;
          }
        >;
      };
      const fields = docData.fields;
      if (!fields) return null;
      const status = fields.status?.stringValue || '';
      const planId = fields.planId?.stringValue || 'monthly';
      const expiresRaw =
        fields.expiresAtMs?.integerValue ?? fields.expiresAtMs?.doubleValue ?? 0;
      const expiresAtMs = Number(expiresRaw);
      if (!Number.isFinite(expiresAtMs)) return null;
      const rawMaxBrowsers = Number(
        fields.maxBrowsers?.integerValue ?? fields.maxBrowsers?.doubleValue ?? 1
      );
      const rawMaxTabs = Number(
        fields.maxTabs?.integerValue ?? fields.maxTabs?.doubleValue ?? 1
      );
      const allowMultiBrowser =
        typeof fields.allowMultiBrowser?.booleanValue === 'boolean'
          ? fields.allowMultiBrowser.booleanValue
          : rawMaxBrowsers > 1;
      const allowMultiTab =
        typeof fields.allowMultiTab?.booleanValue === 'boolean'
          ? fields.allowMultiTab.booleanValue
          : rawMaxTabs > 1;
      const maxBrowsers = allowMultiBrowser
        ? Math.max(2, Math.min(20, Math.round(rawMaxBrowsers || 2)))
        : 1;
      const maxTabs = allowMultiTab
        ? Math.max(2, Math.min(20, Math.round(rawMaxTabs || 2)))
        : 1;
      return {
        status,
        planId,
        expiresAtMs,
        allowMultiBrowser,
        maxBrowsers,
        allowMultiTab,
        maxTabs,
        boundDeviceId: fields.boundDeviceId?.stringValue || '',
        boundDeviceLabel: fields.boundDeviceLabel?.stringValue || '',
      };
    } catch {
      return null;
    }
  }

  interface ExtPassPayload {
    uid: string;
    email: string;
    displayName: string;
    role: 'admin' | 'subscriber';
    planId: string;
    expiresAtMs: number;
    allowMultiBrowser: boolean;
    maxBrowsers: number;
    allowMultiTab: boolean;
    maxTabs: number;
    issuedAtMs: number;
  }

  function signExtPassPayload(payload: ExtPassPayload): string {
    const bodyB64 = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
    const sig = crypto
      .createHmac('sha256', SUB_PASS_SECRET)
      .update(bodyB64)
      .digest('base64url');
    return `SMPPASS.${bodyB64}.${sig}`;
  }

  function verifySignedExtPassToken(token: string): ExtPassPayload | null {
    if (typeof token !== 'string' || !token.startsWith('SMPPASS.') || token.length > 2048) {
      return null;
    }
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [, bodyB64, sigB64] = parts;
    const expectedSig = crypto
      .createHmac('sha256', SUB_PASS_SECRET)
      .update(bodyB64)
      .digest('base64url');
    const sigBuf = Buffer.from(sigB64);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    try {
      const parsed = JSON.parse(Buffer.from(bodyB64, 'base64url').toString('utf-8')) as Partial<ExtPassPayload>;
      if (
        !parsed.uid ||
        !parsed.email ||
        !parsed.expiresAtMs ||
        parsed.expiresAtMs <= Date.now()
      ) {
        return null;
      }
      if (revokedExtUids.has(parsed.uid)) {
        return null;
      }
      const forcedLogoutAt = forcedLogoutAtMsByUid.get(parsed.uid) || 0;
      const tokenIssuedAt = Number(parsed.issuedAtMs || 0);
      if (forcedLogoutAt > 0 && tokenIssuedAt <= forcedLogoutAt) {
        return null;
      }
      const isAdminRole = parsed.role === 'admin';
      const override = !isAdminRole ? liveQuotaOverrides.get(parsed.uid) : undefined;
      const allowMultiBrowser = isAdminRole
        ? true
        : override
        ? override.allowMultiBrowser
        : Boolean(parsed.allowMultiBrowser);
      const maxBrowsers = isAdminRole
        ? 20
        : override
        ? override.maxBrowsers
        : allowMultiBrowser
        ? Math.max(2, Math.min(20, Number(parsed.maxBrowsers) || 2))
        : 1;
      const allowMultiTab = isAdminRole
        ? true
        : override
        ? override.allowMultiTab
        : Boolean(parsed.allowMultiTab);
      const maxTabs = isAdminRole
        ? 20
        : override
        ? override.maxTabs
        : allowMultiTab
        ? Math.max(2, Math.min(20, Number(parsed.maxTabs) || 2))
        : 1;
      return {
        uid: parsed.uid,
        email: parsed.email,
        displayName: parsed.displayName || parsed.email,
        role: isAdminRole ? 'admin' : 'subscriber',
        planId: parsed.planId || 'monthly',
        expiresAtMs: parsed.expiresAtMs,
        allowMultiBrowser,
        maxBrowsers,
        allowMultiTab,
        maxTabs,
        issuedAtMs: parsed.issuedAtMs || Date.now(),
      };
    } catch {
      return null;
    }
  }

  app.post('/api/subscription/issue-ext-pass', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization || '';
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!idToken) {
      res.status(401).json({ok: false, error: 'Missing authentication token.'});
      return;
    }

    const verifiedUser = await verifyFirebaseIdTokenOnServer(idToken);
    if (!verifiedUser || !verifiedUser.emailVerified) {
      res.status(401).json({ok: false, error: 'Invalid or unverified Google account.'});
      return;
    }

    const nowMs = Date.now();
    const isOwner = verifiedUser.email.toLowerCase() === OWNER_ADMIN_EMAIL.toLowerCase();

    let role: 'admin' | 'subscriber' = 'subscriber';
    let planId = 'monthly';
    let expiresAtMs = 0;
    let allowMultiBrowser = false;
    let maxBrowsers = 1;
    let allowMultiTab = false;
    let maxTabs = 1;

    if (isOwner) {
      role = 'admin';
      planId = 'lifetime';
      expiresAtMs = nowMs + 30 * 86_400_000;
      allowMultiBrowser = true;
      maxBrowsers = 20;
      allowMultiTab = true;
      maxTabs = 20;
      revokedExtUids.delete(verifiedUser.uid);
    } else {
      const entitlement = await fetchSubscriberEntitlementViaCallerToken(
        verifiedUser.uid,
        idToken
      );
      if (!entitlement || entitlement.status !== 'active' || entitlement.expiresAtMs <= nowMs) {
        res
          .status(403)
          .json({ok: false, error: 'No active subscription found for this account.'});
        return;
      }
      role = 'subscriber';
      planId = entitlement.planId;
      expiresAtMs = Math.min(entitlement.expiresAtMs, nowMs + 30 * 86_400_000);
      allowMultiBrowser = entitlement.allowMultiBrowser;
      maxBrowsers = entitlement.maxBrowsers;
      allowMultiTab = entitlement.allowMultiTab;
      maxTabs = entitlement.maxTabs;
      revokedExtUids.delete(verifiedUser.uid);
      liveQuotaOverrides.set(verifiedUser.uid, {
        allowMultiBrowser,
        maxBrowsers,
        allowMultiTab,
        maxTabs,
        updatedAtMs: nowMs,
      });
    }

    const passToken = signExtPassPayload({
      uid: verifiedUser.uid,
      email: verifiedUser.email,
      displayName: verifiedUser.displayName,
      role,
      planId,
      expiresAtMs,
      allowMultiBrowser,
      maxBrowsers,
      allowMultiTab,
      maxTabs,
      issuedAtMs: nowMs,
    });

    res.json({
      ok: true,
      passToken,
      expiresAtMs,
      role,
      planId,
      allowMultiBrowser,
      maxBrowsers,
      allowMultiTab,
      maxTabs,
    });
  });

  app.post('/api/subscription/verify-ext-pass', (req: Request, res: Response) => {
    const passToken = typeof req.body?.passToken === 'string' ? req.body.passToken.trim() : '';
    const verified = verifySignedExtPassToken(passToken);
    if (!verified) {
      res.status(403).json({
        ok: false,
        error: 'Extension Access Pass is invalid, expired, or revoked.',
      });
      return;
    }
    res.json({ok: true, payload: verified});
  });

  app.post('/api/subscription/session-claim', async (req: Request, res: Response) => {
    const deviceId =
      typeof req.body?.deviceId === 'string' ? req.body.deviceId.trim().slice(0, 128) : '';
    const deviceLabel =
      typeof req.body?.deviceLabel === 'string'
        ? req.body.deviceLabel.trim().slice(0, 120)
        : 'Browser';
    const tabSessionId =
      typeof req.body?.tabSessionId === 'string'
        ? req.body.tabSessionId.trim().slice(0, 128)
        : '';
    const forceTakeover = Boolean(req.body?.forceTakeover);
    const passToken =
      typeof req.body?.passToken === 'string' ? req.body.passToken.trim() : '';

    if (
      !/^[a-zA-Z0-9_-]{8,128}$/.test(deviceId) ||
      !/^[a-zA-Z0-9_-]{8,128}$/.test(tabSessionId)
    ) {
      res.status(400).json({ok: false, error: 'Invalid device or tab session ID.'});
      return;
    }

    let uid = '';
    let isAdminCaller = false;
    let allowMultiBrowser = false;
    let maxBrowsers = 1;
    let allowMultiTab = false;
    let maxTabs = 1;
    let firestoreBoundDeviceId = '';
    let firestoreBoundDeviceLabel = '';

    const authHeader = req.headers.authorization || '';
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (idToken) {
      const verifiedUser = await verifyFirebaseIdTokenOnServer(idToken);
      if (!verifiedUser || !verifiedUser.emailVerified) {
        res.status(401).json({ok: false, error: 'Unauthorized session.'});
        return;
      }
      uid = verifiedUser.uid;
      isAdminCaller = verifiedUser.email.toLowerCase() === OWNER_ADMIN_EMAIL.toLowerCase();
      if (!isAdminCaller) {
        const entitlement = await fetchSubscriberEntitlementViaCallerToken(uid, idToken);
        if (!entitlement || entitlement.status !== 'active' || entitlement.expiresAtMs <= Date.now()) {
          res.status(403).json({ok: false, code: 'SUBSCRIPTION_INACTIVE', error: 'Subscription inactive.'});
          return;
        }
        allowMultiBrowser = entitlement.allowMultiBrowser;
        maxBrowsers = entitlement.maxBrowsers;
        allowMultiTab = entitlement.allowMultiTab;
        maxTabs = entitlement.maxTabs;
        firestoreBoundDeviceId = entitlement.boundDeviceId;
        firestoreBoundDeviceLabel = entitlement.boundDeviceLabel;
      }
    } else if (passToken) {
      const verified = verifySignedExtPassToken(passToken);
      if (!verified) {
        res.status(403).json({ok: false, code: 'PASS_INVALID', error: 'Invalid or expired pass.'});
        return;
      }
      uid = verified.uid;
      isAdminCaller = verified.role === 'admin';
      allowMultiBrowser = verified.allowMultiBrowser;
      maxBrowsers = verified.maxBrowsers;
      allowMultiTab = verified.allowMultiTab;
      maxTabs = verified.maxTabs;
    } else {
      res.status(401).json({ok: false, error: 'Authentication required.'});
      return;
    }

    if (isAdminCaller) {
      res.json({
        ok: true,
        isAdmin: true,
        allowMultiBrowser: true,
        maxBrowsers: 20,
        allowMultiTab: true,
        maxTabs: 20,
        activeBrowsers: 1,
        activeTabs: 1,
      });
      return;
    }

    const state = getOrCreateSessionState(uid);
    const now = Date.now();

    // Enforce single-PC / single-browser permanent binding when multi-browser is NOT permitted by Admin
    if (!allowMultiBrowser || maxBrowsers <= 1) {
      const primaryBoundId = firestoreBoundDeviceId || state.boundDeviceId;
      const primaryBoundLabel = firestoreBoundDeviceLabel || state.boundDeviceLabel || 'Authorized Browser';
      if (primaryBoundId && primaryBoundId !== deviceId) {
        res.status(403).json({
          ok: false,
          code: 'BROWSER_LOCKED_OTHER_DEVICE',
          boundDeviceLabel: primaryBoundLabel,
          maxBrowsers: 1,
          maxTabs,
          error:
            'This subscription is locked to 1 PC / 1 Browser. Admin permission is required to use multiple browsers or reset device binding.',
        });
        return;
      }
      if (!state.boundDeviceId) {
        state.boundDeviceId = deviceId;
        state.boundDeviceLabel = deviceLabel;
      }
    }

    // Check concurrent browser count
    if (!state.devices.has(deviceId) && state.devices.size >= maxBrowsers) {
      res.status(403).json({
        ok: false,
        code: 'BROWSER_LIMIT_EXCEEDED',
        activeBrowsers: state.devices.size,
        maxBrowsers,
        maxTabs,
        error: `Active browser limit reached (${state.devices.size}/${maxBrowsers}). Admin permission is required for additional browsers.`,
      });
      return;
    }

    // Optional same-device tab takeover (lets user recover cleanly if another tab in the same browser is stale)
    if (forceTakeover) {
      for (const [existingTabId, info] of state.tabs.entries()) {
        if (info.deviceId === deviceId && existingTabId !== tabSessionId) {
          state.tabs.delete(existingTabId);
        }
      }
    }

    // Check concurrent tab count
    if (!state.tabs.has(tabSessionId) && state.tabs.size >= maxTabs) {
      res.status(403).json({
        ok: false,
        code: 'TAB_LIMIT_EXCEEDED',
        activeTabs: state.tabs.size,
        maxTabs,
        maxBrowsers,
        error: `Active tab limit reached (${state.tabs.size}/${maxTabs}). Admin permission is required to run multiple tabs simultaneously.`,
      });
      return;
    }

    state.devices.set(deviceId, {label: deviceLabel, lastSeenMs: now});
    state.tabs.set(tabSessionId, {deviceId, lastSeenMs: now});

    res.json({
      ok: true,
      allowMultiBrowser,
      maxBrowsers,
      allowMultiTab,
      maxTabs,
      activeBrowsers: state.devices.size,
      activeTabs: state.tabs.size,
      boundDeviceLabel: state.boundDeviceLabel || firestoreBoundDeviceLabel || deviceLabel,
    });
  });

  app.post('/api/subscription/session-release', (req: Request, res: Response) => {
    const uid = typeof req.body?.uid === 'string' ? req.body.uid.trim() : '';
    const tabSessionId =
      typeof req.body?.tabSessionId === 'string' ? req.body.tabSessionId.trim() : '';
    if (uid && tabSessionId) {
      const state = activeSessionsByUid.get(uid);
      if (state) {
        state.tabs.delete(tabSessionId);
      }
    }
    res.json({ok: true});
  });

  app.post('/api/subscription/admin-sync-quota', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization || '';
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const verifiedUser = idToken ? await verifyFirebaseIdTokenOnServer(idToken) : null;
    if (
      !verifiedUser ||
      !verifiedUser.emailVerified ||
      verifiedUser.email.toLowerCase() !== OWNER_ADMIN_EMAIL.toLowerCase()
    ) {
      res.status(403).json({ok: false, error: 'Admin authorization required.'});
      return;
    }

    const targetUid = typeof req.body?.uid === 'string' ? req.body.uid.trim() : '';
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(targetUid)) {
      res.status(400).json({ok: false, error: 'Invalid target UID.'});
      return;
    }

    const allowMultiBrowser = Boolean(req.body?.allowMultiBrowser);
    const maxBrowsers = allowMultiBrowser
      ? Math.max(2, Math.min(20, Math.round(Number(req.body?.maxBrowsers) || 2)))
      : 1;
    const allowMultiTab = Boolean(req.body?.allowMultiTab);
    const maxTabs = allowMultiTab
      ? Math.max(2, Math.min(20, Math.round(Number(req.body?.maxTabs) || 2)))
      : 1;
    const resetDeviceBinding = Boolean(req.body?.resetDeviceBinding);

    liveQuotaOverrides.set(targetUid, {
      allowMultiBrowser,
      maxBrowsers,
      allowMultiTab,
      maxTabs,
      updatedAtMs: Date.now(),
    });

    const state = activeSessionsByUid.get(targetUid);
    if (state && resetDeviceBinding) {
      state.boundDeviceId = '';
      state.boundDeviceLabel = '';
      state.devices.clear();
      state.tabs.clear();
    }

    res.json({ok: true, uid: targetUid, allowMultiBrowser, maxBrowsers, allowMultiTab, maxTabs});
  });

  app.post('/api/subscription/revoke-uid', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization || '';
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const verifiedUser = idToken ? await verifyFirebaseIdTokenOnServer(idToken) : null;
    if (
      !verifiedUser ||
      !verifiedUser.emailVerified ||
      verifiedUser.email.toLowerCase() !== OWNER_ADMIN_EMAIL.toLowerCase()
    ) {
      res.status(403).json({ok: false, error: 'Admin authorization required.'});
      return;
    }

    const targetUid = typeof req.body?.uid === 'string' ? req.body.uid.trim() : '';
    const revoked = Boolean(req.body?.revoked);
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(targetUid)) {
      res.status(400).json({ok: false, error: 'Invalid target UID.'});
      return;
    }
    if (revoked) {
      revokedExtUids.add(targetUid);
      activeSessionsByUid.delete(targetUid);
    } else {
      revokedExtUids.delete(targetUid);
    }
    res.json({ok: true, uid: targetUid, revoked});
  });

  app.post('/api/subscription/force-logout', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization || '';
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const verifiedUser = idToken ? await verifyFirebaseIdTokenOnServer(idToken) : null;
    if (
      !verifiedUser ||
      !verifiedUser.emailVerified ||
      verifiedUser.email.toLowerCase() !== OWNER_ADMIN_EMAIL.toLowerCase()
    ) {
      res.status(403).json({ok: false, error: 'Admin authorization required.'});
      return;
    }

    const targetUid = typeof req.body?.uid === 'string' ? req.body.uid.trim() : '';
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(targetUid)) {
      res.status(400).json({ok: false, error: 'Invalid target UID.'});
      return;
    }

    const nowMs = Date.now();
    forcedLogoutAtMsByUid.set(targetUid, nowMs);
    activeSessionsByUid.delete(targetUid);
    res.json({ok: true, uid: targetUid, forceLogoutAtMs: nowMs});
  });

  // ---- Payment Confirmation Email Notification (Admin-Authenticated) ----
  const emailRateLimits = new Map<string, {count: number; resetAt: number}>();
  const EMAIL_RATE_MAX = 20;
  function checkEmailRateLimit(ip: string): boolean {
    const now = Date.now();
    const entry = emailRateLimits.get(ip);
    if (!entry || now > entry.resetAt) {
      emailRateLimits.set(ip, {count: 1, resetAt: now + RATE_WINDOW_MS});
      return true;
    }
    if (entry.count >= EMAIL_RATE_MAX) return false;
    entry.count += 1;
    return true;
  }

  function escapeHtmlText(raw: string): string {
    return raw
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeSingleLine(raw: unknown, maxLen = 160): string {
    if (typeof raw !== 'string') return '';
    return raw.replace(/[\r\n\0]+/g, ' ').trim().slice(0, maxLen);
  }

  function isSafeEmailAddress(email: string): boolean {
    if (!email || email.length > 200 || /[\r\n,;\s<>]/.test(email)) return false;
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
  }

  function getConfiguredEmailProvider(): 'smtp' | 'resend' | null {
    if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
      return 'smtp';
    }
    if (process.env.RESEND_API_KEY) {
      return 'resend';
    }
    return null;
  }

  app.get('/api/subscription/email-status', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization || '';
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const verifiedUser = idToken ? await verifyFirebaseIdTokenOnServer(idToken) : null;
    if (
      !verifiedUser ||
      !verifiedUser.emailVerified ||
      verifiedUser.email.toLowerCase() !== OWNER_ADMIN_EMAIL.toLowerCase()
    ) {
      res.status(403).json({ok: false, error: 'Admin authorization required.'});
      return;
    }
    const provider = getConfiguredEmailProvider();
    res.json({ok: true, configured: Boolean(provider), provider});
  });

  app.post('/api/subscription/send-approval-email', async (req: Request, res: Response) => {
    const ip = req.ip || 'unknown';
    if (!checkEmailRateLimit(ip)) {
      res.status(429).json({ok: false, error: 'Too many email requests. Please wait a moment.'});
      return;
    }

    const authHeader = req.headers.authorization || '';
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const verifiedUser = idToken ? await verifyFirebaseIdTokenOnServer(idToken) : null;
    if (
      !verifiedUser ||
      !verifiedUser.emailVerified ||
      verifiedUser.email.toLowerCase() !== OWNER_ADMIN_EMAIL.toLowerCase()
    ) {
      res.status(403).json({ok: false, error: 'Admin authorization required.'});
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const toEmail = sanitizeSingleLine(body.toEmail, 200);
    if (!isSafeEmailAddress(toEmail)) {
      res.status(400).json({ok: false, error: 'Valid recipient email address is required.'});
      return;
    }

    const displayName = sanitizeSingleLine(body.displayName, 120) || toEmail.split('@')[0] || 'User';
    const planName = sanitizeSingleLine(body.planName, 120) || 'Subscription';
    const durationLabel = sanitizeSingleLine(body.durationLabel, 80) || '30 days';
    const paymentMethod = sanitizeSingleLine(body.paymentMethod, 80) || 'Payment';
    const transactionId = sanitizeSingleLine(body.transactionId, 80);
    const amountBdt = Math.max(0, Math.min(10_000_000, Math.round(Number(body.amountBdt) || 0)));
    const maxBrowsers = Math.max(1, Math.min(20, Math.round(Number(body.maxBrowsers) || 1)));
    const maxTabs = Math.max(1, Math.min(20, Math.round(Number(body.maxTabs) || 1)));
    const isTrial = Boolean(body.isTrial);
    const expiresAtMs = Number(body.expiresAtMs) || 0;
    const expiryDateText =
      expiresAtMs > 0
        ? new Date(expiresAtMs).toLocaleString('en-GB', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })
        : durationLabel;

    const portalUrl = (
      process.env.APP_URL ||
      'https://ais-pre-2dbncrn7wj7ufgxnr5pyhz-984495279464.asia-southeast1.run.app'
    ).replace(/\/+$/, '');

    const subject = isTrial
      ? `${SERVER_APP_BRAND} — পরীক্ষামূলক ট্রায়াল অনুমোদিত / Trial Access Approved`
      : `${SERVER_APP_BRAND} — পেমেন্ট কনফার্ম ও সাবস্ক্রিপশন চালু হয়েছে / Payment Confirmed`;

    const plainText = [
      `আসসালামু আলাইকুম ${displayName},`,
      '',
      isTrial
        ? `আপনার ${SERVER_APP_BRAND} পরীক্ষামূলক ট্রায়াল অ্যাক্সেস অনুমোদিত হয়েছে।`
        : `আপনার পেমেন্ট সফলভাবে রিসিভ ও কনফার্ম হয়েছে এবং আপনার ${SERVER_APP_BRAND} সাবস্ক্রিপশন চালু করা হয়েছে।`,
      '',
      `প্যাকেজ / Package: ${planName}`,
      `মেয়াদ / Duration: ${durationLabel}`,
      !isTrial && amountBdt > 0 ? `পরিমাণ / Amount: ৳${amountBdt.toLocaleString()}` : '',
      !isTrial && paymentMethod ? `পেমেন্ট মাধ্যম / Method: ${paymentMethod}` : '',
      !isTrial && transactionId && transactionId !== 'LOGIN_APPROVAL' && transactionId !== 'TRIAL_REQUEST'
        ? `Transaction ID: ${transactionId}`
        : '',
      `অনুমোদিত ব্রাউজার ও ট্যাব / Access: ${maxBrowsers} Browser / ${maxTabs} Tab`,
      `মেয়াদ শেষ / Valid Until: ${expiryDateText}`,
      '',
      `এখনই লগইন করে ব্যবহার শুরু করুন: ${portalUrl}`,
      '',
      'ধন্যবাদ,',
      `${SERVER_APP_BRAND} Support`,
    ]
      .filter(Boolean)
      .join('\n');

    const safeName = escapeHtmlText(displayName);
    const safePlan = escapeHtmlText(planName);
    const safeDuration = escapeHtmlText(durationLabel);
    const safeMethod = escapeHtmlText(paymentMethod);
    const safeTrx = escapeHtmlText(transactionId);
    const safeExpiry = escapeHtmlText(expiryDateText);
    const safePortal = escapeHtmlText(portalUrl);

    const htmlBody = `<!doctype html>
<html lang="bn">
  <body style="margin:0;padding:24px;background:#f1f5f9;font-family:Segoe UI,Arial,sans-serif;color:#0f172a;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
      <div style="background:#0f172a;padding:20px 24px;color:#ffffff;">
        <div style="font-size:12px;letter-spacing:0.06em;text-transform:uppercase;color:#34d399;font-weight:700;">
          ${SERVER_APP_BRAND}
        </div>
        <h1 style="margin:6px 0 0;font-size:20px;line-height:1.3;">
          ${isTrial ? 'পরীক্ষামূলক ট্রায়াল অনুমোদিত হয়েছে' : 'পেমেন্ট কনফার্ম ও সাবস্ক্রিপশন চালু হয়েছে'}
        </h1>
      </div>
      <div style="padding:24px;font-size:14px;line-height:1.65;color:#334155;">
        <p style="margin-top:0;">আসসালামু আলাইকুম <strong>${safeName}</strong>,</p>
        <p>
          ${
            isTrial
              ? 'আপনার পরীক্ষামূলক ট্রায়াল অ্যাক্সেস অ্যাডমিন কর্তৃক অনুমোদিত হয়েছে। এখন আপনি অ্যাপের সব ফিচার ব্যবহার করতে পারবেন।'
              : 'আপনার পেমেন্ট সফলভাবে রিসিভ ও যাচাই সম্পন্ন হয়েছে। আপনার অ্যাকাউন্টের সাবস্ক্রিপশন এখন সক্রিয় রয়েছে।'
          }
        </p>
        <table style="width:100%;border-collapse:collapse;margin:18px 0;font-size:13px;border:1px solid #e2e8f0;border-radius:8px;">
          <tr>
            <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;color:#64748b;">প্যাকেজ / Plan</td>
            <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font-weight:700;color:#0f172a;">${safePlan}</td>
          </tr>
          <tr>
            <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;color:#64748b;">মেয়াদ / Duration</td>
            <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font-weight:700;color:#0f172a;">${safeDuration}</td>
          </tr>
          ${
            !isTrial && amountBdt > 0
              ? `<tr>
            <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;color:#64748b;">পরিমাণ / Amount</td>
            <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font-weight:700;color:#059669;">৳${amountBdt.toLocaleString()}</td>
          </tr>`
              : ''
          }
          ${
            !isTrial && safeMethod
              ? `<tr>
            <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;color:#64748b;">মাধ্যম / Method</td>
            <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font-weight:600;color:#0f172a;">${safeMethod}</td>
          </tr>`
              : ''
          }
          ${
            !isTrial && safeTrx && safeTrx !== 'LOGIN_APPROVAL' && safeTrx !== 'TRIAL_REQUEST'
              ? `<tr>
            <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;color:#64748b;">Transaction ID</td>
            <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font-family:monospace;font-weight:700;color:#0f172a;">${safeTrx}</td>
          </tr>`
              : ''
          }
          <tr>
            <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;color:#64748b;">ডিভাইস সীমা / Quotas</td>
            <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font-weight:600;color:#0f172a;">${maxBrowsers} Browser · ${maxTabs} Tab</td>
          </tr>
          <tr>
            <td style="padding:10px 12px;color:#64748b;">মেয়াদ শেষ / Valid Until</td>
            <td style="padding:10px 12px;font-weight:700;color:#0f172a;">${safeExpiry}</td>
          </tr>
        </table>
        <div style="margin:22px 0 8px;">
          <a href="${safePortal}" style="display:inline-block;background:#059669;color:#ffffff;text-decoration:none;font-weight:700;padding:11px 20px;border-radius:8px;font-size:13px;">
            ড্যাশবোর্ড খুলুন / Open Dashboard
          </a>
        </div>
        <p style="margin-top:20px;font-size:12px;color:#64748b;">
          ধন্যবাদান্তে,<br />${SERVER_APP_BRAND} টিম
        </p>
      </div>
    </div>
  </body>
</html>`;

    const provider = getConfiguredEmailProvider();
    if (!provider) {
      res.json({
        ok: true,
        sent: false,
        configured: false,
        subject,
        plainText,
        error:
          'SMTP or Resend credentials are not configured yet. Add SMTP_HOST, SMTP_USER, SMTP_PASS (or RESEND_API_KEY) in Secrets.',
      });
      return;
    }

    try {
      if (provider === 'smtp') {
        const port = Number(process.env.SMTP_PORT || 587);
        const transporter = nodemailer.createTransport({
          host: process.env.SMTP_HOST,
          port: Number.isFinite(port) ? port : 587,
          secure: port === 465,
          auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
          },
          connectionTimeout: 10_000,
          greetingTimeout: 10_000,
          socketTimeout: 15_000,
        });
        const fromAddress =
          process.env.SMTP_FROM || `${SERVER_APP_BRAND} <${process.env.SMTP_USER}>`;
        await transporter.sendMail({
          from: fromAddress,
          to: toEmail,
          subject,
          text: plainText,
          html: htmlBody,
        });
        res.json({ok: true, sent: true, configured: true, provider: 'smtp'});
        return;
      }

      // Resend REST API fallback
      const resendFrom =
        process.env.RESEND_FROM || `${SERVER_APP_BRAND} <onboarding@resend.dev>`;
      const resendResp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({
          from: resendFrom,
          to: [toEmail],
          subject,
          text: plainText,
          html: htmlBody,
        }),
      });
      if (!resendResp.ok) {
        const errText = await resendResp.text().catch(() => '');
        res.status(502).json({
          ok: false,
          sent: false,
          configured: true,
          provider: 'resend',
          error: `Email provider returned HTTP ${resendResp.status}${errText ? `: ${errText.slice(0, 120)}` : ''}`,
        });
        return;
      }
      res.json({ok: true, sent: true, configured: true, provider: 'resend'});
    } catch (err) {
      res.status(502).json({
        ok: false,
        sent: false,
        configured: true,
        provider,
        error: err instanceof Error ? err.message.slice(0, 180) : 'Email delivery failed.',
      });
    }
  });

  // ---- Static / Vite Middleware ----
  if (!isProduction) {
    process.env.DISABLE_HMR = 'true';
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });

    // When HMR is disabled in preview iframe environments, serve a WebSocket-free
    // @vite/client stub that keeps CSS style injection working cleanly.
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.type('application/javascript');
      res.send(`
const styleSheets = new Map();
export function updateStyle(id, content) {
  if (typeof document === 'undefined') return;
  let style = styleSheets.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
    styleSheets.set(id, style);
  }
  style.textContent = content;
}
export function removeStyle(id) {
  if (typeof document === 'undefined') return;
  const style = styleSheets.get(id);
  if (style) {
    document.head.removeChild(style);
    styleSheets.delete(id);
  }
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
const BaseElement = typeof HTMLElement !== 'undefined' ? HTMLElement : class {};
export class ErrorOverlay extends BaseElement {}
if (typeof HTMLElement !== 'undefined' && typeof customElements !== 'undefined' && !customElements.get('vite-error-overlay')) {
  customElements.define('vite-error-overlay', ErrorOverlay);
}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`${SERVER_APP_BRAND} server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
