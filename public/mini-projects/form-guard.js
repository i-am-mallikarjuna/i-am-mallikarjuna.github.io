// Basic spam guard for the wish forms that post to Google Sheets.
// Blocks a submit when the hidden trap field is filled (bots fill every field),
// when it comes too soon after the page loads, or too soon after the last wish.
// This only stops casual bots; anyone can still post to the Apps Script URL directly.
(function () {
  const MIN_MS_AFTER_LOAD = 3000;
  const MIN_MS_BETWEEN = 30000;
  const loadedAt = Date.now();
  let lastSubmit = 0;

  document.querySelectorAll('form[data-guard]').forEach((form) => {
    const trap = document.createElement('input');
    trap.type = 'text';
    trap.name = 'website';
    trap.tabIndex = -1;
    trap.autocomplete = 'off';
    trap.setAttribute('aria-hidden', 'true');
    trap.style.cssText = 'position:absolute;left:-9999px;width:1px;height:1px;opacity:0';
    form.appendChild(trap);
  });

  // Capture phase on window runs before the page's own submit handlers.
  window.addEventListener(
    'submit',
    (e) => {
      const form = e.target;
      if (!form.matches || !form.matches('form[data-guard]')) return;
      const now = Date.now();
      const trap = form.querySelector('input[name="website"]');
      if ((trap && trap.value) || now - loadedAt < MIN_MS_AFTER_LOAD || now - lastSubmit < MIN_MS_BETWEEN) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      lastSubmit = now;
      // Keep the trap field out of the data sent to the sheet.
      if (trap) {
        trap.disabled = true;
        setTimeout(() => (trap.disabled = false));
      }
    },
    true,
  );
})();
