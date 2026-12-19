'use strict';

// What this pack sets up for every scenario. Not a step file.
//
// The time the scenario started: the mail steps read only the mail that arrived after it, so the mail of an earlier
// scenario or run never answers a step. And the email the scenario opened, which starts empty.

const { Before } = require('@cucumber/cucumber');

Before(function () {
  this.mailScenarioStartedAt = Date.now();
  this.mailCurrent = null;
  this.mailMessages = new Map();
  this.mailCode = null;
});
