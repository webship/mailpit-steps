#!/usr/bin/env node
'use strict';

// The mail demo of the pack: a small web app that sends the mail of the usual recipes to a local mail catcher over
// SMTP, so the steps have real mail to read. It is the pack's own code (no dependencies, Node.js 24 or later):
//
//   /sign-up          a name and an address; mails "Confirm your address" (text and HTML) with a link to /confirm
//   /forgot-password  an address; mails "Reset your password" (text and HTML) with a link to /reset-password, only
//                     to an address of the accounts file
//   /login-code       an address; mails "Your login code" (plain text only) with a six-digit code for /login-code/verify
//   /report           an address and the files; mails "Your report" with the files attached, a copy, a Reply-To and
//                     a header of its own
//
// It keeps nothing: the links and codes carry an HMAC of what they are for, valid for an hour (links) or ten minutes
// (codes). The accounts are a JSON file of { "<handle>": { "email": "...", "name": "..." } } that the build writes.
//
// Settings (environment): PORT (8080), HOST (0.0.0.0), APP_URL (the address the links in the mail use; default
// http://127.0.0.1:<PORT>), SMTP_HOST (127.0.0.1), SMTP_PORT (1025), ACCOUNTS_FILE (site/accounts.json),
// MAIL_FROM ("Webship Mail Demo <noreply@example.org>"), SECRET (a random one per start when unset).

const http = require('node:http');
const net = require('node:net');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '0.0.0.0';
const APP_URL = (process.env.APP_URL || `http://127.0.0.1:${PORT}`).replace(/\/+$/, '');
const SMTP_HOST = process.env.SMTP_HOST || '127.0.0.1';
const SMTP_PORT = Number(process.env.SMTP_PORT || 1025);
const ACCOUNTS_FILE = process.env.ACCOUNTS_FILE || path.join(__dirname, 'accounts.json');
const MAIL_FROM = process.env.MAIL_FROM || 'Webship Mail Demo <noreply@example.org>';
const SECRET = process.env.SECRET || crypto.randomBytes(24).toString('hex');
const FILES = path.join(__dirname, 'files');

// ---------------------------------------------------------------- tokens

const sign = (data) => crypto.createHmac('sha256', SECRET).update(data).digest('base64url');

function token(kind, email, ttlSeconds) {
  const until = Math.floor(Date.now() / 1000) + ttlSeconds;
  const body = Buffer.from(JSON.stringify({ k: kind, e: email, u: until })).toString('base64url');
  return `${body}.${sign(body)}`;
}

function readToken(kind, value) {
  const [body, mac] = String(value || '').split('.');
  if (!body || !mac) return null;
  const want = sign(body);
  if (want.length !== mac.length || !crypto.timingSafeEqual(Buffer.from(want), Buffer.from(mac))) return null;
  try {
    const t = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (t.k !== kind || t.u < Date.now() / 1000) return null;
    return t;
  } catch {
    return null;
  }
}

// A six-digit code for an address, from a ten-minute window: the current window's and the last one's are accepted.
function code(email, windowOffset = 0) {
  const w = Math.floor(Date.now() / 600000) - windowOffset;
  const n = crypto.createHmac('sha256', SECRET).update(`code:${email.toLowerCase()}:${w}`).digest().readUInt32BE(0);
  return String(n % 1000000).padStart(6, '0');
}

// ---------------------------------------------------------------- accounts

function accounts() {
  try {
    return JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
  } catch {
    return {};
  }
}

const accountOf = (email) => Object.values(accounts()).find((a) => a && String(a.email).toLowerCase() === email.toLowerCase());

// ---------------------------------------------------------------- mail

