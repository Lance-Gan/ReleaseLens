'use strict';

const fs = require('node:fs');
const github = require('../docs/js/github.js');
const checks = require('../docs/js/checks.js');
const report = require('../docs/js/report.js');

function inputs(env) {
  function read(key) { return (env['INPUT_' + key] || '').trim(); }
  const url = read('URL');
  const repo = read('REPOSITORY');
  const from = read('FROM');
  const to = read('TO') || 'latest';
  const manifest = read('CHECKS');
  if (manifest && (url || repo || from || (to && to !== 'latest'))) {
    throw new Error('Use checks by itself. Put target tags in each manifest line.');
  }
  if (url && (repo || from)) throw new Error('Choose url or repository and from, never both.');
  if (!manifest && !url && (!repo || !from)) throw new Error('Supply url or both repository and from.');
  const policy = read('FAIL-ON-MISSING') || 'true';
  if (!['true', 'false'].includes(policy)) throw new Error('fail-on-missing must be true or false.');
  if (manifest) return { list: checks.parse(manifest), strict: policy === 'true', token: read('TOKEN') };
  return {
    input: url ? { mode: 'asset', url, to } : { mode: 'release', repo, from, to },
    strict: policy === 'true', token: read('TOKEN'),
  };
}

async function action(env, run = github.run) {
  const { input, strict, token, list } = inputs(env);
  if (list) {
    const batch = await checks.execute(list, { run, token, retry: true });
    const status = batch.errors ? 'incomplete' : batch.unmatched ? 'changed' : 'match';
    if (env.GITHUB_OUTPUT) {
      fs.appendFileSync(env.GITHUB_OUTPUT, [
        'status=' + status, 'affected-checks=' + batch.unmatched, 'incomplete-checks=' + batch.errors, '',
      ].join('\n'));
    }
    if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, report.batch(batch) + '\n');
    console.log('ReleaseLens · ' + batch.total + ' checks · ' + batch.unmatched + ' affected · ' + batch.errors + ' incomplete');
    return batch.errors ? 2 : strict && batch.unmatched ? 1 : 0;
  }
  const result = await run(input, { token, retry: true });
  const unmatched = result.selection ? !result.selection.present : Boolean(result.counts.missing);
  const outputs = {
    status: result.status, 'resolved-tag': result.after.tag,
    'missing-count': result.counts.missing, 'added-count': result.counts.added,
  };
  if (env.GITHUB_OUTPUT) {
    fs.appendFileSync(env.GITHUB_OUTPUT, Object.entries(outputs).map(([k, v]) => k + '=' + v + '\n').join(''));
  }
  if (env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(env.GITHUB_STEP_SUMMARY, report.markdown(result) + '\n');
  }
  console.log(`ReleaseLens · ${result.status} · ${result.counts.missing} unmatched in this release`);
  return strict && unmatched ? 1 : 0;
}

if (require.main === module) {
  action(process.env).then(code => { process.exitCode = code; }).catch(error => {
    const message = error.code ? report.errorMessage(error) : error.message;
    console.error('ReleaseLens: ' + message.replace(/[\r\n]/g, ' '));
    process.exitCode = 2;
  });
}
module.exports = { inputs, action };
