'use strict';

// The mail catcher's web inbox, in the browser, the way a person checks the mail of a test: the list of emails and
// its unread count, the search, an email opened with its views (HTML, Text, Headers, Raw…) and its attachments, and
// "Delete all". The inbox is a single-page app that receives new mail live; each step waits for the list (or its
// "No messages" line) or for the opened email's header table, never for a fixed time.

const { When, Then } = require('@cucumber/cucumber');
const {
  friendly, isTimeout, gotoUrl, waitBudget, clickLocator, fillLocator,
} = require('webship-js/tests/step-definitions/webship');
const h = require('./mailpit-helpers');

// The rows of the list: their data-testid (from release 1.32), else the links to an email the list is made of.
const ROW = '[data-testid="message-row"], a.message[href*="/view/"]';
const EMPTY_TEXT = /No messages in your mailbox|No results/i;

/** How long an inbox step waits for the inbox: the longer of the mail wait and webship-js's waitBudget(world, 'page'). */
function timeout(world) {
  return Math.max(h.waitFor(world), waitBudget(world, 'page'));
}

/** How long a step gives the inbox to show something it should not: webship-js's waitBudget(world, 'lookup'). */
function glance(world) {
  return waitBudget(world, 'lookup');
}

/** Waits until the inbox shows its list: rows, or the line that says there are none. */
async function listReady(world) {
  const page = world.page;
  try {
    await page.waitForFunction(({ row, empty }) => {
      if (document.querySelector(row)) return true;
      return new RegExp(empty, 'i').test(document.body ? document.body.innerText : '');
    }, { row: ROW, empty: EMPTY_TEXT.source }, { timeout: timeout(world) });
  } catch (err) {
    throw friendly({ message: 'The inbox did not show its list of emails.', cause: err, hint: `The browser is at ${page.url()}; is it the mail catcher (${h.mailUrl(world)})?` });
  }
}

/** The rows of the list now shown: subject, sender, recipients line, unread. */
async function rows(world) {
  return world.page.locator(ROW).evaluateAll((els) => els.map((a) => ({
    id: a.id || (a.getAttribute('href') || '').split('/view/')[1] || '',
    subject: ((a.querySelector('[data-testid="message-subject"]') || a.querySelector('.subject') || {}).textContent || '').trim(),
    text: a.innerText.replace(/\s+/g, ' ').trim(),
    unread: a.classList.contains('unread') || (!a.classList.contains('read') && /\bunread\b/i.test(a.className)),
  })));
}

/** Waits until the opened email shows its header table (the Subject row). */
async function emailReady(world) {
  try {
    await world.page.getByRole('rowheader', { name: 'Subject', exact: true }).first().waitFor({ state: 'visible', timeout: timeout(world) });
  } catch (err) {
    throw friendly({ message: 'The email did not open in the inbox.', cause: err, hint: `The browser is at ${world.page.url()}.` });
  }
}

/**
 * Opens the mail catcher's web inbox in the browser (worldParameters.mail.url) and waits for its list.
 *
 * Example #1: Given I am on the inbox
 * Example #2: When I go to the inbox
 * Example #3: And we go to the inbox
 * Example #4: Given we are on the inbox
 * Example #5: When I go to the inbox
 */
When(/^(?:(?:I am|we are) on|(?:I|we) go to) the inbox$/, async function () {
  const url = `${h.mailUrl(this)}/`;
  try {
    await gotoUrl(this.page, url);
  } catch (err) {
    throw friendly({ message: 'The inbox did not open.', cause: err, hint: `Set worldParameters.mail.url (or MAIL_URL) to the mail catcher; now ${url}.` });
  }
  await listReady(this);
});

/**
 * Searches the inbox, as a person types in its search box: words, or the catcher's search terms (to:, from:,
 * subject:, has:attachment, is:unread).
 *
 * Example #1: When I search the inbox for "to:editor@example.com"
 * Example #2: When I search the inbox for "Reset your password"
 * Example #3: And we search the inbox for "has:attachment"
 * Example #4: When I search the inbox for "subject:report"
 * Example #5: When I search the inbox for "is:unread"
 */
