'use strict';

// Shared helpers of the mail steps. Not a step file: it registers no step definitions and no hooks.
//
// The mail is read in the local mail catcher (Mailpit), through its API (/api/v1/...) and in its web inbox:
//
//   - the catcher's address: worldParameters.mail.url, worldParameters.mailUrl (the key other packs read too), the
//     MAIL_URL variable, or port 8026 of the site (where a DDEV project serves it);
//   - "the email" of a scenario is the one a step opened (`I open the newest email to "..."`); the steps about it read
//     its full message from the API once and keep it;
//   - only the mail that came after the scenario started counts, so mail of earlier runs never answers a step
//     (worldParameters.mail.since: 'scenario' (default) or 'any').

const webship = require('webship-js/tests/step-definitions/webship');

const { friendly, waitBudget } = webship;

// ---------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------

/** White space collapsed, typographic dashes and quotes made plain, trimmed. */
function clean(text) {
  return String(text === null || text === undefined ? '' : text)
    .replace(/[‒-―−]/g, '-')
    .replace(/[“”„‟]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[  ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Whether a text holds another, letter case, white space, dashes and quotes aside. */
function holds(text, part) {
  return clean(text).toLowerCase().includes(clean(part).toLowerCase());
}

/** The same text for a person: letter case, white space, dashes and quotes aside. */
function same(a, b) {
  return clean(a).toLowerCase() === clean(b).toLowerCase();
}

/** A list for a failure message: "a", "b" and "c", or (none). */
function listed(list) {
  const all = (list || []).map((i) => `"${clean(i)}"`);
  if (!all.length) return '(none)';
  return all.length > 12 ? `${all.slice(0, 12).join(', ')} and ${all.length - 12} more` : all.join(', ');
}

/** A short excerpt of a long text, for a failure message. */
function excerpt(text, size = 300) {
  const t = clean(text);
  return t.length > size ? `${t.slice(0, size)}…` : t;
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };

/** The words a person reads in an HTML body: no tags, no style or script, entities decoded. */
function htmlText(html) {
  return clean(String(html || '')
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(p|div|h\d|li|tr|td|th|table)>/gi, ' \n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+\d*);/gi, (m, e) => {
      if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
      return ENTITIES[e.toLowerCase()] !== undefined ? ENTITIES[e.toLowerCase()] : m;
    }));
}

/** "one" … "ten", "no" or digits, as a number. */
function count(word) {
  const words = { no: 0, none: 0, one: 1, an: 1, a: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  const w = String(word).toLowerCase();
  return words[w] !== undefined ? words[w] : Number(w);
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

function settings(world) {
  return (world.parameters && world.parameters.mail) || {};
}

/** The origin of the site under test (scheme, host and port). */
function siteRoot(world) {
  const launch = world.launchUrl || (world.parameters && world.parameters.launchUrl) || '';
  try {
    return new URL(launch).origin;
  } catch {
    return String(launch).replace(/\/+$/, '');
  }
}

/** The address of the mail catcher, without a slash at the end. */
function mailUrl(world) {
  const own = settings(world).url || (world.parameters && world.parameters.mailUrl) || process.env.MAIL_URL;
  return String(own || `${siteRoot(world)}:8026`).replace(/\/+$/, '');
}

/**
 * How long a step waits for mail to arrive, in milliseconds: worldParameters.mail.wait or MAIL_WAIT (seconds), else
 * webship-js's waitBudget(world, 'page') (WEBSHIP_WAIT_PAGE, worldParameters.timeouts.page, 30 s by default).
 */
function waitFor(world) {
  const seconds = Number(settings(world).wait || process.env.MAIL_WAIT);
  return seconds > 0 ? seconds * 1000 : waitBudget(world, 'page');
}

/**
 * How long "no email … should arrive" gives the site before it looks, in milliseconds: worldParameters.mail.quiet or
 * MAIL_QUIET (seconds), else webship-js's waitBudget(world, 'lookup') (5 s by default).
 */
function quietFor(world) {
  const seconds = Number(settings(world).quiet || process.env.MAIL_QUIET);
  return seconds > 0 ? seconds * 1000 : waitBudget(world, 'lookup');
}

/** An address written in a step: an address, or the handle of an account of the users registry. */
function address(world, text) {
  if (/@/.test(text)) return text.trim();
  const users = (world.parameters && world.parameters.users) || {};
  const entry = users[text];
  if (entry && entry.email) return entry.email;
  throw friendly({
    message: `"${text}" is not an address, nor an account of the users registry with an email.`,
    hint: `Write an address (visitor@example.org) or a handle of worldParameters.users that has an email. Known handles: ${Object.keys(users).join(', ') || '(none)'}.`,
  });
}

// ---------------------------------------------------------------------------
// The API of the mail catcher
// ---------------------------------------------------------------------------

/** A request to the catcher's API: the parsed JSON (or the raw body with `raw`), and the status. */
async function api(world, route, { method = 'GET', raw = false, data } = {}) {
  const url = `${mailUrl(world)}${route}`;
  let response;
  try {
    response = await world.context.request.fetch(url, { method, data, failOnStatusCode: false, timeout: waitBudget(world, 'page') });
  } catch (err) {
    throw friendly({
      message: 'The mail catcher did not answer.',
      cause: err,
      hint: `Set worldParameters.mail.url (or MAIL_URL) to the address of the mail catcher (now ${mailUrl(world)}); a DDEV project serves it at port 8026 of the site.`,
    });
  }
  if (response.status() >= 400) {
    throw friendly({
      message: `The mail catcher answered ${response.status()} to ${method} ${route}.`,
      cause: excerpt(await response.text().catch(() => ''), 200),
      hint: `Is ${mailUrl(world)} the mail catcher? Its API answers at /api/v1/messages.`,
    });
  }
  if (raw) return { status: response.status(), body: await response.body(), type: response.headers()['content-type'] || '' };
  const text = await response.text();
  if (method !== 'GET' && !/^\s*[[{]/.test(text)) return { ok: true, text };
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    throw friendly({ message: `The mail catcher did not answer ${route} with JSON.`, cause: excerpt(text, 200), hint: `Is ${mailUrl(world)} the mail catcher, not the site?` });
  }
}

const addressesOf = (list) => (list || []).map((a) => a.Address).filter(Boolean);

/** A message of a list, in the shape the steps read. */
function summary(m) {
  return {
    id: m.ID,
    subject: m.Subject || '',
    from: (m.From && m.From.Address) || '',
    fromName: (m.From && m.From.Name) || '',
    to: addressesOf(m.To),
    cc: addressesOf(m.Cc),
    bcc: addressesOf(m.Bcc),
    created: Date.parse(m.Created || m.Date || 0) || 0,
    read: Boolean(m.Read),
    attachments: Number(m.Attachments || 0),
  };
}

/** The mail the catcher holds, newest first (the first 500). */
async function mailbox(world) {
  const json = await api(world, '/api/v1/messages?limit=500');
  return (json.messages || []).map(summary);
}

/** Whether a mail is for an address: in its To, Cc or Bcc. */
const isFor = (mail, to) => [...mail.to, ...mail.cc, ...mail.bcc].some((a) => same(a, to));

/**
 * The mail that counts for the scenario: what arrived after it started. The catcher and the test run share the
 * machine's clock (a container shares its host's); worldParameters.mail.slack (seconds, 0 by default) allows for a
 * catcher on another machine whose clock is behind.
 */
async function scenarioMail(world) {
  const all = await mailbox(world);
  if (settings(world).since === 'any') return all;
  const since = (world.mailScenarioStartedAt || 0) - Number(settings(world).slack || 0) * 1000;
  return all.filter((m) => m.created >= since);
}

/** The scenario's mail for an address (and with words in its subject), newest first. */
async function mailFor(world, to, subject) {
  const all = await scenarioMail(world);
  return { all, hits: all.filter((m) => (!to || isFor(m, to)) && (!subject || holds(m.subject, subject))) };
}

const described = (m) => `${m.subject} (to ${[...m.to, ...m.cc].join(', ') || 'nobody'})`;

/**
 * Read something again and again until `ok` holds for it, or `timeout` is spent (ms; waitFor(world) by default), with
 * webship-js's `eventually`; then fail with the message `fail` builds from the last reading, in the step's own words,
 * or with the read's own error when nothing could be read at all. A read must not wait for an element: it runs inside
 * the wait.
 */
async function eventually(world, read, ok, fail, timeout) {
  let value;
  let error;
  const reading = async () => {
    try {
      value = await read();
      error = undefined;
    } catch (err) {
      value = undefined;
      error = err;
    }
    return value;
  };
  try {
    return await webship.eventually(world, reading, (v) => v !== undefined && ok(v), { timeout: timeout || waitFor(world) });
  } catch (missed) {
    // webship-js's eventually throws only when the wait ran out: the step says why, in its own words.
    if (error && value === undefined) throw error;
    throw friendly(await fail(value));
  }
}

/** The newest mail of the scenario for an address (and subject), waited for. */
async function newestFor(world, to, subject) {
  const found = await eventually(
    world,
    () => mailFor(world, to, subject),
    (v) => v.hits.length > 0,
    (v) => ({
      message: `No email to ${to}${subject ? ` with the subject "${subject}"` : ''} arrived in ${waitFor(world) / 1000} seconds.`,
      cause: `the mail of the scenario: ${v ? listed(v.all.map(described)) : '(the catcher did not answer)'}`,
      hint: 'Only mail that arrived after the scenario started counts. Check the address the site sends to, and that the site sends its mail to this catcher.',
    }),
    waitFor(world),
  );
  return found.hits[0];
}

/** The full message of a mail: its texts, addresses, headers and attachments (read once per scenario). */
async function message(world, id) {
  world.mailMessages = world.mailMessages || new Map();
  if (world.mailMessages.has(id)) return world.mailMessages.get(id);
  const m = await api(world, `/api/v1/message/${encodeURIComponent(id)}`);
  const full = {
    ...summary(m),
    replyTo: addressesOf(m.ReplyTo),
    replyToNames: (m.ReplyTo || []).map((a) => a.Name).filter(Boolean),
    text: m.Text || '',
    html: m.HTML || '',
    attachments: (m.Attachments || []).map((a) => ({ name: a.FileName || '', type: a.ContentType || '', size: a.Size || 0, part: a.PartID, sha256: (a.Checksums && a.Checksums.SHA256) || '' })),
    inline: (m.Inline || []).map((a) => ({ name: a.FileName || '', type: a.ContentType || '', part: a.PartID })),
  };
  world.mailMessages.set(id, full);
  return full;
}

/** The email a step of the scenario opened, read in full. */
async function current(world) {
  if (!world.mailCurrent) {
    throw friendly({
      message: 'No email is open in this scenario.',
      hint: 'Open one first: When I open the newest email to "visitor@example.org".',
    });
  }
  return message(world, world.mailCurrent);
}

/** The words of a mail a person reads: its text part, or the words of its HTML part when it has no text part. */
function body(mail) {
  return mail.text ? clean(mail.text) : htmlText(mail.html);
}

/** The headers of a mail, by lower-case name (each a list of values). */
async function headers(world, id) {
  const json = await api(world, `/api/v1/message/${encodeURIComponent(id)}/headers`);
  const out = {};
  for (const [k, v] of Object.entries(json || {})) out[k.toLowerCase()] = [].concat(v);
  return out;
}

// ---------------------------------------------------------------------------
// Links and codes
// ---------------------------------------------------------------------------

/** The links of a mail: the anchors of its HTML part (with their words) and the web addresses of its text part. */
function links(mail) {
  const out = [];
  const seen = new Set();
  const add = (href, label) => {
    const url = String(href || '').replace(/&amp;/g, '&').trim();
    if (!/^https?:\/\//i.test(url)) return;
    out.push({ url, label: clean(label) });
    seen.add(url);
  };
  for (const m of String(mail.html || '').matchAll(/<a\b[^>]*\bhref\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi)) add(m[2], htmlText(m[3]));
  for (const m of String(mail.text || '').matchAll(/https?:\/\/[^\s<>"')\]]+/gi)) {
    const url = m[0].replace(/[.,;:!?]+$/, '');
    if (!seen.has(url)) add(url, '');
  }
  return out;
}

/** Whether a link answers a written target: its whole address, or a part of it (a path such as "/reset-password"). */
function linkMatches(link, target) {
  return link.url === target || link.url.includes(target);
}

/** The codes of a mail: numbers of the given length (4 to 8 digits when none is given) standing alone in its words. */
function codes(mail, digits) {
  const len = digits ? `{${digits}}` : '{4,8}';
  const re = new RegExp(`(?<![\\d.,:/-])\\d${len}(?![\\d.,:/-]\\d)`, 'g');
  return [...body(mail).matchAll(re)].map((m) => m[0]);
}

module.exports = {
  clean,
  holds,
  same,
  listed,
  excerpt,
  htmlText,
  count,
  settings,
  siteRoot,
  mailUrl,
  waitFor,
  quietFor,
  address,
  api,
  mailbox,
  scenarioMail,
  mailFor,
  described,
  eventually,
  newestFor,
  message,
  current,
  body,
  headers,
  links,
  linkMatches,
  codes,
};
