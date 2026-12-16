import {Download, FileText, Loader2, Printer, X, AlertCircle} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import type {Language} from '../types';
import {formatBytes, getPdfFile} from '../utils/pdfStore';

interface PdfPreviewModalProps {
  open: boolean;
  lang: Language;
  fileId: string | null;
  fileName: string | null;
  fileSize?: number;
  serialNumber: number;
  autoPrint?: boolean;
  onClose: () => void;
}

export function PdfPreviewModal({
  open,
  lang,
  fileId,
  fileName,
  fileSize = 0,
  serialNumber,
  autoPrint = false,
  onClose,
}: PdfPreviewModalProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [printNote, setPrintNote] = useState<string | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const autoPrintedRef = useRef(false);

  useEffect(() => {
    if (!open || !fileId) {
      setBlobUrl(null);
      setError(null);
      setPrintNote(null);
      autoPrintedRef.current = false;
      return;
    }

    let cancelled = false;
    let createdUrl: string | null = null;
    setLoading(true);
    setError(null);
    setPrintNote(null);
    autoPrintedRef.current = false;

    getPdfFile(fileId)
      .then((stored) => {
        if (cancelled) return;
        if (!stored?.blob) {
          setError(
            lang === 'en'
              ? 'Stored PDF file was not found. Please re-upload it.'
              : 'সংরক্ষিত PDF ফাইলটি পাওয়া যায়নি। অনুগ্রহ করে আবার আপলোড করুন।'
          );
          return;
        }
        const pdfBlob =
          stored.blob.type === 'application/pdf'
            ? stored.blob
            : new Blob([stored.blob], {type: 'application/pdf'});
        createdUrl = URL.createObjectURL(pdfBlob);
        setBlobUrl(createdUrl);
      })
      .catch(() => {
        if (cancelled) return;
        setError(
          lang === 'en'
            ? 'Could not load PDF from browser storage.'
            : 'ব্রাউজার স্টোরেজ থেকে PDF লোড করা যায়নি।'
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [open, fileId, lang]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleDownload = () => {
    if (!blobUrl) return;
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = fileName || `webfile_${serialNumber}.pdf`;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrint = () => {
    setPrintNote(null);
    const frame = iframeRef.current;
    if (!frame?.contentWindow) {
      setPrintNote(
        lang === 'en'
          ? 'PDF is still loading — please wait a moment.'
          : 'PDF লোড হচ্ছে — একটু অপেক্ষা করে প্রিন্ট করুন।'
      );
      return;
    }
    try {
      frame.contentWindow.focus();
      frame.contentWindow.print();
    } catch {
      setPrintNote(
        lang === 'en'
          ? 'Direct print is restricted by this browser. Use the PDF viewer print icon or Download.'
          : 'ব্রাউজার সরাসরি প্রিন্ট ব্লক করেছে — ভিউয়ারের প্রিন্ট আইকন বা ডাউনলোড ব্যবহার করুন।'
      );
    }
  };

  const handleIframeLoad = () => {
    if (autoPrint && !autoPrintedRef.current) {
      autoPrintedRef.current = true;
      window.setTimeout(() => handlePrint(), 350);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-3 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={fileName || `PDF #${serialNumber}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl h-[88vh] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0A1320]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <FileText className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                PDF #{serialNumber} — {fileName || `webfile_${serialNumber}.pdf`}
              </h3>
              {fileSize > 0 && (
                <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {formatBytes(fileSize)}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={!blobUrl}
              onClick={handleDownload}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1B2B] hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{lang === 'en' ? 'Download' : 'ডাউনলোড'}</span>
            </button>
            <button
              type="button"
              disabled={!blobUrl}
              onClick={handlePrint}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-45 px-2.5 text-xs font-semibold text-white dark:text-slate-950 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{lang === 'en' ? 'Print' : 'প্রিন্ট'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={lang === 'en' ? 'Close preview' : 'বন্ধ করুন'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1B2B] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {printNote && (
          <div className="px-4 py-2 bg-amber-500/12 border-b border-amber-500/30 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{printNote}</span>
          </div>
        )}

        {/* Viewer Body */}
        <div className="flex-1 bg-slate-200/70 dark:bg-[#070E17] relative flex items-center justify-center overflow-hidden">
          {loading && (
            <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
              <Loader2 className="h-5 w-5 animate-spin text-emerald-500" />
              <span>{lang === 'en' ? 'Loading PDF...' : 'PDF লোড হচ্ছে...'}</span>
            </div>
          )}

          {!loading && error && (
            <div className="max-w-sm rounded-xl border border-rose-500/40 bg-rose-500/10 p-5 text-center space-y-2">
              <AlertCircle className="h-6 w-6 text-rose-500 mx-auto" />
              <p className="text-xs font-medium text-rose-700 dark:text-rose-300">{error}</p>
            </div>
          )}

          {!loading && !error && blobUrl && (
            <iframe
              ref={iframeRef}
              src={`${blobUrl}#toolbar=1&navpanes=0`}
              title={`PDF Preview #${serialNumber}`}
              onLoad={handleIframeLoad}
              className="w-full h-full border-0 bg-white"
            />
          )}
        </div>
      </div>
    </div>
  );
}
