import { BookOpen, Check, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { MAX_CUSTOM_VOCAB_TERMS } from '../constants/presets';
import type { GlossaryPreset } from '../types';
import { generateId, parseGlossaryInput } from '../utils/format';

interface GlossaryModalProps {
  isOpen: boolean;
  glossaries: GlossaryPreset[];
  onClose: () => void;
  onSavePreset: (preset: GlossaryPreset) => Promise<void>;
  onDeletePreset: (id: string) => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export function GlossaryModal({
  isOpen,
  glossaries,
  onClose,
  onSavePreset,
  onDeletePreset,
  onNotify,
}: GlossaryModalProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Liputan');
  const [rawTerms, setRawTerms] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (glossaries.length > 0 && !selectedId) {
      loadIntoForm(glossaries[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, glossaries]);

  if (!isOpen) return null;

  function loadIntoForm(preset: GlossaryPreset) {
    setSelectedId(preset.id);
    setName(preset.name);
    setCategory(preset.category);
    setRawTerms(preset.terms.join('\n'));
  }

  function startNewPreset() {
    setSelectedId('__new__');
    setName('');
    setCategory('Liputan Khusus');
    setRawTerms('');
  }

  const parsedTerms = parseGlossaryInput(rawTerms, MAX_CUSTOM_VOCAB_TERMS);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      onNotify('error', 'Nama preset glosarium wajib diisi.');
      return;
    }
    if (parsedTerms.length === 0) {
      onNotify('error', 'Masukkan minimal 1 istilah, nama narasumber, atau akronim.');
      return;
    }

    const id = selectedId && selectedId !== '__new__' ? selectedId : generateId('preset');
    const preset: GlossaryPreset = {
      id,
      name: trimmedName,
      category: category.trim() || 'Umum',
      terms: parsedTerms,
      updatedAt: Date.now(),
    };

    await onSavePreset(preset);
    setSelectedId(id);
    onNotify('success', `Preset "${trimmedName}" disimpan (${parsedTerms.length} istilah).`);
  };

  const handleDelete = async (id: string) => {
    await onDeletePreset(id);
    if (selectedId === id) {
      const remaining = glossaries.filter((g) => g.id !== id);
      if (remaining.length > 0) {
        loadIntoForm(remaining[0]);
      } else {
        startNewPreset();
      }
    }
    onNotify('info', 'Preset glosarium dihapus.');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Glosarium Istilah dan Nama Narasumber"
        className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
              <BookOpen className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Glosarium Istilah &amp; Nama Narasumber
              </h2>
              <p className="text-xs text-slate-500">
                Simpan hingga {MAX_CUSTOM_VOCAB_TERMS.toLocaleString('id-ID')} istilah/akronim per preset liputan untuk akurasi Gemini Transcribe 1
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

        {/* Split Layout */}
        <div className="grid flex-1 grid-cols-1 overflow-hidden md:grid-cols-12">
          {/* Left Preset Sidebar */}
          <aside className="flex flex-col border-b border-slate-200 bg-slate-50/70 md:col-span-4 md:border-r md:border-b-0">
            <div className="border-b border-slate-200/80 p-3">
              <button
                id="glossary-new-preset-btn"
                type="button"
                onClick={startNewPreset}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-800"
              >
                <Plus className="h-4 w-4" />
                Buat Preset Liputan Baru
              </button>
            </div>

            <div className="max-h-48 flex-1 space-y-1 overflow-y-auto p-2.5 md:max-h-none">
              {glossaries.map((preset) => {
                const active = selectedId === preset.id;
                return (
                  <div
                    key={preset.id}
                    className={`group flex items-center justify-between rounded-xl border px-3 py-2.5 transition ${
                      active
                        ? 'border-blue-300 bg-white shadow-xs'
                        : 'border-transparent hover:bg-white/80'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => loadIntoForm(preset)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {preset.name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {preset.category} • {preset.terms.length} istilah
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(preset.id)}
                      className="ml-2 rounded p-1 text-slate-400 opacity-70 hover:bg-rose-50 hover:text-rose-600 hover:opacity-100"
                      title="Hapus preset"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}

              {glossaries.length === 0 && (
                <p className="px-3 py-6 text-center text-xs text-slate-500">
                  Belum ada preset tersimpan.
                </p>
              )}
            </div>
          </aside>

          {/* Right Editor Form */}
          <form onSubmit={handleSubmit} className="flex flex-col overflow-y-auto p-5 md:col-span-8">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-slate-700">Nama Preset Liputan</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Liputan Sidang MK / Raker DPR Komisi VII"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700">Desk / Kategori</label>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Nasional, Ekonomi..."
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-4 flex flex-1 flex-col">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700">
                  Daftar Istilah, Nama Narasumber, &amp; Akronim
                </label>
                <span
                  className={`font-mono text-xs font-semibold ${
                    parsedTerms.length >= MAX_CUSTOM_VOCAB_TERMS
                      ? 'text-amber-600'
                      : 'text-slate-500'
                  }`}
                >
                  {parsedTerms.length} / {MAX_CUSTOM_VOCAB_TERMS.toLocaleString('id-ID')} istilah
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Pisahkan dengan baris baru atau koma. Duplikat dihapus otomatis.
              </p>
              <textarea
                value={rawTerms}
                onChange={(e) => setRawTerms(e.target.value)}
                rows={10}
                placeholder={'Contoh:\nBahlil Lahadalia\nKementerian ESDM\nPLTU Suralaya\nJETP\nAPBN Perubahan'}
                className="mt-2 flex-1 rounded-xl border border-slate-200 bg-slate-50/60 p-3 font-mono text-xs leading-relaxed text-slate-900 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/15 focus:outline-none"
              />
            </div>

            <div className="mt-4 flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Tutup
              </button>
              <button
                id="glossary-save-btn"
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
              >
                <Check className="h-4 w-4" />
                Simpan Preset
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
