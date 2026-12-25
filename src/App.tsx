import { useCallback, useEffect, useState } from 'react';
import { Dashboard } from './components/Dashboard';
import { EditorView } from './components/EditorView';
import { ExportModal } from './components/ExportModal';
import { GlossaryModal } from './components/GlossaryModal';
import { Navbar } from './components/Navbar';
import { SettingsModal } from './components/SettingsModal';
import { ToastContainer, type ToastItem } from './components/ToastContainer';
import { UploadModal } from './components/UploadModal';
import { runMockDemoPipeline, runTranscriptionPipeline } from './services/pipeline';
import {
  deleteGlossary,
  deleteTranscript,
  getAllGlossaries,
  getAllTranscripts,
  saveGlossary,
  saveTranscript,
  seedInitialDataIfEmpty,
} from './storage/db';
import { loadSettings, saveSettings } from './storage/settings';
import type {
  AppSettings,
  GlossaryPreset,
  LanguageCode,
  TranscriptRecord,
  TranscriptionJobOptions,
  TranscriptionMode,
  TranscriptionProgress,
  WhisperPresetId,
} from './types';
import { generateId } from './utils/format';

export function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [transcripts, setTranscripts] = useState<TranscriptRecord[]>([]);
  const [glossaries, setGlossaries] = useState<GlossaryPreset[]>([]);
  const [hydrated, setHydrated] = useState(false);

  const [activeTranscriptId, setActiveTranscriptId] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [exportTarget, setExportTarget] = useState<TranscriptRecord | null>(null);

  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<TranscriptionProgress | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((type: ToastItem['type'], message: string) => {
    const id = generateId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Hydrate IndexedDB on first mount
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await seedInitialDataIfEmpty();
        const [loadedTranscripts, loadedGlossaries] = await Promise.all([
          getAllTranscripts(),
          getAllGlossaries(),
        ]);
        if (!active) return;
        setTranscripts(loadedTranscripts);
        setGlossaries(loadedGlossaries);
      } catch (err) {
        console.error('Gagal memuat IndexedDB:', err);
        notify('error', 'Gagal membuka penyimpanan lokal IndexedDB di browser ini.');
      } finally {
        if (active) setHydrated(true);
      }
    })();

    return () => {
      active = false;
    };
  }, [notify]);

  const activeTranscript =
    transcripts.find((t) => t.id === activeTranscriptId) ?? null;

  const handleSaveSettings = (next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  const handleUpdateRecord = async (updated: TranscriptRecord) => {
    setTranscripts((prev) =>
      prev.map((item) => (item.id === updated.id ? { ...updated, updatedAt: Date.now() } : item))
    );
    try {
      await saveTranscript(updated);
    } catch (err) {
      console.error('Gagal menyimpan perubahan transkrip:', err);
      notify('error', 'Gagal menyimpan perubahan ke IndexedDB.');
    }
  };

  const handleDeleteTranscript = async (id: string) => {
    await deleteTranscript(id);
    setTranscripts((prev) => prev.filter((t) => t.id !== id));
    if (activeTranscriptId === id) {
      setActiveTranscriptId(null);
    }
    notify('info', 'Transkrip dan file audionya dihapus dari penyimpanan lokal.');
  };

  const handleSaveGlossaryPreset = async (preset: GlossaryPreset) => {
    await saveGlossary(preset);
    const fresh = await getAllGlossaries();
    setGlossaries(fresh);
  };

  const handleDeleteGlossaryPreset = async (id: string) => {
    await deleteGlossary(id);
    setGlossaries((prev) => prev.filter((g) => g.id !== id));
  };

  const handleSaveQuickGlossary = async (name: string, terms: string[]) => {
    const preset: GlossaryPreset = {
      id: generateId('preset'),
      name,
      category: 'Liputan',
      terms,
      updatedAt: Date.now(),
    };
    await handleSaveGlossaryPreset(preset);
    notify('success', `Preset glosarium "${name}" disimpan (${terms.length} istilah).`);
  };

  const handleStartTranscription = async (options: TranscriptionJobOptions) => {
    setIsProcessing(true);
    setProgress({
      stage: 'initializing',
      overallPercent: 3,
      message: 'Memulai alur transkripsi...',
    });

    try {
      const created = await runTranscriptionPipeline(options, (p) => {
        setProgress(p);
      });

      // Remember user's preferred mode/language/preset
      handleSaveSettings({
        ...settings,
        defaultMode: options.mode,
        defaultLanguage: options.language,
        defaultWhisperPreset: options.whisperPreset,
      });

      setTranscripts((prev) => [created, ...prev]);
      setUploadOpen(false);
      setActiveTranscriptId(created.id);
      notify('success', `Transkripsi "${created.title}" berhasil diselesaikan!`);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Terjadi kesalahan saat memproses transkripsi.';
      notify('error', message);
    } finally {
      setIsProcessing(false);
      setProgress(null);
    }
  };

  const handleRunMockDemo = async (params: {
    title: string;
    file: File;
    language: LanguageCode;
    mode: TranscriptionMode;
    whisperPreset: WhisperPresetId;
    diarization: boolean;
    restoreAudio: boolean;
    customVocabulary: string[];
  }) => {
    setIsProcessing(true);
    setProgress({
      stage: 'initializing',
      overallPercent: 8,
      message: 'Menyiapkan simulasi audio demo...',
    });

    try {
      const created = await runMockDemoPipeline(params, (p) => setProgress(p));
      setTranscripts((prev) => [created, ...prev]);
      setUploadOpen(false);
      setActiveTranscriptId(created.id);
      notify('success', 'Simulasi transkrip demo siap diuji di Editor!');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal membuat simulasi demo.');
    } finally {
      setIsProcessing(false);
      setProgress(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Navbar
        settings={settings}
        activeView={activeTranscript ? 'editor' : 'dashboard'}
        glossaryCount={glossaries.length}
        onGoDashboard={() => setActiveTranscriptId(null)}
        onOpenUpload={() => setUploadOpen(true)}
        onOpenGlossary={() => setGlossaryOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {!hydrated ? (
        <div className="flex min-h-[60vh] items-center justify-center text-sm text-slate-500">
          Memuat riwayat transkrip lokal...
        </div>
      ) : activeTranscript ? (
        <EditorView
          record={activeTranscript}
          showTimestamps={settings.showTimestamps}
          autoScroll={settings.autoScrollEditor}
          onToggleTimestamps={() =>
            handleSaveSettings({ ...settings, showTimestamps: !settings.showTimestamps })
          }
          onToggleAutoScroll={() =>
            handleSaveSettings({ ...settings, autoScrollEditor: !settings.autoScrollEditor })
          }
          onBack={() => setActiveTranscriptId(null)}
          onUpdateRecord={handleUpdateRecord}
          onOpenExport={() => setExportTarget(activeTranscript)}
          onNotify={notify}
        />
      ) : (
        <Dashboard
          transcripts={transcripts}
          glossaryCount={glossaries.length}
          hasApiKey={settings.geminiApiKey.trim().length > 0}
          onOpenUpload={() => setUploadOpen(true)}
          onOpenTranscript={(id) => setActiveTranscriptId(id)}
          onExportTranscript={(rec) => setExportTarget(rec)}
          onDeleteTranscript={handleDeleteTranscript}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenGlossary={() => setGlossaryOpen(true)}
        />
      )}

      {/* Modals */}
      <UploadModal
        isOpen={uploadOpen}
        settings={settings}
        glossaries={glossaries}
        isProcessing={isProcessing}
        progress={progress}
        onClose={() => {
          if (!isProcessing) setUploadOpen(false);
        }}
        onStartJob={handleStartTranscription}
        onRunMockDemo={handleRunMockDemo}
        onOpenSettings={() => setSettingsOpen(true)}
        onSaveQuickGlossary={handleSaveQuickGlossary}
      />

      <ExportModal
        isOpen={Boolean(exportTarget)}
        record={exportTarget}
        onClose={() => setExportTarget(null)}
        onNotify={notify}
      />

      <SettingsModal
        isOpen={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveSettings}
        onNotify={notify}
      />

      <GlossaryModal
        isOpen={glossaryOpen}
        glossaries={glossaries}
        onClose={() => setGlossaryOpen(false)}
        onSavePreset={handleSaveGlossaryPreset}
        onDeletePreset={handleDeleteGlossaryPreset}
        onNotify={notify}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default App;
