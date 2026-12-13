(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'), require('./examples.js'));
  else root.LensReport = factory(root.ReleaseLens, root.LensExamples);
})(globalThis, function (engine, examples) {
  'use strict';
  function demoInput(id, mode = 'asset') {
    if (!Object.hasOwn(examples, id)) throw new engine.CheckError('INVALID_DEMO');
    const { repo, before, after, file } = examples[id];
    return mode === 'asset'
      ? { mode, url: engine.assetURL(repo, before.tag, file), to: after.tag }
      : { mode, repo, from: before.tag, to: after.tag };
  }

  function demo(id, mode) {
    const query = engine.normalize(demoInput(id, mode));
    return engine.compare(query, examples[id].before, examples[id].after);
  }

  const copy = {
    en: {
      match: 'Filename match', changed: 'Release changes', review: 'Possible rename', missing: 'No filename match',
      source: 'Original', next: 'Expected', candidates: 'Review manually', demo: 'Offline example',
      matched: 'matched', lost: 'unmatched', added: 'added', unavailable: 'Unmatched expectations',
      additions: 'New names', more: 'more', note: 'Checks asset names only. Download and runtime compatibility are unverified.',
    },
    zh: {
      match: '文件名匹配', changed: '发布清单有变化', review: '可能改名', missing: '未找到同名文件',
      source: '原始文件', next: '预期文件', candidates: '请人工核对', demo: '离线示例',
      matched: '匹配', lost: '未匹配', added: '新增', unavailable: '未匹配的预期名称',
      additions: '新增文件名', more: '项未展示', note: '仅核对文件名，未验证下载能否成功或程序能否运行。',
    },
  };
  const quote = name => '`' + name.replaceAll('`', '%60') + '`';
  const url = href => href.replaceAll('(', '%28').replaceAll(')', '%29');

  function markdown(result, { lang = 'en', offline = false, imported = false, limit = 30 } = {}) {
    const t = copy[lang] || copy.en;
    const { status, repo, before, after, counts, selection, candidates, rows, added } = result;
    const lines = [
      `### ReleaseLens · ${t[status]}${imported ? (lang === 'zh' ? ' (本地报告)' : ' (imported report)') : offline ? ' (' + t.demo + ')' : ''}`,
      '',
      `${quote(repo)} · [${quote(before.tag)}](${url(before.url)}) → [${quote(after.tag)}](${url(after.url)})`,
      '',
    ];
    if (selection) {
      lines.push(`- ${t.source} · ${quote(selection.name)}`, `- ${t.next} · ${quote(selection.expected)}`);
      if (candidates.length) lines.push(`- ${t.candidates} · ${candidates.map(quote).join(', ')}`);
      lines.push('');
    }
    lines.push(`${counts.matched} ${t.matched} · ${counts.missing} ${t.lost} · ${counts.added} ${t.added}`);
    if (counts.matched !== result.matchedTargets) {
      lines.push('', lang === 'zh'
        ? `${counts.matched} 个旧文件名对应 ${result.matchedTargets} 个不同的目标文件。`
        : `${counts.matched} original names map to ${result.matchedTargets} distinct target files.`);
    }
    if (!selection) {
      const listing = (title, items) => {
        if (!items.length) return;
        lines.push('', `**${title}**`, '', ...items.slice(0, limit).map(name => '- ' + quote(name)));
        if (items.length > limit) lines.push(`- +${items.length - limit} ${t.more}`);
      };
      listing(t.unavailable, rows.filter(r => !r.present).map(r => r.expected));
      listing(t.additions, added);
    }
    lines.push('', '> ' + t.note);
    return lines.join('\n');
  }

  const errors = {
    INVALID_REPORT: ['Open a ReleaseLens JSON report up to 16 MiB.', '请选择 16 MiB 以内的 ReleaseLens JSON 报告。'],
    INCOMPLETE_REPORT: ['No result in report. Run this check again.', '报告中无有效结果，请重新运行。'],
    INVALID_MANIFEST: ['Enter a list of checks or a JSON array of checks.', '请输入检查清单或 JSON 数组。'],
    BATCH_LIMIT: ['Run between 1 and 25 checks at a time.', '每批支持 1 至 25 条检查。'],
    INVALID_PAGE: ['Page number is out of range.', '页码超出范围。'],
    SKIPPED: ['Skipped after a rate limit or authentication error.', '因限流或认证失败，已跳过后续请求。'],
    REPO_DENIED: ['This repository is outside the server allowlist.', '此仓库不在服务器允许的范围内。'],
    BUSY: ['The server is busy. Retry shortly.', '服务器繁忙，请稍后重试。'],
    INVALID_REQUEST: ['Check the request and try again.', '请求格式不正确，请核对后重试。'],
    INVALID_REPO: ['Enter owner/repo or a GitHub repository URL.', '请填写 owner/repo 或 GitHub 仓库地址。'],
    INVALID_URL: ['Paste a fixed GitHub release asset URL without a query or fragment.', '请粘贴固定版本的 GitHub 附件直链，去掉查询参数和片段。'],
    FLOATING_URL: ['The old URL must use a fixed tag. Use latest in the target field instead.', '原链接需要固定版本。目标版本可以填写 latest。'],
    INVALID_TAG: ['Check the tag, including its v prefix. Spaces are not supported.', '请检查版本标签和 v 前缀，标签不能含空格。'],
    INVALID_NAME: ['The filename is empty or contains unsupported characters.', '文件名为空或包含不支持的字符。'],
    INVALID_MODE: ['Choose asset or release mode.', '请选择单个文件或整版对比。'],
    INVALID_DEMO: ['Unknown example.', '找不到该示例。'],
    SOURCE_MISSING: ['The old file is absent from the original release. Verify the old link first.', '旧版本清单里没有这个文件，请先核对原链接。'],
    EMPTY_SOURCE: ['The source release has no uploaded files to compare.', '原版本没有可用于比对的上传附件。'],
    NOT_FOUND: ['Release not found. Check the repository, visibility and exact tag.', '未找到版本。请核对仓库、可见性和完整标签。'],
    UNAUTHORIZED: ['GitHub rejected the credentials. Check token access.', 'GitHub 未接受凭据，请检查访问权限。'],
    RATE_LIMIT: ['GitHub API rate limit reached. Try again later or use an offline example.', '已达到 GitHub API 频率限制，请稍后重试或体验离线示例。'],
    FORBIDDEN: ['GitHub denied access to the release.', 'GitHub 拒绝了本次请求，请核对访问权限。'],
    HTTP_ERROR: ['GitHub is temporarily unavailable. Try again later.', 'GitHub 服务暂不可用，请稍后重试。'],
    TIMEOUT: ['GitHub took too long to respond. Retry the check.', 'GitHub 响应超时，请重试。'],
    NETWORK: ['Could not reach the GitHub API. Check the network or try an offline example.', '无法访问 GitHub API，请检查网络或试用离线示例。'],
    CANCELLED: ['Check cancelled.', '已取消检查。'],
    WRONG_RELEASE: ['GitHub returned an unexpected tag. No result was inferred.', 'GitHub 返回了其他版本，无法可靠判断。'],
    IN_PROGRESS: ['An asset has not finished uploading. Check again after the release is complete.', '有附件仍在上传，请在发布完成后重试。'],
    INVALID_RESPONSE: ['GitHub returned an incomplete or unsupported release. Retry later.', '版本数据不完整或格式异常，请稍后重试。'],
    TOO_MANY_ASSETS: ['Too many assets to verify a complete list. No result was inferred.', '附件过多，无法完整核对，未作判断。'],
  };

  function errorMessage(error, lang = 'en') {
    const choice = lang === 'zh' ? 1 : 0;
    let message = errors[error.code]?.[choice] || ['Check failed. Please retry.', '检查失败，请重试。'][choice];
    if (error.detail && ['NOT_FOUND', 'HTTP_ERROR'].includes(error.code)) message += ' (' + error.detail + ')';
    if (error.code === 'RATE_LIMIT' && /^\d{10}$/.test(error.detail)) {
      const time = new Date(Number(error.detail) * 1000).toLocaleTimeString(lang);
      message += choice ? ` 重置时间 ${time}` : ` Resets at ${time}`;
    }
    if (error.line) message = (choice ? '第 ' + error.line + ' 行 · ' : 'Line ' + error.line + ' · ') + message;
    return message;
  }

  function batch(summary, lang = 'en') {
    const zh = lang === 'zh';
    const { total, passed, errors, unmatched, items } = summary;
    return [
      '### ReleaseLens · ' + (zh ? '批量检查' : 'Batch checks') + (summary.imported ? (zh ? ' (本地报告)' : ' (imported report)') : ''),
      '',
      zh ? [total + ' 项', passed + ' 项通过', unmatched + ' 项需复核', errors + ' 项未完成'].join(' · ') :
        [total + ' checks', passed + ' passed', unmatched + ' affected', errors + ' incomplete'].join(' · '),
      '',
      ...items.map(({ input, result, error }, i) => {
        const q = engine.normalize(input);
        const tag = result?.after.tag || q.to;
        const scope = quote(q.repo) + ' · ' + quote(q.from) + ' → ' + quote(tag) +
          (q.file ? ' · ' + quote(q.file) : '');
        return (i + 1) + '. ' + scope + ' · ' + (result ? copy[lang][result.status] : errorMessage(error, lang));
      }),
      '', '> ' + copy[lang].note,
    ].join('\n');
  }

  // Quote formula-like values even when a spreadsheet trims leading whitespace.
  function csv(records) {
    const field = value => {
      const raw = String(value ?? '');
      const safe = /^\s*[=+@-]/u.test(raw) ? "'" + raw : raw;
      return '"' + safe.replaceAll('"', '""') + '"';
    };
    return '\uFEFF' + records.map(fields => fields.map(field).join(',')).join('\r\n') + '\r\n';
  }

  return Object.freeze({ demoInput, demo, markdown, errorMessage, batch, csv });
});