const crlf = (s) => s.replace(/\r?\n/g, '\r\n');
const b64lines = (buf) => buf.toString('base64').replace(/.{1,76}/g, '$&\r\n');
const encodeWord = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s).toString('base64')}?=`);
const addrOnly = (a) => (String(a).match(/<([^>]+)>/) || [null, String(a)])[1].trim();
const boundary = () => `=_webship_${crypto.randomBytes(8).toString('hex')}`;

function textPart(text, type = 'text/plain') {
  return `Content-Type: ${type}; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64lines(Buffer.from(crlf(text)))}`;
}

// A mail as RFC 5322 text: { to: [], cc: [], subject, text, html, attachments: [{ name, type, data }], headers: {} }.
function compose(m) {
  const head = [
    `From: ${MAIL_FROM}`,
    `To: ${m.to.join(', ')}`,
    ...(m.cc && m.cc.length ? [`Cc: ${m.cc.join(', ')}`] : []),
    ...(m.replyTo ? [`Reply-To: ${m.replyTo}`] : []),
    `Subject: ${encodeWord(m.subject)}`,
    `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${crypto.randomUUID()}@example.org>`,
    'MIME-Version: 1.0',
    ...Object.entries(m.headers || {}).map(([k, v]) => `${k}: ${v}`),
  ];
  let body;
  if (m.html) {
    const alt = boundary();
    body = `Content-Type: multipart/alternative; boundary="${alt}"\r\n\r\n`
      + `--${alt}\r\n${textPart(m.text)}--${alt}\r\n${textPart(m.html, 'text/html')}--${alt}--\r\n`;
  } else {
    body = textPart(m.text);
  }
  if (m.attachments && m.attachments.length) {
    const mixed = boundary();
    let parts = `--${mixed}\r\n${body}`;
    for (const a of m.attachments) {
      parts += `--${mixed}\r\nContent-Type: ${a.type}; name="${a.name}"\r\nContent-Disposition: attachment; filename="${a.name}"\r\n`
        + `Content-Transfer-Encoding: base64\r\n\r\n${b64lines(a.data)}`;
    }
    body = `Content-Type: multipart/mixed; boundary="${mixed}"\r\n\r\n${parts}--${mixed}--\r\n`;
  }
  // The body's own Content-Type line belongs to the head.
  const split = body.indexOf('\r\n\r\n');
  return `${head.join('\r\n')}\r\n${body.slice(0, split)}\r\n\r\n${body.slice(split + 4)}`;
}

// Sends a mail over SMTP (no authentication, no TLS: a local mail catcher).
function send(m) {
  const data = compose(m).replace(/^\./gm, '..');
  const rcpt = [...m.to, ...(m.cc || []), ...(m.bcc || [])].map(addrOnly);
  const script = [`EHLO webship-mail-demo`, `MAIL FROM:<${addrOnly(MAIL_FROM)}>`, ...rcpt.map((r) => `RCPT TO:<${r}>`), 'DATA', `${data}\r\n.`, 'QUIT'];
  return new Promise((resolve, reject) => {
    const socket = net.connect(SMTP_PORT, SMTP_HOST);
    let buffer = '';
    let step = -1;
    socket.setTimeout(10000, () => socket.destroy(new Error(`The mail server at ${SMTP_HOST}:${SMTP_PORT} did not answer.`)));
    socket.on('error', reject);
    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      // Wait for the last line of a reply ("250 ok", not "250-...").
      const lines = buffer.split('\r\n').filter(Boolean);
      const last = lines[lines.length - 1] || '';
      if (!/^\d{3} /.test(last) || !buffer.endsWith('\r\n')) return;
      buffer = '';
      if (!/^[23]/.test(last)) {
        socket.destroy();
        reject(new Error(`The mail server refused "${(script[step] || 'the greeting').slice(0, 40)}": ${last}`));
        return;
      }
      step += 1;
      if (step < script.length) socket.write(`${script[step]}\r\n`);
      else socket.end();
    });
    socket.on('end', resolve);
  });
}

// ---------------------------------------------------------------- pages

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function page(title, main, status = 200) {
  return {
    status,
    body: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)} | Webship Mail Demo</title>
<style>body{font-family:system-ui,sans-serif;max-width:40rem;margin:2rem auto;padding:0 1rem;line-height:1.5}label{display:block;margin-top:1rem}input{font:inherit;padding:.3rem;width:100%;box-sizing:border-box}fieldset{margin-top:1rem}fieldset label{display:inline;margin:0 1rem 0 .3rem}fieldset input{width:auto}button{font:inherit;margin-top:1rem;padding:.4rem 1rem}[role=alert]{color:#a00}[role=status]{color:#060}nav a{margin-right:1rem}</style>
</head>
<body>
<header><nav aria-label="Main"><a href="/">Home</a><a href="/sign-up">Sign up</a><a href="/forgot-password">Forgot password</a><a href="/login-code">Log in with a code</a><a href="/report">Send a report</a></nav></header>
<main>
<h1>${esc(title)}</h1>
${main}
</main>
</body>
</html>
`,
  };
}

