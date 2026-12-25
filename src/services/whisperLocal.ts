import { CHUNK_OVERLAP_SEC, WHISPER_PRESETS } from '../constants/presets';
import type {
  AudioChunk,
  LanguageCode,
  TranscriptSegment,
  TranscriptionProgress,
  WhisperPresetId,
} from '../types';
import { generateId } from '../utils/format';

let workerInstance: Worker | null = null;

function getWhisperWorker(): Worker {
  if (!workerInstance) {
    workerInstance = new Worker(new URL('./whisper.worker.ts', import.meta.url), {
      type: 'module',
    });
  }
  return workerInstance;
}

interface WhisperRawChunk {
  text: string;
  timestamp: [number | null, number | null];
}

interface WorkerResponse {
  type: 'download-progress' | 'status' | 'ready' | 'result' | 'error';
  requestId: string;
  file?: string;
  status?: string;
  progress?: number;
  loaded?: number;
  total?: number;
  device?: 'webgpu' | 'wasm';
  text?: string;
  chunks?: WhisperRawChunk[];
  message?: string;
}

export interface WhisperLocalResult {
  segments: TranscriptSegment[];
  speakerNames: Record<string, string>;
  deviceUsed: 'webgpu' | 'wasm';
  warnings: string[];
}

export async function transcribeChunksWithWhisper(params: {
  chunks: AudioChunk[];
  presetId: WhisperPresetId;
  language: LanguageCode;
  onProgress: (p: TranscriptionProgress) => void;
}): Promise<WhisperLocalResult> {
  const { chunks, presetId, language, onProgress } = params;
  const preset = WHISPER_PRESETS[presetId];
  const segments: TranscriptSegment[] = [];
  const warnings: string[] = [];
  let deviceUsed: 'webgpu' | 'wasm' = 'wasm';

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const pcm = chunk.pcm16k ?? (await decodeBlobToPcm16k(chunk.blob));

    const chunkResult = await runWhisperOnSingleChunk({
      modelId: preset.modelId,
      presetName: preset.name,
      pcm,
      language,
      chunkIndex: i,
      totalChunks: chunks.length,
      onProgress,
    });

    deviceUsed = chunkResult.device;

    const overlapCutoff = i === 0 ? -1 : chunk.startOffsetSec + CHUNK_OVERLAP_SEC * 0.5;

    if (chunkResult.chunks.length > 0) {
      let runningCursor = chunk.startOffsetSec;

      for (const raw of chunkResult.chunks) {
        const cleaned = (raw.text || '').trim();
        if (!cleaned) continue;

        const relStart = typeof raw.timestamp?.[0] === 'number' ? raw.timestamp[0] : runningCursor - chunk.startOffsetSec;
        const relEnd =
          typeof raw.timestamp?.[1] === 'number'
            ? raw.timestamp[1]
            : Math.min(chunk.durationSec, relStart + Math.max(2, cleaned.split(/\s+/).length * 0.45));

        const absStart = chunk.startOffsetSec + Math.max(0, relStart);
        const absEnd = Math.max(absStart + 0.5, chunk.startOffsetSec + Math.max(relStart, relEnd));
        runningCursor = absEnd;

        if (i > 0 && (absStart + absEnd) / 2 < overlapCutoff) {
          continue;
        }

        segments.push({
          id: generateId('seg'),
          start: absStart,
          end: absEnd,
          speakerId: 'Speaker 0',
          text: cleaned,
        });
      }
    } else if (chunkResult.text.trim()) {
      segments.push({
        id: generateId('seg'),
        start: chunk.startOffsetSec,
        end: chunk.startOffsetSec + chunk.durationSec,
        speakerId: 'Speaker 0',
        text: chunkResult.text.trim(),
      });
    }
  }

  onProgress({
    stage: 'merging',
    overallPercent: 94,
    deviceUsed,
    currentChunk: chunks.length,
    totalChunks: chunks.length,
    message: 'Menyusun blok paragraf transkrip lokal...',
  });

  const merged = mergeShortWhisperSegments(segments);
  if (merged.length === 0) {
    throw new Error(
      'Whisper Lokal tidak mendeteksi ucapan pada rekaman ini. Coba aktifkan "Perjelas Suara / Restore Audio" atau gunakan preset Whale.'
    );
  }

  return {
    segments: merged,
    speakerNames: { 'Speaker 0': 'Speaker 0' },
    deviceUsed,
    warnings,
  };
}

