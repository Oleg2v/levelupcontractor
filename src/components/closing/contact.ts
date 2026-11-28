/**
 * 09 CONTACT — behavior.
 *
 * - The open-door photo opens sideways (clip-path inset from the right edge to zero, the
 *   image settling from 1.15 → 1), once, on the site curve. Loads a little early so the
 *   wipe never opens onto an empty frame.
 * - The request form is a DEMO: it validates, then shows a thank-you. Nothing is sent,
 *   stored or logged. Errors are tied to fields with aria-describedby + aria-invalid; on
 *   submit the first problem gets focus. The phone formats itself as (818) 555-0123.
 */
import { gsap, ScrollTrigger, EASE, DUR, START, ready, reducedMotion } from '../../scripts/motion';
import { whenNear } from '../../scripts/lazy';

type FieldKey = 'name' | 'phone' | 'zip';

const MSG: Record<FieldKey | 'types', string> = {
  name: 'Please enter your name.',
  phone: 'Please enter a 10-digit phone number.',
  zip: 'Please enter a 5-digit ZIP code.',
  types: 'Choose at least one project type.',
};

const digits = (s: string) => s.replace(/\D/g, '');
/** US number without the country code (strips a leading 1 from 11 digits). */
const national = (s: string) => {
  const d = digits(s);
  return d.length === 11 && d.startsWith('1') ? d.slice(1) : d;
};
const formatPhone = (s: string) => {
  const d = national(s).slice(0, 10);
  if (d.length < 4) return d;
  if (d.length < 7) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
};

