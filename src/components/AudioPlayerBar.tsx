import { Pause, Play, RotateCcw, RotateCw, Volume2, VolumeX } from 'lucide-react';
import { PLAYBACK_SPEEDS } from '../constants/presets';
import { formatTimestamp } from '../utils/format';

interface AudioPlayerBarProps {
  hasAudio: boolean;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  playbackRate: number;
  volume: number;
  isMuted: boolean;
  activeSpeakerName?: string;
  onTogglePlay: () => void;
  onSeek: (timeSec: number) => void;
  onSkip: (deltaSec: number) => void;
  onChangeRate: (rate: number) => void;
  onChangeVolume: (vol: number) => void;
  onToggleMute: () => void;
}

export function AudioPlayerBar({
  hasAudio,
  isPlaying,
  currentTime,
  duration,
  playbackRate,
  volume,
  isMuted,
  activeSpeakerName,
  onTogglePlay,
  onSeek,
  onSkip,
  onChangeRate,
  onChangeVolume,
  onToggleMute,
}: AudioPlayerBarProps) {
  const safeDuration = Math.max(duration, 0.1);
  const progressPct = Math.min(100, Math.max(0, (currentTime / safeDuration) * 100));

  const cycleRate = () => {
    const idx = PLAYBACK_SPEEDS.indexOf(playbackRate as (typeof PLAYBACK_SPEEDS)[number]);
    const next = PLAYBACK_SPEEDS[(idx + 1) % PLAYBACK_SPEEDS.length];
    onChangeRate(next);
  };

  return (
    <div className="fixed right-0 bottom-0 left-0 z-30 border-t border-slate-200 bg-white/95 shadow-[0_-4px_24px_rgba(15,23,42,0.06)] backdrop-blur-md">
      <div className="mx-auto max-w-5xl px-4 py-3 sm:px-6">
        {/* Top Scrubber Row */}
        <div className="flex items-center gap-3">
          <span className="w-12 shrink-0 font-mono text-xs font-medium text-slate-600 tabular-nums">
            {formatTimestamp(currentTime)}
          </span>

          <div className="relative flex flex-1 items-center">
            <input
              id="audio-player-scrubber"
              type="range"
              min={0}
              max={safeDuration}
              step={0.1}
              value={Math.min(currentTime, safeDuration)}
              disabled={!hasAudio}
              onChange={(e) => onSeek(Number(e.target.value))}
              aria-label="Posisi pemutaran audio"
              className="audio-scrubber w-full"
              style={{
                background: `linear-gradient(to right, #1d4ed8 0%, #1d4ed8 ${progressPct}%, #e2e8f0 ${progressPct}%, #e2e8f0 100%)`,
                borderRadius: '9999px',
                height: '6px',
              }}
            />
          </div>

          <span className="w-12 shrink-0 text-right font-mono text-xs font-medium text-slate-500 tabular-nums">
            {formatTimestamp(duration)}
          </span>
        </div>

        {/* Bottom Controls Row */}
        <div className="mt-2.5 flex items-center justify-between gap-2">
          {/* Active speaker indicator */}
          <div className="hidden min-w-0 flex-1 items-center gap-2 sm:flex">
            {activeSpeakerName ? (
              <div className="inline-flex max-w-full items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                <span className="flex h-3 items-end gap-0.5">
                  <span
                    className={`w-0.5 rounded-full bg-blue-600 ${isPlaying ? 'h-3 animate-wave-1' : 'h-1.5'}`}
                  />
                  <span
                    className={`w-0.5 rounded-full bg-blue-600 ${isPlaying ? 'h-3 animate-wave-2' : 'h-2.5'}`}
                  />
                  <span
                    className={`w-0.5 rounded-full bg-blue-600 ${isPlaying ? 'h-3 animate-wave-3' : 'h-1.5'}`}
                  />
                </span>
                <span className="truncate">{activeSpeakerName}</span>
              </div>
            ) : (
              <span className="text-xs text-slate-400">
                {hasAudio ? 'Klik blok teks untuk melompat ke timestamp' : 'Audio tidak tersimpan'}
              </span>
            )}
          </div>

          {/* Center Transport */}
          <div className="flex items-center gap-2">
            <button
              id="audio-skip-back-btn"
              type="button"
              disabled={!hasAudio}
              onClick={() => onSkip(-5)}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40"
              title="Mundur 5 detik"
            >
              <RotateCcw className="h-4 w-4" />
              <span>5d</span>
            </button>

            <button
              id="audio-play-pause-btn"
              type="button"
              disabled={!hasAudio}
              onClick={onTogglePlay}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-700 text-white shadow-sm shadow-blue-700/25 transition hover:bg-blue-800 active:scale-95 disabled:bg-slate-300"
              aria-label={isPlaying ? 'Jeda audio' : 'Putar audio'}
            >
              {isPlaying ? <Pause className="h-4.5 w-4.5 fill-current" /> : <Play className="ml-0.5 h-4.5 w-4.5 fill-current" />}
            </button>

            <button
              id="audio-skip-forward-btn"
              type="button"
              disabled={!hasAudio}
              onClick={() => onSkip(5)}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40"
              title="Maju 5 detik"
            >
              <span>5d</span>
              <RotateCw className="h-4 w-4" />
            </button>
          </div>

          {/* Right Speed + Volume */}
          <div className="flex flex-1 items-center justify-end gap-2 sm:gap-3">
            <div className="flex items-center gap-1">
              <button
                id="audio-speed-btn"
                type="button"
                onClick={cycleRate}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                title="Klik untuk ganti kecepatan putar (0.75x - 2x)"
              >
                {playbackRate}x
              </button>
              <select
                aria-label="Pilih kecepatan pemutaran"
                value={playbackRate}
                onChange={(e) => onChangeRate(Number(e.target.value))}
                className="hidden rounded-lg border border-slate-200 bg-white px-1.5 py-1 font-mono text-xs text-slate-600 focus:border-blue-500 focus:outline-none md:block"
              >
                {PLAYBACK_SPEEDS.map((spd) => (
                  <option key={spd} value={spd}>
                    {spd}x
                  </option>
                ))}
              </select>
            </div>

            <div className="hidden items-center gap-1.5 sm:flex">
              <button
                type="button"
                onClick={onToggleMute}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                aria-label={isMuted ? 'Bunyikan audio' : 'Bisukan audio'}
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="h-4 w-4" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                onChange={(e) => onChangeVolume(Number(e.target.value))}
                aria-label="Volume audio"
                className="w-20 accent-blue-700"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
