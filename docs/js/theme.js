// Run before layout to avoid flashing the other color scheme.
(() => {
  let theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  try { theme = localStorage.getItem('releaselens.theme') || theme; } catch {}
  if (theme === 'dark') document.documentElement.dataset.theme = theme;
})();
