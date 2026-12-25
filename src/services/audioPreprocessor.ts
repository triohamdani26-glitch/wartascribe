import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';
import {
  CHUNK_MAX_DURATION_SEC,
  CHUNK_OVERLAP_SEC,
  LONG_AUDIO_THRESHOLD_SEC,
} from '../constants/presets';
import type { AudioChunk, TranscriptionMode, TranscriptionProgress } from '../types';
import { encodeFloat32ToWavBlob } from '../utils/demoAudio';

export interface PreprocessResult {
  chunks: AudioChunk[];
  playableBlob: Blob;
  totalDurationSec: number;
  engineUsed: 'ffmpeg-mt' | 'ffmpeg-st' | 'webaudio-fallback';
  warnings: string[];
}

const FFMPEG_CORE_ST_BASE = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm';
const FFMPEG_CORE_MT_BASE = 'https://unpkg.com/@ffmpeg/core-mt@0.12.6/dist/esm';

let ffmpegSingleton: FFmpeg | null = null;
let ffmpegLoadedMode: 'ffmpeg-mt' | 'ffmpeg-st' | null = null;

function isSharedArrayBufferAvailable(): boolean {
  return typeof SharedArrayBuffer !== 'undefined' && Boolean(window.crossOriginIsolated);
}

async function getLoadedFFmpeg(
  onStatus: (msg: string) => void
): Promise<{ ffmpeg: FFmpeg; mode: 'ffmpeg-mt' | 'ffmpeg-st' }> {
  if (ffmpegSingleton && ffmpegLoadedMode) {
    return { ffmpeg: ffmpegSingleton, mode: ffmpegLoadedMode };
  }

  const ffmpeg = new FFmpeg();
  const canUseMT = isSharedArrayBufferAvailable();

  if (canUseMT) {
    try {
      onStatus('Memuat mesin ffmpeg.wasm (multi-thread)...');
      const [coreURL, wasmURL, workerURL] = await Promise.all([
        toBlobURL(`${FFMPEG_CORE_MT_BASE}/ffmpeg-core.js`, 'text/javascript'),
        toBlobURL(`${FFMPEG_CORE_MT_BASE}/ffmpeg-core.wasm`, 'application/wasm'),
        toBlobURL(`${FFMPEG_CORE_MT_BASE}/ffmpeg-core.worker.js`, 'text/javascript'),
      ]);
      await ffmpeg.load({ coreURL, wasmURL, workerURL });
      ffmpegSingleton = ffmpeg;
      ffmpegLoadedMode = 'ffmpeg-mt';
      return { ffmpeg, mode: 'ffmpeg-mt' };
    } catch (mtErr) {
      console.warn('ffmpeg multi-thread gagal dimuat, beralih ke single-thread:', mtErr);
    }
  }

  onStatus('Memuat mesin ffmpeg.wasm (single-thread)...');
  const [coreURL, wasmURL] = await Promise.all([
    toBlobURL(`${FFMPEG_CORE_ST_BASE}/ffmpeg-core.js`, 'text/javascript'),
    toBlobURL(`${FFMPEG_CORE_ST_BASE}/ffmpeg-core.wasm`, 'application/wasm'),
  ]);
  await ffmpeg.load({ coreURL, wasmURL });
  ffmpegSingleton = ffmpeg;
  ffmpegLoadedMode = 'ffmpeg-st';
  return { ffmpeg, mode: 'ffmpeg-st' };
}

export async function probeMediaDuration(file: Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const el = document.createElement(file.type.startsWith('video/') ? 'video' : 'audio');
    el.preload = 'metadata';
    el.src = url;

    const cleanup = () => {
      URL.revokeObjectURL(url);
    };

    el.onloadedmetadata = () => {
      const d = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0;
      cleanup();
      resolve(d);
    };
    el.onerror = () => {
      cleanup();
      resolve(0);
    };
  });
}

