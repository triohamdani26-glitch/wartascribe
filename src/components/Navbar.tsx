import { BookOpen, KeyRound, Plus, Settings, ShieldCheck } from 'lucide-react';
import type { AppSettings } from '../types';

interface NavbarProps {
  settings: AppSettings;
  activeView: 'dashboard' | 'editor';
  glossaryCount: number;
  onGoDashboard: () => void;
  onOpenUpload: () => void;
  onOpenGlossary: () => void;
  onOpenSettings: () => void;
}

export function Navbar({
  settings,
  activeView,
  glossaryCount,
  onGoDashboard,
  onOpenUpload,
  onOpenGlossary,
  onOpenSettings,
}: NavbarProps) {
  const hasApiKey = settings.geminiApiKey.trim().length > 0;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <button
          id="nav-brand-btn"
          type="button"
          onClick={onGoDashboard}
          className="group flex items-center gap-2.5 text-left focus:outline-none"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-700 text-white shadow-sm shadow-blue-700/20 transition-transform group-hover:scale-105">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
              <path d="M4 12V9M8 16V7M12 19V5M16 15V8M20 13V10" />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-display text-lg font-extrabold tracking-tight text-slate-900">
                WartaScribe
              </span>
              <span className="hidden rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-600 sm:inline-block">
                Jurnalistik
              </span>
            </div>
            <p className="hidden text-[11px] leading-none text-slate-500 sm:block">
              100% Lokal di Browser • Tanpa Server Berbayar
            </p>
          </div>
        </button>

        <nav className="flex items-center gap-2 sm:gap-2.5" aria-label="Navigasi utama">
          <div className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/70 px-2.5 py-1 text-xs font-medium text-emerald-700 md:flex">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Data Tersimpan Lokal</span>
          </div>

          <button
            id="nav-glossary-btn"
            type="button"
            onClick={onOpenGlossary}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
          >
            <BookOpen className="h-4 w-4 text-slate-500" />
            <span className="hidden sm:inline">Glosarium</span>
            <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-600">
              {glossaryCount}
            </span>
          </button>

          <button
            id="nav-settings-btn"
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
            title="Pengaturan & Gemini API Key"
          >
            {hasApiKey ? (
              <Settings className="h-4 w-4 text-slate-500" />
            ) : (
              <KeyRound className="h-4 w-4 text-amber-600" />
            )}
            <span className="hidden sm:inline">Pengaturan</span>
            {!hasApiKey && (
              <span className="h-2 w-2 rounded-full bg-amber-500" title="API Key Gemini belum diisi" />
            )}
          </button>

          {activeView === 'editor' && (
            <button
              id="nav-new-transcript-btn"
              type="button"
              onClick={onOpenUpload}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-sm font-semibold text-white shadow-sm shadow-blue-700/20 transition hover:bg-blue-800"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Transkrip Baru</span>
            </button>
          )}
        </nav>
      </div>
    </header>
  );
}
