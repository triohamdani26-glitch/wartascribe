export type TranscriptionMode = 'gemini-free' | 'whisper-local';

export type WhisperPresetId = 'cheetah' | 'dolphin' | 'whale';

export type LanguageCode = 'auto' | 'id-ID' | 'en-US';

export type TranscriptStatus = 'processing' | 'completed' | 'failed';

export interface WordTiming {
  text: string;
  start: number; // seconds
  end: number;   // seconds
  speaker?: string;
}

export interface TranscriptSegment {
  id: string;
  start: number; // seconds
  end: number;   // seconds
  speakerId: string; // e.g., "Speaker 0", "Speaker 1"
  text: string;
  words?: WordTiming[];
}

export interface TranscriptRecord {
  id: string;
  title: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  durationSec: number;
  createdAt: number; // epoch ms
  updatedAt: number; // epoch ms
  status: TranscriptStatus;
  errorMessage?: string;
  mode: TranscriptionMode;
  whisperPreset?: WhisperPresetId;
  language: LanguageCode;
  diarizationEnabled: boolean;
  audioRestored: boolean;
  glossaryTermsUsed: string[];
  /** Maps internal speakerId ("Speaker 0") -> display name ("Budi Santoso (Kementerian ESDM)") */
  speakerNames: Record<string, string>;
  segments: TranscriptSegment[];
  hasAudioBlob: boolean;
  segmentCount?: number; // Number of 14-min chunks processed
  warnings?: string[];
  isDemo?: boolean;
}

export interface GlossaryPreset {
  id: string;
  name: string;
  category: string;
  terms: string[];
  updatedAt: number;
}

export interface AppSettings {
  geminiApiKey: string;
  defaultMode: TranscriptionMode;
  defaultWhisperPreset: WhisperPresetId;
  defaultLanguage: LanguageCode;
  showTimestamps: boolean;
  autoScrollEditor: boolean;
}

export interface WhisperPresetConfig {
  id: WhisperPresetId;
  name: string;
  tagline: string;
  modelId: string;
  approxSizeLabel: string;
  description: string;
  speedRating: 1 | 2 | 3;
  accuracyRating: 1 | 2 | 3;
}

export interface TranscriptionJobOptions {
  file: File;
  title: string;
  language: LanguageCode;
  mode: TranscriptionMode;
  whisperPreset: WhisperPresetId;
  diarization: boolean;
  restoreAudio: boolean;
  customVocabulary: string[];
  geminiApiKey: string;
}

export type PipelineStage =
  | 'initializing'
  | 'preprocessing'
  | 'chunking'
  | 'downloading-model'
  | 'transcribing'
  | 'merging'
  | 'saving'
  | 'done'
  | 'error';

export interface ModelDownloadProgress {
  file: string;
  status: string;
  progress: number; // 0-100
  loaded?: number;
  total?: number;
}

export interface TranscriptionProgress {
  stage: PipelineStage;
  overallPercent: number; // 0-100
  message: string;
  detail?: string;
  currentChunk?: number;
  totalChunks?: number;
  engineUsed?: 'ffmpeg-mt' | 'ffmpeg-st' | 'webaudio-fallback';
  deviceUsed?: 'webgpu' | 'wasm';
  modelDownload?: ModelDownloadProgress;
}

export interface AudioChunk {
  index: number;
  total: number;
  startOffsetSec: number;
  durationSec: number;
  blob: Blob;
  mimeType: string;
  /** Optional 16kHz mono PCM directly usable by Whisper without re-decoding */
  pcm16k?: Float32Array;
}

export interface ExportOptions {
  includeTimestamps: boolean;
  includeSpeakers: boolean;
}
