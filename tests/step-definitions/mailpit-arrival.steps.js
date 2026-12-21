'use strict';

// The mail that arrives in the local mail catcher, read through its API: emptying the inbox, waiting for an email to
// an address, counting what arrived, and opening the newest one so the next steps can read it. An address is an
// address or the handle of an account of the users registry (its email); only the mail that arrived after the
// scenario started counts.

const { Given, When, Then } = require('@cucumber/cucumber');
const { friendly, waitOut } = require('webship-js/tests/step-definitions/webship');
const h = require('./mailpit-helpers');

/**
 * Deletes every email the mail catcher holds, through its API, and checks it is empty.
 *
 * Example #1: Given the inbox is empty
 * Example #2: When I empty the inbox
 * Example #3: And we empty the inbox
 * Example #4: Given the inbox is empty
 * Example #5: When I empty the inbox
 */
Given(/^(?:the inbox is empty|(?:I|we) empty the inbox)$/, async function () {
  await h.api(this, '/api/v1/messages', { method: 'DELETE' });
  const left = await h.mailbox(this);
  if (left.length) {
    throw friendly({ message: `The inbox still holds ${left.length} emails after it was emptied.`, cause: h.listed(left.map(h.described)), hint: 'Is another run sending mail to the same catcher at the same time?' });
  }
  this.mailCurrent = null;
});

/**
 * An email to an address (in its To or Cc) arrives during the scenario, optionally with words in its subject:
 * the step waits for it (worldParameters.mail.wait seconds, 15 by default).
 *
 * Example #1: Then an email to "visitor@example.org" should arrive
 * Example #2: Then an email to "editor@example.com" with the subject "Reset your password" should arrive
 * Example #3: And an email to "editor" with the subject "Reset" should arrive
 * Example #4: Then an email to "copy@example.org" with the subject "Your report" should arrive
 * Example #5: Then an email to "visitor@example.org" with the subject "Confirm your address" should arrive
 */
Then(/^an email to "([^"]*)"(?: with the subject "([^"]*)")? should arrive$/, async function (who, subject) {
  const to = h.address(this, who);
  await h.newestFor(this, to, subject);
});

/**
 * No email to an address (with words in its subject, when given) arrives during the scenario: the step gives the
 * site a few seconds (worldParameters.mail.quiet, 3 by default) to send one, then looks.
 *
 * Example #1: Then no email to "nobody@example.org" should arrive
 * Example #2: Then no email to "visitor@example.org" with the subject "Reset your password" should arrive
 * Example #3: And no email to "editor" with the subject "Confirm" should arrive
 * Example #4: Then no email to "unknown@example.org" should arrive
 * Example #5: Then no email to "administrator@example.com" should arrive
 */
Then(/^no email to "([^"]*)"(?: with the subject "([^"]*)")? should arrive$/, async function (who, subject) {
  const to = h.address(this, who);
  // The one wall-clock wait of the pack (rule 1.8 of the steps standard): nothing can say that a mail will never come,
  // so the step gives the site its configured quiet time (worldParameters.mail.quiet) before it looks.
  await waitOut(this, h.quietFor(this), 'the quiet time for mail');
  const v = await h.mailFor(this, to, subject);
  if (v.hits.length) {
    throw friendly({
      message: `An email to ${to}${subject ? ` with the subject "${subject}"` : ''} arrived during the scenario.`,
      cause: `it arrived: ${h.listed(v.hits.map(h.described))}`,
      hint: 'A refused form, or an address without an account, should send no mail.',
    });
  }
});

/**
 * How many emails to an address arrived during the scenario (waited for until there are that many, then checked
 * that there are no more).
 *
 * Example #1: Then 2 emails to "visitor@example.org" should have arrived
 * Example #2: Then one email to "editor@example.com" should have arrived
 * Example #3: And three emails to "visitor@example.org" should have arrived
 * Example #4: Then no emails to "nobody@example.org" should have arrived
 * Example #5: Then 1 email to "editor" should have arrived
 */
Then(/^(\d+|no|one|two|three|four|five|six|seven|eight|nine|ten) emails? to "([^"]*)" should have arrived$/, async function (n, who) {
  const want = h.count(n);
  const to = h.address(this, who);
  let v;
  if (want > 0) {
    v = await h.eventually(this, () => h.mailFor(this, to), (x) => x.hits.length >= want, (x) => ({
      message: `${x ? x.hits.length : 0} of the ${want} emails to ${to} arrived in ${h.waitFor(this) / 1000} seconds.`,
      cause: `the mail of the scenario: ${x ? h.listed(x.all.map(h.described)) : '(the catcher did not answer)'}`,
      hint: 'Only mail that arrived after the scenario started counts.',
    }), h.waitFor(this));
  } else {
    // The rule-1.8 wait: the configured quiet time (worldParameters.mail.quiet) before it counts no mail.
    await waitOut(this, h.quietFor(this), 'the quiet time for mail');
  }
  v = await h.mailFor(this, to);
  if (v.hits.length !== want) {
    throw friendly({ message: `${v.hits.length} emails to ${to} arrived during the scenario, not ${want}.`, cause: h.listed(v.hits.map(h.described)), hint: 'Does the site send the mail twice, or to more than one address?' });
  }
});

/**
 * Opens the newest email to an address (with words in its subject, when given) that arrived during the scenario,
 * waiting for it: the steps about "the email" read it next.
 *
 * Example #1: When I open the newest email to "visitor@example.org"
 * Example #2: When I open the newest email to "editor@example.com" with the subject "Reset your password"
 * Example #3: And I open the newest email to "editor"
 * Example #4: When we open the newest email to "copy@example.org" with the subject "report"
 * Example #5: When I open the newest email to "visitor@example.org" with the subject "Your login code"
 */
When(/^(?:I|we) open the newest email to "([^"]*)"(?: with the subject "([^"]*)")?$/, async function (who, subject) {
  const to = h.address(this, who);
  const mail = await h.newestFor(this, to, subject);
  this.mailCurrent = mail.id;
  await h.message(this, mail.id);
});
