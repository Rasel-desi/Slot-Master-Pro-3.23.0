import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type {ApplicantPdfDetails} from '../types';
import {IVAC_MISSIONS, VISA_CATEGORIES} from '../data/ivacCatalog';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

function resolvePdfAssetDir(dirName: string): string {
  const cleanDir = dirName.replace(/^\/+|\/+$/g, '');
  try {
    const ch = (globalThis as unknown as {chrome?: {runtime?: {getURL?: (p: string) => string}}})
      .chrome;
    if (
      typeof window !== 'undefined' &&
      window.location.protocol === 'chrome-extension:' &&
      ch?.runtime?.getURL
    ) {
      return ch.runtime.getURL(`${cleanDir}/`);
    }
    if (typeof window !== 'undefined' && /^https?:$/i.test(window.location.protocol)) {
      return new URL(`/${cleanDir}/`, window.location.origin).href;
    }
  } catch {
    // Fall back to relative path
  }
  return `./${cleanDir}/`;
}

let pdfWorkerPrewarmed = false;

/**
 * Pre-fetches the PDF.js worker script on idle so the very first PDF upload has zero cold-start delay.
 */
export function prewarmPdfWorker(): void {
  if (pdfWorkerPrewarmed || typeof window === 'undefined') return;
  pdfWorkerPrewarmed = true;
  try {
    if (typeof fetch === 'function' && pdfWorkerUrl) {
      fetch(pdfWorkerUrl, {cache: 'force-cache'}).catch(() => {});
    }
  } catch {
    // Ignore prewarm errors
  }
}

