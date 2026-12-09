/* 列表页：科目 / 文件夹 / 搜索三层筛选，按月分组，分批加载。
   状态存 sessionStorage，返回时不丢。 */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var esc = DH.esc, sortItems = DH.sortItems, store = DH.store;

  var KEY = 'dh_filter';
  var st = { s: '', f: '', q: '' };
  var DATA = null, FOLDER = {}, ITEMS = [];
  var BLOCKS = [];          // [{t:'mon',label,n} | {t:'card',it}]
  var shown = 0;            // 已渲染到第几个 block
  var PAGE = 12;            // 每批卡片数

  function readState() {
    try {
      var raw = sessionStorage.getItem(KEY);
      if (raw) { var o = JSON.parse(raw); st.s = o.s || ''; st.f = o.f || ''; st.q = o.q || ''; }
    } catch (e) { /* 忽略 */ }
  }
  function writeState() {
    try { sessionStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* 忽略 */ }
  }

  function folderName(id) { return (FOLDER[id] && FOLDER[id].name) || ''; }

  /* 空科目用独立标记，避免和“全部”的空值撞车 */
  function subKey(s) { return (s || '') === '' ? '__none__' : s; }

  function match(it) {
    if (st.s !== '' && subKey(it.subject) !== st.s) return false;
    if (st.f && (it.folder || '') !== st.f) return false;
    if (st.q) {
      var hay = [it.title, folderName(it.folder), it.subject || '', it.date || ''].join(' ').toLowerCase();
      if (hay.indexOf(st.q.toLowerCase()) < 0) return false;
    }
    return true;
  }

  /* ───── 科目图标：彩色背景 + 一个字 ─────
     颜色统一走 DH.subColor（app.js），以后新增科目自动取名字首字 + 调色板配色 */
  function subName(s) { return DH.subjectLabel(s); }
  function subChar(s) { return subName(s).charAt(0); }

  function renderSubs() {
    var subs = DATA.subjects || [];
    var html = '';
    subs.forEach(function (s) {
      var key = subKey(s);
      var n = DATA.items.filter(function (it) { return subKey(it.subject) === key; }).length;
      var on = st.s === key;
      html += '<button class="sub-ic' + (on ? ' on' : '') + '" type="button"'
            + ' data-s="' + esc(key) + '"'
            + ' style="--sub:' + DH.subColor(s) + '"'
            + ' aria-pressed="' + (on ? 'true' : 'false') + '"'
            + ' title="' + esc(subName(s)) + '（' + n + ' 份）"'
            + ' aria-label="' + esc(subName(s)) + ' ' + n + ' 份">'
            + '<span class="sub-ic-t">' + esc(subChar(s)) + '</span></button>';
    });
    $('subjects').innerHTML = html;
  }

  /* ───── 文件夹：和主程序列表页一样，小三角 + 文件夹图标 + 名称 + 数量，默认收起 ───── */
  var FOLD_ICO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><path d="M3 7.6a2 2 0 0 1 2-2h3.8l2 2.2H19a2 2 0 0 1 2 2v7.6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
  var FOLD_ICO_OPEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><path d="M3 17.4V7.6a2 2 0 0 1 2-2h3.8l2 2.2H18a2 2 0 0 1 2 2v1.6"/><path d="M3.2 18.3l2.1-6.3a2 2 0 0 1 1.9-1.4h12.4a1.5 1.5 0 0 1 1.4 2l-1.5 5.6a2 2 0 0 1-1.9 1.5H5.1a1.9 1.9 0 0 1-1.9-1.4z"/></svg>';

  var foldOpen = false;   // 默认收起

  function folderRows() {
    var out = [];
    (DATA.folders || []).forEach(function (f) {
      if (st.s !== '' && subKey(f.subject) !== st.s) return;
      var n = DATA.items.filter(function (it) {
        return (it.folder || '') === f.id && (st.s === '' ? true : subKey(it.subject) === st.s);
      }).length;
      if (n) out.push({ id: f.id, name: f.name || '未命名文件夹', n: n });
    });
    return out;
  }

  function renderFolders() {
    var rows = folderRows();
    var wrap = $('foldwrap');
    if (!rows.length) { wrap.hidden = true; $('folders').innerHTML = ''; return; }
    wrap.hidden = false;

    var sel = null;
    rows.forEach(function (r) { if (r.id === st.f) sel = r; });

    var head = $('foldHead');
    head.setAttribute('aria-expanded', foldOpen ? 'true' : 'false');
    head.classList.toggle('is-open', foldOpen);
    head.classList.toggle('has-sel', !!sel);
    $('foldIco').innerHTML = foldOpen ? FOLD_ICO_OPEN : FOLD_ICO;
    $('foldName').textContent = sel ? sel.name : '文件夹';
    $('foldN').textContent = sel ? sel.n + ' 份' : rows.length + ' 个';

    var html = '';
    rows.forEach(function (r) {
      var on = r.id === st.f;
      html += '<button class="fold-row' + (on ? ' on' : '') + '" type="button"'
            + ' data-f="' + esc(r.id) + '"'
            + ' aria-pressed="' + (on ? 'true' : 'false') + '">'
            + '<span class="fold-ico">' + FOLD_ICO + '</span>'
            + '<span class="fold-name">' + esc(r.name) + '</span>'
            + '<span class="fold-n">' + r.n + '</span></button>';
    });
    $('folders').innerHTML = html;
    $('folders').hidden = !foldOpen;
  }

  /* 月份分组：置顶的单独一组，其余按日期的年月归组 */
  function monthKey(it) {
    var d = it.date || it.updatedAt || '';
    var m = /^(\d{4})-(\d{2})/.exec(d);
    return m ? m[1] + ' 年 ' + (+m[2]) + ' 月' : '未标日期';
  }

  function buildBlocks(rows) {
    var out = [], pinned = [], rest = [];
    rows.forEach(function (it) { (it.flag ? pinned : rest).push(it); });

    function pushGroup(label, arr) {
      if (!arr.length) return;
      out.push({ t: 'mon', label: label, n: arr.length });
      arr.forEach(function (it) { out.push({ t: 'card', it: it }); });
    }
    pushGroup('置顶', pinned);

    var cur = null, buf = [];
    rest.forEach(function (it) {
      var k = monthKey(it);
      if (k !== cur) { if (buf.length) pushGroup(cur, buf); cur = k; buf = []; }
      buf.push(it);
    });
    if (buf.length) pushGroup(cur, buf);
    return out;
  }

  var ICON_PIN = '<svg class="mini-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 17s-6-4.6-6-9.5A6 6 0 0 1 18 7.5C18 12.4 12 17 12 17z"/><circle cx="12" cy="7.5" r="2"/></svg>';
  var ICON_MOD = '<svg class="mini-ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="7" height="7"/><rect x="13" y="4" width="7" height="7"/><rect x="4" y="13" width="7" height="7"/><rect x="13" y="13" width="7" height="7"/></svg>';
  var ICON_Q = '<svg class="mini-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5h11M9 12h11M9 19h7"/><path d="M4 5l1.5 1.5L7 5 5.5 3.5z"/></svg>';
  var ICON_HW = '<svg class="mini-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14v16H5z"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>';

  function cardHtml(it) {
    var fn = folderName(it.folder);
    var l2 = '<span class="card-dot"></span>'
           + '<span class="card-sub">' + esc(DH.subjectLabel(it.subject)) + '</span>'
           + (fn ? '<span>' + esc(fn) + '</span>' : '')
           + (it.date ? '<span>' + esc(it.date) + '</span>' : '');
    var l3 = '';
    if (it.flag) l3 += '<span class="mini mini-pin">' + ICON_PIN + '置顶</span>';
    if (it.s) l3 += '<span class="mini">' + ICON_MOD + esc(it.s) + ' 个模块</span>';
    if (!it.s && !it.flag) l3 += '<span class="mini">' + ICON_Q + esc(it.q) + ' 题</span>';
    return '<a class="card ' + DH.subjectClass(it.subject) + '" style="--sub:' + DH.subColor(it.subject) + '" href="lesson.html?id='
      + encodeURIComponent(it.id) + '">'
      + '<div class="card-main">'
      + '<h3 class="card-t">' + esc(it.title) + '</h3>'
      + '<div class="card-l2">' + l2 + '</div>'
      + '<div class="card-l3">' + l3 + '</div>'
      + '</div>'
      + '<div class="card-side"><div class="card-n">' + esc(it.q) + '</div>'
      + '<div class="card-u">题</div>'
      + (it.h ? '<div class="card-hw">' + ICON_HW + '作业 ' + esc(it.h) + '</div>' : '')
      + '</div></a>';
  }

  var ICON_MON = '<svg class="mon-ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16"/><path d="M3 10h18M8 3v4M16 3v4M7 14h4"/></svg>';
  function monHtml(b) {
    return '<div class="mon-h">' + ICON_MON + esc(b.label) + '<span class="mon-n">' + b.n + ' 份</span></div>';
  }

  /* 分批渲染：滚到底自动续，月份头永远跟着它的第一张卡 */
  function renderMore() {
    var html = '', cards = 0, i = shown;
    while (i < BLOCKS.length) {
      var b = BLOCKS[i];
      if (b.t === 'mon') {
        if (cards >= PAGE) break;          // 这批够了，月头留给下一批
        html += monHtml(b); i++; continue;
      }
      html += cardHtml(b.it); i++; cards++;
      if (cards >= PAGE) break;
    }
    shown = i;
    $('list').insertAdjacentHTML('beforeend', html);

    var total = BLOCKS.filter(function (b) { return b.t === 'card'; }).length;
    var done = BLOCKS.slice(0, shown).filter(function (b) { return b.t === 'card'; }).length;
    if (done >= total) {
      $('more').hidden = true;
    } else {
      $('more').hidden = false;
      $('moreT').textContent = '已显示 ' + done + ' / ' + total + ' 份';
    }
  }

  function renderList() {
    var rows = ITEMS.filter(match);
    $('count').textContent = rows.length;
    var nq = 0, nh = 0;
    rows.forEach(function (it) { nq += (+it.q || 0); nh += (+it.h || 0); });
    $('countQ').textContent = nq;
    $('countH').textContent = nh;

    $('list').innerHTML = '';
    shown = 0;
    BLOCKS = buildBlocks(rows);

    if (!rows.length) {
      $('empty').hidden = false;
      $('more').hidden = true;
      return;
    }
    $('empty').hidden = true;
    renderMore();
  }

  function renderResume() {
    var raw = store('dh_last');
    if (!raw) return;
    var o;
    try { o = JSON.parse(raw); } catch (e) { return; }
    if (!o || !o.id) return;
    if (!DATA.items.some(function (it) { return it.id === o.id; })) return;
    $('resumeT').textContent = o.title || '上次看的课件';
    $('resume').href = 'lesson.html?id=' + encodeURIComponent(o.id);
    $('resume').hidden = false;
  }

  function renderAll() { renderSubs(); renderFolders(); renderList(); }

  function toListTop() {
    var y = $('list').getBoundingClientRect().top + window.pageYOffset - 12;
    window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
  }

  function boot() {
    DATA = window.DH_INDEX;
    if (!DATA || !DATA.items) { DH.fail('data/index.js 没有内容'); return; }
    (DATA.folders || []).forEach(function (f) { FOLDER[f.id] = f; });
    ITEMS = sortItems(DATA.items);
    readState();
    $('q').value = st.q;
    renderAll();
    renderResume();

    $('q').addEventListener('input', function () {
      st.q = this.value.trim();
      writeState();
      renderList();
    });
    /* 科目图标：再点一次已选中的 = 取消筛选（替代原来的「全部」）。
       点完不滚动：下面还要接着选文件夹，页面一跳就把文件夹那一行顶出屏幕了 */
    $('subjects').addEventListener('click', function (e) {
      var b = e.target.closest('.sub-ic');
      if (!b) return;
      var key = b.getAttribute('data-s') || '';
      st.s = (st.s === key) ? '' : key;
      st.f = '';
      writeState();
      renderAll();
    });
    /* 文件夹面板：头部点一下展开 / 收起 */
    $('foldHead').addEventListener('click', function () {
      foldOpen = !foldOpen;
      renderFolders();
    });
    /* 文件夹行：再点一次已选中的 = 取消筛选。
       科目 + 文件夹都选完，筛选结束，这时才把列表顶到屏幕上沿 */
    $('folders').addEventListener('click', function (e) {
      var b = e.target.closest('.fold-row');
      if (!b) return;
      var fid = b.getAttribute('data-f') || '';
      st.f = (st.f === fid) ? '' : fid;
      writeState();
      renderAll();
      toListTop();
    });
    $('reset').addEventListener('click', function () {
      st.s = ''; st.f = ''; st.q = '';
      $('q').value = '';
      writeState();
      renderAll();
    });
    $('moreB').addEventListener('click', renderMore);

    /* 滚到底自动续批 */
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) {
        if (es[0] && es[0].isIntersecting) renderMore();
      }, { rootMargin: '320px 0px' });
      io.observe($('more'));
    }

    /* 回到顶部 */
    var top = $('totop'), tick = false;
    window.addEventListener('scroll', function () {
      if (tick) return;
      tick = true;
      window.requestAnimationFrame(function () {
        tick = false;
        top.classList.toggle('on', window.pageYOffset > 520);
      });
    }, { passive: true });
    top.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  DH.watchOverflow();
  DH.load('data/index.js', boot, function () { DH.fail('data/index.js 读取失败'); });
})();
