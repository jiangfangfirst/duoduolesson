/* 列表页与详情页共用的小工具。不依赖任何框架，file:// 下也能跑。 */
(function () {
  'use strict';

  var VER = window.DH_VER || '';

  /* 数据用 .js 承载（不用 fetch），所以本地双击打开也能读 */
  function load(src, ok, fail) {
    var s = document.createElement('script');
    s.src = src + (VER ? '?v=' + VER : '');
    s.onload = function () { ok(); };
    s.onerror = function () { if (fail) fail(); };
    document.head.appendChild(s);
  }

  function esc(t) {
    return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  /* 排序规则和主程序一致：置顶在前，再按日期倒序 */
  function sortItems(items) {
    return items.slice().sort(function (a, b) {
      if (!!a.flag !== !!b.flag) return a.flag ? -1 : 1;
      var da = a.date || a.updatedAt || '', db = b.date || b.updatedAt || '';
      if (da !== db) return da < db ? 1 : -1;
      return String(a.title).localeCompare(String(b.title), 'zh-CN');
    });
  }

  function subjectLabel(s) { return s || '其他'; }

  /* 科目色：四个已知科目固定色，以后新增科目按名字哈希从调色板取，
     列表页图标、卡片色条、详情页标签共用同一套。 */
  var SUB_COLOR = {
    '数学': '#0e6e72', '物理': '#5b57d6', '英语': '#c2453a', '__none__': '#6b7686'
  };
  var SUB_PALETTE = ['#c88a1f', '#3f7d4f', '#7a4fb5', '#2f6fb0'];
  function subKey(s) { return (s || '') === '' ? '__none__' : s; }
  function subColor(s) {
    var key = subKey(s);
    if (SUB_COLOR[key]) return SUB_COLOR[key];
    var h = 0, i;
    for (i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 9973;
    return SUB_PALETTE[h % SUB_PALETTE.length];
  }

  function subjectClass(s) {
    return s === '数学' ? 'sub-math' : s === '物理' ? 'sub-phys'
         : s === '英语' ? 'sub-eng' : 'sub-none';
  }

  function store(key, val) {
    try {
      if (val === undefined) return localStorage.getItem(key);
      if (val === null) localStorage.removeItem(key);
      else localStorage.setItem(key, val);
    } catch (e) { /* 隐私模式下可能不可用，忽略 */ }
    return null;
  }

  function fail(msg) {
    var el = document.getElementById('fail');
    if (!el) return;
    el.hidden = false;
    el.querySelector('.fail-msg').textContent = msg;
  }

  /* 出框自检：手机上如果内容比屏幕宽，浏览器会把布局视口撑宽，
     整页横向错位、文字左右都被切。开发时用 console.warn 提醒，
     修法是找到那个不肯换行的元素（见 审计_出框.py），不要用
     html{overflow-x:hidden} 兜底 —— 那会改变滚动容器，连带影响懒加载和 sticky。 */
  function watchOverflow() {
    function check() {
      try {
        var sw = window.screen && window.screen.width;
        if (sw && window.innerWidth > sw + 1) {
          console.warn("[课件库] 布局视口被撑宽：innerWidth=" + window.innerWidth
                       + " 屏幕=" + sw + "，说明有元素不肯换行，请跑 审计_出框.py");
        }
      } catch (e) { /* 忽略 */ }
    }
    check();
    window.addEventListener("resize", check);
  }

  window.DH = {
    load: load, esc: esc, sortItems: sortItems,
    subjectLabel: subjectLabel, subjectClass: subjectClass,
    subKey: subKey, subColor: subColor,
    store: store, fail: fail, watchOverflow: watchOverflow
  };
})();