function runWhisperOnSingleChunk(params: {
  modelId: string;
  presetName: string;
  pcm: Float32Array;
  language: LanguageCode;
  chunkIndex: number;
  totalChunks: number;
  onProgress: (p: TranscriptionProgress) => void;
}): Promise<{ text: string; chunks: WhisperRawChunk[]; device: 'webgpu' | 'wasm' }> {
  return new Promise((resolve, reject) => {
    const worker = getWhisperWorker();
    const requestId = generateId('whisper');
    const basePct = 35 + Math.round((params.chunkIndex / params.totalChunks) * 55);

    const handleMessage = (event: MessageEvent<WorkerResponse>) => {
      const data = event.data;
      if (!data || data.requestId !== requestId) return;

      if (data.type === 'download-progress') {
        params.onProgress({
          stage: 'downloading-model',
          overallPercent: Math.min(48, 35 + Math.round((data.progress ?? 0) * 0.13)),
          currentChunk: params.chunkIndex + 1,
          totalChunks: params.totalChunks,
          message: `Mengunduh model Whisper ${params.presetName} ke cache browser...`,
          detail: 'Hanya diunduh sekali; setelahnya dapat berjalan 100% offline',
          modelDownload: {
            file: data.file ?? params.modelId,
            status: data.status ?? 'progress',
            progress: data.progress ?? 0,
            loaded: data.loaded,
            total: data.total,
          },
        });
        return;
      }

      if (data.type === 'status') {
        params.onProgress({
          stage: 'downloading-model',
          overallPercent: 45,
          message: data.message ?? 'Menyiapkan runtime Whisper lokal...',
        });
        return;
      }

      if (data.type === 'ready') {
        params.onProgress({
          stage: 'transcribing',
          overallPercent: Math.max(48, basePct),
          deviceUsed: data.device,
          currentChunk: params.chunkIndex + 1,
          totalChunks: params.totalChunks,
          message:
            params.totalChunks > 1
              ? `Mentranskrip segmen ${params.chunkIndex + 1} dari ${params.totalChunks} secara lokal...`
              : `Mentranskrip secara lokal di browser (Whisper ${params.presetName})...`,
          detail: `Berjalan 100% privat via ${data.device === 'webgpu' ? 'WebGPU' : 'WebAssembly'} — tanpa mengirim audio ke server`,
        });
        return;
      }

      if (data.type === 'result') {
        worker.removeEventListener('message', handleMessage);
        worker.removeEventListener('error', handleError);
        resolve({
          text: data.text ?? '',
          chunks: data.chunks ?? [],
          device: data.device ?? 'wasm',
        });
        return;
      }

      if (data.type === 'error') {
        worker.removeEventListener('message', handleMessage);
        worker.removeEventListener('error', handleError);
        reject(new Error(data.message || 'Gagal menjalankan transkripsi Whisper lokal.'));
      }
    };

    const handleError = (err: ErrorEvent) => {
      worker.removeEventListener('message', handleMessage);
      worker.removeEventListener('error', handleError);
      reject(new Error(err.message || 'Web Worker Whisper mengalami kesalahan.'));
    };

    worker.addEventListener('message', handleMessage);
    worker.addEventListener('error', handleError);

    // Copy PCM buffer so transferring it doesn't detach caller's buffer if reused
    const copy = new Float32Array(params.pcm);
    worker.postMessage(
      {
        type: 'transcribe',
        requestId,
        modelId: params.modelId,
        audio: copy,
        language: params.language,
      },
      [copy.buffer]
    );
  });
}

function mergeShortWhisperSegments(raw: TranscriptSegment[]): TranscriptSegment[] {
  if (raw.length === 0) return [];
  const merged: TranscriptSegment[] = [];
  let current = { ...raw[0] };

  for (let i = 1; i < raw.length; i++) {
    const next = raw[i];
    const gap = next.start - current.end;
    const combinedDuration = next.end - current.start;
    const wordCount = current.text.split(/\s+/).length;

    if (gap < 1.5 && combinedDuration < 18 && wordCount < 35) {
      current = {
        ...current,
        end: next.end,
        text: `${current.text} ${next.text}`.replace(/\s+/g, ' ').trim(),
      };
    } else {
      merged.push(current);
      current = { ...next };
    }
  }
  merged.push(current);
  return merged;
}

async function decodeBlobToPcm16k(blob: Blob): Promise<Float32Array> {
  const arrBuf = await blob.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrBuf.slice(0));
    const targetLen = Math.max(1, Math.ceil(decoded.duration * 16000));
    const offline = new OfflineAudioContext(1, targetLen, 16000);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start(0);
    const rendered = await offline.startRendering();
    return new Float32Array(rendered.getChannelData(0));
  } finally {
    await ctx.close().catch(() => {});
  }
}