When(/^(?:I|we) search the inbox for "([^"]*)"$/, async function (query) {
  // The box is labelled "Search mailbox" (from release 1.32) or "Search", and always shows that placeholder.
  const box = this.page.getByPlaceholder('Search mailbox').filter({ visible: true });
  try {
    await box.first().waitFor({ state: 'visible', timeout: glance(this) });
  } catch (err) {
    if (!isTimeout(err)) throw err;
    throw friendly({ message: 'There is no search box on the page.', hint: `The browser is at ${this.page.url()}: go to the inbox first.` });
  }
  await fillLocator(this.page, box.first(), query, 'Search mailbox');
  await box.first().press('Enter');
  try {
    await this.page.waitForURL(/\/search\?/, { timeout: timeout(this) });
  } catch (err) {
    // An inbox that searches without changing its address shows the results in place: the list is read next.
    if (!isTimeout(err)) throw err;
  }
  await listReady(this);
});

/**
 * The inbox lists an email with these words in its subject, or does not (it waits for a new one to show up, since the
 * list receives new mail live).
 *
 * Example #1: Then the inbox should list the email "Reset your password"
 * Example #2: Then the inbox should not list the email "Your login code"
 * Example #3: And the inbox should list the email "Your report"
 * Example #4: Then the inbox should list the email "Confirm your address"
 * Example #5: And the inbox should not list the email "Reset your password"
 */
Then(/^the inbox should( not)? list the email "([^"]*)"$/, async function (notCase, subject) {
  await listReady(this);
  const want = !notCase;
  await h.eventually(this, () => rows(this), (list) => list.some((r) => h.holds(r.subject || r.text, subject)) === want, (list) => ({
    message: `The inbox ${want ? 'does not list' : 'lists'} the email "${subject}".`,
    cause: `it lists ${h.listed((list || []).map((r) => r.subject || r.text))}`,
    hint: 'The list shows the subject of each email; a search narrows it.',
  }), want ? timeout(this) : glance(this));
});

/**
 * How many emails the list shows (the page of the list, up to its page size), and how many are unread (the inbox's
 * unread count).
 *
 * Example #1: Then the inbox should list 3 emails
 * Example #2: Then the inbox should list no emails
 * Example #3: And the inbox should list one email
 * Example #4: Then the inbox should show 2 unread emails
 * Example #5: And the inbox should show no unread emails
 */
Then(/^the inbox should (list|show) (\d+|no|one|two|three|four|five|six|seven|eight|nine|ten) (unread )?emails?$/, async function (verb, n, unread) {
  await listReady(this);
  const want = h.count(n);
  if (unread) {
    const read = async () => {
      // The badge of the Inbox button (a second copy sits in the menu of narrow screens); none when nothing is unread.
      const badges = this.page.locator('[data-testid="unread-badge"], [title="Unread messages"]').filter({ visible: true });
      // One read of what is there now (allInnerTexts does not wait for an element): it runs inside a wait.
      const texts = await badges.allInnerTexts();
      return texts.length ? Number(texts[0].replace(/\D/g, '')) || 0 : 0;
    };
    await h.eventually(this, read, (v) => v === want, (v) => ({ message: `The inbox shows ${v} unread emails, not ${want}.`, hint: 'Opening an email marks it read (in the inbox and through the API).' }), timeout(this));
    return;
  }
  await h.eventually(this, () => rows(this), (list) => list.length === want, (list) => ({
    message: `The inbox lists ${(list || []).length} emails, not ${want}.`,
    cause: `it lists ${h.listed((list || []).map((r) => r.subject || r.text))}`,
    hint: 'The list shows one page (50 emails by default); a search narrows it.',
  }), timeout(this));
});

/**
 * Opens in the inbox the newest listed email with these words in its subject, or the email a step opened through
 * the API ("the email"), and waits for its header table.
 *
 * Example #1: When I open the email "Reset your password" in the inbox
 * Example #2: When I open the email in the inbox
 * Example #3: And we open the email "Your report" in the inbox
 * Example #4: When I open the email "Confirm your address" in the inbox
 * Example #5: When we open the email in the inbox
 */
