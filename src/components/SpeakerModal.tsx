import { Check, Users, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getSpeakerStyle } from '../constants/presets';
import type { TranscriptRecord } from '../types';

interface SpeakerModalProps {
  isOpen: boolean;
  record: TranscriptRecord;
  focusSpeakerId?: string | null;
  onClose: () => void;
  onSave: (updatedMap: Record<string, string>) => void;
}

export function SpeakerModal({
  isOpen,
  record,
  focusSpeakerId,
  onClose,
  onSave,
}: SpeakerModalProps) {
  const [draft, setDraft] = useState<Record<string, string>>({});

  const speakerIds = Array.from(
    new Set([
      ...Object.keys(record.speakerNames),
      ...record.segments.map((s) => s.speakerId),
    ])
  );

  useEffect(() => {
    if (isOpen) {
      const initial: Record<string, string> = {};
      for (const id of speakerIds) {
        initial[id] = record.speakerNames[id] ?? id;
      }
      setDraft(initial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, record.id]);

  if (!isOpen) return null;

  const countBySpeaker = record.segments.reduce<Record<string, number>>((acc, seg) => {
    acc[seg.speakerId] = (acc[seg.speakerId] || 0) + 1;
    return acc;
  }, {});

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned: Record<string, string> = {};
    for (const id of speakerIds) {
      cleaned[id] = (draft[id] || '').trim() || id;
    }
    onSave(cleaned);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Ubah Nama Pembicara Global"
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <Users className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Ubah Nama Pembicara Global
              </h2>
              <p className="text-xs text-slate-500">
                Mengganti nama di sini otomatis memperbarui seluruh blok &amp; hasil ekspor.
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

        <form onSubmit={handleSubmit} className="p-5">
          <div className="max-h-80 space-y-3 overflow-y-auto pr-1">
            {speakerIds.map((id) => {
              const style = getSpeakerStyle(id, speakerIds);
              const segCount = countBySpeaker[id] || 0;
              return (
                <div
                  key={id}
                  className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-3"
                >
                  <div className="mb-1.5 flex items-center justify-between">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-semibold ${style.bg} ${style.text} ${style.border}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                      {id}
                    </span>
                    <span className="text-xs text-slate-500">{segCount} blok ucapan</span>
                  </div>
                  <input
                    type="text"
                    autoFocus={focusSpeakerId === id}
                    value={draft[id] ?? ''}
                    onChange={(e) => setDraft((prev) => ({ ...prev, [id]: e.target.value }))}
                    placeholder={`Contoh: Nama Narasumber (Jabatan/Instansi)`}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none"
                  />
                </div>
              );
            })}
          </div>

          <div className="mt-5 flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              id="speaker-save-btn"
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
            >
              <Check className="h-4 w-4" />
              Terapkan ke Semua Blok
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
