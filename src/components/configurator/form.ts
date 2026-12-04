/**
 * Lead form for the configurator ("Get a price for this design"): a modal sheet (bottom
 * sheet on phones, side panel on desktop) with focus management, validation and a
 * success state. No prices: Ray prices the exact design at the free consultation.
 *
 * DEMO: nothing is sent anywhere, like every form on the preview, until the Zoho connection.
 * It is ready for it: the caller's onSubmit delivers the lead and resolves true or false, and the
 * thank-you view only shows on true.
 */
import { lockScroll } from '../../scripts/smooth';
import { reducedMotion } from '../../scripts/motion';

export interface LeadSummary {
  /** ADU type, e.g. "Detached ADU". */
  title: string;
  /** "760 sq ft · 1 bed · 1 bath" */
  spec: string;
  /** Finish, roof, kitchen and options, e.g. "Signature finish · Gable roof · …" */
  extras: string;
  /** Typical timeline, e.g. "6–8 months". */
  months: string;
  image: string | null;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

type Rule = (v: string) => string;
const RULES: Record<string, Rule> = {
  name: (v) => (v.trim().length >= 2 ? '' : 'Please enter your name.'),
  phone: (v) => {
    const d = v.replace(/\D/g, '');
    return d.length === 10 || (d.length === 11 && d[0] === '1') ? '' : 'Please enter a 10-digit phone number.';
  },
  email: (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? '' : 'Please enter a valid email address.'),
  zip: (v) => (/^\d{5}$/.test(v.trim()) ? '' : 'Please enter a 5-digit ZIP code.'),
};

export interface LeadFormOptions {
  onOpenChange?: (open: boolean) => void;
  /**
   * Delivers the lead: called with the form's values once they are valid; the caller adds the
   * design. Resolves true when the lead was delivered: only then does the thank-you view show.
   * On false (or a rejection) the form stays as typed, with an error and the phone number.
   * DEMO: nothing is connected yet, so the callers resolve true without sending anything.
   */
  onSubmit?: (fields: Record<string, string>) => Promise<boolean>;
}

export function initLeadForm(root: HTMLElement, opts: LeadFormOptions = {}) {
  // Out of the dark section and above the page chrome.
  document.body.appendChild(root);

  const panel = root.querySelector<HTMLElement>('[data-cfg-lead-panel]')!;
  const form = root.querySelector<HTMLFormElement>('[data-cfg-lead-form]')!;
  const formView = root.querySelector<HTMLElement>('[data-cfg-lead-form-view]')!;
  const doneView = root.querySelector<HTMLElement>('[data-cfg-lead-done]')!;
  const shot = root.querySelector<HTMLElement>('[data-cfg-lead-shot]')!;
  let img: HTMLImageElement | null = null; // the picture of the design, made on first use
  const fields = Array.from(form.querySelectorAll<HTMLInputElement>('input[name]'));
  const ms = (token: string) => (reducedMotion() ? 0 : parseFloat(getComputedStyle(root).getPropertyValue(token)) * 1000 || 0);

  let isOpen = false;
  let trigger: HTMLElement | null = null;
  let inerted: Element[] = [];
  let closeTimer = 0;
  let attempted = false;
  // true from a submit until the form is reset: one design is sent once, even on a double tap
  let sending = false;
  // the sheet was closed while a send was on its way and the send then went through: the next
  // open shows the thank-you instead of an empty form that invites a second send
  let doneWhileClosed = false;

  // On-screen keyboard (iOS keeps the layout viewport and only shrinks the visual one): lift
  // the sheet by the covered height so the field being typed in is never underneath it.
  const vv = window.visualViewport;
  const fitKeyboard = () => {
    if (!vv) return;
    const covered = isOpen && Math.abs(vv.scale - 1) < 0.01 ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
    root.style.setProperty('--cfg-kb', `${Math.round(covered)}px`);
    const active = document.activeElement as HTMLElement | null;
    if (covered > 0 && active && form.contains(active)) {
      window.setTimeout(() => active.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' }), 60);
    }
  };
  vv?.addEventListener('resize', fitKeyboard);
  vv?.addEventListener('scroll', fitKeyboard);

  const setText = (sel: string, text: string) => root.querySelectorAll(sel).forEach((el) => (el.textContent = text));

  function validate(field: HTMLInputElement, show = true): boolean {
    // (a field that is not required may stay empty: the studio page's email)
    const msg = !field.required && !field.value.trim() ? '' : (RULES[field.name]?.(field.value) ?? '');
    if (show) {
      const err = document.getElementById(`${field.id}-err`);
      if (err) err.textContent = msg;
      if (msg) field.setAttribute('aria-invalid', 'true');
      else field.removeAttribute('aria-invalid');
    }
    return !msg;
  }

  function reset() {
    form.reset();
    attempted = false;
    sending = false;
    busy(false);
    fields.forEach((f) => {
      f.removeAttribute('aria-invalid');
      const err = document.getElementById(`${f.id}-err`);
      if (err) err.textContent = '';
    });
    const err = root.querySelector<HTMLElement>('[data-cfg-lead-error]');
    if (err) err.hidden = true;
    formView.hidden = false;
    formView.classList.remove('is-out');
    doneView.hidden = true;
    doneView.classList.remove('is-in');
    panel.style.minHeight = '';
    panel.setAttribute('aria-labelledby', 'cfg-lead-title');
    panel.setAttribute('aria-describedby', 'cfg-lead-note');
  }

  function open(from: HTMLElement, summary: LeadSummary) {
    if (isOpen) return;
    window.clearTimeout(closeTimer);
    isOpen = true;
    trigger = from;
    if (!doneView.hidden && !doneWhileClosed) reset();
    doneWhileClosed = false;
    setText('[data-cfg-lead-type]', summary.title);
    setText('[data-cfg-lead-spec]', summary.spec);
    setText('[data-cfg-lead-extras]', summary.extras);
    setText('[data-cfg-lead-months]', summary.months);
    shot.hidden = !summary.image;
    if (summary.image) {
      if (!img) {
        img = document.createElement('img');
        img.alt = '';
        img.decoding = 'async';
        img.dataset.cfgLeadImg = '';
        shot.append(img);
      }
      img.src = summary.image;
    }

    root.hidden = false;
    panel.scrollTop = 0;
    // Everything else on the page is inert while the dialog is open.
    inerted = Array.from(document.body.children).filter(
      (el) => el !== root && !el.hasAttribute('inert') && !el.matches('script, style, .cursor, .grain'),
    );
    inerted.forEach((el) => el.setAttribute('inert', ''));
    lockScroll(true);
    opts.onOpenChange?.(true);
    void root.offsetWidth; // commit the closed state so the transition runs
    root.classList.add('is-open');
    // Move focus into the dialog (the panel itself, so a phone keyboard does not jump up).
    const first = window.matchMedia('(hover: hover) and (pointer: fine)').matches ? fields[0] : panel;
    first.focus({ preventScroll: true });
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    root.classList.remove('is-open');
    inerted.forEach((el) => el.removeAttribute('inert'));
    inerted = [];
    lockScroll(false);
    fitKeyboard();
    opts.onOpenChange?.(false);
    // (the control that opened it may only be shown again on the next frame, as the studio's bar)
    const back = trigger;
    back?.focus({ preventScroll: true });
    if (back && document.activeElement !== back) requestAnimationFrame(() => { if (back.isConnected && !isOpen) back.focus({ preventScroll: true }); });
    closeTimer = window.setTimeout(() => {
      root.hidden = true;
      if (!doneView.hidden && !doneWhileClosed) reset();
    }, ms('--dur-ui'));
  }

  root.addEventListener('click', (e) => {
    if ((e.target as Element).closest('[data-cfg-lead-close]')) close();
  });

  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    if (e.key !== 'Tab') return;
    const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || active === panel || !panel.contains(active))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || !panel.contains(active))) {
      e.preventDefault();
      first.focus();
    }
  });

  // ZIP: digits only
  form.querySelector<HTMLInputElement>('input[name="zip"]')?.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    const clean = t.value.replace(/\D/g, '').slice(0, 5);
    if (clean !== t.value) t.value = clean;
  });
  fields.forEach((f) => {
    f.addEventListener('blur', () => {
      if (attempted || f.value) validate(f);
    });
    f.addEventListener('input', () => {
      if (f.getAttribute('aria-invalid') === 'true') validate(f);
    });
  });
  // The thank-you line sets the first name in the script face, whose accented letters and
  // symbols come in files of their own (tokens.css): fetch what the name needs while the
  // visitor is still on the form, so the line never shows in a fallback font.
  fields[0]?.addEventListener('change', () => {
    void document.fonts?.load('1em "Brand Script"', fields[0].value).catch(() => {});
  });

  const errorEl = root.querySelector<HTMLElement>('[data-cfg-lead-error]');
  const submitBtn = form.querySelector<HTMLButtonElement>('[type="submit"]');
  const submitLabel = submitBtn?.querySelector<HTMLElement>('.btn__label');
  const submitText = submitLabel?.textContent ?? '';
  // While a lead is on its way the button says so (and ignores more presses: see `sending`).
  function busy(on: boolean) {
    if (!submitBtn) return;
    if (on) submitBtn.setAttribute('aria-busy', 'true');
    else submitBtn.removeAttribute('aria-busy');
    if (submitLabel) submitLabel.textContent = on ? 'Sending…' : submitText;
  }
  const showDone = (animate: boolean) => {
    formView.hidden = true;
    doneView.hidden = false;
    panel.scrollTop = 0;
    panel.setAttribute('aria-labelledby', 'cfg-lead-done-title');
    panel.removeAttribute('aria-describedby');
    if (animate) void doneView.offsetWidth;
    doneView.classList.add('is-in');
  };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sending) return;
    attempted = true;
    const invalid = fields.filter((f) => !validate(f));
    if (invalid.length) {
      invalid[0].focus();
      return;
    }
    // DEMO: no network request here. The caller's onSubmit is where the lead will be delivered
    // (the Zoho connection); the thank-you view only follows a confirmed delivery.
    sending = true;
    busy(true);
    if (errorEl) errorEl.hidden = true;
    let ok = false;
    try {
      ok = opts.onSubmit ? await opts.onSubmit(Object.fromEntries(Array.from(new FormData(form), ([k, v]) => [k, String(v).trim()]))) : true;
    } catch {
      ok = false;
    }
    if (!ok) {
      sending = false;
      busy(false);
      // what was typed stays; the error is announced (role="alert") and offers the phone
      if (errorEl) { errorEl.hidden = false; errorEl.scrollIntoView({ block: 'nearest' }); }
      return;
    }
    // (`sending` stays set: the form is done with until reset() clears it)
    const first = fields[0].value.trim().split(/\s+/)[0] || '';
    setText('[data-cfg-lead-first]', first ? `, ${first}` : '');
    if (!isOpen) {
      // closed mid-send: the thank-you waits for the next open
      showDone(false);
      doneWhileClosed = true;
      return;
    }
    panel.style.minHeight = `${panel.offsetHeight}px`; // no jump between the two views
    formView.classList.add('is-out');
    window.setTimeout(() => {
      showDone(true);
      doneView.focus({ preventScroll: true });
    }, ms('--dur-micro'));
  });

  return { open, close };
}
