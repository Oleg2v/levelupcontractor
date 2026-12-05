// ===== 40-lead.js =====
// Website leads: POST /api/lead. Every form on the site (the contact band, /contact-us/, the ADU
// studio and the homepage configurator) sends here. A lead is kept twice, so it is never lost:
// a copy in D1 first, then a new record in Ray's Zoho CRM (Leads, Lead Source "Website").
// The answer is ok when either copy was made; the form shows its thank-you only then.
//
// Secrets on the Pages project (never in the repo):
//   ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET, ZOHO_REFRESH_TOKEN  (scope ZohoCRM.modules.leads.CREATE)
//   ZOHO_ACCOUNTS (optional, default https://accounts.zoho.com)
//   ZOHO_API      (optional, default https://www.zohoapis.com)

const LEAD_MAX_BODY = 24576;
const LEAD_HITS = 6; // per address per window
const LEAD_WINDOW = 10 * 60e3;
const LEAD_TEXT = { name: 120, phone: 40, email: 160, zip: 10, form: 60, page: 300, project: 300, message: 4000, design: 4000, link: 1000, sms_consent: 10 };

let leadReady = false;
async function leadInit(env) {
  if (leadReady) return;
  await env.DB.batch([
    env.DB.prepare(
      'CREATE TABLE IF NOT EXISTS leads (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, form TEXT, page TEXT, name TEXT, phone TEXT, email TEXT, zip TEXT, payload TEXT NOT NULL, zoho_id TEXT, zoho_error TEXT)'
    ),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_leads_created ON leads(created_at)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS lead_hits (who TEXT NOT NULL, at INTEGER NOT NULL)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_lead_hits ON lead_hits(who, at)'),
  ]);
  leadReady = true;
}

/** The fields a form may send, trimmed and capped. Unknown keys are dropped. */
function leadFields(b) {
  const name = clean(b.name, LEAD_TEXT.name);
  const first = clean(b.first_name, LEAD_TEXT.name);
  const last = clean(b.last_name, LEAD_TEXT.name);
  return {
    first: first || name.split(/\s+/)[0] || '',
    last: last || (first ? '' : name.split(/\s+/).slice(1).join(' ')),
    phone: clean(b.phone, LEAD_TEXT.phone),
    email: clean(b.email, LEAD_TEXT.email),
    zip: clean(b.zip, LEAD_TEXT.zip),
    form: clean(b.form, LEAD_TEXT.form),
    page: clean(b.page, LEAD_TEXT.page),
    project: clean(b.project, LEAD_TEXT.project),
    message: clean(b.message, LEAD_TEXT.message),
    design: clean(b.design, LEAD_TEXT.design),
    link: clean(b.link, LEAD_TEXT.link),
    sms: clean(b.sms_consent, LEAD_TEXT.sms_consent) === 'yes',
  };
}

/** Why a lead cannot be taken, or '' when it can. */
function leadProblem(f) {
  if (!f.first && !f.last) return 'Please enter your name.';
  const digits = f.phone.replace(/\D/g, '');
  if (!digits && !f.email) return 'Please enter a phone number or an email.';
  if (digits && (digits.length < 10 || digits.length > 15)) return 'Please check the phone number.';
  if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) return 'Please check the email.';
  return '';
}

/** Everything the CRM record's Description carries: the message, then the facts, one per line. */
function leadDescription(f) {
  const facts = [];
  if (f.project) facts.push('Project: ' + f.project);
  if (f.zip) facts.push('ZIP: ' + f.zip);
  if (f.sms) facts.push('SMS consent: yes');
  const blocks = [f.message, facts.join('\n'), f.design, f.link ? 'Design link: ' + f.link : ''];
  blocks.push('Form: ' + (f.form || 'website') + (f.page ? ' (' + f.page + ')' : ''));
  return blocks.filter(Boolean).join('\n\n');
}

/** The Zoho Leads record. Last Name is required there, so a one-word name goes into it. */
function zohoRecord(f, minimal) {
  const r = { Last_Name: f.last || f.first, Lead_Source: 'Website', Description: leadDescription(f) };
  if (f.last && f.first) r.First_Name = f.first;
  if (f.phone) r.Phone = f.phone;
  if (f.email) r.Email = f.email;
  if (f.zip && !minimal) r.Zip_Code = f.zip;
  return r;
}

