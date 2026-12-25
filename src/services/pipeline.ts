import { saveTranscript } from '../storage/db';
import type {
  LanguageCode,
  TranscriptRecord,
  TranscriptionJobOptions,
  TranscriptionMode,
  TranscriptionProgress,
  WhisperPresetId,
} from '../types';
import { generateId } from '../utils/format';
import { preprocessAudioFile } from './audioPreprocessor';
import { transcribeChunksWithGemini } from './geminiTranscribe';
import { transcribeChunksWithWhisper } from './whisperLocal';

export async function runTranscriptionPipeline(
  options: TranscriptionJobOptions,
  onProgress: (p: TranscriptionProgress) => void
): Promise<TranscriptRecord> {
  const id = generateId('tr');
  const now = Date.now();

  const prep = await preprocessAudioFile(options.file, {
    restoreAudio: options.restoreAudio,
    targetMode: options.mode,
    onProgress,
  });

  const warnings = [...prep.warnings];
  let segments: TranscriptRecord['segments'] = [];
  let speakerNames: Record<string, string> = {};

  if (options.mode === 'gemini-free') {
    const result = await transcribeChunksWithGemini({
      chunks: prep.chunks,
      apiKey: options.geminiApiKey,
      language: options.language,
      diarization: options.diarization,
      customVocabulary: options.customVocabulary,
      onProgress,
    });
    segments = result.segments;
    speakerNames = result.speakerNames;
    warnings.push(...result.warnings);
  } else {
    const result = await transcribeChunksWithWhisper({
      chunks: prep.chunks,
      presetId: options.whisperPreset,
      language: options.language,
      onProgress,
    });
    segments = result.segments;
    speakerNames = result.speakerNames;
    warnings.push(...result.warnings);
  }

  onProgress({
    stage: 'saving',
    overallPercent: 97,
    engineUsed: prep.engineUsed,
    message: 'Menyimpan transkrip & audio ke IndexedDB lokal...',
  });

  const record: TranscriptRecord = {
    id,
    title: options.title,
    fileName: options.file.name,
    fileSize: options.file.size,
    mimeType: prep.playableBlob.type || options.file.type || 'audio/wav',
    durationSec: prep.totalDurationSec,
    createdAt: now,
    updatedAt: now,
    status: 'completed',
    mode: options.mode,
    whisperPreset: options.mode === 'whisper-local' ? options.whisperPreset : undefined,
    language: options.language,
    diarizationEnabled: options.diarization,
    audioRestored: options.restoreAudio,
    glossaryTermsUsed: options.customVocabulary,
    speakerNames,
    segments,
    hasAudioBlob: true,
    segmentCount: prep.chunks.length,
    warnings: warnings.length > 0 ? warnings : undefined,
  };

  await saveTranscript(record, prep.playableBlob);

  onProgress({
    stage: 'done',
    overallPercent: 100,
    engineUsed: prep.engineUsed,
    message: 'Transkripsi selesai!',
  });

  return record;
}

/**
 * Instant simulated pipeline so journalists can test the full Upload -> Progress -> Editor -> Export flow
 * immediately without needing a real audio file or API key on hand.
 */
export async function runMockDemoPipeline(
  params: {
    title: string;
    file: File;
    language: LanguageCode;
    mode: TranscriptionMode;
    whisperPreset: WhisperPresetId;
    diarization: boolean;
    restoreAudio: boolean;
    customVocabulary: string[];
  },
  onProgress: (p: TranscriptionProgress) => void
): Promise<TranscriptRecord> {
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  onProgress({
    stage: 'preprocessing',
    overallPercent: 20,
    engineUsed: 'webaudio-fallback',
    message: 'Simulasi ekstraksi mono 16kHz + Restore Audio...',
    detail: 'Memeriksa jalur audio demo lokal',
  });
  await sleep(350);

  if (params.mode === 'whisper-local') {
    onProgress({
      stage: 'downloading-model',
      overallPercent: 48,
      deviceUsed: 'webgpu',
      message: 'Simulasi cache model Whisper lokal...',
      modelDownload: {
        file: 'onnx/decoder_model_merged_q4.onnx',
        status: 'progress',
        progress: 100,
      },
    });
    await sleep(350);
  }

  onProgress({
    stage: 'transcribing',
    overallPercent: 78,
    currentChunk: 1,
    totalChunks: 1,
    message:
      params.mode === 'gemini-free'
        ? 'Simulasi transkripsi Gemini Transcribe 1 (VERBATIM)...'
        : 'Simulasi transkripsi Whisper lokal di browser...',
  });
  await sleep(400);

  const now = Date.now();
  const useTwoSpeakers = params.mode === 'gemini-free' && params.diarization;
  const vocabMention =
    params.customVocabulary.length > 0
      ? ` termasuk istilah ${params.customVocabulary.slice(0, 2).join(' dan ')}`
      : '';

  const record: TranscriptRecord = {
    id: generateId('demo'),
    title: params.title,
    fileName: params.file.name,
    fileSize: params.file.size,
    mimeType: 'audio/wav',
    durationSec: 38,
    createdAt: now,
    updatedAt: now,
    status: 'completed',
    mode: params.mode,
    whisperPreset: params.mode === 'whisper-local' ? params.whisperPreset : undefined,
    language: params.language,
    diarizationEnabled: useTwoSpeakers,
    audioRestored: params.restoreAudio,
    glossaryTermsUsed: params.customVocabulary,
    speakerNames: useTwoSpeakers
      ? { 'Speaker 0': 'Speaker 0', 'Speaker 1': 'Speaker 1' }
      : { 'Speaker 0': 'Speaker 0' },
    hasAudioBlob: true,
    segmentCount: 1,
    isDemo: true,
    segments: [
      {
        id: generateId('seg'),
        start: 0,
        end: 12.4,
        speakerId: 'Speaker 0',
        text: `Selamat siang, terima kasih sudah bergabung dalam wawancara lapangan hari ini. Kita akan membahas kesiapan infrastruktur digital di wilayah timur Indonesia${vocabMention}.`,
      },
      {
        id: generateId('seg'),
        start: 12.4,
        end: 25.6,
        speakerId: useTwoSpeakers ? 'Speaker 1' : 'Speaker 0',
        text: 'Betul sekali. Hingga kuartal keempat tahun ini, konektivitas menara BTS di daerah tertinggal sudah mencapai 91 persen, namun tantangan utamanya masih ada pada pasokan listrik lokal dan pemeliharaan jaringan fiber.',
      },
      {
        id: generateId('seg'),
        start: 25.6,
        end: 38.0,
        speakerId: 'Speaker 0',
        text: 'Baik, data audit lapangan tersebut akan langsung kami verifikasi dengan laporan dinas setempat sebelum berita ditayangkan sore nanti. Anda bisa klik nama "Speaker 0" di atas untuk mengganti nama narasumber secara global.',
      },
    ],
  };

  await saveTranscript(record, params.file);

  onProgress({
    stage: 'done',
    overallPercent: 100,
    message: 'Simulasi transkripsi selesai!',
  });

  return record;
}