function buildChunkPlan(totalDurationSec: number): { startSec: number; durationSec: number }[] {
  if (totalDurationSec <= LONG_AUDIO_THRESHOLD_SEC || totalDurationSec <= 0) {
    return [{ startSec: 0, durationSec: totalDurationSec }];
  }

  const stride = CHUNK_MAX_DURATION_SEC - CHUNK_OVERLAP_SEC; // 835s
  const plan: { startSec: number; durationSec: number }[] = [];
  let cursor = 0;

  while (cursor < totalDurationSec) {
    const remaining = totalDurationSec - cursor;
    const dur = Math.min(CHUNK_MAX_DURATION_SEC, remaining);
    plan.push({ startSec: cursor, durationSec: dur });
    if (cursor + dur >= totalDurationSec) break;
    cursor += stride;
  }

  return plan;
}

/**
 * Extracts mono 16kHz audio from any supported audio/video file, optionally applies
 * high-pass + dynamic volume normalization ("Restore Audio"), and automatically chunks
 * recordings > 15 minutes into max 14-minute segments with 5-second overlap.
 *
 * Uses ffmpeg.wasm (MT when COOP/COEP SharedArrayBuffer is available, ST otherwise),
 * with a pure Web Audio API fallback if ffmpeg.wasm cannot initialize.
 */
export async function preprocessAudioFile(
  file: File,
  options: {
    restoreAudio: boolean;
    targetMode: TranscriptionMode;
    onProgress: (p: TranscriptionProgress) => void;
  }
): Promise<PreprocessResult> {
  const warnings: string[] = [];
  const probedDuration = await probeMediaDuration(file);

  options.onProgress({
    stage: 'preprocessing',
    overallPercent: 5,
    message: 'Mempersiapkan pra-pemrosesan audio...',
    detail: `Mengonversi ${file.name} ke mono 16kHz${options.restoreAudio ? ' + Restore Audio' : ''}`,
  });

  // Try ffmpeg.wasm first (required for video containers like MP4/MOV and best audio filter quality)
  try {
    return await preprocessWithFFmpeg(file, probedDuration, options, warnings);
  } catch (ffmpegErr) {
    console.warn('ffmpeg.wasm gagal, mencoba fallback Web Audio API:', ffmpegErr);
    warnings.push(
      'Mesin ffmpeg.wasm tidak dapat dimuat pada sesi ini; pra-pemrosesan otomatis beralih ke Web Audio API lokal.'
    );
    return preprocessWithWebAudioFallback(file, probedDuration, options, warnings);
  }
}

