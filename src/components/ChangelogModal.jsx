import React from 'react';
import { ChevronDown, History, Sparkles, X } from 'lucide-react';
import ModalPortal from './ModalPortal';
import { CHANGELOG, CURRENT_CHANGELOG } from '../utils/changelogHelper';

const formatDate = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
});

function ReleaseDate({ release }) {
  return (
    <span className="text-xs font-semibold text-slate-600">
      {release.version} · <time dateTime={release.releaseDate}>{formatDate.format(new Date(release.releaseDate))}</time>
    </span>
  );
}

function Changes({ release }) {
  return (
    <ul className="space-y-4">
      {release.changes.map(([heading, description]) => (
        <li key={heading} className="flex items-start gap-3">
          <span aria-hidden="true" className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--cl-lilac)]" />
          <div>
            <h4 className="text-sm font-bold">{heading}</h4>
            <p className="mt-0.5 text-sm leading-relaxed text-slate-600">{description}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function ChangelogModal({ onClose }) {
  return (
    <ModalPortal onClose={onClose} maxWidth="max-w-xl">
      <div className="flex flex-col overflow-hidden bg-white text-left">
        <header className="flex shrink-0 items-start justify-between gap-3 p-5 sm:p-6" style={{background:'var(--cl-dialog)'}}>
          <div>
            <h2 className="mb-1 flex items-center gap-2 text-2xl">
              <Sparkles size={22} aria-hidden="true" /> Apa yang baru di Classy?
            </h2>
            <ReleaseDate release={CURRENT_CHANGELOG} />
          </div>
          <button type="button" data-modal-close="true" aria-label="Tutup" className="grid shrink-0 cursor-pointer place-items-center">
            <X size={20} />
          </button>
        </header>

        <div className="min-h-0 overflow-y-auto p-5 sm:p-6">
          <h3 className="mb-4 text-xl">{CURRENT_CHANGELOG.title}</h3>
          <Changes release={CURRENT_CHANGELOG} />
          <h3 className="mt-6 mb-2 flex items-center gap-2 text-base">
            <History size={17} aria-hidden="true" /> Riwayat pembaruan
          </h3>
          {CHANGELOG.slice(1).map(release => (
            <details key={release.version} className="group border-t border-slate-200">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-3 focus-visible:outline-[var(--cl-focus)]">
                <span>
                  <ReleaseDate release={release} />
                  <span className="block text-sm font-semibold">{release.title}</span>
                </span>
                <ChevronDown size={18} className="shrink-0 group-open:rotate-180" aria-hidden="true" />
              </summary>
              <div className="pb-4">
                <Changes release={release} />
              </div>
            </details>
          ))}
        </div>

        <footer className="shrink-0 border-t border-slate-200 px-5 py-3 sm:px-6 sm:py-4">
          <button type="button" data-modal-close="true" className="w-full cursor-pointer rounded-2xl bg-[#25212e] px-4 py-3 text-sm font-bold text-white hover:bg-[#423950]">
            Lanjut ke Classy
          </button>
        </footer>
      </div>
    </ModalPortal>
  );
}