When(/^(?:I|we) open the email(?: "([^"]*)")? in the inbox$/, async function (subject) {
  if (!subject) {
    const mail = await h.current(this);
    await gotoUrl(this.page, `${h.mailUrl(this)}/view/${mail.id}`);
    await emailReady(this);
    return;
  }
  await listReady(this);
  const list = await h.eventually(this, () => rows(this), (l) => l.some((r) => h.holds(r.subject || r.text, subject)), (l) => ({
    message: `The inbox does not list the email "${subject}".`,
    cause: `it lists ${h.listed((l || []).map((r) => r.subject || r.text))}`,
    hint: 'Go to the inbox first, or search it.',
  }), timeout(this));
  const hit = list.find((r) => h.holds(r.subject || r.text, subject));
  await clickLocator(this.page, this.page.locator(ROW).filter({ hasText: hit.subject || subject }).first(), hit.subject || subject, { world: this, timeout: timeout(this) });
  await emailReady(this);
  if (hit.id) this.mailCurrent = hit.id;
});

/**
 * Shows a view of the opened email, by the name of its tab: HTML, HTML Source, Text, Headers, Raw, HTML Check, Link
 * Check.
 *
 * Example #1: When I switch to the "Text" view of the email
 * Example #2: When I switch to the "Headers" view of the email
 * Example #3: And we switch to the "HTML Source" view of the email
 * Example #4: When I switch to the "Raw" view of the email
 * Example #5: When I switch to the "HTML" view of the email
 */
When(/^(?:I|we) switch to the "([^"]*)" view of the email$/, async function (name) {
  await emailReady(this);
  const tabs = this.page.getByRole('tab').filter({ visible: true });
  const names = (await tabs.allInnerTexts()).map((t) => h.clean(t));
  const index = names.findIndex((t) => h.same(t.replace(/\s*\d+%?$/, ''), name));
  if (index < 0) {
    throw friendly({ message: `The email has no "${name}" view.`, cause: `its views: ${h.listed(names)}`, hint: 'A plain-text email has no HTML views; an email without HTML shows no HTML Check.' });
  }
  const tab = tabs.nth(index);
  await clickLocator(this.page, tab, names[index], { world: this, timeout: timeout(this) });
  try {
    await tab.and(this.page.locator('[aria-selected="true"]')).waitFor({ state: 'attached', timeout: timeout(this) });
  } catch (err) {
    if (!isTimeout(err)) throw err;
    throw friendly({ message: `The "${name}" view of the email did not open.`, hint: 'A view opens when its tab is clicked; is a dialog over the tabs?' });
  }
});

/** The words of the view now shown: the active tab panel, with the words of the HTML preview frame inside it. */
async function viewText(world) {
  return world.page.evaluate(() => {
    const panel = [...document.querySelectorAll('[role="tabpanel"].active, .tab-pane.active.show')].find((p) => p.offsetParent !== null && p.id !== 'ui-tab-pane');
    if (!panel) return '';
    let text = panel.innerText;
    for (const frame of panel.querySelectorAll('iframe')) {
      try {
        text += `\n${frame.contentDocument.body.innerText}`;
      } catch { /* another origin */ }
    }
    return text;
  });
}

/**
 * The view now shown of the opened email (the HTML preview, the text, the headers…) shows some words, or does not.
 *
 * Example #1: Then the email view should show "Reset my password"
 * Example #2: Then the email view should show "X-Webship-Demo"
 * Example #3: And the email view should not show "Unsubscribe"
 * Example #4: Then the email view should show "The link works for one hour."
 * Example #5: And the email view should show "Content-Type: multipart/alternative"
 */
Then(/^the email view should( not)? show "([^"]*)"$/, async function (notCase, words) {
  await emailReady(this);
  const want = !notCase;
  await h.eventually(this, () => viewText(this), (t) => h.holds(t, words) === want, (t) => ({
    message: `The view of the email ${want ? 'does not show' : 'shows'} "${words}".`,
    cause: `it shows "${h.excerpt(t || '', 300)}"`,
    hint: 'Switch to the view that holds the words: HTML, Text, Headers or Raw.',
  }), want ? timeout(this) : glance(this));
});

/**
 * The header table of the opened email: a line (From, To, Cc, Reply-To, Subject…) shows some words.
 *
 * Example #1: Then the "Subject" of the opened email should show "Reset your password"
 * Example #2: Then the "To" of the opened email should show "editor@example.com"
 * Example #3: And the "Reply-To" of the opened email should show "reports@example.org"
 * Example #4: Then the "From" of the opened email should show "Webship Mail Demo"
 * Example #5: And the "Cc" of the opened email should show "copy@example.org"
 */
