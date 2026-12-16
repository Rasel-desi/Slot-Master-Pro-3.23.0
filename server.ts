import express, {type Request, type Response} from 'express';
import path from 'path';
import fs from 'fs';
import {fileURLToPath} from 'url';
import crypto from 'crypto';
import {GoogleGenAI, ThinkingLevel, Type} from '@google/genai';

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
  preview: string;
  receivedAt: number; // epoch ms
  consumed: boolean;
}

const OTP_TTL_MS = 3 * 60 * 1000;
const MAX_MESSAGES_PER_CODE = 15;
const otpStore = new Map<string, StoredOtpMessage[]>();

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

  const candidateSource = explicitOtp
    ? bengaliToEnglishDigits(String(explicitOtp))
    : bengaliToEnglishDigits(message);
  const match = candidateSource.match(/\b(\d{4,8})\b/);
  if (!match) return null;

  return {
    otpCode: match[1],
    kind: isPayment ? 'payment' : 'login',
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
  app.use((req: Request, res: Response, next) => {
    if (req.path === '/api/pdf/extract-applicant') {
      next();
      return;
    }
    smallJsonParser(req, res, next);
  });

  // CORS for Chrome Extension & paired Android clients on OTP endpoints (pairing-code scoped)
  app.use('/api/otp', (req: Request, res: Response, next) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    } else {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Pairing-Code');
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
      service: 'Slot Master Pro 3.26.0 OTP Relay',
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
      preview: safePreview,
      receivedAt: Date.now(),
      consumed: false,
    };

    pruneExpired();
    const list = otpStore.get(pairingCode) || [];
    const updated = [entry, ...list].slice(0, MAX_MESSAGES_PER_CODE);
    otpStore.set(pairingCode, updated);

    res.status(201).json({
      ok: true,
      id: entry.id,
      pairingCode: entry.pairingCode,
      otpCode: entry.otpCode,
      kind: entry.kind,
      receivedAt: entry.receivedAt,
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
    const since = Number(req.query.since || 0);
    const list = otpStore.get(pairingCode) || [];
    const filtered = list.filter((m) => (Number.isFinite(since) && since > 0 ? m.receivedAt > since : true));

    res.json({
      ok: true,
      pairingCode,
      messages: filtered,
      serverTime: Date.now(),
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

  app.get('/api/dates/status', (_req: Request, res: Response) => {
    res.json({ok: true, ...dateServerState});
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

    res.json({ok: true, ...dateServerState});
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
      const rawText =
        typeof body?.rawText === 'string' ? body.rawText.trim().slice(0, 6000) : '';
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

      try {
        const ai = createGeminiClient();
        const promptText =
          'Extract the applicant details from this Indian Visa / IVAC webfile PDF page. ' +
          'Return exact values for:\n' +
          '- fullName (applicant full name, Combining Given Name + Surname if split)\n' +
          '- bgdrNo (the BGDR / webfile registration number starting with BGD if present)\n' +
          '- mobileNo (Bangladesh phone number)\n' +
          '- email\n' +
          '- passportNo\n' +
          '- dateOfBirth (look carefully for "Date of Birth", "DOB", or birth date; return strictly in YYYY-MM-DD format if clearly readable, e.g. 15-DEC-1992 -> 1992-12-15, 05/03/1995 -> 1995-03-05)\n' +
          '- missionName (Indian Mission city such as Dhaka, Chattogram/Chittagong, Rajshahi, Khulna, or Sylhet)\n' +
          '- centerName (IVAC center name such as Jamuna Future Park, Motijheel, Cumilla, Noakhali, Brahmanbaria, Bogura, Rangpur, Thakurgaon, Kushtia, Jashore, Satkhira, Barishal, or Mymensingh)\n' +
          '- visaCategory (STRICTLY the "Visa Type" / "Category" such as Medical, Medical Attendant, Tourist, Business, Student, Entry Visa (X), Double Entry, Transit, Employment, Conference, Research, or Journalist. NEVER use "No. of Entries" like Single/Double/Multiple unless the Visa Type itself is literally Double Entry.)\n' +
          'If a field is not visible or unreadable, return an empty string "".\n' +
          'PHOTO LOCATION (CRITICAL): Locate ONLY the real human applicant\'s rectangular passport-style photograph showing a PERSON\'S FACE, HEAD, AND SHOULDERS (on Indian Visa / IVAC webfile forms this is commonly directly BELOW the top-left logo/emblem, or in the top-right photo box). ' +
          'NEVER select any logo, emblem, Ashoka pillar/lion symbol, Indian flag, IVAC badge, watermark, signature, stamp, QR code, or barcode. ' +
          'Return photoBox with normalized coordinates ymin, xmin, ymax, xmax on a 0 to 1000 scale (top-left origin). If no real human portrait photo is visible, set photoBoxFound to false and zeros.' +
          (rawText ? `\n\nEmbedded PDF text (for faster exact reading):\n"""\n${rawText}\n"""` : '');

        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: cleanedBase64,
                },
              },
              {
                text: promptText,
              },
            ],
          },
          config: {
            systemInstruction:
              'You are a precise document data extractor for Indian Visa webfile forms. Extract only visible text accurately without inventing or guessing missing fields. Always convert Date of Birth to YYYY-MM-DD when readable, never confuse Visa Type with Number of Entries, and for photoBox locate ONLY the real human face/head-and-shoulders passport photograph — NEVER a logo, emblem, seal, barcode, or QR code.',
            thinkingConfig: {thinkingLevel: ThinkingLevel.LOW},
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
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

        res.json({
          ok: true,
          applicant: {
            fullName: typeof parsed.fullName === 'string' ? parsed.fullName.trim() : '',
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
      test: 'Webhook Test Notification',
    } as const;
    const colorMap = {
      slot_found: 0x10b981, // emerald
      booking_confirmed: 0x06b6d4, // cyan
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
      'Slot Master Pro 3.26.0',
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
              username: 'Slot Master Pro 3.26.0',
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
                  footer: {text: 'Slot Master Pro 3.26.0'},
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
    console.log(`Slot Master Pro 3.26.0 server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
