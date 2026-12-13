// Shared by the local page, CLI and GitHub Action. No I/O in this module.
(function (root, makeEngine) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = makeEngine();
  else root.ReleaseLens = makeEngine();
})(globalThis, function () {
  'use strict';

  class CheckError extends Error {
    constructor(code, detail = '') {
      super(detail ? code + ': ' + detail : code);
      this.name = 'CheckError';
      this.code = code;
      this.detail = detail;
    }
  }

  const fail = (code, detail) => { throw new CheckError(code, detail); };
  const unsafe = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;
  const safeSegment = value => typeof value === 'string' && value.length > 0 &&
    value !== '.' && value !== '..' && !unsafe.test(value) && !/[\\/]/.test(value);

  function decode(value) {
    try { return decodeURIComponent(value); }
    catch { fail('INVALID_URL'); }
  }

  function repository(value) {
    const repo = String(value ?? '').trim().replace(/^https:\/\/github\.com\//i, '').replace(/\/$/, '');
    const parts = repo.split('/');
    if (parts.length !== 2 || !parts.every(safeSegment) ||
        !/^[A-Za-z0-9-]{1,100}\/[A-Za-z0-9_.-]{1,150}$/.test(repo)) fail('INVALID_REPO');
    return repo;
  }

  // Tags may contain slashes, including an encoded slash in the download URL.
  function tag(value) {
    if (typeof value !== 'string' || !value || value.length > 256 || !value.split('/').every(safeSegment) ||
        /[\s~^:?*\[]/u.test(value) || value.includes('..') || value.includes('@{') ||
        value === '@' || value.endsWith('.') || value.split('/').some(s => s.startsWith('.') || s.endsWith('.lock'))) {
      fail('INVALID_TAG');
    }
    return value;
  }

  function filename(value) {
    if (!safeSegment(value) || value.length > 512) fail('INVALID_NAME');
    return value;
  }

  function parseAssetURL(value) {
    const link = String(value ?? '').trim();
    if (link.length > 2048 || unsafe.test(link) || /[?#\\]/.test(link)) fail('INVALID_URL');
    const parts = /^https:\/\/github\.com\/([^/]+\/[^/]+)\/releases\/download\/(.+)\/([^/]+)$/i.exec(link);
    if (!parts) {
      if (/\/releases\/latest\/download\//.test(link)) fail('FLOATING_URL');
      fail('INVALID_URL');
    }
    return { repo: repository(parts[1]), from: tag(decode(parts[2])), file: filename(decode(parts[3])) };
  }

  function normalize(input) {
    const to = tag(String(input.to ?? '').trim() || 'latest');
    if (input.mode === 'release') {
      const repo = repository(input.repo);
      const from = tag(String(input.from ?? '').trim());
      return { mode: 'release', repo, from, to };
    }
    if (input.mode !== 'asset') fail('INVALID_MODE');
    return { mode: 'asset', ...parseAssetURL(input.url), to };
  }

  function releaseURL(repo, version) {
    return `https://github.com/${repository(repo)}/releases/tag/${encodeURIComponent(tag(version))}`;
  }

  function assetURL(repo, version, file) {
    return `https://github.com/${repository(repo)}/releases/download/${encodeURIComponent(tag(version))}/${encodeURIComponent(filename(file))}`;
  }

  function makePredictor(from, to) {
    tag(from);
    tag(to);
    const replacements = new Map([[from, to]]);
    const semantic = /(?:^|[/@_-])(v?)(\d+\.\d+(?:\.\d+)*(?:[-+][0-9A-Za-z.-]+)?)$/;
    const a = semantic.exec(from);
    const b = semantic.exec(to);
    if (a && b) {
      replacements.set(a[2], b[2]);
      if (a[1] && from !== 'v' + a[2]) replacements.set('v' + a[2], 'v' + b[2]);
    }
    // A 1.2 tag must not rewrite 11.2 or 1.2.3. Keep literal names without a version.
    const alternatives = [...replacements.keys()].filter(k => /\d/.test(k))
      .sort((x, y) => y.length - x.length)
      .map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (!alternatives.length) return name => name;
    const boundary = new RegExp('(?<![A-Za-z0-9]|[0-9]\\.)(' + alternatives.join('|') +
      ')(?![A-Za-z0-9]|\\.[0-9])', 'g');
    return name => name.replace(boundary, token => replacements.get(token));
  }

  // Guess conservatively. A delivery format, OS, CPU or accelerator change requires review.
  const familyNames = new Map(Object.entries({
    x86_64: 'x64', amd64: 'x64', aarch64: 'arm64', arm64v8: 'arm64',
    i386: 'x86', i486: 'x86', i586: 'x86', i686: 'x86', ia32: 'x86',
    win32: 'windows', win64: 'windows', win: 'windows', darwin: 'macos', osx: 'macos',
  }));

  function profile(name) {
    const lower = name.toLowerCase().replace(/x86[-_]?64/g, 'x86_64')
      .replace(/arm[-_]64/g, 'arm64').replace(/arm64-v8a/g, 'arm64');
    const ext = (lower.match(/\.(?:tar\.)?[a-z0-9]+$/) || [''])[0];
    const pieces = lower.replace(/x86_64/g, 'amd64').split(/[^a-z0-9]+/).filter(Boolean);
    const canonical = pieces.map(x => familyNames.get(x) || x);
    const important = /^(?:x64|x86|arm|arm64|armhf|armel|armv\d\w*|riscv\d+|ppc\w*|s390x|mips\w*|universal|windows|macos|linux|ubuntu|ios|android|freebsd|alpine|musl|glibc|gnu|msvc|amd|rocm|cpu|cuda|cuda\d+|cudart|vulkan|metal|openvino|sycl|jetpack\d*|unsigned|debug|symbols|portable|cli|installer|setup)$/;
    const features = canonical.filter(piece => important.test(piece)).sort();
    const numbers = canonical.filter(piece => /^\d+$/.test(piece));
    return { text: canonical.join('-'), ext, features: features.join(','), numbers: numbers.join(',') };
  }

  function editDistance(a, b) {
    if (a === b) return 0;
    const row = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      let diagonal = row[0];
      row[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const top = row[j];
        row[j] = Math.min(row[j - 1] + 1, top + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
        diagonal = top;
      }
    }
    return row[b.length];
  }

  function suggestions(expected, added) {
    const wanted = profile(expected);
    if (!wanted.text || /\.(?:sig|asc|sha\d+|md5|digest|pem|blockmap)$/i.test(expected)) return [];
    const candidates = [];
    for (const name of added) {
      const test = profile(name);
      if (test.ext !== wanted.ext || test.features !== wanted.features || test.numbers !== wanted.numbers) continue;
      const longest = Math.max(wanted.text.length, test.text.length);
      if (Math.abs(test.text.length - wanted.text.length) > longest * 0.16) continue;
      const distance = editDistance(wanted.text, test.text);
      if (distance <= longest * 0.16) candidates.push({ name, distance });
    }
    return candidates.sort((a, b) => a.distance - b.distance || a.name.localeCompare(b.name))
      .slice(0, 3).map(item => item.name);
  }

  function validateRelease(release) {
    if (!release || !Array.isArray(release.files)) fail('INVALID_RESPONSE');
    tag(release.tag);
    const names = release.files.map(filename);
    if (new Set(names).size !== names.length) fail('INVALID_RESPONSE');
    return names;
  }

  function compare(query, before, after) {
    const source = validateRelease(before);
    const target = validateRelease(after);
    if (before.tag !== query.from || (query.to !== 'latest' && after.tag !== query.to)) fail('WRONG_RELEASE');
    if (query.mode === 'asset' && !source.includes(query.file)) fail('SOURCE_MISSING', query.file);
    if (!source.length) fail('EMPTY_SOURCE');
    const predict = makePredictor(before.tag, after.tag);
    const available = new Set(target);
    const expected = new Set();
    const rows = source.map(name => {
      const next = predict(name);
      expected.add(next);
      return { name, expected: next, present: available.has(next) };
    });
    const missing = rows.filter(row => !row.present);
    const added = target.filter(name => !expected.has(name));
    const describe = release => ({
      tag: release.tag,
      count: release.files.length,
      prerelease: Boolean(release.prerelease),
      url: releaseURL(query.repo, release.tag),
    });
    // Multiple old filenames can project onto one new file. Keep those counts separate.
    return select({
      repo: query.repo, before: describe(before), after: describe(after),
      matchedTargets: target.length - added.length,
      counts: { matched: rows.length - missing.length, missing: missing.length, added: added.length },
      rows, added,
    }, query.mode === 'asset' ? query.file : null);
  }

  // Inspect another row in the same comparison without another network request.
  function select(result, file = null) {
    const selection = file === null ? null : result.rows.find(row => row.name === file);
    if (file !== null && !selection) fail('SOURCE_MISSING', file);
    const candidates = selection && !selection.present ? suggestions(selection.expected, result.added) : [];
    const status = selection
      ? (selection.present ? 'match' : candidates.length ? 'review' : 'missing')
      : (result.counts.missing ? 'changed' : 'match');
    return { ...result, mode: selection ? 'asset' : 'release', status, selection, candidates };
  }

  return Object.freeze({
    CheckError, repository, tag, filename, parseAssetURL, normalize, assetURL, releaseURL,
    makePredictor, suggestions, compare, select,
  });
});
