/* ============================================================
   AI-PM ToolKit — 应用入口：路由、导航、全局搜索、主题、初始化
   ============================================================ */

(function (global) {
  'use strict';

  const ROUTES = {
    dashboard: { title: '工作台', desc: 'AI 产品经理一站式业务闭环工作台', render: (c) => Views.dashboard(c) },
    requirements: { title: '需求池', desc: '需求管理：从反馈 / 会议 / 竞品自动流转，结构化沉淀', render: (c) => Views.requirements(c) },
    feedback: { title: '反馈挖掘', desc: '粘贴用户反馈 → AI 聚类 + 提取需求 → 一键入库', render: (c) => Views.feedback(c) },
    meetings: { title: '会议总结', desc: '会议纪要 → AI 摘要 + 行动项 + 决策 + 需求候选', render: (c) => Views.meetings(c) },
    competitors: { title: '竞品分析', desc: '对比矩阵 + AI 差异化洞察', render: (c) => Views.competitors(c) },
    prd: { title: 'PRD 起草', desc: '一键生成结构化 PRD，15 分钟完成起草', render: (c) => Views.prd(c) },
    schedule: { title: '需求排期', desc: '按版本 / 迭代规划需求，形成可执行时间线', render: (c) => Views.schedule(c) },
  };

  const THEME_KEY = 'aiPmToolkit.theme';

  function navigate(name) {
    const route = ROUTES[name] || ROUTES.dashboard;
    const content = document.getElementById('content');
    // 更新导航高亮
    document.querySelectorAll('.nav-item').forEach((n) => {
      n.classList.toggle('is-active', n.dataset.route === name);
    });
    // 更新标题
    document.getElementById('page-title').textContent = route.title;
    document.getElementById('page-desc').textContent = route.desc;
    // 渲染视图
    content.innerHTML = '';
    route.render(content);
    content.scrollTop = 0;

    // 同步 hash，支持深链接 / 书签
    if (location.hash !== '#' + name) {
      try { history.replaceState(null, '', '#' + name); } catch (e) { location.hash = name; }
    }
  }

  function initNav() {
    document.querySelectorAll('.nav-item').forEach((n) => {
      n.addEventListener('click', () => navigate(n.dataset.route));
    });
  }

  function initTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    const prefersDark = global.matchMedia && global.matchMedia('(prefers-color-scheme: dark)').matches;
    const theme = saved || (prefersDark ? 'dark' : 'light');
    applyTheme(theme);
    document.getElementById('btn-theme').addEventListener('click', () => {
      const cur = document.body.getAttribute('data-theme');
      applyTheme(cur === 'dark' ? 'light' : 'dark');
    });
  }

  function applyTheme(theme) {
    document.body.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_KEY, theme);
    document.getElementById('btn-theme').textContent = theme === 'dark' ? '浅色模式' : '深色模式';
  }

  function initGlobalSearch() {
    const input = document.getElementById('global-search');
    input.addEventListener('input', () => { if (input.value.trim()) showSearchResults(input.value.trim()); else closeModal(); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') showSearchResults(input.value.trim()); });
  }

  function showSearchResults(q) {
    const s = Store.get();
    const low = q.toLowerCase();
    const reqs = s.requirements.filter((r) => (r.title + ' ' + (r.description || '') + ' ' + (r.tags || []).join(' ')).toLowerCase().includes(low)).slice(0, 6);
    const fbs = s.feedbacks.filter((f) => f.text.toLowerCase().includes(low)).slice(0, 4);
    const mts = s.meetings.filter((m) => (m.title + ' ' + (m.summary || '')).toLowerCase().includes(low)).slice(0, 4);
    const prds = s.prds.filter((p) => p.title.toLowerCase().includes(low)).slice(0, 4);

    const total = reqs.length + fbs.length + mts.length + prds.length;
    if (!total) { closeModal(); UI.toast('未找到匹配结果', 'err'); return; }

    const group = (label, items, fn) => items.length ? '<div class="field"><label class="small">' + label + '（' + items.length + '）</label>' + items.map((it) => fn(it)).join('') + '</div>' : '';

    const modal = openModal(
      '<div class="modal-head"><div><h3>搜索结果</h3><div class="sub">「' + UI.esc(q) + '」共 ' + total + ' 条结果</div></div><button class="modal-close">✕</button></div>' +
      group('需求', reqs, (r) => '<div class="list-item" data-action="search-req" data-id="' + r.id + '" style="cursor:pointer"><div class="li-body"><div class="li-text bold">' + UI.esc(r.title) + '</div><div class="li-meta">' + UI.priorityBadge(r.priority) + UI.categoryBadge(r.category) + '</div></div><span class="muted">→</span></div>') +
      group('PRD', prds, (p) => '<div class="list-item" data-action="search-prd" data-id="' + p.id + '" style="cursor:pointer"><div class="li-body"><div class="li-text bold">' + UI.esc(p.title) + '</div></div><span class="muted">→</span></div>') +
      group('反馈', fbs, (f) => '<div class="list-item" data-action="search-fb" data-id="' + f.id + '" style="cursor:pointer"><div class="li-body"><div class="li-text">' + UI.esc(UI.truncate(f.text, 50)) + '</div></div><span class="muted">→</span></div>') +
      group('会议', mts, (m) => '<div class="list-item" data-action="search-mt" data-id="' + m.id + '" style="cursor:pointer"><div class="li-body"><div class="li-text bold">' + UI.esc(m.title) + '</div></div><span class="muted">→</span></div>')
    );

    modal.querySelectorAll('[data-action]').forEach((n) => {
      n.addEventListener('click', () => {
        const a = n.dataset.action, id = n.dataset.id;
        closeModal();
        if (a === 'search-req') { ViewState.reqFilter = { q: '', prio: 'all', cat: 'all' }; navigate('requirements'); setTimeout(() => openReqModalFromId(id), 100); }
        else if (a === 'search-prd') { ViewState.prdId = id; navigate('prd'); }
        else if (a === 'search-mt') { ViewState.meetingId = id; navigate('meetings'); }
        else if (a === 'search-fb') { navigate('feedback'); }
      });
    });
  }

  function openReqModalFromId(id) {
    // 复用 views.js 的需求详情
    if (global.__openReqModal) global.__openReqModal(id);
  }

  function initExport() {
    document.getElementById('btn-export-all').addEventListener('click', () => {
      const data = Store.get();
      UI.download('ai-pm-toolkit-data-' + Store.today() + '.json', JSON.stringify(data, null, 2), 'application/json');
      UI.toast('数据已导出', 'ok');
    });
  }

  function initReset() {
    document.getElementById('btn-reset').addEventListener('click', () => {
      if (!confirm('确定要重置为示例数据吗？当前数据将被覆盖。')) return;
      Store.reset();
      ViewState.meetingId = null; ViewState.prdId = null;
      navigate('dashboard');
      UI.toast('已重置为示例数据', 'ok');
    });
  }

  function init() {
    Store.load();
    initTheme();
    initNav();
    initGlobalSearch();
    initExport();
    initReset();
    const initial = (location.hash || '').replace('#', '');
    navigate(ROUTES[initial] ? initial : 'dashboard');
  }

  // 暴露
  global.__route__ = navigate;
  global.__openReqModal = function (id) {
    // 需求详情弹窗由 views.js 提供
    if (global.Views && global.Views._openReqModal) global.Views._openReqModal(id);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(typeof window !== 'undefined' ? window : globalThis);
