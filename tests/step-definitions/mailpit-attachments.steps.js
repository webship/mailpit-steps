'use strict';

// The files the email a step opened carries: their names, how many, their type, what a text file says, and whether a
// file is the same, byte for byte, as a file of the project (a fixture).

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Then } = require('@cucumber/cucumber');
const { friendly } = require('webship-js/tests/step-definitions/webship');
const h = require('./mailpit-helpers');

const names = (mail) => h.listed(mail.attachments.map((a) => `${a.name} (${a.type}, ${a.size} bytes)`));

/** An attachment of the email by its file name, or a failure that lists the ones it has. */
async function attachment(world, file) {
  const mail = await h.current(world);
  const hit = mail.attachments.find((a) => h.same(a.name, file));
  if (!hit) {
    throw friendly({ message: `The email does not carry the file "${file}".`, cause: mail.attachments.length ? `it carries ${names(mail)}` : 'it carries no file', hint: 'A file is named by its file name, as the mail program shows it.' });
  }
  return { mail, file: hit };
}

/**
 * The email carries a file of that name, or does not.
 *
 * Example #1: Then the email should have the attachment "notes.txt"
 * Example #2: Then the email should have the attachment "report.pdf"
 * Example #3: And the email should not have the attachment "report.pdf"
 * Example #4: Then the email should have the attachment "notes.txt"
 * Example #5: And the email should not have the attachment "invoice.pdf"
 */
Then(/^the email should( not)? have the attachment "([^"]*)"$/, async function (notCase, file) {
  const mail = await h.current(this);
  if (mail.attachments.some((a) => h.same(a.name, file)) === Boolean(notCase)) {
    throw friendly({ message: `The email ${notCase ? 'carries' : 'does not carry'} the file "${file}".`, cause: mail.attachments.length ? `it carries ${names(mail)}` : 'it carries no file', hint: 'A file is named by its file name, as the mail program shows it.' });
  }
});

/**
 * How many files the email carries (pictures inside the HTML are not attachments).
 *
 * Example #1: Then the email should have 2 attachments
 * Example #2: Then the email should have no attachments
 * Example #3: And the email should have one attachment
 * Example #4: Then the email should have 1 attachment
 * Example #5: And the email should have two attachments
 */
Then(/^the email should have (\d+|no|one|two|three|four|five|six|seven|eight|nine|ten) attachments?$/, async function (n) {
  const mail = await h.current(this);
  const want = h.count(n);
  if (mail.attachments.length !== want) {
    throw friendly({ message: `The email carries ${mail.attachments.length} files, not ${want}.`, cause: mail.attachments.length ? `it carries ${names(mail)}` : 'it carries no file', hint: 'Pictures shown inside the HTML part are inline parts, not attachments.' });
  }
});

/**
 * The type the email gives a file it carries (its Content-Type, without the parameters).
 *
 * Example #1: Then the attachment "report.pdf" should be of the type "application/pdf"
 * Example #2: Then the attachment "notes.txt" should be of the type "text/plain"
 * Example #3: And the attachment "report.pdf" should be of the type "application/pdf"
 * Example #4: Then the attachment "notes.txt" should be of the type "text/plain"
 * Example #5: And the attachment "report.pdf" should be of the type "application/pdf"
 */
Then(/^the attachment "([^"]*)" should be of the type "([^"]*)"$/, async function (file, type) {
  const { file: a } = await attachment(this, file);
  if (!h.same(a.type.split(';')[0], type)) {
    throw friendly({ message: `The attachment "${file}" is not of the type "${type}".`, cause: `its type is "${a.type}"`, hint: 'The type is the Content-Type the site gives the file in the mail.' });
  }
});

/**
 * What a text file the email carries says (read as UTF-8 text).
 *
 * Example #1: Then the attachment "notes.txt" should contain "Visits: 42"
 * Example #2: And the attachment "notes.txt" should not contain "Visits: 0"
 * Example #3: Then the attachment "notes.txt" should contain "Webship mail demo report"
 * Example #4: And the attachment "notes.txt" should contain "Sign-ups: 7"
 * Example #5: Then the attachment "notes.txt" should not contain "error"
 */
Then(/^the attachment "([^"]*)" should( not)? contain "([^"]*)"$/, async function (file, notCase, words) {
  const { mail, file: a } = await attachment(this, file);
  const part = await h.api(this, `/api/v1/message/${encodeURIComponent(mail.id)}/part/${encodeURIComponent(a.part)}`, { raw: true });
  const text = part.body.toString('utf8');
  if (h.holds(text, words) === Boolean(notCase)) {
    throw friendly({ message: `The attachment "${file}" ${notCase ? 'contains' : 'does not contain'} "${words}".`, cause: `it reads "${h.excerpt(text, 300)}"`, hint: 'The file is read as text; a PDF or a picture is compared with "should be the same as the file".' });
  }
});

/**
 * A file the email carries is the same, byte for byte, as a file of the project (a path from the project's folder, or
 * from tests/fixtures/; else the pack's own tests/fixtures/).
 *
 * Example #1: Then the attachment "report.pdf" should be the same as the file "site/files/report.pdf"
 * Example #2: Then the attachment "notes.txt" should be the same as the file "notes.txt"
 * Example #3: And the attachment "report.pdf" should be the same as the file "report.pdf"
 * Example #4: Then the attachment "notes.txt" should be the same as the file "site/files/notes.txt"
 * Example #5: And the attachment "report.pdf" should be the same as the file "tests/fixtures/report.pdf"
 */
Then(/^the attachment "([^"]*)" should be the same as the file "([^"]*)"$/, async function (file, local) {
  const { mail, file: a } = await attachment(this, file);
  // The project's file, else the one of this package's tests/fixtures/ (the files its features compare).
  const packFixtures = path.join(__dirname, '..', 'fixtures');
  const where = [path.resolve(local), path.resolve('tests', 'fixtures', local), path.join(packFixtures, path.basename(local))].find((p) => fs.existsSync(p));
  if (!where) {
    throw friendly({ message: `There is no file "${local}" to compare the attachment "${file}" with.`, hint: `Looked in ${process.cwd()}, its tests/fixtures/ folder and the pack's own tests/fixtures/.` });
  }
  const want = crypto.createHash('sha256').update(fs.readFileSync(where)).digest('hex');
  let got = a.sha256;
  if (!got) {
    const part = await h.api(this, `/api/v1/message/${encodeURIComponent(mail.id)}/part/${encodeURIComponent(a.part)}`, { raw: true });
    got = crypto.createHash('sha256').update(part.body).digest('hex');
  }
  if (got !== want) {
    throw friendly({ message: `The attachment "${file}" is not the same as the file "${local}".`, cause: `the attachment has ${a.size} bytes, the file ${fs.statSync(where).size}`, hint: 'The site may build the file anew for each mail (a date inside it): compare its words instead.' });
  }
});
