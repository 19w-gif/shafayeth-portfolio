(function () {
  var root = document.documentElement;
  root.classList.add('js');

  try {
    var savedTheme = window.localStorage.getItem('sf_theme');
    if (savedTheme === 'obsidian' || savedTheme === 'stone') {
      root.setAttribute('data-theme', savedTheme);
    } else if (
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: light)').matches
    ) {
      root.setAttribute('data-theme', 'stone');
    }
  } catch (err) {
    // Storage may be blocked in sandboxed iframes or strict privacy modes.
  }

  try {
    if (window.sessionStorage.getItem('sf_entered') === '1') {
      root.setAttribute('data-gate-entered', '1');
    }
  } catch (err) {
    // Ignore storage access errors; user can still click through the gate.
  }
})();
