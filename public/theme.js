(() => {
  window.__wjgThemeReady = true;
  const root = document.documentElement;
  const key = 'weijiaoge-theme';
  function apply() {
    let theme;
    try {
      theme = localStorage.getItem(key);
    } catch {}
    root.dataset.theme = theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  }
  apply();
  document.addEventListener('DOMContentLoaded', () => {
    const button = document.getElementById('theme') || document.getElementById('theme-toggle');
    if (!button) return;
    function paint() {
      const dark = root.dataset.theme === 'dark';
      button.textContent = dark ? '☀' : '☾';
      button.setAttribute('aria-label', dark ? '切换到浅色模式' : '切换到深色模式');
    }
    paint();
    button.onclick = () => {
      root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      paint();
      try {
        localStorage.setItem(key, root.dataset.theme);
      } catch {}
    };
    window.addEventListener('pageshow', e => {
      if (e.persisted) {
        apply();
        paint();
      }
    });
  });
})();
