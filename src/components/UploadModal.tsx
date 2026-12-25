import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Cloud,
  Cpu,
  FileAudio,
  Gauge,
  KeyRound,
  Loader2,
  Lock,
  Sparkles,
  UploadCloud,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  ACCEPTED_AUDIO_VIDEO_EXTENSIONS,
  ACCEPTED_MIME_TYPES,
  LANGUAGE_OPTIONS,
  LONG_AUDIO_THRESHOLD_SEC,
  MAX_CUSTOM_VOCAB_TERMS,
  PRIVACY_WARNING_GEMINI_FREE,
  WHISPER_PRESETS,
} from '../constants/presets';
import type {
  AppSettings,
  GlossaryPreset,
  LanguageCode,
  TranscriptionJobOptions,
  TranscriptionMode,
  TranscriptionProgress,
  WhisperPresetId,
} from '../types';
import { createDemoWavBlob } from '../utils/demoAudio';
import { formatDurationHuman, formatFileSize, parseGlossaryInput } from '../utils/format';

interface UploadModalProps {
  isOpen: boolean;
  settings: AppSettings;
  glossaries: GlossaryPreset[];
  isProcessing: boolean;
  progress: TranscriptionProgress | null;
  onClose: () => void;
  onStartJob: (options: TranscriptionJobOptions) => Promise<void>;
  onRunMockDemo: (options: {
    title: string;
    file: File;
    language: LanguageCode;
    mode: TranscriptionMode;
    whisperPreset: WhisperPresetId;
    diarization: boolean;
    restoreAudio: boolean;
    customVocabulary: string[];
  }) => Promise<void>;
  onOpenSettings: () => void;
  onSaveQuickGlossary: (name: string, terms: string[]) => Promise<void>;
}

