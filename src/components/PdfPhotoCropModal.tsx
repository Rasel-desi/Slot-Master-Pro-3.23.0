import {Crop, Loader2, X, Check, AlertCircle, Image as ImageIcon} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import type {Language} from '../types';
import {getPdfFile} from '../utils/pdfStore';
import {extractPdfPhotoOptions, type PdfPhotoOption} from '../utils/pdfExtractor';

interface PdfPhotoCropModalProps {
  open: boolean;
  lang: Language;
  fileId: string | null;
  fileName: string | null;
  serialNumber: number;
  onSelectPhoto: (photoDataUrl: string) => void;
  onClose: () => void;
}

interface DragRect {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

export function PdfPhotoCropModal({
  open,
  lang,
  fileId,
  fileName,
  serialNumber,
  onSelectPhoto,
  onClose,
}: PdfPhotoCropModalProps) {
  const [loading, setLoading] = useState(false);
  const [errorCode, setErrorCode] = useState<'not_found' | 'render_failed' | null>(null);
  const [pageDataUrl, setPageDataUrl] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<PdfPhotoOption[]>([]);
  const [dragRect, setDragRect] = useState<DragRect | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!open || !fileId) {
      setPageDataUrl(null);
      setCandidates([]);
      setDragRect(null);
      setErrorCode(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setErrorCode(null);
    setDragRect(null);

    getPdfFile(fileId)
      .then(async (stored) => {
        if (cancelled) return;
        if (!stored?.blob) {
          setErrorCode('not_found');
          return;
        }
        const opts = await extractPdfPhotoOptions(stored.blob);
        if (cancelled) return;
        setPageDataUrl(opts.pageDataUrl);
        setCandidates(opts.candidates);
      })
      .catch(() => {
        if (cancelled) return;
        setErrorCode('render_failed');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, fileId]);

  const error =
    errorCode === 'not_found'
      ? lang === 'en'
        ? 'Stored PDF file not found — please re-upload it.'
        : 'সংরক্ষিত PDF ফাইল পাওয়া যায়নি — অনুগ্রহ করে আবার আপলোড করুন।'
      : errorCode === 'render_failed'
      ? lang === 'en'
        ? 'Could not render PDF page for photo selection.'
        : 'ছবি নির্বাচনের জন্য PDF পেজ লোড করা যায়নি।'
      : null;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const getRelativePoint = (clientX: number, clientY: number): {x: number; y: number} | null => {
    const img = imgRef.current;
    if (!img) return null;
    const rect = img.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: Math.max(0, Math.min(rect.width, clientX - rect.left)),
      y: Math.max(0, Math.min(rect.height, clientY - rect.top)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const pt = getRelativePoint(e.clientX, e.clientY);
    if (!pt) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    setDragRect({startX: pt.x, startY: pt.y, endX: pt.x, endY: pt.y});
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragRect) return;
    const pt = getRelativePoint(e.clientX, e.clientY);
    if (!pt) return;
    setDragRect({...dragRect, endX: pt.x, endY: pt.y});
  };

  const handlePointerUp = () => {
    setIsDragging(false);
  };

  const normalizedSelection = (() => {
    if (!dragRect || !imgRef.current) return null;
    const x = Math.min(dragRect.startX, dragRect.endX);
    const y = Math.min(dragRect.startY, dragRect.endY);
    const w = Math.abs(dragRect.endX - dragRect.startX);
    const h = Math.abs(dragRect.endY - dragRect.startY);
    if (w < 16 || h < 16) return null;
    return {x, y, w, h};
  })();

  const handleSaveCrop = () => {
    const img = imgRef.current;
    if (!img || !normalizedSelection) return;
    const rect = img.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0 || img.naturalWidth <= 0) return;

    const scaleX = img.naturalWidth / rect.width;
    const scaleY = img.naturalHeight / rect.height;
    const sx = Math.max(0, Math.min(img.naturalWidth - 1, Math.round(normalizedSelection.x * scaleX)));
    const sy = Math.max(0, Math.min(img.naturalHeight - 1, Math.round(normalizedSelection.y * scaleY)));
    const cw = Math.max(1, Math.min(img.naturalWidth - sx, Math.round(normalizedSelection.w * scaleX)));
    const ch = Math.max(1, Math.min(img.naturalHeight - sy, Math.round(normalizedSelection.h * scaleY)));

    const maxDim = 260;
    const ratio = Math.min(1, maxDim / Math.max(cw, ch));
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(cw * ratio));
    out.height = Math.max(1, Math.round(ch * ratio));
    const ctx = out.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(img, sx, sy, cw, ch, 0, 0, out.width, out.height);
    onSelectPhoto(out.toDataURL('image/jpeg', 0.88));
    onClose();
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-3 md:p-5"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0A1320]">
          <div className="flex items-center gap-2 min-w-0">
            <Crop className="h-4 w-4 text-emerald-500 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                {lang === 'en'
                  ? `Select Applicant Photo — PDF #${serialNumber}`
                  : `ব্যক্তির ছবি নির্বাচন করুন — PDF #${serialNumber}`}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {fileName ||
                  (lang === 'en'
                    ? 'Click a detected photo below or drag over the face on the PDF page.'
                    : 'নিচের ছবি থেকে ক্লিক করুন অথবা PDF পেজে মুখমণ্ডলের ওপর ড্র্যাগ করে ক্রপ করুন।')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!normalizedSelection}
              onClick={handleSaveCrop}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-40 px-3 text-xs font-semibold text-white dark:text-slate-950 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'Save Crop' : 'ক্রপ সেভ করুন'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1B2B] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Detected Embedded Images Quick-Pick Strip */}
        {candidates.length > 0 && (
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-emerald-500/[0.04]">
            <div className="flex items-center gap-2 mb-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
              <ImageIcon className="h-3.5 w-3.5 text-emerald-500" />
              <span>
                {lang === 'en'
                  ? 'Images found inside PDF (click the person’s photo):'
                  : 'PDF এর ভেতরে পাওয়া ছবিসমূহ (ব্যক্তির ছবিতে ক্লিক করুন):'}
              </span>
            </div>
            <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
              {candidates.map((c, idx) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    onSelectPhoto(c.dataUrl);
                    onClose();
                  }}
                  title={lang === 'en' ? `Use image #${idx + 1}` : `ছবি #${idx + 1} ব্যবহার করুন`}
                  className="shrink-0 group relative rounded-lg border-2 border-slate-300 dark:border-slate-700 hover:border-emerald-500 bg-white overflow-hidden cursor-pointer transition-colors"
                >
                  <img
                    src={c.dataUrl}
                    alt={`PDF image ${idx + 1}`}
                    className="h-16 w-14 object-cover object-top"
                  />
                  <span className="absolute bottom-0 inset-x-0 bg-slate-950/70 text-[9px] font-semibold text-white py-0.5 text-center opacity-0 group-hover:opacity-100 transition-opacity">
                    {lang === 'en' ? 'Use' : 'নিন'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Interactive Drag-to-Crop PDF Page Preview */}
        <div className="flex-1 overflow-auto bg-slate-200/80 dark:bg-[#070E17] p-4 flex flex-col items-center">
          {loading && (
            <div className="flex items-center gap-2 py-12 text-sm text-slate-600 dark:text-slate-300">
              <Loader2 className="h-5 w-5 animate-spin text-emerald-500" />
              <span>{lang === 'en' ? 'Preparing PDF page...' : 'PDF পেজ প্রস্তুত হচ্ছে...'}</span>
            </div>
          )}

          {!loading && error && (
            <div className="my-8 max-w-sm rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-center space-y-2">
              <AlertCircle className="h-5 w-5 text-rose-500 mx-auto" />
              <p className="text-xs text-rose-700 dark:text-rose-300">{error}</p>
            </div>
          )}

          {!loading && !error && pageDataUrl && (
            <>
              <p className="mb-2 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                {lang === 'en'
                  ? 'Drag a rectangle over the applicant’s face on the page, then click Save Crop.'
                  : 'নিচের পেজে ব্যক্তির ছবির ওপর মাউস/আঙুল ড্র্যাগ করে বক্স আঁকুন, তারপর "ক্রপ সেভ করুন" ক্লিক করুন।'}
              </p>
              <div
                className="relative inline-block select-none touch-none shadow-lg border border-slate-400/50 bg-white cursor-crosshair max-w-full"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
              >
                <img
                  ref={imgRef}
                  src={pageDataUrl}
                  alt="PDF page"
                  draggable={false}
                  className="block max-w-full h-auto max-h-[60vh] pointer-events-none"
                />
                {normalizedSelection && (
                  <div
                    className="absolute border-2 border-emerald-500 bg-emerald-500/20 pointer-events-none"
                    style={{
                      left: `${normalizedSelection.x}px`,
                      top: `${normalizedSelection.y}px`,
                      width: `${normalizedSelection.w}px`,
                      height: `${normalizedSelection.h}px`,
                    }}
                  />
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