const errors = (list) => (list.length ? `<div role="alert"><p>Please check the form:</p><ul>${list.map((e) => `<li>${esc(e)}</li>`).join('')}</ul></div>` : '');
const field = (label, name, value = '', type = 'text') => `<label for="${name}">${esc(label)}</label><input id="${name}" name="${name}" type="${type}" value="${esc(value)}">`;

function home() {
  return page('Webship Mail Demo', `<p>Each page sends a mail to the local mail catcher.</p>
<ul>
<li><a href="/sign-up">Sign up</a>: a mail with a link to confirm the address.</li>
<li><a href="/forgot-password">Forgot password</a>: a mail with a link to set a new password.</li>
<li><a href="/login-code">Log in with a code</a>: a plain-text mail with a six-digit code.</li>
<li><a href="/report">Send a report</a>: a mail with files attached.</li>
</ul>`);
}

function signUpForm(v = {}, errs = []) {
  return page('Sign up', `${errors(errs)}<form method="post" novalidate action="/sign-up">${field('Name', 'name', v.name)}${field('Email address', 'email', v.email, 'email')}<button type="submit">Create my account</button></form>`, errs.length ? 422 : 200);
}

async function signUp(v) {
  const errs = [];
  if (!v.name) errs.push('Name is required.');
  if (!v.email) errs.push('Email address is required.');
  else if (!EMAIL.test(v.email)) errs.push('Email address is not valid.');
  if (errs.length) return signUpForm(v, errs);
  const link = `${APP_URL}/confirm?token=${token('confirm', v.email, 3600)}`;
  await send({
    to: [`${v.name} <${v.email}>`],
    subject: 'Confirm your address',
    text: `Hello ${v.name},\n\nThank you for signing up. Confirm your address with this link:\n\n${link}\n\nThe link works for one hour.\n\nWebship Mail Demo\n`,
    html: `<!DOCTYPE html><html><body><p>Hello ${esc(v.name)},</p><p>Thank you for signing up. Confirm your address with the button below.</p><p><a href="${esc(link)}" style="background:#1565c0;color:#fff;padding:8px 16px;text-decoration:none">Confirm my address</a></p><p>The link works for one hour.</p><p>Webship Mail Demo · <a href="${APP_URL}/">Home</a></p></body></html>`,
    headers: { 'X-Webship-Demo': 'sign-up' },
  });
  return page('Check your inbox', `<p role="status">We sent a link to ${esc(v.email)}. Open it to confirm your address.</p>`);
}

function confirm(q) {
  const t = readToken('confirm', q.token);
  if (!t) return page('Link not valid', '<p role="alert">This link is not valid or has expired.</p>', 400);
  return page('Address confirmed', `<p role="status">Your address ${esc(t.e)} is confirmed.</p>`);
}

function forgotForm(v = {}, errs = []) {
  return page('Forgot password', `${errors(errs)}<form method="post" novalidate action="/forgot-password">${field('Email address', 'email', v.email, 'email')}<button type="submit">Send me a link</button></form>`, errs.length ? 422 : 200);
}

