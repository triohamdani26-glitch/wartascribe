import { CHUNK_OVERLAP_SEC, MAX_CUSTOM_VOCAB_TERMS } from '../constants/presets';
import type {
  AudioChunk,
  LanguageCode,
  TranscriptSegment,
  TranscriptionProgress,
  WordTiming,
} from '../types';
import { generateId } from '../utils/format';

const GEMINI_INTERACTIONS_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/interactions';
const GEMINI_FILES_UPLOAD_ENDPOINT =
  'https://generativelanguage.googleapis.com/upload/v1beta/files';
const GEMINI_MODELS_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models';

const INLINE_MAX_BYTES = 15 * 1024 * 1024; // 15 MB

interface WordInfoAnnotation {
  type?: string;
  text?: string;
  speaker?: string;
  language_code?: string;
  start_offset?: string | number;
  end_offset?: string | number;
}

interface InteractionContentBlock {
  type?: string;
  text?: string;
  annotations?: WordInfoAnnotation[];
}

interface InteractionStep {
  type?: string;
  content?: InteractionContentBlock[];
}

interface GeminiInteractionResponse {
  id?: string;
  status?: string;
  output_text?: string;
  steps?: InteractionStep[];
  outputs?: InteractionContentBlock[];
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

export async function verifyGeminiApiKey(
  apiKey: string
): Promise<{ valid: boolean; message: string }> {
  try {
    const res = await fetch(`${GEMINI_MODELS_ENDPOINT}?pageSize=1`, {
      method: 'GET',
      headers: {
        'x-goog-api-key': apiKey,
      },
    });

    if (res.ok) {
      return {
        valid: true,
        message: 'Gemini API Key valid dan terhubung ke Google AI Studio.',
      };
    }

    const body = await res.json().catch(() => ({}));
    const errMsg = body?.error?.message || `HTTP ${res.status}`;
    return {
      valid: false,
      message: `API Key ditolak: ${errMsg}`,
    };
  } catch (err) {
    return {
      valid: false,
      message: `Gagal menghubungi Gemini API: ${err instanceof Error ? err.message : 'Periksa koneksi internet Anda.'}`,
    };
  }
}

export interface GeminiTranscribeResult {
  segments: TranscriptSegment[];
  speakerNames: Record<string, string>;
  warnings: string[];
}

export async function transcribeChunksWithGemini(params: {
  chunks: AudioChunk[];
  apiKey: string;
  language: LanguageCode;
  diarization: boolean;
  customVocabulary: string[];
  onProgress: (p: TranscriptionProgress) => void;
}): Promise<GeminiTranscribeResult> {
  const { chunks, apiKey, language, diarization, customVocabulary, onProgress } = params;
  const warnings: string[] = [];
  const allWords: WordTiming[] = [];
  const fallbackSegments: TranscriptSegment[] = [];

  const trimmedVocab = customVocabulary.slice(0, MAX_CUSTOM_VOCAB_TERMS);

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const basePct = 35 + Math.round((i / chunks.length) * 55);

    onProgress({
      stage: 'transcribing',
      overallPercent: basePct,
      currentChunk: i + 1,
      totalChunks: chunks.length,
      message:
        chunks.length > 1
          ? `Mentranskrip segmen ${i + 1} dari ${chunks.length} dengan Gemini Transcribe 1...`
          : 'Mentranskrip audio dengan Gemini Transcribe 1 (Mode VERBATIM)...',
      detail: diarization
        ? 'Mengaktifkan identifikasi pembicara (diarization) & timestamp kata'
        : 'Mengaktifkan timestamp per kata dalam mode verbatim',
    });

    const response = await sendSingleChunkToGemini({
      chunk,
      apiKey,
      language,
      diarization,
      customVocabulary: trimmedVocab,
      warnings,
    });

    const parsed = parseGeminiResponse(response, chunk.startOffsetSec, chunk.durationSec);

    if (parsed.words.length > 0) {
      // Deduplicate 5-second overlap window for chunk index > 0
      const overlapCutoff =
        i === 0 ? -1 : chunk.startOffsetSec + CHUNK_OVERLAP_SEC * 0.5;
      for (const word of parsed.words) {
        const midpoint = (word.start + word.end) / 2;
        if (i > 0 && midpoint < overlapCutoff) continue;
        allWords.push(word);
      }
    } else if (parsed.plainText) {
      fallbackSegments.push({
        id: generateId('seg'),
        start: chunk.startOffsetSec,
        end: chunk.startOffsetSec + chunk.durationSec,
        speakerId: 'Speaker 0',
        text: parsed.plainText,
      });
    }
  }

  onProgress({
    stage: 'merging',
    overallPercent: 93,
    totalChunks: chunks.length,
    currentChunk: chunks.length,
    message: 'Menggabungkan hasil transkrip & menyelaraskan timestamp...',
  });

  const segments =
    allWords.length > 0 ? groupWordsIntoJournalistSegments(allWords) : fallbackSegments;

