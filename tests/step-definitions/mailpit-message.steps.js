'use strict';

// The email a step opened (`I open the newest email to "..."`): its subject, who sent it and who it is for, its
// words, its HTML and text parts and its headers, read through the mail catcher's API.

const { Then } = require('@cucumber/cucumber');
const { friendly } = require('webship-js/tests/step-definitions/webship');
const h = require('./mailpit-helpers');

/**
 * The subject of the email is a text (letter case and white space aside), or holds some words.
 *
 * Example #1: Then the email subject should be "Reset your password"
 * Example #2: Then the email subject should contain "Confirm"
 * Example #3: And the email subject should not contain "Invoice"
 * Example #4: Then the email subject should be "Your report"
 * Example #5: And the email subject should not be "Your login code"
 */
Then(/^the email subject should( not)? (be|contain) "([^"]*)"$/, async function (notCase, how, words) {
  const mail = await h.current(this);
  const ok = how === 'be' ? h.same(mail.subject, words) : h.holds(mail.subject, words);
  if (ok === Boolean(notCase)) {
    throw friendly({
      message: `The email subject ${notCase ? '' : 'does not '}${how === 'be' ? 'read' : 'contain'} "${words}".`,
      cause: `the subject is "${mail.subject}"`,
      hint: 'The subject is the one the site wrote; check the mail template of the site.',
    });
  }
});

/**
 * Who sent the email: an address, or the sender's name.
 *
 * Example #1: Then the email should be from "noreply@example.org"
 * Example #2: Then the email should be from "Webship Mail Demo"
 * Example #3: And the email should not be from "visitor@example.org"
 * Example #4: Then the email should be from "noreply@example.org"
 * Example #5: And the email should be from "Webship Mail Demo"
 */
Then(/^the email should( not)? be from "([^"]*)"$/, async function (notCase, who) {
  const mail = await h.current(this);
  const ok = /@/.test(who) ? h.same(mail.from, who) : h.same(mail.fromName, who);
  if (ok === Boolean(notCase)) {
    throw friendly({ message: `The email is ${notCase ? '' : 'not '}from "${who}".`, cause: `it is from "${mail.fromName}" <${mail.from}>`, hint: 'The sender is the From of the mail the site sends (its site mail or "no-reply" setting).' });
  }
});

/**
 * Who the email is for: an address (or the handle of an account) in its To or its Cc. A blind copy is not in the mail
 * the catcher receives, so no step reads it.
 *
 * Example #1: Then the email should be sent to "visitor@example.org"
 * Example #2: Then the email should be copied to "copy@example.org"
 * Example #3: And the email should not be copied to "visitor@example.org"
 * Example #4: Then the email should be sent to "editor"
 * Example #5: And the email should not be sent to "copy@example.org"
 */
Then(/^the email should( not)? be (sent|copied) to "([^"]*)"$/, async function (notCase, how, who) {
  const mail = await h.current(this);
  const addr = h.address(this, who);
  const list = { sent: mail.to, copied: mail.cc }[how];
  const field = { sent: 'To', copied: 'Cc' }[how];
  if (list.some((a) => h.same(a, addr)) === Boolean(notCase)) {
    throw friendly({ message: `${addr} is ${notCase ? '' : 'not '}in the ${field} of the email.`, cause: `To: ${h.listed(mail.to)}; Cc: ${h.listed(mail.cc)}`, hint: 'The To and Cc are the headers of the mail the site wrote.' });
  }
});

/**
 * Where an answer to the email goes (its Reply-To): an address or a name.
 *
 * Example #1: Then the email should reply to "reports@example.org"
 * Example #2: Then the email should reply to "Webship Reports"
 * Example #3: And the email should reply to "reports@example.org"
 * Example #4: Then the email should reply to "reports@example.org"
 * Example #5: And the email should reply to "Webship Reports"
 */
Then(/^the email should reply to "([^"]*)"$/, async function (who) {
  const mail = await h.current(this);
  const ok = /@/.test(who) ? mail.replyTo.some((a) => h.same(a, who)) : mail.replyToNames.some((n) => h.same(n, who));
  if (!ok) {
    throw friendly({ message: `An answer to the email does not go to "${who}".`, cause: mail.replyTo.length ? `it goes to ${h.listed(mail.replyTo)}` : 'the email has no Reply-To: an answer goes to the sender', hint: 'The Reply-To is a header the site sets on the mail.' });
  }
});

