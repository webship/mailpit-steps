'use strict';

// The links and codes of the email a step opened: the half of a sign-up, password reset or login-by-code recipe that
// happens in the mail. A link is found by the words a person reads on it (the HTML part) or by its address (all of it
// or a part, such as a path); following it opens its address in the browser, as a click in a mail program does. A
// code is a number standing alone in the email's words.

const { When, Then } = require('@cucumber/cucumber');
const {
  friendly, gotoUrl, waitBudget, fillLocator,
} = require('webship-js/tests/step-definitions/webship');
const { getLastResponse } = require('webship-js/tests/step-definitions/response.steps');
const h = require('./mailpit-helpers');

const linkList = (all) => h.listed(all.map((l) => (l.label ? `${l.label} → ${l.url}` : l.url)));

/** The link of the email a step names: by its words ("Reset my password") or its address ("/reset-password"). */
async function findLink(world, how, target) {
  const mail = await h.current(world);
  const all = h.links(mail);
  let hit;
  if (how === 'first') hit = all[0];
  else if (how === 'to') hit = all.find((l) => h.linkMatches(l, target));
  else hit = all.find((l) => h.same(l.label, target)) || all.find((l) => l.label && h.holds(l.label, target));
  if (!hit) {
    throw friendly({
      message: how === 'first' ? 'The email has no link.' : how === 'to' ? `The email has no link to "${target}".` : `The email has no link "${target}".`,
      cause: `its links: ${linkList(all)}`,
      hint: how === 'to' ? 'A link to an address matches the whole address or a part of it (a path such as "/reset-password").' : 'A link is named by the words a person reads on it in the HTML part; a plain-text email has only addresses: follow the link to "<a part of its address>".',
    });
  }
  return hit;
}

/**
 * The email has a link: by the words a person reads on it, or to an address (the whole address or a part of it).
 *
 * Example #1: Then the email should have a link "Reset my password"
 * Example #2: Then the email should have a link to "/reset-password?token="
 * Example #3: And the email should not have a link to "/unsubscribe"
 * Example #4: Then the email should have a link to "/confirm"
 * Example #5: And the email should not have a link "Unsubscribe"
 */
Then(/^the email should( not)? have a link (to )?"([^"]*)"$/, async function (notCase, to, target) {
  const mail = await h.current(this);
  const all = h.links(mail);
  const ok = to ? all.some((l) => h.linkMatches(l, target)) : all.some((l) => l.label && h.holds(l.label, target));
  if (ok === Boolean(notCase)) {
    throw friendly({ message: `The email ${notCase ? 'has' : 'does not have'} a link ${to ? 'to ' : ''}"${target}".`, cause: `its links: ${linkList(all)}`, hint: 'Links are read from the HTML part (with their words) and the text part (addresses).' });
  }
});

/**
 * Opens a link of the email in the browser: by its words, to an address (or part of it), or the first one. The page
 * it leads to is then the current page, for the webship-js steps.
 *
 * Example #1: When I follow the link "Reset my password" in the email
 * Example #2: When I follow the link to "/confirm?token=" in the email
 * Example #3: And I follow the first link in the email
 * Example #4: When we follow the link "Confirm my address" in the email
 * Example #5: When I follow the link to "/reset-password" in the email
 */
When(/^(?:I|we) follow (?:the link (to )?"([^"]*)"|the (first) link) in the email$/, async function (to, target, first) {
  const link = await findLink(this, first ? 'first' : to ? 'to' : 'label', target);
  let response;
  try {
    await gotoUrl(this.page, link.url);
    await this.smartSettle();
    response = await getLastResponse(this);
  } catch (err) {
    throw friendly({ message: `The link ${link.label ? `"${link.label}" ` : ''}of the email did not open.`, cause: err, hint: `It leads to ${link.url}: is the site the mail links to running at that address?` });
  }
  this.mailFollowed = { url: link.url, status: response ? response.status : 0 };
});

/**
 * Every link of the email answers (a status below 400), checked from the test run, so the links to the local site
 * count too. Pictures and style sheets are not links.
 *
 * Example #1: Then every link in the email should work
 * Example #2: And every link in the email should work
 * Example #3: Then every link in the email should work
 * Example #4: And every link in the email should work
 * Example #5: Then every link in the email should work
 */
Then(/^every link in the email should work$/, async function () {
  const mail = await h.current(this);
  const all = h.links(mail);
  const broken = [];
  for (const link of [...new Map(all.map((l) => [l.url, l])).values()]) {
    try {
      const r = await this.context.request.get(link.url, { failOnStatusCode: false, timeout: waitBudget(this, 'page'), maxRedirects: 5 });
      if (r.status() >= 400) broken.push(`${link.url} (${r.status()})`);
    } catch (err) {
      broken.push(`${link.url} (${String(err.message || err).split('\n')[0]})`);
    }
  }
  if (broken.length) {
    throw friendly({ message: `${broken.length} of the ${all.length} links of the email do not work.`, cause: h.listed(broken), hint: 'A link the site writes into a mail must use the address the site answers at (its base URL setting).' });
  }
});

/**
 * The email holds a code: a number of that many digits standing alone in its words (4 to 8 digits when no length is
 * given). The step keeps it for the next steps.
 *
 * Example #1: Then the email should contain a 6-digit code
 * Example #2: Then the email should contain a code
 * Example #3: And the email should contain a 6-digit code
 * Example #4: Then the email should contain a 4-digit code
 * Example #5: And the email should contain a code
 */
Then(/^the email should contain an? (?:(\d+)-digit )?code$/, async function (digits) {
  const mail = await h.current(this);
  const found = h.codes(mail, digits);
  if (!found.length) {
    throw friendly({ message: `The email has no ${digits ? `${digits}-digit ` : ''}code.`, cause: `it reads "${h.excerpt(h.body(mail), 300)}"`, hint: 'A code is a number standing alone (not part of a date, an address or a longer number).' });
  }
  this.mailCode = found[0];
});

/**
 * Types the code of the email (a number of 4 to 8 digits, or of that many digits) into a field found by its label,
 * name, id or placeholder.
 *
 * Example #1: When I fill in "Code" with the code from the email
 * Example #2: When I fill in "Code" with the 6-digit code from the email
 * Example #3: And we fill in "code" with the code from the email
 * Example #4: When I fill in "Verification code" with the code from the email
 * Example #5: When I fill in "Code" with the 6-digit code from the email
 */
When(/^(?:I|we) fill in "([^"]*)" with the (?:(\d+)-digit )?code from the email$/, async function (field, digits) {
  const mail = await h.current(this);
  const found = h.codes(mail, digits);
  if (!found.length) {
    throw friendly({ message: `The email has no ${digits ? `${digits}-digit ` : ''}code to type.`, cause: `it reads "${h.excerpt(h.body(mail), 300)}"`, hint: 'Open the email that carries the code first.' });
  }
  const page = this.page;
  const css = (v) => v.replace(/["\\]/g, '\\$&');
  const candidates = [
    page.getByLabel(field, { exact: true }),
    page.getByLabel(field),
    page.locator(`[name="${css(field)}"], [id="${css(field)}"]`),
    page.getByPlaceholder(field),
  ];
  for (const c of candidates) {
    const visible = c.filter({ visible: true });
    // The page is open and settled (the step before opened it): what it holds now is what a person sees.
    if ((await visible.count()) > 0) {
      await fillLocator(page, visible.first(), found[0], field);
      this.mailCode = found[0];
      return;
    }
  }
  throw friendly({ message: `There is no field "${field}" on the page to type the code into.`, hint: `The browser is at ${page.url()}; a field is found by its label, name, id or placeholder.` });
});