export function UploadModal({
  isOpen,
  settings,
  glossaries,
  isProcessing,
  progress,
  onClose,
  onStartJob,
  onRunMockDemo,
  onOpenSettings,
  onSaveQuickGlossary,
}: UploadModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [detectedDuration, setDetectedDuration] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  const [language, setLanguage] = useState<LanguageCode>(settings.defaultLanguage);
  const [mode, setMode] = useState<TranscriptionMode>(settings.defaultMode);
  const [whisperPreset, setWhisperPreset] = useState<WhisperPresetId>(settings.defaultWhisperPreset);
  const [diarization, setDiarization] = useState(true);
  const [restoreAudio, setRestoreAudio] = useState(true);

  const [selectedPresetId, setSelectedPresetId] = useState<string>('');
  const [rawGlossary, setRawGlossary] = useState('');
  const [showGlossaryBox, setShowGlossaryBox] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setLanguage(settings.defaultLanguage);
    setMode(settings.defaultMode);
    setWhisperPreset(settings.defaultWhisperPreset);
  }, [isOpen, settings.defaultLanguage, settings.defaultMode, settings.defaultWhisperPreset]);

  if (!isOpen) return null;

  const parsedTerms = parseGlossaryInput(rawGlossary, MAX_CUSTOM_VOCAB_TERMS);
  const hasApiKey = settings.geminiApiKey.trim().length > 0;
  const needsChunking = detectedDuration !== null && detectedDuration > LONG_AUDIO_THRESHOLD_SEC;

  const inspectSelectedFile = (candidate: File) => {
    setFileError(null);
    const lower = candidate.name.toLowerCase();
    const isExtValid = ACCEPTED_AUDIO_VIDEO_EXTENSIONS.some((ext) => lower.endsWith(ext));
    const isMimeValid =
      candidate.type.startsWith('audio/') || candidate.type.startsWith('video/');

    if (!isExtValid && !isMimeValid) {
      setFileError(
        `Format file tidak didukung. Gunakan: ${ACCEPTED_AUDIO_VIDEO_EXTENSIONS.join(', ').toUpperCase()}`
      );
      return;
    }

    setFile(candidate);
    const cleanTitle = candidate.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
    setTitle(cleanTitle);
    setDetectedDuration(null);

    // Probe duration via HTMLMediaElement metadata
    const probeUrl = URL.createObjectURL(candidate);
    const media = document.createElement(candidate.type.startsWith('video/') ? 'video' : 'audio');
    media.preload = 'metadata';
    media.src = probeUrl;
    media.onloadedmetadata = () => {
      if (Number.isFinite(media.duration) && media.duration > 0) {
        setDetectedDuration(media.duration);
      }
      URL.revokeObjectURL(probeUrl);
    };
    media.onerror = () => {
      URL.revokeObjectURL(probeUrl);
    };
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) inspectSelectedFile(dropped);
  };

  const handleApplyGlossaryPreset = (presetId: string) => {
    setSelectedPresetId(presetId);
    if (!presetId) return;
    const found = glossaries.find((g) => g.id === presetId);
    if (found) {
      const merged = parseGlossaryInput(
        [rawGlossary, found.terms.join('\n')].filter(Boolean).join('\n'),
        MAX_CUSTOM_VOCAB_TERMS
      );
      setRawGlossary(merged.join('\n'));
      setShowGlossaryBox(true);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setFileError('Pilih atau seret file audio/video terlebih dahulu.');
      return;
    }
    if (mode === 'gemini-free' && !hasApiKey) {
      setFileError(
        'Masukkan Gemini API Key di Pengaturan terlebih dahulu, atau pilih Mode Lokal (Whisper).'
      );
      return;
    }

    await onStartJob({
      file,
      title: title.trim() || file.name,
      language,
      mode,
      whisperPreset,
      diarization: mode === 'gemini-free' ? diarization : false,
      restoreAudio,
      customVocabulary: parsedTerms,
      geminiApiKey: settings.geminiApiKey.trim(),
    });
  };

  const handleQuickDemoSimulation = async () => {
    const demoBlob = createDemoWavBlob(38, Date.now());
    const demoFile = new File([demoBlob], 'simulasi_wawancara_redaksi.wav', {
      type: 'audio/wav',
    });
    await onRunMockDemo({
      title: title.trim() || 'Simulasi Wawancara: Evaluasi Infrastruktur Digital Daerah 2026',
      file: demoFile,
      language,
      mode,
      whisperPreset,
      diarization,
      restoreAudio,
      customVocabulary: parsedTerms,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-xs sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Transkrip File Baru"
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Transkrip File Baru
            </h2>
            <p className="text-xs text-slate-500">
              Ekstrak audio 16kHz mono di browser • otomatis potong &gt;15 mnt (segmen 14 mnt + overlap 5 dtk)
            </p>
          </div>
          {!isProcessing && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Tutup modal"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Live Processing View */}
        {isProcessing && progress ? (
          <div className="space-y-5 p-6">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-700">
                <Loader2 className="h-6 w-6 animate-spin" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-display text-base font-bold text-slate-900">
                  {progress.message}
                </p>
                {progress.detail && (
                  <p className="mt-0.5 text-xs text-slate-500">{progress.detail}</p>
                )}
              </div>
              <span className="font-mono text-sm font-bold text-blue-700">
                {Math.round(progress.overallPercent)}%
              </span>
            </div>

            {/* Overall Progress Bar */}
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-blue-700 transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(4, progress.overallPercent))}%` }}
              />
            </div>

            {/* Model Download Progress (Whisper first-time download) */}
            {progress.modelDownload && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-emerald-900">
                    Mengunduh Model Whisper Lokal ({WHISPER_PRESETS[whisperPreset].name})
                  </span>
                  <span className="font-mono font-semibold text-emerald-800">
                    {Math.round(progress.modelDownload.progress)}%
                  </span>
                </div>
                <p className="mt-1 truncate font-mono text-[11px] text-emerald-700">
                  {progress.modelDownload.file}
                  {progress.modelDownload.loaded && progress.modelDownload.total
                    ? ` (${formatFileSize(progress.modelDownload.loaded)} / ${formatFileSize(progress.modelDownload.total)})`
                    : ''}
                </p>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-emerald-200/80">
                  <div
                    className="h-full rounded-full bg-emerald-600 transition-all duration-200"
                    style={{ width: `${Math.min(100, progress.modelDownload.progress)}%` }}
                  />
                </div>
                <p className="mt-2 text-[11px] text-emerald-800/80">
                  Unduhan hanya dilakukan sekali — setelahnya model tersimpan di cache browser untuk dipakai offline.
                </p>
              </div>
            )}

            {/* Chunk / Engine Badges */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {progress.engineUsed && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
                  <Cpu className="h-3.5 w-3.5 text-slate-500" />
                  Audio Engine:{' '}
                  {progress.engineUsed === 'ffmpeg-mt'
                    ? 'ffmpeg.wasm (Multi-thread)'
                    : progress.engineUsed === 'ffmpeg-st'
                      ? 'ffmpeg.wasm (Single-thread)'
                      : 'Web Audio API (Fallback)'}
                </span>
              )}
              {progress.deviceUsed && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700">
                  Backend: {progress.deviceUsed === 'webgpu' ? 'WebGPU' : 'WebAssembly'}
                </span>
              )}
              {progress.totalChunks && progress.totalChunks > 1 && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 font-semibold text-blue-700">
                  Segmen {progress.currentChunk ?? 1} / {progress.totalChunks}
                </span>
              )}
            </div>
          </div>
        ) : (
          /* Upload Configuration Form */
          <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <div className="flex-1 space-y-5 overflow-y-auto p-5">
            {/* Drag & Drop Zone */}
            <div>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition ${
                  dragActive
                    ? 'border-blue-600 bg-blue-50/70'
                    : file
                      ? 'border-emerald-300 bg-emerald-50/30 hover:border-emerald-400'
                      : 'border-slate-300 bg-slate-50/70 hover:border-blue-400 hover:bg-blue-50/20'
                }`}
              >
                <input
                  ref={fileInputRef}
                  id="upload-file-input"
                  type="file"
                  accept={ACCEPTED_MIME_TYPES}
                  onChange={(e) => {
                    const selected = e.target.files?.[0];
                    if (selected) inspectSelectedFile(selected);
                  }}
                  className="hidden"
                />

                {file ? (
                  <div className="flex flex-col items-center">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                      <FileAudio className="h-5 w-5" />
                    </div>
                    <p className="mt-2.5 max-w-md truncate text-sm font-bold text-slate-900">
                      {file.name}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {formatFileSize(file.size)}
                      {detectedDuration !== null ? ` • ${formatDurationHuman(detectedDuration)}` : ''}
                      {' • '}Klik atau seret file lain untuk mengganti
                    </p>
                    {needsChunking && (
                      <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-semibold text-blue-800">
                        Durasi &gt;15 menit: akan otomatis dipecah per 14 menit (overlap 5 detik)
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col items-center">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-100/80 text-blue-700">
                      <UploadCloud className="h-5.5 w-5.5" />
                    </div>
                    <p className="mt-2.5 text-sm font-bold text-slate-900">
                      Seret &amp; lepaskan rekaman di sini, atau klik untuk memilih file
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Mendukung MP3, M4A, WAV, OGG, AAC, MP4, MOV
                    </p>
                  </div>
                )}
              </div>

              {fileError && (
                <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-rose-600">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  {fileError}
                </p>
              )}

              {file && (
                <div className="mt-3">
                  <label className="text-xs font-bold text-slate-700">Judul Naskah</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Judul wawancara / liputan"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              )}
            </div>

            {/* Dual-Mode Transcription Selector */}
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Mesin Transkripsi
              </label>
              <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {/* Mode 1: Gemini Transcribe 1 Free Tier */}
                <button
                  id="mode-gemini-btn"
                  type="button"
                  onClick={() => setMode('gemini-free')}
                  className={`flex flex-col rounded-xl border p-3.5 text-left transition ${
                    mode === 'gemini-free'
                      ? 'border-blue-600 bg-blue-50/50 ring-1 ring-blue-600'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                      <Cloud className="h-4 w-4 text-blue-600" />
                      Gemini Transcribe 1
                    </span>
                    <span className="rounded-md bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-800">
                      Free Tier
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    Super cepat &amp; akurat. Mendukung pemisahan hingga 8 pembicara + glosarium 1.000 istilah.
                  </p>
                  <div className="mt-2 flex items-center gap-1.5 text-[11px]">
                    {hasApiKey ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        API Key siap dipakai
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                        <KeyRound className="h-3.5 w-3.5" />
                        Perlu API Key gratis
                      </span>
                    )}
                  </div>
                </button>

                {/* Mode 2: Whisper Local Private */}
                <button
                  id="mode-whisper-btn"
                  type="button"
                  onClick={() => setMode('whisper-local')}
                  className={`flex flex-col rounded-xl border p-3.5 text-left transition ${
                    mode === 'whisper-local'
                      ? 'border-emerald-600 bg-emerald-50/50 ring-1 ring-emerald-600'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                      <Lock className="h-4 w-4 text-emerald-600" />
                      Mode Lokal / Privat
                    </span>
                    <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                      100% Offline
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    Whisper WebGPU/WASM langsung di browser. Audio tidak pernah keluar dari perangkat Anda.
                  </p>
                  <p className="mt-2 text-[11px] font-semibold text-emerald-700">
                    Cocok untuk wawancara sensitif &amp; off-the-record
                  </p>
                </button>
              </div>

              {/* Privacy Warning for Gemini Free Tier */}
              {mode === 'gemini-free' && (
                <div className="mt-3 flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <span>{PRIVACY_WARNING_GEMINI_FREE}</span>
                  </div>
                  {!hasApiKey && (
                    <button
                      type="button"
                      onClick={onOpenSettings}
                      className="shrink-0 self-start rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100 sm:self-center"
                    >
                      Isi API Key
                    </button>
                  )}
                </div>
              )}

              {/* TurboScribe-style Whisper Presets (Cheetah / Dolphin / Whale) */}
              {mode === 'whisper-local' && (
                <div className="mt-3 rounded-xl border border-emerald-200/80 bg-emerald-50/35 p-3.5">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                    <Gauge className="h-3.5 w-3.5" />
                    Pilih Preset Kecepatan Whisper Lokal
                  </p>
                  <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {(['cheetah', 'dolphin', 'whale'] as WhisperPresetId[]).map((pid) => {
                      const cfg = WHISPER_PRESETS[pid];
                      const active = whisperPreset === pid;
                      return (
                        <button
                          key={pid}
                          id={`whisper-preset-${pid}`}
                          type="button"
                          onClick={() => setWhisperPreset(pid)}
                          className={`rounded-xl border p-2.5 text-left transition ${
                            active
                              ? 'border-emerald-600 bg-white shadow-xs ring-1 ring-emerald-600'
                              : 'border-slate-200 bg-white/80 hover:border-emerald-300'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-900">{cfg.name}</span>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                              {cfg.tagline}
                            </span>
                          </div>
                          <p className="mt-1 font-mono text-[10px] text-slate-500">
                            {cfg.modelId.split('/')[1]} ({cfg.approxSizeLabel})
                          </p>
                          <p className="mt-1 text-[11px] leading-snug text-slate-600">
                            {cfg.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Language + Processing Toggles */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="upload-language-select" className="text-xs font-bold text-slate-700">
                  Bahasa Audio
                </label>
                <select
                  id="upload-language-select"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                >
                  {LANGUAGE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-slate-500">
                  {LANGUAGE_OPTIONS.find((o) => o.value === language)?.hint}
                </p>
              </div>

              <div className="space-y-2.5">
                <span className="block text-xs font-bold text-slate-700">Opsi Audio &amp; Pembicara</span>

                {/* Diarization Toggle */}
                <label
                  className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 transition ${
                    mode === 'whisper-local'
                      ? 'border-slate-200 bg-slate-50 opacity-65'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <input
                    id="upload-diarization-toggle"
                    type="checkbox"
                    checked={mode === 'gemini-free' ? diarization : false}
                    disabled={mode === 'whisper-local'}
                    onChange={(e) => setDiarization(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded accent-blue-700"
                  />
                  <div className="text-xs">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                      <Users className="h-3.5 w-3.5 text-blue-600" />
                      Kenali Pembicara (Diarization)
                    </span>
                    <p className="text-[11px] text-slate-500">
                      {mode === 'whisper-local'
                        ? 'Otomatis tersedia di mode Gemini; di lokal Anda dapat menamai pembicara manual.'
                        : 'Otomatis pisahkan hingga 8 narasumber (Speaker 0, Speaker 1, ...).'}
                    </p>
                  </div>
                </label>

                {/* Restore Audio Toggle */}
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5 transition hover:bg-slate-50">
                  <input
                    id="upload-restore-toggle"
                    type="checkbox"
                    checked={restoreAudio}
                    onChange={(e) => setRestoreAudio(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded accent-blue-700"
                  />
                  <div className="text-xs">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                      <Wand2 className="h-3.5 w-3.5 text-indigo-600" />
                      Perjelas Suara / Restore Audio
                    </span>
                    <p className="text-[11px] text-slate-500">
                      Filter high-pass + normalisasi volume untuk rekaman lapangan yang bising.
                    </p>
                  </div>
                </label>
              </div>
            </div>

            {/* Optional Glossary / Custom Vocabulary Box */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowGlossaryBox((s) => !s)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 hover:text-blue-700"
                >
                  <BookOpen className="h-3.5 w-3.5 text-indigo-600" />
                  <span>Glosarium Istilah / Nama Narasumber (Opsional)</span>
                  <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[11px] text-slate-600">
                    {parsedTerms.length} / 1.000
                  </span>
                </button>

                <select
                  aria-label="Pilih preset glosarium liputan"
                  value={selectedPresetId}
                  onChange={(e) => handleApplyGlossaryPreset(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
                >
                  <option value="">+ Muat dari Preset Liputan...</option>
                  {glossaries.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.terms.length})
                    </option>
                  ))}
                </select>
              </div>

              {(showGlossaryBox || parsedTerms.length > 0) && (
                <div className="mt-2.5 space-y-2">
                  <textarea
                    rows={3}
                    value={rawGlossary}
                    onChange={(e) => setRawGlossary(e.target.value)}
                    placeholder="Masukkan nama tokoh, instansi, istilah teknis, atau akronim (pisahkan dengan koma atau baris baru). Contoh: Kementerian ESDM, PLTU Suralaya, APBN, Bahlil Lahadalia"
                    className="w-full rounded-lg border border-slate-200 bg-white p-2.5 font-mono text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                  />
                  {parsedTerms.length > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-slate-500">
                        {mode === 'gemini-free'
                          ? 'Dikirim ke Gemini Transcribe 1 (custom_vocabulary).'
                          : 'Tersimpan sebagai referensi naskah lokal.'}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          const presetName = window.prompt(
                            'Simpan daftar istilah ini sebagai preset liputan baru:',
                            title ? `Glosarium: ${title.slice(0, 32)}` : 'Preset Liputan Baru'
                          );
                          if (presetName?.trim()) {
                            await onSaveQuickGlossary(presetName.trim(), parsedTerms);
                          }
                        }}
                        className="text-xs font-semibold text-blue-700 hover:underline"
                      >
                        Simpan sebagai Preset
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            </div>

            {/* Pinned Footer Actions */}
            <div className="flex shrink-0 flex-col-reverse gap-2.5 border-t border-slate-200 bg-slate-50/80 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <button
                id="upload-run-demo-btn"
                type="button"
                onClick={handleQuickDemoSimulation}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                title="Uji alur upload → editor → ekspor secara instan tanpa file lokal"
              >
                <Sparkles className="h-3.5 w-3.5 text-blue-600" />
                Uji Alur dengan Audio Demo
              </button>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  id="upload-start-btn"
                  type="submit"
                  disabled={!file}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-2 text-sm font-semibold text-white shadow-sm shadow-blue-700/20 transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span>Mulai Transkripsi</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
