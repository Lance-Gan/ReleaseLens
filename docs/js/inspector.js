'use strict';
window.LensInspector = (() => {
  const ui = window.LensUI;
  const { $, node, icon, label, anchor, button, t, copy, bytes } = ui;
  const { tokens, difference, architectureText } = window.LensEvidence;
  const { metadata, describe } = window.LensInventory;
  const core = window.ReleaseLens;
  const inspectionLimit = 64 * 1024 * 1024;
  let generation = 0;

  // Keep the user-supplied digest, local bytes and file path out of reports and storage.
  function checkDigest(name, expected, imported, opener) {
    const modal = $('checksum');
    const input = $('digest-input');
    const status = $('digest-status');
    const picker = $('digest-local');
    function tell(key, valid = '') {
      status.textContent = key ? t(key) : '';
      status.className = valid;
    }
    const chunks = expected.match(/.{8}/g).map(part => node('span', '', part));
    const match = () => {
      const value = input.value.trim().replace(/^sha256:\s*/i, '').toLowerCase();
      chunks.forEach((part, index) => part.classList.toggle('differs',
        /^[\da-f]{64}$/.test(value) && part.textContent.toLowerCase() !== value.slice(8 * index, 8 * (index + 1))));
      if (!value) return tell('');
      if (!/^[\da-f]{64}$/.test(value)) return tell('badDigest', 'unmatched');
      const same = value === expected.toLowerCase();
      tell(same ? 'digestSame' : 'digestDiff', same ? 'added' : 'unmatched');
    };
    generation++;
    tell('');
    $('digest-file').textContent = name;
    $('digest-source').textContent = t(imported ? 'fromReport' : 'digest');
    $('digest-value').replaceChildren(...chunks);
    $('copy-digest').onclick = () => copy(expected);
    $('digest-browse').onclick = () => picker.click();
    input.value = '';
    input.oninput = () => { generation++; match(); };
    picker.onchange = async () => {
      const file = picker.files[0];
      picker.value = '';
      if (!file) return;
      const current = ++generation;
      input.value = '';
      match();
      if (file.size > inspectionLimit) return tell('digestTooLarge', 'unmatched');
      if (!globalThis.crypto?.subtle) return tell('digestUnavailable', 'unmatched');
      tell('checkingDigest');
      try {
        const buffer = await file.arrayBuffer();
        if (current !== generation) return;
        const hash = await crypto.subtle.digest('SHA-256', buffer);
        if (current !== generation) return;
        input.value = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
        match();
        status.append(' · ', file.name);
      } catch {
        if (current === generation) tell('digestUnavailable', 'unmatched');
      }
    };
    modal.onclose = () => {
      generation++;
      input.value = picker.value = '';
      tell('');
      modal.onclose = null;
      if (opener.isConnected) opener.focus({ preventScroll: true });
    };
    modal.showModal();
    input.focus();
  }

  function filename(parts) {
    const code = node('code', 'syntax');
    code.dir = 'ltr';
    for (const { text, type, changed } of parts) {
      const span = node(changed ? 'mark' : 'span', 'tok-' + type, text);
      code.append(span);
    }
    code.title = code.textContent;
    return code;
  }

  function fileLine(kind, caption, parts, href) {
    const line = node('div', 'file-line ' + kind);
    const code = filename(parts);
    const sign = node('span', 'sign', kind === 'lost' ? '−' : kind === 'gain' ? '+' : '·');
    sign.setAttribute('aria-hidden', 'true');
    const actions = node('div', 'line-actions');
    actions.append(button('icon copy-file', t('copyFile'), 'copy', () => copy(code.textContent)));
    if (href) actions.append(button('icon copy-url', t('copyURL'), 'link', () => copy(href, 'urlDone')));
    line.append(sign, node('span', 'caption', t(caption)), code, actions);
    return line;
  }

  function hashControl(name, digest, imported) {
    const group = node('div', 'hash-group');
    const value = digest.slice(7);
    const brief = value.slice(0, 5) + '…' + value.slice(-4);
    const inspect = button('digest-link', brief, null, e => checkDigest(name, value, imported, e.currentTarget));
    label(inspect, brief + ' · ' + t('inspectDigest') + ' · ' + name);
    inspect.title = t('inspectDigest') + ' · ' + value;
    const quick = button('icon hash', t('copyDigest') + ' · ' + name, 'copy', () => copy(value));
    group.append(inspect, quick);
    return group;
  }

  function facts(result, name, target, candidate, imported) {
    const grid = node('table', 'facts');
    const caption = node('caption', 'sr-only', t('metadata'));
    const head = node('thead');
    const labels = node('tr');
    const info = button('icon', t('infoFromName'), 'info', () => ui.toast(t('infoFromName')));
    const key = node('th', 'fact-label', t('metadata'));
    key.scope = 'col';
    key.append(info);
    labels.append(key);
    const columns = [];
    for (const [text, release, title] of [[name, result.before, 'base'], [target, result.after, candidate ? 'candidate' : 'actual']]) {
      const th = node('th');
      th.scope = 'col';
      const ref = anchor(release.url, t(title));
      ref.append(icon('external'));
      ref.title = release.tag + (release.publishedAt ? ' · ' + t('published', ui.date(release.publishedAt)) : '');
      th.append(ref);
      labels.append(th);
      if (!text) { columns.push(null); continue; }
      const parts = tokens(text, release.tag);
      const meta = metadata(release, text);
      const { platform, format } = describe(text);
      const humanSize = node('span', 'measured');
      if (Number.isFinite(meta.size)) {
        const value = button('bytes', bytes(meta.size), null, () => {
          const exact = value.getAttribute('aria-pressed') !== 'true';
          value.setAttribute('aria-pressed', String(exact));
          value.textContent = exact ? meta.size + ' B' : bytes(meta.size);
        });
        value.setAttribute('aria-pressed', 'false');
        value.title = t('rawBytes', meta.size);
        humanSize.append(value);
      }
      columns.push({
        platform: platform === 'other' ? null : platform,
        archToken: architectureText(parts) || null,
        format: format === 'other' ? null : format,
        raw: meta.size,
        size: Number.isFinite(meta.size) ? humanSize : null,
        digest: meta.digest ? hashControl(text, meta.digest, imported) : null,
      });
    }
    const [a, b] = columns.map(col => col?.raw);
    const comparable = Number.isSafeInteger(a) && Number.isSafeInteger(b);
    if (comparable) {
      for (const column of columns) {
        const scale = node('span', 'size-rule');
        const fill = node('span');
        fill.style.width = 100 * column.raw / Math.max(1, a, b) + '%';
        scale.append(fill);
        scale.setAttribute('aria-hidden', 'true');
        column.size.append(scale);
      }
    }
    head.append(labels);
    const body = node('tbody');
    for (const prop of ['platform', 'archToken', 'format', 'size', 'digest']) {
      const row = node('tr', 'fact-' + prop);
      const title = node('th', '', prop === 'digest' ? 'SHA-256' : t(prop));
      title.scope = 'row';
      row.append(title);
      for (const col of columns) {
        const td = node('td');
        if (col?.[prop]) td.append(col[prop]);
        else td.append(node('span', 'unknown', col ? t('unavailable') : '—'));
        row.append(td);
      }
      if (prop === 'archToken' && columns.every(c => c?.archToken) && columns[0][prop] !== columns[1][prop]) {
        row.classList.add('mismatch');
      }
      body.append(row);
      if (prop === 'size' && comparable) {
        const delta = b - a;
        const line = node('tr', 'size-change');
        const title = node('th', '', t('deltaSize'));
        title.scope = 'row';
        const sign = delta > 0 ? '+' : delta < 0 ? '−' : '';
        const value = node('td', '', sign + bytes(Math.abs(delta)));
        value.colSpan = 2;
        value.title = t(candidate ? 'candidateSize' : 'compareSize') + ' · ' + sign + t('rawBytes', Math.abs(delta));
        if (a > 0) {
          const pct = Math.abs(delta / a) * 100;
          const ratio = pct > 0 && pct < 0.1 ? '<0.1' :
            sign + new Intl.NumberFormat(ui.lang, { maximumFractionDigits: 1 }).format(pct);
          value.append(node('span', 'muted', '  (' + ratio + '%)'));
        }
        line.append(title, value);
        body.append(line);
      }
    }
    grid.append(caption, head, body);
    return grid;
  }

  function comparison(left, right, status, result) {
    const group = node('div', 'focus-diff');
    let a = architectureText(left), b = architectureText(right);
    const change = input => input.filter(p => p.changed && p.type !== 'separator').map(p => p.text);
    const first = change(left), second = change(right);
    if (status === 'review') {
      if (!a || !b || a === b) {
        if (first.length !== 1 || second.length !== 1) return null;
        [a, b] = [first[0], second[0]];
      }
    } else {
      // Show this one path between tags. A missing filename says nothing
      // about availability of an entire architecture or platform.
      [a, b] = [result.before.tag, result.after.tag];
    }
    if (a.length + b.length > 23 || Math.max(a.length, b.length) > 15) return null;
    group.append(node('code', 'lhs', a), node('span', 'relation',
      { review: '?', missing: '×', new: '+', match: '→' }[status]), node('code', 'rhs', b));
    group.setAttribute('aria-hidden', 'true');
    return group;
  }

  function detail({ result, selected, row, example, imported, onInspect, seen, onRead, choice = 0, onChoose, onCandidate, onBack }) {
    const added = row.status === 'added';
    const status = added ? 'new' : selected.status;
    const candidates = selected?.candidates || [];
    const candidate = candidates[choice];
    const actual = row.present ? row.expected : candidate;
    const review = !!candidate;
    const outer = node('div', 'detail ' + status);
    const head = node('div', 'detail-head');
    const title = node('h3', 'detail-title', t(status));
    head.append(icon(row.status), title);
    if (candidates.length > 1) {
      const choose = node('select', 'candidate-choice');
      label(choose, t('candidate'));
      for (let i = 0; i < candidates.length; i++) choose.append(new Option(t('candidateOf', i + 1, candidates.length), String(i)));
      choose.value = String(choice);
      choose.onchange = () => onChoose(Number(choose.value));
      head.append(choose);
    } else if (review) head.append(node('span', 'caution', t('uncertain')));
    const hint = example && window.LensExamples[example].file === row.name ? example :
      added ? 'newHintFile' : status + 'Hint';
    const original = tokens(row.name, result.before.tag);
    const expected = tokens(row.expected, result.after.tag);
    const [left, right] = review ? difference(expected, tokens(candidate, result.after.tag)) :
      status === 'match' ? difference(original, expected) : [original, expected];
    const centerpiece = comparison(left, right, status, result);
    outer.append(head);
    if (centerpiece) outer.append(centerpiece);
    const diff = node('div', 'diff');
    if (!added) diff.append(fileLine(review ? 'lost' : 'old', review ? 'expected' : 'base', left));
    if (row.present) diff.append(fileLine('gain', 'actual', right, core.assetURL(result.repo, result.after.tag, row.expected)));
    else diff.append(fileLine(review ? 'gain' : 'lost', review ? 'candidate' : 'expected', right));
    outer.append(diff);
    if (candidate) {
      const source = node('div', 'origin');
      source.append(node('span', '', t('base')), filename(original),
        button('icon', t('copyFile'), 'copy', () => copy(row.name)));
      outer.append(source);
    }
    const explanation = node('p', 'detail-hint', t(hint));
    const health = node('div', 'link-health');
    health.append(icon('link'), node('strong', '', t(added ? 'nameAdded' : row.present ? 'namePresent' : 'nameAbsent')),
      node('span', '', t('untested')));
    outer.append(explanation);
    if (onCandidate) outer.append(button('trace-link', t('locateCandidate'), 'lens', onCandidate));
    if (onBack) outer.append(button('trace-link', t('returnToFile'), 'back', onBack));
    outer.append(facts(result, row.name, actual, candidate, imported), health);

    const foot = node('div', 'detail-bottom');
    const marked = button('read-state', t(seen ? 'read' : 'markRead'), seen ? 'check' : 'audit', onRead);
    marked.setAttribute('aria-pressed', String(seen));
    marked.title = t(seen ? 'unmarkRead' : 'markRead') + ' (V) · ' + t('sessionOnly');
    foot.append(marked);
    if (onInspect && !added) foot.append(button('inspect-url push', t('openAsset'), 'link', () => onInspect(row.name)));
    const link = anchor(result.after.url, t('seeRelease'), onInspect && !added ? '' : 'push');
    link.append(icon('external'));
    foot.append(link);
    outer.append(foot);
    return outer;
  }
  return Object.freeze({ filename, detail });
})();
