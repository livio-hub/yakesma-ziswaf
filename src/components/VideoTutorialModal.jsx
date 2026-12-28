import React from 'react';
import { Download, PlayCircle, X } from 'lucide-react';

export default function VideoTutorialModal({ open, onClose }) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-emerald-50/70">
          <div className="flex items-center gap-2 min-w-0">
            <PlayCircle className="w-5 h-5 text-emerald-700 shrink-0" />
            <div className="min-w-0">
              <div className="font-bold text-sm text-emerald-950 truncate">
                Video Tutorial Relawan Zakat
              </div>
              <div className="text-[11px] text-emerald-800 truncate">
                Ukuran HP (9:16) · Suara Narasi Bahasa Indonesia · 2 mnt 23 dtk
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup video tutorial"
            className="p-1.5 rounded-xl text-slate-500 hover:bg-white hover:text-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-slate-950 flex items-center justify-center overflow-hidden flex-1 min-h-0">
          <video
            src="/tutorial-relawan.mp4"
            controls
            playsInline
            preload="metadata"
            className="w-full max-h-[68vh] object-contain"
          >
            Browser Anda tidak mendukung pemutar video HTML5.
          </video>
        </div>

        <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
          <a
            href="/tutorial-relawan.mp4"
            download="Tutorial_Relawan_Panziswil_Babel_HP.mp4"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh Video (.MP4)
          </a>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
