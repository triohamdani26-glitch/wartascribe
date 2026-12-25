import { env, pipeline } from '@huggingface/transformers';

// Always fetch ONNX weights from Hugging Face Hub and cache locally in browser Cache API
env.allowLocalModels = false;
env.useBrowserCache = true;

interface WorkerTranscribeRequest {
  type: 'transcribe';
  requestId: string;
  modelId: string;
  audio: Float32Array;
  language: 'auto' | 'id-ID' | 'en-US';
}

type AsrPipelineFn = (
  audio: Float32Array,
  options?: Record<string, unknown>
) => Promise<{
  text?: string;
  chunks?: Array<{ text: string; timestamp: [number | null, number | null] }>;
}>;

let cachedPipeline: AsrPipelineFn | null = null;
let cachedModelId: string | null = null;
let cachedDevice: 'webgpu' | 'wasm' = 'wasm';

async function detectWebGPU(): Promise<boolean> {
  const nav = self.navigator as Navigator & {
    gpu?: { requestAdapter: () => Promise<unknown> };
  };
  if (!nav?.gpu) return false;
  try {
    const adapter = await nav.gpu.requestAdapter();
    return Boolean(adapter);
  } catch {
    return false;
  }
}

async function loadWhisperPipeline(modelId: string, requestId: string) {
  if (cachedPipeline && cachedModelId === modelId) {
    return { asr: cachedPipeline, device: cachedDevice };
  }

  const webgpuAvailable = await detectWebGPU();
  const preferredDevice: 'webgpu' | 'wasm' = webgpuAvailable ? 'webgpu' : 'wasm';

  const progressCallback = (info: Record<string, unknown>) => {
    const status = String(info.status ?? '');
    if (status === 'progress' || status === 'initiate' || status === 'download' || status === 'done') {
      self.postMessage({
        type: 'download-progress',
        requestId,
        file: String(info.file ?? modelId),
        status,
        progress: typeof info.progress === 'number' ? info.progress : status === 'done' ? 100 : 0,
        loaded: typeof info.loaded === 'number' ? info.loaded : undefined,
        total: typeof info.total === 'number' ? info.total : undefined,
      });
    }
  };

  try {
    const asr = (await pipeline('automatic-speech-recognition', modelId, {
      device: preferredDevice,
      dtype:
        preferredDevice === 'webgpu'
          ? { encoder_model: 'fp32', decoder_model_merged: 'q4' }
          : 'q8',
      progress_callback: progressCallback,
    })) as unknown as AsrPipelineFn;

    cachedPipeline = asr;
    cachedModelId = modelId;
    cachedDevice = preferredDevice;
    return { asr, device: preferredDevice };
  } catch (err) {
    if (preferredDevice === 'webgpu') {
      // Safe fallback from WebGPU to WASM CPU if GPU shader/adapter fails
      self.postMessage({
        type: 'status',
        requestId,
        message: 'WebGPU tidak didukung untuk model ini, beralih otomatis ke WebAssembly CPU...',
      });
      const asr = (await pipeline('automatic-speech-recognition', modelId, {
        device: 'wasm',
        dtype: 'q8',
        progress_callback: progressCallback,
      })) as unknown as AsrPipelineFn;

      cachedPipeline = asr;
      cachedModelId = modelId;
      cachedDevice = 'wasm';
      return { asr, device: 'wasm' as const };
    }
    throw err;
  }
}

self.onmessage = async (event: MessageEvent<WorkerTranscribeRequest>) => {
  const msg = event.data;
  if (!msg || msg.type !== 'transcribe') return;

  const { requestId, modelId, audio, language } = msg;

  try {
    const { asr, device } = await loadWhisperPipeline(modelId, requestId);

    self.postMessage({
      type: 'ready',
      requestId,
      device,
    });

    const whisperLanguage =
      language === 'id-ID' ? 'indonesian' : language === 'en-US' ? 'english' : undefined;

    const options: Record<string, unknown> = {
      chunk_length_s: 30,
      stride_length_s: 5,
      return_timestamps: true,
      task: 'transcribe',
    };
    if (whisperLanguage) {
      options.language = whisperLanguage;
    }

    const result = await asr(audio, options);

    self.postMessage({
      type: 'result',
      requestId,
      device,
      text: result?.text ?? '',
      chunks: Array.isArray(result?.chunks) ? result.chunks : [],
    });
  } catch (err) {
    self.postMessage({
      type: 'error',
      requestId,
      message: err instanceof Error ? err.message : 'Gagal menjalankan Whisper lokal di browser.',
    });
  }
};
