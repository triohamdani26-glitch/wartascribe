import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Clock,
  Cloud,
  Download,
  Edit3,
  Lock,
  Quote,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getSpeakerStyle, WHISPER_PRESETS } from '../constants/presets';
import { getAudioBlob } from '../storage/db';
import type { TranscriptRecord } from '../types';
import {
  formatDateId,
  formatDurationHuman,
  formatJournalistQuote,
  formatTimestamp,
} from '../utils/format';
import { AudioPlayerBar } from './AudioPlayerBar';
import { SpeakerModal } from './SpeakerModal';

interface EditorViewProps {
  record: TranscriptRecord;
  showTimestamps: boolean;
  autoScroll: boolean;
  onToggleTimestamps: () => void;
  onToggleAutoScroll: () => void;
  onBack: () => void;
  onUpdateRecord: (updated: TranscriptRecord) => void;
  onOpenExport: () => void;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export function EditorView({
  record,
  showTimestamps,
  autoScroll,
  onToggleTimestamps,
  onToggleAutoScroll,
  onBack,
  onUpdateRecord,
  onOpenExport,
  onNotify,
}: EditorViewProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const blockRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(record.durationSec || 0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(record.title);
  const [editingSegId, setEditingSegId] = useState<string | null>(null);
  const [segDraftText, setSegDraftText] = useState('');
  const [copiedSegId, setCopiedSegId] = useState<string | null>(null);
  const [speakerModalOpen, setSpeakerModalOpen] = useState(false);
  const [focusSpeakerId, setFocusSpeakerId] = useState<string | null>(null);
  const [savedBadgeVisible, setSavedBadgeVisible] = useState(false);

  // Load persisted audio blob from IndexedDB
  useEffect(() => {
    let urlToRevoke: string | null = null;
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(record.durationSec || 0);
    setTitleDraft(record.title);

    void getAudioBlob(record.id).then((blob) => {
      if (blob) {
        urlToRevoke = URL.createObjectURL(blob);
        setAudioUrl(urlToRevoke);
      } else {
        setAudioUrl(null);
      }
    });

    return () => {
      if (urlToRevoke) URL.revokeObjectURL(urlToRevoke);
    };
  }, [record.id, record.durationSec, record.title]);

  // Sync playbackRate and volume to HTMLAudioElement
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, audioUrl]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted, audioUrl]);

  const orderedSpeakerIds = useMemo(() => {
    const set = new Set<string>([
      ...Object.keys(record.speakerNames),
      ...record.segments.map((s) => s.speakerId),
    ]);
    return Array.from(set);
  }, [record.speakerNames, record.segments]);

  const activeSegmentId = useMemo(() => {
    if (record.segments.length === 0) return null;
    for (let i = 0; i < record.segments.length; i++) {
      const seg = record.segments[i];
      const nextSeg = record.segments[i + 1];
      const upperBound = nextSeg ? Math.max(seg.end, nextSeg.start) : Math.max(seg.end, duration + 1);
      if (currentTime >= seg.start - 0.05 && currentTime < upperBound) {
        return seg.id;
      }
    }
    return null;
  }, [record.segments, currentTime, duration]);

  // Auto-scroll active segment into view during playback
  useEffect(() => {
    if (!autoScroll || !isPlaying || !activeSegmentId) return;
    const el = blockRefs.current[activeSegmentId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeSegmentId, isPlaying, autoScroll]);

  const activeSpeakerName = useMemo(() => {
    if (!activeSegmentId) return undefined;
    const seg = record.segments.find((s) => s.id === activeSegmentId);
    if (!seg) return undefined;
    return record.speakerNames[seg.speakerId] || seg.speakerId;
  }, [activeSegmentId, record.segments, record.speakerNames]);

  const filteredSegments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return record.segments;
    return record.segments.filter((seg) => {
      const spk = (record.speakerNames[seg.speakerId] || seg.speakerId).toLowerCase();
      return seg.text.toLowerCase().includes(q) || spk.includes(q);
    });
  }, [record.segments, record.speakerNames, searchQuery]);

  const flashSaved = () => {
    setSavedBadgeVisible(true);
    setTimeout(() => setSavedBadgeVisible(false), 1800);
  };

  const handleTogglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !audioUrl) return;
    if (audio.paused) {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        onNotify('error', 'Browser memblokir pemutaran otomatis audio.');
      }
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  };

  const handleSeek = (timeSec: number, autoPlay = false) => {
    const clamped = Math.max(0, Math.min(duration || record.durationSec, timeSec));
    setCurrentTime(clamped);
    const audio = audioRef.current;
    if (audio && audioUrl) {
      audio.currentTime = clamped;
      if (autoPlay && audio.paused) {
        audio
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => {});
      }
    }
  };

  const handleSkip = (deltaSec: number) => {
    handleSeek(currentTime + deltaSec, false);
  };

  const commitTitle = () => {
    setEditingTitle(false);
    const nextTitle = titleDraft.trim();
    if (nextTitle && nextTitle !== record.title) {
      onUpdateRecord({ ...record, title: nextTitle });
      flashSaved();
    } else {
      setTitleDraft(record.title);
    }
  };

  const startEditSegment = (segId: string, currentText: string) => {
    setEditingSegId(segId);
    setSegDraftText(currentText);
  };

  const commitEditSegment = (segId: string) => {
    const trimmed = segDraftText.trim();
    setEditingSegId(null);
    if (!trimmed) return;
    const nextSegments = record.segments.map((seg) =>
      seg.id === segId ? { ...seg, text: trimmed } : seg
    );
    onUpdateRecord({ ...record, segments: nextSegments });
    flashSaved();
  };

  const handleChangeBlockSpeaker = (segId: string, newSpeakerId: string) => {
    const nextSegments = record.segments.map((seg) =>
      seg.id === segId ? { ...seg, speakerId: newSpeakerId } : seg
    );
    onUpdateRecord({ ...record, segments: nextSegments });
    flashSaved();
  };

  const handleSaveGlobalSpeakers = (updatedMap: Record<string, string>) => {
    onUpdateRecord({ ...record, speakerNames: updatedMap });
    flashSaved();
    onNotify('success', 'Nama pembicara diperbarui secara global di seluruh transkrip.');
  };

  const handleCopyQuote = async (segId: string, text: string, speakerId: string, startSec: number) => {
    const speakerName = record.speakerNames[speakerId] || speakerId;
    const formatted = formatJournalistQuote(text, speakerName, startSec);
    try {
      await navigator.clipboard.writeText(formatted);
      setCopiedSegId(segId);
      onNotify('success', 'Kutipan jurnalistik disalin ke clipboard.');
      setTimeout(() => setCopiedSegId(null), 1800);
    } catch {
      onNotify('error', 'Gagal menyalin kutipan ke clipboard.');
    }
  };

  const isLocal = record.mode === 'whisper-local';
  const presetName = record.whisperPreset ? WHISPER_PRESETS[record.whisperPreset].name : 'Dolphin';

  return (
    <div className="min-h-[calc(100vh-4rem)] pb-36">
      {/* Hidden native audio element synced with sticky AudioPlayerBar */}
      {audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          preload="metadata"
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setDuration(d);
          }}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onEnded={() => setIsPlaying(false)}
          onPause={() => setIsPlaying(false)}
          onPlay={() => setIsPlaying(true)}
        />
      )}

      {/* Editor Sub-Header */}
      <div className="border-b border-slate-200/90 bg-white">
        <div className="mx-auto max-w-5xl px-4 py-5 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              id="editor-back-btn"
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Kembali ke Dashboard</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {savedBadgeVisible && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                  <Check className="h-3.5 w-3.5" />
                  Tersimpan lokal
                </span>
              )}

              <button
                id="editor-manage-speakers-btn"
                type="button"
                onClick={() => {
                  setFocusSpeakerId(null);
                  setSpeakerModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <Users className="h-3.5 w-3.5 text-blue-600" />
                <span>Pembicara ({orderedSpeakerIds.length})</span>
              </button>

              <button
                id="editor-export-btn"
                type="button"
                onClick={onOpenExport}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-800"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Ekspor</span>
              </button>
            </div>
          </div>

          {/* Editable Title */}
          <div className="mt-4">
            {editingTitle ? (
              <input
                type="text"
                autoFocus
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={commitTitle}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitTitle();
                  if (e.key === 'Escape') {
                    setTitleDraft(record.title);
                    setEditingTitle(false);
                  }
                }}
                className="w-full rounded-xl border border-blue-500 bg-blue-50/20 px-3 py-1.5 font-display text-xl font-extrabold text-slate-900 focus:outline-none sm:text-2xl"
              />
            ) : (
              <h1
                onClick={() => setEditingTitle(true)}
                title="Klik untuk mengubah judul naskah"
                className="group inline-flex cursor-pointer items-center gap-2 font-display text-xl font-extrabold tracking-tight text-slate-900 hover:text-blue-700 sm:text-2xl"
              >
                <span>{record.title}</span>
                <Edit3 className="h-4 w-4 text-slate-400 opacity-0 transition group-hover:opacity-100" />
              </h1>
            )}

            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold ${
                  isLocal ? 'bg-emerald-50 text-emerald-700' : 'bg-blue-50 text-blue-700'
                }`}
              >
                {isLocal ? <Lock className="h-3 w-3" /> : <Cloud className="h-3 w-3" />}
                {isLocal ? `Whisper Lokal • ${presetName}` : 'Gemini Transcribe 1 (Free Tier)'}
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-slate-600">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                {formatDurationHuman(duration || record.durationSec)}
              </span>
              <span>•</span>
              <span>{formatDateId(record.createdAt)}</span>
              {record.audioRestored && (
                <>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1 text-indigo-700 font-medium">
                    <Sparkles className="h-3 w-3" />
                    Audio Diperjelas
                  </span>
                </>
              )}
              {record.segmentCount && record.segmentCount > 1 && (
                <>
                  <span>•</span>
                  <span>Digabung dari {record.segmentCount} segmen</span>
                </>
              )}
            </div>
          </div>

          {/* Warnings if any */}
          {record.warnings && record.warnings.length > 0 && (
            <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              {record.warnings.map((w, idx) => (
                <p key={idx} className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span>{w}</span>
                </p>
              ))}
            </div>
          )}

          {/* Toolbar: Search + Timestamp Toggle + Auto-Scroll Toggle */}
          <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                id="editor-search-input"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari kata atau pembicara di naskah..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-600">
              <label className="flex cursor-pointer items-center gap-2 select-none">
                <input
                  id="editor-toggle-timestamps"
                  type="checkbox"
                  checked={showTimestamps}
                  onChange={onToggleTimestamps}
                  className="h-3.5 w-3.5 rounded border-slate-300 accent-blue-700"
                />
                <span>Tampilkan Timestamp</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2 select-none">
                <input
                  id="editor-toggle-autoscroll"
                  type="checkbox"
                  checked={autoScroll}
                  onChange={onToggleAutoScroll}
                  className="h-3.5 w-3.5 rounded border-slate-300 accent-blue-700"
                />
                <span>Ikuti Audio Otomatis</span>
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Main Transcript Blocks */}
      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
        <div className="mb-3 flex items-center justify-between text-xs text-slate-500">
          <span>
            Menampilkan {filteredSegments.length} dari {record.segments.length} blok transkrip.
            Klik paragraf untuk melompat ke detik tersebut, atau klik ikon pena untuk menyunting.
          </span>
        </div>

        {filteredSegments.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white py-12 text-center text-sm text-slate-500">
            Tidak ditemukan blok transkrip untuk pencarian &ldquo;{searchQuery}&rdquo;.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredSegments.map((seg) => {
              const isActive = activeSegmentId === seg.id;
              const isEditing = editingSegId === seg.id;
              const spkStyle = getSpeakerStyle(seg.speakerId, orderedSpeakerIds);
              const speakerDisplay = record.speakerNames[seg.speakerId] || seg.speakerId;

              return (
                <div
                  key={seg.id}
                  ref={(el) => {
                    blockRefs.current[seg.id] = el;
                  }}
                  className={`group rounded-2xl border p-4 transition sm:p-5 ${
                    isActive
                      ? 'border-blue-400 bg-blue-50/45 shadow-sm shadow-blue-900/5 ring-1 ring-blue-300/60'
                      : 'border-slate-200/90 bg-white hover:border-slate-300 hover:shadow-xs'
                  }`}
                >
                  {/* Top Row: Speaker Pill + Timestamp + Quick Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {/* Clickable speaker badge -> opens Global Speaker Rename */}
                      <button
                        type="button"
                        onClick={() => {
                          setFocusSpeakerId(seg.speakerId);
                          setSpeakerModalOpen(true);
                        }}
                        title="Klik untuk ubah nama pembicara ini secara global"
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold transition hover:brightness-95 ${spkStyle.bg} ${spkStyle.text} ${spkStyle.border}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${spkStyle.dot}`} />
                        <span>{speakerDisplay}</span>
                      </button>

                      {/* Reassign single block speaker if >1 speakers */}
                      {orderedSpeakerIds.length > 1 && (
                        <select
                          aria-label="Pindahkan pembicara blok ini"
                          value={seg.speakerId}
                          onChange={(e) => handleChangeBlockSpeaker(seg.id, e.target.value)}
                          className="rounded-md border border-transparent bg-transparent px-1 py-0.5 text-[11px] text-slate-400 opacity-0 transition group-hover:border-slate-200 group-hover:bg-white group-hover:text-slate-600 group-hover:opacity-100 focus:opacity-100 focus:outline-none"
                        >
                          {orderedSpeakerIds.map((spkId) => (
                            <option key={spkId} value={spkId}>
                              Ganti ke: {record.speakerNames[spkId] || spkId}
                            </option>
                          ))}
                        </select>
                      )}

                      {showTimestamps && (
                        <button
                          type="button"
                          onClick={() => handleSeek(seg.start, true)}
                          className={`rounded-md px-2 py-0.5 font-mono text-xs font-medium tabular-nums transition ${
                            isActive
                              ? 'bg-blue-700 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-blue-100 hover:text-blue-800'
                          }`}
                          title="Lompat audio ke timestamp ini"
                        >
                          {formatTimestamp(seg.start)}
                        </button>
                      )}
                    </div>

                    {/* Right Quick Actions: Edit & Salin Kutipan */}
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => startEditSegment(seg.id, seg.text)}
                        className="inline-flex items-center gap-1 rounded-lg border border-transparent px-2 py-1 text-xs font-medium text-slate-500 transition hover:border-slate-200 hover:bg-slate-50 hover:text-slate-800"
                        title="Sunting teks blok ini"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleCopyQuote(seg.id, seg.text, seg.speakerId, seg.start)
                        }
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                          copiedSegId === seg.id
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700'
                        }`}
                        title={`Salin kutipan: "${seg.text.slice(0, 32)}..." — [${speakerDisplay}, ${formatTimestamp(seg.start)}]`}
                      >
                        {copiedSegId === seg.id ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            <span>Disalin!</span>
                          </>
                        ) : (
                          <>
                            <Quote className="h-3.5 w-3.5" />
                            <span>Salin Kutipan</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Transcript Text (Clickable to jump audio OR Inline Textarea when editing) */}
                  <div className="mt-2.5">
                    {isEditing ? (
                      <div className="space-y-2">
                        <textarea
                          autoFocus
                          rows={Math.max(2, Math.ceil(segDraftText.length / 85))}
                          value={segDraftText}
                          onChange={(e) => setSegDraftText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') setEditingSegId(null);
                            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                              commitEditSegment(seg.id);
                            }
                          }}
                          className="w-full rounded-xl border border-blue-400 bg-white p-3 text-[15px] leading-relaxed text-slate-900 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                        />
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-400">
                            Ctrl/Cmd + Enter untuk simpan • Esc untuk batal
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingSegId(null)}
                              className="rounded-lg border border-slate-200 px-3 py-1 font-medium text-slate-600 hover:bg-slate-50"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              onClick={() => commitEditSegment(seg.id)}
                              className="rounded-lg bg-blue-700 px-3 py-1 font-semibold text-white hover:bg-blue-800"
                            >
                              Simpan Perubahan
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p
                        onClick={() => handleSeek(seg.start, true)}
                        onDoubleClick={() => startEditSegment(seg.id, seg.text)}
                        className="cursor-pointer text-[15px] leading-relaxed text-slate-800 transition hover:text-slate-950"
                      >
                        {highlightSearchMatch(seg.text, searchQuery)}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Sticky Audio Player */}
      <AudioPlayerBar
        hasAudio={Boolean(audioUrl)}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration || record.durationSec}
        playbackRate={playbackRate}
        volume={volume}
        isMuted={isMuted}
        activeSpeakerName={activeSpeakerName}
        onTogglePlay={handleTogglePlay}
        onSeek={(sec) => handleSeek(sec, false)}
        onSkip={handleSkip}
        onChangeRate={setPlaybackRate}
        onChangeVolume={(v) => {
          setVolume(v);
          if (v > 0 && isMuted) setIsMuted(false);
        }}
        onToggleMute={() => setIsMuted((m) => !m)}
      />

      {/* Global Speaker Rename Modal */}
      <SpeakerModal
        isOpen={speakerModalOpen}
        record={record}
        focusSpeakerId={focusSpeakerId}
        onClose={() => setSpeakerModalOpen(false)}
        onSave={handleSaveGlobalSpeakers}
      />
    </div>
  );
}

function highlightSearchMatch(text: string, query: string) {
  const q = query.trim();
  if (!q) return text;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return parts.map((part, i) =>
    part.toLowerCase() === q.toLowerCase() ? (
      <mark key={i} className="rounded bg-amber-200 px-0.5 text-slate-900">
        {part}
      </mark>
    ) : (
      part
    )
  );
}
