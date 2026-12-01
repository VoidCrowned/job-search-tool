/* global localStorage, document */
// Apply the saved theme and reading settings (#132) before the page draws, so there is no flash.
// A separate file (not inline) so the online version's Content-Security-Policy can forbid inline scripts.
// The reading values mirror src/web/reading.tsx (tested there).
try {
  var theme = localStorage.getItem('jobsuche:theme');
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
} catch {
  // Storage blocked (e.g. strict privacy settings): keep the system theme.
}
try {
  var reading = JSON.parse(localStorage.getItem('jobsuche:reading') || 'null') || {};
  var root = document.documentElement;
  if ([115, 130, 150].indexOf(reading.size) >= 0) root.dataset.textSize = String(reading.size);
  if (reading.spacing === 'wide') root.dataset.spacing = 'wide';
  if (reading.font === 'atkinson' || reading.font === 'opendyslexic') root.dataset.font = reading.font;
} catch {
  // Storage blocked or broken value: default reading settings.
}
