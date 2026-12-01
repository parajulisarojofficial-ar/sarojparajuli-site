#!/usr/bin/env node
/**
 * CLI wrapper for the Autonomous Daily AI & Tech Top 10 Pipeline.
 * Core library lives in api/_lib/daily-tech-digest/ so Vercel Functions & CLI share one single source of truth.
 */
const { runDigestPipeline, parseCliArgs } = require('../../api/_lib/daily-tech-digest/index.js');

runDigestPipeline(parseCliArgs(process.argv.slice(2))).catch(() => {
  process.exitCode = 1;
});
