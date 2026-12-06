/* ============================================================
   AI-PM ToolKit — 数据层：常量、状态、示例数据、本地持久化
   ============================================================ */

(function (global) {
  'use strict';

  const STORAGE_KEY = 'aiPmToolkit.v1';

  /* ---------- 常量 ---------- */
  const CONST = {
    // 需求阶段（有序漏斗）
    STAGES: [
      { key: 'inbox', label: '待分析', color: 'var(--seq-250)' },
      { key: 'confirmed', label: '已确认', color: 'var(--seq-350)' },
      { key: 'prd', label: 'PRD 起草中', color: 'var(--seq-450)' },
      { key: 'scheduled', label: '待排期', color: 'var(--seq-500)' },
      { key: 'developing', label: '开发中', color: 'var(--seq-550)' },
      { key: 'online', label: '已上线', color: 'var(--seq-650)' },
    ],
    PRIORITIES: ['P0', 'P1', 'P2', 'P3'],
    CATEGORIES: ['功能', '体验', '性能', '数据', '运营'],
    SOURCES: ['用户反馈', '会议', '竞品分析', '手动'],
    SENTIMENTS: { positive: '正面', negative: '负面', neutral: '中性' },
  };

  function stageByKey(key) {
    return CONST.STAGES.find((s) => s.key === key) || CONST.STAGES[0];
  }
  function stageLabel(key) {
    return stageByKey(key).label;
  }

  /* ---------- 竞品对比维度 ---------- */
  const FEATURES = [
    { key: 'req', label: '需求管理' },
    { key: 'comp', label: '竞品分析' },
    { key: 'prd', label: 'PRD 生成' },
    { key: 'feedback', label: '反馈挖掘' },
    { key: 'meeting', label: '会议纪要' },
    { key: 'schedule', label: '需求排期' },
    { key: 'ai', label: 'AI 能力' },
    { key: 'price', label: '性价比' },
    { key: 'ease', label: '易用性' },
  ];

  /* ---------- 状态 ---------- */
  let state = {
    requirements: [],
    feedbacks: [],
    meetings: [],
    competitors: [],
    prds: [],
    schedules: [],
    meta: { seededAt: null },
  };

  /* ---------- 示例数据 ---------- */
  function seedData() {
    const now = new Date();
    const iso = (d) => d.toISOString().slice(0, 10);
    const daysAgo = (n) => iso(new Date(now.getTime() - n * 86400000));

    const feedbacks = [
      { id: 'fb-1', text: '希望能自动把用户反馈聚类，不然每天要人工翻几百条评论，太累了', source: '应用商店', user: '用户A', date: daysAgo(1), sentiment: 'negative', keywords: ['反馈', '聚类', '评论'], category: '功能', requirementIds: ['r-1'] },
      { id: 'fb-2', text: 'PRD 的格式每次都不一样，希望有一键生成的标准模板', source: '客服', user: '用户B', date: daysAgo(2), sentiment: 'neutral', keywords: ['PRD', '模板', '生成'], category: '功能', requirementIds: ['r-2'] },
      { id: 'fb-3', text: '会议开完总是没人记得行动项，建议自动生成待办并同步到排期', source: '问卷', user: '用户C', date: daysAgo(3), sentiment: 'neutral', keywords: ['会议', '行动项', '待办'], category: '功能', requirementIds: ['r-5'] },
      { id: 'fb-4', text: '竞品分析要手动整理表格，太费时间了，希望自动对比', source: '社群', user: '用户D', date: daysAgo(4), sentiment: 'neutral', keywords: ['竞品', '对比', '表格'], category: '功能', requirementIds: ['r-3'] },
      { id: 'fb-5', text: 'App 经常崩溃，无法打开，急需修复', source: '应用商店', user: '用户E', date: daysAgo(5), sentiment: 'negative', keywords: ['崩溃', '修复'], category: '性能', requirementIds: [] },
      { id: 'fb-6', text: '加载速度太慢，打开要等很久，影响体验', source: '应用商店', user: '用户F', date: daysAgo(6), sentiment: 'negative', keywords: ['加载', '速度', '体验'], category: '性能', requirementIds: [] },
      { id: 'fb-7', text: '希望支持导出 Excel 数据，方便做分析', source: '客服', user: '用户G', date: daysAgo(7), sentiment: 'neutral', keywords: ['导出', '数据', '分析'], category: '数据', requirementIds: [] },
      { id: 'fb-8', text: '搜索功能不精准，搜不到想要的内容', source: '问卷', user: '用户H', date: daysAgo(8), sentiment: 'negative', keywords: ['搜索', '精准'], category: '功能', requirementIds: [] },
      { id: 'fb-9', text: '界面太复杂了，新用户不知道从哪里开始', source: 'NPS', user: '用户I', date: daysAgo(9), sentiment: 'negative', keywords: ['界面', '引导', '新手'], category: '体验', requirementIds: [] },
      { id: 'fb-10', text: '通知提醒经常延迟，漏掉重要消息', source: '社群', user: '用户J', date: daysAgo(10), sentiment: 'negative', keywords: ['通知', '提醒', '延迟'], category: '运营', requirementIds: [] },
    ];

    const meetings = [
      {
        id: 'mt-1', title: '产品周会 · 需求复盘', date: daysAgo(2), attendees: '产品/研发/设计',
        rawNotes: '本周用户反馈集中在「反馈聚类」和「PRD 模板」两个方向。确定本周先做反馈自动聚类，负责人张三，下周五上线。PRD 一键生成确定采用标准模板方案，李四跟进，本周完成初稿。存在风险：研发资源不足，可能延期。',
        summary: '本周聚焦反馈聚类与 PRD 模板两个方向，明确负责人与排期。',
        keywords: ['反馈聚类', 'PRD 模板', '排期'],
        actionItems: [
          { id: 'act-1', text: '反馈自动聚类功能开发', owner: '张三', due: '下周五', done: false, requirementCandidate: true },
          { id: 'act-2', text: 'PRD 标准模板方案初稿', owner: '李四', due: '本周', done: false, requirementCandidate: true },
        ],
        decisions: ['反馈聚类本周优先启动', 'PRD 采用标准模板方案'],
        risks: ['研发资源不足，存在延期风险'],
        requirementIds: ['r-1', 'r-2'],
        stats: { sentences: 5, actions: 2, decisions: 2, risks: 1, requirements: 2 },
      },
      {
        id: 'mt-2', title: '需求评审会', date: daysAgo(6), attendees: '产品/研发/测试',
        rawNotes: '评审竞品分析模块需求。决定采用对比矩阵展示，支持自动生成洞察。测试提出增加导出功能。',
        summary: '竞品分析模块评审通过，补充导出能力。',
        keywords: ['竞品分析', '对比矩阵', '导出'],
        actionItems: [
          { id: 'act-3', text: '竞品对比矩阵开发', owner: '王五', due: '下周', done: true, requirementCandidate: true },
          { id: 'act-4', text: '增加导出功能', owner: '赵六', due: '下周', done: false, requirementCandidate: true },
        ],
        decisions: ['竞品分析采用对比矩阵展示'],
        risks: [],
        requirementIds: ['r-3'],
        stats: { sentences: 4, actions: 2, decisions: 1, risks: 0, requirements: 2 },
      },
    ];

    const requirements = [
      { id: 'r-1', title: '用户反馈自动聚类分析', description: '自动对用户反馈做聚类，识别共性诉求与高优先级需求', source: '用户反馈', category: '功能', priority: 'P0', score: 88, impact: 9, urgency: 9, confidence: 0.85, effort: 5, status: 'developing', tags: ['AI', '自动化'], feedbackIds: ['fb-1'], meetingIds: ['mt-1'], prdId: null, scheduledVersion: 'V1.1', createdAt: daysAgo(5), updatedAt: daysAgo(1) },
      { id: 'r-2', title: 'PRD 一键生成标准模板', description: '基于结构化字段一键生成标准格式的 PRD 文档', source: '用户反馈', category: '功能', priority: 'P0', score: 82, impact: 8, urgency: 8, confidence: 0.8, effort: 4, status: 'prd', tags: ['PRD', '模板'], feedbackIds: ['fb-2'], meetingIds: ['mt-1'], prdId: 'prd-1', scheduledVersion: null, createdAt: daysAgo(5), updatedAt: daysAgo(2) },
      { id: 'r-3', title: '竞品功能对比矩阵', description: '以对比矩阵展示竞品功能差异，自动生成差异化洞察', source: '竞品分析', category: '功能', priority: 'P1', score: 68, impact: 7, urgency: 6, confidence: 0.75, effort: 4, status: 'scheduled', tags: ['竞品'], feedbackIds: ['fb-4'], meetingIds: ['mt-2'], prdId: null, scheduledVersion: 'V1.1', createdAt: daysAgo(6), updatedAt: daysAgo(3) },
      { id: 'r-4', title: '需求优先级自动评分', description: '基于影响、紧急度、成本自动计算需求优先级', source: '会议', category: '功能', priority: 'P1', score: 72, impact: 7, urgency: 7, confidence: 0.8, effort: 3, status: 'confirmed', tags: ['AI', '评分'], feedbackIds: [], meetingIds: [], prdId: null, scheduledVersion: null, createdAt: daysAgo(4), updatedAt: daysAgo(2) },
      { id: 'r-5', title: '会议纪要自动提取行动项', description: '从会议纪要中自动提取行动项、负责人与截止时间', source: '会议', category: '功能', priority: 'P1', score: 70, impact: 7, urgency: 6, confidence: 0.75, effort: 4, status: 'scheduled', tags: ['会议', '自动化'], feedbackIds: ['fb-3'], meetingIds: [], prdId: null, scheduledVersion: 'V1.2', createdAt: daysAgo(4), updatedAt: daysAgo(1) },
      { id: 'r-6', title: '需求排期看板与迭代管理', description: '按版本/迭代对需求进行排期，可视化时间线', source: '手动', category: '功能', priority: 'P1', score: 66, impact: 6, urgency: 6, confidence: 0.7, effort: 4, status: 'inbox', tags: ['排期'], feedbackIds: [], meetingIds: [], prdId: null, scheduledVersion: null, createdAt: daysAgo(3), updatedAt: daysAgo(3) },
      { id: 'r-7', title: '移动端适配', description: '核心工作台适配移动端，支持随时查看与轻操作', source: '用户反馈', category: '体验', priority: 'P2', score: 48, impact: 5, urgency: 4, confidence: 0.6, effort: 5, status: 'inbox', tags: ['移动端'], feedbackIds: ['fb-9'], meetingIds: [], prdId: null, scheduledVersion: null, createdAt: daysAgo(2), updatedAt: daysAgo(2) },
      { id: 'r-8', title: '数据看板自定义指标', description: '支持自定义数据看板指标与图表配置', source: '手动', category: '数据', priority: 'P2', score: 42, impact: 4, urgency: 4, confidence: 0.6, effort: 4, status: 'inbox', tags: ['数据', '看板'], feedbackIds: ['fb-7'], meetingIds: [], prdId: null, scheduledVersion: null, createdAt: daysAgo(1), updatedAt: daysAgo(1) },
      { id: 'r-9', title: '通知提醒优化', description: '修复通知提醒延迟、漏掉重要消息的问题', source: '用户反馈', category: '运营', priority: 'P1', score: 62, impact: 6, urgency: 7, confidence: 0.7, effort: 3, status: 'confirmed', tags: ['通知'], feedbackIds: ['fb-10'], meetingIds: [], prdId: null, scheduledVersion: null, createdAt: daysAgo(2), updatedAt: daysAgo(1) },
      { id: 'r-10', title: 'PRD 导出 Markdown / Word', description: '生成的 PRD 支持导出为 Markdown 与 Word 格式', source: '手动', category: '功能', priority: 'P1', score: 64, impact: 6, urgency: 6, confidence: 0.7, effort: 3, status: 'online', tags: ['导出'], feedbackIds: [], meetingIds: [], prdId: 'prd-2', scheduledVersion: 'V1.0', createdAt: daysAgo(10), updatedAt: daysAgo(2) },
    ];

    const competitors = [
      { id: 'cp-1', name: '禅道', url: 'https://www.zentao.net', description: '开源项目管理，偏研发流程', strengths: ['流程完善', '开源可私有化'], weaknesses: ['AI 能力弱', '对 PM 文档场景支持不足'], features: { req: 'yes', comp: 'no', prd: 'no', feedback: 'no', meeting: 'no', schedule: 'yes', ai: 'no', price: 'yes', ease: 'part' } },
      { id: 'cp-2', name: 'Productboard', url: 'https://www.productboard.com', description: '面向 PM 的产品管理平台', strengths: ['反馈洞察强', '路线图成熟'], weaknesses: ['价格高', '本地化不足'], features: { req: 'yes', comp: 'part', prd: 'no', feedback: 'yes', meeting: 'no', schedule: 'yes', ai: 'part', price: 'no', ease: 'part' } },
      { id: 'cp-3', name: 'Notion', url: 'https://www.notion.com', description: '通用文档协作与知识库', strengths: ['灵活', '生态丰富'], weaknesses: ['无专业 PM 流程', 'AI 深度不够'], features: { req: 'part', comp: 'part', prd: 'part', feedback: 'part', meeting: 'part', schedule: 'part', ai: 'part', price: 'yes', ease: 'yes' } },
      { id: 'cp-4', name: '飞书多维表格', url: 'https://www.feishu.cn', description: '表格协作 + 轻量自动化', strengths: ['协作强', '上手快'], weaknesses: ['专业分析能力弱'], features: { req: 'part', comp: 'no', prd: 'no', feedback: 'part', meeting: 'part', schedule: 'part', ai: 'part', price: 'yes', ease: 'yes' } },
    ];

    const prds = [
      { id: 'prd-1', title: 'PRD 一键生成标准模板', requirementId: 'r-2', version: 'V1.0', status: 'draft', createdAt: daysAgo(2), author: 'AI 产品经理', sections: null },
      { id: 'prd-2', title: 'PRD 导出 Markdown / Word', requirementId: 'r-10', version: 'V1.0', status: 'approved', createdAt: daysAgo(9), author: 'AI 产品经理', sections: null },
    ];

    const schedules = [
      { id: 'sc-1', name: 'V1.0 基础版', startDate: daysAgo(14), endDate: daysAgo(3), status: 'released', items: ['r-10'], notes: '首版上线：PRD 起草 + 导出' },
      { id: 'sc-2', name: 'V1.1 AI 闭环', startDate: daysAgo(2), endDate: daysAgo(-12), status: 'active', items: ['r-1', 'r-3'], notes: '反馈挖掘 + 竞品分析' },
      { id: 'sc-3', name: 'V1.2 体验增强', startDate: daysAgo(-14), endDate: daysAgo(-35), status: 'planned', items: ['r-5', 'r-7'], notes: '会议总结 + 移动端' },
    ];

    return {
      requirements, feedbacks, meetings, competitors, prds, schedules,
      meta: { seededAt: iso(now) },
    };
  }

  /* ---------- 持久化 ---------- */
  function load() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.requirements)) {
          state = normalize(parsed);
          return state;
        }
      }
    } catch (e) { /* ignore */ }
    state = seedData();
    save();
    return state;
  }

  function normalize(s) {
    const base = seedData();
    return {
      requirements: s.requirements || base.requirements,
      feedbacks: s.feedbacks || base.feedbacks,
      meetings: s.meetings || base.meetings,
      competitors: s.competitors || base.competitors,
      prds: s.prds || base.prds,
      schedules: s.schedules || base.schedules,
      meta: s.meta || base.meta,
    };
  }

  function save() {
    try { global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }

  function reset() {
    state = seedData();
    save();
    return state;
  }

  function get() { return state; }

  /* ---------- 增删改 ---------- */
  function addRequirement(r) {
    const item = Object.assign({
      id: AI.uid('r'), title: '', description: '', source: '手动', category: '功能',
      priority: 'P2', score: 0, impact: 0, urgency: 0, confidence: 0.7, effort: 3,
      status: 'inbox', tags: [], feedbackIds: [], meetingIds: [], prdId: null,
      scheduledVersion: null, createdAt: today(), updatedAt: today(),
    }, r);
    state.requirements.unshift(item);
    save();
    return item;
  }
  function updateRequirement(id, patch) {
    const r = state.requirements.find((x) => x.id === id);
    if (!r) return null;
    Object.assign(r, patch, { updatedAt: today() });
    save();
    return r;
  }
  function deleteRequirement(id) {
    state.requirements = state.requirements.filter((x) => x.id !== id);
    state.prds = state.prds.filter((p) => p.requirementId !== id);
    save();
  }

  function addFeedback(f) {
    const item = Object.assign({
      id: AI.uid('fb'), text: '', source: '应用商店', user: '', date: today(),
      sentiment: 'neutral', keywords: [], category: '功能', requirementIds: [],
    }, f);
    state.feedbacks.unshift(item);
    save();
    return item;
  }
  function updateFeedback(id, patch) { const x = state.feedbacks.find((e) => e.id === id); if (x) { Object.assign(x, patch); save(); } return x; }
  function deleteFeedback(id) { state.feedbacks = state.feedbacks.filter((x) => x.id !== id); save(); }

  function addMeeting(m) {
    const item = Object.assign({
      id: AI.uid('mt'), title: '', date: today(), attendees: '', rawNotes: '',
      summary: '', keywords: [], actionItems: [], decisions: [], risks: [],
      requirementIds: [], stats: null,
    }, m);
    state.meetings.unshift(item);
    save();
    return item;
  }
  function updateMeeting(id, patch) { const x = state.meetings.find((e) => e.id === id); if (x) { Object.assign(x, patch); save(); } return x; }
  function deleteMeeting(id) { state.meetings = state.meetings.filter((x) => x.id !== id); save(); }

  function addCompetitor(c) {
    const item = Object.assign({
      id: AI.uid('cp'), name: '', url: '', description: '', strengths: [], weaknesses: [],
      features: {},
    }, c);
    state.competitors.push(item);
    save();
    return item;
  }
  function updateCompetitor(id, patch) { const x = state.competitors.find((e) => e.id === id); if (x) { Object.assign(x, patch); save(); } return x; }
  function deleteCompetitor(id) { state.competitors = state.competitors.filter((x) => x.id !== id); save(); }

  function addPRD(p) {
    const item = Object.assign({ id: AI.uid('prd'), title: '', requirementId: null, version: 'V1.0', status: 'draft', createdAt: today(), author: 'AI 产品经理', sections: null }, p);
    state.prds.unshift(item);
    save();
    return item;
  }
  function updatePRD(id, patch) { const x = state.prds.find((e) => e.id === id); if (x) { Object.assign(x, patch); save(); } return x; }

  function addSchedule(s) {
    const item = Object.assign({ id: AI.uid('sc'), name: '', startDate: today(), endDate: today(), status: 'planned', items: [], notes: '' }, s);
    state.schedules.push(item);
    save();
    return item;
  }
  function updateSchedule(id, patch) { const x = state.schedules.find((e) => e.id === id); if (x) { Object.assign(x, patch); save(); } return x; }

  /* ---------- 工具 ---------- */
  function today() {
    return new Date().toISOString().slice(0, 10);
  }
  function requirementById(id) {
    return state.requirements.find((r) => r.id === id);
  }
  function prdByRequirement(reqId) {
    return state.prds.find((p) => p.requirementId === reqId);
  }

  /* ---------- 导出 ---------- */
  global.Store = {
    CONST, FEATURES, STORAGE_KEY,
    load, save, reset, get,
    addRequirement, updateRequirement, deleteRequirement,
    addFeedback, updateFeedback, deleteFeedback,
    addMeeting, updateMeeting, deleteMeeting,
    addCompetitor, updateCompetitor, deleteCompetitor,
    addPRD, updatePRD,
    addSchedule, updateSchedule,
    stageByKey, stageLabel, requirementById, prdByRequirement, today,
  };
})(typeof window !== 'undefined' ? window : globalThis);
