/* ============================================================
   AI-PM ToolKit — AI 引擎（前端本地推理）
   ------------------------------------------------------------
   说明：为保证"开箱即用 + 纯前端部署 + 数据不出本地"，
   本引擎采用规则 + 词典 + 统计的本地推理实现（确定性输出）。
   代码按"可插拔"设计：AI.* 为统一接口，后续可无缝替换为
   Claude API 等真实模型调用（见 README「接入真实 AI」）。
   ============================================================ */

(function (global) {
  'use strict';

  /* ---------- 领域词典 ---------- */
  // 需求触发动词：句子含这些词 → 可能是行动项/需求
  const ACTION_VERBS = [
    '希望', '建议', '需要', '应该', '期望', '要求', '最好', '能不能', '能否', '可否',
    '支持', '增加', '新增', '添加', '优化', '改进', '完善', '修复', '解决', '提升',
    '提供', '展示', '导出', '导入', '提醒', '通知', '搜索', '筛选', '排序', '统计',
    '分析', '自动', '一键', '支持', '整合', '打通', '沉淀', '复用', '同步', '联动',
  ];

  // 问题/缺陷词：含这些词 → 高优先级（bug 类）
  const ISSUE_WORDS = [
    '崩溃', '闪退', '卡顿', '报错', '出错', '无法', '打不开', '加载慢', '失败', '丢失',
    '混乱', '难用', '复杂', '延迟', '漏掉', '遗漏', 'bug', 'Bug', 'BUG', '不精准', '不准确',
  ];

  // 分类关键词 → 类别
  const CATEGORY_MAP = [
    { cat: '性能', words: ['卡顿', '加载慢', '崩溃', '闪退', '延迟', '速度', '响应', '流畅', '性能'] },
    { cat: '体验', words: ['界面', '交互', '难用', '复杂', '引导', '流程', '体验', '易用', '上手', '布局'] },
    { cat: '数据', words: ['数据', '统计', '分析', '报表', '指标', '导出', '看板', '图表', '度量', '可视化'] },
    { cat: '运营', words: ['通知', '提醒', '推送', '活动', '运营', '转化', '留存', '触达'] },
    { cat: '功能', words: ['功能', '支持', '增加', '新增', '优化', '整合', '打通', '导入', '搜索', '筛选', '排序', '反馈', '聚类', '模板', '生成', '自动'] },
  ];

  // 停用词（用于关键词提取时过滤）
  const STOPWORDS = new Set([
    '的', '了', '是', '在', '我', '我们', '你', '你们', '他', '她', '它', '这', '那', '这个', '那个',
    '一个', '一些', '什么', '怎么', '为什么', '因为', '所以', '但是', '而且', '或者', '如果', '就',
    '都', '也', '很', '太', '不', '没有', '没', '要', '会', '能', '可以', '被', '把', '让', '和', '与',
    '以及', '及', '等', '等等', '这样', '那样', '然后', '还有', '就是', '觉得', '希望', '感觉', '现在',
    '今天', '昨天', '明天', '时候', '问题', '事情', '东西', '情况', '需求', '建议', '需要', '应该',
  ]);

  const SENT_SPLIT = /[。！？!?；;\n\r]+/;

  /* ---------- 工具函数 ---------- */
  function splitSentences(text) {
    return String(text || '')
      .split(SENT_SPLIT)
      .map((s) => s.trim().replace(/^[\s\-•·]+|[\s\-•·]+$/g, ''))
      .filter((s) => s.length >= 2);
  }

  function extractKeywords(text, topN) {
    const t = String(text || '');
    const tokens = t.split(/[\s,，、.。!！?？:：;；()（）\[\]【】"“”'‘’/\\|><=+-]+/).filter(Boolean);
    const freq = {};
    for (const tk of tokens) {
      // 中文词：保留 2-6 字片段；英文/数字保留
      if (/^[一-龥]{2,6}$/.test(tk)) {
        if (STOPWORDS.has(tk)) continue;
        freq[tk] = (freq[tk] || 0) + 1;
      } else if (/^[a-zA-Z0-9]{2,20}$/.test(tk)) {
        freq[tk] = (freq[tk] || 0) + 1;
      }
    }
    return Object.entries(freq)
      .sort((a, b) => b[1] - a[1])
      .slice(0, topN || 8)
      .map((e) => e[0]);
  }

  function classifyCategory(text) {
    let best = '功能', bestScore = 0;
    for (const m of CATEGORY_MAP) {
      let s = 0;
      for (const w of m.words) if (text.includes(w)) s++;
      if (s > bestScore) { bestScore = s; best = m.cat; }
    }
    return best;
  }

  function detectIssue(text) {
    return ISSUE_WORDS.some((w) => text.includes(w));
  }

  function titleCase(s) {
    return String(s).replace(/\s+/g, ' ').trim();
  }

  function uid(prefix) {
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }

  /* ---------- 优先级评分 ----------
     影响 impact(0-10) × 紧急 urgency(0-10) 加权，置信度 confidence 作折扣，
     减去成本 effort(0-10) 的阻力 → 0-100 分 → 映射 P0-P3 */
  function scoreToPriority(score) {
    if (score >= 80) return 'P0';
    if (score >= 60) return 'P1';
    if (score >= 35) return 'P2';
    return 'P3';
  }

  function scoreRequirement(text, opts) {
    opts = opts || {};
    let impact = opts.impact;
    let urgency = opts.urgency;
    const confidence = typeof opts.confidence === 'number' ? opts.confidence : 0.75;
    const effort = typeof opts.effort === 'number' ? opts.effort : 3;

    if (typeof impact !== 'number' || typeof urgency !== 'number') {
      // 自动推断
      const issue = detectIssue(text);
      const hasAction = ACTION_VERBS.some((w) => text.includes(w));
      urgency = issue ? 9 : hasAction ? 6 : 4;
      impact = issue ? 9 : 7;
      if (/自动|一键|打通|联动/.test(text)) impact += 1;
      if (/数据|统计|分析|导出/.test(text)) urgency += 0; // 数据类通常中等紧迫
    }

    let score = (impact * urgency) * confidence * 1.5 - effort * 2;
    score = Math.max(2, Math.min(99, Math.round(score)));
    const priority = scoreToPriority(score);

    return { score, priority, impact: Math.min(10, impact), urgency: Math.min(10, urgency), confidence, effort };
  }

  /* ---------- 需求提取 ---------- */
  function extractRequirements(text, source) {
    const sentences = splitSentences(text);
    const reqs = [];
    for (const s of sentences) {
      const hasAction = ACTION_VERBS.some((w) => s.includes(w));
      const isIssue = detectIssue(s);
      if (!hasAction && !isIssue) continue;
      const sc = scoreRequirement(s, {});
      const title = makeReqTitle(s);
      reqs.push({
        title,
        description: s,
        source: source || '手动',
        category: classifyCategory(s),
        isIssue,
        keywords: extractKeywords(s, 4),
        score: sc.score,
        priority: sc.priority,
        impact: sc.impact,
        urgency: sc.urgency,
        confidence: sc.confidence,
        effort: sc.effort,
        reason: isIssue
          ? '检测到问题/缺陷关键词，建议尽快处理'
          : '包含明确的需求动作词，判定为可落地需求',
      });
    }
    return reqs;
  }

  function makeReqTitle(s) {
    // 从句子提炼一个简短标题
    const t = s;
    const strip = ['希望', '建议', '需要', '应该', '期望', '要求', '最好', '能不能', '能否', '可否', '请', '可以', '能'];
    let out = t;
    for (const w of strip) out = out.replace(new RegExp('^' + w), '');
    out = out.replace(/^[，,、\s]+/, '');
    if (out.length > 24) out = out.slice(0, 24) + '…';
    return out || t.slice(0, 20);
  }

  /* ---------- 反馈聚类 ---------- */
  function clusterFeedback(feedbacks) {
    const clusters = [];
    const used = new Set();
    feedbacks.forEach((fb, i) => {
      if (used.has(i)) return;
      const kw = new Set(fb.keywords || extractKeywords(fb.text, 6));
      const group = [fb];
      used.add(i);
      feedbacks.forEach((fb2, j) => {
        if (used.has(j) || j === i) return;
        const kw2 = fb2.keywords || extractKeywords(fb2.text, 6);
        let overlap = 0;
        kw.forEach((k) => { if (kw2.has(k)) overlap++; });
        // 基于关键词交集判断相似
        if (overlap >= 1 && (fb2.category === fb.category || overlap >= 2)) {
          group.push(fb2);
          used.add(j);
        }
      });
      const themeKw = extractKeywords(group.map((g) => g.text).join('。'), 4);
      const negCount = group.filter((g) => g.sentiment === 'negative').length;
      const sc = scoreRequirement(group.map((g) => g.text).join('。'), { impact: 6 + negCount, urgency: 5 + negCount });
      clusters.push({
        id: uid('cl'),
        label: themeKw[0] ? `「${themeKw.slice(0, 2).join('·')}」相关` : '其他',
        theme: makeReqTitle(group[0].text),
        items: group,
        count: group.length,
        category: classifyCategory(group.map((g) => g.text).join('。')),
        sentiment: negCount > group.length / 2 ? 'negative' : (group.some((g) => g.sentiment === 'positive') ? 'positive' : 'neutral'),
        priority: sc.priority,
        score: sc.score,
        keywords: themeKw,
      });
    });
    return clusters.sort((a, b) => b.score - a.score);
  }

  function detectSentiment(text) {
    const pos = ['喜欢', '好用', '不错', '满意', '方便', '高效', '赞', '优秀', '棒', '流畅', '清晰', '感谢', '推荐'];
    const neg = ISSUE_WORDS.concat(['失望', '糟糕', '差', '垃圾', '难', '烦', '恶心', '无语', '坑', '投诉']);
    let p = 0, n = 0;
    for (const w of pos) if (text.includes(w)) p++;
    for (const w of neg) if (text.includes(w)) n++;
    if (n > p) return 'negative';
    if (p > n) return 'positive';
    return 'neutral';
  }

  /* ---------- 会议总结 ---------- */
  function summarizeMeeting(notes, opts) {
    opts = opts || {};
    const attendees = opts.attendees || '';
    const sentences = splitSentences(notes);
    const actionItems = [];
    const decisions = [];
    const risks = [];

    for (const s of sentences) {
      const hasAction = ACTION_VERBS.some((w) => s.includes(w)) || /待办|行动项|跟进|负责|落地|排期|本周|下周|TODO|todo/.test(s);
      const isDecision = /确定|决定|结论|达成|敲定|同意|通过|方案|采用/.test(s);
      const isRisk = /风险|阻塞|问题|延期|依赖|等待|卡住|资源不足|不确定/.test(s);

      const owner = extractOwner(s);

      if (hasAction) {
        actionItems.push({
          id: uid('act'),
          text: titleCase(s),
          owner,
          due: guessDue(s),
          done: false,
          requirementCandidate: ACTION_VERBS.some((w) => s.includes(w)),
        });
      }
      if (isDecision) decisions.push(titleCase(s));
      if (isRisk) risks.push(titleCase(s));
    }

    const summary = buildSummary(sentences, decisions, actionItems.length);
    const reqCandidates = extractRequirements(notes, '会议');

    return {
      summary,
      keywords: extractKeywords(notes, 10),
      actionItems,
      decisions,
      risks,
      requirementCandidates: reqCandidates,
      stats: {
        sentences: sentences.length,
        actions: actionItems.length,
        decisions: decisions.length,
        risks: risks.length,
        requirements: reqCandidates.length,
      },
    };
  }

  function extractOwner(s) {
    // 「由张三负责/跟进」→ 负责人跟在「由」后（非贪婪，只取到动词前）
    const by = s.match(/由([一-龥A-Za-z]{2,4}?)(?:负责|跟进|推进|主导|牵头|落地|来做|来搞)/);
    if (by) return by[1];
    // 「张三负责/跟进/推进 X」→ 负责人直接在动词前
    const before = s.match(/([一-龥A-Za-z]{2,4}?)\s*(?:负责|跟进|推进|主导|牵头|落地)/);
    if (before) return before[1];
    return '';
  }

  function guessDue(s) {
    const m = s.match(/(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]/);
    if (m) return m[1] + '月' + m[2] + '日';
    const nextWeek = s.match(/下周([一二三四五六日天])/);
    if (nextWeek) return '下周' + nextWeek[1];
    if (/下周/.test(s)) return '下周';
    if (/今天|今日/.test(s)) return '今天';
    if (/明天|明日/.test(s)) return '明天';
    if (/本周/.test(s)) return '本周';
    return '';
  }

  function buildSummary(sentences, decisions, actionCount) {
    const parts = [];
    parts.push(`本次会议共梳理 ${sentences.length} 条发言要点`);
    if (actionCount) parts.push(`识别出 ${actionCount} 项待跟进行动项`);
    if (decisions.length) parts.push(`形成 ${decisions.length} 条关键决策`);
    return parts.join('，') + '。';
  }

  /* ---------- PRD 生成 ---------- */
  function generatePRD(requirement, opts) {
    opts = opts || {};
    const r = requirement || {};
    const title = r.title || opts.title || '未命名需求';
    const category = r.category || '功能';
    const priority = r.priority || 'P2';
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10);
    const version = opts.version || 'V1.0';

    const background = buildBackground(r);
    const goals = buildGoals(r, priority);
    const users = buildUsers(r);
    const stories = buildUserStories(r, title);
    const funcs = buildFunctional(r, category);
    const nonFunc = buildNonFunctional(r);
    const metrics = buildMetrics(r);
    const milestones = buildMilestones();
    const acceptance = buildAcceptance(r, title);
    const risks = buildRisks(r);

    return {
      id: uid('prd'),
      title,
      requirementId: r.id || null,
      version,
      status: 'draft',
      createdAt: dateStr,
      author: opts.author || 'AI 产品经理',
      sections: {
        background, goals, users, stories, funcs, nonFunc, metrics, milestones, acceptance, risks,
      },
    };
  }

  function buildBackground(r) {
    const lines = [
      '随着产品规模的扩大，产品经理在「' + (r.category || '功能') + '」方向上面临效率瓶颈：大量重复性、格式要求高的文档工作占据日常时间。',
      r.description
        ? '一线反馈中出现了明确诉求：「' + r.description + '」。该诉求被识别为高价值需求。'
        : '本需求来源于用户反馈与业务复盘，旨在补齐关键能力。',
      '若不及时解决，将持续影响用户使用体验与团队交付效率，并可能造成需求遗漏。',
    ];
    return lines.join('');
  }

  function buildGoals(r, priority) {
    const g = [
      '将「' + (r.title || '本需求') + '」从人工重复劳动转化为结构化、自动化流程',
      '显著缩短单次任务耗时（目标：从数小时压缩至 15 分钟以内）',
      '形成「反馈→挖掘→PRD→排期」的闭环，降低需求遗漏率',
    ];
    if (priority === 'P0' || priority === 'P1') g.push('优先解决高优先级、高影响的核心链路痛点');
    return g;
  }

  function buildUsers(r) {
    return [
      { persona: '产品经理', need: '减少文档类重复劳动，聚焦高价值决策', scene: '需求分析、PRD 撰写、排期规划' },
      { persona: '产品运营', need: '快速汇总用户反馈并定位共性诉求', scene: '反馈复盘、竞品调研' },
      { persona: '项目/研发团队', need: '获得结构化、可执行的需求说明与验收标准', scene: '评审、开发、验收' },
    ];
  }

  function buildUserStories(r, title) {
    return [
      '作为产品经理，我希望一键完成「' + title + '」，以便把时间从格式整理中释放出来。',
      '作为产品经理，我希望系统自动提取和归类用户反馈，以便不遗漏任何一条高价值需求。',
      '作为项目成员，我希望看到清晰的需求排期与验收标准，以便高效协作、按时交付。',
    ];
  }

  function buildFunctional(r, category) {
    const map = {
      性能: [
        '提供性能监控与异常告警，关键指标实时可查',
        '支持慢场景定位与优化建议',
      ],
      体验: [
        '提供新手引导与上下文提示，降低上手门槛',
        '优化核心流程的步骤数与点击路径',
      ],
      数据: [
        '提供多维数据看板与自定义指标',
        '支持一键导出（Markdown / Excel / CSV）',
      ],
      运营: [
        '提供通知/推送配置与触达规则',
        '支持活动数据追踪与效果复盘',
      ],
      功能: [
        '提供「' + (r.title || '本功能') + '」的一键操作入口',
        '支持配置项与模板管理，适配不同团队规范',
        '操作结果可预览、可导出、可追溯',
      ],
    };
    const list = map[category] || map['功能'];
    return list.map((f, i) => ({ id: 'f' + (i + 1), text: f, priority: i === 0 ? 'P0' : 'P1' }));
  }

  function buildNonFunctional(r) {
    return [
      { name: '性能', spec: '页面操作响应 < 300ms，核心任务 15 分钟内可完成' },
      { name: '兼容性', spec: '支持主流现代浏览器（Chrome / Edge / Safari / Firefox）' },
      { name: '安全性', spec: '数据本地存储，敏感信息不落第三方' },
      { name: '易用性', spec: '核心操作 ≤ 3 步，提供模板与示例引导' },
    ];
  }

  function buildMetrics(r) {
    return [
      { metric: '单次 PRD 起草耗时', baseline: '2-3 小时', target: '≤ 15 分钟' },
      { metric: '需求遗漏率', baseline: '较高（人工）', target: '显著降低' },
      { metric: '反馈到需求的转化率', baseline: '—', target: '100% 可追踪' },
      { metric: '文档格式一致率', baseline: '人工不统一', target: '100% 结构化模板' },
    ];
  }

  function buildMilestones() {
    return [
      { phase: 'M1 · 基础能力', deliverable: '需求池 + 反馈挖掘 + PRD 生成 可用', duration: '第 1 周' },
      { phase: 'M2 · 闭环打通', deliverable: '会议总结 + 排期 + 数据看板 可用', duration: '第 2 周' },
      { phase: 'M3 · 体验打磨', deliverable: '模板扩展 + 导出 + 深色模式', duration: '第 3 周' },
    ];
  }

  function buildAcceptance(r, title) {
    return [
      '用户可在 15 分钟内完成「' + title + '」的起草并导出标准文档',
      '系统能自动从反馈/会议文本中提取需求并归入需求池',
      '需求可关联 PRD 与排期，全链路状态可追踪',
      '所有核心操作均有明确提示，无阻塞性报错',
    ];
  }

  function buildRisks(r) {
    return [
      { risk: 'AI 提取准确率受输入文本质量影响', mitigation: '提供示例模板 + 人工可编辑修正' },
      { risk: '不同团队文档规范差异', mitigation: '支持自定义模板与字段配置' },
      { risk: '数据安全与隐私', mitigation: '本地存储，导出数据可控' },
    ];
  }

  /* ---------- 竞品分析 ---------- */
  function analyzeCompetitors(competitors, features) {
    if (!competitors || !competitors.length) return { insights: [], gaps: [], recommendations: [] };
    const feats = features || [];
    // 各功能在各竞品中的满足度（0/0.5/1）
    const coverage = feats.map((f) => {
      const vals = competitors.map((c) => {
        const v = (c.features && c.features[f.key]);
        return v === true || v === 'yes' ? 1 : (v === 'partial' || v === 'part' ? 0.5 : 0);
      });
      const sum = vals.reduce((a, b) => a + b, 0);
      return { feature: f, coverage: sum / competitors.length };
    });

    // 差距：多数竞品未覆盖 → 差异化机会；多数覆盖 → 红海
    const gaps = coverage
      .filter((c) => c.coverage < 0.5)
      .map((c) => ({ feature: c.feature.label, coverage: c.coverage, note: '竞品覆盖不足，可作为差异化切入点' }));
    const crowded = coverage
      .filter((c) => c.coverage >= 0.75)
      .map((c) => ({ feature: c.feature.label, coverage: c.coverage, note: '竞品普遍具备，需做到体验更优或成本更低' }));

    // 洞察
    const insights = [];
    if (gaps.length) {
      insights.push('差异化机会：' + gaps.slice(0, 3).map((g) => g.feature).join('、') + ' 等领域竞品覆盖不足，建议优先布局。');
    }
    if (crowded.length) {
      insights.push('红海竞争：' + crowded.slice(0, 3).map((g) => g.feature).join('、') + ' 已普遍具备，需通过体验、AI 深度或价格建立优势。');
    }
    const aiGap = coverage.find((c) => c.feature.key === 'ai');
    if (aiGap && aiGap.coverage < 0.5) {
      insights.push('AI 能力缺口：竞品在「AI 能力」上普遍较弱，这是本产品最核心的差异化优势。');
    }

    const recommendations = [
      '聚焦 AI 驱动的自动化链路（反馈→需求→PRD→排期），与通用项目管理工具错位竞争',
      '对竞品薄弱环节（' + (gaps.slice(0, 2).map((g) => g.feature).join('、') || 'AI 能力') + '）做深、做透',
      '在体验与性价比上对标 ' + (competitors[0] ? competitors[0].name : '头部竞品'),
    ];

    return { insights, gaps, crowded, recommendations, coverage };
  }

  /* ---------- 导出 ---------- */
  global.AI = {
    uid,
    splitSentences,
    extractKeywords,
    classifyCategory,
    detectSentiment,
    detectIssue,
    scoreRequirement,
    scoreToPriority,
    extractRequirements,
    clusterFeedback,
    summarizeMeeting,
    generatePRD,
    analyzeCompetitors,
    makeReqTitle,
    ACTION_VERBS,
    ISSUE_WORDS,
  };
})(typeof window !== 'undefined' ? window : globalThis);
