/* ============================================================
   AI-PM ToolKit — 共享 UI 工具：转义、提示、模态框、徽章、图表
   ============================================================ */

(function (global) {
  'use strict';

  /* ---------- 基础 ---------- */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function $id(id) { return document.getElementById(id); }

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const k in attrs) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'dataset') { for (const d in attrs[k]) node.dataset[d] = attrs[k][d]; }
        else if (k.startsWith('on')) node.addEventListener(k.slice(2), attrs[k]);
        else node.setAttribute(k, attrs[k]);
      }
    }
    (children || []).forEach((c) => { if (c != null) node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return node;
  }

  /* ---------- Toast ---------- */
  function toast(msg, type) {
    const root = $id('toast-root');
    const t = el('div', { class: 'toast ' + (type || '') }, [
      type === 'ok' ? '✓' : type === 'err' ? '✕' : '',
      ' ' + msg,
    ]);
    root.appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; }, 2200);
    setTimeout(() => t.remove(), 2600);
  }

  /* ---------- Modal ---------- */
  function openModal(html, opts) {
    opts = opts || {};
    const root = $id('modal-root');
    const backdrop = el('div', { class: 'modal-backdrop' });
    const modal = el('div', { class: 'modal' + (opts.wide ? ' modal-wide' : ''), html });
    backdrop.appendChild(modal);
    root.appendChild(backdrop);
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeModal(); });
    const closeBtn = modal.querySelector('.modal-close');
    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    return modal;
  }
  function closeModal() {
    const root = $id('modal-root');
    root.innerHTML = '';
  }

  /* ---------- 徽章 ---------- */
  function priorityBadge(p) {
    const map = { P0: 'P0', P1: 'P1', P2: 'P2', P3: 'P3' };
    const icon = { P0: '⛔', P1: '▲', P2: '●', P3: '▽' }[p] || '●';
    return '<span class="badge prio-' + (p || 'p2').toLowerCase() + '">' + icon + ' ' + (map[p] || p || 'P2') + '</span>';
  }

  function stageBadge(key) {
    const s = Store.stageByKey(key);
    return '<span class="badge" style="background:color-mix(in srgb, ' + s.color + ' 16%, transparent);color:' + s.color + '"><span class="dot" style="background:' + s.color + '"></span>' + s.label + '</span>';
  }

  function sentimentBadge(sent) {
    const map = {
      positive: { label: '正面', icon: '☺', cls: 'prio-p3' },
      negative: { label: '负面', icon: '☹', cls: 'prio-p0' },
      neutral: { label: '中性', icon: '—', cls: '' },
    };
    const m = map[sent] || map.neutral;
    return '<span class="badge ' + m.cls + '">' + m.icon + ' ' + m.label + '</span>';
  }

  function sourceBadge(source) {
    return '<span class="tag">' + esc(source || '手动') + '</span>';
  }

  function categoryBadge(cat) {
    const colors = { 功能: 'var(--cat-blue)', 体验: 'var(--cat-orange)', 性能: 'var(--cat-aqua)', 数据: 'var(--cat-violet)', 运营: 'var(--cat-magenta)' };
    const c = colors[cat] || 'var(--text-muted)';
    return '<span class="tag" style="background:color-mix(in srgb, ' + c + ' 14%, transparent);color:' + c + '">' + esc(cat || '功能') + '</span>';
  }

  /* ---------- 图表 ---------- */
  function barChart(rows, opts) {
    // rows: [{label, value, color}]
    opts = opts || {};
    const max = Math.max.apply(null, rows.map((r) => r.value).concat([1]));
    const html = rows.map((r) => {
      const pct = Math.round((r.value / max) * 100);
      return '<div class="bar-row">' +
        '<div class="bar-label" title="' + esc(r.label) + '">' + esc(r.label) + '</div>' +
        '<div class="bar-track"><div class="bar-fill" style="width:' + pct + '%;background:' + (r.color || 'var(--accent)') + '"></div></div>' +
        '<div class="bar-val">' + r.value + '</div>' +
        '</div>';
    }).join('');
    return '<div class="bar-chart">' + html + '</div>';
  }

  function funnelChart(steps, opts) {
    // steps: [{label, value, color}]
    const max = Math.max.apply(null, steps.map((s) => s.value).concat([1]));
    const html = steps.map((s) => {
      const pct = Math.max(18, Math.round((s.value / max) * 100));
      return '<div class="funnel-step" style="width:' + pct + '%;background:' + (s.color || 'var(--accent)') + '">' +
        '<div class="f-label">' + esc(s.label) + '</div>' +
        '<div class="f-val">' + s.value + '</div>' +
        '</div>';
    }).join('');
    return '<div class="funnel">' + html + '</div>';
  }

  function sparkValue(v) { return v; }

  /* ---------- 文本裁剪 ---------- */
  function truncate(s, n) {
    s = String(s || '');
    return s.length > n ? s.slice(0, n) + '…' : s;
  }

  /* ---------- 日期格式化 ---------- */
  function fmtDate(d) {
    if (!d) return '—';
    return String(d).slice(0, 10);
  }
  function relDate(d) {
    if (!d) return '';
    const t = new Date(d + 'T00:00:00');
    if (isNaN(t)) return String(d);
    const diff = Math.floor((Date.now() - t.getTime()) / 86400000);
    if (diff < 0) return -diff + ' 天后';
    if (diff === 0) return '今天';
    if (diff === 1) return '昨天';
    if (diff < 30) return diff + ' 天前';
    return String(d).slice(0, 10);
  }

  /* ---------- 下载文件 ---------- */
  function download(filename, content, mime) {
    const blob = new Blob([content], { type: (mime || 'text/plain') + ';charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: filename });
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 200);
  }

  global.UI = {
    esc, $id, el, toast, openModal, closeModal,
    priorityBadge, stageBadge, sentimentBadge, sourceBadge, categoryBadge,
    barChart, funnelChart, sparkValue, truncate, fmtDate, relDate, download,
  };
})(typeof window !== 'undefined' ? window : globalThis);