  if (segments.length === 0) {
    throw new Error(
      'Gemini Transcribe 1 tidak mendeteksi ucapan pada rekaman ini. Pastikan audio mengandung suara yang jelas.'
    );
  }

  const speakerNames: Record<string, string> = {};
  for (const seg of segments) {
    if (!speakerNames[seg.speakerId]) {
      speakerNames[seg.speakerId] = seg.speakerId;
    }
  }

  return { segments, speakerNames, warnings };
}

async function sendSingleChunkToGemini(params: {
  chunk: AudioChunk;
  apiKey: string;
  language: LanguageCode;
  diarization: boolean;
  customVocabulary: string[];
  warnings: string[];
}): Promise<GeminiInteractionResponse> {
  const { chunk, apiKey, language, diarization, customVocabulary, warnings } = params;

  const audioInput =
    chunk.blob.size > INLINE_MAX_BYTES
      ? await uploadAudioViaFilesApi(chunk.blob, chunk.mimeType, apiKey)
      : {
          type: 'audio' as const,
          data: await blobToBase64(chunk.blob),
          mime_type: normalizeGeminiMimeType(chunk.mimeType),
        };

  const buildPayload = (includeVocab: boolean) => {
    const modeObj: Record<string, unknown> = {
      type: 'verbatim',
      timestamp_granularities: ['word'],
    };
    if (diarization) {
      modeObj.diarization_mode = 'speaker';
    }

    const transcriptionConfig: Record<string, unknown> = {
      mode: modeObj,
    };

    if (language !== 'auto') {
      transcriptionConfig.language_codes = [language];
    } else {
      transcriptionConfig.language_codes = [];
    }

    if (includeVocab && customVocabulary.length > 0) {
      transcriptionConfig.custom_vocabulary = customVocabulary;
    }

    return {
      model: 'gemini-transcribe-1',
      input: [audioInput],
      generation_config: {
        transcription_config: transcriptionConfig,
      },
    };
  };

  let res = await fetch(GEMINI_INTERACTIONS_ENDPOINT, {
    method: 'POST',
    headers: {
      'x-goog-api-key': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(buildPayload(true)),
  });

  // Resilient fallback: if API rejects combining custom_vocabulary with diarization/timestamps, retry cleanly without custom_vocabulary
  if (!res.ok && res.status === 400 && customVocabulary.length > 0) {
    const errJson = (await res.json().catch(() => ({}))) as GeminiInteractionResponse;
    const msg = errJson?.error?.message || '';
    if (/custom_vocabulary|vocabulary|incompatible|cannot be combined/i.test(msg)) {
      const note =
        'Gemini API menolak kombinasi custom_vocabulary bersama diarization/timestamp pada permintaan ini — transkripsi dilanjutkan otomatis tanpa biasing glosarium.';
      if (!warnings.includes(note)) warnings.push(note);

      res = await fetch(GEMINI_INTERACTIONS_ENDPOINT, {
        method: 'POST',
        headers: {
          'x-goog-api-key': apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(buildPayload(false)),
      });
    } else {
      throw new Error(formatGeminiHttpError(res.status, msg));
    }
  }

  if (!res.ok) {
    const errJson = (await res.json().catch(() => ({}))) as GeminiInteractionResponse;
    throw new Error(formatGeminiHttpError(res.status, errJson?.error?.message));
  }

  return (await res.json()) as GeminiInteractionResponse;
}

async function uploadAudioViaFilesApi(
  blob: Blob,
  mimeType: string,
  apiKey: string
): Promise<{ type: 'audio'; uri: string; mime_type: string }> {
  const normalizedMime = normalizeGeminiMimeType(mimeType);
  const res = await fetch(`${GEMINI_FILES_UPLOAD_ENDPOINT}?uploadType=media`, {
    method: 'POST',
    headers: {
      'x-goog-api-key': apiKey,
      'Content-Type': normalizedMime,
    },
    body: blob,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gagal mengunggah segmen audio besar ke Gemini Files API (${res.status}): ${errText}`);
  }

  const data = await res.json();
  const uri = data?.file?.uri || data?.uri;
  if (!uri) {
    throw new Error('Gemini Files API tidak mengembalikan URI file audio.');
  }

  return {
    type: 'audio',
    uri,
    mime_type: data?.file?.mimeType || normalizedMime,
  };
}

function normalizeGeminiMimeType(mime: string): string {
  const lower = (mime || '').toLowerCase();
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'audio/mp3';
  if (lower.includes('wav')) return 'audio/wav';
  if (lower.includes('ogg')) return 'audio/ogg';
  if (lower.includes('aac')) return 'audio/aac';
  if (lower.includes('m4a') || lower.includes('mp4')) return 'audio/m4a';
  if (lower.includes('webm')) return 'audio/webm';
  return 'audio/mp3';
}

function parseOffsetSeconds(raw?: string | number): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string') {
    const num = parseFloat(raw.replace(/s$/i, ''));
    if (Number.isFinite(num)) return num;
  }
  return 0;
}

function normalizeSpeakerLabel(raw?: string): string {
  if (!raw) return 'Speaker 0';
  const match = raw.match(/(\d+)/);
  if (match) {
    return `Speaker ${match[1]}`;
  }
  return raw.trim() || 'Speaker 0';
}

function parseGeminiResponse(
  response: GeminiInteractionResponse,
  chunkStartOffsetSec: number,
  chunkDurationSec: number
): { words: WordTiming[]; plainText: string } {
  const words: WordTiming[] = [];
  const textParts: string[] = [];

  if (response.output_text) {
    textParts.push(response.output_text);
  }

  const collectAnnotations = (blocks?: InteractionContentBlock[]) => {
    if (!Array.isArray(blocks)) return;
    for (const block of blocks) {
      if (block.text && !response.output_text) {
        textParts.push(block.text);
      }
      if (!Array.isArray(block.annotations)) continue;
      for (const ann of block.annotations) {
        if (ann.type !== 'word_info') continue;
        const wordText = (ann.text || '').trim();
        if (!wordText) continue;
        const start = chunkStartOffsetSec + parseOffsetSeconds(ann.start_offset);
        const endRaw = parseOffsetSeconds(ann.end_offset);
        const end =
          endRaw > 0
            ? chunkStartOffsetSec + endRaw
            : Math.min(chunkStartOffsetSec + chunkDurationSec, start + 0.35);

        words.push({
          text: wordText,
          start,
          end: Math.max(start, end),
          speaker: normalizeSpeakerLabel(ann.speaker),
        });
      }
    }
  };

  if (Array.isArray(response.steps)) {
    for (const step of response.steps) {
      collectAnnotations(step.content);
    }
  }
  collectAnnotations(response.outputs);

  return {
    words,
    plainText: textParts.join(' ').trim(),
  };
}

/**
 * Groups word-level annotations into natural journalistic blocks/paragraphs:
 * - Always splits when the speaker changes
 * - Splits on noticeable pauses (> 1.8s)
 * - Splits at sentence-ending punctuation after ~35 words or ~20 seconds
 */
function groupWordsIntoJournalistSegments(words: WordTiming[]): TranscriptSegment[] {
  if (words.length === 0) return [];

  const segments: TranscriptSegment[] = [];
  let currentWords: WordTiming[] = [];
  let currentSpeaker = words[0].speaker || 'Speaker 0';

  const flush = () => {
    if (currentWords.length === 0) return;
    const text = joinTokensCleanly(currentWords.map((w) => w.text));
    if (!text) {
      currentWords = [];
      return;
    }
    segments.push({
      id: generateId('seg'),
      start: currentWords[0].start,
      end: currentWords[currentWords.length - 1].end,
      speakerId: currentSpeaker,
      text,
      words: currentWords,
    });
    currentWords = [];
  };

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const spk = w.speaker || 'Speaker 0';

    if (currentWords.length === 0) {
      currentSpeaker = spk;
      currentWords.push(w);
      continue;
    }

    const prev = currentWords[currentWords.length - 1];
    const pauseGap = w.start - prev.end;
    const blockDuration = prev.end - currentWords[0].start;
    const endsSentence = /[.!?]["”']?$/.test(prev.text);

    const speakerChanged = spk !== currentSpeaker;
    const longPause = pauseGap > 1.8;
    const paragraphFull =
      (endsSentence && (currentWords.length >= 34 || blockDuration >= 20)) ||
      currentWords.length >= 75;

    if (speakerChanged || longPause || paragraphFull) {
      flush();
      currentSpeaker = spk;
    }

    currentWords.push(w);
  }

  flush();
  return segments;
}

function joinTokensCleanly(tokens: string[]): string {
  let out = '';
  for (const raw of tokens) {
    const tok = raw.trim();
    if (!tok) continue;
    if (!out) {
      out = tok;
    } else if (/^[,.;:!?%)\]]+$/.test(tok)) {
      out += tok;
    } else {
      out += ` ${tok}`;
    }
  }
  return out.trim();
}

function formatGeminiHttpError(status: number, serverMessage?: string): string {
  if (status === 400 && /API_KEY_INVALID|API key not valid/i.test(serverMessage || '')) {
    return 'Gemini API Key tidak valid. Periksa kembali kunci Anda di menu Pengaturan.';
  }
  if (status === 401 || status === 403) {
    return `Akses Gemini API ditolak (${status}). Pastikan API Key Anda aktif untuk Gemini Transcribe 1.`;
  }
  if (status === 429) {
    return 'Batas kuota Free Tier Gemini API tercapai (30 RPM / 100k TPM / 300 RPD). Tunggu sebentar atau gunakan Mode Lokal (Whisper).';
  }
  return `Gemini API mengembalikan error (${status}): ${serverMessage || 'Permintaan gagal diproses.'}`;
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}
