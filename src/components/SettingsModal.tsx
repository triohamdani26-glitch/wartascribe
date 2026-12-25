import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  ExternalLink,
  Eye,
  EyeOff,
  HardDrive,
  KeyRound,
  Loader2,
  Save,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { PRIVACY_WARNING_GEMINI_FREE } from '../constants/presets';
import { verifyGeminiApiKey } from '../services/geminiTranscribe';
import { getLocalStorageEstimate } from '../storage/db';
import type { AppSettings } from '../types';
import { formatFileSize } from '../utils/format';

interface SettingsModalProps {
  isOpen: boolean;
  settings: AppSettings;
  onClose: () => void;
  onSave: (next: AppSettings) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', msg: string) => void;
}

export function SettingsModal({
  isOpen,
  settings,
  onClose,
  onSave,
  onNotify,
}: SettingsModalProps) {
  const [apiKey, setApiKey] = useState(settings.geminiApiKey);
  const [showKey, setShowKey] = useState(false);
  const [testingKey, setTestingKey] = useState(false);
  const [keyStatus, setKeyStatus] = useState<'idle' | 'valid' | 'invalid'>('idle');
  const [keyStatusMsg, setKeyStatusMsg] = useState('');
  const [storageInfo, setStorageInfo] = useState<{ usageBytes: number; quotaBytes: number } | null>(
    null
  );
  const [hasWebGPU, setHasWebGPU] = useState<boolean | null>(null);
  const [hasSAB, setHasSAB] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    setApiKey(settings.geminiApiKey);
    setKeyStatus('idle');
    setKeyStatusMsg('');
    setHasSAB(typeof SharedArrayBuffer !== 'undefined' && Boolean(window.crossOriginIsolated));

    void getLocalStorageEstimate().then(setStorageInfo);

    const nav = navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } };
    if (nav.gpu) {
      nav.gpu
        .requestAdapter()
        .then((adapter) => setHasWebGPU(Boolean(adapter)))
        .catch(() => setHasWebGPU(false));
    } else {
      setHasWebGPU(false);
    }
  }, [isOpen, settings.geminiApiKey]);

  if (!isOpen) return null;

  const handleTestKey = async () => {
    const trimmed = apiKey.trim();
    if (!trimmed) {
      setKeyStatus('invalid');
      setKeyStatusMsg('Masukkan Gemini API Key terlebih dahulu.');
      return;
    }
    setTestingKey(true);
    setKeyStatus('idle');
    try {
      const res = await verifyGeminiApiKey(trimmed);
      if (res.valid) {
        setKeyStatus('valid');
        setKeyStatusMsg(res.message);
      } else {
        setKeyStatus('invalid');
        setKeyStatusMsg(res.message);
      }
    } finally {
      setTestingKey(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...settings,
      geminiApiKey: apiKey.trim(),
    });
    onNotify('success', 'Pengaturan tersimpan di browser Anda.');
    onClose();
  };

  const handleClearKey = () => {
    setApiKey('');
    setKeyStatus('idle');
    setKeyStatusMsg('');
    onSave({ ...settings, geminiApiKey: '' });
    onNotify('info', 'Gemini API Key dihapus dari localStorage browser.');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pengaturan dan Kunci API"
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <KeyRound className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Pengaturan &amp; Kunci API
              </h2>
              <p className="text-xs text-slate-500">
                Disimpan secara eksklusif di localStorage browser Anda (BYOK)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Tutup"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Gemini API Key Section */}
          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="gemini-api-key-input" className="text-sm font-bold text-slate-900">
                Gemini API Key (Mode Cloud Gratis)
              </label>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
              >
                <span>Dapatkan Key Gratis</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Digunakan langsung dari browser ke endpoint <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">gemini-transcribe-1</code>. Kunci tidak pernah dikirim ke server pihak ketiga mana pun.
            </p>

            <div className="mt-2.5 flex gap-2">
              <div className="relative flex-1">
                <input
                  id="gemini-api-key-input"
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(e) => {
                    setApiKey(e.target.value);
                    setKeyStatus('idle');
                  }}
                  placeholder="AIzaSy..."
                  autoComplete="off"
                  spellCheck={false}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-10 pl-3.5 font-mono text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/15 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((s) => !s)}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                  aria-label={showKey ? 'Sembunyikan API key' : 'Tampilkan API key'}
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              <button
                id="test-gemini-key-btn"
                type="button"
                disabled={testingKey || !apiKey.trim()}
                onClick={handleTestKey}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {testingKey ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                <span>Uji Kunci</span>
              </button>
            </div>

            {keyStatus !== 'idle' && (
              <div
                className={`mt-2 flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium ${
                  keyStatus === 'valid'
                    ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border border-rose-200 bg-rose-50 text-rose-800'
                }`}
              >
                {keyStatus === 'valid' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
                )}
                <span>{keyStatusMsg}</span>
              </div>
            )}

            {/* Mandatory privacy warning */}
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200/80 bg-amber-50/80 p-3 text-xs leading-relaxed text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>{PRIVACY_WARNING_GEMINI_FREE}</span>
            </div>
          </div>

          {/* Browser Capability Diagnostics */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
              <Cpu className="h-3.5 w-3.5" />
              Diagnostik Perangkat &amp; Browser Lokal
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <p className="text-[11px] font-medium text-slate-500">Akselerasi Whisper Lokal</p>
                <p className="mt-1 text-xs font-bold text-slate-900">
                  {hasWebGPU === null
                    ? 'Memeriksa...'
                    : hasWebGPU
                      ? 'WebGPU Aktif (GPU Cepat)'
                      : 'WebAssembly CPU (Fallback Aman)'}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <p className="text-[11px] font-medium text-slate-500">Isolasi ffmpeg.wasm</p>
                <p className="mt-1 text-xs font-bold text-slate-900">
                  {hasSAB
                    ? 'COOP/COEP Aktif (Multi-thread)'
                    : 'Single-thread / WebAudio Fallback'}
                </p>
              </div>
            </div>

            {storageInfo && (
              <div className="mt-2.5 flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs">
                <span className="inline-flex items-center gap-1.5 text-slate-600">
                  <HardDrive className="h-3.5 w-3.5 text-slate-400" />
                  Penyimpanan Lokal Browser (IndexedDB + Cache Model)
                </span>
                <span className="font-mono font-semibold text-slate-900">
                  {formatFileSize(storageInfo.usageBytes)} / {formatFileSize(storageInfo.quotaBytes)}
                </span>
              </div>
            )}

            <p className="mt-2.5 flex items-center gap-1.5 text-[11px] text-slate-500">
              <Shield className="h-3.5 w-3.5 text-emerald-600" />
              Seluruh riwayat transkrip, audio, dan glosarium disimpan 100% di browser ini.
            </p>
          </div>

          {/* Footer actions */}
          <div className="flex items-center justify-between border-t border-slate-100 pt-4">
            {settings.geminiApiKey ? (
              <button
                type="button"
                onClick={handleClearKey}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus API Key
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                id="save-settings-btn"
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
              >
                <Save className="h-4 w-4" />
                Simpan Pengaturan
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
