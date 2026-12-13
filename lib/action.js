'use strict';

const fs = require('node:fs');
const github = require('../docs/js/github.js');
const report = require('../docs/js/report.js');

function inputs(env) {
  function read(key) { return (env['INPUT_' + key] || '').trim(); }
  const url = read('URL');
  const repo = read('REPOSITORY');
  const from = read('FROM');
  const to = read('TO') || 'latest';
  if (url && (repo || from)) throw new Error('Choose url or repository and from, never both.');
  if (!url && (!repo || !from)) throw new Error('Supply url or both repository and from.');
  const policy = read('FAIL-ON-MISSING') || 'true';
  if (!['true', 'false'].includes(policy)) throw new Error('fail-on-missing must be true or false.');
  return {
    input: url ? { mode: 'asset', url, to } : { mode: 'release', repo, from, to },
    strict: policy === 'true', token: read('TOKEN'),
  };
}

async function action(env, run = github.run) {
  const { input, strict, token } = inputs(env);
  const result = await run(input, { token });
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
