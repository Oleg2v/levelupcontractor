/**
 * Website leads: every form sends its request through sendLead() to /api/lead, where the
 * worker keeps a copy and creates the lead in Level Up's Zoho CRM (deploy/worker/40-lead.js).
 * It resolves true only when the server took the lead, so a thank-you never shows for a
 * request that did not arrive; on false the form keeps what was typed and says to call.
 */
import { company } from '../data/site';

export interface Lead {
  /** Which form sent it, e.g. "Contact band" (shown in the CRM record). */
  form: string;
  name?: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  email?: string;
  zip?: string;
  /** Project types, comma separated. */
  project?: string;
  message?: string;
  /** A design summary, one fact per line (the ADU studio). */
  design?: string;
  /** A link that reopens the design. */
  link?: string;
  /** 'yes' when they ticked the SMS consent box. */
  sms_consent?: string;
}

/** What a form says when a request could not be sent. */
export const LEAD_FAILED = `We couldn’t send your request. Please try again, or call us at ${company.phone}.`;

const TIMEOUT_MS = 15000;

/** Sends an ADU design request (the studio's and the "Design your ADU" section's lead form): the
 *  contact fields as typed, the design as a summary and a link that reopens it. */
export function sendDesignLead(form: string, d: Record<string, unknown>): Promise<boolean> {
  const text = (k: string) => (d[k] == null ? '' : String(d[k]));
  return sendLead({
    form,
    name: text('name'),
    phone: text('phone'),
    email: text('email'),
    zip: text('zip'),
    project: text('project_type'),
    message: text('message'),
    design: text('design_summary'),
    link: text('design_link'),
    sms_consent: text('sms_consent'),
  });
}

export async function sendLead(lead: Lead): Promise<boolean> {
  const abort = new AbortController();
  const timer = window.setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const res = await fetch('/api/lead', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...lead, page: location.pathname }),
      signal: abort.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}
