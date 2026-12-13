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
    value !== '.' && value !== '..' && !/[\uD800-\uDFFF]/u.test(value) && !unsafe.test(value) && !/[\\/]/.test(value);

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
    if (!input || typeof input !== 'object' || Array.isArray(input)) fail('INVALID_MODE');
    if (input.to != null && typeof input.to !== 'string') fail('INVALID_TAG');
    const to = tag(input.to?.trim() || 'latest');
    if (input.mode === 'release') {
      if (typeof input.repo !== 'string') fail('INVALID_REPO');
      if (typeof input.from !== 'string') fail('INVALID_TAG');
      const repo = repository(input.repo);
      const from = tag(String(input.from ?? '').trim());
      return { mode: 'release', repo, from, to };
    }
    if (input.mode !== 'asset') fail('INVALID_MODE');
    if (typeof input.url !== 'string') fail('INVALID_URL');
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
      if (from !== 'v' + a[2]) replacements.set('v' + a[2], 'v' + b[2]);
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
    win: 'windows', darwin: 'macos', osx: 'macos',
  }));

  function profile(name) {
    // win32 can also be a platform label. Do not infer cross-bitness aliases.
    const lower = name.toLowerCase().replace(/x86[-_]?64/g, 'x86_64')
      .replace(/arm[-_]64/g, 'arm64').replace(/arm64-v8a/g, 'arm64');
    const ext = (lower.match(/\.(?:tar\.)?[a-z0-9]+$/) || [''])[0];
    const pieces = lower.replace(/x86_64/g, 'amd64').split(/[^a-z0-9]+/).filter(Boolean);
    const canonical = pieces.map(x => familyNames.get(x) || x);
    const important = /^(?:x64|x86|x32|arm|arm64\w*|armhf|armel|armv\d\w*|riscv\d+\w*|sparc\w*|ppc\w*|s390x|mips\w*|loong\w*|wasm\d*|universal\d*|windows|win32|win64|macos|linux|ubuntu|debian|centos|ios|android|freebsd|openbsd|alpine|fedora|opensuse|nixos|void|archlinux|musl|glibc|gnu|msvc|amd|rocm\d*|cpu|gpu|cuda\d*|cudart|cu\d+|vulkan|metal|opencl|openmp|openvino|directml|sycl|nvidia|tensorrt|jetpack\d*|avx\w*|sse\w*|unsigned|signed|debug|symbols|portable|cli|installer|setup|7z|bz2|zst|gz|zip|xz|dmg|tgz|deb|rpm|tar|mac|apk|pdb|wasm|darwin)$/;
    const features = canonical.filter(piece => important.test(piece)).sort();
    const numbers = canonical.filter(piece => /^\d+$/.test(piece));
    return { text: canonical.join('-'), ext, features: features.join(','), numbers: numbers.join(',') };
  }

  // Trim shared ends first. A path farther than 'limit' from the diagonal cannot
  // be an accepted edit sequence. Use two bounded rows even for long filenames.
  function editDistance(a, b, limit) {
    if (a === b) return 0;
    let start = 0, endA = a.length, endB = b.length;
    while (start < endA && start < endB && a[start] === b[start]) start++;
    while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }
    const m = endA - start, n = endB - start;
    if (!m || !n) return Math.max(m, n);
    if (Math.abs(m - n) > limit) return limit + 1;
    let previous = new Uint16Array(n + 1), current = new Uint16Array(n + 1);
    for (let j = 0; j <= n; j++) previous[j] = j;
    for (let i = 1; i <= m; i++) {
      const first = Math.max(1, i - limit);
      const last = Math.min(n, i + limit);
      current[0] = i;
      if (first > 1) current[first - 1] = limit + 1;
      if (last < n) current[last + 1] = limit + 1;
      let best = limit + 1;
      for (let j = first; j <= last; j++) {
        const cost = a[start + i - 1] === b[start + j - 1] ? 0 : 1;
        current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
        best = Math.min(best, current[j]);
      }
      if (best > limit) return limit + 1;
      const tmp = previous;
      previous = current;
      current = tmp;
    }
    return previous[n];
  }

  function suggestions(expected, added) {
    const wanted = profile(expected);
    if (!wanted.text || /\.(?:sig|asc|sha\d+|md5|digest|pem|blockmap)$/i.test(expected)) return [];
    const candidates = [];
    for (const name of added) {
      const test = profile(name);
      if (name === expected || test.ext !== wanted.ext || test.features !== wanted.features || test.numbers !== wanted.numbers) continue;
      const longest = Math.max(wanted.text.length, test.text.length);
      if (Math.abs(test.text.length - wanted.text.length) > longest * 0.16) continue;
      const limit = Math.floor(longest * 0.16);
      const distance = editDistance(wanted.text, test.text, limit);
      if (distance <= limit) candidates.push({ name, distance });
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
    // Project a small allowlist. No uploader profiles or arbitrary upstream URLs.
    const describe = release => ({
      tag: release.tag,
      count: release.files.length,
      ...(release.publishedAt ? { publishedAt: release.publishedAt } : {}),
      ...(release.info ? { info: release.info } : {}),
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
