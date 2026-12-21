# Changelog

## 2.0.1 (2026-12-21)

- Every wait follows the webship-js steps standard (#3): mail is waited for with webship-js's `eventually` instead of a
  loop with a pause; "no email … should arrive" waits its quiet time through `waitOut`; pages open through `gotoUrl`;
  clicks and fills go through `clickLocator` and `fillLocator`; no step swallows a wait. No length is written in the
  code: `mail.wait` falls back to `timeouts.page` (30 s) and `mail.quiet` to `timeouts.lookup` (5 s) when they are
  not set (they were 15 and 3 seconds). Every step phrase is unchanged.

## 2.0.0 (2026-12-19)

- First release: 32 step definitions for the mail a site sends, read in the local mail catcher through its API and in
  its web inbox: the mail that arrives, the email, its links and codes, its files and the web inbox (#1).
