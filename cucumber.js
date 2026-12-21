// A feature file, a scenario (file:line), a folder or a rerun file named on
// the command line of cucumber-js runs alone: `npx cucumber-js
// tests/features/quiz.feature`. cucumber-js 12 adds the paths of the command
// line to the `paths` of this file instead of using them alone, so `paths` is
// left empty when the command line names any, as in webship-js.
const OPTIONS_WITH_A_VALUE = new Set([
  '-c', '--config', '-f', '--format', '--format-options', '--i18n-keywords',
  '-i', '--import', '-l', '--loader', '--language', '--name', '--order',
  '-p', '--profile', '--parallel', '--plugin', '--plugin-options',
  '-r', '--require', '--require-module', '--retry', '--retry-tag-filter',
  '--shard', '-t', '--tags', '--world-parameters',
]);

function commandLinePaths() {
  // Only when cucumber-js itself runs, not when another script reads this file.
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

// The default is the local DDEV project that .github/scripts/build-ddev-site.sh builds (project "mailpitsteps"):
// the pack's mail demo (site/server.js), whose mail goes to the project's own mail catcher at port 8026. Never a
// site of somebody else: the suite empties the inbox it reads. LAUNCH_URL points it at another site, MAIL_URL at
// another mail catcher (the standalone way of .github/scripts/start-standalone.sh: LAUNCH_URL=http://127.0.0.1:18080
// MAIL_URL=http://127.0.0.1:18025).
const launchUrl = (process.env.LAUNCH_URL || 'https://mailpitsteps.ddev.site').replace(/\/+$/, '');

/** An account of the users registry: the MAIL_<HANDLE>_USER, _EMAIL and _NAME variables replace its values. */
function account(handle, username, email, name) {
  const env = `MAIL_${handle.toUpperCase()}`;
  return {
    username: process.env[`${env}_USER`] || username,
    email: process.env[`${env}_EMAIL`] || email,
    name: process.env[`${env}_NAME`] || name,
  };
}

module.exports = {
  default: {
    // The step timeout is webship-js's (45 s, set when it loads): WEBSHIP_STEP_TIMEOUT=<milliseconds> changes it; a `timeout` key here is ignored.
    requireModule: ['tsx/cjs'],
    require: [
      'node_modules/webship-js/tests/step-definitions/**/*.js',          // Webship-js core step definitions (auto HTML report on exit; disable: WEBSHIP_REPORT_DISABLE=1).
      'tests/step-definitions/**/*.js',                                  // This pack (a project lists node_modules/@webship-js/mailpit-steps/tests/step-definitions/**/*.js instead).
    ],
    // FEATURES=tests/features/password-reset.feature,tests/features/inbox.feature runs a subset too.
    paths: process.env.FEATURES ? process.env.FEATURES.split(',') : (commandLinePaths().length ? [] : ['tests/features/**/*.feature']),
    // CUCUMBER_TAGS=@attachments runs a lane. The default leaves out work in progress and the assertions that
    // must fail (tests/check-must-fail.js runs them).
    tags: process.env.CUCUMBER_TAGS || 'not @wip and not @must-fail',
    format: [
      '@cucumber/pretty-formatter',
      // REPORT_NAME=must-fail keeps the report of another run (tests/check-must-fail.js) apart.
      `json:tests/reports/${process.env.REPORT_NAME || 'cucumber_report'}.json`,
    ],
    formatOptions: {
      // Colours follow the terminal (GitHub Actions counts as one); FORCE_COLOR=1
      // or FORCE_COLOR=0 sets them. cucumber-js 12 deprecated `colorsEnabled`.
      theme: {
        'feature keyword': ['bold', 'blue'],
        'feature name': ['blue', 'underline'],
        'feature description': ['blueBright'],
        'scenario keyword': ['bold', 'magenta'],
        'scenario name': ['magenta', 'underline'],
        'step keyword': ['bold', 'green'],
        'step text': ['greenBright', 'italic'],
      },
    },
    worldParameters: {
      launchUrl,
      // The mail catcher the site sends its mail to (the mail steps read it): its address (MAIL_URL; by default port
      // 8026 of the site, where a DDEV project serves it), how long a step waits for an email to arrive (seconds),
      // how long a "no email should arrive" step gives the site first (seconds), and which mail counts: 'scenario'
      // (what arrived after the scenario started) or 'any'.
      mail: {
        url: process.env.MAIL_URL || `${launchUrl}:8026`,
        wait: Number(process.env.MAIL_WAIT || 15),
        quiet: Number(process.env.MAIL_QUIET || 3),
        since: process.env.MAIL_SINCE || 'scenario',
        // A catcher on another machine whose clock is behind: how many seconds to allow (0: they share a clock).
        slack: Number(process.env.MAIL_SLACK || 0),
      },
      // The ceilings of the waits, in ms (webship-js's waitBudget; WEBSHIP_WAIT_LOOKUP, _STEP and _PAGE win). The mail
      // steps fall back to page for mail.wait and to lookup for mail.quiet when those are not set.
      timeouts: { lookup: 5000, step: 10000, page: 30000 },
      // Video of the browser: 'off', 'on', 'on-failure' or 'tag' (scenarios tagged @video; @no-video opts out).
      video: { mode: process.env.WEBSHIP_VIDEO || 'off', dir: './videos', size: { width: 1280, height: 720 }, filenamePattern: '{datetime}.{feature_file}.{scenario}.{status}.{ext}' },
      // JavaScript errors the page raises: 'warn' reports them, 'fail' fails the scenario, 'off' ignores them;
      // @js-fail, @js-warn and @js-off per scenario.
      javascript: { mode: process.env.WEBSHIP_JS_ERROR_MODE || 'warn', levels: ['error'], beforeScenario: false, afterScenario: true },
      // The accounts of the site, by handle: an address in a step can be a handle ("editor"), read as its email. They
      // are configuration, not test data: the build of the demo writes them to its accounts file
      // (.github/scripts/build-ddev-site.sh, or the Webship Workspace's builder), and a feature never makes or deletes
      // one. The demo mails a password reset link only to these addresses.
      users: {
        admin: account('admin', 'administrator', 'administrator@example.com', 'Administrator Test'),
        editor: account('editor', 'editor', 'editor@example.com', 'Editor Test'),
      },
      minWaitTime: {
        page: 3000,
        before_scenario: 0,
        after_scenario: 0,
        before_step: 0,
        after_step: 0,
      },
      selectors: {
        css: {},
        xpath: {},
        filesPath: './tests/selectors/',
        files: [],
        offset: 60,
        breakpoints: {
          xs:   { width: 375,  height: 667  },
          sm:   { width: 576,  height: 800  },
          md:   { width: 768,  height: 1024 },
          lg:   { width: 992,  height: 768  },
          xl:   { width: 1200, height: 900, default: true },
          xxl:  { width: 1400, height: 900  },
          xxxl: { width: 1920, height: 1080 },
        },
      },
      screenshot: {
        dir: './screenshots',
        purge: false,
        onFailed: true,
        onEveryStep: false,
        alwaysFullscreen: false,
        failedPrefix: 'failed_',
        filenamePattern: '{datetime}.{feature_file}.feature_{step_line}.{ext}',
        filenamePatternFailed: '{failed_prefix}{datetime}.{feature_file}.feature_{step_line}.{ext}',
        infoTypes: '',
      },
    },
  },
};