let zohoToken = '';
let zohoTokenExp = 0;
async function zohoAccess(env, fresh) {
  if (!fresh && zohoToken && Date.now() < zohoTokenExp) return zohoToken;
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    client_id: env.ZOHO_CLIENT_ID,
    client_secret: env.ZOHO_CLIENT_SECRET,
    refresh_token: env.ZOHO_REFRESH_TOKEN,
  });
  const res = await fetch((env.ZOHO_ACCOUNTS || 'https://accounts.zoho.com') + '/oauth/v2/token', { method: 'POST', body: body });
  const j = parse(await res.text());
  if (!j.access_token) throw new Error('zoho token: ' + (j.error || res.status));
  zohoToken = j.access_token;
  zohoTokenExp = Date.now() + Math.max(60, (+j.expires_in || 3600) - 300) * 1000;
  return zohoToken;
}

async function zohoPost(env, record) {
  const token = await zohoAccess(env, false);
  const send = function (t) {
    return fetch((env.ZOHO_API || 'https://www.zohoapis.com') + '/crm/v8/Leads', {
      method: 'POST',
      headers: { authorization: 'Zoho-oauthtoken ' + t, 'content-type': 'application/json' },
      body: JSON.stringify({ data: [record] }),
    });
  };
  let res = await send(token);
  if (res.status === 401) res = await send(await zohoAccess(env, true));
  const j = parse(await res.text());
  const row = j.data && j.data[0];
  if (row && row.status === 'success' && row.details && row.details.id) return { id: String(row.details.id) };
  return { error: ((row && row.code) || j.code || 'HTTP ' + res.status) + (row && row.details && row.details.api_name ? ' ' + row.details.api_name : '') };
}

/** Sends the lead to Zoho. A field Zoho refuses (say, an odd ZIP) is not worth losing the lead
 *  over: the record is sent again with only the core fields, the rest stays in Description. */
async function zohoLead(env, f) {
  if (!env.ZOHO_CLIENT_ID || !env.ZOHO_CLIENT_SECRET || !env.ZOHO_REFRESH_TOKEN) return { error: 'not configured' };
  try {
    const first = await zohoPost(env, zohoRecord(f, false));
    if (first.id || !/INVALID_DATA/.test(first.error)) return first;
    return await zohoPost(env, zohoRecord(f, true));
  } catch (err) {
    return { error: String((err && err.message) || err).slice(0, 200) };
  }
}

async function leadApi(req, env) {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, { allow: 'POST' });
  // only this site's own pages send leads
  const origin = req.headers.get('origin');
  if (origin && origin !== new URL(req.url).origin) return json({ error: 'Forbidden' }, 403);
  if (+(req.headers.get('content-length') || 0) > LEAD_MAX_BODY) return json({ error: 'Request too large' }, 413);
  const raw = await req.text();
  if (raw.length > LEAD_MAX_BODY) return json({ error: 'Request too large' }, 413);
  const b = parse(raw);
  // a field people never see: only a bot fills it in (answered as if taken)
  if (clean(b.website, 200)) return json({ ok: true });
  const f = leadFields(b);
  const problem = leadProblem(f);
  if (problem) return json({ error: problem }, 400);

  await leadInit(env);
  const now = Date.now();
  const who = hex(await sha256(enc.encode('lead|' + (req.headers.get('cf-connecting-ip') || 'unknown')))).slice(0, 32);
  const hits = await env.DB.prepare('SELECT COUNT(*) AS n FROM lead_hits WHERE who = ? AND at > ?').bind(who, now - LEAD_WINDOW).first();
  if (hits && hits.n >= LEAD_HITS) return json({ error: 'Too many requests. Please call us instead.' }, 429);

  const id = hex(randomBytes(12));
  let stored = false;
  try {
    await env.DB.batch([
      env.DB.prepare('INSERT INTO lead_hits (who, at) VALUES (?, ?)').bind(who, now),
      env.DB.prepare('DELETE FROM lead_hits WHERE at < ?').bind(now - DAY),
      env.DB.prepare('INSERT INTO leads (id, created_at, form, page, name, phone, email, zip, payload) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(
        id, isoNow(), f.form, f.page, (f.first + ' ' + f.last).trim(), f.phone, f.email, f.zip, JSON.stringify(f)
      ),
    ]);
    stored = true;
  } catch (err) {
    console.error('lead store', err && err.stack ? err.stack : err);
  }

  const z = await zohoLead(env, f);
  if (z.error) console.error('lead zoho', z.error);
  if (stored) {
    await env.DB.prepare('UPDATE leads SET zoho_id = ?, zoho_error = ? WHERE id = ?').bind(z.id || null, z.error || null, id).run().catch(function () {});
  }
  if (!stored && !z.id) return json({ error: 'Could not send. Please call us.' }, 502);
  return json({ ok: true });
}
