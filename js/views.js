/* ============================================================
   AI-PM ToolKit — 视图层（7 大模块）
   ============================================================ */

(function (global) {
  'use strict';

  const Views = {};
  const ViewState = {
    reqView: 'kanban',   // kanban | list
    reqFilter: { q: '', prio: 'all', cat: 'all' },
    feedbackMode: 'list', // list | cluster
    meetingId: null,
    prdId: null,
    scheduleId: null,
  };

  const { esc, $id, el, toast, openModal, closeModal } = UI;

  // 路由桥接：真实导航由 app.js 注入到 global.__route__
  function route(name) {
    if (global.__route__) global.__route__(name);
  }

  /* ============ 通用 ============ */
  function reqById(id) { return Store.requirementById(id); }
  function prdFor(reqId) { return Store.prdByRequirement(reqId); }
  function fmtScore(r) { return r.score || 0; }

  function emptyState(icon, title, desc, actionHtml) {
    return '<div class="empty"><div class="e-icon">' + icon + '</div>' +
      '<div class="e-title">' + esc(title) + '</div>' +
      '<div class="e-desc">' + esc(desc) + '</div>' +
      (actionHtml || '') + '</div>';
  }

  function stagePill(key) { return UI.stageBadge(key); }

  /* ============ 1. 工作台 ============ */
  Views.dashboard = function (container) {
    const s = Store.get();
    const reqs = s.requirements;
    const byStage = {};
    Store.CONST.STAGES.forEach((st) => { byStage[st.key] = 0; });
    reqs.forEach((r) => { if (byStage[r.status] != null) byStage[r.status]++; });

    const byPrio = { P0: 0, P1: 0, P2: 0, P3: 0 };
    reqs.forEach((r) => { if (byPrio[r.priority] != null) byPrio[r.priority]++; });

    const prds = s.prds.length;
    const scheduled = reqs.filter((r) => r.status === 'scheduled' || r.status === 'developing').length;
    const feedbackTotal = s.feedbacks.length;
    const meetingTotal = s.meetings.length;

    const prioColors = { P0: 'var(--st-critical)', P1: 'var(--st-serious)', P2: 'var(--st-warning)', P3: 'var(--st-good)' };
    const prioRows = ['P0', 'P1', 'P2', 'P3'].map((p) => ({ label: p + ' 级需求', value: byPrio[p], color: prioColors[p] }));

    const stageColors = {};
    Store.CONST.STAGES.forEach((st) => { stageColors[st.key] = st.color; });
    const funnel = Store.CONST.STAGES.map((st) => ({ label: st.label, value: byStage[st.key], color: st.color }));

    const recent = [...reqs].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')).slice(0, 6);

    container.innerHTML = '<div class="view">' +
      // KPI 统计
      '<div class="grid grid-4">' +
        statTile('需求总数', reqs.length, '需求池', '▤', 'var(--cat-blue)', '累计沉淀需求') +
        statTile('待排期', byStage.scheduled, '需求池', '▦', 'var(--cat-violet)', '已确认待安排迭代') +
        statTile('PRD 已起草', prds, 'PRD 起草', '✎', 'var(--cat-orange)', '结构化文档产出') +
        statTile('本周反馈', feedbackTotal, '反馈挖掘', '✉', 'var(--cat-aqua)', '用户反馈待挖掘') +
      '</div>' +

      // 业务闭环
      '<div class="card card-pad mt-24">' +
        '<div class="chart-title">业务闭环 <span class="hint">反馈 + 会议 → 需求 → PRD → 排期，全链路不遗漏</span></div>' +
        '<div class="loop-flow">' +
          loopNode('1', '输入', '反馈 + 会议', feedbackTotal + meetingTotal, '用户反馈与会议纪要沉淀') +
          loopArrow() +
          loopNode('2', '挖掘', '需求池', reqs.length, 'AI 提取结构化需求') +
          loopArrow() +
          loopNode('3', '起草', 'PRD', prds, '一键生成标准文档') +
          loopArrow() +
          loopNode('4', '排期', '迭代排期', scheduled, '关联版本与时间线') +
        '</div>' +
      '</div>' +

      // 漏斗 + 优先级
      '<div class="grid grid-2 mt-16">' +
        '<div class="card chart-card">' +
          '<div class="chart-title">需求阶段分布 <span class="hint">漏斗式流转</span></div>' +
          UI.funnelChart(funnel) +
        '</div>' +
        '<div class="card chart-card">' +
          '<div class="chart-title">优先级分布 <span class="hint">P0 最高</span></div>' +
          UI.barChart(prioRows) +
        '</div>' +
      '</div>' +

      // 最近更新 + 快速操作
      '<div class="grid grid-2 mt-16">' +
        '<div class="card card-pad">' +
          '<div class="chart-title">最近更新需求</div>' +
          (recent.length ? recent.map((r) =>
            '<div class="list-item" style="border:none;border-bottom:1px solid var(--gridline);border-radius:0;padding:10px 0">' +
            '<div class="li-body"><div class="li-text bold" style="margin-bottom:4px">' + esc(r.title) + '</div>' +
            '<div class="li-meta">' + UI.priorityBadge(r.priority) + ' ' + UI.categoryBadge(r.category) + ' ' + stagePill(r.status) + ' <span>· ' + UI.relDate(r.updatedAt) + '</span></div></div>' +
            '<button class="btn btn-secondary btn-sm" data-action="open-req" data-id="' + r.id + '">查看</button>' +
            '</div>').join('') : '<div class="muted">暂无需求</div>') +
        '</div>' +
        '<div class="card card-pad">' +
          '<div class="chart-title">快速上手</div>' +
          '<div class="list-item" style="border:none;padding:10px 0;flex-direction:column;gap:10px">' +
            quickAction('粘贴反馈 / 会议纪要', 'AI 自动提取需求与行动项', 'goto-feedback') +
            quickAction('起草一份 PRD', '结构化模板，15 分钟产出', 'goto-prd') +
            quickAction('查看竞品对比', '自动生成差异化洞察', 'goto-competitors') +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';

    bindDelegated(container);
  };

  function statTile(label, value, sub, icon, color, meta) {
    return '<div class="card stat-card">' +
      '<div class="stat-top"><span class="stat-label">' + esc(label) + '</span>' +
      '<span class="stat-icon" style="background:color-mix(in srgb, ' + color + ' 14%, transparent);color:' + color + '">' + icon + '</span></div>' +
      '<div class="stat-value">' + value + '</div>' +
      '<div class="stat-meta">' + esc(meta || sub) + '</div>' +
    '</div>';
  }

  function loopNode(step, tag, title, count, desc) {
    return '<div class="loop-node"><div class="n-step">' + step + ' · ' + esc(tag) + '</div>' +
      '<div class="n-title">' + esc(title) + '</div>' +
      '<div class="n-count">' + count + '</div>' +
      '<div class="n-desc">' + esc(desc) + '</div></div>';
  }
  function loopArrow() { return '<div class="loop-arrow">→</div>'; }

  function quickAction(title, desc, action) {
    return '<button class="list-item" data-action="' + action + '" style="text-align:left;width:100%;background:var(--surface-2)">' +
      '<div class="li-body"><div class="li-text bold" style="margin-bottom:3px">' + esc(title) + '</div>' +
      '<div class="li-meta">' + esc(desc) + '</div></div><span class="muted">→</span></button>';
  }

  /* ============ 2. 需求池 ============ */
  Views.requirements = function (container) {
    const s = Store.get();
    const f = ViewState.reqFilter;
    let list = s.requirements.filter((r) => {
      if (f.q && !(r.title + ' ' + (r.description || '') + ' ' + (r.tags || []).join(' ')).toLowerCase().includes(f.q.toLowerCase())) return false;
      if (f.prio !== 'all' && r.priority !== f.prio) return false;
      if (f.cat !== 'all' && r.category !== f.cat) return false;
      return true;
    });

    const countInfo = '共 ' + list.length + ' 条' + (list.length !== s.requirements.length ? '（已筛选）' : '');

    container.innerHTML = '<div class="view">' +
      '<div class="section-head">' +
        '<div><h2>需求池</h2><div class="sub">' + countInfo + ' · 需求从反馈 / 会议 / 竞品自动流转而来</div></div>' +
        '<div class="section-actions">' +
          '<button class="btn btn-secondary btn-sm" data-action="req-toggle-view">' + (ViewState.reqView === 'kanban' ? '列表视图' : '看板视图') + '</button>' +
          '<button class="btn btn-primary btn-sm" data-action="req-add">＋ 新建需求</button>' +
        '</div>' +
      '</div>' +

      // 筛选栏
      '<div class="card card-pad" style="margin-bottom:16px;padding:12px 16px">' +
        '<div class="flex gap-8" style="flex-wrap:wrap;align-items:center">' +
          '<input class="input" style="max-width:240px" placeholder="搜索标题 / 描述 / 标签…" value="' + esc(f.q) + '" data-filter="q" />' +
          '<select class="select" style="max-width:130px" data-filter="prio">' +
            '<option value="all"' + (f.prio === 'all' ? ' selected' : '') + '>全部优先级</option>' +
            Store.CONST.PRIORITIES.map((p) => '<option value="' + p + '"' + (f.prio === p ? ' selected' : '') + '>' + p + '</option>').join('') +
          '</select>' +
          '<select class="select" style="max-width:130px" data-filter="cat">' +
            '<option value="all"' + (f.cat === 'all' ? ' selected' : '') + '>全部分类</option>' +
            Store.CONST.CATEGORIES.map((c) => '<option value="' + c + '"' + (f.cat === c ? ' selected' : '') + '>' + c + '</option>').join('') +
          '</select>' +
        '</div>' +
      '</div>' +
      (ViewState.reqView === 'kanban' ? renderKanban(list) : renderReqTable(list)) +
    '</div>';

    bindDelegated(container);

    const q = container.querySelector('[data-filter="q"]');
    q.addEventListener('input', () => { ViewState.reqFilter.q = q.value; Views.requirements(container); q.focus(); });
    const pr = container.querySelector('[data-filter="prio"]');
    pr.addEventListener('change', () => { ViewState.reqFilter.prio = pr.value; Views.requirements(container); });
    const ct = container.querySelector('[data-filter="cat"]');
    ct.addEventListener('change', () => { ViewState.reqFilter.cat = ct.value; Views.requirements(container); });
  };

  function renderKanban(list) {
    const cols = Store.CONST.STAGES.map((st) => {
      const items = list.filter((r) => r.status === st.key);
      return '<div class="kb-col">' +
        '<div class="kb-col-head"><span class="kb-col-title"><span class="dot" style="width:9px;height:9px;border-radius:50%;background:' + st.color + '"></span>' + st.label + '</span>' +
        '<span class="kb-count">' + items.length + '</span></div>' +
        '<div class="kb-list">' +
        (items.length ? items.map((r) =>
          '<div class="kb-card" data-action="open-req" data-id="' + r.id + '">' +
          '<div class="t">' + esc(r.title) + '</div>' +
          '<div class="m">' + UI.priorityBadge(r.priority) + UI.categoryBadge(r.category) + '</div>' +
          '<div class="m mt-8"><span class="muted small">分 ' + fmtScore(r) + '</span>' +
          (r.scheduledVersion ? '<span class="tag">' + esc(r.scheduledVersion) + '</span>' : '') + '</div>' +
          '</div>').join('') : '<div class="muted small" style="padding:8px 6px">拖拽暂未开启，点击上方新建</div>') +
        '</div></div>';
    }).join('');
    return '<div class="kanban">' + cols + '</div>';
  }

  function renderReqTable(list) {
    if (!list.length) return '<div class="card">' + emptyState('▤', '暂无需求', '点击右上角「新建需求」，或从反馈 / 会议中自动提取', '') + '</div>';
    return '<div class="card table-wrap"><table class="tbl">' +
      '<thead><tr><th>需求</th><th>优先级</th><th>分类</th><th>来源</th><th>阶段</th><th>分值</th><th>操作</th></tr></thead>' +
      '<tbody>' + list.map((r) =>
        '<tr>' +
        '<td><div class="bold">' + esc(r.title) + '</div><div class="muted small">' + esc(UI.truncate(r.description || '', 40)) + '</div></td>' +
        '<td>' + UI.priorityBadge(r.priority) + '</td>' +
        '<td>' + UI.categoryBadge(r.category) + '</td>' +
        '<td>' + UI.sourceBadge(r.source) + '</td>' +
        '<td>' + stagePill(r.status) + '</td>' +
        '<td class="num">' + fmtScore(r) + '</td>' +
        '<td><div class="flex gap-8">' +
          '<button class="btn btn-secondary btn-sm" data-action="open-req" data-id="' + r.id + '">详情</button>' +
          (r.status !== 'prd' && r.status !== 'online' && r.status !== 'developing' ? '<button class="btn btn-secondary btn-sm" data-action="req-to-prd" data-id="' + r.id + '">生成PRD</button>' : '') +
        '</div></td>' +
        '</tr>').join('') +
      '</tbody></table></div>';
  }

  function openReqModal(id) {
    const r = id ? reqById(id) : null;
    const isNew = !r;
    const data = r || { title: '', description: '', source: '手动', category: '功能', priority: 'P2', status: 'inbox', tags: [], effort: 3, impact: 7, urgency: 6 };

    openModal(
      '<div class="modal-head"><div><h3>' + (isNew ? '新建需求' : '编辑需求') + '</h3><div class="sub">' + (isNew ? '手动录入，或从反馈/会议自动提取' : 'ID: ' + r.id) + '</div></div>' +
      '<button class="modal-close">✕</button></div>' +
      '<div class="field"><label>需求标题</label><input class="input" id="m-title" value="' + esc(data.title) + '" placeholder="一句话描述需求" /></div>' +
      '<div class="field"><label>详细描述</label><textarea class="textarea" id="m-desc" placeholder="背景、问题、期望…">' + esc(data.description || '') + '</textarea></div>' +
      '<div class="grid grid-2" style="gap:12px">' +
        '<div class="field"><label>分类</label><select class="select" id="m-cat">' + Store.CONST.CATEGORIES.map((c) => '<option' + (data.category === c ? ' selected' : '') + '>' + c + '</option>').join('') + '</select></div>' +
        '<div class="field"><label>优先级</label><select class="select" id="m-prio">' + Store.CONST.PRIORITIES.map((p) => '<option' + (data.priority === p ? ' selected' : '') + '>' + p + '</option>').join('') + '</select></div>' +
        '<div class="field"><label>来源</label><select class="select" id="m-src">' + Store.CONST.SOURCES.map((s) => '<option' + (data.source === s ? ' selected' : '') + '>' + s + '</option>').join('') + '</select></div>' +
        '<div class="field"><label>阶段</label><select class="select" id="m-status">' + Store.CONST.STAGES.map((s) => '<option value="' + s.key + '"' + (data.status === s.key ? ' selected' : '') + '>' + s.label + '</option>').join('') + '</select></div>' +
      '</div>' +
      '<div class="flex gap-8 mt-8" style="align-items:center">' +
        '<button class="btn btn-secondary btn-sm" id="m-ai-score">✦ AI 自动评分</button>' +
        '<span class="muted small" id="m-score-hint">根据影响 × 紧急度自动计算优先级</span>' +
      '</div>' +
      '<div class="modal-foot">' +
        (isNew ? '' : '<button class="btn btn-danger" id="m-del">删除</button>') +
        '<button class="btn btn-secondary" id="m-cancel">取消</button>' +
        '<button class="btn btn-primary" id="m-save">' + (isNew ? '创建' : '保存') + '</button>' +
      '</div>'
    );

    $id('m-cancel').onclick = closeModal;
    $id('m-save').onclick = () => {
      const title = $id('m-title').value.trim();
      if (!title) { toast('请填写需求标题', 'err'); return; }
      const patch = {
        title, description: $id('m-desc').value.trim(),
        category: $id('m-cat').value, priority: $id('m-prio').value,
        source: $id('m-src').value, status: $id('m-status').value,
      };
      if (isNew) { Store.addRequirement(patch); toast('需求已创建', 'ok'); }
      else { Store.updateRequirement(id, patch); toast('需求已更新', 'ok'); }
      closeModal();
      route('requirements');
    };
    $id('m-ai-score').onclick = () => {
      const title = $id('m-title').value.trim() || '新需求';
      const desc = $id('m-desc').value.trim();
      const sc = AI.scoreRequirement(title + '。' + desc, {});
      $id('m-prio').value = sc.priority;
      $id('m-score-hint').textContent = '已评分 ' + sc.score + ' 分 → ' + sc.priority + '（影响 ' + sc.impact + ' / 紧急 ' + sc.urgency + ' / 成本 ' + sc.effort + '）';
      toast('AI 评分完成：' + sc.score + ' 分', 'ok');
    };
    if (!isNew) {
      $id('m-del').onclick = () => {
        Store.deleteRequirement(id);
        closeModal(); toast('已删除', 'ok'); route('requirements');
      };
    }
  }

  function reqToPRD(id) {
    const r = reqById(id);
    if (!r) return;
    const prd = AI.generatePRD(r, {});
    Store.addPRD({ id: prd.id, title: prd.title, requirementId: r.id, version: prd.version, status: 'draft', createdAt: prd.createdAt, author: prd.author, sections: prd.sections });
    Store.updateRequirement(id, { status: 'prd', prdId: prd.id });
    toast('PRD 已生成', 'ok');
    ViewState.prdId = prd.id;
    route('prd');
  }

  /* ============ 3. 反馈挖掘 ============ */
  Views.feedback = function (container) {
    const s = Store.get();
    const mode = ViewState.feedbackMode;

    container.innerHTML = '<div class="view">' +
      '<div class="section-head">' +
        '<div><h2>反馈挖掘</h2><div class="sub">粘贴用户反馈 → AI 聚类 + 提取需求 → 一键入库</div></div>' +
        '<div class="section-actions">' +
          '<button class="btn btn-secondary btn-sm" data-action="fb-mode">' + (mode === 'list' ? '✦ AI 聚类视图' : '返回列表') + '</button>' +
          '<button class="btn btn-primary btn-sm" data-action="fb-add">＋ 录入反馈</button>' +
        '</div>' +
      '</div>' +
      '<div class="card card-pad" style="margin-bottom:18px">' +
        '<div class="chart-title">AI 批量挖掘 <span class="hint">粘贴多条反馈（每条一行或按句号分隔），自动提取需求并聚类</span></div>' +
        '<textarea class="textarea" id="fb-batch" placeholder="例：&#10;App 经常崩溃，无法打开，急需修复&#10;希望能自动聚类用户反馈，减少人工整理&#10;PRD 格式不统一，希望一键生成标准模板"></textarea>' +
        '<div class="flex gap-8 mt-8">' +
          '<button class="btn btn-primary" id="fb-analyze">✦ AI 分析</button>' +
          '<span class="muted small" id="fb-status"></span>' +
        '</div>' +
        '<div id="fb-result"></div>' +
      '</div>' +
      (mode === 'list' ? renderFeedbackList(s.feedbacks) : renderClusters(s.feedbacks)) +
    '</div>';

    bindDelegated(container);

    $id('fb-analyze').onclick = () => {
      const text = $id('fb-batch').value.trim();
      if (!text) { toast('请先粘贴反馈内容', 'err'); return; }
      const status = $id('fb-status');
      status.innerHTML = '<span class="thinking"><span class="spinner dark"></span> AI 分析中…</span>';
      setTimeout(() => {
        const items = text.split(/\n+/).filter((t) => t.trim().length >= 2);
        const allReqs = [];
        items.forEach((line) => {
          const reqs = AI.extractRequirements(line, '用户反馈');
          reqs.forEach((r) => {
            const sentiment = AI.detectSentiment(line);
            allReqs.push(Object.assign(r, { sourceText: line, sentiment }));
          });
        });
        // 去重（相似标题）
        const seen = new Set();
        const unique = allReqs.filter((r) => { const k = r.title; if (seen.has(k)) return false; seen.add(k); return true; });
        renderFbResult($id('fb-result'), unique);
        status.innerHTML = '';
        if (!unique.length) toast('未识别到明确需求，可换更具体的描述', 'err');
      }, 650);
    };
  };

  function renderFbResult(host, reqs) {
    if (!reqs.length) { host.innerHTML = ''; return; }
    host.innerHTML = '<div class="ai-result mt-16">' +
      '<div class="ai-head">✦ 识别出 ' + reqs.length + ' 条需求（点击可入库）</div>' +
      '<div class="item-list">' + reqs.map((r, i) =>
        '<div class="list-item" style="background:var(--surface)">' +
        '<div class="li-body"><div class="li-text bold">' + esc(r.title) + '</div>' +
        '<div class="li-text muted small">' + esc(UI.truncate(r.description, 80)) + '</div>' +
        '<div class="li-meta">' + UI.priorityBadge(r.priority) + UI.categoryBadge(r.category) + ' <span>分 ' + r.score + '</span> <span>· ' + r.reason + '</span></div></div>' +
        '<button class="btn btn-primary btn-sm" data-action="fb-import" data-i="' + i + '" data-host="' + host.id + '">入库</button>' +
        '</div>').join('') + '</div></div>';

    // 保存当前结果到临时变量
    host._pendingReqs = reqs;
  }

  function renderFeedbackList(feedbacks) {
    if (!feedbacks.length) return '<div class="card">' + emptyState('✉', '暂无反馈', '点击右上角「录入反馈」或在上方批量粘贴', '') + '</div>';
    return '<div class="card card-pad"><div class="chart-title">反馈列表 <span class="hint">' + feedbacks.length + ' 条</span></div>' +
      '<div class="item-list">' + feedbacks.map((f) =>
        '<div class="list-item">' +
        '<div class="li-body"><div class="li-text">' + esc(f.text) + '</div>' +
        '<div class="li-meta">' + UI.sentimentBadge(f.sentiment) + ' ' + UI.sourceBadge(f.source) + ' ' + UI.categoryBadge(f.category) +
        '<span>· ' + (f.user ? esc(f.user) + ' · ' : '') + UI.relDate(f.date) + '</span>' +
        (f.requirementIds && f.requirementIds.length ? '<span class="tag">已关联 ' + f.requirementIds.length + ' 条需求</span>' : '') +
        '</div></div>' +
        '<div class="flex gap-8" style="flex-direction:column;align-items:flex-end">' +
          '<button class="btn btn-secondary btn-sm" data-action="fb-to-req" data-id="' + f.id + '">转需求</button>' +
          '<button class="btn btn-ghost btn-sm" data-action="fb-del" data-id="' + f.id + '">删除</button>' +
        '</div></div>').join('') + '</div></div>';
  }

  function renderClusters(feedbacks) {
    const clusters = AI.clusterFeedback(feedbacks);
    if (!clusters.length) return '<div class="card">' + emptyState('✦', '暂无可聚类反馈', '', '') + '</div>';
    return '<div class="card card-pad"><div class="chart-title">AI 聚类结果 <span class="hint">' + clusters.length + ' 个主题簇，按优先级排序</span></div>' +
      '<div class="item-list">' + clusters.map((c) =>
        '<div class="list-item">' +
        '<div class="li-body"><div class="li-text bold">' + esc(c.label) + ' <span class="muted small">· ' + c.count + ' 条反馈</span></div>' +
        '<div class="li-text muted small">主题：' + esc(c.theme) + '</div>' +
        '<div class="li-meta">' + UI.priorityBadge(c.priority) + UI.categoryBadge(c.category) + UI.sentimentBadge(c.sentiment) + '<span>分 ' + c.score + '</span></div>' +
        '<div class="li-meta mt-8"><span class="muted small">' + c.items.slice(0, 3).map((it) => '“' + esc(UI.truncate(it.text, 26)) + '”').join('　') + '</span></div>' +
        '</div>' +
        '<button class="btn btn-primary btn-sm" data-action="cluster-to-req" data-cluster="' + esc(JSON.stringify({ theme: c.theme, category: c.category, priority: c.priority, score: c.score, keywords: c.keywords })) + '">生成需求</button>' +
        '</div>').join('') + '</div></div>';
  }

  function fbToReq(id) {
    const f = Store.get().feedbacks.find((x) => x.id === id);
    if (!f) return;
    const sc = AI.scoreRequirement(f.text, {});
    const r = Store.addRequirement({
      title: AI.makeReqTitle(f.text), description: f.text, source: '用户反馈',
      category: AI.classifyCategory(f.text), priority: sc.priority, score: sc.score,
      impact: sc.impact, urgency: sc.urgency, confidence: sc.confidence, effort: sc.effort,
      feedbackIds: [f.id],
    });
    Store.updateFeedback(id, { requirementIds: (f.requirementIds || []).concat([r.id]) });
    toast('已转为需求', 'ok');
    route('requirements');
  }

  /* ============ 4. 会议总结 ============ */
  Views.meetings = function (container) {
    const s = Store.get();
    if (ViewState.meetingId) {
      renderMeetingDetail(container, ViewState.meetingId);
      return;
    }
    container.innerHTML = '<div class="view">' +
      '<div class="section-head">' +
        '<div><h2>会议总结</h2><div class="sub">粘贴会议纪要 → AI 生成摘要 + 行动项 + 决策 + 需求候选</div></div>' +
        '<div class="section-actions"><button class="btn btn-primary btn-sm" data-action="mt-add">＋ 新建纪要</button></div>' +
      '</div>' +
      (s.meetings.length ? '<div class="item-list">' + s.meetings.map((m) =>
        '<div class="list-item">' +
        '<div class="li-body"><div class="li-text bold">' + esc(m.title) + ' <span class="muted small">· ' + UI.relDate(m.date) + '</span></div>' +
        '<div class="li-text muted small">' + esc(UI.truncate(m.summary || m.rawNotes || '', 90)) + '</div>' +
        '<div class="li-meta">' +
        (m.actionItems && m.actionItems.length ? '<span class="tag">行动项 ' + m.actionItems.length + '</span>' : '') +
        (m.decisions && m.decisions.length ? '<span class="tag">决策 ' + m.decisions.length + '</span>' : '') +
        (m.risks && m.risks.length ? '<span class="tag" style="color:var(--st-critical)">风险 ' + m.risks.length + '</span>' : '') +
        (m.requirementIds && m.requirementIds.length ? '<span class="tag">关联需求 ' + m.requirementIds.length + '</span>' : '') +
        '</div></div>' +
        '<div class="flex gap-8" style="flex-direction:column;align-items:flex-end">' +
          '<button class="btn btn-secondary btn-sm" data-action="mt-open" data-id="' + m.id + '">查看</button>' +
          '<button class="btn btn-ghost btn-sm" data-action="mt-del" data-id="' + m.id + '">删除</button>' +
        '</div></div>').join('') + '</div>' :
        '<div class="card">' + emptyState('◈', '暂无会议纪要', '点击右上角「新建纪要」，粘贴会议记录即可 AI 总结', '') + '</div>') +
    '</div>';
    bindDelegated(container);
  };

  function renderMeetingDetail(container, id) {
    const m = Store.get().meetings.find((x) => x.id === id);
    if (!m) { ViewState.meetingId = null; Views.meetings(container); return; }
    container.innerHTML = '<div class="view">' +
      '<button class="btn btn-ghost btn-sm mb-16" data-action="mt-back">← 返回列表</button>' +
      '<div class="card card-pad mb-16">' +
        '<div class="flex-between"><div><h2 style="font-size:17px">' + esc(m.title) + '</h2>' +
        '<div class="muted small">' + UI.relDate(m.date) + (m.attendees ? ' · ' + esc(m.attendees) : '') + '</div></div>' +
        '<button class="btn btn-secondary btn-sm" data-action="mt-edit" data-id="' + m.id + '">编辑</button></div>' +
        '<div class="ai-result mt-16"><div class="ai-head">✦ AI 摘要</div><div>' + esc(m.summary || '—') + '</div></div>' +
      '</div>' +
      '<div class="grid grid-2">' +
        '<div class="card card-pad"><div class="chart-title">行动项 <span class="hint">一键转需求</span></div>' +
        (m.actionItems && m.actionItems.length ? '<div class="item-list">' + m.actionItems.map((a) =>
          '<div class="list-item" style="border:1px solid var(--border)">' +
          '<div class="li-body"><div class="li-text">' + esc(a.text) + '</div>' +
          '<div class="li-meta">' + (a.owner ? '<span class="tag">@' + esc(a.owner) + '</span>' : '') + (a.due ? '<span>截止 ' + esc(a.due) + '</span>' : '') + '</div></div>' +
          (a.requirementCandidate ? '<button class="btn btn-secondary btn-sm" data-action="act-to-req" data-mid="' + m.id + '" data-act="' + esc(a.text) + '">转需求</button>' : '') +
          '</div>').join('') + '</div>' : '<div class="muted small">无行动项</div>') + '</div>' +
        '<div class="card card-pad"><div class="chart-title">决策与风险</div>' +
        '<div class="field"><label class="small">关键决策</label>' + (m.decisions && m.decisions.length ? '<ul style="padding-left:20px">' + m.decisions.map((d) => '<li class="small" style="margin:4px 0">' + esc(d) + '</li>').join('') + '</ul>' : '<div class="muted small">无</div>') + '</div>' +
        '<div class="field"><label class="small">风险 / 阻塞</label>' + (m.risks && m.risks.length ? '<ul style="padding-left:20px">' + m.risks.map((d) => '<li class="small" style="margin:4px 0;color:var(--st-critical)">' + esc(d) + '</li>').join('') + '</ul>' : '<div class="muted small">无</div>') + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="card card-pad mt-16"><div class="chart-title">需求候选 <span class="hint">AI 从纪要中提取</span></div>' +
      '<div id="mt-candidates">' + renderMeetingCandidates(m) + '</div></div>' +
    '</div>';
    bindDelegated(container);
  }

  function renderMeetingCandidates(m) {
    const cands = m.requirementCandidates || AI.extractRequirements(m.rawNotes || '', '会议');
    if (!cands.length) return '<div class="muted small">未提取到需求候选</div>';
    return '<div class="item-list">' + cands.map((c, i) =>
      '<div class="list-item" style="border:1px solid var(--border)">' +
      '<div class="li-body"><div class="li-text bold">' + esc(c.title) + '</div>' +
      '<div class="li-meta">' + UI.priorityBadge(c.priority) + UI.categoryBadge(c.category) + '<span>分 ' + c.score + '</span></div></div>' +
      '<button class="btn btn-primary btn-sm" data-action="cand-to-req" data-mid="' + m.id + '" data-i="' + i + '">入库</button>' +
      '</div>').join('') + '</div>';
  }

  function openMeetingModal() {
    openModal(
      '<div class="modal-head"><div><h3>新建会议纪要</h3><div class="sub">粘贴会议记录，AI 自动生成摘要与行动项</div></div><button class="modal-close">✕</button></div>' +
      '<div class="field"><label>会议标题</label><input class="input" id="mt-title" placeholder="如：产品周会 · 需求复盘" /></div>' +
      '<div class="grid grid-2" style="gap:12px">' +
        '<div class="field"><label>日期</label><input class="input" type="date" id="mt-date" value="' + Store.today() + '" /></div>' +
        '<div class="field"><label>参会人</label><input class="input" id="mt-att" placeholder="产品 / 研发 / 设计" /></div>' +
      '</div>' +
      '<div class="field"><label>会议记录（原始文本）</label><textarea class="textarea" id="mt-notes" style="min-height:140px" placeholder="粘贴会议纪要原文…"></textarea></div>' +
      '<div id="mt-preview"></div>' +
      '<div class="modal-foot">' +
        '<button class="btn btn-secondary" id="mt-cancel">取消</button>' +
        '<button class="btn btn-secondary" id="mt-analyze">✦ 先 AI 总结</button>' +
        '<button class="btn btn-primary" id="mt-save">保存</button>' +
      '</div>'
    );
    $id('mt-cancel').onclick = closeModal;
    $id('mt-analyze').onclick = () => {
      const notes = $id('mt-notes').value.trim();
      if (!notes) { toast('请先粘贴会议记录', 'err'); return; }
      const res = AI.summarizeMeeting(notes, { attendees: $id('mt-att').value });
      const host = $id('mt-preview');
      host.innerHTML = '<div class="ai-result mt-8"><div class="ai-head">✦ AI 总结预览</div>' +
        '<div class="small">' + esc(res.summary) + '</div>' +
        '<div class="small mt-8">识别 ' + res.stats.actions + ' 项行动项 · ' + res.stats.decisions + ' 条决策 · ' + res.stats.risks + ' 项风险 · ' + res.stats.requirements + ' 条需求候选</div></div>';
      host._meetingRes = res;
    };
    $id('mt-save').onclick = () => {
      const title = $id('mt-title').value.trim();
      const notes = $id('mt-notes').value.trim();
      if (!title || !notes) { toast('请填写标题与会议记录', 'err'); return; }
      const host = $id('mt-preview');
      const res = host._meetingRes || AI.summarizeMeeting(notes, { attendees: $id('mt-att').value });
      const m = Store.addMeeting({
        title, date: $id('mt-date').value, attendees: $id('mt-att').value.trim(),
        rawNotes: notes, summary: res.summary, keywords: res.keywords,
        actionItems: res.actionItems, decisions: res.decisions, risks: res.risks,
        requirementCandidates: res.requirementCandidates, stats: res.stats,
      });
      closeModal();
      toast('会议纪要已保存', 'ok');
      ViewState.meetingId = m.id;
      route('meetings');
    };
  }

  function actToReq(mid, actText) {
    const sc = AI.scoreRequirement(actText, {});
    const r = Store.addRequirement({
      title: AI.makeReqTitle(actText), description: actText, source: '会议',
      category: AI.classifyCategory(actText), priority: sc.priority, score: sc.score,
      impact: sc.impact, urgency: sc.urgency, confidence: sc.confidence, effort: sc.effort,
      meetingIds: [mid],
    });
    const m = Store.get().meetings.find((x) => x.id === mid);
    if (m) Store.updateMeeting(mid, { requirementIds: (m.requirementIds || []).concat([r.id]) });
    toast('已转为需求', 'ok');
    route('requirements');
  }

  /* ============ 5. 竞品分析 ============ */
  Views.competitors = function (container) {
    const s = Store.get();
    const analysis = AI.analyzeCompetitors(s.competitors, Store.FEATURES);

    container.innerHTML = '<div class="view">' +
      '<div class="section-head">' +
        '<div><h2>竞品分析</h2><div class="sub">对比矩阵 + AI 差异化洞察</div></div>' +
        '<div class="section-actions"><button class="btn btn-primary btn-sm" data-action="cp-add">＋ 添加竞品</button></div>' +
      '</div>' +

      '<div class="ai-result mb-16"><div class="ai-head">✦ AI 洞察</div>' +
        (analysis.insights.length ? '<ul style="padding-left:20px">' + analysis.insights.map((i) => '<li class="small" style="margin:4px 0">' + esc(i) + '</li>').join('') + '</ul>' : '<div class="small">添加竞品后生成洞察</div>') +
        '<div class="mt-8"><span class="bold small">建议动作：</span></div>' +
        '<ul style="padding-left:20px">' + analysis.recommendations.map((r) => '<li class="small" style="margin:3px 0">' + esc(r) + '</li>').join('') + '</ul>' +
      '</div>' +

      (s.competitors.length ? renderMatrix(s.competitors) : '<div class="card">' + emptyState('◩', '暂无竞品', '点击右上角「添加竞品」开始对比分析', '') + '</div>') +
    '</div>';
    bindDelegated(container);
  };

  function renderMatrix(competitors) {
    const feats = Store.FEATURES;
    return '<div class="card table-wrap"><table class="tbl matrix-table">' +
      '<thead><tr><th>维度</th>' + competitors.map((c) => '<th>' + esc(c.name) + '<button class="btn btn-ghost btn-sm" data-action="cp-del" data-id="' + c.id + '" title="删除" style="margin-left:4px">✕</button></th>').join('') + '</tr></thead>' +
      '<tbody>' +
      feats.map((f) => '<tr><td class="bold">' + esc(f.label) + '</td>' +
        competitors.map((c) => {
          const v = (c.features && c.features[f.key]) || 'no';
          if (f.key === 'price' || f.key === 'ease' || f.key === 'ai') {
            const val = v === 'yes' ? 100 : v === 'part' ? 55 : 15;
            const color = v === 'yes' ? 'var(--st-good)' : v === 'part' ? 'var(--st-serious)' : 'var(--text-muted)';
            return '<td><div class="cell-bar"><div class="cb-track"><div class="cb-fill" style="width:' + val + '%;background:' + color + '"></div></div><span class="small">' + (v === 'yes' ? '强' : v === 'part' ? '中' : '弱') + '</span></div></td>';
          }
          if (v === 'yes') return '<td class="cell-yes">● 支持</td>';
          if (v === 'part') return '<td class="cell-part">◐ 部分</td>';
          return '<td class="cell-no">○ 无</td>';
        }).join('') + '</tr>').join('') +
      '<tr><td class="bold">优势</td>' + competitors.map((c) => '<td class="small">' + esc((c.strengths || []).join('、')) + '</td>').join('') + '</tr>' +
      '<tr><td class="bold">劣势</td>' + competitors.map((c) => '<td class="small muted">' + esc((c.weaknesses || []).join('、')) + '</td>').join('') + '</tr>' +
      '</tbody></table></div>';
  }

  function openCompetitorModal(id) {
    const c = id ? Store.get().competitors.find((x) => x.id === id) : null;
    const data = c || { name: '', url: '', description: '', strengths: [], weaknesses: [], features: {} };
    const feats = Store.FEATURES;
    openModal(
      '<div class="modal-head"><div><h3>' + (c ? '编辑竞品' : '添加竞品') + '</h3></div><button class="modal-close">✕</button></div>' +
      '<div class="grid grid-2" style="gap:12px">' +
        '<div class="field"><label>名称</label><input class="input" id="cp-name" value="' + esc(data.name) + '" /></div>' +
        '<div class="field"><label>官网</label><input class="input" id="cp-url" value="' + esc(data.url || '') + '" /></div>' +
      '</div>' +
      '<div class="field"><label>一句话描述</label><input class="input" id="cp-desc" value="' + esc(data.description || '') + '" /></div>' +
      '<div class="field"><label>优势（顿号分隔）</label><input class="input" id="cp-strength" value="' + esc((data.strengths || []).join('、')) + '" /></div>' +
      '<div class="field"><label>劣势（顿号分隔）</label><input class="input" id="cp-weak" value="' + esc((data.weaknesses || []).join('、')) + '" /></div>' +
      '<div class="field"><label>功能对比（支持 / 部分 / 无）</label>' +
        '<div class="grid grid-3" style="gap:8px">' + feats.map((f) => {
          const cur = (data.features && data.features[f.key]) || 'no';
          return '<div class="flex gap-8" style="align-items:center;justify-content:space-between;background:var(--surface-2);padding:5px 9px;border-radius:7px">' +
            '<span class="small">' + esc(f.label) + '</span>' +
            '<select class="select" style="width:74px;padding:4px 6px" data-cpfeat="' + f.key + '">' +
            '<option value="yes"' + (cur === 'yes' ? ' selected' : '') + '>支持</option>' +
            '<option value="part"' + (cur === 'part' ? ' selected' : '') + '>部分</option>' +
            '<option value="no"' + (cur === 'no' ? ' selected' : '') + '>无</option>' +
            '</select></div>';
        }).join('') + '</div></div>' +
      '<div class="modal-foot"><button class="btn btn-secondary" id="cp-cancel">取消</button><button class="btn btn-primary" id="cp-save">保存</button></div>'
    );
    $id('cp-cancel').onclick = closeModal;
    $id('cp-save').onclick = () => {
      const name = $id('cp-name').value.trim();
      if (!name) { toast('请填写名称', 'err'); return; }
      const features = {};
      document.querySelectorAll('[data-cpfeat]').forEach((sel) => { features[sel.dataset.cpfeat] = sel.value; });
      const patch = {
        name, url: $id('cp-url').value.trim(), description: $id('cp-desc').value.trim(),
        strengths: $id('cp-strength').value.split(/[、，,]/).map((x) => x.trim()).filter(Boolean),
        weaknesses: $id('cp-weak').value.split(/[、，,]/).map((x) => x.trim()).filter(Boolean),
        features,
      };
      if (c) { Store.updateCompetitor(id, patch); toast('已更新', 'ok'); }
      else { Store.addCompetitor(patch); toast('已添加', 'ok'); }
      closeModal();
      route('competitors');
    };
  }

  /* ============ 6. PRD 起草 ============ */
  Views.prd = function (container) {
    const s = Store.get();
    if (ViewState.prdId) {
      const p = s.prds.find((x) => x.id === ViewState.prdId);
      if (p) { renderPrdDetail(container, p); return; }
      ViewState.prdId = null;
    }
    container.innerHTML = '<div class="view">' +
      '<div class="section-head">' +
        '<div><h2>PRD 起草</h2><div class="sub">从需求一键生成结构化 PRD，15 分钟完成起草</div></div>' +
        '<div class="section-actions"><button class="btn btn-primary btn-sm" data-action="prd-new">＋ 新建 PRD</button></div>' +
      '</div>' +
      (s.prds.length ? '<div class="item-list">' + s.prds.map((p) => {
        const req = reqById(p.requirementId);
        return '<div class="list-item">' +
          '<div class="li-body"><div class="li-text bold">' + esc(p.title) + '</div>' +
          '<div class="li-meta">' + prdStatusBadge(p.status) + '<span>v' + esc(p.version) + '</span><span>· ' + UI.relDate(p.createdAt) + '</span>' +
          (req ? ' · 关联需求：' + esc(req.title) : '') + '</div></div>' +
          '<div class="flex gap-8">' +
            '<button class="btn btn-secondary btn-sm" data-action="prd-open" data-id="' + p.id + '">查看</button>' +
            '<button class="btn btn-secondary btn-sm" data-action="prd-export" data-id="' + p.id + '">导出 MD</button>' +
          '</div></div>';
      }).join('') + '</div>' : '<div class="card">' + emptyState('✎', '暂无 PRD', '点击右上角「新建 PRD」，或从需求池一键生成', '') + '</div>') +
    '</div>';
    bindDelegated(container);
  };

  function prdStatusBadge(st) {
    const map = { draft: ['草稿', 'var(--st-warning)'], review: ['评审中', 'var(--st-serious)'], approved: ['已通过', 'var(--st-good)'] };
    const m = map[st] || map.draft;
    return '<span class="badge" style="background:color-mix(in srgb, ' + m[1] + ' 15%, transparent);color:' + m[1] + '">' + m[0] + '</span>';
  }

  function renderPrdDetail(container, p) {
    // 若 sections 为空，实时生成
    let prd = p;
    if (!prd.sections) {
      const req = reqById(prd.requirementId) || {};
      prd = Object.assign({}, prd, { sections: AI.generatePRD(req, { title: prd.title }).sections });
    }
    const sec = prd.sections || {};
    container.innerHTML = '<div class="view">' +
      '<div class="flex-between mb-16"><button class="btn btn-ghost btn-sm" data-action="prd-back">← 返回列表</button>' +
      '<div class="flex gap-8">' +
        '<select class="select" style="width:110px" id="prd-status">' +
          '<option value="draft"' + (prd.status === 'draft' ? ' selected' : '') + '>草稿</option>' +
          '<option value="review"' + (prd.status === 'review' ? ' selected' : '') + '>评审中</option>' +
          '<option value="approved"' + (prd.status === 'approved' ? ' selected' : '') + '>已通过</option>' +
        '</select>' +
        '<button class="btn btn-secondary btn-sm" data-action="prd-export" data-id="' + prd.id + '">导出 MD</button>' +
      '</div></div>' +
      '<div class="card card-pad"><div class="prd-doc">' + prdDocHtml(prd, sec) + '</div></div>' +
    '</div>';
    bindDelegated(container);
    $id('prd-status').onchange = (e) => { Store.updatePRD(prd.id, { status: e.target.value }); toast('PRD 状态已更新', 'ok'); };
  }

  function prdDocHtml(prd, sec) {
    const users = (sec.users || []).map((u) => '| ' + esc(u.persona) + ' | ' + esc(u.need) + ' | ' + esc(u.scene) + ' |').join('\n');
    const funcs = (sec.funcs || []).map((f) => '- **' + esc(f.priority) + '** ' + esc(f.text)).join('\n');
    const nonFunc = (sec.nonFunc || []).map((n) => '| ' + esc(n.name) + ' | ' + esc(n.spec) + ' |').join('\n');
    const metrics = (sec.metrics || []).map((m) => '| ' + esc(m.metric) + ' | ' + esc(m.baseline) + ' | ' + esc(m.target) + ' |').join('\n');
    const milestones = (sec.milestones || []).map((m) => '- **' + esc(m.phase) + '**：' + esc(m.deliverable) + '（' + esc(m.duration) + '）').join('\n');
    const acceptance = (sec.acceptance || []).map((a) => '- [ ] ' + esc(a)).join('\n');
    const risks = (sec.risks || []).map((r) => '| ' + esc(r.risk) + ' | ' + esc(r.mitigation) + ' |').join('\n');

    return '<h1>' + esc(prd.title) + '</h1>' +
      '<div class="prd-meta">版本 ' + esc(prd.version) + ' · ' + esc(prd.status === 'draft' ? '草稿' : prd.status === 'review' ? '评审中' : '已通过') + ' · 作者 ' + esc(prd.author) + ' · 更新于 ' + esc(prd.createdAt) + '</div>' +
      '<div class="callout">本文档由 AI-PM ToolKit 基于需求自动生成，可在左侧模板基础上二次编辑。目标：将单次 PRD 起草从 2-3 小时缩短至 15 分钟。</div>' +
      '<h2>一、背景</h2><p>' + esc(sec.background || '') + '</p>' +
      '<h2>二、目标</h2><ul>' + (sec.goals || []).map((g) => '<li>' + esc(g) + '</li>').join('') + '</ul>' +
      '<h2>三、目标用户</h2><table><tr><th>用户</th><th>核心需求</th><th>典型场景</th></tr>' + users + '</table>' +
      '<h2>四、用户故事</h2><ul>' + (sec.stories || []).map((s) => '<li>' + esc(s) + '</li>').join('') + '</ul>' +
      '<h2>五、功能需求</h2><ul>' + funcs + '</ul>' +
      '<h2>六、非功能需求</h2><table><tr><th>维度</th><th>要求</th></tr>' + nonFunc + '</table>' +
      '<h2>七、成功指标</h2><table><tr><th>指标</th><th>现状</th><th>目标</th></tr>' + metrics + '</table>' +
      '<h2>八、里程碑</h2><ul>' + milestones + '</ul>' +
      '<h2>九、验收标准</h2><ul class="task-list">' + acceptance + '</ul>' +
      '<h2>十、风险与对策</h2><table><tr><th>风险</th><th>缓解措施</th></tr>' + risks + '</table>';
  }

  function openPrdNewModal() {
    const reqs = Store.get().requirements.filter((r) => !r.prdId);
    openModal(
      '<div class="modal-head"><div><h3>新建 PRD</h3><div class="sub">选择关联需求（可选），AI 自动填充内容</div></div><button class="modal-close">✕</button></div>' +
      '<div class="field"><label>关联需求</label><select class="select" id="prd-req">' +
        '<option value="">— 不关联，手动填写标题 —</option>' +
        reqs.map((r) => '<option value="' + r.id + '">' + esc(r.title) + '（' + r.priority + '）</option>').join('') +
      '</select></div>' +
      '<div class="field"><label>PRD 标题</label><input class="input" id="prd-title" placeholder="文档标题" /></div>' +
      '<div class="field"><label>版本</label><input class="input" id="prd-version" value="V1.0" /></div>' +
      '<div class="modal-foot"><button class="btn btn-secondary" id="prd-cancel">取消</button><button class="btn btn-primary" id="prd-create">✦ AI 生成</button></div>'
    );
    $id('prd-cancel').onclick = closeModal;
    $id('prd-req').onchange = (e) => {
      const r = reqById(e.target.value);
      if (r && !$id('prd-title').value) $id('prd-title').value = r.title;
    };
    $id('prd-create').onclick = () => {
      const reqId = $id('prd-req').value;
      const title = $id('prd-title').value.trim();
      if (!reqId && !title) { toast('请选择需求或填写标题', 'err'); return; }
      const req = reqById(reqId) || {};
      const prd = AI.generatePRD(req, { title: title || req.title, version: $id('prd-version').value.trim() || 'V1.0' });
      Store.addPRD({ id: prd.id, title: prd.title, requirementId: reqId || null, version: prd.version, status: 'draft', createdAt: prd.createdAt, author: prd.author, sections: prd.sections });
      if (reqId) Store.updateRequirement(reqId, { status: 'prd', prdId: prd.id });
      closeModal();
      toast('PRD 已生成', 'ok');
      ViewState.prdId = prd.id;
      route('prd');
    };
  }

  function exportPRD(id) {
    const p = Store.get().prds.find((x) => x.id === id);
    if (!p) return;
    let prd = p;
    if (!prd.sections) { const req = reqById(prd.requirementId) || {}; prd = Object.assign({}, prd, { sections: AI.generatePRD(req, { title: prd.title }).sections }); }
    const md = prdToMarkdown(prd);
    UI.download('PRD_' + (prd.title || 'doc').replace(/[\\/:*?"<>|]/g, '_') + '.md', md, 'text/markdown');
    toast('已导出 Markdown', 'ok');
  }

  function prdToMarkdown(prd) {
    const sec = prd.sections || {};
    const L = [];
    L.push('# ' + prd.title);
    L.push('');
    L.push('> 版本 ' + prd.version + ' | 状态 ' + prd.status + ' | 作者 ' + prd.author + ' | 更新于 ' + prd.createdAt);
    L.push('');
    L.push('## 一、背景\n\n' + (sec.background || ''));
    L.push('## 二、目标\n\n' + (sec.goals || []).map((g) => '- ' + g).join('\n'));
    L.push('## 三、目标用户\n\n| 用户 | 核心需求 | 典型场景 |\n|---|---|---|\n' + (sec.users || []).map((u) => '| ' + u.persona + ' | ' + u.need + ' | ' + u.scene + ' |').join('\n'));
    L.push('## 四、用户故事\n\n' + (sec.stories || []).map((s) => '- ' + s).join('\n'));
    L.push('## 五、功能需求\n\n' + (sec.funcs || []).map((f) => '- [' + f.priority + '] ' + f.text).join('\n'));
    L.push('## 六、非功能需求\n\n| 维度 | 要求 |\n|---|---|\n' + (sec.nonFunc || []).map((n) => '| ' + n.name + ' | ' + n.spec + ' |').join('\n'));
    L.push('## 七、成功指标\n\n| 指标 | 现状 | 目标 |\n|---|---|---|\n' + (sec.metrics || []).map((m) => '| ' + m.metric + ' | ' + m.baseline + ' | ' + m.target + ' |').join('\n'));
    L.push('## 八、里程碑\n\n' + (sec.milestones || []).map((m) => '- ' + m.phase + '：' + m.deliverable + '（' + m.duration + '）').join('\n'));
    L.push('## 九、验收标准\n\n' + (sec.acceptance || []).map((a) => '- [ ] ' + a).join('\n'));
    L.push('## 十、风险与对策\n\n| 风险 | 缓解措施 |\n|---|---|\n' + (sec.risks || []).map((r) => '| ' + r.risk + ' | ' + r.mitigation + ' |').join('\n'));
    return L.join('\n\n');
  }

  /* ============ 7. 需求排期 ============ */
  Views.schedule = function (container) {
    const s = Store.get();
    const statusMap = { planned: ['规划中', 'var(--seq-350)'], active: ['进行中', 'var(--cat-aqua)'], released: ['已发布', 'var(--st-good)'] };

    container.innerHTML = '<div class="view">' +
      '<div class="section-head">' +
        '<div><h2>需求排期</h2><div class="sub">按版本 / 迭代规划需求，形成可执行时间线</div></div>' +
        '<div class="section-actions"><button class="btn btn-primary btn-sm" data-action="sc-add">＋ 新建迭代</button></div>' +
      '</div>' +
      (s.schedules.length ? '<div class="timeline">' + s.schedules.map((sc) => {
        const m = statusMap[sc.status] || statusMap.planned;
        const items = sc.items.map((rid) => reqById(rid)).filter(Boolean);
        return '<div class="tl-item">' +
          '<div class="tl-head">' +
            '<div class="flex gap-8" style="align-items:center"><span class="tl-name">' + esc(sc.name) + '</span>' +
            '<span class="badge" style="background:color-mix(in srgb, ' + m[1] + ' 15%, transparent);color:' + m[1] + '">' + m[0] + '</span></div>' +
            '<div class="tl-dates">' + esc(sc.startDate) + ' → ' + esc(sc.endDate) + '</div>' +
            '<div class="flex gap-8"><button class="btn btn-secondary btn-sm" data-action="sc-edit" data-id="' + sc.id + '">编辑</button></div>' +
          '</div>' +
          '<div class="tl-body">' +
            (items.length ? items.map((r) => '<div class="kb-card" style="min-width:200px" data-action="open-req" data-id="' + r.id + '"><div class="t" style="font-size:12.5px">' + esc(r.title) + '</div><div class="m">' + UI.priorityBadge(r.priority) + '</div></div>').join('') : '<span class="muted small">暂无需求，编辑迭代可添加</span>') +
          '</div>' +
          (sc.notes ? '<div style="padding:0 16px 12px" class="muted small">备注：' + esc(sc.notes) + '</div>' : '') +
        '</div>';
      }).join('') + '</div>' : '<div class="card">' + emptyState('▦', '暂无迭代', '点击右上角「新建迭代」，为需求安排版本与时间', '') + '</div>') +
    '</div>';
    bindDelegated(container);
  };

  function openScheduleModal(id) {
    const sc = id ? Store.get().schedules.find((x) => x.id === id) : null;
    const data = sc || { name: '', startDate: Store.today(), endDate: Store.today(), status: 'planned', items: [], notes: '' };
    const reqs = Store.get().requirements;
    openModal(
      '<div class="modal-head"><div><h3>' + (sc ? '编辑迭代' : '新建迭代') + '</h3><div class="sub">为需求安排版本与时间</div></div><button class="modal-close">✕</button></div>' +
      '<div class="field"><label>迭代名称</label><input class="input" id="sc-name" value="' + esc(data.name) + '" placeholder="如：V1.2 体验增强" /></div>' +
      '<div class="grid grid-2" style="gap:12px">' +
        '<div class="field"><label>开始日期</label><input class="input" type="date" id="sc-start" value="' + esc(data.startDate) + '" /></div>' +
        '<div class="field"><label>结束日期</label><input class="input" type="date" id="sc-end" value="' + esc(data.endDate) + '" /></div>' +
        '<div class="field"><label>状态</label><select class="select" id="sc-status">' +
          '<option value="planned"' + (data.status === 'planned' ? ' selected' : '') + '>规划中</option>' +
          '<option value="active"' + (data.status === 'active' ? ' selected' : '') + '>进行中</option>' +
          '<option value="released"' + (data.status === 'released' ? ' selected' : '') + '>已发布</option>' +
        '</select></div>' +
        '<div class="field"><label>备注</label><input class="input" id="sc-notes" value="' + esc(data.notes || '') + '" /></div>' +
      '</div>' +
      '<div class="field"><label>纳入本迭代的需求（多选）</label>' +
        '<div style="max-height:200px;overflow-y:auto;border:1px solid var(--border);border-radius:9px;padding:10px">' +
        reqs.map((r) => '<label class="flex gap-8" style="align-items:center;padding:4px 0;cursor:pointer"><input type="checkbox" data-screq value="' + r.id + '"' + ((data.items || []).indexOf(r.id) >= 0 ? ' checked' : '') + '><span class="small">' + esc(r.title) + '</span><span class="muted small">' + r.priority + '</span></label>').join('') +
        '</div></div>' +
      '<div class="modal-foot"><button class="btn btn-secondary" id="sc-cancel">取消</button><button class="btn btn-primary" id="sc-save">保存</button></div>'
    );
    $id('sc-cancel').onclick = closeModal;
    $id('sc-save').onclick = () => {
      const name = $id('sc-name').value.trim();
      if (!name) { toast('请填写迭代名称', 'err'); return; }
      const items = [];
      document.querySelectorAll('[data-screq]:checked').forEach((cb) => items.push(cb.value));
      const patch = { name, startDate: $id('sc-start').value, endDate: $id('sc-end').value, status: $id('sc-status').value, notes: $id('sc-notes').value.trim(), items };
      if (sc) { Store.updateSchedule(id, patch); toast('已更新', 'ok'); }
      else { Store.addSchedule(patch); toast('已创建', 'ok'); }
      // 更新需求状态与版本
      items.forEach((rid) => Store.updateRequirement(rid, { scheduledVersion: name, status: Store.get().requirements.find((r) => r.id === rid).status === 'prd' ? 'scheduled' : Store.get().requirements.find((r) => r.id === rid).status }));
      closeModal();
      route('schedule');
    };
  }

  /* ============ 事件委托 ============ */
  function bindDelegated(container) {
    const handler = (e) => {
      const t = e.target.closest('[data-action]');
      if (!t || !container.contains(t)) return;
      const a = t.dataset.action;
      const id = t.dataset.id;
      switch (a) {
        // 工作台
        case 'open-req': openReqModal(id); break;
        case 'goto-feedback': route('feedback'); break;
        case 'goto-prd': route('prd'); break;
        case 'goto-competitors': route('competitors'); break;
        // 需求
        case 'req-add': openReqModal(null); break;
        case 'req-toggle-view': ViewState.reqView = ViewState.reqView === 'kanban' ? 'list' : 'kanban'; route('requirements'); break;
        case 'req-to-prd': reqToPRD(id); break;
        // 反馈
        case 'fb-add': openFeedbackModal(); break;
        case 'fb-mode': ViewState.feedbackMode = ViewState.feedbackMode === 'list' ? 'cluster' : 'list'; route('feedback'); break;
        case 'fb-to-req': fbToReq(id); break;
        case 'fb-del': Store.deleteFeedback(id); toast('已删除', 'ok'); route('feedback'); break;
        case 'fb-import': {
          const host = document.getElementById(t.dataset.host);
          const req = host && host._pendingReqs ? host._pendingReqs[+t.dataset.i] : null;
          if (req) {
            const r = Store.addRequirement({ title: req.title, description: req.description, source: '用户反馈', category: req.category, priority: req.priority, score: req.score, impact: req.impact, urgency: req.urgency, confidence: req.confidence, effort: req.effort });
            const fb = Store.addFeedback({ text: req.sourceText || req.description, source: '用户反馈', sentiment: req.sentiment || 'neutral', keywords: req.keywords, category: req.category, requirementIds: [r.id] });
            toast('需求已入库', 'ok');
            t.disabled = true; t.textContent = '已入库';
            setTimeout(() => route('requirements'), 500);
          }
          break;
        }
        case 'cluster-to-req': {
          const d = JSON.parse(t.dataset.cluster);
          const r = Store.addRequirement({ title: d.theme, description: 'AI 聚类主题：' + (d.keywords || []).join('、'), source: '用户反馈', category: d.category, priority: d.priority, score: d.score, impact: 7, urgency: 6, confidence: 0.7, effort: 3 });
          toast('已生成需求', 'ok'); route('requirements'); break;
        }
        // 会议
        case 'mt-add': openMeetingModal(); break;
        case 'mt-open': ViewState.meetingId = id; route('meetings'); break;
        case 'mt-back': ViewState.meetingId = null; route('meetings'); break;
        case 'mt-del': Store.deleteMeeting(id); toast('已删除', 'ok'); route('meetings'); break;
        case 'mt-edit': { const m = Store.get().meetings.find((x) => x.id === id); if (m) openMeetingEditModal(m); break; }
        case 'act-to-req': actToReq(t.dataset.mid, t.dataset.act); break;
        case 'cand-to-req': {
          const m = Store.get().meetings.find((x) => x.id === t.dataset.mid);
          const cand = (m && (m.requirementCandidates || AI.extractRequirements(m.rawNotes || '', '会议'))[+t.dataset.i]) || null;
          if (cand) { actToReq(t.dataset.mid, cand.description || cand.title); }
          break;
        }
        // 竞品
        case 'cp-add': openCompetitorModal(null); break;
        case 'cp-del': Store.deleteCompetitor(id); toast('已删除', 'ok'); route('competitors'); break;
        // PRD
        case 'prd-new': openPrdNewModal(); break;
        case 'prd-open': ViewState.prdId = id; route('prd'); break;
        case 'prd-back': ViewState.prdId = null; route('prd'); break;
        case 'prd-export': exportPRD(id); break;
        // 排期
        case 'sc-add': openScheduleModal(null); break;
        case 'sc-edit': openScheduleModal(id); break;
        default: break;
      }
    };
    // 移除旧监听避免重复
    if (container._handler) container.removeEventListener('click', container._handler);
    container.addEventListener('click', handler);
    container._handler = handler;
  }

  function openFeedbackModal() {
    openModal(
      '<div class="modal-head"><div><h3>录入反馈</h3></div><button class="modal-close">✕</button></div>' +
      '<div class="field"><label>反馈内容</label><textarea class="textarea" id="fb-text" placeholder="用户原话…"></textarea></div>' +
      '<div class="grid grid-2" style="gap:12px">' +
        '<div class="field"><label>来源</label><select class="select" id="fb-src"><option>应用商店</option><option>客服</option><option>问卷</option><option>NPS</option><option>社群</option></select></div>' +
        '<div class="field"><label>用户</label><input class="input" id="fb-user" placeholder="可选" /></div>' +
      '</div>' +
      '<div class="modal-foot"><button class="btn btn-secondary" id="fb-cancel">取消</button><button class="btn btn-primary" id="fb-save">保存</button></div>'
    );
    $id('fb-cancel').onclick = closeModal;
    $id('fb-save').onclick = () => {
      const text = $id('fb-text').value.trim();
      if (!text) { toast('请填写反馈内容', 'err'); return; }
      Store.addFeedback({ text, source: $id('fb-src').value, user: $id('fb-user').value.trim(), sentiment: AI.detectSentiment(text), keywords: AI.extractKeywords(text, 6), category: AI.classifyCategory(text) });
      closeModal(); toast('反馈已录入', 'ok'); route('feedback');
    };
  }

  function openMeetingEditModal(m) {
    openModal(
      '<div class="modal-head"><div><h3>编辑会议纪要</h3></div><button class="modal-close">✕</button></div>' +
      '<div class="field"><label>标题</label><input class="input" id="mt-title" value="' + esc(m.title) + '" /></div>' +
      '<div class="field"><label>原始记录</label><textarea class="textarea" id="mt-notes" style="min-height:140px">' + esc(m.rawNotes || '') + '</textarea></div>' +
      '<div class="modal-foot"><button class="btn btn-secondary" id="mt-cancel">取消</button><button class="btn btn-primary" id="mt-save">保存并重新总结</button></div>'
    );
    $id('mt-cancel').onclick = closeModal;
    $id('mt-save').onclick = () => {
      const notes = $id('mt-notes').value.trim();
      if (!notes) { toast('请填写记录', 'err'); return; }
      const res = AI.summarizeMeeting(notes, { attendees: m.attendees });
      Store.updateMeeting(m.id, { title: $id('mt-title').value.trim(), rawNotes: notes, summary: res.summary, keywords: res.keywords, actionItems: res.actionItems, decisions: res.decisions, risks: res.risks, requirementCandidates: res.requirementCandidates, stats: res.stats });
      closeModal(); toast('已更新', 'ok'); route('meetings');
    };
  }

  Views._openReqModal = openReqModal;

  global.Views = Views;
  global.ViewState = ViewState;
  global.route = route;
})(typeof window !== 'undefined' ? window : globalThis);
