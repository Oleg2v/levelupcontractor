/**
 * 09 CONTACT — behavior.
 *
 * - The banner's gradient bar draws in from the left (scaleX, site curve), once.
 * - The open-door photo opens sideways (clip-path inset from the right edge to zero, the
 *   image settling from 1.15 → 1), once, on the site curve. It starts loading two screens
 *   early and the wipe waits for the decoded image, so it never opens onto an empty frame.
 * - The request form validates, then sends the lead (scripts/lead.ts → /api/lead → Zoho CRM)
 *   and shows the thank-you only once the server took it; otherwise the status line asks them
 *   to try again or call, and what they typed stays. Errors are tied to fields with
 *   aria-describedby + aria-invalid; on submit the first problem gets focus. The phone formats
 *   itself as (818) 555-0123.
 * - The thank-you (design spec 1.10): the heading takes focus and the status line reads it; the
 *   rail of their five steps draws in (CSS, .ct-done.is-in).
 *
 * The field rules and the phone formatting are exported for /contact-us/'s form
 * (contact/contact-sheet.init.ts reuses them; spec 2.1): digits, national, formatPhone, isName,
 * isPhone, isZip, isEmail, PHONE_MSG, MSG.
 */
import { gsap, ScrollTrigger, EASE, DUR, START, ready, reducedMotion, seen } from '../../scripts/motion';
import { whenNear } from '../../scripts/lazy';
import { scrollToTarget } from '../../scripts/smooth';
import { sendLead, LEAD_FAILED } from '../../scripts/lead';

type FieldKey = 'name' | 'phone' | 'zip';

/** The band's error messages (homepage strings). */
export const MSG: Record<FieldKey | 'types', string> = {
  name: 'Please enter your name.',
  phone: 'Please enter a 10-digit phone number.',
  zip: 'Please enter a 5-digit ZIP code.',
  types: 'Choose at least one project type.',
};
/** The phone error (homepage string, spec 9). */
export const PHONE_MSG = MSG.phone;

/** The digits of a string. */
export const digits = (s: string) => s.replace(/\D/g, '');
/** A US number without the country code (strips a leading 1 from 11 digits). */
export const national = (s: string) => {
  const d = digits(s);
  return d.length === 11 && d.startsWith('1') ? d.slice(1) : d;
};
/** As typed, formatted the band's way: (818) 555-0123. */
export const formatPhone = (s: string) => {
  const d = national(s).slice(0, 10);
  if (d.length < 4) return d;
  if (d.length < 7) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
};
/** A name: two characters or more once spaces are collapsed. */
export const isName = (v: string) => v.trim().replace(/\s+/g, ' ').length >= 2;
/** A 10-digit US phone number (a leading 1 allowed). */
export const isPhone = (v: string) => national(v).length === 10;
/** A 5-digit ZIP code. */
export const isZip = (v: string) => /^\d{5}$/.test(v.trim());
/** A plausible email address (one @, a dot in the domain, no spaces). */
export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