interface PhotoBox {
  ymin: number;
  xmin: number;
  ymax: number;
  xmax: number;
}

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1900 || year > 2035 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function formatIso(year: number, month: number, day: number): string {
  if (!isValidCalendarDate(year, month, day)) return '';
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Normalizes any common Indian Visa / IVAC date format into YYYY-MM-DD for <input type="date">.
 * Supports:
 *  - YYYY-MM-DD / YYYY/MM/DD / YYYY.MM.DD
 *  - DD/MM/YYYY / D/M/YYYY / DD-MM-YYYY / DD.MM.YYYY
 *  - DD-DEC-1992 / 5 Jan 1995 / 15 December, 1990 / 05/MAR/1988
 *  - Dec 15, 1992 / December 5 1990
 */
export function normalizeDateToIso(raw?: string | null): string {
  if (!raw) return '';
  const clean = raw
    .replace(/^(?:dob|date\s*of\s*birth|birth\s*date|born)\s*[:\-]?\s*/i, '')
    .replace(/,/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return '';

  // YYYY-MM-DD or YYYY/MM/DD or YYYY.MM.DD
  const ymd = /^(\d{4})[/.\-\s](\d{1,2})[/.\-\s](\d{1,2})\b/.exec(clean);
  if (ymd) {
    return formatIso(Number(ymd[1]), Number(ymd[2]), Number(ymd[3]));
  }

  // DD/MM/YYYY or D-M-YYYY or DD.MM.YYYY
  const dmy = /^(\d{1,2})[/.\-\s](\d{1,2})[/.\-\s](\d{4})\b/.exec(clean);
  if (dmy) {
    const a = Number(dmy[1]);
    const b = Number(dmy[2]);
    const y = Number(dmy[3]);
    // Indian Visa forms strictly use DD/MM/YYYY unless second number > 12
    if (b > 12 && a <= 12) return formatIso(y, a, b);
    return formatIso(y, b, a);
  }

  // DD-MMM-YYYY or DD MMMM YYYY
  const dMonY = /^(\d{1,2})[/.\-\s]+([a-zA-Z]{3,9})[/.\-\s]+(\d{4})\b/.exec(clean);
  if (dMonY) {
    const m = MONTH_MAP[dMonY[2].toLowerCase()];
    if (m) return formatIso(Number(dMonY[3]), m, Number(dMonY[1]));
  }

  // MMM DD YYYY
  const monDY = /^([a-zA-Z]{3,9})[/.\-\s]+(\d{1,2})[/.\-\s]+(\d{4})\b/.exec(clean);
  if (monDY) {
    const m = MONTH_MAP[monDY[1].toLowerCase()];
    if (m) return formatIso(Number(monDY[3]), m, Number(monDY[2]));
  }

  return '';
}

export async function computeBlobSha256(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function cropPhotoFromCanvas(
  sourceCanvas: HTMLCanvasElement,
  box: PhotoBox
): string | null {
  const sw = sourceCanvas.width;
  const sh = sourceCanvas.height;

  const padY = Math.round(((box.ymax - box.ymin) / 1000) * sh * 0.04);
  const padX = Math.round(((box.xmax - box.xmin) / 1000) * sw * 0.04);

  const sx = Math.max(0, Math.round((box.xmin / 1000) * sw) - padX);
  const sy = Math.max(0, Math.round((box.ymin / 1000) * sh) - padY);
  const ex = Math.min(sw, Math.round((box.xmax / 1000) * sw) + padX);
  const ey = Math.min(sh, Math.round((box.ymax / 1000) * sh) + padY);
  const cw = ex - sx;
  const ch = ey - sy;

  if (cw < 24 || ch < 24) return null;

  const maxDim = 220;
  const ratio = Math.min(1, maxDim / Math.max(cw, ch));
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(cw * ratio));
  out.height = Math.max(1, Math.round(ch * ratio));

  const ctx = out.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(sourceCanvas, sx, sy, cw, ch, 0, 0, out.width, out.height);
  return out.toDataURL('image/jpeg', 0.8);
}

function scaleCanvasDownIfNeeded(src: HTMLCanvasElement, maxDim = 900): HTMLCanvasElement {
  const longest = Math.max(src.width, src.height);
  if (longest <= maxDim) return src;
  const ratio = maxDim / longest;
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(src.width * ratio));
  out.height = Math.max(1, Math.round(src.height * ratio));
  const ctx = out.getContext('2d');
  if (!ctx) return src;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(src, 0, 0, out.width, out.height);
  // Release large temporary backing store immediately
  src.width = 0;
  src.height = 0;
  return out;
}

/**
 * Safely converts a decoded pdf.js image object (ImageBitmap, Canvas, HTMLImageElement,
 * or raw pixel buffer with kind 1/2/3) into a crisp HTMLCanvasElement.
 * Handles high-resolution DSLR/phone passport photos without dropping them.
 */
function pdfImageObjToCanvas(imgObj: unknown): HTMLCanvasElement | null {
  if (!imgObj || typeof imgObj !== 'object') return null;
  const obj = imgObj as {
    width?: number;
    height?: number;
    data?: Uint8ClampedArray | Uint8Array;
    kind?: number;
    bitmap?: ImageBitmap;
  };

  const w = Number(obj.width || 0);
  const h = Number(obj.height || 0);
  if (w < 45 || h < 45) return null;

  const targetMax = 900;
  const canDrawDirect =
    (typeof ImageBitmap !== 'undefined' && (obj.bitmap instanceof ImageBitmap || imgObj instanceof ImageBitmap)) ||
    imgObj instanceof HTMLCanvasElement ||
    imgObj instanceof HTMLImageElement;

  try {
    // 1. Direct draw for ImageBitmap / Canvas / HTMLImageElement — scales high-res images in one pass!
    if (canDrawDirect) {
      const ratio = Math.min(1, targetMax / Math.max(w, h));
      const dw = Math.max(1, Math.round(w * ratio));
      const dh = Math.max(1, Math.round(h * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = dw;
      canvas.height = dh;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, dw, dh);
      if (typeof ImageBitmap !== 'undefined' && obj.bitmap instanceof ImageBitmap) {
        ctx.drawImage(obj.bitmap, 0, 0, dw, dh);
        return canvas;
      }
      if (typeof ImageBitmap !== 'undefined' && imgObj instanceof ImageBitmap) {
        ctx.drawImage(imgObj, 0, 0, dw, dh);
        return canvas;
      }
      ctx.drawImage(imgObj as CanvasImageSource, 0, 0, dw, dh);
      return canvas;
    }

    // 2. Raw decoded pixel buffer (kind: 1=GRAYSCALE_1BPP, 2=RGB_24BPP, 3=RGBA_32BPP)
    const raw = obj.data;
    if (!raw || raw.length === 0) return null;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    const imgData = ctx.createImageData(w, h);
    const dst = imgData.data;
    const pixels = w * h;

    if (raw.length === pixels * 4) {
      dst.set(raw);
    } else if (raw.length === pixels * 3) {
      for (let i = 0, j = 0; i < pixels; i++, j += 3) {
        const k = i * 4;
        dst[k] = raw[j];
        dst[k + 1] = raw[j + 1];
        dst[k + 2] = raw[j + 2];
        dst[k + 3] = 255;
      }
    } else if (raw.length === pixels) {
      for (let i = 0; i < pixels; i++) {
        const k = i * 4;
        const v = raw[i];
        dst[k] = v;
        dst[k + 1] = v;
        dst[k + 2] = v;
        dst[k + 3] = 255;
      }
    } else if (obj.kind === 1) {
      // 1-bit monochrome mask/barcode — skip since barcodes aren't portrait photos
      return null;
    } else {
      return null;
    }
    ctx.putImageData(imgData, 0, 0);
    return scaleCanvasDownIfNeeded(canvas, targetMax);
  } catch {
    return null;
  }
}

interface ExtractedImageCandidate {
  canvas: HTMLCanvasElement;
  box: PhotoBox; // normalized 0..1000 top-left origin on the rendered page
  dataUrl: string | null;
}

type Matrix6 = [number, number, number, number, number, number];

function multiplyMatrix(m1: Matrix6, m2: Matrix6): Matrix6 {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function transformPoint(m: Matrix6, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

function computeBoxIoU(a: PhotoBox, b: PhotoBox): number {
  const iy1 = Math.max(a.ymin, b.ymin);
  const ix1 = Math.max(a.xmin, b.xmin);
  const iy2 = Math.min(a.ymax, b.ymax);
  const ix2 = Math.min(a.xmax, b.xmax);
  const iw = Math.max(0, ix2 - ix1);
  const ih = Math.max(0, iy2 - iy1);
  const inter = iw * ih;
  if (inter <= 0) return 0;
  const areaA = Math.max(1, (a.ymax - a.ymin) * (a.xmax - a.xmin));
  const areaB = Math.max(1, (b.ymax - b.ymin) * (b.xmax - b.xmin));
  return inter / (areaA + areaB - inter);
}

function computeBoxCenterDistance(a: PhotoBox, b: PhotoBox): number {
  const ax = (a.xmin + a.xmax) / 2;
  const ay = (a.ymin + a.ymax) / 2;
  const bx = (b.xmin + b.xmax) / 2;
  const by = (b.ymin + b.ymax) / 2;
  return Math.hypot(ax - bx, ay - by);
}

function isFullPageBackgroundBox(box: PhotoBox): boolean {
  const boxW = box.xmax - box.xmin;
  const boxH = box.ymax - box.ymin;
  return boxW > 820 && boxH > 820;
}

/**
 * Checks whether a candidate sits on the upper-left side AND there is another image
 * directly ABOVE it (the classic Indian Visa layout: logo/emblem on top-left,
 * applicant passport photo directly underneath the logo!).
 */
function hasLogoAboveOnTopLeft(
  cand: ExtractedImageCandidate,
  allCandidates: ExtractedImageCandidate[]
): boolean {
  const cx = (cand.box.xmin + cand.box.xmax) / 2;
  const cy = (cand.box.ymin + cand.box.ymax) / 2;
  if (cx > 500 || cy > 560) return false;
  return allCandidates.some((other) => {
    if (other === cand || isFullPageBackgroundBox(other.box)) return false;
    const ocx = (other.box.xmin + other.box.xmax) / 2;
    const ocy = (other.box.ymin + other.box.ymax) / 2;
    const horizontalOverlap =
      Math.min(other.box.xmax, cand.box.xmax) - Math.max(other.box.xmin, cand.box.xmin) > -40;
    const clearlyAbove = other.box.ymin < cand.box.ymin - 15 && ocy < cy - 35;
    const inTopLeftHeader = ocx <= 500 && ocy <= 260;
    return horizontalOverlap && clearlyAbove && inTopLeftHeader;
  });
}

/**
 * Checks whether another portrait-like image sits directly BELOW this top-left image
 * (meaning this upper image is the header logo/emblem, NOT the applicant photo).
 */
function isHeaderLogoAbovePhoto(
  cand: ExtractedImageCandidate,
  allCandidates: ExtractedImageCandidate[]
): boolean {
  const cx = (cand.box.xmin + cand.box.xmax) / 2;
  const cy = (cand.box.ymin + cand.box.ymax) / 2;
  if (cx > 500 || cy > 260) return false;
  return allCandidates.some((other) => {
    if (other === cand || isFullPageBackgroundBox(other.box)) return false;
    const ocx = (other.box.xmin + other.box.xmax) / 2;
    const ocy = (other.box.ymin + other.box.ymax) / 2;
    const oW = other.box.xmax - other.box.xmin;
    const oH = other.box.ymax - other.box.ymin;
    if (oW < 45 || oH < 50) return false;
    const aspect = other.canvas.width / Math.max(1, other.canvas.height);
    if (aspect < 0.42 || aspect > 1.55) return false;
    const horizontalOverlap =
      Math.min(other.box.xmax, cand.box.xmax) - Math.max(other.box.xmin, cand.box.xmin) > -40;
    const clearlyBelow = other.box.ymin > cand.box.ymin + 15 && ocy > cy + 35 && ocy <= 560;
    return ocx <= 500 && horizontalOverlap && clearlyBelow;
  });
}

/**
 * Estimates whether a candidate image looks like a real human passport photograph
 * rather than a government emblem, company logo, Indian flag, barcode, or QR code.
 * Prioritizes the applicant photo placed BELOW the top-left logo on Indian Visa forms,
 * as well as top-right receipt photos, and works with high-resolution studio photos.
 */
function scoreHumanPortraitCandidate(
  cand: ExtractedImageCandidate,
  allCandidates: ExtractedImageCandidate[] = []
): number {
  const canvas = cand.canvas;
  const w = canvas.width;
  const h = canvas.height;
  if (w < 45 || h < 45) return -1;

  const boxW = cand.box.xmax - cand.box.xmin;
  const boxH = cand.box.ymax - cand.box.ymin;
  // Reject only true full-page background scans or tiny icons (keep large high-res passport photos!)
  if (isFullPageBackgroundBox(cand.box) || boxW < 30 || boxH < 35) return -1;

  const aspect = w / h;
  if (aspect > 1.55 || aspect < 0.42) return -1;

  const sampleSize = 32;
  const sCanvas = document.createElement('canvas');
  sCanvas.width = sampleSize;
  sCanvas.height = sampleSize;
  const sCtx = sCanvas.getContext('2d');
  if (!sCtx) return -1;
  sCtx.drawImage(canvas, 0, 0, sampleSize, sampleSize);
  const data = sCtx.getImageData(0, 0, sampleSize, sampleSize).data;

  let skinCenterCount = 0;
  let centerTotal = 0;
  let edgeWhiteCount = 0;
  let edgeTotal = 0;
  let highSatNeonCount = 0;
  let binaryCount = 0;
  let midToneCount = 0;
  let colorSpreadCount = 0;
  const total = sampleSize * sampleSize;

  for (let y = 0; y < sampleSize; y++) {
    for (let x = 0; x < sampleSize; x++) {
      const i = (y * sampleSize + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC - minC;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      if (lum < 25 || lum > 238) binaryCount += 1;
      if (lum >= 30 && lum <= 228) midToneCount += 1;
      if (sat > 14) colorSpreadCount += 1;
      // Vector logos/flags have sharp blocks of super-saturated neon/primary colors
      if (sat > 155) highSatNeonCount += 1;

      const isEdge = x < 2 || x >= sampleSize - 2 || y < 2 || y >= sampleSize - 2;
      if (isEdge) {
        edgeTotal += 1;
        if (r > 236 && g > 236 && b > 236) edgeWhiteCount += 1;
      }

      // Central face ellipse (head/face region of a passport photo)
      const inFaceRegion =
        x >= 6 && x <= sampleSize - 7 && y >= 4 && y <= sampleSize - 8;
      if (inFaceRegion) {
        centerTotal += 1;
        // Broad human skin-tone range across warm, neutral, and cool studio lighting
        const isSkin =
          r > 65 &&
          g > 38 &&
          b > 20 &&
          r >= g - 2 &&
          r >= b - 4 &&
          r - b >= 10 &&
          sat < 145;
        if (isSkin) skinCenterCount += 1;
      }
    }
  }

  const skinRatio = centerTotal > 0 ? skinCenterCount / centerTotal : 0;
  const edgeWhiteRatio = edgeTotal > 0 ? edgeWhiteCount / edgeTotal : 0;
  const neonRatio = highSatNeonCount / total;
  const binaryRatio = binaryCount / total;
  const midRatio = midToneCount / total;
  const colorRatio = colorSpreadCount / total;

  const isStackedBelowLogo =
    allCandidates.length > 0 && hasLogoAboveOnTopLeft(cand, allCandidates);
  const isStackedAbovePhoto =
    allCandidates.length > 0 && isHeaderLogoAbovePhoto(cand, allCandidates);

  // Reject pure black-and-white barcodes / QR codes / empty white boxes
  // (allow greyscale/faded portraits if explicitly stacked directly below the top-left logo!)
  if (!isStackedBelowLogo && binaryRatio > 0.9 && colorRatio < 0.05) return -1;
  if (midRatio < 0.05) return -1;
  // Reject flat neon vector logos/flags
  if (neonRatio > 0.34) return -1;

  const centerX = (cand.box.xmin + cand.box.xmax) / 2;
  const centerY = (cand.box.ymin + cand.box.ymax) / 2;

  let score = 0;

  if (isStackedAbovePhoto) {
    // Upper image stacked directly above a portrait on the top-left is the header logo/emblem!
    score -= 110;
  } else if (isStackedBelowLogo) {
    // Primary Indian Visa layout: applicant passport photo RIGHT BELOW the top-left logo!
    score += 88;
  } else if (centerX <= 460 && centerY > 140 && centerY <= 540) {
    // Left-side below-logo passport photo zone (even when logo is vector/drawn rather than raster!)
    score += 68;
  } else if (centerX >= 520 && centerY <= 480) {
    // Alternate IVAC receipt layout: top-right passport photo zone
    score += 52;
  } else if (centerX <= 460 && centerY <= 135) {
    // Very top-left header logo strip (emblem/flag)
    score -= 90;
  } else if (centerY >= 700) {
    // Bottom barcode / footer seal zone
    score -= 55;
  } else if (centerY <= 520) {
    score += 18;
  }

  // Real human face skin density in center
  score += Math.min(60, skinRatio * 150);

  // Classic passport photo aspect ratio: 35x45mm (~0.78) and 2x2" square (~1.0)
  if (aspect >= 0.65 && aspect <= 1.12) score += 28;
  else if (aspect >= 0.52 && aspect <= 1.28) score += 12;

  // Slight penalty only for obvious cutout vector emblems (white border + zero skin)
  if (!isStackedBelowLogo && edgeWhiteRatio > 0.75 && skinRatio < 0.04) score -= 35;
  if (colorRatio > 0.18 && skinRatio > 0.06) score += 15;
  score += Math.min(18, midRatio * 25);

  return score;
}

/**
 * Uses Chromium's built-in offline FaceDetector API (zero quota, zero network)
 * across ALL embedded PDF image XObjects (including high-res photos and the photo
 * directly below the top-left logo) to pick the exact human portrait.
 */
async function detectFaceCandidateLocally(
  candidates: ExtractedImageCandidate[]
): Promise<ExtractedImageCandidate | null> {
  if (typeof window === 'undefined' || !('FaceDetector' in window)) return null;
  try {
    const FaceDetectorCtor = (
      window as unknown as {
        FaceDetector: new (opts?: {fastMode?: boolean; maxDetectedFaces?: number}) => {
          detect: (img: HTMLCanvasElement) => Promise<Array<{boundingBox?: DOMRectReadOnly}>>;
        };
      }
    ).FaceDetector;
    const detector = new FaceDetectorCtor({fastMode: true, maxDetectedFaces: 2});
    const ranked = [...candidates]
      .filter((c) => c.canvas.width >= 45 && c.canvas.height >= 45 && !isFullPageBackgroundBox(c.box))
      .sort(
        (a, b) =>
          scoreHumanPortraitCandidate(b, candidates) -
          scoreHumanPortraitCandidate(a, candidates)
      );

    for (const cand of ranked) {
      // Skip only the confirmed header logo sitting directly ABOVE another portrait photo on top-left
      if (isHeaderLogoAbovePhoto(cand, candidates)) continue;
      const cx = (cand.box.xmin + cand.box.xmax) / 2;
      const cy = (cand.box.ymin + cand.box.ymax) / 2;
      // Skip only the extreme top-left emblem strip
      if (cx <= 400 && cy <= 115) continue;

      const faces = await detector.detect(cand.canvas).catch(() => []);
      if (faces.length > 0) return cand;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Uses Chromium's built-in offline FaceDetector API directly on the full PDF page canvas
 * (handles scanned PDFs and high-res photos even when Gemini server quota is exhausted!).
 * Favors the Indian Visa photo zone directly BELOW the top-left logo (and also supports top-right).
 */
async function detectFaceCropOnFullCanvas(
  canvas: HTMLCanvasElement
): Promise<string | null> {
  if (typeof window === 'undefined' || !('FaceDetector' in window)) return null;
  try {
    const FaceDetectorCtor = (
      window as unknown as {
        FaceDetector: new (opts?: {fastMode?: boolean; maxDetectedFaces?: number}) => {
          detect: (img: HTMLCanvasElement) => Promise<Array<{boundingBox?: DOMRectReadOnly}>>;
        };
      }
    ).FaceDetector;
    const detector = new FaceDetectorCtor({fastMode: true, maxDetectedFaces: 4});
    const faces = await detector.detect(canvas).catch(() => []);
    if (faces.length === 0) return null;

    const ranked = faces
      .filter((f) => f.boundingBox && f.boundingBox.width >= 20 && f.boundingBox.height >= 20)
      .filter((f) => {
        const b = f.boundingBox!;
        const cx = (b.x + b.width / 2) / canvas.width;
        const cy = (b.y + b.height / 2) / canvas.height;
        // Exclude only the extreme top-left emblem strip (e.g., Ashoka pillar logo)
        return !(cx < 0.38 && cy < 0.11);
      })
      .sort((a, b) => {
        const ba = a.boundingBox!;
        const bb = b.boundingBox!;
        const scoreZone = (r: DOMRectReadOnly) => {
          const cx = (r.x + r.width / 2) / canvas.width;
          const cy = (r.y + r.height / 2) / canvas.height;
          if (cx <= 0.5 && cy >= 0.13 && cy <= 0.55) return 2200; // Below top-left logo zone!
          if (cx >= 0.52 && cy <= 0.5) return 1800; // Top-right fallback zone
          return 0;
        };
        return (
          scoreZone(bb) + bb.width * bb.height - (scoreZone(ba) + ba.width * ba.height)
        );
      });

    const best = ranked[0]?.boundingBox;
    if (!best) return null;

    // Expand face box to passport-style head + shoulders framing
    const padX = best.width * 0.55;
    const padTop = best.height * 0.45;
    const padBottom = best.height * 0.95;
    const sx = Math.max(0, Math.round(best.x - padX));
    const sy = Math.max(0, Math.round(best.y - padTop));
    const ex = Math.min(canvas.width, Math.round(best.x + best.width + padX));
    const ey = Math.min(canvas.height, Math.round(best.y + best.height + padBottom));
    const cw = ex - sx;
    const ch = ey - sy;
    if (cw < 30 || ch < 30) return null;

    const maxDim = 300;
    const ratio = Math.min(1, maxDim / Math.max(cw, ch));
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(cw * ratio));
    out.height = Math.max(1, Math.round(ch * ratio));
    const ctx = out.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(canvas, sx, sy, cw, ch, 0, 0, out.width, out.height);
    return out.toDataURL('image/jpeg', 0.88);
  } catch {
    return null;
  }
}

function canvasToPortraitDataUrl(canvas: HTMLCanvasElement): string | null {
  const maxDim = 300;
  const ratio = Math.min(1, maxDim / Math.max(canvas.width, canvas.height));
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(canvas.width * ratio));
  out.height = Math.max(1, Math.round(canvas.height * ratio));
  const ctx = out.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(canvas, 0, 0, out.width, out.height);
  return out.toDataURL('image/jpeg', 0.88);
}

/**
 * Extracts all embedded raster images from page 1 along with their exact rendered
 * normalized bounding box (0..1000 top-left origin) by tracking the PDF CTM stack
 * including Form XObjects.
 */
async function extractImageCandidatesFromPage(
  page: pdfjsLib.PDFPageProxy
): Promise<ExtractedImageCandidate[]> {
  try {
    const opList = await page.getOperatorList();
    const baseViewport = page.getViewport({scale: 1});
    const vpMatrix = baseViewport.transform as Matrix6;
    const pageW = Math.max(1, baseViewport.width);
    const pageH = Math.max(1, baseViewport.height);

    const ctmStack: Matrix6[] = [];
    let ctm: Matrix6 = [1, 0, 0, 1, 0, 0];
    const results: ExtractedImageCandidate[] = [];
    const seenPositions = new Set<string>();

    const recordCandidate = (imgObj: unknown, currentCtm: Matrix6) => {
      const canvas = pdfImageObjToCanvas(imgObj);
      if (!canvas) return;
      const combined = multiplyMatrix(vpMatrix, currentCtm);
      const p0 = transformPoint(combined, 0, 0);
      const p1 = transformPoint(combined, 1, 0);
      const p2 = transformPoint(combined, 0, 1);
      const p3 = transformPoint(combined, 1, 1);
      const minX = Math.min(p0[0], p1[0], p2[0], p3[0]);
      const maxX = Math.max(p0[0], p1[0], p2[0], p3[0]);
      const minY = Math.min(p0[1], p1[1], p2[1], p3[1]);
      const maxY = Math.max(p0[1], p1[1], p2[1], p3[1]);

      const box: PhotoBox = {
        xmin: Math.max(0, Math.min(1000, (minX / pageW) * 1000)),
        ymin: Math.max(0, Math.min(1000, (minY / pageH) * 1000)),
        xmax: Math.max(0, Math.min(1000, (maxX / pageW) * 1000)),
        ymax: Math.max(0, Math.min(1000, (maxY / pageH) * 1000)),
      };
      if (box.xmax - box.xmin < 20 || box.ymax - box.ymin < 20) return;

      const posKey = `${Math.round(box.xmin / 5)}:${Math.round(box.ymin / 5)}:${Math.round(box.xmax / 5)}:${Math.round(box.ymax / 5)}`;
      if (seenPositions.has(posKey)) return;
      seenPositions.add(posKey);

      results.push({canvas, box, dataUrl: null});
    };

    const pendingNames: Array<{name: string; snapshotCtm: Matrix6}> = [];

    for (let i = 0; i < opList.fnArray.length; i++) {
      const fn = opList.fnArray[i];
      const args = opList.argsArray[i];

      if (fn === pdfjsLib.OPS.save) {
        ctmStack.push([...ctm]);
      } else if (fn === pdfjsLib.OPS.restore) {
        ctm = ctmStack.pop() || [1, 0, 0, 1, 0, 0];
      } else if (fn === pdfjsLib.OPS.paintFormXObjectBegin) {
        ctmStack.push([...ctm]);
        if (Array.isArray(args?.[0]) && args[0].length === 6) {
          ctm = multiplyMatrix(ctm, args[0] as Matrix6);
        }
      } else if (fn === pdfjsLib.OPS.paintFormXObjectEnd) {
        ctm = ctmStack.pop() || [1, 0, 0, 1, 0, 0];
      } else if (fn === pdfjsLib.OPS.transform && Array.isArray(args) && args.length === 6) {
        ctm = multiplyMatrix(ctm, args as Matrix6);
      } else if (fn === pdfjsLib.OPS.paintInlineImageXObject && args?.[0]) {
        recordCandidate(args[0], ctm);
      } else if (
        (fn === pdfjsLib.OPS.paintImageXObject ||
          fn === pdfjsLib.OPS.paintImageXObjectRepeat) &&
        typeof args?.[0] === 'string'
      ) {
        pendingNames.push({name: args[0], snapshotCtm: [...ctm]});
      }
    }

    // Resolve any pending XObject images in parallel with a tight 150ms cap (never sequential 1200ms stalls!)
    if (pendingNames.length > 0) {
      await Promise.all(
        pendingNames.map(async ({name, snapshotCtm}) => {
          const obj = await new Promise<unknown>((resolve) => {
            let settled = false;
            const finish = (val: unknown) => {
              if (!settled) {
                settled = true;
                resolve(val);
              }
            };
            const timer = window.setTimeout(() => finish(null), 150);
            try {
              if (page.objs.has(name)) {
                const syncVal = page.objs.get(name);
                window.clearTimeout(timer);
                finish(syncVal || null);
              } else if (page.commonObjs.has(name)) {
                const syncVal = page.commonObjs.get(name);
                window.clearTimeout(timer);
                finish(syncVal || null);
              } else {
                window.clearTimeout(timer);
                finish(null);
              }
            } catch {
              window.clearTimeout(timer);
              finish(null);
            }
          });
          if (obj) recordCandidate(obj, snapshotCtm);
        })
      );
    }

    return results;
  } catch {
    return [];
  }
}

/**
 * Extracts crisp image candidates directly from pdfjs-dist v6's native CanvasImagesTracker
 * (`render({ recordImages: true })` -> `imageCoordinates`).
 * This bypasses `page.objs` cleanup/worker issues and works identically for high-res DSLR
 * photos, CMYK, JPEG2000, SMask, Inline Images, and nested Form XObjects!
 */
function extractCandidatesFromRecordedImageCoords(
  sourceCanvas: HTMLCanvasElement,
  coords: ArrayLike<number> | null | undefined
): ExtractedImageCandidate[] {
  if (!coords || coords.length < 6) return [];
  const sw = sourceCanvas.width;
  const sh = sourceCanvas.height;
  const results: ExtractedImageCandidate[] = [];

  for (let i = 0; i + 5 < coords.length; i += 6) {
    const x0 = Number(coords[i]);
    const y0 = Number(coords[i + 1]);
    const x1 = Number(coords[i + 2]);
    const y1 = Number(coords[i + 3]);
    const x2 = Number(coords[i + 4]);
    const y2 = Number(coords[i + 5]);
    if (
      !Number.isFinite(x0) ||
      !Number.isFinite(y0) ||
      !Number.isFinite(x1) ||
      !Number.isFinite(y1) ||
      !Number.isFinite(x2) ||
      !Number.isFinite(y2)
    ) {
      continue;
    }

    const x3 = x1 + x2 - x0;
    const y3 = y1 + y2 - y0;
    const minNx = Math.max(0, Math.min(1, Math.min(x0, x1, x2, x3)));
    const maxNx = Math.max(0, Math.min(1, Math.max(x0, x1, x2, x3)));
    const minNy = Math.max(0, Math.min(1, Math.min(y0, y1, y2, y3)));
    const maxNy = Math.max(0, Math.min(1, Math.max(y0, y1, y2, y3)));

    const box: PhotoBox = {
      xmin: minNx * 1000,
      ymin: minNy * 1000,
      xmax: maxNx * 1000,
      ymax: maxNy * 1000,
    };

    const bw = box.xmax - box.xmin;
    const bh = box.ymax - box.ymin;
    if (bw < 28 || bh < 32) continue;

    // Deduplicate overlapping image draws (e.g. soft-mask + main image at same spot)
    if (results.some((r) => computeBoxIoU(r.box, box) > 0.72)) continue;

    const sx = Math.max(0, Math.round(minNx * sw));
    const sy = Math.max(0, Math.round(minNy * sh));
    const cw = Math.min(sw - sx, Math.max(1, Math.round((maxNx - minNx) * sw)));
    const ch = Math.min(sh - sy, Math.max(1, Math.round((maxNy - minNy) * sh)));
    if (cw < 36 || ch < 36) continue;

    const cropCanvas = document.createElement('canvas');
    cropCanvas.width = cw;
    cropCanvas.height = ch;
    const cCtx = cropCanvas.getContext('2d');
    if (!cCtx) continue;
    cCtx.fillStyle = '#ffffff';
    cCtx.fillRect(0, 0, cw, ch);
    cCtx.drawImage(sourceCanvas, sx, sy, cw, ch, 0, 0, cw, ch);
    results.push({canvas: cropCanvas, box, dataUrl: null});
  }

  return results;
}

/**
 * Pure-JavaScript offline photo-box detector for scanned / flattened / Print-to-PDF files
 * where the entire page is a single raster image (works in 100% of browsers without Chrome
 * flags or API quota!). Searches the Indian Visa below-top-left-logo zone first, then top-right.
 */
function detectPhotoCandidateOnRenderedCanvas(
  sourceCanvas: HTMLCanvasElement
): ExtractedImageCandidate | null {
  const sw = sourceCanvas.width;
  const sh = sourceCanvas.height;
  if (sw < 200 || sh < 200) return null;

  const dw = 220;
  const dh = Math.max(140, Math.round((sh / sw) * dw));
  const tmp = document.createElement('canvas');
  tmp.width = dw;
  tmp.height = dh;
  const ctx = tmp.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(sourceCanvas, 0, 0, dw, dh);
  const pixels = ctx.getImageData(0, 0, dw, dh).data;

  // Build 2D prefix sums for fast O(1) window evaluation
  const stride = dw + 1;
  const inkSum = new Int32Array(stride * (dh + 1));
  const richSum = new Int32Array(stride * (dh + 1));
  const skinSum = new Int32Array(stride * (dh + 1));

  for (let y = 0; y < dh; y++) {
    let rowInk = 0;
    let rowRich = 0;
    let rowSkin = 0;
    const prevRowOff = y * stride;
    const curRowOff = (y + 1) * stride;
    for (let x = 0; x < dw; x++) {
      const p = (y * dw + x) * 4;
      const r = pixels[p];
      const g = pixels[p + 1];
      const b = pixels[p + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC - minC;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      if (lum < 236 || sat > 18) rowInk += 1;
      if ((lum >= 28 && lum <= 220) || sat >= 20) rowRich += 1;
      if (r > 65 && g > 38 && b > 20 && r >= g - 2 && r >= b - 4 && r - b >= 10 && sat < 145) {
        rowSkin += 1;
      }

      inkSum[curRowOff + x + 1] = inkSum[prevRowOff + x + 1] + rowInk;
      richSum[curRowOff + x + 1] = richSum[prevRowOff + x + 1] + rowRich;
      skinSum[curRowOff + x + 1] = skinSum[prevRowOff + x + 1] + rowSkin;
    }
  }

  const rectSum = (arr: Int32Array, x1: number, y1: number, x2: number, y2: number) =>
    arr[y2 * stride + x2] - arr[y1 * stride + x2] - arr[y2 * stride + x1] + arr[y1 * stride + x1];

  // Search Zone A (below top-left logo) and Zone B (top-right photo box)
  const zones = [
    {
      name: 'below-top-left-logo',
      bonus: 35,
      minX: Math.round(dw * 0.02),
      maxX: Math.round(dw * 0.44),
      minY: Math.round(dh * 0.13),
      maxY: Math.round(dh * 0.48),
    },
    {
      name: 'top-right',
      bonus: 18,
      minX: Math.round(dw * 0.58),
      maxX: Math.round(dw * 0.98),
      minY: Math.round(dh * 0.04),
      maxY: Math.round(dh * 0.46),
    },
  ];

  let bestScore = 38;
  let bestRect: {x1: number; y1: number; x2: number; y2: number} | null = null;

  const widthFractions = [0.12, 0.15, 0.18, 0.22];
  const aspectRatios = [0.76, 0.88, 1.0];

  for (const zone of zones) {
    for (const wf of widthFractions) {
      const bw = Math.round(dw * wf);
      for (const ar of aspectRatios) {
        const bh = Math.round(bw / ar);
        if (bw < 20 || bh < 22) continue;
        for (let y1 = zone.minY; y1 + bh <= zone.maxY; y1 += 5) {
          for (let x1 = zone.minX; x1 + bw <= zone.maxX; x1 += 5) {
            const x2 = x1 + bw;
            const y2 = y1 + bh;
            const area = bw * bh;
            const inkRatio = rectSum(inkSum, x1, y1, x2, y2) / area;
            const richRatio = rectSum(richSum, x1, y1, x2, y2) / area;
            if (inkRatio < 0.32 || richRatio < 0.24) continue;

            // Check vertical continuity: real photos have dense pixels across most rows,
            // unlike printed text lines which have white horizontal gaps between lines!
            let denseRows = 0;
            const rowCount = y2 - y1;
            for (let ry = y1; ry < y2; ry++) {
              const rowInkCount = rectSum(inkSum, x1, ry, x2, ry + 1);
              if (rowInkCount >= bw * 0.26) denseRows += 1;
            }
            const continuity = denseRows / Math.max(1, rowCount);
            if (continuity < 0.74) continue;

            // Central skin check
            const cx1 = x1 + Math.round(bw * 0.18);
            const cx2 = x2 - Math.round(bw * 0.18);
            const cy1 = y1 + Math.round(bh * 0.12);
            const cy2 = y2 - Math.round(bh * 0.22);
            const centerArea = Math.max(1, (cx2 - cx1) * (cy2 - cy1));
            const skinRatio = rectSum(skinSum, cx1, cy1, cx2, cy2) / centerArea;

            const score =
              zone.bonus +
              continuity * 32 +
              richRatio * 34 +
              Math.min(45, skinRatio * 140) +
              (inkRatio > 0.45 && inkRatio < 0.96 ? 12 : 0);

            if (score > bestScore) {
              bestScore = score;
              bestRect = {x1, y1, x2, y2};
            }
          }
        }
      }
    }
  }

  if (!bestRect) return null;

  // Slightly expand the matched core window by 8% so the full head & shoulders stay framed
  const padX = Math.round((bestRect.x2 - bestRect.x1) * 0.08);
  const padY = Math.round((bestRect.y2 - bestRect.y1) * 0.08);
  const fx1 = Math.max(0, bestRect.x1 - padX);
  const fy1 = Math.max(0, bestRect.y1 - padY);
  const fx2 = Math.min(dw, bestRect.x2 + padX);
  const fy2 = Math.min(dh, bestRect.y2 + padY);

  const box: PhotoBox = {
    xmin: (fx1 / dw) * 1000,
    ymin: (fy1 / dh) * 1000,
    xmax: (fx2 / dw) * 1000,
    ymax: (fy2 / dh) * 1000,
  };

  const sx = Math.max(0, Math.round((fx1 / dw) * sw));
  const sy = Math.max(0, Math.round((fy1 / dh) * sh));
  const cw = Math.min(sw - sx, Math.max(1, Math.round(((fx2 - fx1) / dw) * sw)));
  const ch = Math.min(sh - sy, Math.max(1, Math.round(((fy2 - fy1) / dh) * sh)));
  if (cw < 40 || ch < 40) return null;

  const cropCanvas = document.createElement('canvas');
  cropCanvas.width = cw;
  cropCanvas.height = ch;
  const cCtx = cropCanvas.getContext('2d');
  if (!cCtx) return null;
  cCtx.fillStyle = '#ffffff';
  cCtx.fillRect(0, 0, cw, ch);
  cCtx.drawImage(sourceCanvas, sx, sy, cw, ch, 0, 0, cw, ch);

  return {canvas: cropCanvas, box, dataUrl: null};
}

/**
 * Picks the best matching native embedded XObject for a Gemini-detected human photoBox.
 * Returns null if no embedded image closely overlaps the target human face region.
 */
function pickNativeImageMatchingBox(
  candidates: ExtractedImageCandidate[],
  targetBox: PhotoBox
): string | null {
  let bestIoU = 0.42;
  let bestCand: ExtractedImageCandidate | null = null;
  for (const cand of candidates) {
    const iou = computeBoxIoU(cand.box, targetBox);
    const dist = computeBoxCenterDistance(cand.box, targetBox);
    if (iou > bestIoU && dist < 120) {
      bestIoU = iou;
      bestCand = cand;
    }
  }
  return bestCand ? canvasToPortraitDataUrl(bestCand.canvas) : null;
}

/**
 * Picks a high-confidence human portrait fallback directly from PDF candidates
 * (strictly rejects top-left logos, emblems, seals, flags, QR codes, and barcodes).
 */
function pickStrictFallbackPortrait(
  candidates: ExtractedImageCandidate[]
): string | null {
  let bestScore = 15;
  let bestCand: ExtractedImageCandidate | null = null;
  for (const cand of candidates) {
    const sc = scoreHumanPortraitCandidate(cand, candidates);
    if (sc > bestScore) {
      bestScore = sc;
      bestCand = cand;
    }
  }
  return bestCand ? canvasToPortraitDataUrl(bestCand.canvas) : null;
}

export interface PdfPhotoOption {
  id: string;
  dataUrl: string;
  score: number;
}

/**
 * Renders page 1 of a PDF and returns all usable embedded images sorted by portrait
 * likelihood for the interactive 1-click photo selector / manual crop modal.
 */
export async function extractPdfPhotoOptions(
  fileOrBlob: Blob
): Promise<{pageDataUrl: string; candidates: PdfPhotoOption[]}> {
  const {canvas, imageCandidates} = await renderPdfPageAndText(fileOrBlob, 1);
  const pageDataUrl = canvas.toDataURL('image/jpeg', 0.88);
  const mapped: PdfPhotoOption[] = [];

  imageCandidates.forEach((cand, idx) => {
    // Skip only full-page scans or ultra-wide barcodes (never drop high-res portrait photos!)
    const aspect = cand.canvas.width / Math.max(1, cand.canvas.height);
    if (aspect > 1.9 || aspect < 0.35) return;
    if (isFullPageBackgroundBox(cand.box)) return;
    const url = canvasToPortraitDataUrl(cand.canvas);
    if (!url) return;
    mapped.push({
      id: `cand-${idx}-${Math.round(cand.box.xmin)}-${Math.round(cand.box.ymin)}`,
      dataUrl: url,
      score: scoreHumanPortraitCandidate(cand, imageCandidates),
    });
  });

  mapped.sort((a, b) => b.score - a.score);
  return {pageDataUrl, candidates: mapped.slice(0, 12)};
}

const INVALID_NAME_VALUES = new Set([
  'nil',
  'n/a',
  'na',
  'none',
  'not applicable',
  'not available',
  'null',
  'blank',
  'yes',
  'no',
  'male',
  'female',
  'other',
  'transgender',
  'as in passport',
  'exactly as in passport',
  'exactly as in your passport',
  'in block letters',
  'block letters',
  'applicant',
  'applicant name',
  'applicants name',
  'full name',
  'given name',
  'given names',
  'surname',
  'last name',
  'first name',
  'bangladesh',
  'bangladeshi',
  'india',
  'indian',
  'dhaka',
  'chittagong',
  'chattogram',
  'rajshahi',
  'khulna',
  'sylhet',
  'medical',
  'tourist',
  'business',
  'student',
  'single',
  'married',
  'unmarried',
  'widowed',
  'divorced',
  'hinduism',
  'christianity',
  'buddhism',
  'personal particulars',
  'applicant details',
  'details',
  'particulars',
  'signature',
  'photo',
  'photograph',
]);

const NAME_STOP_BOUNDARY_RE =
  /(?:\n|\b(?:Have\s+you|Ever\s+changed|Changed\s+Name|Previous\s+Name|Previous\s+Surname|Surname|Given\s+Name|First\s+Name|Last\s+Name|Family\s+Name|Sex|Gender|Date\s+of\s+Birth|DOB|D\.?\s*O\.?\s*B\.?|Town|City|Place\s+of\s+Birth|Country|Nationality|Citizenship|National\s+ID|NID|Religion|Visible\s+Identification|Identification\s+Marks?|Educational|Marital|Father(?:'s)?|Mother(?:'s)?|Spouse(?:'s)?|Husband(?:'s)?|Wife(?:'s)?|Passport|Web\s*File|Webfile|Application\s*(?:Id|No|Number|Type|Form)|BGDR|Mobile|Phone|Contact\s+No|Email|E-?mail|Present\s+Address|Permanent\s+Address|Indian\s+Mission|Mission\s*(?:Office|Name|:)|IVAC|Visa\s+Type|Type\s+of\s+Visa|Visa\s+Category|Category\s+of\s+Visa|Ref(?:erence)?\s*(?:No|Name|Number|in\s+India)|Personal\s+Particulars|Applicant\s+Details|Registration|Port\s+of\s+Arrival|Expected\s+Date)\b)/i;

const FORBIDDEN_LABEL_PREFIX_RE =
  /(?:Father|Mother|Spouse|Husband|Wife|Previous|Changed|Old|Reference|Ref|Employer|Company|Hospital|Hotel|Mission|Center|Centre|Contact|Bank|School|College|University|Organi[sz]ation|Sponsor|Host|Port|Airport|Vessel|Flight|Guardian|Relative|Child|File|Emergency|Doctor|Agent|Partner)\s*(?:'s)?\s*$/i;

export function sanitizeExtractedName(raw?: string | null): string {
  if (!raw) return '';
  let val = String(raw)
    .replace(/\([^)]*(?:passport|block\s*letter|if\s*any|applicable|as\s*in)[^)]*\)/gi, ' ')
    .replace(/^(?:as\s+in\s+passport|exactly\s+as\s+in\s+(?:your\s+)?passport)\s*[:\-]?\s*/i, '');

  val = val.split(NAME_STOP_BOUNDARY_RE)[0] || '';
  val = val
    .replace(/^[\s:;\-–—.,/|()\[\]]+/, '')
    .replace(/[\s:;\-–—,|/()\[\]]+$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (!val || val.length < 2) return '';
  if (/\d|@/.test(val)) return '';
  if (!/[A-Za-z]{2,}/.test(val)) return '';

  const normalizedKey = val.toLowerCase().replace(/[^a-z/\s]/g, '').replace(/\s+/g, ' ').trim();
  if (!normalizedKey || INVALID_NAME_VALUES.has(normalizedKey)) return '';
  if (/^(?:as\s+in|exactly\s+as|same\s+as|see\s+passport|please\s+write)/i.test(normalizedKey)) {
    return '';
  }

  return val;
}

export function combineGivenAndSurname(givenRaw?: string | null, surnameRaw?: string | null): string {
  const given = sanitizeExtractedName(givenRaw);
  const surname = sanitizeExtractedName(surnameRaw);
  if (given && surname) {
    const gUp = given.toUpperCase();
    const sUp = surname.toUpperCase();
    if (
      gUp === sUp ||
      gUp.endsWith(` ${sUp}`) ||
      gUp.includes(` ${sUp} `) ||
      gUp.startsWith(`${sUp} `)
    ) {
      return given;
    }
    if (sUp.startsWith(`${gUp} `)) {
      return surname;
    }
    return `${given} ${surname}`.trim();
  }
  return given || surname || '';
}

const NEXT_LINE_LABEL_GUARD_RE =
  /^\s*(?:\d+\.?\s*)?(?:Surname|Given\s+Name|First\s+Name|Last\s+Name|Family\s+Name|Applicant(?:'s)?\s+Name|Full\s+Name|Name\s*(?:\(|[:\-–—])|Sex|Gender|Date\s+of\s+Birth|DOB|Passport|Father|Mother|Spouse|Husband|Wife|Nationality|Religion|Have\s+you|Previous|Changed|Place\s+of\s+Birth|Country|Town|City|National\s+ID|Web\s*File|Application\s+(?:Id|No))\b/i;

function readLabeledValue(lines: string[], labelRegex: RegExp, checkForbiddenPrefix = false): string {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const m = labelRegex.exec(line);
    if (!m) continue;

    if (checkForbiddenPrefix) {
      const before = line.slice(0, m.index);
      if (FORBIDDEN_LABEL_PREFIX_RE.test(before)) continue;
    }

    const afterSameLine = line.slice(m.index + m[0].length);
    const sameLineClean = sanitizeExtractedName(afterSameLine);
    if (sameLineClean) return sameLineClean;

    // If label sits on its own row (common in 2-row table headers), inspect the next line
    const remainingSame = afterSameLine.replace(/[\s:;\-–—|()]+/g, '');
    if (!remainingSame && i + 1 < lines.length) {
      const nextLine = lines[i + 1];
      if (!NEXT_LINE_LABEL_GUARD_RE.test(nextLine)) {
        const nextLineClean = sanitizeExtractedName(nextLine);
        if (nextLineClean) return nextLineClean;
      }
    }
  }
  return '';
}

function extractTwoColumnHeaderName(rawLines: string[]): string {
  const surnameLabelRe = /(?:Surname|Last\s*Name|Family\s*Name)(?:\s*\([^)]*\))*/i;
  const givenLabelRe = /(?:Given\s*Name(?:s|\(s\)|\/s)?|First\s*(?:\/\s*Given\s*)?Name)(?:\s*\([^)]*\))*/i;
  for (let i = 0; i < rawLines.length - 1; i++) {
    const line = rawLines[i];
    const sMatch = surnameLabelRe.exec(line);
    const gMatch = givenLabelRe.exec(line);
    if (!sMatch || !gMatch) continue;
    // Check that neither label has an inline value on this same header line
    const strippedHeader = line
      .replace(surnameLabelRe, '')
      .replace(givenLabelRe, '')
      .replace(/[\s:;\-–—|()\[\]/]+/g, '');
    if (strippedHeader.length > 0) continue;

    const valueRow = rawLines[i + 1].trim();
    if (!valueRow || NEXT_LINE_LABEL_GUARD_RE.test(valueRow)) continue;
    const cols = valueRow
      .split(/\t+|\s{2,}/)
      .map((c) => c.trim())
      .filter(Boolean);
    if (cols.length >= 2) {
      const [firstCol, secondCol] = cols;
      return sMatch.index < gMatch.index
        ? combineGivenAndSurname(secondCol, firstCol)
        : combineGivenAndSurname(firstCol, secondCol);
    }
  }
  return '';
}

function extractApplicantFullNameFromText(rawText: string): string {
  const lineNormalized = rawText.replace(/\r/g, '\n');
  // Restrict primary scan to the applicant personal details section (before Family / Reference sections)
  const familyCutoff = lineNormalized.search(
    /\n\s*(?:[A-Z]\.\s*)?(?:Family\s+Details|Father(?:'s)?\s+Details|Mother(?:'s)?\s+Details|Reference\s+in\s+India|Present\s+Address)/i
  );
  const applicantSectionRaw =
    familyCutoff > 40 ? lineNormalized.slice(0, familyCutoff) : lineNormalized;

  const rawLines = applicantSectionRaw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  // 0. Two-column table header row ("Surname (...)   Given Name/s (...)") followed by value row
  const fromTwoColHeader = extractTwoColumnHeaderName(rawLines);
  if (fromTwoColHeader) return fromTwoColHeader;

  const lines = rawLines.map((l) => l.replace(/[ \t]+/g, ' '));

  // 1. Standard Indian Visa Online webfile format: Surname + Given Name/s (or First Name + Last Name)
  const givenName = readLabeledValue(
    lines,
    /(?:Applicant(?:'s)?\s*)?(?:Given\s*Name(?:s|\(s\)|\/s)?|First\s*(?:\/\s*Given\s*)?Name)(?:\s*\([^)]*\))*\s*[:\-–—]?\s*/i,
    true
  );
  const surname = readLabeledValue(
    lines,
    /(?:Applicant(?:'s)?\s*)?(?:Surname|Last\s*Name|Family\s*Name)(?:\s*\([^)]*\))*\s*[:\-–—]?\s*/i,
    true
  );
  const fromParts = combineGivenAndSurname(givenName, surname);

  // 2. Single-line Full Name formats (IVAC appointment slip / summary / newer webfile header)
  const explicitFull =
    readLabeledValue(
      lines,
      /(?:Applicant(?:'s)?\s*(?:Full\s*)?Name|Full\s*Name|Name\s*of\s*(?:the\s*)?Applicant)(?:\s*\([^)]*\))*\s*[:\-–—]?\s*/i,
      true
    ) ||
    readLabeledValue(
      lines,
      /^(?:\d+\.?\s*)?Name(?:\s*\([^)]*\))*(?:\s*[:\-–—]\s*|\s+(?!(?:of\b|changed\b|in\s+passport\b|as\s+in\b|exactly\s+as\b|should\b|must\b|detail|details)))/i,
      true
    );

  // If PDF uses "Name" + "Surname" (without explicit "Given Name"), combine without losing or duplicating surname
  if (!givenName && surname && explicitFull) {
    return combineGivenAndSurname(explicitFull, surname);
  }

  if (fromParts && explicitFull) {
    const partsWords = fromParts.split(/\s+/).length;
    const explicitWords = explicitFull.split(/\s+/).length;
    if (explicitWords > partsWords) return explicitFull;
    return fromParts;
  }

  return fromParts || explicitFull || '';
}

const INVALID_VISA_TOKENS = new Set([
  'na',
  'n/a',
  'nil',
  'none',
  'null',
  'yes',
  'no',
  'single',
  'multiple',
  'triple',
  'single entry',
  'multiple entry',
  'triple entry',
  'regular',
  'regular visa',
  'regular/paper',
  'regular/paper visa',
  'regular / paper',
  'regular / paper visa',
  'regular visa application',
  'paper',
  'paper visa',
  'normal',
  'normal visa',
  'urgent',
  'online',
  'online visa',
  'offline',
  'e-visa',
  'evisa',
  'e visa',
  'indian',
  'indian visa',
  'indian visa application',
  'visa application',
  'india',
  'bangladesh',
  'bangladeshi',
  'male',
  'female',
  'applied',
  'sought',
  'visa',
  'type',
  'category',
  'duration',
  'period',
  'entries',
  'no of entries',
  'number of entries',
  'general',
  'fresh',
  'new',
  'renewal',
  'ordinary',
  'short term',
  'long term',
]);

const VISA_VALUE_STOP_RE =
  /\s{3,}|\t|\b(?:No\.?\s*of\s*Entries|Number\s*of\s*Entries|Duration\s*(?:of\s*Visa)?|Period\s*of\s*Visa|Expected\s*Date|Date\s*of\s*(?:Journey|Arrival|Issue|Expiry)|Port\s*of\s*(?:Arrival|Exit)|Places?\s*(?:likely|to\s*be\s*visited)|Indian\s*Mission|Mission(?:\s*Office)?|IVAC|Application\s*(?:Id|No)|Web\s*File|Webfile|Passport|Nationality|Sex|Gender|Validity|Valid\s*From|Fee|Visa\s*Sub[\s\-]*Type|Sub[\s\-]*Type|Sub[\s\-]*Category|Purpose\s*of\s*Visit|Purpose|Nature\s*of\s*Visa|Service\s*Required|Have\s*you\s*ever|Previous\s*Visa|Type\s*of\s*Visa|Visa\s*Type|Visa\s*Category)\b/i;

const VISA_NEXT_LINE_LABEL_RE =
  /^\s*(?:\d+\.?\s*)?(?:Type\s*of\s*Visa|Visa\s*Type|Visa\s*Category|Category\s*of\s*Visa|Visa\s*Sub[\s\-]*Type|Sub[\s\-]*Type|No\.?\s*of\s*Entries|Number\s*of\s*Entries|Duration|Period|Expected\s*Date|Port\s*of|Places?\s*likely|Purpose\s*of\s*Visit|Indian\s*Mission|IVAC|Passport|Surname|Given\s*Name|Date\s*of\s*Birth|Have\s*you|Previous\s*Visa|Reference|Declaration)\b/i;

function isRecognizedVisaValue(val: string): boolean {
  if (!val) return false;
  const cleaned = val
    .replace(/\b(single|multiple|triple)\s+entry\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return false;
  return VISA_MATCHERS.some((vm) => vm.pattern.test(cleaned));
}

function sanitizeVisaCandidate(raw?: string | null): string {
  if (!raw) return '';
  let val = String(raw).split(/\n/)[0] || '';
  val = val.split(VISA_VALUE_STOP_RE)[0] || '';
  val = val
    .replace(/^[\s:;\-–—.,/|(\[]+/, '')
    .replace(/[\s:;\-–—.,/|]+$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  // Strip unmatched trailing/leading brackets while preserving balanced groups like "(X)" or "(T-1)"
  if (val.endsWith(')') && !val.includes('(')) val = val.slice(0, -1).trim();
  if (val.startsWith('(') && !val.includes(')')) val = val.slice(1).trim();
  if (!val || (val.length < 2 && !/^[xX]$/.test(val)) || val.length > 55) return '';
  if (/^\d+(?:\s*(?:day|days|month|months|year|years))?$/i.test(val)) return '';
  const key = val.toLowerCase().replace(/[^a-z0-9/\s\-]/g, '').replace(/\s+/g, ' ').trim();
  if (!key || INVALID_VISA_TOKENS.has(key)) return '';
  if (/^(?:regular|paper|normal|online|indian)[\s/\-]*(?:paper\s*)?visa(?:\s*application)?$/i.test(key)) {
    return '';
  }
  return val;
}

function readVisaFieldFromLines(
  rawLines: string[],
  labelRe: RegExp,
  preferRecognized = true
): string {
  let fallbackCandidate = '';
  const globalFlags = labelRe.flags.includes('g') ? labelRe.flags : `${labelRe.flags}g`;

  const consider = (cand: string): string | null => {
    if (!cand) return null;
    if (isRecognizedVisaValue(cand)) return cand;
    if (!preferRecognized) return cand;
    if (!fallbackCandidate) fallbackCandidate = cand;
    return null;
  };

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    // Skip previous/old visa history lines so past trips never overwrite the current applied visa!
    if (/(?:previous|old|last|earlier|past|prior)\s*(?:indian\s*)?visa/i.test(line)) continue;

    // Scan ALL label occurrences on the same line (handles "Visa Service: REGULAR   Type of Visa: TOURIST VISA")
    const reG = new RegExp(labelRe.source, globalFlags);
    let m: RegExpExecArray | null;
    let matchedAnyOnLine = false;
    let lastAfter = '';

    while ((m = reG.exec(line)) !== null) {
      matchedAnyOnLine = true;
      const after = line.slice(m.index + m[0].length);
      lastAfter = after;

      // 1. Same-line value right after the label
      const sameLine = sanitizeVisaCandidate(after);
      const hit = consider(sameLine);
      if (hit) return hit;

      if (m[0].length === 0) reG.lastIndex++;
    }

    if (!matchedAnyOnLine) continue;

    // 2. Two-column table header row ("Type of Visa   No. of Entries" -> next row "TOURIST VISA   MULTIPLE")
    let colsHeader = line
      .split(/\t+|\s{3,}/)
      .map((c) => c.trim())
      .filter(Boolean);
    if (colsHeader.length < 2) {
      colsHeader = line
        .split(/\s{2,}/)
        .map((c) => c.trim())
        .filter(Boolean);
    }
    if (colsHeader.length >= 2 && i + 1 < rawLines.length) {
      const colIdx = colsHeader.findIndex((c) => labelRe.test(c));
      let nextCols = rawLines[i + 1]
        .split(/\t+|\s{3,}/)
        .map((c) => c.trim())
        .filter(Boolean);
      if (nextCols.length < 2) {
        nextCols = rawLines[i + 1]
          .split(/\s{2,}/)
          .map((c) => c.trim())
          .filter(Boolean);
      }
      if (colIdx >= 0 && nextCols[colIdx]) {
        const fromCol = sanitizeVisaCandidate(nextCols[colIdx]);
        const hit = consider(fromCol);
        if (hit) return hit;
      }
    }

    // 3. Label on its own row, value directly on the next line
    const remainingSame = lastAfter.replace(/[\s:;\-–—|()]+/g, '');
    if (!remainingSame && i + 1 < rawLines.length) {
      const nextLine = rawLines[i + 1];
      if (!VISA_NEXT_LINE_LABEL_RE.test(nextLine)) {
        const fromNext = sanitizeVisaCandidate(nextLine);
        const hit = consider(fromNext);
        if (hit) return hit;
      }
    }
  }
  return fallbackCandidate;
}

export function extractVisaCategoryFromText(rawText: string): string {
  // Normalize wrapped 2-line labels like "Type of\nVisa" -> "Type of Visa"
  const lineNormalized = rawText
    .replace(/\r/g, '\n')
    .replace(/\bType\s+of\s*\n\s*Visa\b/gi, 'Type of Visa')
    .replace(/\bVisa\s*\n\s*(Type|Category)\b/gi, 'Visa $1');

  // Remove "Previous Visa / Have you ever visited India" blocks when scanning for the current applied visa
  const stripPreviousVisaBlock = (src: string): string =>
    src.replace(
      /(?:^|\n)\s*(?:[A-Z0-9][.)]?\s*)?(?:Previous\s+Visa\s+Details|Details\s+of\s+Previous\s+Visa|Have\s+you\s+ever\s+visited\s+India)[\s\S]{0,750}?(?=\n\s*(?:[A-Z0-9][.)]?\s*)?(?:Other\s+Information|SAARC|Reference|Details\s+of\s+Visa\s+Sought|Visa\s+Sought|Visa\s+Details|Declaration|I\s+hereby|$))/gi,
      '\n'
    );

  // Priority 1: Focus directly on "Details of Visa Sought" / "Visa Details" section (commonly on Page 2!)
  const soughtStart = lineNormalized.search(
    /(?:^|\n)\s*(?:[A-Z0-9][.)]?\s*)?(?:Details\s+of\s+Visa\s+Sought|Visa\s+Sought\s+Details|Visa\s+Sought|Visa\s+Application\s+Details|Visa\s+Details)\b/i
  );
  let soughtSection = '';
  if (soughtStart >= 0) {
    const afterSought = lineNormalized.slice(soughtStart);
    const soughtEnd = afterSought.search(
      /\n\s*(?:[A-Z0-9][.)]?\s*)?(?:Previous\s+Visa|Have\s+you\s+ever\s+visited|Other\s+Information|SAARC|Reference\s+in\s+India|Declaration|I\s+hereby)\b/i
    );
    soughtSection = soughtEnd > 20 ? afterSought.slice(0, soughtEnd) : afterSought.slice(0, 2000);
  }

  const cleanedFull = stripPreviousVisaBlock(lineNormalized);
  const sectionsToSearch = soughtSection ? [soughtSection, cleanedFull] : [cleanedFull];

  const primaryLabelRe =
    /\b(?:Applied[ ]{1,2})?(?:Type[ ]{1,2}of[ ]{1,2}Visa|Visa[ ]{1,2}Type|Visa[ ]{1,2}Category|Category[ ]{1,2}of[ ]{1,2}Visa|Nature[ ]{1,2}of[ ]{1,2}Visa|Visa[ ]{1,2}Service|Visa[ ]{1,2}Applied(?:[ ]{1,2}For)?|Service[ ]{1,2}Type)(?:[ ]{1,2}(?:Applied(?:[ ]{1,2}For)?|Sought))?(?:[ ]{0,2}\([^)]*\))?[ ]*[:\-–—.]?[ ]*/i;
  const subTypeLabelRe =
    /\b(?:Visa[ ]{1,2}Sub[\s\-]*Type|Visa[ ]{1,2}Sub[\s\-]*Category|Sub[\s\-]*Type(?:[ ]{1,2}of[ ]{1,2}Visa)?|Sub[\s\-]*Category|Purpose[ ]{1,2}of[ ]{1,2}Visit|Purpose)(?:[ ]{0,2}\([^)]*\))?[ ]*[:\-–—.]?[ ]*/i;

  let primaryVisa = '';
  let subVisa = '';

  for (const sec of sectionsToSearch) {
    const lines = sec
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (!primaryVisa || !isRecognizedVisaValue(primaryVisa)) {
      const candidate = readVisaFieldFromLines(lines, primaryLabelRe, true);
      if (candidate && (!primaryVisa || isRecognizedVisaValue(candidate))) {
        primaryVisa = candidate;
      }
    }
    if (!subVisa) {
      subVisa = readVisaFieldFromLines(lines, subTypeLabelRe, false);
    }
    if (isRecognizedVisaValue(primaryVisa) && subVisa) break;
  }

  // Combine Primary Visa Type + Sub-Type / Purpose (critical for "MEDICAL VISA" + "MEDICAL ATTENDANT"!)
  if (primaryVisa && subVisa) {
    const pLow = primaryVisa.toLowerCase();
    const sLow = subVisa.toLowerCase();
    if (
      (pLow.includes('medical') || /\bm[\s\-]?1?\b/i.test(primaryVisa)) &&
      /(?:attendant|accompanying\s*patient|med[\s\-]?x|\bmx\b|m[\s\-]?x)/i.test(sLow)
    ) {
      return 'MEDICAL ATTENDANT';
    }
    if (pLow === 'entry' || pLow === 'entry visa' || /^x\b/i.test(pLow)) {
      if (/double[\s\-]*entry/i.test(sLow)) return 'DOUBLE ENTRY VISA';
    }
    if (!isRecognizedVisaValue(primaryVisa) && isRecognizedVisaValue(subVisa)) {
      return subVisa;
    }
    if (isRecognizedVisaValue(primaryVisa)) {
      return primaryVisa;
    }
  }

  if (primaryVisa && isRecognizedVisaValue(primaryVisa)) return primaryVisa;

  if (subVisa && isRecognizedVisaValue(subVisa)) {
    return subVisa;
  }

  // Fallback: Look for explicit standalone Indian Visa type phrases in the cleaned document (preferring soughtSection first!)
  const phraseSearchTargets = soughtSection ? [soughtSection, cleanedFull] : [cleanedFull];
  for (const target of phraseSearchTargets) {
    const explicitPhraseMatch = target.match(
      /\b(MEDICAL\s+ATTENDANT(?:\s+VISA)?|E-?MEDICAL\s+ATTENDANT|MEDICAL\s+VISA|E-?MEDICAL\s+VISA|TOURIST\s+VISA|E-?TOURIST\s+VISA|DOUBLE[\s\-]+ENTRY\s+VISA|BUSINESS\s+VISA|E-?BUSINESS\s+VISA|STUDENT\s+VISA|ENTRY\s+VISA(?:\s*\(X\))?|TRANSIT\s+VISA|EMPLOYMENT\s+VISA|CONFERENCE\s+VISA|E-?CONFERENCE\s+VISA|RESEARCH\s+VISA|JOURNALIST\s+VISA)\b/i
    );
    if (explicitPhraseMatch?.[1]) {
      return explicitPhraseMatch[1].replace(/\s+/g, ' ').trim();
    }
  }

  return primaryVisa || '';
}

/**
 * Extracts the MAIN applicant's current Passport Number from Indian Visa / IVAC PDF text.
 * Handles "Passport No.", "Passport Number:", newlines, spaces (e.g. "A 01234567"),
 * Bangladeshi formats (A/B/E + 8 digits, 2 letters + 7 digits), and ignores Previous/Old
 * Passport fields and BGDR webfile IDs.
 */
export function extractPassportNumberFromText(rawText: string): string {
  const cleanText = String(rawText || '').replace(/\r/g, '\n');
  if (!cleanText.trim()) return '';

  const isValidCandidate = (raw: string): string => {
    const compact = String(raw || '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    if (compact.length < 6 || compact.length > 15) return '';
    if (!/\d{4,}/.test(compact)) return '';
    if (compact.startsWith('BGD')) return ''; // never confuse Webfile ID (BGDR/BGDD) with Passport
    if (/^(?:01[3-9]\d{8}|8801[3-9]\d{8})$/.test(compact)) return ''; // never confuse BD mobile number
    if (/^\d{8}$/.test(compact)) return ''; // avoid plain 8-digit dates/serials without letters
    return compact;
  };

  // 1. Prefer lines containing "Passport Number" / "Passport No." that are NOT Previous/Old/Other Passport
  const lines = cleanText.split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim());
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const lower = line.toLowerCase();
    if (!lower.includes('passport')) continue;
    if (
      lower.includes('previous passport') ||
      lower.includes('old passport') ||
      lower.includes('other valid passport') ||
      lower.includes('identity certificate') ||
      lower.includes('place of issue') ||
      lower.includes('date of issue') ||
      lower.includes('date of expiry') ||
      lower.includes('passport type')
    ) {
      continue;
    }

    const windowText = [line, lines[i + 1] || ''].join(' ');
    const labeled = windowText.match(
      /passport\s*(?:no\.?|number|num\.?|#)\s*[:\-–—]?\s*([A-Z]{1,3}\s?\d{6,9}|[A-Z0-9]{6,12})\b/i
    );
    if (labeled?.[1]) {
      const ok = isValidCandidate(labeled[1]);
      if (ok) return ok;
    }
  }

  // 2. Fallback: labeled match anywhere in normalized text (excluding previous/old passport)
  const strippedPrev = cleanText.replace(
    /(?:previous|old|any\s+other\s+valid)\s+passport[^\n]{0,80}/gi,
    ' '
  );
  const globalLabeled = strippedPrev.match(
    /passport\s*(?:no\.?|number|num\.?|#)\s*[:\-–—]?\s*([A-Z]{1,3}\s?\d{6,9}|[A-Z0-9]{6,12})\b/i
  );
  if (globalLabeled?.[1]) {
    const ok = isValidCandidate(globalLabeled[1]);
    if (ok) return ok;
  }

  // 3. Final fallback: Bangladeshi e-Passport / MRP formats (A/B/E + 8 digits, or 2 letters + 7 digits)
  const bdFallback =
    strippedPrev.match(/\b([ABE]\d{8})\b/) ||
    strippedPrev.match(/\b([A-Z]{2}\d{7})\b/);
  if (bdFallback?.[1]) {
    const ok = isValidCandidate(bdFallback[1]);
    if (ok) return ok;
  }

  return '';
}

/**
 * Fast regex extraction directly from embedded digital PDF text (~10ms).
 * Provides immediate preview values while server OCR/photo cropping finishes.
 */
export function parseApplicantFromPdfText(
  rawText: string,
  fileName: string,
  slotIndex: number
): Partial<ApplicantPdfDetails> | null {
  const normalized = rawText.replace(/\r/g, '\n').replace(/[ \t]+/g, ' ').trim();
  if (normalized.length < 20) return null;

  const bgdrMatch = normalized.match(/\b(BGD[A-Z0-9]{6,14})\b/i);
  const emailMatch = normalized.match(/\b([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/);
  const mobileMatch = normalized.match(/(?:\+?880|0)(1[3-9]\d{8})\b/);
  const extractedPassport = extractPassportNumberFromText(rawText);
  const passportMatch = extractedPassport ? [extractedPassport, extractedPassport] : null;

  // Date of birth regex covering numeric and named-month formats
  let dob = '';
  const dobLabeled = normalized.match(
    /(?:Date\s*of\s*Birth|D\.?\s*O\.?\s*B\.?)\s*[:\-]?\s*(\d{1,2}[/.\-\s](?:\d{1,2}|[A-Za-z]{3,9})[/.\-\s]\d{4}|\d{4}[/.\-\s]\d{1,2}[/.\-\s]\d{1,2}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})/i
  );
  if (dobLabeled?.[1]) {
    dob = normalizeDateToIso(dobLabeled[1]) || dobLabeled[1].trim();
  }

  // Visa Type / Category (reads Page 1 & Page 2 "Details of Visa Sought", handles Sub-Type & ignores Previous Visa)
  const visaCategory = extractVisaCategoryFromText(rawText);

  // Mission / IVAC Center
  let missionName = '';
  const missionLabeled = normalized.match(
    /(?:Indian\s*Mission|Mission(?:\s*Office)?)\s*[:\-]?\s*([A-Za-z][A-Za-z\s()/\-]{2,36})/i
  );
  if (missionLabeled?.[1]) {
    missionName = missionLabeled[1]
      .split(/\n|IVAC|Application|Center|Centre|Visa|Date|BGDR|Web\s*File|Webfile|Ref/i)[0]
      .trim();
  }

  let centerName = '';
  const centerLabeled = normalized.match(
    /(?:IVAC\s*(?:Center|Centre)?|Application\s*(?:Center|Centre))\s*[:\-]?\s*([A-Za-z][A-Za-z\s()/\-]{2,45})/i
  );
  if (centerLabeled?.[1]) {
    centerName = centerLabeled[1]
      .split(/\n|Visa|Date|Passport|Mobile|Email|BGDR|Web\s*File|Webfile/i)[0]
      .trim();
  }

  const fullName = extractApplicantFullNameFromText(rawText);

  const hasAny =
    fullName || bgdrMatch || mobileMatch || emailMatch || passportMatch || dob || visaCategory;
  if (!hasAny) return null;

  return {
    sourceSlotIndex: slotIndex,
    sourceFileName: fileName,
    fullName,
    bgdrNo: bgdrMatch ? bgdrMatch[1].toUpperCase() : '',
    mobileNo: mobileMatch ? `0${mobileMatch[1]}` : '',
    email: emailMatch ? emailMatch[1].toLowerCase() : '',
    passportNo: passportMatch ? passportMatch[1].toUpperCase() : '',
    dateOfBirth: dob,
    missionName,
    centerName,
    visaCategory,
    photoDataUrl: null,
    extractedAt: new Date().toISOString(),
  };
}

async function renderPdfPageAndText(
  fileOrBlob: Blob,
  pageNumber = 1,
  onRawTextReady?: (rawText: string) => void
): Promise<{
  canvas: HTMLCanvasElement;
  rawText: string;
  imageCandidates: ExtractedImageCandidate[];
  page2JpegDataUrl: string | null;
}> {
  const buffer = await fileOrBlob.arrayBuffer();
  const isExtContext =
    typeof window !== 'undefined' && window.location.protocol === 'chrome-extension:';
  const loadingTask = pdfjsLib.getDocument({
    data: buffer,
    wasmUrl: resolvePdfAssetDir('pdfjs-wasm'),
    iccUrl: resolvePdfAssetDir('pdfjs-iccs'),
    useWorkerFetch: !isExtContext,
    verbosity: pdfjsLib.VerbosityLevel.ERRORS,
  });
  try {
    const pdf = await loadingTask.promise;
    const targetPage = Math.min(Math.max(1, pageNumber), pdf.numPages);
    const page = await pdf.getPage(targetPage);

    // Compact ~680px render: ~2x faster canvas paint & ~35KB JPEG while keeping passport photos crisp
    const baseViewport = page.getViewport({scale: 1});
    const targetScale = Math.min(1.25, Math.max(0.85, 680 / baseViewport.width));
    const viewport = page.getViewport({scale: targetScale});

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas rendering context unavailable.');
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Helper to reconstruct visual rows by (y, x) coordinates so multi-column Indian Visa tables stay cleanly aligned
    const extractPageAlignedText = async (p: pdfjsLib.PDFPageProxy): Promise<string> => {
      const tc = await p.getTextContent();
      type PlacedItem = {str: string; x: number; y: number; w: number; h: number};
      const placed: PlacedItem[] = [];
      for (const item of tc.items) {
        if (!('str' in item) || typeof item.str !== 'string' || !item.str.trim()) continue;
        const tr = Array.isArray(item.transform) ? item.transform : null;
        const x = tr ? Number(tr[4]) || 0 : 0;
        const y = tr ? Number(tr[5]) || 0 : 0;
        const h = tr ? Math.max(6, Math.abs(Number(tr[3]) || Number(tr[0]) || 10)) : 10;
        const w = typeof item.width === 'number' ? item.width : item.str.length * (h * 0.5);
        placed.push({str: item.str, x, y, w, h});
      }
      if (placed.length === 0) return '';
      // Strictly transitive sort (top-to-bottom y, then left-to-right x) before grouping visual rows
      placed.sort((a, b) => (b.y !== a.y ? b.y - a.y : a.x - b.x));
      const rows: PlacedItem[][] = [];
      for (const seg of placed) {
        const lastRow = rows[rows.length - 1];
        if (lastRow && Math.abs(lastRow[0].y - seg.y) <= Math.max(4.5, seg.h * 0.55)) {
          lastRow.push(seg);
        } else {
          rows.push([seg]);
        }
      }
      return rows
        .map((row) => {
          row.sort((a, b) => a.x - b.x);
          let line = '';
          let prevEnd = -Infinity;
          for (const seg of row) {
            if (!line) {
              line = seg.str.trimStart();
            } else {
              const gap = seg.x - prevEnd;
              if (gap > Math.max(14, seg.h * 1.9)) {
                line += `   ${seg.str.trimStart()}`;
              } else if (gap > Math.max(1.2, seg.h * 0.14) && !line.endsWith(' ') && !seg.str.startsWith(' ')) {
                line += ` ${seg.str}`;
              } else {
                line += seg.str;
              }
            }
            prevEnd = seg.x + seg.w;
          }
          return line.trim();
        })
        .filter(Boolean)
        .join('\n');
    };

    // Extract text from Page 1 AND remaining pages (Page 2 holds "Details of Visa Sought" / "Type of Visa" on official Indian Visa webfile PDFs!)
    const maxPagesToRead = Math.min(pdf.numPages, 4);
    const textPromise = (async () => {
      try {
        const pageTexts: string[] = [];
        const p1Text = await extractPageAlignedText(page);
        if (p1Text) pageTexts.push(p1Text);

        if (maxPagesToRead > 1) {
          const extraIndices: number[] = [];
          for (let n = 1; n <= maxPagesToRead; n++) {
            if (n !== targetPage) extraIndices.push(n);
          }
          const extraTexts = await Promise.all(
            extraIndices.map(async (n) => {
              try {
                const extraPage = await pdf.getPage(n);
                return await extractPageAlignedText(extraPage);
              } catch {
                return '';
              }
            })
          );
          for (const txt of extraTexts) {
            if (txt) pageTexts.push(txt);
          }
        }

        const joined = pageTexts.join('\n');
        if (joined && onRawTextReady) {
          try {
            onRawTextReady(joined);
          } catch {
            // Ignore preview callback errors
          }
        }
        return joined;
      } catch {
        return '';
      }
    })();

    const renderTask = page.render({
      canvasContext: ctx,
      viewport,
      canvas,
      recordImages: true,
    });

    const [rawText] = await Promise.all([textPromise, renderTask.promise]);

    // 1. Primary (0ms, most reliable in pdfjs-dist v6): exact rendered image boxes from CanvasImagesTracker
    const recordedCoords = (renderTask.imageCoordinates ||
      page.imageCoordinates ||
      null) as ArrayLike<number> | null;
    const recordedCandidates = extractCandidatesFromRecordedImageCoords(canvas, recordedCoords);
    const mergedCandidates: ExtractedImageCandidate[] = [...recordedCandidates];

    // 2. Secondary: ONLY walk operator list if CanvasImagesTracker found no non-full-page image boxes
    const hasRecordedSmall = mergedCandidates.some((c) => !isFullPageBackgroundBox(c.box));
    if (!hasRecordedSmall) {
      const opListCandidates = await extractImageCandidatesFromPage(page);
      for (const opCand of opListCandidates) {
        if (!mergedCandidates.some((r) => computeBoxIoU(r.box, opCand.box) > 0.65)) {
          mergedCandidates.push(opCand);
        }
      }
    }

    // 3. Fallback for scanned / flattened / Print-to-PDF files that contain no separate portrait image box
    const hasSmallImageCandidates = mergedCandidates.some(
      (c) => !isFullPageBackgroundBox(c.box)
    );
    if (!hasSmallImageCandidates) {
      const scannedCand = detectPhotoCandidateOnRenderedCanvas(canvas);
      if (scannedCand) {
        mergedCandidates.push(scannedCand);
      }
    }

    // 4. For scanned or image-only 2-page PDFs (or when a valid Visa Category wasn't recognized in embedded text),
    // render Page 2 as a compact JPEG so server Vision OCR can read "Details of Visa Sought" / "Type of Visa" on Page 2!
    let page2JpegDataUrl: string | null = null;
    const localRawVisa = extractVisaCategoryFromText(rawText);
    if (pdf.numPages >= 2 && (rawText.trim().length < 120 || !isRecognizedVisaValue(localRawVisa))) {
      try {
        const page2 = await pdf.getPage(2);
        const p2Base = page2.getViewport({scale: 1});
        const p2Scale = Math.min(1.1, Math.max(0.75, 640 / p2Base.width));
        const p2Viewport = page2.getViewport({scale: p2Scale});
        const p2Canvas = document.createElement('canvas');
        p2Canvas.width = Math.round(p2Viewport.width);
        p2Canvas.height = Math.round(p2Viewport.height);
        const p2Ctx = p2Canvas.getContext('2d');
        if (p2Ctx) {
          p2Ctx.fillStyle = '#ffffff';
          p2Ctx.fillRect(0, 0, p2Canvas.width, p2Canvas.height);
          await page2.render({canvasContext: p2Ctx, viewport: p2Viewport, canvas: p2Canvas}).promise;
          page2JpegDataUrl = p2Canvas.toDataURL('image/jpeg', 0.64);
        }
      } catch {
        page2JpegDataUrl = null;
      }
    }

    return {canvas, rawText, imageCandidates: mergedCandidates, page2JpegDataUrl};
  } finally {
    await loadingTask.destroy();
  }
}

export async function extractApplicantFromPdf(
  fileOrBlob: Blob,
  fileName: string,
  slotIndex: number,
  onFastExtract?: (partial: ApplicantPdfDetails) => void,
  options?: {forceServerOcr?: boolean; onEnriched?: (enriched: ApplicantPdfDetails) => void}
): Promise<ApplicantPdfDetails> {
  const forceServerOcr = Boolean(options?.forceServerOcr);
  let emittedTextPreview = false;

  const {canvas, rawText, imageCandidates, page2JpegDataUrl} = await renderPdfPageAndText(
    fileOrBlob,
    1,
    (earlyRawText) => {
      // Emit embedded digital PDF text fields IMMEDIATELY (~20ms) before canvas rendering even finishes!
      if (!onFastExtract || emittedTextPreview) return;
      const earlyPartial = parseApplicantFromPdfText(earlyRawText, fileName, slotIndex);
      if (earlyPartial) {
        emittedTextPreview = true;
        onFastExtract({
          sourceSlotIndex: slotIndex,
          sourceFileName: fileName,
          fullName: earlyPartial.fullName || '',
          bgdrNo: earlyPartial.bgdrNo || '',
          mobileNo: earlyPartial.mobileNo || '',
          email: earlyPartial.email || '',
          passportNo: earlyPartial.passportNo || '',
          dateOfBirth: earlyPartial.dateOfBirth || '',
          missionName: earlyPartial.missionName || '',
          centerName: earlyPartial.centerName || '',
          visaCategory: earlyPartial.visaCategory || '',
          photoDataUrl: null,
          extractedAt: new Date().toISOString(),
        });
      }
    }
  );

  // Determine the best offline portrait photo (fast & zero API quota):
  // 1. Offline Chromium FaceDetector on embedded/recorded PDF images (when browser supports it)
  // 2. Spatial below-top-left-logo + anti-logo scorer across recorded PDF image boxes
  // 3. Offline Chromium FaceDetector on the full rendered page canvas (only if still needed)
  const localFaceCand = await detectFaceCandidateLocally(imageCandidates);
  const localFaceCandUrl = localFaceCand ? canvasToPortraitDataUrl(localFaceCand.canvas) : null;
  const fallbackPortrait = localFaceCandUrl ? null : pickStrictFallbackPortrait(imageCandidates);
  const fullCanvasFaceUrl =
    localFaceCandUrl || fallbackPortrait ? null : await detectFaceCropOnFullCanvas(canvas);
  const strictLocalPortrait = localFaceCandUrl || fallbackPortrait || fullCanvasFaceUrl;

  const fastPartial = parseApplicantFromPdfText(rawText, fileName, slotIndex);
  const localResult: ApplicantPdfDetails = {
    sourceSlotIndex: slotIndex,
    sourceFileName: fileName,
    fullName: fastPartial?.fullName || '',
    bgdrNo: fastPartial?.bgdrNo || '',
    mobileNo: fastPartial?.mobileNo || '',
    email: fastPartial?.email || '',
    passportNo: fastPartial?.passportNo || '',
    dateOfBirth: fastPartial?.dateOfBirth || '',
    missionName: fastPartial?.missionName || '',
    centerName: fastPartial?.centerName || '',
    visaCategory: fastPartial?.visaCategory || '',
    photoDataUrl: strictLocalPortrait,
    extractedAt: new Date().toISOString(),
  };

  if ((fastPartial || strictLocalPortrait) && onFastExtract) {
    onFastExtract(localResult);
  }

  // FAST PATH: Only short-circuit server Vision OCR when embedded text yielded a REAL recognized IVAC Visa Category + Name + ID + Photo!
  const localMatchedVisaId = matchProfileFieldsFromApplicant(localResult).visaCategory;
  const hasCompleteLocalFields = Boolean(
    rawText.trim().length >= 80 &&
      localResult.fullName &&
      localMatchedVisaId &&
      (localResult.bgdrNo || localResult.passportNo)
  );
  if (!forceServerOcr && hasCompleteLocalFields && Boolean(strictLocalPortrait)) {
    return localResult;
  }

  const runServerOcrEnrichment = async (): Promise<ApplicantPdfDetails> => {
    // Compact JPEG (~35KB) for fast upload when server Vision OCR is needed (scanned/image PDFs or missing fields)
    const pageJpegDataUrl = canvas.toDataURL('image/jpeg', 0.68);
    const controller = new AbortController();
    const abortTimer = window.setTimeout(() => controller.abort(), page2JpegDataUrl ? 12000 : 8500);

    try {
      const response = await fetch('/api/pdf/extract-applicant', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        signal: controller.signal,
        body: JSON.stringify({
          imageBase64: pageJpegDataUrl,
          secondaryImageBase64: page2JpegDataUrl || undefined,
          mimeType: 'image/jpeg',
          fileName,
          rawText: rawText.slice(0, 12000),
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        applicant?: {
          fullName?: string;
          bgdrNo?: string;
          mobileNo?: string;
          email?: string;
          passportNo?: string;
          dateOfBirth?: string;
          missionName?: string;
          centerName?: string;
          visaCategory?: string;
          photoBox?: PhotoBox | null;
        };
      } | null;

      if (!response.ok || !payload?.ok || !payload.applicant) {
        if (fastPartial || strictLocalPortrait) {
          return localResult;
        }
        throw new Error(payload?.error || 'Could not extract applicant details from PDF.');
      }

      const info = payload.applicant;
      const nativeMatchPhoto = info.photoBox
        ? pickNativeImageMatchingBox(imageCandidates, info.photoBox)
        : null;
      const croppedPhoto = info.photoBox ? cropPhotoFromCanvas(canvas, info.photoBox) : null;
      const resolvedPhoto = nativeMatchPhoto || croppedPhoto || strictLocalPortrait || null;
      const resolvedDob =
        normalizeDateToIso(info.dateOfBirth) ||
        info.dateOfBirth ||
        fastPartial?.dateOfBirth ||
        '';

      const cleanServerName = sanitizeExtractedName(info.fullName);
      const cleanFastName = sanitizeExtractedName(fastPartial?.fullName);
      let resolvedFullName = cleanServerName || cleanFastName || '';
      if (cleanServerName && cleanFastName) {
        const sUp = cleanServerName.toUpperCase();
        const fUp = cleanFastName.toUpperCase();
        if (
          cleanFastName.split(/\s+/).length > cleanServerName.split(/\s+/).length &&
          (fUp.includes(sUp) || sUp.split(/\s+/).every((tok) => fUp.includes(tok)))
        ) {
          resolvedFullName = cleanFastName;
        }
      }

      const cleanServerVisa = sanitizeVisaCandidate(info.visaCategory);
      const resolvedVisaCategory = isRecognizedVisaValue(cleanServerVisa)
        ? cleanServerVisa
        : isRecognizedVisaValue(fastPartial?.visaCategory || '')
          ? fastPartial?.visaCategory || ''
          : cleanServerVisa || fastPartial?.visaCategory || '';

      return {
        sourceSlotIndex: slotIndex,
        sourceFileName: fileName,
        fullName: resolvedFullName,
        bgdrNo: info.bgdrNo || fastPartial?.bgdrNo || '',
        mobileNo: info.mobileNo || fastPartial?.mobileNo || '',
        email: info.email || fastPartial?.email || '',
        passportNo: info.passportNo || fastPartial?.passportNo || '',
        dateOfBirth: resolvedDob,
        missionName: info.missionName || fastPartial?.missionName || '',
        centerName: info.centerName || fastPartial?.centerName || '',
        visaCategory: resolvedVisaCategory,
        photoDataUrl: resolvedPhoto,
        extractedAt: new Date().toISOString(),
      };
    } catch (err) {
      if (fastPartial || strictLocalPortrait) {
        return localResult;
      }
      throw err;
    } finally {
      window.clearTimeout(abortTimer);
    }
  };

  // NON-BLOCKING INSTANT UPLOAD: On normal upload, return localResult immediately (~0.15-0.25s)
  // so the upload spinner finishes instantly, while scanned/incomplete PDFs enrich seamlessly in background!
  if (!forceServerOcr) {
    if (options?.onEnriched) {
      runServerOcrEnrichment()
        .then((enriched) => {
          const improved =
            (enriched.fullName && enriched.fullName !== localResult.fullName) ||
            (enriched.bgdrNo && enriched.bgdrNo !== localResult.bgdrNo) ||
            (enriched.passportNo && enriched.passportNo !== localResult.passportNo) ||
            (enriched.mobileNo && enriched.mobileNo !== localResult.mobileNo) ||
            (enriched.email && enriched.email !== localResult.email) ||
            (enriched.dateOfBirth && enriched.dateOfBirth !== localResult.dateOfBirth) ||
            (enriched.visaCategory && enriched.visaCategory !== localResult.visaCategory) ||
            (enriched.missionName && enriched.missionName !== localResult.missionName) ||
            (enriched.centerName && enriched.centerName !== localResult.centerName) ||
            (enriched.photoDataUrl && enriched.photoDataUrl !== localResult.photoDataUrl);
          if (improved) {
            options.onEnriched?.(enriched);
          }
        })
        .catch(() => {
          // Keep instant local result silently if background OCR fails/times out
        });
    }
    return localResult;
  }

  return await runServerOcrEnrichment();
}

export interface MatchedProfileFields {
  missionId?: string;
  missionLabelEn?: string;
  missionLabelBn?: string;
  centerId?: string;
  centerLabelEn?: string;
  centerLabelBn?: string;
  visaCategory?: string;
  visaLabelEn?: string;
  visaLabelBn?: string;
}

const CENTER_SYNONYMS: {centerId: string; missionId: string; tokens: string[]}[] = [
  {centerId: 'dhaka-jfp', missionId: 'dhaka', tokens: ['jamuna', 'jfp', 'future park']},
  {centerId: 'dhaka-gulshan', missionId: 'dhaka', tokens: ['motijheel', 'gulshan', 'sub-center', 'subcenter']},
  {centerId: 'ctg-zakir', missionId: 'chattogram', tokens: ['chattogram', 'chittagong', 'zakir']},
  {centerId: 'cumilla', missionId: 'chattogram', tokens: ['cumilla', 'comilla']},
  {centerId: 'noakhali', missionId: 'chattogram', tokens: ['noakhali']},
  {centerId: 'brahmanbaria', missionId: 'chattogram', tokens: ['brahmanbaria', 'b-baria', 'bbaria']},
  {centerId: 'raj-main', missionId: 'rajshahi', tokens: ['rajshahi']},
  {centerId: 'bogura', missionId: 'rajshahi', tokens: ['bogura', 'bogra']},
  {centerId: 'rangpur', missionId: 'rajshahi', tokens: ['rangpur']},
  {centerId: 'thakurgaon', missionId: 'rajshahi', tokens: ['thakurgaon']},
  {centerId: 'kushtia', missionId: 'rajshahi', tokens: ['kushtia']},
  {centerId: 'khulna-main', missionId: 'khulna', tokens: ['khulna']},
  {centerId: 'jashore', missionId: 'khulna', tokens: ['jashore', 'jessore']},
  {centerId: 'satkhira', missionId: 'khulna', tokens: ['satkhira']},
  {centerId: 'barishal', missionId: 'khulna', tokens: ['barishal', 'barisal']},
  {centerId: 'sylhet-main', missionId: 'sylhet', tokens: ['sylhet']},
  {centerId: 'mymensingh', missionId: 'sylhet', tokens: ['mymensingh']},
];

const MISSION_SYNONYMS: {missionId: string; tokens: string[]}[] = [
  {missionId: 'dhaka', tokens: ['dhaka']},
  {missionId: 'chattogram', tokens: ['chattogram', 'chittagong', 'ctg']},
  {missionId: 'rajshahi', tokens: ['rajshahi']},
  {missionId: 'khulna', tokens: ['khulna']},
  {missionId: 'sylhet', tokens: ['sylhet']},
];

const BGDR_PREFIX_MISSIONS: Record<string, string> = {
  BGDD: 'dhaka',
  BGDC: 'chattogram',
  BGDR: 'rajshahi',
  BGDK: 'khulna',
  BGDS: 'sylhet',
};

// Priority-ordered regex matchers covering all official Indian Visa / IVAC categories & codes.
// Ensures "MEDICAL ATTENDANT" / "MX" / "MEDX" maps to "medical-attendant",
// "TOURIST VISA (DOUBLE ENTRY)" maps to "tourist", and "DOUBLE ENTRY VISA" maps to "double-entry".
const VISA_MATCHERS: {id: string; pattern: RegExp}[] = [
  {
    id: 'medical-attendant',
    pattern:
      /\b(e[\s\-]?medical\s*attendant|medical\s*attendant|med\.?\s*attendant|attendant\s*(?:of\s*patient|visa)|patient\s*attendant|accompanying\s*patient|med[\s\-]?x|mx[\s\-]?\d*|m[\s\-]x|attendant)\b/i,
  },
  {
    id: 'medical',
    pattern: /\b(e[\s\-]?medical|medical|med\.?\s*visa|med[\s\-]?1|ayush|treatment|m[\s\-]?1|m[\s\-]?visa)\b/i,
  },
  {
    id: 'tourist',
    pattern: /\b(e[\s\-]?tourist|tourist|tourism|sightseeing|recreation|t[\s\-]?1|t[\s\-]?2|t[\s\-]?visa)\b/i,
  },
  {
    id: 'business',
    pattern: /\b(e[\s\-]?business|business|commercial|trade\s*visa|b[\s\-]?1|b[\s\-]?2|b[\s\-]?visa)\b/i,
  },
  {
    id: 'student',
    pattern: /\b(student|study|education|academic|s[\s\-]?1|s[\s\-]?2|s[\s\-]?visa)\b/i,
  },
  {
    id: 'employment',
    pattern: /\b(employment|work\s*visa|employee|e[\s\-]?1|e[\s\-]?visa)\b/i,
  },
  {
    id: 'conference',
    pattern: /\b(e[\s\-]?conference|conference|seminar|symposium|c[\s\-]?1)\b/i,
  },
  {
    id: 'research',
    pattern: /\b(research|scholar|r[\s\-]?1)\b/i,
  },
  {
    id: 'journalist',
    pattern: /\b(journalist|media\s*visa|press\s*visa|j[\s\-]?1)\b/i,
  },
  {
    id: 'transit',
    pattern: /\b(transit|tr[\s\-]?1|tr\s*visa)\b/i,
  },
  {
    id: 'double-entry',
    pattern: /\b(double[\s\-]*entry)\b/i,
  },
  {
    id: 'entry',
    pattern: /\b(entry\s*visa|x[\s\-]*entry|entry\s*\(\s*x\s*\)|x[\s\-]*1|x[\s\-]*2|x[\s\-]*misc|x\s*visa|^entry$|^x$)\b/i,
  },
  {
    id: 'others',
    pattern: /\b(other|others|misc|miscellaneous|diplomatic|official|missionary|sports|film|project|intern|mountaineering)\b/i,
  },
];

export function matchProfileFieldsFromApplicant(
  details: ApplicantPdfDetails
): MatchedProfileFields {
  const result: MatchedProfileFields = {};
  const centerLower = (details.centerName || '').toLowerCase();
  const missionLower = (details.missionName || '').toLowerCase();
  const combinedLocation = `${centerLower} ${missionLower}`.trim();

  // 1. Match specific IVAC center first (most precise)
  let matchedMissionId: string | undefined;
  let matchedCenterId: string | undefined;
  if (combinedLocation) {
    for (const item of CENTER_SYNONYMS) {
      if (item.tokens.some((tok) => centerLower.includes(tok))) {
        matchedMissionId = item.missionId;
        matchedCenterId = item.centerId;
        break;
      }
    }
    if (!matchedMissionId) {
      for (const item of MISSION_SYNONYMS) {
        if (item.tokens.some((tok) => combinedLocation.includes(tok))) {
          matchedMissionId = item.missionId;
          break;
        }
      }
    }
  }

  // 2. Fallback to BGDR/BGDD/BGDC/BGDK/BGDS webfile prefix
  if (!matchedMissionId && details.bgdrNo) {
    const prefix = details.bgdrNo.trim().toUpperCase().slice(0, 4);
    if (BGDR_PREFIX_MISSIONS[prefix]) {
      matchedMissionId = BGDR_PREFIX_MISSIONS[prefix];
    }
  }

  if (matchedMissionId) {
    const mission = IVAC_MISSIONS.find((m) => m.id === matchedMissionId);
    if (mission) {
      result.missionId = mission.id;
      result.missionLabelEn = mission.nameEn;
      result.missionLabelBn = mission.nameBn;
      const center =
        (matchedCenterId && mission.centers.find((c) => c.id === matchedCenterId)) ||
        mission.centers[0];
      if (center) {
        result.centerId = center.id;
        result.centerLabelEn = center.nameEn;
        result.centerLabelBn = center.nameBn;
      }
    }
  }

  // 3. Match visa category using priority-ordered regexes (avoids Single/Multiple/Double entry confusion)
  const rawVisa = (details.visaCategory || '')
    .replace(/\b(single|multiple|triple)\s+entry\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (rawVisa) {
    for (const matcher of VISA_MATCHERS) {
      if (matcher.pattern.test(rawVisa)) {
        const meta = VISA_CATEGORIES.find((v) => v.id === matcher.id);
        if (meta) {
          result.visaCategory = meta.id;
          result.visaLabelEn = meta.nameEn;
          result.visaLabelBn = meta.nameBn;
        }
        break;
      }
    }
  }

  return result;
}

export function normalizeMobileForMatch(mobile?: string | null): string {
  const digits = String(mobile || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('880') && digits.length === 13) {
    return `0${digits.slice(3)}`;
  }
  if (digits.startsWith('1') && digits.length === 10) {
    return `0${digits}`;
  }
  return digits;
}

export function normalizeEmailForMatch(email?: string | null): string {
  return String(email || '').trim().toLowerCase();
}

export interface AdditionalPdfContactCheckResult {
  allowed: boolean;
  mobileMatched: boolean;
  emailMatched: boolean;
  mainMobile: string;
  mainEmail: string;
  candidateMobile: string;
  candidateEmail: string;
  reasonEn: string;
  reasonBn: string;
}

/**
 * Verifies that an additional PDF (Slots #2, #3, #4) has the EXACT same mobile number
 * AND email address as the Main PDF (Slot #1) before allowing upload into the same profile.
 */
export function validateAdditionalPdfContactMatch(
  mainContact: {mobileNo?: string | null; email?: string | null},
  candidateContact: {mobileNo?: string | null; email?: string | null},
  serialNumber: number
): AdditionalPdfContactCheckResult {
  const mainMobile = normalizeMobileForMatch(mainContact.mobileNo);
  const mainEmail = normalizeEmailForMatch(mainContact.email);
  const candidateMobile = normalizeMobileForMatch(candidateContact.mobileNo);
  const candidateEmail = normalizeEmailForMatch(candidateContact.email);

  if (!mainMobile || !mainEmail) {
    const missingEn = !mainMobile && !mainEmail ? 'mobile number and email' : !mainMobile ? 'mobile number' : 'email';
    const missingBn = !mainMobile && !mainEmail ? 'মোবাইল নাম্বার ও ইমেইল' : !mainMobile ? 'মোবাইল নাম্বার' : 'ইমেইল';
    return {
      allowed: false,
      mobileMatched: false,
      emailMatched: false,
      mainMobile,
      mainEmail,
      candidateMobile,
      candidateEmail,
      reasonEn: `Upload blocked (PDF #${serialNumber}): Main PDF (#1) is missing ${missingEn}. Re-scan or upload a valid Main PDF first.`,
      reasonBn: `আপলোড বাতিল (PDF #${serialNumber}): মেইন পিডিএফ (#1)-এ ${missingBn} পাওয়া যায়নি। আগে PDF #1 রিস্ক্যান বা সঠিক মেইন পিডিএফ আপলোড করুন।`,
    };
  }

  const mobileMatched = Boolean(candidateMobile && candidateMobile === mainMobile);
  const emailMatched = Boolean(candidateEmail && candidateEmail === mainEmail);

  if (mobileMatched && emailMatched) {
    return {
      allowed: true,
      mobileMatched: true,
      emailMatched: true,
      mainMobile,
      mainEmail,
      candidateMobile,
      candidateEmail,
      reasonEn: `PDF #${serialNumber} verified: mobile & email match Main PDF (#1).`,
      reasonBn: `PDF #${serialNumber} যাচাই সম্পন্ন: মোবাইল নাম্বার ও ইমেইল মেইন পিডিএফ (#1)-এর সাথে মিলেছে।`,
    };
  }

  const mismatchPartsEn: string[] = [];
  const mismatchPartsBn: string[] = [];
  if (!mobileMatched) {
    mismatchPartsEn.push(`Mobile (Main: ${mainMobile} vs PDF #${serialNumber}: ${candidateMobile || 'Not found'})`);
    mismatchPartsBn.push(`মোবাইল (মেইন: ${mainMobile} | এই PDF: ${candidateMobile || 'পাওয়া যায়নি'})`);
  }
  if (!emailMatched) {
    mismatchPartsEn.push(`Email (Main: ${mainEmail} vs PDF #${serialNumber}: ${candidateEmail || 'Not found'})`);
    mismatchPartsBn.push(`ইমেইল (মেইন: ${mainEmail} | এই PDF: ${candidateEmail || 'পাওয়া যায়নি'})`);
  }

  return {
    allowed: false,
    mobileMatched,
    emailMatched,
    mainMobile,
    mainEmail,
    candidateMobile,
    candidateEmail,
    reasonEn: `Upload blocked for PDF #${serialNumber} — does not match Main PDF (#1): ${mismatchPartsEn.join(' · ')}`,
    reasonBn: `PDF #${serialNumber} আপলোড বাতিল — মেইন পিডিএফের সাথে মেলেনি: ${mismatchPartsBn.join(' · ')}`,
  };
}

