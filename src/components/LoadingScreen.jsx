import React from 'react';
import { CURRENT_CHANGELOG } from '../utils/changelogHelper';

export default function LoadingScreen({ onContinue }) {
  return (
    <div className="classy-splash">
      <div role="status">
        <div className="splash-brand">
          <img src="/icon-192.png" alt="" width="80" height="80" />Classy
        </div>
        <div className="splash-track" aria-hidden="true" />
        <span>Memuat Classy…</span>
      </div>
      {onContinue && (
        <button type="button" onClick={onContinue}>Lanjut ke halaman masuk →</button>
      )}
      <div className="splash-release">
        <strong>{CURRENT_CHANGELOG.version}</strong> {CURRENT_CHANGELOG.title}
      </div>
    </div>
  );
}
