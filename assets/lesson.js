/* 详情页：课件 / 作业两个视图，答案默认折叠，图片可点开放大 */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var esc = DH.esc, store = DH.store;

  var id = '';
  try { id = new URLSearchParams(location.search).get('id') || ''; } catch (e) { id = ''; }
  if (!/^[A-Za-z0-9_\-]{1,80}$/.test(id)) { DH.fail('链接里的 id 不合法'); return; }

  var L = null, ITEM = null, NEIGH = { prev: null, next: null };
  var tab = 'main';
  var allOn = store('dh_ans') === '1';

  /* ───── 渲染 ───── */
  var GROUPS = [];

  function rangeOf(qs) {
    var a = [], b = [];
    qs.forEach(function (q) {
      var n = parseFloat(q.no);
      if (!isNaN(n)) { a.push(n); b.push(n); }
    });
    if (!a.length) return '';
    var lo = Math.min.apply(null, a), hi = Math.max.apply(null, b);
    return lo === hi ? '第 ' + lo + ' 题' : '第 ' + lo + '–' + hi + ' 题';
  }

  function groups(wantHw) {
    var qs = (L.questions || []).filter(function (q) { return wantHw ? !!q.hw : !q.hw; });
    var out = [];
    if (!wantHw) {
      var bySec = {};
      qs.forEach(function (q) { var k = q.sec || ''; (bySec[k] = bySec[k] || []).push(q); });
      (L.sections || []).forEach(function (s, i) {
        var g = bySec[s.id];
        if (g && g.length) out.push({ kind: 'sec', name: s.name || ('模块 ' + (i + 1)), desc: s.desc || '', qs: g });
      });
      var known = (L.sections || []).map(function (s) { return s.id; });
      var rest = qs.filter(function (q) { return known.indexOf(q.sec || '') < 0; });
      if (rest.length) {
        out.push({ kind: 'sec', name: out.length ? '其他' : '全部题目', desc: '', qs: rest });
      }
      return out;
    }
    /* 份数编号沿用主程序胶囊上的 1、2、3：按 homeworks 数组顺序，不因某份为空而跳号 */
    var ids = (L.homeworks || []).slice();
    qs.forEach(function (q) { if (q.hw && ids.indexOf(q.hw) < 0) ids.push(q.hw); });
    ids.forEach(function (hid, i) {
      var g = qs.filter(function (q) { return q.hw === hid; });
      if (g.length) out.push({ kind: 'hw', name: '作业 ' + (i + 1), desc: '', qs: g });
    });
    return out;
  }

  function card(q) {
    var h = '<article class="q"><div class="q-h">'
      + '<span class="q-no">' + esc(q.no == null ? '' : q.no) + '</span>';
    var sc = parseFloat(q.score);
    if (sc > 0) h += '<span class="q-score">' + (Math.round(sc * 10) / 10) + ' 分</span>';
    if (q.topics && q.topics.length) {
      h += '<div class="q-topics">'
        + q.topics.map(function (t) { return '<span class="q-topic">' + esc(t) + '</span>'; }).join('')
        + '</div>';
    }
    h += '</div><div class="q-body">' + (q.stem || '') + '</div>';
    if (q.ans) {
      h += '<button class="ans-btn" type="button">'
        + '<svg class="ans-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5z"/><path d="M8 9.5h8M8 13.5h5"/></svg>'
        + '<span class="ans-t">查看解析</span></button>'
        + '<div class="q-ans" hidden>' + q.ans + '</div>';
    }
    return h + '</article>';
  }

  function renderBody() {
    var wantHw = tab === 'hw';
    var gs = groups(wantHw);
    GROUPS = gs;
    if (!gs.length) {
      $('content').innerHTML = '<div class="empty"><p class="empty-t">'
        + (wantHw ? '这份课件没有作业题' : '这份课件还没有题目') + '</p></div>';
      renderSub();
      return;
    }
    var html = '';
    gs.forEach(function (g, i) {
      var meta = g.qs.length + ' 题';
      var rg = rangeOf(g.qs);
      if (rg) meta += ' · ' + rg;
      if (g.kind === 'hw') {
        html += '<div class="sec-h hw-h" id="g' + i + '" data-g="' + i + '">'
          + '<svg class="hw-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14v16H5z"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>'
          + '<span class="hw-n">' + esc(g.name) + '</span>'
          + '<span class="hw-meta">' + esc(meta) + '</span></div>';
      } else {
        html += '<h2 class="sec-h" id="g' + i + '" data-g="' + i + '">' + esc(g.name) + '</h2>';
        if (g.desc) html += '<p class="sec-desc">' + esc(g.desc) + '</p>';
      }
      html += g.qs.map(card).join('');
    });
    $('content').innerHTML = html;
    upgradeAudio();
    applyAnswers();
    renderSub();
  }

  /* ───── 分组导航：作业份数 / 模块，吸顶，可跳转 ───── */
  function subOffset() {
    var tb = document.querySelector('.topbar');
    var sn = $('subnav');
    return (tb ? tb.offsetHeight : 0) + (sn && !sn.hidden ? sn.offsetHeight : 0) + 8;
  }

  function syncTopVar() {
    var tb = document.querySelector('.topbar');
    document.documentElement.style.setProperty('--top-h', (tb ? tb.offsetHeight : 56) + 'px');
  }

  function renderSub() {
    var el = $('subnav');
    syncTopVar();
    if (GROUPS.length < 2) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    el.innerHTML = '<div class="subnav-in">' + GROUPS.map(function (g, i) {
      return '<button class="sub' + (i === 0 ? ' on' : '') + '" type="button" data-g="' + i + '">'
        + '<span class="sub-t">' + esc(g.name) + '</span>'
        + '<span class="sub-n">' + g.qs.length + '</span></button>';
    }).join('') + '</div>';
  }

  function markSub(idx) {
    var btns = document.querySelectorAll('#subnav .sub');
    for (var i = 0; i < btns.length; i++) btns[i].classList.toggle('on', i === idx);
    var on = btns[idx];
    if (!on || !on.parentNode || !on.parentNode.scrollTo) return;
    var p = on.parentNode;
    // 第一颗不居中，否则会把容器左边距滚出去、字被切掉
    var want = idx === 0 ? 0 : on.offsetLeft - (p.clientWidth - on.offsetWidth) / 2;
    p.scrollTo({ left: Math.max(0, want), behavior: 'smooth' });
  }

  function spy() {
    if (GROUPS.length < 2) return;
    var lim = subOffset() + 24, cur = 0;
    for (var i = 0; i < GROUPS.length; i++) {
      var h = document.getElementById('g' + i);
      if (h && h.getBoundingClientRect().top <= lim) cur = i;
    }
    markSub(cur);
  }

  var spyTick = false;
  function onScroll() {
    if (spyTick) return;
    spyTick = true;
    window.requestAnimationFrame(function () { spyTick = false; spy(); });
  }

  function renderTabs() {
    var nMain = (L.questions || []).filter(function (q) { return !q.hw; }).length;
    var nHw = (L.questions || []).filter(function (q) { return !!q.hw; }).length;
    if (!nMain || !nHw) {
      $('tabs').hidden = true;
      tab = nHw ? 'hw' : 'main';
      return;
    }
    var nCopy = groups(true).length;
    $('tabs').hidden = false;
    $('tabs').innerHTML =
      '<button class="tab' + (tab === 'main' ? ' on' : '') + '" data-t="main" type="button">课件 ' + nMain + ' 题</button>'
      + '<button class="tab' + (tab === 'hw' ? ' on' : '') + '" data-t="hw" type="button">作业 ' + nHw + ' 题'
      + (nCopy > 1 ? ' · ' + nCopy + ' 份' : '') + '</button>';
  }

  function renderHero() {
    var nQ = (L.questions || []).filter(function (q) { return !q.hw; }).length;
    var meta = [];
    if (L.date) meta.push(esc(L.date));
    meta.push(nQ + ' 题');
    if ((L.sections || []).length) meta.push((L.sections || []).length + ' 个模块');
    var folder = '';
    if (window.DH_INDEX) {
      var f = (DH_INDEX.folders || []).filter(function (x) { return x.id === L.folder; })[0];
      if (f) folder = f.name || '';
    }
    if (folder) meta.unshift(esc(folder));
    $('hero').innerHTML =
      '<div class="hero-brand"><img src="images/logo.png" alt=""><span>多多好学 · 课件库</span></div>'
      + '<div class="hero-top"><span class="tag ' + DH.subjectClass(L.subject) + '"'
      + ' style="--sub:' + DH.subColor(L.subject) + '">'
      + esc(DH.subjectLabel(L.subject)) + '</span></div>'
      + '<h1>' + esc(L.title) + '</h1>'
      + '<div class="hero-meta">' + meta.map(function (m) { return '<span>' + m + '</span>'; }).join('') + '</div>';
    $('ttl').textContent = L.title;
    document.title = L.title;
  }

  var ICON_PREV = '<svg class="pager-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
  var ICON_NEXT = '<svg class="pager-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
  function renderPager() {
    if (!NEIGH.prev && !NEIGH.next) { $('pager').hidden = true; return; }
    $('pager').hidden = false;
    var cell = function (it, k, cls, ic) {
      if (!it) return '<a class="off ' + cls + '">' + ic + '<span class="pager-k">' + k + '</span><span class="pager-t">—</span></a>';
      return '<a class="' + cls + '" href="lesson.html?id=' + encodeURIComponent(it.id) + '">'
        + ic + '<span class="pager-k">' + k + '</span><span class="pager-t">' + esc(it.title) + '</span></a>';
    };
    $('pager').innerHTML = cell(NEIGH.prev, '上一份', 'prev', ICON_PREV)
      + cell(NEIGH.next, '下一份', 'next', ICON_NEXT);
  }

  /* 音频：主程序里是个隐藏 audio 的小胶囊，这里换成真播放器 */
  function upgradeAudio() {
    var chips = document.querySelectorAll('.audio-chip');
    for (var i = 0; i < chips.length; i++) {
      var chip = chips[i];
      var a = chip.querySelector('audio');
      var src = a ? a.getAttribute('src') : chip.getAttribute('data-src');
      if (!src) continue;
      var box = document.createElement('div');
      box.className = 'player';
      var na = document.createElement('audio');
      na.controls = true;
      na.preload = 'none';
      na.src = src;
      box.appendChild(na);
      if (chip.parentNode) chip.parentNode.replaceChild(box, chip);
    }
  }

  /* ───── 答案开关 ───── */
  function setOne(btn, box, on) {
    btn.classList.toggle('on', on);
    var t = btn.querySelector('.ans-t');
    if (t) t.textContent = on ? '收起解析' : '查看解析';
    box.hidden = !on;
  }
  function applyAnswers() {
    var btns = document.querySelectorAll('.ans-btn');
    var any = btns.length > 0;
    $('ansAll').hidden = !any;
    if (!any) return;
    for (var i = 0; i < btns.length; i++) {
      var box = btns[i].nextElementSibling;
      if (box) setOne(btns[i], box, allOn);
    }
    var ansLabel = $('ansAll').querySelector('span');
    if (ansLabel) ansLabel.textContent = allOn ? '隐藏答案' : '显示答案';
    $('ansAll').classList.toggle('on', allOn);
  }

  /* ───── 图片放大 ───── */
  var lb = $('lightbox'), lbImg = $('lbImg'), lbScroll = $('lbScroll');
  var zoomed = false, fitW = 0, tapTimer = null;

  function openLb(src) {
    lbImg.src = src;
    zoomed = false;
    lbImg.style.width = '';
    lbScroll.classList.remove('zoomed');
    lb.classList.add('on');
    document.body.style.overflow = 'hidden';
  }
  function closeLb() {
    lb.classList.remove('on');
    lbImg.removeAttribute('src');
    document.body.style.overflow = '';
    zoomed = false;
  }
  function toggleZoom(e) {
    if (!zoomed) {
      fitW = lbImg.getBoundingClientRect().width || window.innerWidth;
      lbImg.style.width = Math.round(fitW * 2.2) + 'px';
      lbScroll.classList.add('zoomed');
      zoomed = true;
      var px = e.clientX / window.innerWidth, py = e.clientY / window.innerHeight;
      lbScroll.scrollLeft = Math.max(0, lbScroll.scrollWidth * px - window.innerWidth / 2);
      lbScroll.scrollTop = Math.max(0, lbScroll.scrollHeight * py - window.innerHeight / 2);
    } else {
      lbImg.style.width = '';
      lbScroll.classList.remove('zoomed');
      zoomed = false;
      lbScroll.scrollLeft = 0;
      lbScroll.scrollTop = 0;
    }
  }

  function bind() {
    $('content').addEventListener('click', function (e) {
      var btn = e.target.closest('.ans-btn');
      if (btn) {
        var box = btn.nextElementSibling;
        if (box) setOne(btn, box, box.hidden);
        return;
      }
      var img = e.target.closest('.fig img');
      if (img && img.getAttribute('src')) openLb(img.getAttribute('src'));
    });

    $('ansAll').addEventListener('click', function () {
      allOn = !allOn;
      store('dh_ans', allOn ? '1' : '0');
      applyAnswers();
    });

    $('tabs').addEventListener('click', function (e) {
      var b = e.target.closest('.tab');
      if (!b) return;
      tab = b.getAttribute('data-t') || 'main';
      renderTabs();
      renderBody();
      window.scrollTo(0, 0);
      spy();
    });

    $('subnav').addEventListener('click', function (e) {
      var b = e.target.closest('.sub');
      if (!b) return;
      var i = parseInt(b.getAttribute('data-g'), 10);
      var h = document.getElementById('g' + i);
      if (!h) return;
      var y = window.pageYOffset + h.getBoundingClientRect().top - subOffset();
      window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
      markSub(i);
    });

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', function () { syncTopVar(); spy(); });

    $('lbClose').addEventListener('click', closeLb);
    lbScroll.addEventListener('click', function (e) {
      if (tapTimer) { clearTimeout(tapTimer); tapTimer = null; toggleZoom(e); return; }
      tapTimer = setTimeout(function () { tapTimer = null; closeLb(); }, 240);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && lb.classList.contains('on')) closeLb();
    });
  }

  /* ───── 启动 ───── */
  function bootIndex() {
    var I = window.DH_INDEX;
    if (!I || !I.items) { DH.fail('data/index.js 没有内容'); return; }
    var sorted = DH.sortItems(I.items);
    var pos = -1;
    for (var i = 0; i < sorted.length; i++) if (sorted[i].id === id) { pos = i; break; }
    if (pos < 0) { DH.fail('列表里没有这份课件，可能已经删掉了'); return; }
    ITEM = sorted[pos];
    NEIGH.prev = sorted[pos - 1] || null;
    NEIGH.next = sorted[pos + 1] || null;
    store('dh_last', JSON.stringify({ id: id, title: ITEM.title }));
    DH.load('data/l/' + id + '.js', bootLesson, function () { DH.fail('data/l/' + id + '.js 读取失败'); });
  }

  function bootLesson() {
    L = window.DH_LESSON;
    if (!L || !L.questions) { DH.fail('课件内容是空的'); return; }
    renderHero();
    renderTabs();
    renderBody();
    renderPager();
    bind();
    spy();
  }

  DH.watchOverflow();
  DH.load('data/index.js', bootIndex, function () { DH.fail('data/index.js 读取失败'); });
})();