async function preprocessWithFFmpeg(
  file: File,
  probedDuration: number,
  options: {
    restoreAudio: boolean;
    targetMode: TranscriptionMode;
    onProgress: (p: TranscriptionProgress) => void;
  },
  warnings: string[]
): Promise<PreprocessResult> {
  const { ffmpeg, mode } = await getLoadedFFmpeg((msg) => {
    options.onProgress({
      stage: 'preprocessing',
      overallPercent: 8,
      message: msg,
      detail: 'Menyiapkan modul WebAssembly lokal di browser',
    });
  });

  const extMatch = file.name.toLowerCase().match(/\.[a-z0-9]+$/);
  const inputName = `input${extMatch ? extMatch[0] : '.media'}`;
  const normalizedWav = 'normalized_16k.wav';

  const onFfmpegProgress = ({ progress }: { progress: number }) => {
    const pct = Math.min(26, 10 + Math.round(Math.max(0, Math.min(1, progress)) * 16));
    options.onProgress({
      stage: 'preprocessing',
      overallPercent: pct,
      engineUsed: mode,
      message: 'Mengekstrak & menormalisasi audio (mono 16kHz)...',
      detail: options.restoreAudio
        ? 'Menerapkan filter high-pass 100Hz + normalisasi suara lapangan'
        : 'Mengonversi ke format mono 16kHz agar cepat diproses',
    });
  };

  ffmpeg.on('progress', onFfmpegProgress);

  try {
    await ffmpeg.writeFile(inputName, await fetchFile(file));

    const args: string[] = ['-y', '-i', inputName, '-vn', '-ac', '1', '-ar', '16000'];
    if (options.restoreAudio) {
      // High-pass eliminates wind/traffic rumble; lowpass reduces hiss; dynaudnorm boosts distant interviewees
      args.push('-af', 'highpass=f=100,lowpass=f=7800,dynaudnorm=f=150:g=15');
    }
    args.push('-c:a', 'pcm_s16le', normalizedWav);

    const exitCode = await ffmpeg.exec(args);
    if (exitCode !== 0) {
      throw new Error(`ffmpeg keluar dengan kode ${exitCode}`);
    }

    const wavBytes = (await ffmpeg.readFile(normalizedWav)) as Uint8Array;
    // Copy into a standard ArrayBuffer to satisfy strict BlobPart typing even under SharedArrayBuffer
    const wavCopy = new Uint8Array(wavBytes.byteLength);
    wavCopy.set(wavBytes);
    const fullWavBlob = new Blob([wavCopy.buffer], { type: 'audio/wav' });

    // Compute exact duration from 16kHz 16-bit mono WAV header/payload (32000 bytes/sec)
    const wavDataBytes = Math.max(0, wavCopy.byteLength - 44);
    const computedDuration = wavDataBytes > 0 ? wavDataBytes / 32000 : probedDuration;
    const totalDurationSec = computedDuration > 0 ? computedDuration : Math.max(1, probedDuration);

    const plan = buildChunkPlan(totalDurationSec);
    const chunks: AudioChunk[] = [];

    // For Gemini cloud mode, compress each chunk to MP3 64kbps mono 16kHz (~6.7MB per 14 min) to stay fast & well under payload limits
    const preferMp3ForCloud = options.targetMode === 'gemini-free';

    for (let i = 0; i < plan.length; i++) {
      const seg = plan[i];
      options.onProgress({
        stage: plan.length > 1 ? 'chunking' : 'preprocessing',
        overallPercent: 26 + Math.round(((i + 1) / plan.length) * 8),
        engineUsed: mode,
        currentChunk: i + 1,
        totalChunks: plan.length,
        message:
          plan.length > 1
            ? `Memotong segmen ${i + 1} dari ${plan.length} (maks 14 mnt, overlap 5 dtk)...`
            : 'Menyiapkan audio siap transkrip...',
      });

      if (plan.length === 1 && !preferMp3ForCloud) {
        chunks.push({
          index: 0,
          total: 1,
          startOffsetSec: 0,
          durationSec: totalDurationSec,
          blob: fullWavBlob,
          mimeType: 'audio/wav',
          pcm16k: extractPcm16FromWav(wavCopy),
        });
        continue;
      }

      const chunkOutMp3 = `chunk_${i}.mp3`;
      const chunkOutWav = `chunk_${i}.wav`;

      if (preferMp3ForCloud) {
        const mp3Args = [
          '-y',
          '-ss',
          String(seg.startSec),
          '-t',
          String(seg.durationSec),
          '-i',
          normalizedWav,
          '-ac',
          '1',
          '-ar',
          '16000',
          '-b:a',
          '64k',
          chunkOutMp3,
        ];
        const mp3Exit = await ffmpeg.exec(mp3Args);
        if (mp3Exit === 0) {
          const mp3Bytes = (await ffmpeg.readFile(chunkOutMp3)) as Uint8Array;
          const mp3Copy = new Uint8Array(mp3Bytes.byteLength);
          mp3Copy.set(mp3Bytes);
          chunks.push({
            index: i,
            total: plan.length,
            startOffsetSec: seg.startSec,
            durationSec: seg.durationSec,
            blob: new Blob([mp3Copy.buffer], { type: 'audio/mp3' }),
            mimeType: 'audio/mp3',
          });
          await safeDeleteFFmpegFile(ffmpeg, chunkOutMp3);
          continue;
        }
      }

      // Fallback to WAV chunk (always used for Whisper local or if MP3 encoder unavailable)
      const wavArgs = [
        '-y',
        '-ss',
        String(seg.startSec),
        '-t',
        String(seg.durationSec),
        '-i',
        normalizedWav,
        '-c:a',
        'pcm_s16le',
        chunkOutWav,
      ];
      const wavExit = await ffmpeg.exec(wavArgs);
      if (wavExit !== 0) {
        throw new Error(`Gagal memotong segmen audio #${i + 1}`);
      }
      const chunkBytes = (await ffmpeg.readFile(chunkOutWav)) as Uint8Array;
      const chunkCopy = new Uint8Array(chunkBytes.byteLength);
      chunkCopy.set(chunkBytes);
      chunks.push({
        index: i,
        total: plan.length,
        startOffsetSec: seg.startSec,
        durationSec: seg.durationSec,
        blob: new Blob([chunkCopy.buffer], { type: 'audio/wav' }),
        mimeType: 'audio/wav',
        pcm16k: extractPcm16FromWav(chunkCopy),
      });
      await safeDeleteFFmpegFile(ffmpeg, chunkOutWav);
    }

    // Store compressed MP3 or original audio for playback to keep IndexedDB nimble
    const playableBlob = file.type.startsWith('audio/') ? file : fullWavBlob;

    return {
      chunks,
      playableBlob,
      totalDurationSec,
      engineUsed: mode,
      warnings,
    };
  } finally {
    ffmpeg.off('progress', onFfmpegProgress);
    await safeDeleteFFmpegFile(ffmpeg, inputName);
    await safeDeleteFFmpegFile(ffmpeg, normalizedWav);
  }
}