export function initContact(root: HTMLElement) {
  if (root.dataset.ctReady) return;
  root.dataset.ctReady = '1';

  initDoor(root);

  const form = root.querySelector<HTMLFormElement>('[data-ct-form]');
  const done = root.querySelector<HTMLElement>('[data-ct-done]');
  const wrap = root.querySelector<HTMLElement>('[data-ct-wrap]');
  if (!form || !done || !wrap) return;

  const input = (name: string) => form.elements.namedItem(name) as HTMLInputElement;
  const fields: Record<FieldKey, HTMLInputElement> = { name: input('name'), phone: input('phone'), zip: input('zip') };
  const message = form.querySelector<HTMLTextAreaElement>('textarea');
  const typesSet = form.querySelector<HTMLElement>('[data-ct-types]');
  const chips = Array.from(form.querySelectorAll<HTMLInputElement>('input[name="project"]'));
  const submit = form.querySelector<HTMLButtonElement>('[data-ct-submit]');
  const submitLabel = form.querySelector<HTMLElement>('[data-ct-submit-label]');
  const status = form.querySelector<HTMLElement>('[data-ct-status]');
  const errOf = (el: Element) => document.getElementById(`${el.id}-err`);
  const typesErr = document.getElementById('ct-types-err');

  let attempted = false;
  let busy = false;

  // — Validation —
  const checks: Record<FieldKey, (v: string) => boolean> = {
    name: (v) => v.trim().replace(/\s+/g, ' ').length >= 2,
    phone: (v) => national(v).length === 10,
    zip: (v) => /^\d{5}$/.test(v.trim()),
  };

  const showField = (key: FieldKey, ok: boolean) => {
    const el = fields[key];
    const err = errOf(el);
    if (ok) el.removeAttribute('aria-invalid');
    else el.setAttribute('aria-invalid', 'true');
    if (err) err.textContent = ok ? '' : MSG[key];
  };
  const typesOk = () => chips.some((c) => c.checked);
  const showTypes = (ok: boolean) => {
    typesSet?.toggleAttribute('data-invalid', !ok);
    if (typesErr) typesErr.textContent = ok ? '' : MSG.types;
  };

  (Object.keys(fields) as FieldKey[]).forEach((key) => {
    const el = fields[key];
    el.addEventListener('input', () => {
      if (key === 'phone') {
        // keep the caret where it is unless typing at the end
        const atEnd = el.selectionStart === el.value.length;
        const next = formatPhone(el.value);
        if (atEnd && next !== el.value) el.value = next;
      }
      if (key === 'zip') {
        const next = digits(el.value).slice(0, 5);
        if (next !== el.value) el.value = next;
      }
      // once an error is showing (or after a first submit), clear it as soon as it's fixed
      if (attempted || el.getAttribute('aria-invalid') === 'true') {
        if (checks[key](el.value)) showField(key, true);
      }
    });
    el.addEventListener('blur', () => {
      if (key === 'phone' && el.value) el.value = formatPhone(el.value);
      // judge a field on leaving it only if something was typed or a submit was tried
      if (el.value.trim() || attempted) showField(key, checks[key](el.value));
    });
  });
  chips.forEach((c) =>
    c.addEventListener('change', () => {
      if (attempted || typesSet?.hasAttribute('data-invalid')) showTypes(typesOk());
    }),
  );

  // — Message grows with its text (no scrollbar until ~6 lines) —
  if (message) {
    let lastH = 0;
    const grow = () => {
      message.style.height = 'auto';
      const h = message.scrollHeight + 1;
      message.style.height = `${h}px`;
      if (Math.abs(h - lastH) > 2 && lastH) refreshLater();
      lastH = h;
    };
    message.addEventListener('input', grow);
  }

  let refreshTimer = 0;
  const refreshLater = () => {
    window.clearTimeout(refreshTimer);
    refreshTimer = window.setTimeout(() => ScrollTrigger.refresh(), 400);
  };

  // — Submit (demo: never leaves the page) —
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (busy) return;
    attempted = true;

    // same order as on screen: name, phone, ZIP, project type
    const bad: HTMLElement[] = [];
    (Object.keys(fields) as FieldKey[]).forEach((key) => {
      const ok = checks[key](fields[key].value);
      showField(key, ok);
      if (!ok) bad.push(fields[key]);
    });
    const tOk = typesOk();
    showTypes(tOk);
    if (!tOk && chips[0]) bad.push(chips[0]);
    if (bad.length) {
      if (status) status.textContent = bad.length === 1 ? 'Please check one field.' : `Please check ${bad.length} fields.`;
      bad[0].focus();
      return;
    }

    // valid → a short "sending" beat, then the thank-you
    busy = true;
    submit?.classList.add('is-busy');
    if (submitLabel) submitLabel.textContent = 'Sending…';
    if (status) status.textContent = 'Sending your request…';
    const wait = reducedMotion() ? 50 : 950;
    window.setTimeout(() => showDone(), wait);
  });

  const showDone = () => {
    const first = fields.name.value.trim().split(/\s+/)[0] || '';
    const picked = chips.filter((c) => c.checked).map((c) => c.value);
    const firstEl = done.querySelector<HTMLElement>('[data-ct-first]');
    const summary = done.querySelector<HTMLElement>('[data-ct-summary]');
    if (firstEl) firstEl.textContent = first ? `, ${first}` : '';
    if (summary) summary.textContent = [picked.join(', '), `ZIP ${fields.zip.value.trim()}`].filter(Boolean).join(' · ');

    // hold the footprint so nothing below the form moves
    wrap.style.minHeight = `${form.offsetHeight}px`;
    form.classList.add('is-out');
    const swap = () => {
      form.hidden = true;
      form.classList.remove('is-out');
      done.hidden = false;
      // next frame: let the drawn check and the copy come in
      requestAnimationFrame(() => requestAnimationFrame(() => done.classList.add('is-in')));
      done.focus({ preventScroll: true });
      if (status) status.textContent = '';
      busy = false;
      submit?.classList.remove('is-busy');
      if (submitLabel) submitLabel.textContent = 'Send request';
    };
    window.setTimeout(swap, reducedMotion() ? 0 : DUR.micro * 1000);
  };

  // — Start over —
  done.querySelector('[data-ct-again]')?.addEventListener('click', () => {
    form.reset();
    attempted = false;
    (Object.keys(fields) as FieldKey[]).forEach((k) => showField(k, true));
    showTypes(true);
    if (message) message.style.height = '';
    done.classList.remove('is-in');
    done.hidden = true;
    form.hidden = false;
    wrap.style.minHeight = '';
    fields.name.focus({ preventScroll: true });
  });
}

/** The open-door photo opens sideways, like the door in it. */
function initDoor(root: HTMLElement) {
  const frame = root.querySelector<HTMLElement>('[data-ct-door]');
  if (!frame) return;

  // Start the photo well ahead of the reveal (Safari's lazy threshold is short).
  whenNear(
    root,
    () => frame.querySelectorAll<HTMLImageElement>('img[loading="lazy"]').forEach((img) => (img.loading = 'eager')),
    '200% 0px',
  );

  ready.then(() => {
    if (reducedMotion()) {
      gsap.set(frame, { clipPath: 'inset(0% 0% 0% 0%)' });
      return;
    }
    const img = frame.querySelector('img');
    const tl = gsap.timeline({ scrollTrigger: { trigger: frame, start: START, once: true } });
    tl.fromTo(frame, { clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: DUR.hero, ease: EASE }, 0);
    if (img) tl.fromTo(img, { scale: 1.15 }, { scale: 1, duration: DUR.hero, ease: EASE, clearProps: 'transform' }, 0);
  });
}