export function initContact(root: HTMLElement) {
  if (root.dataset.ctReady) return;
  root.dataset.ctReady = '1';

  initBar(root);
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
  const status = root.querySelector<HTMLElement>('[data-ct-status]');
  const fail = form.querySelector<HTMLElement>('[data-ct-fail]');
  const doneTitle = done.querySelector<HTMLElement>('#ct-done-title');
  const errOf = (el: Element) => document.getElementById(`${el.id}-err`);
  const typesErr = document.getElementById('ct-types-err');

  let attempted = false;
  let busy = false;

  // The markup ships a plain button so the form can never post without this script.
  if (submit) submit.type = 'submit';

  // — Validation —
  const checks: Record<FieldKey, (v: string) => boolean> = { name: isName, phone: isPhone, zip: isZip };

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
  // the keyboard's "Next" key moves on instead of submitting a half-filled form
  // (from the ZIP code, Enter / "Go" submits, which checks everything)
  const nextOf = new Map<HTMLInputElement, HTMLInputElement>([
    [fields.name, fields.phone],
    [fields.phone, fields.zip],
  ]);
  nextOf.forEach((next, el) =>
    el.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing) return;
      e.preventDefault();
      next.focus();
    }),
  );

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

  // — Submit —
  form.addEventListener('submit', async (e) => {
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

    busy = true;
    if (fail) fail.hidden = true;
    if (submit) submit.style.minWidth = `${submit.offsetWidth}px`; // the label changes, the pill doesn't
    submit?.classList.add('is-busy');
    if (submitLabel) submitLabel.textContent = 'Sending…';
    if (status) status.textContent = 'Sending your request…';
    const sent = await sendLead({
      form: 'Contact band',
      name: fields.name.value,
      phone: fields.phone.value,
      zip: fields.zip.value,
      project: chips.filter((c) => c.checked).map((c) => c.value).join(', '),
      message: message?.value,
    });
    if (!sent) {
      resetSubmit();
      if (status) status.textContent = LEAD_FAILED;
      if (fail) fail.hidden = false;
      return;
    }
    // GTM lead event (their tags load only on levelupcontractor.com)
    (window as unknown as { dataLayer?: unknown[] }).dataLayer?.push({ event: 'generate_lead', lead_source: 'contact_form' });
    (window as unknown as { fbq?: (...a: unknown[]) => void }).fbq?.('track', 'Lead');
    showDone();
  });

  /** The submit button back to its resting state. */
  const resetSubmit = () => {
    busy = false;
    submit?.classList.remove('is-busy');
    if (submit) submit.style.minWidth = '';
    if (submitLabel) submitLabel.textContent = 'Send request';
  };

  /** Swap one view of the form area for the other, easing the height in between
   *  (whatever sits below glides instead of jumping) and keeping its top in view. */
  const swapViews = (from: HTMLElement, to: HTMLElement, after: () => void) => {
    const rm = reducedMotion();
    const h0 = wrap.offsetHeight;
    wrap.style.height = `${h0}px`;
    wrap.style.overflow = 'hidden';
    from.classList.add('is-out');

    // the request was sent from the bottom of a long form: bring its top back into view
    const top = wrap.getBoundingClientRect().top;
    const navRoom = (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) * 6;
    if (top < navRoom * 0.6 || top > window.innerHeight * 0.55) scrollToTarget(wrap, -navRoom);

    window.setTimeout(() => {
      from.hidden = true;
      from.classList.remove('is-out');
      to.classList.add('is-pre');
      to.hidden = false;
      requestAnimationFrame(() => requestAnimationFrame(() => to.classList.remove('is-pre')));
      wrap.style.height = 'auto';
      const h1 = wrap.offsetHeight;
      wrap.style.height = `${h0}px`;
      const done = () => {
        wrap.style.height = '';
        wrap.style.overflow = '';
        ScrollTrigger.refresh();
      };
      if (rm) done();
      else gsap.to(wrap, { height: h1, duration: DUR.ui, ease: EASE, onComplete: done });
      after();
    }, rm ? 0 : DUR.micro * 1000);
  };

  const showDone = () => {
    const first = fields.name.value.trim().split(/\s+/)[0] || '';
    const picked = chips.filter((c) => c.checked).map((c) => c.value);
    const firstEl = done.querySelector<HTMLElement>('[data-ct-first]');
    const summary = done.querySelector<HTMLElement>('[data-ct-summary]');
    if (firstEl) firstEl.textContent = first ? `, ${first}` : '';
    if (summary) summary.textContent = [picked.join(', '), `ZIP ${fields.zip.value.trim()}`].filter(Boolean).join(' · ');

    swapViews(form, done, () => {
      // next frames: the drawn check, the copy and the steps come in
      requestAnimationFrame(() => requestAnimationFrame(() => done.classList.add('is-in')));
      // the heading takes focus; the status line reads the thank-you
      (doneTitle ?? done).focus({ preventScroll: true });
      if (status) status.textContent = [doneTitle?.textContent, done.querySelector('.ct-done__text')?.textContent].filter(Boolean).join(' ');
      resetSubmit();
    });
  };

  // — Start over —
  done.querySelector('[data-ct-again]')?.addEventListener('click', () => {
    form.reset();
    attempted = false;
    (Object.keys(fields) as FieldKey[]).forEach((k) => showField(k, true));
    showTypes(true);
    if (message) message.style.height = '';
    if (status) status.textContent = '';
    swapViews(done, form, () => {
      done.classList.remove('is-in');
      fields.name.focus({ preventScroll: true });
    });
  });
}

/** The brand gradient bar along the banner's top edge draws in once, left to right. */
function initBar(root: HTMLElement) {
  const bar = root.querySelector<HTMLElement>('[data-ct-bar]');
  if (!bar) return;
  ready.then(() => {
    if (reducedMotion() || seen(root)) return; // CSS shows it whole
    gsap.fromTo(
      bar,
      { scaleX: 0 },
      { scaleX: 1, duration: DUR.hero, ease: EASE, scrollTrigger: { trigger: root, start: START, once: true } },
    );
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
  // On a slow connection the door may open before the pixels arrive: they then fade in.
  const img = frame.querySelector('img');
  const loaded = () => frame.classList.add('is-loaded');
  if (!img || (img.complete && img.naturalWidth > 0)) loaded();
  else {
    img.addEventListener('load', loaded, { once: true });
    img.addEventListener('error', loaded, { once: true });
  }

  ready.then(() => {
    if (seen(root)) return; // already on screen when the scripts started: CSS shows it as it is
    if (reducedMotion()) {
      gsap.set(frame, { clipPath: 'inset(0% 0% 0% 0%)' });
      return;
    }
    const tl = gsap.timeline({ paused: true });
    tl.fromTo(frame, { clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: DUR.hero, ease: EASE }, 0);
    // (off the homepage the photo opens without the zoom: it is shown at its sizing cap)
    if (img && frame.dataset.ctDoor !== 'plain') tl.fromTo(img, { scale: 1.15 }, { scale: 1, duration: DUR.hero, ease: EASE, clearProps: 'transform' }, 0);
    // never wipe open onto an empty frame: wait for the decoded pixels (up to a few seconds)
    ScrollTrigger.create({
      trigger: frame,
      start: START,
      once: true,
      onEnter: () => {
        imageReady(img).then(() => tl.play());
      },
    });
  });
}

function imageReady(img: HTMLImageElement | null, timeout = 6000): Promise<void> {
  return new Promise((resolve) => {
    if (!img) return resolve();
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const decode = () => (img.decode ? img.decode().then(done, done) : done());
    if (img.complete && img.naturalWidth > 0) return decode();
    img.addEventListener('load', decode, { once: true });
    img.addEventListener('error', done, { once: true });
    window.setTimeout(done, timeout);
  });
}
