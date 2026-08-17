/** site.js — 全ページ共通のちいさな処理（テーマ切り替え・現在地のハイライト）。 */

(function () {
  const KEY = 'site:theme';

  function apply(theme) {
    if (theme === 'light' || theme === 'dark') {
      document.documentElement.setAttribute('data-theme', theme);
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
  }

  try {
    apply(localStorage.getItem(KEY));
  } catch {
    /* ignore */
  }

  document.addEventListener('DOMContentLoaded', () => {
    // 現在のページをナビでハイライト
    const here = location.pathname.split('/').pop() || 'index.html';
    document.querySelectorAll('.nav a[href]').forEach((a) => {
      const target = a.getAttribute('href').split('/').pop();
      if (target === here) a.setAttribute('aria-current', 'page');
    });

    const btn = document.querySelector('.theme-toggle');
    if (!btn) return;

    const sync = () => {
      const explicit = document.documentElement.getAttribute('data-theme');
      const dark = explicit
        ? explicit === 'dark'
        : window.matchMedia('(prefers-color-scheme: dark)').matches;
      btn.textContent = dark ? '☀' : '☾';
      btn.setAttribute('aria-label', dark ? 'ライトモードに切り替え' : 'ダークモードに切り替え');
    };

    sync();

    btn.addEventListener('click', () => {
      const explicit = document.documentElement.getAttribute('data-theme');
      const dark = explicit
        ? explicit === 'dark'
        : window.matchMedia('(prefers-color-scheme: dark)').matches;
      const next = dark ? 'light' : 'dark';
      apply(next);
      try {
        localStorage.setItem(KEY, next);
      } catch {
        /* ignore */
      }
      sync();
    });
  });
})();
