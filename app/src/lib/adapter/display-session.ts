// SPDX-License-Identifier: AGPL-3.0-only
import type { PairingSessionResponse } from '../api/types.ts';

const required = 'hmi:pairing-required';
const deviceKeys = new Set([required, 'hmi:shared-standby:v1', 'hmi:standby-after', 'hmi:standby-layout:v1',
  'hmi:appearance-mode', 'hmi:ui-mode', 'hmi:card-style', 'hmi:edit-pin', 'hmi:edit-auto-lock']);

function forgetDatabase(name: string): Promise<void> {
  return new Promise(resolve => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
  });
}

// Nur Hausers Haushaltsdaten auf diesem Gerät. Die installierte App-Hülle,
// Sprache und die lokale Standby-Wahl bleiben für den Offline-Start erhalten.
async function restrictDisplay(): Promise<void> {
  try {
    localStorage.setItem(required, '1');
    for (const storage of [localStorage, sessionStorage]) {
      for (let i = storage.length - 1; i >= 0; --i) {
        const key = storage.key(i);
        if (key?.startsWith('hmi:') && !deviceKeys.has(key)) storage.removeItem(key);
      }
    }
  } catch { /* Kein Zugriff auf den Gerätespeicher. */ }
  window.dispatchEvent(new CustomEvent('hauser:notification-state', { detail: [] }));
  await Promise.allSettled([
    forgetDatabase('hauser-query-cache'),
    forgetDatabase('hauser-scene-images'),
    ...('caches' in window ? [caches.delete('hmi-visual-assets-v1')] : []),
  ]);
}

async function currentSession(): Promise<PairingSessionResponse | null> {
  try {
    const response = await fetch('/api/pairing/session', { cache: 'no-store', signal: AbortSignal.timeout(2500) });
    if (response.status === 401 || response.status === 403) return { mode: 'pair' };
    const data = await response.json() as PairingSessionResponse;
    if (response.ok && ['pair', 'limited', 'private'].includes(data?.mode)) return data;
  } catch { /* Ältere Server und Offline-Start. */ }
  return null;
}

export async function displaySession(): Promise<PairingSessionResponse> {
  const session = await currentSession();
  if (session?.mode === 'private') {
    try { localStorage.removeItem(required); } catch { /* Nur die Serverantwort zählt. */ }
  } else if (session) {
    await restrictDisplay();
  } else {
    try { if (!localStorage.getItem(required)) return { mode: 'private' }; } catch { /* Geschlossen bleiben. */ }
    return { mode: 'pair' };
  }
  return session;
}

// Beim Entzug beendet das Gateway auch stille Verbindungen. Andere Tabs
// desselben Displays wechseln mit. Die privaten Singletons enden beim Reload.
export function watchDisplaySession(mode: PairingSessionResponse['mode']): void {
  let leaving = false;
  async function leave() {
    if (leaving) return;
    leaving = true;
    document.documentElement.hidden = true;
    if (mode === 'private') await restrictDisplay();
    location.reload();
  }
  async function check() {
    const next = await currentSession();
    if (next && next.mode !== mode) await leave();
  }
  window.addEventListener('online', check);
  window.addEventListener('hauser:gateway-disconnected', check);
  window.addEventListener('storage', event => {
    if (mode === 'private' && event.key === required && event.newValue) void leave();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void check();
  });
  window.addEventListener('pagehide', event => {
    if (event.persisted) document.documentElement.hidden = true;
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) location.reload();
  });
}