Then(/^the "([^"]*)" of the opened email should show "([^"]*)"$/, async function (line, words) {
  await emailReady(this);
  const cells = await this.page.evaluate(() => [...document.querySelectorAll('table tr')].map((tr) => {
    const th = tr.querySelector('th');
    const td = tr.querySelector('td');
    return th && td ? [th.innerText.trim(), td.innerText.replace(/\s+/g, ' ').trim()] : null;
  }).filter(Boolean));
  const row = cells.find(([k]) => h.same(k, line));
  if (!row) {
    throw friendly({ message: `The opened email has no "${line}" line.`, cause: `its lines: ${h.listed(cells.map(([k]) => k))}`, hint: 'An email without a Cc or Reply-To has no such line.' });
  }
  if (!h.holds(row[1], words)) {
    throw friendly({ message: `The "${line}" of the opened email does not show "${words}".`, cause: `it shows "${row[1]}"`, hint: 'Addresses are shown as Name <address>.' });
  }
});

/**
 * The opened email lists a file it carries (the "Attachments" list of the inbox), or does not.
 *
 * Example #1: Then the opened email should list the attachment "notes.txt"
 * Example #2: Then the opened email should list the attachment "report.pdf"
 * Example #3: And the opened email should not list the attachment "report.pdf"
 * Example #4: Then the opened email should list the attachment "notes.txt"
 * Example #5: And the opened email should not list the attachment "invoice.pdf"
 */
Then(/^the opened email should( not)? list the attachment "([^"]*)"$/, async function (notCase, file) {
  await emailReady(this);
  const files = await this.page.locator('a[href*="/part/"]').evaluateAll((els) => els.map((a) => a.innerText.replace(/\s+/g, ' ').trim()));
  const ok = files.some((t) => t.split(' ').some((w) => w.toLowerCase() === file.toLowerCase()) || h.holds(t, file));
  if (ok === Boolean(notCase)) {
    throw friendly({ message: `The opened email ${notCase ? 'lists' : 'does not list'} the attachment "${file}".`, cause: `it lists ${h.listed(files)}`, hint: 'The files are listed under the email, below its HTML view.' });
  }
});

/**
 * Deletes every email in the inbox, as a person does: "Delete all", then "Delete" in the dialog that asks; then waits
 * for the empty list.
 *
 * Example #1: When I delete all emails in the inbox
 * Example #2: And we delete all emails in the inbox
 * Example #3: When I delete all emails in the inbox
 * Example #4: When we delete all emails in the inbox
 * Example #5: And I delete all emails in the inbox
 */
When(/^(?:I|we) delete all emails in the inbox$/, async function () {
  await listReady(this);
  const page = this.page;
  const button = page.getByRole('button', { name: 'Delete all' }).filter({ visible: true });
  try {
    await button.first().waitFor({ state: 'visible', timeout: glance(this) });
  } catch (err) {
    if (!isTimeout(err)) throw err;
    throw friendly({ message: 'There is no "Delete all" button on the page.', hint: 'The inbox shows it when it holds mail; go to the inbox first.' });
  }
  await clickLocator(page, button.first(), 'Delete all', { world: this });
  // The dialog that asks, unless the inbox's settings skip confirmations: then the list empties at once. Whichever
  // shows first tells which.
  const dialog = page.getByRole('dialog').filter({ visible: true });
  const empty = page.getByText(EMPTY_TEXT).filter({ visible: true });
  try {
    await dialog.first().or(empty.first()).first().waitFor({ state: 'visible', timeout: timeout(this) });
  } catch (err) {
    if (!isTimeout(err)) throw err;
    throw friendly({ message: 'Nothing happened after "Delete all": no dialog asked, and the inbox is not empty.', hint: 'Is the "Delete all" button covered?' });
  }
  if (await dialog.count()) {
    await clickLocator(page, dialog.first().getByRole('button', { name: 'Delete', exact: true }), 'Delete', { world: this });
  }
  try {
    await empty.first().waitFor({ state: 'visible', timeout: timeout(this) });
  } catch (err) {
    if (!isTimeout(err)) throw err;
    throw friendly({ message: 'The inbox is not empty after "Delete all".', cause: err, hint: 'Is mail still arriving?' });
  }
  this.mailCurrent = null;
});