async function forgot(v) {
  const errs = [];
  if (!v.email) errs.push('Email address is required.');
  else if (!EMAIL.test(v.email)) errs.push('Email address is not valid.');
  if (errs.length) return forgotForm(v, errs);
  const account = accountOf(v.email);
  if (account) {
    const link = `${APP_URL}/reset-password?token=${token('reset', account.email, 3600)}`;
    const name = account.name || account.email;
    await send({
      to: [`${name} <${account.email}>`],
      subject: 'Reset your password',
      text: `Hello ${name},\n\nSomeone asked to reset the password of your account. To choose a new password, open this link:\n\n${link}\n\nIf it was not you, ignore this mail.\n\nWebship Mail Demo\n`,
      html: `<!DOCTYPE html><html><body><p>Hello ${esc(name)},</p><p>Someone asked to reset the password of your account.</p><p><a href="${esc(link)}">Reset my password</a></p><p>If it was not you, ignore this mail.</p><p>Webship Mail Demo · <a href="${APP_URL}/">Home</a></p></body></html>`,
      headers: { 'X-Webship-Demo': 'password-reset' },
    });
  }
  // The same answer either way: the page never says which addresses have an account.
  return page('Check your inbox', '<p role="status">If an account uses this address, we sent it a link to reset the password.</p>');
}

function resetForm(q, errs = []) {
  const t = readToken('reset', q.token);
  if (!t) return page('Link not valid', '<p role="alert">This link is not valid or has expired.</p>', 400);
  return page('Choose a new password', `${errors(errs)}<p>For ${esc(t.e)}.</p><form method="post" novalidate action="/reset-password"><input type="hidden" name="token" value="${esc(q.token)}">${field('New password', 'password', '', 'password')}${field('Confirm the new password', 'confirm', '', 'password')}<button type="submit">Change my password</button></form>`, errs.length ? 422 : 200);
}

function reset(v) {
  const t = readToken('reset', v.token);
  if (!t) return page('Link not valid', '<p role="alert">This link is not valid or has expired.</p>', 400);
  const errs = [];
  if (!v.password || v.password.length < 8) errs.push('The password needs at least 8 characters.');
  else if (v.password !== v.confirm) errs.push('The two passwords do not match.');
  if (errs.length) return resetForm(v, errs);
  return page('Password changed', `<p role="status">The password of ${esc(t.e)} has been changed.</p>`);
}

function codeForm(v = {}, errs = []) {
  return page('Log in with a code', `${errors(errs)}<form method="post" novalidate action="/login-code">${field('Email address', 'email', v.email, 'email')}<button type="submit">Send me a code</button></form>`, errs.length ? 422 : 200);
}

async function sendCode(v) {
  const errs = [];
  if (!v.email) errs.push('Email address is required.');
  else if (!EMAIL.test(v.email)) errs.push('Email address is not valid.');
  if (errs.length) return codeForm(v, errs);
  await send({
    to: [v.email],
    subject: 'Your login code',
    text: `Your login code is ${code(v.email)}.\n\nIt works for ten minutes. Enter it on the page that asked for it.\n\nWebship Mail Demo\n`,
    headers: { 'X-Webship-Demo': 'login-code' },
  });
  return verifyForm({ email: v.email }, [], 'We sent a code to this address.');
}

function verifyForm(v = {}, errs = [], note = '') {
  return page('Enter your code', `${note ? `<p role="status">${esc(note)}</p>` : ''}${errors(errs)}<form method="post" novalidate action="/login-code/verify"><input type="hidden" name="email" value="${esc(v.email || '')}">${field('Code', 'code', '', 'text')}<button type="submit">Log in</button></form>`, errs.length ? 422 : 200);
}

function verify(v) {
  const ok = v.email && v.code && [code(v.email), code(v.email, 1)].includes(String(v.code).trim());
  if (!ok) return verifyForm(v, ['The code is not right or has expired.']);
  return page('Logged in', `<p role="status">You are logged in as ${esc(v.email)}.</p>`);
}

