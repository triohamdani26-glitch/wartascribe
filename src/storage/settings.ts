import type { AppSettings } from '../types';

const SETTINGS_STORAGE_KEY = 'wartascribe_settings_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  geminiApiKey: '',
  defaultMode: 'gemini-free',
  defaultWhisperPreset: 'dolphin',
  defaultLanguage: 'id-ID',
  showTimestamps: true,
  autoScrollEditor: true,
};

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch (err) {
    console.warn('Gagal menyimpan pengaturan ke localStorage:', err);
  }
}

export function updateSettings(patch: Partial<AppSettings>): AppSettings {
  const next = { ...loadSettings(), ...patch };
  saveSettings(next);
  return next;
}
