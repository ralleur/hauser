/* SPDX-License-Identifier: AGPL-3.0-only */
(() => {
  'use strict';
  const key = 'hauser-website-language';
  // Only the static topic pages use these links. The interactive entry and
  // the standalone preview resolve their language together in experience.js.
  document.addEventListener('click', event => {
    const link = event.target.closest?.('[data-language-switch]');
    if (!link) return;
    const language = link.dataset.languageSwitch;
    try { localStorage.setItem(key, language); } catch { /* Native link remains usable. */ }
    const target = new URL(link.href);
    // Explicit English wins over browser detection, including with blocked storage.
    if (language === 'en' && target.pathname === '/') target.searchParams.set('lang', 'en');
    target.hash = location.hash;
    link.href = target.href;
  });
})();