async function safeDeleteFFmpegFile(ffmpeg: FFmpeg, path: string) {
  try {
    await ffmpeg.deleteFile(path);
  } catch {
    // ignore cleanup failures
  }
}

/**
 * Pure Web Audio API fallback when SharedArrayBuffer / ffmpeg.wasm is blocked or offline.
 * Decodes browser-supported audio, resamples to 16kHz mono via OfflineAudioContext,
 * applies a 100Hz high-pass filter + RMS loudness normalization if restoreAudio is enabled,
 * and slices into 14-min chunks with 5-sec overlap.
 */
async function preprocessWithWebAudioFallback(
  file: File,
  probedDuration: number,
  options: {
    restoreAudio: boolean;
    targetMode: TranscriptionMode;
    onProgress: (p: TranscriptionProgress) => void;
  },
  warnings: string[]
): Promise<PreprocessResult> {
  options.onProgress({
    stage: 'preprocessing',
    overallPercent: 14,
    engineUsed: 'webaudio-fallback',
    message: 'Memproses audio dengan Web Audio API (Fallback Aman)...',
    detail: 'Mengonversi ke mono 16kHz tanpa memerlukan SharedArrayBuffer',
  });

  const arrayBuffer = await file.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

  if (!AudioCtx) {
    // Ultra-safe last resort: send original file directly as single chunk
    const fallbackDuration = probedDuration || 60;
    return {
      chunks: [
        {
          index: 0,
          total: 1,
          startOffsetSec: 0,
          durationSec: fallbackDuration,
          blob: file,
          mimeType: file.type || 'audio/mpeg',
        },
      ],
      playableBlob: file,
      totalDurationSec: fallbackDuration,
      engineUsed: 'webaudio-fallback',
      warnings,
    };
  }

  const audioCtx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await audioCtx.decodeAudioData(arrayBuffer.slice(0));
  } catch {
    await audioCtx.close();
    // If container (e.g. MOV) can't be decoded by AudioContext when ffmpeg also failed:
    if (options.targetMode === 'gemini-free') {
      const dur = probedDuration || 60;
      return {
        chunks: [
          {
            index: 0,
            total: 1,
            startOffsetSec: 0,
            durationSec: dur,
            blob: file,
            mimeType: file.type || 'audio/mp4',
          },
        ],
        playableBlob: file,
        totalDurationSec: dur,
        engineUsed: 'webaudio-fallback',
        warnings,
      };
    }
    throw new Error(
      'Browser tidak dapat mendekode format video/audio ini secara offline. Coba konversi ke MP3/WAV atau aktifkan koneksi internet agar ffmpeg.wasm dapat dimuat.'
    );
  } finally {
    if (audioCtx.state !== 'closed') {
      await audioCtx.close().catch(() => {});
    }
  }

  const targetSampleRate = 16000;
  const totalDurationSec = decoded.duration || probedDuration || 1;
  const targetLength = Math.max(1, Math.ceil(totalDurationSec * targetSampleRate));

  const offlineCtx = new OfflineAudioContext(1, targetLength, targetSampleRate);
  const source = offlineCtx.createBufferSource();
  source.buffer = decoded;

  if (options.restoreAudio) {
    const highpass = offlineCtx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 100;

    const compressor = offlineCtx.createDynamicsCompressor();
    compressor.threshold.value = -24;
    compressor.knee.value = 24;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.2;

    source.connect(highpass);
    highpass.connect(compressor);
    compressor.connect(offlineCtx.destination);
  } else {
    source.connect(offlineCtx.destination);
  }

  source.start(0);
  const rendered = await offlineCtx.startRendering();
  const monoPcm = new Float32Array(rendered.getChannelData(0));

  if (options.restoreAudio) {
    normalizePcmPeak(monoPcm);
  }

  const plan = buildChunkPlan(totalDurationSec);
  const chunks: AudioChunk[] = plan.map((seg, i) => {
    options.onProgress({
      stage: plan.length > 1 ? 'chunking' : 'preprocessing',
      overallPercent: 24 + Math.round(((i + 1) / plan.length) * 10),
      engineUsed: 'webaudio-fallback',
      currentChunk: i + 1,
      totalChunks: plan.length,
      message:
        plan.length > 1
          ? `Memotong segmen ${i + 1} dari ${plan.length}...`
          : 'Menyiapkan audio mono 16kHz...',
    });

    const startSample = Math.floor(seg.startSec * targetSampleRate);
    const endSample = Math.min(
      monoPcm.length,
      Math.floor((seg.startSec + seg.durationSec) * targetSampleRate)
    );
    const slice = monoPcm.slice(startSample, endSample);
    const wavBlob = encodeFloat32ToWavBlob(slice, targetSampleRate);

    return {
      index: i,
      total: plan.length,
      startOffsetSec: seg.startSec,
      durationSec: slice.length / targetSampleRate,
      blob: wavBlob,
      mimeType: 'audio/wav',
      pcm16k: slice,
    };
  });

  const playableBlob = file.type.startsWith('audio/')
    ? file
    : encodeFloat32ToWavBlob(monoPcm, targetSampleRate);

  return {
    chunks,
    playableBlob,
    totalDurationSec,
    engineUsed: 'webaudio-fallback',
    warnings,
  };
}

