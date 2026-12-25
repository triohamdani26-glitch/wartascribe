import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Clock,
  Cloud,
  Download,
  FileAudio,
  Loader2,
  Lock,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { WHISPER_PRESETS } from '../constants/presets';
import type { TranscriptRecord } from '../types';
import { formatDateId, formatDurationHuman, formatFileSize } from '../utils/format';

interface DashboardProps {
  transcripts: TranscriptRecord[];
  glossaryCount: number;
  hasApiKey: boolean;
  onOpenUpload: () => void;
  onOpenTranscript: (id: string) => void;
  onExportTranscript: (record: TranscriptRecord) => void;
  onDeleteTranscript: (id: string) => void;
  onOpenSettings: () => void;
  onOpenGlossary: () => void;
}

export function Dashboard({
  transcripts,
  glossaryCount,
  hasApiKey,
  onOpenUpload,
  onOpenTranscript,
  onExportTranscript,
  onDeleteTranscript,
  onOpenSettings,
  onOpenGlossary,
}: DashboardProps) {
  const [query, setQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | 'gemini-free' | 'whisper-local'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const stats = useMemo(() => {
    const totalDuration = transcripts.reduce((acc, t) => acc + (t.durationSec || 0), 0);
    const localCount = transcripts.filter((t) => t.mode === 'whisper-local').length;
    const cloudCount = transcripts.filter((t) => t.mode === 'gemini-free').length;
    return {
      total: transcripts.length,
      totalDuration,
      localCount,
      cloudCount,
    };
  }, [transcripts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return transcripts.filter((item) => {
      if (modeFilter !== 'all' && item.mode !== modeFilter) return false;
      if (!q) return true;
      const speakerValues = Object.values(item.speakerNames).join(' ').toLowerCase();
      const textPreview = item.segments
        .slice(0, 5)
        .map((s) => s.text)
        .join(' ')
        .toLowerCase();
      return (
        item.title.toLowerCase().includes(q) ||
        item.fileName.toLowerCase().includes(q) ||
        speakerValues.includes(q) ||
        textPreview.includes(q)
      );
    });
  }, [transcripts, query, modeFilter]);

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      {/* Header / Primary Action */}
      <section className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Meja Transkrip Redaksi
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
            Ubah rekaman wawancara, konferensi pers, dan video lapangan menjadi naskah akurat
            ber-timestamp. Pilih <strong className="font-semibold text-slate-800">Gemini Transcribe 1 Free Tier</strong> atau{' '}
            <strong className="font-semibold text-emerald-700">Whisper Lokal 100% Privat</strong> langsung di browser.
          </p>
        </div>

        <button
          id="dashboard-new-transcript-btn"
          type="button"
          onClick={onOpenUpload}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white shadow-md shadow-blue-700/20 transition hover:bg-blue-800 active:scale-[0.99]"
        >
          <Plus className="h-4.5 w-4.5" />
          <span>Transkrip File Baru</span>
        </button>
      </section>

      {/* Helpful banner when Gemini API key isn't configured yet */}
      {!hasApiKey && (
        <div className="mt-6 flex flex-col gap-3 rounded-xl border border-blue-200/80 bg-blue-50/70 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Sparkles className="mt-0.5 h-4.5 w-4.5 shrink-0 text-blue-700" />
            <div className="text-sm text-slate-700">
              <span className="font-semibold text-slate-900">Gemini API Key belum dipasang.</span>{' '}
              Anda tetap bisa langsung memakai <strong>Mode Lokal (Whisper)</strong> secara gratis &amp; offline, atau masukkan kunci gratis Google AI Studio untuk mengaktifkan <strong>Gemini Transcribe 1</strong> (diarization + 1.000 glosarium).
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            className="shrink-0 self-start rounded-lg border border-blue-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-50 sm:self-center"
          >
            Atur API Key
          </button>
        </div>
      )}

      {/* Summary Stats */}
      <section className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4" aria-label="Ringkasan transkrip">
        <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Rekaman</span>
            <FileAudio className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900">{stats.total}</p>
          <p className="mt-0.5 text-xs text-slate-500">Tersimpan di IndexedDB</p>
        </div>

        <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Durasi</span>
            <Clock className="h-4 w-4 text-slate-500" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900">
            {formatDurationHuman(stats.totalDuration)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">Siap diputar &amp; dikutip</p>
        </div>

        <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Mode Dipakai</span>
            <Lock className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900">
            {stats.cloudCount} <span className="text-sm font-normal text-slate-400">/</span> {stats.localCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">Cloud Gratis / Lokal Privat</p>
        </div>

        <button
          type="button"
          onClick={onOpenGlossary}
          className="rounded-xl border border-slate-200/90 bg-white p-4 text-left shadow-xs transition hover:border-blue-300 hover:bg-blue-50/20"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Preset Glosarium</span>
            <BookOpen className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900">{glossaryCount}</p>
          <p className="mt-0.5 text-xs text-blue-700 font-medium">Kelola istilah liputan →</p>
        </button>
      </section>

      {/* Search and Filter Bar */}
      <section className="mt-7 rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-200/80 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="dashboard-search-input"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari judul, nama file, narasumber, atau isi kutipan..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/15 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(
              [
                { id: 'all', label: 'Semua' },
                { id: 'gemini-free', label: 'Gemini Free' },
                { id: 'whisper-local', label: 'Lokal Privat' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setModeFilter(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  modeFilter === tab.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Transcript History List */}
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <FileAudio className="h-6 w-6" />
            </div>
            <h2 className="mt-4 font-display text-base font-bold text-slate-900">
              {transcripts.length === 0 ? 'Belum ada riwayat transkrip' : 'Tidak ada rekaman yang cocok'}
            </h2>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              {transcripts.length === 0
                ? 'Unggah file audio atau video wawancara pertama Anda untuk memulai transkripsi.'
                : 'Coba ubah kata kunci pencarian atau pilih filter mode lainnya.'}
            </p>
            {transcripts.length === 0 && (
              <button
                type="button"
                onClick={onOpenUpload}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
              >
                <Plus className="h-4 w-4" />
                Transkrip File Baru
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((item) => {
              const speakerCount = Object.keys(item.speakerNames).length || 1;
              const isLocal = item.mode === 'whisper-local';
              const presetLabel = item.whisperPreset ? WHISPER_PRESETS[item.whisperPreset].name : 'Dolphin';

              return (
                <article
                  key={item.id}
                  className="group flex flex-col gap-3 px-4 py-4 transition hover:bg-slate-50/90 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <button
                    type="button"
                    onClick={() => onOpenTranscript(item.id)}
                    className="flex min-w-0 flex-1 items-start gap-3.5 text-left focus:outline-none"
                  >
                    <div
                      className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                        isLocal
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-blue-200 bg-blue-50 text-blue-700'
                      }`}
                    >
                      {isLocal ? <Lock className="h-4.5 w-4.5" /> : <Cloud className="h-4.5 w-4.5" />}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate font-display text-sm font-bold text-slate-900 group-hover:text-blue-700 sm:text-[15px]">
                          {item.title}
                        </h3>
                        {item.isDemo && (
                          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                            Contoh Demo
                          </span>
                        )}
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        <StatusBadge status={item.status} />
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${
                            isLocal
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-blue-50 text-blue-700'
                          }`}
                        >
                          {isLocal ? `Lokal • ${presetLabel}` : 'Gemini Transcribe 1'}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-600">
                          <Clock className="h-3 w-3 text-slate-400" />
                          {formatDurationHuman(item.durationSec)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3 w-3 text-slate-400" />
                          {speakerCount} pembicara
                        </span>
                        <span className="hidden text-slate-400 sm:inline">•</span>
                        <span>{formatDateId(item.createdAt)}</span>
                        <span className="hidden text-slate-400 md:inline">
                          ({formatFileSize(item.fileSize)})
                        </span>
                      </div>
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center justify-end gap-1.5 pl-13 sm:pl-0">
                    <button
                      type="button"
                      onClick={() => onOpenTranscript(item.id)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                    >
                      Buka Editor
                    </button>

                    <button
                      type="button"
                      onClick={() => onExportTranscript(item)}
                      disabled={item.status !== 'completed'}
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40"
                      title="Ekspor Transkrip (TXT, DOCX, SRT, VTT)"
                    >
                      <Download className="h-4 w-4" />
                    </button>

                    {confirmDeleteId === item.id ? (
                      <div className="flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteTranscript(item.id);
                            setConfirmDeleteId(null);
                          }}
                          className="text-xs font-bold text-rose-700 hover:underline"
                        >
                          Hapus
                        </button>
                        <span className="text-rose-300">|</span>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-xs font-medium text-slate-600 hover:underline"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="rounded-lg border border-transparent p-1.5 text-slate-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                        title="Hapus Transkrip"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}

function StatusBadge({ status }: { status: TranscriptRecord['status'] }) {
  if (status === 'completed') {
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Selesai
      </span>
    );
  }
  if (status === 'processing') {
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-blue-700">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Memproses
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
      <AlertCircle className="h-3.5 w-3.5" />
      Gagal
    </span>
  );
}
