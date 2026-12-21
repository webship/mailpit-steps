<p align="center"><img src="https://raw.githubusercontent.com/webship/mailpit-steps/2.0.x/assets/logo.svg" alt="Mailpit logo" width="96"></p>

# mailpit-steps

[![Test](https://github.com/webship/mailpit-steps/actions/workflows/test.yml/badge.svg)](https://github.com/webship/mailpit-steps/actions/workflows/test.yml)

<!-- links:start -->
**Links:** [npm](https://www.npmjs.com/package/@webship-js/mailpit-steps) · [GitHub](https://github.com/webship/mailpit-steps) · [Issues](https://github.com/webship/mailpit-steps/issues) · [Releases](https://github.com/webship/mailpit-steps/releases) · [Docs](https://webship.co/docs/webship-js/2.0.x/mailpit-step-definitions) · [Webship-js](https://webship.co/docs/webship-js/2.0.x)
<!-- links:end -->

Cucumber step definitions for the mail a site sends, read in the local mail catcher
[Mailpit](https://github.com/axllent/mailpit), with [webship-js](https://webship.co/docs/webship-js/2.0.x), a BDD
browser automation harness built on Playwright and Cucumber-js.

Mailpit runs in the web container of every DDEV project: the site's mail goes there, never out, and its inbox answers at
`https://<project>.ddev.site:8026`. This pack is the email half of the recipes every site has, whatever its platform:

- **the mail that arrives**: wait for the newest email to an address (or to an account of the users registry), with
  words in its subject, count what arrived, check that none did, empty the inbox;
- **the email itself**: its subject, sender, To and Cc, Reply-To, its words (the text part, the HTML part read as a
  person reads it), whether it has an HTML part, a text part or both, its headers;
- **its links and codes**: follow a link by the words on it or by its address (the confirm link of a sign-up, the reset
  link of a password reset), check that every link answers, type the one-time code it carries into the page that asks
  for it;
- **its files**: their names, how many, their type, the words of a text file, and whether a file is the same, byte for
  byte, as one of the project's;
- **the web inbox**, as a person checks it: the list and its unread count, the search, an email opened with its views
  (HTML, Text, Headers, Raw…), the files it lists, and "Delete all".

The pack goes **beside the step pack of the site's platform**: that pack fills in the sign-up or the reset form, this one
reads the mail it sent. No step phrase names the catcher, and none is shared with any other published pack, so it loads
with any of them in one profile. A scenario reads `When I open the newest email to "editor" with the subject "Reset your
password"` and `When I follow the link "Reset my password" in the email`.

The steps read the catcher's API (`/api/v1/...`) and its web inbox. Only the mail that arrived after a scenario started
counts, so the mail of an earlier scenario or run never answers a step, and a suite runs twice in a row on the same
inbox.

CI proves the pack on two lanes, on every push and pull request: a DDEV project on the runner with the mail catcher DDEV
ships (Node.js 24), and the latest release of the catcher's own image in a container (Node.js 26). Each lane runs the
whole suite twice, then the assertions that must fail. The mail comes from the pack's own mail demo (`site/server.js`),
a small web app that sends a sign-up, a password reset, a login code and a report with files over SMTP. See
[The test site](#the-test-site) and [`.github/workflows/test.yml`](.github/workflows/test.yml).

## From nothing to a green run

What the machine needs: Docker, [DDEV](https://ddev.com), git, python3, and Node.js 24 or later with npm. The demo and
the mail catcher run in DDEV's containers.

**1. The site.** The pack's own build script (the one CI runs) makes the site in a generic DDEV project with no
database: the mail demo, served by the web container, and the two accounts of [Accounts](#accounts). It takes about a
minute.

```bash
git clone https://github.com/webship/mailpit-steps.git
SITE_DIR="$PWD/mail-site" mailpit-steps/.github/scripts/build-ddev-site.sh
```

The demo answers at `https://mailpitsteps.ddev.site`, and its mail at `https://mailpitsteps.ddev.site:8026`.

Without DDEV, `mailpit-steps/.github/scripts/start-standalone.sh` starts the catcher's own image in a container
(`axllent/mailpit:latest`) and the demo with Node.js, both on `127.0.0.1`: the demo at `http://127.0.0.1:18080`, the
inbox at `http://127.0.0.1:18025` (`start-standalone.sh stop` stops both).

In the [Webship Workspace](https://github.com/webship/workspace) (container-based, DDEV by default), its mail catcher
plugin builds the same demo instead, in a sites folder of the workspace: `dev/` here, the one `--with-needs` adds to a
new workspace; `test/`, `sandboxes/` and `demos/` work the same.

```bash
bash core/scripts/plugins.sh --require mailpit --with-needs
bash core/scripts/plugins.sh --activate mailpit --with-needs
bash core/scripts/plugins.sh --install mailpit
bash dev/cmd-mailpit-project.sh mailpitsite --install --add-users
```

That demo answers at `https://mailpitsite.ddev.site`, and its mail at `https://mailpitsite.ddev.site:8026`. Its accounts
are the plugin's: the same two. The plugin also adds this pack and the address of the project's inbox to the testing
setup of every DDEV project of the workspace (`cmd-tools-testing.sh <project>`), whatever its platform.

**2. A test project.**

```bash
mkdir mail-tests && cd mail-tests
npm init -y
npm install --save-dev webship-js @webship-js/mailpit-steps
npx init-webship-js
```

`npx init-webship-js` writes `cucumber.js`, `playwright.config.ts`, the `tests/` folders with a first feature and the
`npm test` scripts, and installs Chromium. npm may run it already when it installs webship-js; a second run changes
nothing.

**3. `cucumber.js`.** Replace the file with the wiring of the pack:

- the step files of webship-js and of the pack;
- the tags that keep the assertions that must fail out of a normal run;
- the address of the site and of its mail catcher;
- the accounts (an address in a step can be a handle of them).

The first lines are the starter's own: a feature named on the command line runs alone.

```javascript
// A feature file or a scenario (file:line) named on the command line runs alone:
// cucumber-js 12 would add it to the paths below, so `paths` is left empty then.
const OPTIONS_WITH_A_VALUE = new Set([
  '-c', '--config', '-f', '--format', '--format-options', '--i18n-keywords',
  '-i', '--import', '-l', '--loader', '--language', '--name', '--order',
  '-p', '--profile', '--parallel', '--plugin', '--plugin-options',
  '-r', '--require', '--require-module', '--retry', '--retry-tag-filter',
  '--shard', '-t', '--tags', '--world-parameters',
]);

function commandLinePaths() {
  if (!/cucumber(-js|\.js)?$/.test(String(process.argv[1] || ''))) return [];
  const args = process.argv.slice(2);
  const paths = [];
  for (let i = 0; i < args.length; i += 1) {
    if (args[i].startsWith('-')) {
      if (OPTIONS_WITH_A_VALUE.has(args[i])) i += 1;
    } else {
      paths.push(args[i]);
    }
  }
  return paths;
}

const launchUrl = (process.env.LAUNCH_URL || 'https://mailpitsteps.ddev.site').replace(/\/+$/, '');

module.exports = {
  default: {
    requireModule: ['tsx/cjs'],
    require: [
      'node_modules/webship-js/tests/step-definitions/**/*.js',
      'node_modules/@webship-js/mailpit-steps/tests/step-definitions/**/*.js',
      'tests/step-definitions/**/*.js',
    ],
    paths: commandLinePaths().length ? [] : ['tests/features/**/*.feature'],
    // Work in progress and the assertions that must fail stay out of a normal run.
    tags: process.env.CUCUMBER_TAGS || 'not @wip and not @must-fail',
    format: ['@cucumber/pretty-formatter', 'json:tests/reports/cucumber_report.json'],
    worldParameters: {
      launchUrl,
      // The site's mail catcher: a DDEV project serves it at port 8026 of the site. `wait`: how long a step waits
      // for an email to arrive (seconds).
      mail: { url: process.env.MAIL_URL || `${launchUrl}:8026`, wait: 15 },
      // The ceilings of webship-js's waitBudget, in ms: mail.wait falls back to page, mail.quiet to lookup.
      timeouts: { lookup: 5000, step: 10000, page: 30000 },
      // The waits webship-js adds around each page, scenario and step (milliseconds).
      minWaitTime: { page: 3000, before_scenario: 0, after_scenario: 0, before_step: 0, after_step: 0 },
      // The accounts of the site, by handle: an address in a step can be a handle ("editor").
      users: {
        admin: { username: 'administrator', email: 'administrator@example.com', name: 'Administrator Test' },
        editor: { username: 'editor', email: 'editor@example.com', name: 'Editor Test' },
      },
    },
  },
};
```

On the standalone demo, the addresses go in `LAUNCH_URL` and `MAIL_URL` (step 5). On a project of another platform, add
only the pack's line to `require` and the `mail` line to `worldParameters`: the platform's pack and its accounts stay as
they are.

**4. A first feature**, `tests/features/first-run.feature`:

```gherkin
Feature: First run
  Scenario: A password reset email reaches the account, and its link opens the reset page
    Given I am on "/forgot-password"
    When I fill in "Email address" with "editor@example.com"
    And I press "Send me a link"
    And I open the newest email to "editor" with the subject "Reset your password"
    Then the email should be from "noreply@example.org"
    And the email should have an HTML part and a text part
    When I follow the link "Reset my password" in the email
    Then I should see "Choose a new password"

  Scenario: An address without an account gets no email
    Given I am on "/forgot-password"
    When I fill in "Email address" with "nobody@example.org"
    And I press "Send me a link"
    Then no email to "nobody@example.org" should arrive
```

**5. Run it.** Set `LAUNCH_URL` to the address of the site: `https://mailpitsteps.ddev.site` for the build script's
site, `https://mailpitsite.ddev.site` for the Workspace's (the mail catcher's address follows it).

```bash
LAUNCH_URL=https://mailpitsteps.ddev.site npm test
```

On the standalone demo:

```bash
LAUNCH_URL=http://127.0.0.1:18080 MAIL_URL=http://127.0.0.1:18025 npm test
```

A green first run prints every step, then the summary (the starter feature of `npx init-webship-js` and the two
scenarios above, passed) and the HTML report it wrote:

```
3 scenarios (3 passed)
14 steps (14 passed)
```

From there, copy the features of [`tests/features/`](tests/features/). They also ship in the package, under
`node_modules/@webship-js/mailpit-steps/tests/features/`, with the files they compare (`tests/fixtures/`: `notes.txt`,
`report.pdf`, found there when the project has none of its own), and together they use every step of the pack. They run
on the build script's site, the standalone demo and the Workspace's as they are.

### What the suite tests

The features of this repository run every step of the pack against the demo, twice in a row in CI on every change, then
the assertions that must fail:

- **`password-reset.feature`**: the reset email reaches the account (by its handle), from the right sender, with the
  link the HTML shows and the address it leads to; the link opens the reset page and a new password is set; the email
  has an HTML part and a text part, its headers, no files, and every link answers; an address without an account gets
  no email; a changed link is refused.
- **`sign-up.feature`**: the confirmation email greets the person and its link confirms the address; the first link
  of the email; a refused sign-up sends nothing; two sign-ups to one address send two emails.
- **`login-code.feature`**: a plain-text email carries a six-digit code that logs in when typed; a wrong code is
  refused.
- **`attachments.feature`**: a report with two files (their names, types, the words of the text file, both the same
  as the project's files), a copy and a Reply-To; a report without files carries none.
- **`inbox.feature`**: the web inbox lists the new mail and its unread count, opens an email with its header lines and
  its HTML, Text and Headers views; a search narrows the list; the email a step opened is shown with its files; "Delete
  all" empties the inbox.

The suite never creates or deletes an account: the demo's sign-up keeps nothing. Only `inbox.feature` empties the inbox
(it counts what the inbox lists); every other scenario reads only the mail that arrived after it started.

Not tested:

- a blind copy: the catcher shows the mail as it arrived, without the addresses only the mail server was given;
- the catcher's own link check, spam check and HTML check scores (its link check refuses local addresses, so the pack
  checks links from the test run instead);
- the catcher's tags, its message release to a real mail server, its sign-in (`--ui-auth-file`) and its POP3 server;
- mail in other languages than English, and a site that sends its mail through a queue the scenario has to run (a step
  of the site's own pack runs the queue first).

## Requirements

- Node.js 24 or later
- A webship-js 2.0 test project (webship-js 2.0.21 or later)
- A site whose mail goes to a mail catcher with the Mailpit API (every DDEV project has one, at port 8026 of the site),
  and the browser and the test run able to reach both

## Install

```bash
npm install --save-dev webship-js @webship-js/mailpit-steps
```

Then add its steps to `cucumber.js`, after those of webship-js (and beside the step pack of the site's platform), and
the `mail` setting, as in [From nothing to a green run](#from-nothing-to-a-green-run).

In the [Webship Workspace](https://webship.co/docs/webship-workspace/1.0.x) (container-based, DDEV by default), the
[`@webship.co/workspace-mailpit`](https://webship.co/docs/webship-workspace/1.0.x/plugins/mailpit) plugin wires this
pack into the tests of every DDEV project and builds the mail demo: see
[its Install section](https://github.com/webship/workspace-mailpit#install).

## What is included

| File | Covers |
| --- | --- |
| `mailpit-arrival.steps.js` | The mail that arrives: the inbox emptied, an email to an address that arrives (or none), how many arrived, the newest one opened. |
| `mailpit-message.steps.js` | The email a step opened: its subject, sender, To and Cc, Reply-To, the words of its body, text part and HTML part, its parts, its headers. |
| `mailpit-links.steps.js` | Its links and codes: a link by its words or address, a link followed, every link answering, a code it carries, the code typed into a field. |
| `mailpit-attachments.steps.js` | Its files: a file by name, how many, a file's type, the words of a text file, a file the same as one of the project's. |
| `mailpit-inbox.steps.js` | The web inbox: opened, searched, what it lists and how many are unread, an email opened (by subject, or the one a step opened), its views, its header lines, the files it lists, "Delete all". |
| `mailpit-defaults.js` | Notes when a scenario started: the mail steps read only the mail that arrived after it. It registers no step. |
| `mailpit-helpers.js` | Shared plumbing: the catcher's address and API, the mail of the scenario and the waits, the links and codes of an email. It registers no step. |

Filling in and sending the site's form, text on the page and its address are webship-js's own steps (`I fill in "..."
with "..."`, `I press "..."`, `I should see "..."`), or the steps of the site's own pack.

## How the steps find things and wait

- **The mail of the scenario.** A step reads the mail that arrived after the scenario started, newest first, so mail
  of an earlier scenario or run never answers it. An address is matched in the To and Cc of an email; a subject by its
  words (letter case and white space aside).
- **No fixed sleeps.** A step that expects mail asks the catcher again and again, with webship-js's `eventually`, until
  it arrives (up to `mail.wait` seconds, else webship-js's `timeouts.page`), and goes on at once when it is there. Only
  "no email … should arrive" waits a set time (`mail.quiet` seconds, else `timeouts.lookup`, through webship-js's
  `waitOut`) before it looks, since nothing can say that a mail will never come. No length is written in the code.
- **"The email".** `I open the newest email to "..."` picks one, and the steps about "the email" read it in full once
  (its text and HTML parts, its files) from the API.
- **Links the way a person sees them.** A link is named by the words on it in the HTML part, or by its address or a
  part of it (`"/reset-password"`); a plain-text email has only addresses. Following a link opens its address in the
  browser's page, as a mail program opens it (the inbox's preview opens links in a new tab, so the pack never clicks
  there). `every link in the email should work` requests each link from the test run, so links to the local site count.
- **Codes.** A code is a number of 4 to 8 digits (or of the length the step gives) standing alone in the email's words:
  not part of a date, an address or a longer number.
- **The web inbox** is a single-page app that receives new mail live. Its steps wait for its list (rows, or the line
  "No messages in your mailbox"), for an opened email's header table, and for a view's tab to be selected; they find
  rows by the catcher's own `data-testid` marks, tabs and header lines by their names.
- **Failures say what was found.** `No email to nobody@example.org arrived in 15 seconds. Why: the mail of the
  scenario: "Reset your password (to editor@example.com)"`, with a hint on where to look.

## Settings

`worldParameters.mail` in `cucumber.js`:

| Key | Default | What it does |
| --- | --- | --- |
| `url` | `MAIL_URL`, else port 8026 of `launchUrl` | The address of the mail catcher (its inbox and API). `worldParameters.mailUrl`, which other packs read, works too. |
| `wait` | `MAIL_WAIT`, else `timeouts.page` (30 s) | How long a step waits for an email to arrive (seconds). This repository's `cucumber.js` sets 15. |
| `quiet` | `MAIL_QUIET`, else `timeouts.lookup` (5 s) | How long "no email … should arrive" gives the site first (seconds). This repository's `cucumber.js` sets 3. |
| `since` | `'scenario'` | Which mail counts: what arrived after the scenario started, or `'any'`. |
| `slack` | 0 | A catcher on another machine whose clock is behind: how many seconds to allow. |

## Accounts

An address in a step is an address or the handle of an account of `worldParameters.users` that has an `email`: `"editor"`
reads `editor@example.com`. A suite never creates or deletes an account; the demo's own accounts are only the addresses
its "Forgot password" page mails a link to:

```json
{
  "admin": { "username": "administrator", "email": "administrator@example.com", "name": "Administrator Test" },
  "editor": { "username": "editor", "email": "editor@example.com", "name": "Editor Test" }
}
```

The build script writes them to the demo's accounts file (`site/accounts.json`); the Workspace plugin's builder does
the same with `--add-users`. On a site of another platform, the accounts are that platform's: the handles of its pack's
users registry work here as they are.

## The test site

`site/server.js` is the pack's own mail demo, a small Node.js web app with no dependencies. It keeps nothing: its links
and codes carry a signature of what they are for, valid for an hour (links) or ten minutes (codes).

| Page | What it sends |
| --- | --- |
| `/sign-up` | "Confirm your address" to the name and address given: a text part and an HTML part with the button "Confirm my address" (a link to `/confirm`), the header `X-Webship-Demo: sign-up` |
| `/forgot-password` | "Reset your password", only to an address of the accounts file: a text part and an HTML part with the link "Reset my password" (to `/reset-password`, which sets a new password) |
| `/login-code` | "Your login code": plain text only, a six-digit code that `/login-code/verify` accepts |
| `/report` | "Your report": the files chosen (`notes.txt`, `report.pdf`), a copy to the "Copy to" address, the Reply-To "Webship Reports" `reports@example.org` |

Every mail comes from "Webship Mail Demo" `noreply@example.org`. The forms check their fields on the server (a missing
name, an address that is not one) and send nothing then. The settings are environment variables: `PORT`, `APP_URL`
(the address the links use), `SMTP_HOST` and `SMTP_PORT` (the catcher's SMTP port, 1025 in a DDEV web container),
`ACCOUNTS_FILE`.

The build script (`.github/scripts/build-ddev-site.sh`) makes a generic DDEV project with no database (`mailpitsteps`,
in `SITE_DIR`), runs the demo as a daemon of the web container (`.ddev/config.mailpit.yaml`), caps the web container at
512 MB (`MEMORY_LIMIT`), and writes the accounts. `COUNTS_ONLY=1` prints the accounts (CI compares them before and after
the runs) and `ACCOUNTS_ONLY=1` writes them again.

## Steps

### `mailpit-arrival.steps.js` (5)

- `the inbox is empty`, `I empty the inbox`: deletes every email the mail catcher holds, through its API, and checks it is empty.  
- `an email to "visitor@example.org" should arrive`, `an email to "editor@example.com" with the subject "Reset your password" should arrive`: an email to an address (in its To or Cc) arrives during the scenario, optionally with words in its subject: the step waits for it (worldParameters.mail.wait seconds, 15 by default).  
- `no email to "nobody@example.org" should arrive`, `no email to "visitor@example.org" with the subject "Reset your password" should arrive`: no email to an address (with words in its subject, when given) arrives during the scenario: the step gives the site a few seconds (worldParameters.mail.quiet, 3 by default) to send one, then looks.  
- `2 emails to "visitor@example.org" should have arrived`, `one email to "editor@example.com" should have arrived`: how many emails to an address arrived during the scenario (waited for until there are that many, then checked that there are no more).  
- `I open the newest email to "visitor@example.org"`, `I open the newest email to "editor@example.com" with the subject "Reset your password"`: opens the newest email to an address (with words in its subject, when given) that arrived during the scenario, waiting for it: the steps about "the email" read it next.  

### `mailpit-message.steps.js` (7)

- `the email subject should be "Reset your password"`, `the email subject should contain "Confirm"`: the subject of the email is a text (letter case and white space aside), or holds some words.  
- `the email should be from "noreply@example.org"`, `the email should be from "Webship Mail Demo"`: who sent the email: an address, or the sender's name.  
- `the email should be sent to "visitor@example.org"`, `the email should be copied to "copy@example.org"`: who the email is for: an address (or the handle of an account) in its To or its Cc. A blind copy is not in the mail the catcher receives, so no step reads it.  
- `the email should reply to "reports@example.org"`, `the email should reply to "Webship Reports"`: where an answer to the email goes (its Reply-To): an address or a name.  
- `the email body should contain "Someone asked to reset the password"`, `the email text should contain "The link works for one hour."`: the words of the email hold some words: its body (the text part, or the words of the HTML part when it has no text part), its text part only, or its HTML part only (the words a person reads in it, without the tags).  
- `the email should have an HTML part and a text part`, `the email should be plain text only`: the parts of the email: an HTML part with a text part beside it, an HTML part only, or plain text only.  
- `the email header "X-Webship-Demo" should be "password-reset"`, `the email header "Content-Type" should contain "multipart/alternative"`: a header of the email has a value (the whole value, letter case aside), holds some words, or is there at all.  

### `mailpit-links.steps.js` (5)

- `the email should have a link "Reset my password"`, `the email should have a link to "/reset-password?token="`: the email has a link: by the words a person reads on it, or to an address (the whole address or a part of it).  
- `I follow the link "Reset my password" in the email`, `I follow the link to "/confirm?token=" in the email`: opens a link of the email in the browser: by its words, to an address (or part of it), or the first one. The page it leads to is then the current page, for the webship-js steps.  
- `every link in the email should work`: every link of the email answers (a status below 400), checked from the test run, so the links to the local site count too. Pictures and style sheets are not links.  
- `the email should contain a 6-digit code`, `the email should contain a code`: the email holds a code: a number of that many digits standing alone in its words (4 to 8 digits when no length is given). The step keeps it for the next steps.  
- `I fill in "Code" with the code from the email`, `I fill in "Code" with the 6-digit code from the email`: types the code of the email (a number of 4 to 8 digits, or of that many digits) into a field found by its label, name, id or placeholder.  

### `mailpit-attachments.steps.js` (5)

- `the email should have the attachment "notes.txt"`, `the email should have the attachment "report.pdf"`: the email carries a file of that name, or does not.  
- `the email should have 2 attachments`, `the email should have no attachments`: how many files the email carries (pictures inside the HTML are not attachments).  
- `the attachment "report.pdf" should be of the type "application/pdf"`, `the attachment "notes.txt" should be of the type "text/plain"`: the type the email gives a file it carries (its Content-Type, without the parameters).  
- `the attachment "notes.txt" should contain "Visits: 42"`, `the attachment "notes.txt" should not contain "Visits: 0"`: what a text file the email carries says (read as UTF-8 text).  
- `the attachment "report.pdf" should be the same as the file "site/files/report.pdf"`, `the attachment "notes.txt" should be the same as the file "notes.txt"`: a file the email carries is the same, byte for byte, as a file of the project (a path from the project's folder, or from tests/fixtures/).  

### `mailpit-inbox.steps.js` (10)

- `I am on the inbox`, `I go to the inbox`: opens the mail catcher's web inbox in the browser (worldParameters.mail.url) and waits for its list.  
- `I search the inbox for "to:editor@example.com"`, `I search the inbox for "Reset your password"`: searches the inbox, as a person types in its search box: words, or the catcher's search terms (to:, from:, subject:, has:attachment, is:unread).  
- `the inbox should list the email "Reset your password"`, `the inbox should not list the email "Your login code"`: the inbox lists an email with these words in its subject, or does not (it waits for a new one to show up, since the list receives new mail live).  
- `the inbox should list 3 emails`, `the inbox should list no emails`: how many emails the list shows (the page of the list, up to its page size), and how many are unread (the inbox's unread count).  
- `I open the email "Reset your password" in the inbox`, `I open the email in the inbox`: opens in the inbox the newest listed email with these words in its subject, or the email a step opened through the API ("the email"), and waits for its header table.  
- `I switch to the "Text" view of the email`, `I switch to the "Headers" view of the email`: shows a view of the opened email, by the name of its tab: HTML, HTML Source, Text, Headers, Raw, HTML Check, Link Check.  
- `the email view should show "Reset my password"`, `the email view should show "X-Webship-Demo"`: the view now shown of the opened email (the HTML preview, the text, the headers…) shows some words, or does not.  
- `the "Subject" of the opened email should show "Reset your password"`, `the "To" of the opened email should show "editor@example.com"`: the header table of the opened email: a line (From, To, Cc, Reply-To, Subject…) shows some words.  
- `the opened email should list the attachment "notes.txt"`, `the opened email should list the attachment "report.pdf"`: the opened email lists a file it carries (the "Attachments" list of the inbox), or does not.  
- `I delete all emails in the inbox`, `we delete all emails in the inbox`: deletes every email in the inbox, as a person does: "Delete all", then "Delete" in the dialog that asks; then waits for the empty list.  

## Phrases shared with other packs

None. Every example and feature step of this pack was checked against the step definitions of the 114 step packs on npm
(December 2026), and theirs against this pack's: no phrase of one matches a definition of the other. The pack loads
beside any platform's pack in one profile. Packs that read the mail of their own platform in the same catcher use their
own phrases (`a mail "…" should reach "…"`, `an email with the subject "…" should be sent to "…"`); both work on one
inbox.

## The catcher's own tests and this pack

The mail catcher tests its API and its server in Go, and has no browser suite of its own. The steps were written from
its API documentation (`/api/v1/messages`, `/search`, `/message/{ID}`, `/headers`, `/part/{PartID}`, `DELETE
/messages`) and from its web inbox as it is (MIT, read, nothing copied):

| The catcher | In this pack |
| --- | --- |
| `GET /api/v1/messages`: the newest first, each with its `Created` time, addresses and file count | the mail of the scenario, `an email to "…" should arrive`, `I open the newest email to "…"` |
| `GET /api/v1/message/{ID}`: `Text`, `HTML`, `ReplyTo`, `Attachments` with `PartID`, `ContentType` and checksums | the email's words, parts, Reply-To and files |
| `GET /api/v1/message/{ID}/headers`, `/part/{PartID}` | `the email header "…" should be "…"`, `the attachment "…" should contain "…"` |
| `DELETE /api/v1/messages` | `the inbox is empty` |
| The inbox: `[data-testid=message-row]`, `[data-testid=message-subject]`, `[data-testid=unread-badge]` (from release 1.32; before them the rows are the `a.message` links to `/view/<ID>`, the unread count its `title`), the "Search mailbox" box, the views as tabs, the "Delete all messages?" dialog (skipped when the inbox's settings skip confirmations) | the web inbox steps |

## Testing this package

```bash
npm ci
npm run test:examples    # every step's JSDoc examples match it and nothing else; every feature step resolves; no platform name
npm run test:paths       # a feature named on the command line runs alone
npx cucumber-js --dry-run
SITE_DIR="$PWD/../mail-site" .github/scripts/build-ddev-site.sh
npx cucumber-js          # the whole suite
npm run test:must-fail   # the assertions that must fail, each with its message and a hint
.github/scripts/start-standalone.sh
LAUNCH_URL=http://127.0.0.1:18080 MAIL_URL=http://127.0.0.1:18025 npx cucumber-js
.github/scripts/start-standalone.sh stop
```

`MAILPIT_IMAGE=axllent/mailpit:<release>` starts another release of the catcher on the standalone way.

## How the steps were written

Every step was written from a round of manual testing in the browser first: the demo's forms sent, the mail read in the
catcher's inbox (its list, the search, an email with each view, the files, "Delete all") and through its API. That
round found what the steps must know:

- opening an email, in the inbox or through the API, marks it read;
- the inbox's preview shows the HTML in a frame whose links open a new tab, so following a link means opening its
  address;
- the catcher's own link check answers "Status 451 (Blocked private/reserved address)" for a local site, so the pack
  checks links from the test run;
- an address only the mail server was given (a blind copy) is not shown;
- each view's tab is there twice (the wide bar and the menu of narrow screens), as is the unread count: the steps use
  the visible one;
- new mail shows up in the list without a reload;
- the release DDEV ships (1.31) has no `data-testid` marks and labels the search box "Search": the steps fall back to the rows' links and the box's placeholder, and are proven on both (1.31 in DDEV, 1.35 standalone);
- the inbox and the pack's API answers agree on the subject, the addresses and the files.

## Sponsor

Webship-js, its step packs, Webship Workspace and its plugins are free and open source. If they help your team, please [sponsor Webship](https://webship.co/sponsor). Sponsorship keeps them working with every new release of the platforms they test.

## License

MIT, see [LICENSE](LICENSE).

## Logo

The logo in this README is the mark of Mailpit (`server/ui/mailpit.svg` of Mailpit 1.35.1, MIT), with the fill its
first shape declares instead of the white that hides it on a light page. It is not part of the npm package. Simple
Icons, the source of most packs' logos, has none for Mailpit. The Mailpit name and logo belong to their owner; this pack
is not affiliated with or endorsed by them.
