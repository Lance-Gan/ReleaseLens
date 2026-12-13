#!/usr/bin/env node
'use strict';

const { parseArgs } = require('node:util');
const { run } = require('../docs/js/github.js');
const report = require('../docs/js/report.js');
const { version } = require('../package.json');

const HELP = `ReleaseLens ${version} · Compare GitHub Release filenames

  releaselens check <asset-url> [--to <tag>]
  releaselens diff <owner/repo> --from <tag> [--to <tag>]
  releaselens demo [bat|llama|localsend|ollama|lazygit] [--all]

Options
  --to <tag>                 Defaults to GitHub's latest release
  --format text|json|md      Output format (default text)
  --fail-on-missing          In diff mode, exit 1 on unmatched old names
  --all                      Show all files in an offline demo
  --help, --version

Examples
  releaselens demo bat
  releaselens diff sharkdp/bat --from v0.26.1 --to v0.27.0 --format md
  releaselens check https://github.com/sharkdp/bat/releases/download/v0.26.1/bat_0.26.1_i686.deb --to v0.27.0

Live checks query api.github.com. Set GITHUB_TOKEN to use authenticated requests.
0 = matched or advisory diff, 1 = unmatched, 2 = could not check.`;

class UsageError extends Error {}

function parse(argv) {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv, allowPositionals: true,
      options: {
        help: { type: 'boolean', short: 'h' },
        version: { type: 'boolean', short: 'v' },
        format: { type: 'string', default: 'text' },
        from: { type: 'string' }, to: { type: 'string' },
        all: { type: 'boolean' }, 'fail-on-missing': { type: 'boolean' },
      },
    });
  } catch (e) { throw new UsageError(e.message); }
  const { values, positionals } = parsed;
  if (values.help || values.version || !argv.length) return { info: values.version ? version : HELP };
  const [mode, value] = positionals;
  if (positionals.length > 2 || !['check', 'diff', 'demo'].includes(mode)) {
    throw new UsageError('Expected check, diff or demo and one argument.');
  }
  if (!['text', 'json', 'md'].includes(values.format)) throw new UsageError('Use --format text, json or md.');
  if (mode !== 'demo' && values.all) throw new UsageError('--all only applies to demo.');
  const opts = { format: values.format, strict: values['fail-on-missing'] };
  if (mode === 'demo') {
    if (values.to !== undefined || values.from !== undefined) throw new UsageError('Demos have fixed tags.');
    return { ...opts, demo: value || 'bat', mode: values.all ? 'release' : 'asset' };
  }
  if (!value) throw new UsageError('An asset URL or repository is required.');
  if (values.to !== undefined && !values.to.trim()) throw new UsageError('Supply a tag or omit --to.');
  if (mode === 'check') {
    if (values.from !== undefined) throw new UsageError('The old tag is read from the URL.');
    return { ...opts, input: { mode: 'asset', url: value, to: values.to } };
  }
  if (!values.from) throw new UsageError('Supply the old tag with --from.');
  return { ...opts, input: { mode: 'release', repo: value, from: values.from, to: values.to } };
}

function textReport(result, offline) {
  const { repo, before, after, status, counts, selection, candidates, rows, added } = result;
  const lines = [
    `${repo}  ${before.tag} → ${after.tag}${offline ? '  (offline demo)' : ''}`,
    `${status.toUpperCase()}  ·  ${counts.matched} matched, ${counts.missing} unmatched, ${counts.added} added`,
  ];
  if (counts.matched !== result.matchedTargets) {
    lines.push(`  ${counts.matched} original names map to ${result.matchedTargets} distinct target files.`);
  }
  if (selection) {
    lines.push('  Original   ' + selection.name, '  Expected   ' + selection.expected);
    for (const suggested of candidates) lines.push('  Review     ' + suggested);
  } else {
    for (const row of rows.filter(item => !item.present)) lines.push('  - ' + row.expected);
    for (const name of added) lines.push('  + ' + name);
  }
  lines.push('  ' + after.url, 'Filenames only. Verify architecture and compatibility before installing.');
  return lines.join('\n');
}

async function main(argv) {
  let options;
  try {
    options = parse(argv);
    if (options.info) { console.log(options.info); return 0; }
    const offline = Boolean(options.demo);
    const result = offline
      ? report.demo(options.demo, options.mode)
      : await run(options.input, { token: process.env.GITHUB_TOKEN });
    if (options.format === 'json') console.log(JSON.stringify({ offline, ...result }, null, 2));
    else if (options.format === 'md') console.log(report.markdown(result, { offline }));
    else console.log(textReport(result, offline));
    if (result.selection) return result.selection.present ? 0 : 1;
    return options.strict && result.counts.missing ? 1 : 0;
  } catch (error) {
    const message = error instanceof UsageError ? error.message + ' See --help.' : report.errorMessage(error);
    if (options?.format === 'json') console.log(JSON.stringify({ error: error.code || 'USAGE', message }));
    else console.error('ReleaseLens: ' + message);
    return 2;
  }
}

if (require.main === module) main(process.argv.slice(2)).then(code => { process.exitCode = code; });
module.exports = { main, parse, textReport };
