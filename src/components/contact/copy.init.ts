/**
 * Copy (design spec 3.6, 9): the email route's button puts the address on the clipboard and says
 * "Copied" for 2 s (the label is a polite live region). The button shows only with JS
 * (html.js, contact-sheet.css); a tap before this module runs is replayed by the boot.
 */
export function init(button: HTMLElement) {
  if (button.dataset.copyReady) return;
  button.dataset.copyReady = '1';
  const text = button.dataset.copy || '';
  const label = button.querySelector<HTMLElement>('[data-copy-label]');
  let timer = 0;

  /** The fallback where the async clipboard is missing or refused (older browsers, http). */
  const legacy = () => {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    area.remove();
    button.focus({ preventScroll: true });
    return ok;
  };

  button.addEventListener('click', async () => {
    if (!text) return;
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      ok = legacy();
    }
    if (!ok || !label) return;
    label.textContent = 'Copied';
    button.classList.add('is-done');
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      label.textContent = 'Copy';
      button.classList.remove('is-done');
    }, 2000);
  });
}
