import type { LanguageCode, WhisperPresetConfig, WhisperPresetId } from '../types';

export const PRIVACY_WARNING_GEMINI_FREE =
  'Mode Free Tier dapat digunakan Google untuk meningkatkan produk. Gunakan Mode Lokal untuk wawancara sensitif/off-the-record.';

export const MAX_CUSTOM_VOCAB_TERMS = 1000;

export const LONG_AUDIO_THRESHOLD_SEC = 15 * 60; // 15 minutes
export const CHUNK_MAX_DURATION_SEC = 14 * 60;   // 14 minutes
export const CHUNK_OVERLAP_SEC = 5;              // 5 seconds overlap

export const ACCEPTED_AUDIO_VIDEO_EXTENSIONS = [
  '.mp3',
  '.m4a',
  '.wav',
  '.ogg',
  '.aac',
  '.mp4',
  '.mov',
] as const;

export const ACCEPTED_MIME_TYPES =
  '.mp3,.m4a,.wav,.ogg,.aac,.mp4,.mov,audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/ogg,audio/aac,video/mp4,video/quicktime';

export const LANGUAGE_OPTIONS: { value: LanguageCode; label: string; hint: string }[] = [
  {
    value: 'auto',
    label: 'Deteksi Otomatis (Auto-detect)',
    hint: 'Mendukung alih kode (code-switching) Indonesia–Inggris secara otomatis',
  },
  {
    value: 'id-ID',
    label: 'Bahasa Indonesia (id-ID)',
    hint: 'Akurasi terbaik untuk wawancara & glosarium istilah Indonesia',
  },
  {
    value: 'en-US',
    label: 'Bahasa Inggris (en-US)',
    hint: 'Optimal untuk narasumber internasional & konferensi pers berbahasa Inggris',
  },
];

export const WHISPER_PRESETS: Record<WhisperPresetId, WhisperPresetConfig> = {
  cheetah: {
    id: 'cheetah',
    name: 'Cheetah',
    tagline: 'Tercepat',
    modelId: 'onnx-community/whisper-tiny',
    approxSizeLabel: '~45–75 MB',
    description: 'Whisper Tiny — sangat ringan dan cepat untuk draf kilat di laptop standar.',
    speedRating: 3,
    accuracyRating: 1,
  },
  dolphin: {
    id: 'dolphin',
    name: 'Dolphin',
    tagline: 'Seimbang',
    modelId: 'onnx-community/whisper-base',
    approxSizeLabel: '~80–150 MB',
    description: 'Whisper Base — keseimbangan ideal antara kecepatan dan ketepatan Bahasa Indonesia.',
    speedRating: 2,
    accuracyRating: 2,
  },
  whale: {
    id: 'whale',
    name: 'Whale',
    tagline: 'Akurat',
    modelId: 'onnx-community/whisper-small',
    approxSizeLabel: '~240–480 MB',
    description: 'Whisper Small — akurasi tertinggi di browser untuk wawancara sensitif/off-the-record.',
    speedRating: 1,
    accuracyRating: 3,
  },
};

export const PLAYBACK_SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;

export const SPEAKER_PALETTE = [
  { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200', dot: 'bg-blue-600' },
  { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200', dot: 'bg-emerald-600' },
  { bg: 'bg-amber-50', text: 'text-amber-800', border: 'border-amber-200', dot: 'bg-amber-600' },
  { bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200', dot: 'bg-rose-600' },
  { bg: 'bg-cyan-50', text: 'text-cyan-800', border: 'border-cyan-200', dot: 'bg-cyan-600' },
  { bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-200', dot: 'bg-indigo-600' },
  { bg: 'bg-orange-50', text: 'text-orange-800', border: 'border-orange-200', dot: 'bg-orange-600' },
  { bg: 'bg-teal-50', text: 'text-teal-800', border: 'border-teal-200', dot: 'bg-teal-600' },
] as const;

export function getSpeakerStyle(speakerId: string, orderedSpeakerIds: string[]) {
  const idx = orderedSpeakerIds.indexOf(speakerId);
  const safeIdx = idx >= 0 ? idx : Math.abs(hashString(speakerId));
  return SPEAKER_PALETTE[safeIdx % SPEAKER_PALETTE.length];
}

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return hash;
}