function normalizePcmPeak(samples: Float32Array) {
  let maxAbs = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > maxAbs) maxAbs = a;
  }
  if (maxAbs > 0.001 && maxAbs < 0.92) {
    const gain = Math.min(6, 0.92 / maxAbs);
    for (let i = 0; i < samples.length; i++) {
      samples[i] = Math.max(-1, Math.min(1, samples[i] * gain));
    }
  }
}

function extractPcm16FromWav(wavBytes: Uint8Array): Float32Array {
  // Locate the 'data' subchunk safely (handles WAV headers with extra LIST/INFO chunks)
  const view = new DataView(wavBytes.buffer, wavBytes.byteOffset, wavBytes.byteLength);
  let offset = 12;
  let dataOffset = 44;
  let dataLength = Math.max(0, wavBytes.byteLength - 44);

  while (offset + 8 <= wavBytes.byteLength) {
    const id =
      String.fromCharCode(wavBytes[offset]) +
      String.fromCharCode(wavBytes[offset + 1]) +
      String.fromCharCode(wavBytes[offset + 2]) +
      String.fromCharCode(wavBytes[offset + 3]);
    const chunkSize = view.getUint32(offset + 4, true);
    if (id === 'data') {
      dataOffset = offset + 8;
      dataLength = Math.min(chunkSize, wavBytes.byteLength - dataOffset);
      break;
    }
    offset += 8 + chunkSize + (chunkSize % 2);
  }

  const numSamples = Math.floor(dataLength / 2);
  const float32 = new Float32Array(numSamples);
  for (let i = 0; i < numSamples; i++) {
    float32[i] = view.getInt16(dataOffset + i * 2, true) / 32768;
  }
  return float32;
}