/**
 * The words of the email hold some words: its body (the text part, or the words of the HTML part when it has no text
 * part), its text part only, or its HTML part only (the words a person reads in it, without the tags).
 *
 * Example #1: Then the email body should contain "Someone asked to reset the password"
 * Example #2: Then the email text should contain "The link works for one hour."
 * Example #3: And the email HTML should contain "Confirm my address"
 * Example #4: Then the email body should not contain "password"
 * Example #5: And the email HTML should not contain "{{ name }}"
 */
Then(/^the email (body|text|HTML) should( not)? contain "([^"]*)"$/, async function (part, notCase, words) {
  const mail = await h.current(this);
  const text = part === 'body' ? h.body(mail) : part === 'text' ? h.clean(mail.text) : h.htmlText(mail.html);
  if (part !== 'body' && !text && !notCase) {
    throw friendly({ message: `The email has no ${part} part.`, hint: part === 'HTML' ? 'It is a plain-text email.' : 'It is an HTML-only email: read its HTML instead.' });
  }
  if (h.holds(text, words) === Boolean(notCase)) {
    throw friendly({ message: `The email ${part} ${notCase ? 'contains' : 'does not contain'} "${words}".`, cause: `it reads "${h.excerpt(text, 400)}"`, hint: 'White space and letter case aside; the HTML is read without its tags.' });
  }
});

/**
 * The parts of the email: an HTML part with a text part beside it, an HTML part only, or plain text only.
 *
 * Example #1: Then the email should have an HTML part and a text part
 * Example #2: Then the email should be plain text only
 * Example #3: And the email should have an HTML part only
 * Example #4: Then the email should have an HTML part and a text part
 * Example #5: Then the email should be plain text only
 */
Then(/^the email should (have an HTML part and a text part|have an HTML part only|be plain text only)$/, async function (shape) {
  const mail = await h.current(this);
  const has = { html: Boolean(mail.html.trim()), text: Boolean(mail.text.trim()) };
  const ok = {
    'have an HTML part and a text part': has.html && has.text,
    'have an HTML part only': has.html && !has.text,
    'be plain text only': !has.html && has.text,
  }[shape];
  if (!ok) {
    const is = has.html && has.text ? 'an HTML part and a text part' : has.html ? 'an HTML part only' : has.text ? 'a text part only' : 'no body';
    throw friendly({ message: `The email does not ${shape}.`, cause: `it has ${is}`, hint: 'Many mail programs show only the text part: send both, the same words in each.' });
  }
});

/**
 * A header of the email has a value (the whole value, letter case aside), holds some words, or is there at all.
 *
 * Example #1: Then the email header "X-Webship-Demo" should be "password-reset"
 * Example #2: Then the email header "Content-Type" should contain "multipart/alternative"
 * Example #3: And the email should have the header "Message-Id"
 * Example #4: Then the email should not have the header "List-Unsubscribe"
 * Example #5: And the email header "MIME-Version" should be "1.0"
 */
Then(/^the email (?:header "([^"]*)" should (be|contain) "([^"]*)"|should( not)? have the header "([^"]*)")$/, async function (name, how, value, notCase, present) {
  const mail = await h.current(this);
  const all = await h.headers(this, mail.id);
  const key = String(name || present).toLowerCase();
  const values = all[key] || [];
  if (present) {
    if ((values.length > 0) === Boolean(notCase)) {
      throw friendly({ message: `The email ${notCase ? 'has' : 'does not have'} the header "${present}".`, cause: values.length ? `${present}: ${values.join(' | ')}` : `its headers: ${h.listed(Object.keys(all))}`, hint: 'Header names are read whatever their letter case.' });
    }
    return;
  }
  const ok = values.some((v) => (how === 'be' ? h.same(v, value) : h.holds(v, value)));
  if (!ok) {
    throw friendly({ message: `The email header "${name}" does not ${how === 'be' ? 'read' : 'contain'} "${value}".`, cause: values.length ? `${name}: ${values.join(' | ')}` : `the email has no "${name}" header; its headers: ${h.listed(Object.keys(all))}`, hint: 'The catcher shows the headers on the "Headers" view of the email.' });
  }
});
