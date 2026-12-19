(function (root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build(require('./report.js'), require('./evidence.js'));
  else root.LensInventory = build(root.LensReport, root.LensEvidence);
})(globalThis, function (report, evidence) {
  'use strict';
  const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
  const facets = ['platform', 'cpu', 'format'];
  const platformNames = [
    ['Android', /android/], ['iOS', /(?:^|[-_.])ios\b|\.ipa$/],
    ['Windows', /(?:^|[-_.])(win(?:dows|32|64)?|msvc)(?:[-_.]|$)|\.(?:exe|msi|msix)$/],
    ['macOS', /darwin|macos|osx|apple|\.dmg$|\.pkg$/],
    ['FreeBSD', /freebsd/], ['Linux', /linux|ubuntu|musl|\.deb$|\.rpm$|\.appimage$/],
  ];
  const architectures = [
    ['x64', /(?:^|[-_.])(?:x86[-_]?64|amd64|x64|win64)(?:[-_.]|$)/],
    ['ARM64', /aarch64|arm[-_]?64/], ['x86', /(?:^|[-_.])(?:x86|i[3-6]86|ia32|win32)(?:[-_.]|$)/],
    ['ARM', /arm(?:v[0-9]|hf|el)|(?:^|[-_.])arm(?:[-_.]|$)/], ['RISC-V', /riscv/],
    ['PowerPC', /ppc64/], ['Universal', /universal/],
  ];
  const classify = (name, definitions) => definitions.find(([, regex]) => regex.test(name))?.[0] || 'other';
  function describe(name) {
    const lower = name.toLowerCase();
    return {
      platform: classify(lower, platformNames),
      cpu: classify(lower, architectures),
      format: evidence.extension(lower) || 'other',
    };
  }

  function metadata(release, name) {
    return release.info && Object.hasOwn(release.info, name) ? release.info[name] : {};
  }

  // Use unique published files for both totals. Missing measurements must
  // never look like zero-byte assets, especially on an imported report.
  function totalSize(release) {
    const info = Object.values(release.info || {});
    if (info.length !== release.count) return null;
    let total = 0;
    for (const item of info) {
      if (!Number.isSafeInteger(item?.size) || item.size < 0) return null;
      total += item.size;
      if (!Number.isSafeInteger(total)) return null;
    }
    return total;
  }

  function entries(result) {
    const rows = result.rows.map(row => {
      const before = metadata(result.before, row.name);
      const after = row.present ? metadata(result.after, row.expected) : {};
      const known = Number.isSafeInteger(before.size) && Number.isSafeInteger(after.size);
      return {
        ...row, ...describe(row.name), status: row.present ? 'matched' : 'unmatched',
        size: known ? after.size - before.size : null, before, after,
      };
    });
    for (const name of result.added) {
      rows.push({ name: '', expected: name, present: true, status: 'added', before: {},
        after: metadata(result.after, name), size: null, ...describe(name) });
    }
    return rows.map((row, id) => ({ ...row, id }));
  }

  function filtered(rows, { search = '', group = 'all', sort, dir = 1, ...chosen } = {}) {
    const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const out = rows.filter(row => {
      if (group !== 'all' && row.status !== group) return false;
      if (facets.some(key => chosen[key] && row[key] !== chosen[key])) return false;
      const text = (row.name + ' ' + row.expected).toLowerCase();
      return words.every(word => text.includes(word));
    });
    if (!sort) return out;
    return out.sort((a, b) => {
      if (sort === 'size') {
        if (a.size === null || b.size === null) return Number(a.size === null) - Number(b.size === null);
        return (a.size - b.size) * dir;
      }
      if (sort === 'name' && (!a.name || !b.name)) return Number(!a.name) - Number(!b.name);
      return collator.compare(a[sort], b[sort]) * dir;
    });
  }

  // A missing expected name belongs in its own column, never in the actual target column.
  function csv(result, rows) {
    return report.csv([
      ['repository', 'base_tag', 'target_tag', 'status', 'base_name', 'expected_name', 'target_name',
        'base_bytes', 'target_bytes', 'base_sha256', 'target_sha256'],
      ...rows.map(r => [
        result.repo, result.before.tag, result.after.tag, r.status, r.name, r.name && r.expected,
        r.present ? r.expected : '', r.before.size, r.after.size, r.before.digest, r.after.digest,
      ]),
    ]);
  }
  return Object.freeze({ describe, entries, filtered, metadata, totalSize, facets, csv });
});