function reportForm(v = {}, errs = []) {
  const box = (name, label) => `<input type="checkbox" id="${name}" name="${name}" value="1"${v[name] ? ' checked' : ''}><label for="${name}">${label}</label>`;
  return page('Send a report', `${errors(errs)}<form method="post" novalidate action="/report">${field('Email address', 'email', v.email, 'email')}${field('Copy to', 'cc', v.cc, 'email')}<fieldset><legend>Files</legend>${box('text', 'Notes (text)')}${box('pdf', 'Report (PDF)')}</fieldset><button type="submit">Send the report</button></form>`, errs.length ? 422 : 200);
}

async function report(v) {
  const errs = [];
  if (!v.email) errs.push('Email address is required.');
  else if (!EMAIL.test(v.email)) errs.push('Email address is not valid.');
  if (v.cc && !EMAIL.test(v.cc)) errs.push('Copy to is not a valid address.');
  if (errs.length) return reportForm(v, errs);
  const attachments = [];
  if (v.text) attachments.push({ name: 'notes.txt', type: 'text/plain', data: fs.readFileSync(path.join(FILES, 'notes.txt')) });
  if (v.pdf) attachments.push({ name: 'report.pdf', type: 'application/pdf', data: fs.readFileSync(path.join(FILES, 'report.pdf')) });
  const list = attachments.length ? attachments.map((a) => a.name).join(', ') : 'no files';
  await send({
    to: [v.email],
    cc: v.cc ? [v.cc] : [],
    replyTo: 'Webship Reports <reports@example.org>',
    subject: 'Your report',
    text: `Your report is ready.\n\nAttached: ${list}.\n\nAnswer this mail to reach the reports team.\n\nWebship Mail Demo\n`,
    html: `<!DOCTYPE html><html><body><h1>Your report is ready</h1><p>Attached: ${esc(list)}.</p><p>Answer this mail to reach the reports team, or read the <a href="${APP_URL}/report">report page</a>.</p></body></html>`,
    attachments,
    headers: { 'X-Webship-Demo': 'report' },
  });
  return page('Report sent', `<p role="status">We sent the report to ${esc(v.email)}.</p>`);
}

// ---------------------------------------------------------------- server

function readForm(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 1e5) req.destroy(); });
    req.on('end', () => resolve(Object.fromEntries(new URLSearchParams(data))));
  });
}

const routes = {
  'GET /': () => home(),
  'GET /sign-up': () => signUpForm(),
  'POST /sign-up': (q, f) => signUp(trimmed(f)),
  'GET /confirm': (q) => confirm(q),
  'GET /forgot-password': () => forgotForm(),
  'POST /forgot-password': (q, f) => forgot(trimmed(f)),
  'GET /reset-password': (q) => resetForm(q),
  'POST /reset-password': (q, f) => reset(f),
  'GET /login-code': () => codeForm(),
  'POST /login-code': (q, f) => sendCode(trimmed(f)),
  'POST /login-code/verify': (q, f) => verify(trimmed(f)),
  'GET /report': () => reportForm(),
  'POST /report': (q, f) => report(trimmed(f)),
  'GET /health': () => ({ status: 200, body: 'ok\n', type: 'text/plain' }),
};

function trimmed(f) {
  return Object.fromEntries(Object.entries(f).map(([k, v]) => [k, k === 'password' || k === 'confirm' ? v : v.trim()]));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const route = routes[`${req.method} ${url.pathname.replace(/(.)\/+$/, '$1')}`];
  let out;
  try {
    out = route
      ? await route(Object.fromEntries(url.searchParams), req.method === 'POST' ? await readForm(req) : {})
      : page('Page not found', '<p role="alert">There is no page at this address.</p>', 404);
  } catch (e) {
    console.error(e);
    out = page('The mail was not sent', `<p role="alert">The mail could not be sent: ${esc(e.message)}</p>`, 502);
  }
  res.writeHead(out.status, { 'Content-Type': `${out.type || 'text/html'}; charset=utf-8`, 'Cache-Control': 'no-store' });
  res.end(out.body);
});

server.listen(PORT, HOST, () => console.log(`Webship Mail Demo on ${APP_URL} (listening on ${HOST}:${PORT}), mail to ${SMTP_HOST}:${SMTP_PORT}`));
