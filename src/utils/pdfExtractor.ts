import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type {ApplicantPdfDetails} from '../types';
import {IVAC_MISSIONS, VISA_CATEGORIES} from '../data/ivacCatalog';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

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
        const name = args[0];
        const snapshotCtm: Matrix6 = [...ctm];
        const obj = await new Promise<unknown>((resolve) => {
          let settled = false;
          const finish = (val: unknown) => {
            if (!settled) {
              settled = true;
              resolve(val);
            }
          };
          const timer = window.setTimeout(() => finish(null), 1200);
          try {
            if (page.objs.has(name)) {
              const syncVal = page.objs.get(
                name,
                (resolved: unknown) => {
                  window.clearTimeout(timer);
                  finish(resolved);
                },
                () => {
                  window.clearTimeout(timer);
                  finish(null);
                }
              );
              if (syncVal) {
                window.clearTimeout(timer);
                finish(syncVal);
              }
            } else if (page.commonObjs.has(name)) {
              const syncVal = page.commonObjs.get(
                name,
                (resolved: unknown) => {
                  window.clearTimeout(timer);
                  finish(resolved);
                },
                () => {
                  window.clearTimeout(timer);
                  finish(null);
                }
              );
              if (syncVal) {
                window.clearTimeout(timer);
                finish(syncVal);
              }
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
      }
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
        for (let y1 = zone.minY; y1 + bh <= zone.maxY; y1 += 4) {
          for (let x1 = zone.minX; x1 + bw <= zone.maxX; x1 += 4) {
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

/**
 * Fast regex extraction directly from embedded digital PDF text (~10ms).
 * Provides immediate preview values while server OCR/photo cropping finishes.
 */
function parseApplicantFromPdfText(
  rawText: string,
  fileName: string,
  slotIndex: number
): Partial<ApplicantPdfDetails> | null {
  const normalized = rawText.replace(/\r/g, '\n').replace(/[ \t]+/g, ' ').trim();
  if (normalized.length < 20) return null;

  const bgdrMatch = normalized.match(/\b(BGD[A-Z0-9]{6,14})\b/i);
  const emailMatch = normalized.match(/\b([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/);
  const mobileMatch = normalized.match(/(?:\+?880|0)(1[3-9]\d{8})\b/);
  const passportMatch =
    normalized.match(/(?:Passport\s*(?:No|Number|#)?\s*[:\-]?\s*)([A-Z]{1,2}\d{6,8})\b/i) ||
    normalized.match(/\b([AE]\d{8})\b/);

  // Date of birth regex covering numeric and named-month formats
  let dob = '';
  const dobLabeled = normalized.match(
    /(?:Date\s*of\s*Birth|D\.?\s*O\.?\s*B\.?)\s*[:\-]?\s*(\d{1,2}[/.\-\s](?:\d{1,2}|[A-Za-z]{3,9})[/.\-\s]\d{4}|\d{4}[/.\-\s]\d{1,2}[/.\-\s]\d{1,2}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})/i
  );
  if (dobLabeled?.[1]) {
    dob = normalizeDateToIso(dobLabeled[1]) || dobLabeled[1].trim();
  }

  // Visa Type / Category (strictly avoiding "No. of Entries" lines)
  let visaCategory = '';
  const visaLabeled = normalized.match(
    /(?:Visa\s*Type|Type\s*of\s*Visa|Visa\s*Category|Category\s*of\s*Visa)\s*[:\-]?\s*([A-Za-z][A-Za-z\s/\-()]{2,40})/i
  );
  if (visaLabeled?.[1]) {
    const candidate = visaLabeled[1]
      .split(/\n|No\.?\s*of\s*Entries|Duration|Purpose|Entries|Period|Valid|Mission|Place|Sex|Gender/i)[0]
      .trim();
    if (candidate) visaCategory = candidate;
  }

  // Mission / IVAC Center
  let missionName = '';
  const missionLabeled = normalized.match(
    /(?:Indian\s*Mission|Mission(?:\s*Office)?)\s*[:\-]?\s*([A-Za-z][A-Za-z\s()/\-]{2,36})/i
  );
  if (missionLabeled?.[1]) {
    missionName = missionLabeled[1]
      .split(/\n|Application|Center|Centre|Visa|Date|BGDR|Webfile|Ref/i)[0]
      .trim();
  }

  let centerName = '';
  const centerLabeled = normalized.match(
    /(?:IVAC\s*(?:Center|Centre)?|Application\s*(?:Center|Centre))\s*[:\-]?\s*([A-Za-z][A-Za-z\s()/\-]{2,45})/i
  );
  if (centerLabeled?.[1]) {
    centerName = centerLabeled[1]
      .split(/\n|Visa|Date|Passport|Mobile|Email|BGDR|Webfile/i)[0]
      .trim();
  }

  // Full name (Surname + Given Name OR single Name line)
  let fullName = '';
  const fullNameLabeled = normalized.match(
    /(?:Applicant(?:'s)?\s*Name|Full\s*Name)\s*[:\-]?\s*([A-Za-z][A-Za-z .'-]{2,50})/i
  );
  if (fullNameLabeled?.[1]) {
    fullName = fullNameLabeled[1]
      .split(/\n|Surname|Given|Date|DOB|Passport|Gender|Sex|Father|Mother|Mobile|Email/i)[0]
      .trim();
  } else {
    const given = normalized.match(/Given\s*Name(?:\(s\))?\s*[:\-]?\s*([A-Za-z][A-Za-z .'-]{1,40})/i);
    const surname = normalized.match(/Surname\s*[:\-]?\s*([A-Za-z][A-Za-z .'-]{1,30})/i);
    if (given?.[1]) {
      const g = given[1].split(/\n|Surname|Date|DOB|Gender|Sex|Father|Mother/i)[0].trim();
      const s = surname?.[1]
        ? surname[1].split(/\n|Given|Date|DOB|Gender|Sex|Father|Mother/i)[0].trim()
        : '';
      fullName = `${g} ${s}`.trim();
    }
  }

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
  pageNumber = 1
): Promise<{
  canvas: HTMLCanvasElement;
  rawText: string;
  imageCandidates: ExtractedImageCandidate[];
}> {
  const buffer = await fileOrBlob.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({data: buffer});
  try {
    const pdf = await loadingTask.promise;
    const targetPage = Math.min(Math.max(1, pageNumber), pdf.numPages);
    const page = await pdf.getPage(targetPage);

    // Crisp ~1150px render keeps Gemini Vision detection sharp while staying fast (~130KB JPEG)
    const baseViewport = page.getViewport({scale: 1});
    const targetScale = Math.min(2.0, Math.max(1.1, 1150 / baseViewport.width));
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

    // Run text extraction and canvas render concurrently
    const textPromise = page
      .getTextContent()
      .then((tc) =>
        tc.items
          .map((item) => {
            if ('str' in item) {
              return item.hasEOL ? `${item.str}\n` : `${item.str} `;
            }
            return '';
          })
          .join('')
      )
      .catch(() => '');

    const renderTask = page.render({
      canvasContext: ctx,
      viewport,
      canvas,
      recordImages: true,
    });

    const [rawText] = await Promise.all([textPromise, renderTask.promise]);

    // 1. Primary (most reliable in pdfjs-dist v6): exact rendered image boxes from CanvasImagesTracker
    const recordedCoords = (renderTask.imageCoordinates ||
      page.imageCoordinates ||
      null) as ArrayLike<number> | null;
    const recordedCandidates = extractCandidatesFromRecordedImageCoords(canvas, recordedCoords);

    // 2. Secondary: merge any extra XObject images from operator list that didn't overlap
    const opListCandidates = await extractImageCandidatesFromPage(page);
    const mergedCandidates: ExtractedImageCandidate[] = [...recordedCandidates];
    for (const opCand of opListCandidates) {
      if (!mergedCandidates.some((r) => computeBoxIoU(r.box, opCand.box) > 0.65)) {
        mergedCandidates.push(opCand);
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

    return {canvas, rawText, imageCandidates: mergedCandidates};
  } finally {
    await loadingTask.destroy();
  }
}

export async function extractApplicantFromPdf(
  fileOrBlob: Blob,
  fileName: string,
  slotIndex: number,
  onFastExtract?: (partial: ApplicantPdfDetails) => void
): Promise<ApplicantPdfDetails> {
  const {canvas, rawText, imageCandidates} = await renderPdfPageAndText(fileOrBlob, 1);

  // Determine the best offline portrait photo (zero API quota & zero Chrome flags required):
  // 1. Offline Chromium FaceDetector on embedded/recorded PDF images (when browser supports it)
  // 2. Offline Chromium FaceDetector on the full rendered page canvas
  // 3. Spatial below-top-left-logo + anti-logo scorer across recorded PDF image boxes
  // 4. Pure-JS scanned-page photo box detector (handles flattened / Print-to-PDF files!)
  const localFaceCand = await detectFaceCandidateLocally(imageCandidates);
  const localFaceCandUrl = localFaceCand ? canvasToPortraitDataUrl(localFaceCand.canvas) : null;
  const fullCanvasFaceUrl = localFaceCandUrl ? null : await detectFaceCropOnFullCanvas(canvas);
  const fallbackPortrait = pickStrictFallbackPortrait(imageCandidates);
  const scannedCanvasPortrait =
    localFaceCandUrl || fullCanvasFaceUrl || fallbackPortrait
      ? null
      : (() => {
          const scanned = detectPhotoCandidateOnRenderedCanvas(canvas);
          return scanned ? canvasToPortraitDataUrl(scanned.canvas) : null;
        })();
  const strictLocalPortrait =
    localFaceCandUrl || fullCanvasFaceUrl || fallbackPortrait || scannedCanvasPortrait;

  const fastPartial = parseApplicantFromPdfText(rawText, fileName, slotIndex);
  if ((fastPartial || strictLocalPortrait) && onFastExtract) {
    onFastExtract({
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
    });
  }

  // Send clear JPEG so Gemini Vision reliably detects the REAL human face (never the logo)
  const pageJpegDataUrl = canvas.toDataURL('image/jpeg', 0.8);

  try {
    const response = await fetch('/api/pdf/extract-applicant', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        imageBase64: pageJpegDataUrl,
        mimeType: 'image/jpeg',
        fileName,
        rawText: rawText.slice(0, 6000),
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
        return {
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
      }
      throw new Error(payload?.error || 'Could not extract applicant details from PDF.');
    }

    const info = payload.applicant;
    // CRITICAL: Gemini human-face photoBox takes priority when server OCR succeeds.
    // If a native embedded XObject tightly overlaps Gemini's box, use the crystal-clear native pixels;
    // otherwise crop directly from the rendered page canvas at Gemini's coordinates, or fall back to local portrait.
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

    return {
      sourceSlotIndex: slotIndex,
      sourceFileName: fileName,
      fullName: info.fullName || fastPartial?.fullName || '',
      bgdrNo: info.bgdrNo || fastPartial?.bgdrNo || '',
      mobileNo: info.mobileNo || fastPartial?.mobileNo || '',
      email: info.email || fastPartial?.email || '',
      passportNo: info.passportNo || fastPartial?.passportNo || '',
      dateOfBirth: resolvedDob,
      missionName: info.missionName || fastPartial?.missionName || '',
      centerName: info.centerName || fastPartial?.centerName || '',
      visaCategory: info.visaCategory || fastPartial?.visaCategory || '',
      photoDataUrl: resolvedPhoto,
      extractedAt: new Date().toISOString(),
    };
  } catch (err) {
    if (fastPartial || strictLocalPortrait) {
      return {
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
    }
    throw err;
  }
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

// Priority-ordered regex matchers so "TOURIST VISA (DOUBLE ENTRY)" maps to "tourist",
// "MEDICAL ATTENDANT" maps to "medical-attendant", and "SINGLE/MULTIPLE ENTRY" never mis-maps!
const VISA_MATCHERS: {id: string; pattern: RegExp}[] = [
  {
    id: 'medical-attendant',
    pattern: /\b(medical\s*attendant|med\.?\s*attendant|attendant\s*visa|\bmx\b|attendant)\b/i,
  },
  {
    id: 'medical',
    pattern: /\b(medical|med\.?\s*visa|treatment|\bm\s*visa\b)\b/i,
  },
  {
    id: 'tourist',
    pattern: /\b(tourist|tourism|sightseeing)\b/i,
  },
  {
    id: 'business',
    pattern: /\b(business|commercial|trade\s*visa)\b/i,
  },
  {
    id: 'student',
    pattern: /\b(student|study|education|academic)\b/i,
  },
  {
    id: 'employment',
    pattern: /\b(employment|work\s*visa|employee)\b/i,
  },
  {
    id: 'conference',
    pattern: /\b(conference|seminar|symposium)\b/i,
  },
  {
    id: 'research',
    pattern: /\b(research|scholar)\b/i,
  },
  {
    id: 'journalist',
    pattern: /\b(journalist|media\s*visa|press\s*visa)\b/i,
  },
  {
    id: 'transit',
    pattern: /\b(transit)\b/i,
  },
  {
    id: 'double-entry',
    pattern: /\b(double[\s\-]*entry)\b/i,
  },
  {
    id: 'entry',
    pattern: /\b(entry\s*visa|x[\s\-]*entry|entry\s*\(\s*x\s*\)|^entry$)\b/i,
  },
  {
    id: 'others',
    pattern: /\b(other|others|misc|miscellaneous|diplomatic|official|missionary|sports|film)\b/i,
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
