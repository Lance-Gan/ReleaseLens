'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const film = params.get('film') === 'demo' ? 'demo' : 'trailer';
  const demo = film === 'demo';
  const zh = params.get('lang') === 'zh';
  const lang = zh ? 'zh' : 'en';
  const data = window.ReleaseLensFilms[film];
  const video = $('video'), list = $('entries'), cover = $('play');
  const local = (en, cn) => zh ? cn : en;
  const text = (id, en, cn) => { $(id).textContent = local(en, cn); };
  const stamp = value => [Math.floor(value / 60), Math.floor(value % 60)].map(n => String(n).padStart(2, '0')).join(':');
  const url = (id, language, time = 0) => {
    const query = new URLSearchParams({ film: id, lang: language });
    // Preserve subsecond cue boundaries when a viewer shares a transcript line.
    if (time > 0) query.set('t', String(Math.floor(time * 1000) / 1000));
    return '?' + query;
  };
  const safeTime = t => Number.isFinite(t) && t >= 0 && t < data.duration ? t : 0;
  const initial = safeTime(Number(params.get('t')));
  const position = () => video.readyState ? Math.min(video.currentTime, data.duration - 0.001) : pending;
  let pending = initial, mode = 'chapters', active = -1;
  document.documentElement.lang = zh ? 'zh-CN' : 'en';
  text('promo-name', 'Product film', '宣传片');
  text('demo-name', 'Walkthrough', '操作演示');
  text('language', '中文', 'English');
  $('language').lang = zh ? 'en' : 'zh-CN';
  text('chapters', 'Chapters', '章节');
  text('transcript', 'Transcript', '文字稿');
  text('try', 'Open the bat example', '打开 bat 示例');
  text('manual-label', 'Copy this link', '请复制链接');
  text('hd', 'Download 1080p', '下载 1080p 视频');
  text('captions', 'Captions (.vtt)', '字幕 (.vtt)');
  if (demo) {
    text('title', 'Check a GitHub release', '核对 GitHub 发布附件');
    text('description', 'Compare two tags of sharkdp/bat, check a digest, then export and reopen a report. Jump to any step using the chapter list or transcript.',
      '对比 sharkdp/bat 的两个版本，核对摘要，再导出并重新打开报告。点击章节或文字稿中的任意一步即可跳转。');
  } else {
    text('title', 'Where did i686 go?', 'i686 安装包去哪了？');
    text('description', 'Two releases of bat, 21 files each. See how changing just the version in an install script can leave it pointing to a missing file.',
      'bat 的两个版本各有 21 个附件。看看为什么只改安装脚本中的版本号，就可能找不到原先的文件。');
  }
  document.title = $('title').textContent + ' · ReleaseLens';
  $('films').setAttribute('aria-label', local('Videos', '选择视频'));
  $('notes').setAttribute('aria-label', local('Video navigation', '视频导航'));
  for (const id of ['trailer', 'demo']) $(id).href = url(id, lang);
  $(film).setAttribute('aria-current', 'page');
  const file = film + '-' + lang;
  const download = 'ReleaseLens-' + (demo ? 'Demo' : 'Trailer') + (zh ? '.zh-CN' : '') + '.mp4';
  $('hd').href = 'https://github.com/Lance-Gan/ReleaseLens/releases/download/v0.4.0/' + download;
  $('captions').href = file + '.vtt';
  $('cover').src = file + '.jpg';
  cover.setAttribute('aria-label', local('Play ', '播放') + $('title').textContent);
  video.setAttribute('aria-label', $('title').textContent);
  // Keep file:// playback independent of browser-specific cross-origin text track rules.
  if (location.protocol !== 'file:') {
    for (const code of ['en', 'zh']) {
      const track = document.createElement('track');
      track.kind = 'subtitles';
      track.label = code === 'en' ? 'English' : '简体中文';
      track.srclang = code === 'en' ? 'en' : 'zh-CN';
      track.src = film + '-' + code + '.vtt';
      video.append(track);
    }
  }

  function uncover() {
    const focused = document.activeElement === cover;
    cover.hidden = true;
    video.controls = true;
    if (focused) video.focus({ preventScroll: true });
  }
  function fallback() {
    uncover();
    text('error', 'Playback is unavailable here. Try the 1080p download or read the transcript.',
      '当前浏览器无法播放。可以下载 1080p 视频或阅读文字稿。');
    $('error').hidden = false;
  }
  function play(time) {
    uncover();
    if (video.readyState) video.currentTime = time;
    else {
      pending = time;
      update(true);
    }
    video.play().catch(error => {
      if (error.name !== 'AbortError' && error.name !== 'NotAllowedError') fallback();
    });
  }
  function update(force = false) {
    const time = position();
    const next = data[mode].findLastIndex(row => row[0] <= time);
    $('language').href = url(film, zh ? 'en' : 'zh', safeTime(time));
    text('share', 'Copy link at ' + stamp(time), '复制 ' + stamp(time) + ' 的链接');
    if (next < 0 || (!force && next === active)) return;
    list.querySelector('[aria-current]')?.removeAttribute('aria-current');
    active = next;
    const item = list.children[active];
    item.firstChild.setAttribute('aria-current', 'time');
    if (force || (!list.matches(':hover') && !list.contains(document.activeElement))) {
      const y = item.offsetTop;
      if (y < list.scrollTop || y + item.offsetHeight > list.scrollTop + list.clientHeight) {
        list.scrollTop = Math.max(0, y - 8);
      }
    }
  }
  function draw(kind) {
    mode = kind;
    const lines = mode === 'lines';
    $('chapters').setAttribute('aria-pressed', String(!lines));
    $('transcript').setAttribute('aria-pressed', String(lines));
    list.classList.toggle('lines', lines);
    list.setAttribute('aria-labelledby', lines ? 'transcript' : 'chapters');
    list.replaceChildren(...data[mode].map(([at, en, cn]) => {
      const row = document.createElement('li');
      const button = document.createElement('button');
      const time = document.createElement('time');
      time.dateTime = 'PT' + at + 'S';
      time.textContent = stamp(at);
      const label = document.createElement('span');
      label.textContent = local(en, cn);
      button.append(time, label);
      button.onclick = () => play(at);
      row.append(button);
      return row;
    }));
    list.scrollTop = 0;
    update(true);
  }
  $('chapters').onclick = () => draw('chapters');
  $('transcript').onclick = () => draw('lines');
  $('share').onclick = async () => {
    const link = 'https://lance-gan.github.io/ReleaseLens/watch/' + url(film, lang, position());
    $('manual').hidden = true;
    $('status').textContent = '';
    try {
      await navigator.clipboard.writeText(link);
      text('status', 'Link copied', '链接已复制');
    } catch {
      $('manual').hidden = false;
      $('address').value = link;
      $('address').select();
    }
  };

  cover.hidden = Boolean(initial);
  video.controls = Boolean(initial);
  cover.onclick = () => play(0);
  video.addEventListener('playing', () => { uncover(); $('error').hidden = true; });
  video.addEventListener('error', fallback);
  video.addEventListener('loadedmetadata', () => {
    if (pending) video.currentTime = pending;
    pending = 0;
    update(true);
  });
  video.addEventListener('timeupdate', () => update());
  draw('chapters');
  video.src = file + '.mp4';
})();
