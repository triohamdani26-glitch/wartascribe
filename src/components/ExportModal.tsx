import { Check, Copy, Download, FileCode2, FileText, FileType2, Loader2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ExportOptions, TranscriptRecord } from '../types';
import {
  buildSrtContent,
  buildTxtContent,
  buildVttContent,
  downloadTranscript,
} from '../utils/exporters';

interface ExportModalProps {
  isOpen: boolean;
  record: TranscriptRecord | null;
  onClose: () => void;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

type ExportFormat = 'txt' | 'docx' | 'srt' | 'vtt';

export function ExportModal({ isOpen, record, onClose, onNotify }: ExportModalProps) {
  const [format, setFormat] = useState<ExportFormat>('docx');
  const [options, setOptions] = useState<ExportOptions>({
    includeTimestamps: true,
    includeSpeakers: true,
  });
  const [busy, setBusy] = useState(false);
  const [copiedPreview, setCopiedPreview] = useState(false);

  const previewText = useMemo(() => {
    if (!record) return '';
    if (format === 'srt') return buildSrtContent(record, options.includeSpeakers).slice(0, 1400);
    if (format === 'vtt') return buildVttContent(record, options.includeSpeakers).slice(0, 1400);
    return buildTxtContent(record, options).slice(0, 1400);
  }, [record, format, options]);

  if (!isOpen || !record) return null;

  const formats: {
    id: ExportFormat;
    label: string;
    ext: string;
    desc: string;
    icon: typeof FileText;
  }[] = [
    {
      id: 'docx',
      label: 'Microsoft Word',
      ext: '.DOCX',
      desc: 'Naskah rapi dengan tabel metadata & warna pembicara',
      icon: FileType2,
    },
    {
      id: 'txt',
      label: 'Teks Polos',
      ext: '.TXT',
      desc: 'Ringan, siap tempel ke CMS redaksi / Google Docs',
      icon: FileText,
    },
    {
      id: 'srt',
      label: 'Subtitle SubRip',
      ext: '.SRT',
      desc: 'Untuk Adobe Premiere, CapCut, DaVinci Resolve, YouTube',
      icon: FileCode2,
    },
    {
      id: 'vtt',
      label: 'Subtitle WebVTT',
      ext: '.VTT',
      desc: 'Standar pemutar video web HTML5 & tag pembicara <v>',
      icon: FileCode2,
    },
  ];

  const handleDownload = async () => {
    setBusy(true);
    try {
      await downloadTranscript(record, format, options);
      onNotify('success', `Berhasil mengunduh transkrip dalam format ${format.toUpperCase()}.`);
    } catch (err) {
      onNotify(
        'error',
        `Gagal mengekspor file: ${err instanceof Error ? err.message : 'Kesalahan tidak diketahui'}`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCopyText = async () => {
    try {
      const fullText =
        format === 'srt'
          ? buildSrtContent(record, options.includeSpeakers)
          : format === 'vtt'
            ? buildVttContent(record, options.includeSpeakers)
            : buildTxtContent(record, options);
      await navigator.clipboard.writeText(fullText);
      setCopiedPreview(true);
      onNotify('success', 'Seluruh isi naskah disalin ke clipboard.');
      setTimeout(() => setCopiedPreview(false), 1800);
    } catch {
      onNotify('error', 'Browser menolak akses clipboard.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Ekspor Transkrip"
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">Ekspor Transkrip</h2>
            <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">
              {record.title} • 100% diproses di browser tanpa unggah ke server
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Tutup"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Format cards */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {formats.map((item) => {
              const Icon = item.icon;
              const active = format === item.id;
              return (
                <button
                  key={item.id}
                  id={`export-format-${item.id}`}
                  type="button"
                  onClick={() => setFormat(item.id)}
                  className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                    active
                      ? 'border-blue-600 bg-blue-50/60 ring-1 ring-blue-600'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                      active ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <Icon className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">{item.label}</span>
                      <span className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                        {item.ext}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">{item.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Format Options */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Opsi Format
            </p>
            <div className="mt-3 flex flex-wrap gap-5">
              {(format === 'txt' || format === 'docx') && (
                <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={options.includeTimestamps}
                    onChange={(e) =>
                      setOptions((prev) => ({ ...prev, includeTimestamps: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-slate-300 accent-blue-700"
                  />
                  <span>Sertakan Timestamp ([MM:SS])</span>
                </label>
              )}
              <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={options.includeSpeakers}
                  onChange={(e) =>
                    setOptions((prev) => ({ ...prev, includeSpeakers: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 accent-blue-700"
                />
                <span>Sertakan Nama Pembicara</span>
              </label>
            </div>
          </div>

          {/* Preview */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Pratinjau Output {format === 'docx' ? '(Struktur Teks DOCX)' : `(${format.toUpperCase()})`}
              </span>
              <button
                type="button"
                onClick={handleCopyText}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50"
              >
                {copiedPreview ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedPreview ? 'Tersalin!' : 'Salin Teks'}</span>
              </button>
            </div>
            <pre className="max-h-48 overflow-auto rounded-xl border border-slate-200 bg-slate-900 p-3.5 font-mono text-xs leading-relaxed whitespace-pre-wrap text-slate-100">
              {previewText}
              {previewText.length >= 1400 ? '\n... (dipotong pada pratinjau)' : ''}
            </pre>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50/70 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Tutup
          </button>
          <button
            id="export-download-btn"
            type="button"
            disabled={busy}
            onClick={handleDownload}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            <span>Unduh .{format.toUpperCase()}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
