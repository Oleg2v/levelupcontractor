/**
 * /contact-us/'s form (design spec 3.6, 8): validation, then the lead goes to /api/lead
 * (scripts/lead.ts; the worker files it in Zoho CRM). The markup ships a plain button
 * (type="button", action="#contact"); this module turns it into the submit button and cancels
 * the page's own submit before anything else.
 *
 * Required: first and last name (as their Zoho form marks them) and a phone number or an email
 * address; a phone given must have 10 digits, an email given must look like one. Errors are tied
 * to their field (aria-describedby + aria-invalid) and judged on leaving a field once something
 * was typed, or on submit; a fixed field clears at once. On submit the first problem gets focus.
 * The phone formats itself as the homepage band's does, through the band's own helpers
 * (closing/contact.ts, spec 2.1; the app already loads that module on every page). A valid
 * request: "Sending…" while it goes, then the band's thank-you with the step rail; focus moves to
 * its heading. If it could not be sent, the status line says so with the phone number and what
 * they typed stays. "Start over" brings the form back. Reduced motion: no transitions.
 */
import { formatPhone, isPhone, PHONE_MSG } from '../closing/contact';
import { sendLead, LEAD_FAILED } from '../../scripts/lead';

const MSG = {
  first: 'Please enter your first name.',
  last: 'Please enter your last name.',
  reach: 'Please enter a phone number or an email address.',
  email: 'Please enter a valid email address.',
  phone: PHONE_MSG,
} as const;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/;

export function init(root: HTMLElement) {
  if (root.dataset.csReady) return;
  const form = root.querySelector<HTMLFormElement>('[data-cs-form]');
  const done = root.querySelector<HTMLElement>('[data-cs-done]');
  if (!form || !done) return;
  root.dataset.csReady = '1';

  const input = (name: string) => form.elements.namedItem(name) as HTMLInputElement;
  const first = input('first_name');
  const last = input('last_name');
  const phone = input('phone');
  const email = input('email');
  const message = form.querySelector<HTMLTextAreaElement>('textarea');
  const submit = form.querySelector<HTMLButtonElement>('[data-cs-submit]');
  const submitLabel = form.querySelector<HTMLElement>('[data-cs-submit-label]');
  const fail = form.querySelector<HTMLElement>('[data-cs-fail]');
  const status = form.querySelector<HTMLElement>('[data-cs-status]');
  const fields = [first, last, phone, email];
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let attempted = false;
  let busy = false;

  // the markup's plain button becomes the submit button
  if (submit) submit.type = 'submit';

  /** What is wrong with each field now ('' = fine). */
  const check = (): Map<HTMLInputElement, string> => {
    const p = phone.value.trim();
    const m = email.value.trim();
    return new Map([
      [first, first.value.trim() ? '' : MSG.first],
      [last, last.value.trim() ? '' : MSG.last],
      [phone, !p && !m ? MSG.reach : p && !isPhone(p) ? MSG.phone : ''],
      [email, m && !EMAIL.test(m) ? MSG.email : ''],
    ]);
  };
  const show = (el: HTMLInputElement, msg: string) => {
    const err = document.getElementById(`${el.id}-err`);
    if (msg) el.setAttribute('aria-invalid', 'true');
    else el.removeAttribute('aria-invalid');
    if (err && err.textContent !== msg) err.textContent = msg;
  };

  fields.forEach((el) => {
    el.addEventListener('input', () => {
      if (el === phone) {
        // keep the caret where it is unless typing at the end
        const atEnd = el.selectionStart === el.value.length;
        const next = formatPhone(el.value);
        if (atEnd && next !== el.value && /\d/.test(el.value)) el.value = next;
      }
      // once an error shows (or after a submit), clear it as soon as it is fixed; phone and email
      // answer for each other
      const now = check();
      for (const f of el === phone || el === email ? [phone, email] : [el]) {
        if ((attempted || f.getAttribute('aria-invalid') === 'true') && !now.get(f)) show(f, '');
      }
    });
    el.addEventListener('blur', () => {
      if (el === phone && el.value) el.value = formatPhone(el.value);
      // judged on leaving it only if something was typed (or a submit was tried)
      if (!el.value.trim() && !attempted) return;
      const msg = check().get(el) ?? '';
      // (an empty phone is only wrong once the email is empty too: say so on submit)
      if (msg !== MSG.reach || attempted) show(el, msg);
    });
  });
  // the keyboard's "Next" key moves on instead of submitting a half-filled form
  fields.forEach((el, i) =>
    el.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing) return;
      e.preventDefault();
      (fields[i + 1] ?? message)?.focus();
    }),
  );

  // the project grows with its text (no scrollbar until its maximum height)
  message?.addEventListener('input', () => {
    message.style.height = 'auto';
    message.style.height = `${message.scrollHeight + 1}px`;
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault(); // (first of all: the page never reloads; the lead goes by fetch)
    if (busy) return;
    attempted = true;
    const problems = check();
    problems.forEach((msg, el) => show(el, msg));
    const bad = fields.find((el) => problems.get(el));
    if (bad) {
      bad.focus();
      return;
    }
    busy = true;
    if (fail) fail.hidden = true;
    if (submit) submit.style.minWidth = `${submit.offsetWidth}px`; // the label changes, the button doesn't
    submit?.classList.add('is-busy');
    if (submitLabel) submitLabel.textContent = 'Sending…';
    if (status) status.textContent = 'Sending…';
    const sent = await sendLead({
      form: 'Contact page',
      first_name: first.value,
      last_name: last.value,
      phone: phone.value,
      email: email.value,
      message: message?.value,
      sms_consent: form.querySelector<HTMLInputElement>('input[name="sms_consent"]')?.checked ? 'yes' : '',
    });
    if (!sent) {
      resetSubmit();
      if (status) status.textContent = LEAD_FAILED;
      if (fail) fail.hidden = false;
      return;
    }
    showDone();
  });

  /** The submit button back to its resting state. */
  const resetSubmit = () => {
    busy = false;
    submit?.classList.remove('is-busy');
    if (submit) submit.style.minWidth = '';
    if (submitLabel) submitLabel.textContent = 'Send request';
  };

  const showDone = () => {
    const name = first.value.trim().split(/\s+/)[0] || '';
    const firstEl = done.querySelector<HTMLElement>('[data-cs-first]');
    if (firstEl) firstEl.textContent = name ? `, ${name}` : '';
    form.hidden = true;
    done.hidden = false;
    // the next frames: the drawn check, the rail and the words come in
    requestAnimationFrame(() => requestAnimationFrame(() => done.classList.add('is-in')));
    done.querySelector<HTMLElement>('#cs-done-title')?.focus({ preventScroll: true });
    const top = root.getBoundingClientRect().top;
    if (top < 0) root.scrollIntoView({ block: 'start', behavior: reduce() ? 'auto' : 'smooth' });
    if (status) status.textContent = '';
    resetSubmit();
  };

  done.querySelector('[data-cs-again]')?.addEventListener('click', () => {
    form.reset();
    attempted = false;
    fields.forEach((el) => show(el, ''));
    if (message) message.style.height = '';
    done.classList.remove('is-in');
    done.hidden = true;
    form.hidden = false;
    first.focus({ preventScroll: true });
  });
}
