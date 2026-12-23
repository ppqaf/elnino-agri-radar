/* ==========================================================================
   El Niño Agricultural Investment Radar (AEIT) — Frontend Engine v2
   8 UX Principles: system auto-judgment, progressive disclosure, CORS live
   micro-refresh, real Actions polling, reversible toggles, per-tab scroll
   memory, two-step destructive safety + Undo, and self-explanatory Chinese UI.
   ========================================================================== */

(() => {
  "use strict";

  const STORAGE_KEYS = {
    theme: "aeit_theme_v1",
    token: "aeit_gh_pat_v1",
    override: "aeit_manual_override_v1",
    calc: "aeit_calc_v1",
  };

  const SUN_SVG = `
    <circle cx="12" cy="12" r="5"></circle>
    <line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line>
    <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>
    <line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line>
    <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>
  `;
  const MOON_SVG = `<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>`;

  const state = {
    raw: null,
    computed: null,
    activeTab: "overview",
    tabScrollY: { overview: 0, chain: 0, commodities: 0, intel: 0, strategy: 0 },
    weightPresetId: "baseline",
    selectedScatterId: "palm_oil",
    selectedChainId: "roni",
    selectedScenarioId: "baseline",
    commFilter: "all",
    commSort: "delta",
    expandedComms: new Set(["palm_oil"]),
    marketCat: "etf",
    newsFilter: "all",
    strategyPhase: null, // auto-judged by system_guidance on load
    override: loadJSON(STORAGE_KEYS.override, null),
    lastSyncMs: 0,
    cloudPollingTimer: null,
  };

  // ---------- Unified Semantic Vocabulary ----------
  const QUAD_META = {
    Q1: { label: "黄金左侧", cls: "badge-q1", action: "战略左侧建仓" },
    Q2: { label: "趋势共振", cls: "badge-q2", action: "底仓持有·防追高" },
    Q1B: { label: "跨季潜伏", cls: "badge-q1b", action: "逢低潜伏·等H2接力" },
    Q4: { label: "均衡待转", cls: "badge-q4", action: "H1对冲空腿·H2待转多" },
    Q3: { label: "低热冷区", cls: "badge-q3", action: "观望/对冲空腿" },
    WARN: { label: "衰竭红警", cls: "badge-warn", action: "坚决获利了结" },
    SAT_EXTREME: { label: "极端兑现", cls: "badge-extreme", action: "防均值回归" },
    SAT_CROWDED: { label: "过热红警", cls: "badge-warn", action: "拥挤极值·禁追高" },
  };

  const RISK_LABEL = { green: "安全", amber: "关注", red: "高危" };

  // ---------- 5-Layer Causal Ripple Chains ----------
  const CAUSAL_CHAINS = [
    {
      id: "roni",
      label: "极强厄尔尼诺 · 沃克环流崩溃",
      steps: [
        { stage: "① 海洋物理源头", text: "NOAA 官方相对尼诺指数 RONI 达 +2.15°C（≥+2.0°C 极强梯队），传统 Niño 3.4 连续十余周站稳 +3.0°C 上方，绝对热胁迫创纪录。" },
        { stage: "② 全球降水改写", text: "沃克环流减弱导致印尼、马来西亚与印度遭遇严重干旱，而南美阿根廷潘帕斯平原与巴西南部转暖湿增雨。" },
        { stage: "③ 作物滞后减产", text: "多年生热带作物减产滞后 9–16 个月集中爆发（油棕花序流产、甘蔗宿根受损、橡胶叠加落叶病、越南咖啡高地干旱）。" },
        { stage: "④ 金融情绪错配（黄金机会）", text: "资金在厄尔尼诺初期抢跑后于冬季回撤做空，导致「物理供需极紧 vs 市场热度偏冷」，沉淀出 +22°C 以上左侧预期差。" },
        { stage: "⑤ 最终资产落地", text: "2027 H1 优先左侧布局棕榈油、白糖、可可、罗布斯塔咖啡；避开厄尔尼诺期单产反增的大豆单边多头，可配对「多棕榈油/空大豆」。" },
      ],
    },
    {
      id: "nino12",
      label: "秘鲁沿岸 +6.0°C 破纪录暖水",
      steps: [
        { stage: "① 极端沿岸型暖水", text: "秘鲁/厄瓜多尔沿岸 Niño 1+2 周度飙至 +6.0~+6.4°C（远超 1997 年同期 +3.9°C），确立极端东部/沿岸型特征。" },
        { stage: "② 寒流上升流中断", text: "冷营养盐上升流被暖水压制，鳀鱼群迅速逃逸；同时厄瓜多尔沿海暴雨成灾。" },
        { stage: "③ 零滞后渔业崩溃 + 病害", text: "秘鲁 A 季仅捕配额 25% 即封港、B 季几乎无望开启；厄瓜多尔可可因洪涝爆发真菌病减产 7–10%。" },
        { stage: "④ 蛋白饲料与可可链冲击", text: "全球鱼粉减产 54%，超级鱼粉逼近 $2,500/吨（~+79%），倒逼水产饲料转向浓缩大豆蛋白替代。" },
        { stage: "⑤ 交易与风控映射", text: "秘鲁鱼粉已处极端兑现区（防后续均值回归）；厄瓜多尔减产叠加科特迪瓦到港 -47% 引爆可可轧空。" },
      ],
    },
    {
      id: "iod_pdo",
      label: "正 IOD 退潮 & 冷 PDO 促发拉尼娜",
      steps: [
        { stage: "① 跨洋盆因子共振", text: "2026 H2 正印度洋偶极子（峰值 +0.88°C）叠加厄尔尼诺，同时北太平洋 PDO 长期深陷冷相位。" },
        { stage: "② 印度弱季风 + 澳麦意外丰产", text: "印度遭遇 2015 年来最弱季风（冬稻播面 -17.6%）；但澳洲周边暖海意外送水汽，澳冬麦逆势上调 +13%。" },
        { stage: "③ 2027 Q1 退潮与相变加速", text: "当前 IOD 已回落中性，而深度冷 PDO 历史上大幅提高强厄尔尼诺结束后快速翻转拉尼娜的概率。" },
        { stage: "④ 海面之下暖水缩水", text: "NOAA 监测 0–300m 次表层暖水体积单月萎缩超 30%，给出 2027 下半年转拉尼娜概率 51%。" },
        { stage: "⑤ 跨季轮动指令", text: "H1 避开全球高库存的小麦；一旦 H2 拉尼娜概率破 60%，果断止盈大米白糖，切换至玉米与大豆。" },
      ],
    },
    {
      id: "energy_b50",
      label: "高油价 + 印尼 B50 / 巴西 E32",
      steps: [
        { stage: "① 迥异于 2015/16 的油价底座", text: "2015/16 厄尔尼诺处于油价暴跌通缩期；本轮布伦特原油稳守 $90 上方，赋予生柴刚性经济性。" },
        { stage: "② 政策强制掺混抽血", text: "印尼推行 B50 强制生柴（内需跳增 11%），巴西推行 E32 乙醇汽油并延长补贴。" },
        { stage: "③ 出口锐减 + 石化成本托底", text: "印尼棕榈油出口锐减 14%–20%；巴西乙醇折糖平价锁死国际原糖下限；高油价托举合成胶成本利好天然橡胶。" },
        { stage: "④ 供需双夹击掏空库存", text: "减产叠加生柴刚需，全球棕榈油期末库存滑向九年低位 1,368 万吨。" },
        { stage: "⑤ 硬性风控红线（布油 $70）", text: "只要布油高于 $70 且印尼不回退 B50，能源与气候双共振成立；若布油有效跌破 $70 则触发二级熔断止损。" },
      ],
    },
    {
      id: "fertilizer",
      label: "磷肥高价 · 农资成本剪刀差",
      steps: [
        { stage: "① 氮磷剧烈分化", text: "尿素回落企稳至 $414/t，而磷肥（DAP）受中国停出口与硫磺短缺推至 $780/t（历史第 83 百分位）。" },
        { stage: "② 种植利润承压", text: "磷肥相对粮价可负担性劣于 2022 峰值，巴拉圭大豆种植成本同比跳涨 13.1%。" },
        { stage: "③ 小农减施放大长尾减产", text: "东南亚油棕小农在干旱与高肥价下减少施肥，进一步加深 2027–2028 年滞后单产下滑。" },
        { stage: "④ 上游农资农机受益", text: "高农资景气为农化、化肥与农机龙头提供盈利护城河。" },
        { stage: "⑤ 跨资产稳健配置", text: "美股 MOO ETF（重仓农化农机龙头、对标普 Beta 仅 0.33）可作为低波动组合底座。" },
      ],
    },
    {
      id: "logistics",
      label: "巴拿马/巴拉那/密西西比三大航道",
      steps: [
        { stage: "① 三大粮食通道同步亮灯", text: "巴拿马流域旱情创纪录、阿根廷巴拉那河上游暴雨、美国密西西比河秋收连续四年低水位。" },
        { stage: "② 吃水下调与洪峰疏散", text: "巴拿马运河 12 月 27 日起吃水砍至 49 英尺；阿根廷罗萨里奥港水位达 5.0m，预计 1 月底逼近 5.30m 疏散线。" },
        { stage: "③ 运费跳涨与排队拉长", text: "巴拿马拍卖槽位曾飙至 250 万美元，密西西比驳船运费同比 +34%，南美谷物装船效率受阻。" },
        { stage: "④ 销区到岸升水走强", text: "物流瓶颈直接推升进口销区到岸基差，强化近月合约现货升水结构。" },
        { stage: "⑤ 每日 0 滞后跟踪", text: "三大航道关键红线已接入第 4 页「情报源」实时巡检（密西西比孟菲斯站由手机直连 NOAA 实时读取）。" },
      ],
    },
    {
      id: "cftc_gap",
      label: "华尔街基金抢跑做空 → 轧空火药桶",
      steps: [
        { stage: "① 趋势资金顺周期砸盘", text: "2026 年 9 月农产品溢价回落后，对冲基金与 CTA 资金大举平多转空，砸出非理性低估坑。" },
        { stage: "② 多品种持仓跌入历史冰点", text: "最新 CFTC 双更数据：玉米基金净空逾 20 万手（近一年 0% 分位）、阿拉比卡净多归零、可可深陷极度净空（3 年 8%）。" },
        { stage: "③ 物理现实与盘面背道而驰", text: "科特迪瓦可可到港 -47%、全球玉米库消比创 11 年新低、马来棕榈油单月减产 -12.7%。" },
        { stage: "④ 空头回补放大上涨斜率", text: "一旦 2027 Q1 官报或巴西二季玉米播期坐实缺口，极端空头踩踏将触发暴力反弹。" },
        { stage: "⑤ 纪律化捕捉与避坑", text: "专注「物理极紧 + 盘面极冷」黄金左侧（历史 4 季胜率 86.4%）；同时避开基金 88–92% 极致拥挤的棉花防洗盘。" },
      ],
    },
  ];

  const BIO_LAG_STAGES = [
    { time: "0–2 个月", title: "出油率率先走软", desc: "干旱即期压制鲜果串含油合成，但总产量因惯性暂未大降。" },
    { time: "5–6 个月", title: "幼果败育脱落", desc: "林火烟霾与高温抑制授粉，发育中的年轻果串开始败育。" },
    { time: "9–12 个月", title: "花序流产第一主峰", desc: "油棕树因水分亏缺主动脱落发育中的雌花序（马来棕榈油局确认的标准传导窗）。" },
    { time: "12–16 个月", title: "核心减产主升巅峰", desc: "2026 下半年干旱账单在 2027 下半年至 2028 初集中兑现——前两轮棕榈油均在海洋峰值后 4–5 季度走出 35%–40% 主升浪！" },
    { time: "20–24 个月", title: "雄花化长尾减产", desc: "严重缺水诱发花芽转向雄花分化，造成长达两年的长尾减产。" },
  ];

  // ---------- Utility Helpers ----------
  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch { return fallback; }
  }

  function saveJSON(key, val) {
    try {
      if (val === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(val));
    } catch {}
  }

  function clamp(v, lo = 0, hi = 100) { return Math.max(lo, Math.min(hi, v)); }
  function r1(v) { return Math.round(v * 10) / 10; }

  function thermalColor(temp) {
    if (temp >= 80) return "var(--extreme)";
    if (temp >= 60) return "var(--hot)";
    if (temp >= 40) return "var(--warm)";
    if (temp >= 20) return "var(--cool)";
    return "var(--cold)";
  }

  function thermalColorHex(temp) {
    if (temp >= 80) return "#ef4444";
    if (temp >= 60) return "#f97316";
    if (temp >= 40) return "#eab308";
    if (temp >= 20) return "#2dd4bf";
    return "#38bdf8";
  }

  function thermalZone(temp) {
    if (temp >= 80) return { label: "极端预警 (80–100°C)", bg: "var(--extreme-soft)", color: "var(--extreme)" };
    if (temp >= 60) return { label: "过热主升 (60–80°C)", bg: "var(--hot-soft)", color: "var(--hot)" };
    if (temp >= 40) return { label: "温热蓄势 (40–60°C)", bg: "var(--accent-soft)", color: "var(--accent)" };
    if (temp >= 20) return { label: "低温中性 (20–40°C)", bg: "var(--cold-soft)", color: "var(--cool)" };
    return { label: "冰点冷区 (0–20°C)", bg: "var(--cold-soft)", color: "var(--cold)" };
  }

  function quadInfo(code) {
    return QUAD_META[code] || { label: "观察", cls: "badge-base", action: "保持跟踪" };
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  // ---------- Toast with Reversible Undo ----------
  let toastTimer = null;
  let undoCallback = null;

  function showToast(msg, onUndo = null) {
    const el = document.getElementById("toast");
    const msgEl = document.getElementById("toast-msg");
    const undoBtn = document.getElementById("toast-undo");
    msgEl.textContent = msg;
    undoCallback = onUndo;
    undoBtn.style.display = onUndo ? "inline-flex" : "none";
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove("show");
      undoCallback = null;
    }, onUndo ? 5200 : 2800);
  }

  // ---------- Two-Step Safe Confirm for Destructive Actions ----------
  function makeSafeDestructive(btn, defaultLabel, confirmLabel, onConfirmed) {
    let armed = false;
    let timer = null;
    btn.addEventListener("click", () => {
      if (!armed) {
        armed = true;
        btn.textContent = confirmLabel;
        btn.classList.add("confirming");
        clearTimeout(timer);
        timer = setTimeout(() => {
          armed = false;
          btn.textContent = defaultLabel;
          btn.classList.remove("confirming");
        }, 3200);
      } else {
        armed = false;
        clearTimeout(timer);
        btn.textContent = defaultLabel;
        btn.classList.remove("confirming");
        onConfirmed();
      }
    });
  }

  // ---------- Live Recalculation Engine ----------
  function recomputeModel() {
    const d = state.raw;
    if (!d) return;

    const presets = d.backtest_stats.weight_presets;
    const preset = presets.find((p) => p.id === state.weightPresetId) || presets[0];
    const [wC, wP, wF, wM] = preset.weights;
    const physDenom = wC + wP + wF;

    const ov = state.override;
    const baseRoni = d.climate.roni.value;
    const baseN34 = d.climate.wksst.nino34;
    const baseBrent = d.markets.brent.price;
    const baseSoi = d.climate.bom.soi_30d;

    const curRoni = ov && ov.roni != null ? ov.roni : baseRoni;
    const curN34 = ov && ov.nino34 != null ? ov.nino34 : baseN34;
    const curBrent = ov && ov.brent != null ? ov.brent : baseBrent;
    const curSoi = ov && ov.soi != null ? ov.soi : baseSoi;

    const ovClimDelta = ov ? clamp((curRoni - baseRoni) * 10 + (curN34 - baseN34) * 2.5, -20, 15) : 0;
    const ovBrentDelta = ov ? clamp((curBrent - baseBrent) * 0.25, -18, 12) : 0;

    const dirMap = { soybeans: -1, arabica: 0, corn: 0, wheat: 0 };
    const biofuelSet = new Set(["palm_oil", "sugar", "rubber"]);

    const commodities = d.commodities.map((c) => {
      const dir = c.id in dirMap ? dirMap[c.id] : 1;
      const s_clim = r1(clamp(c.s_clim + ovClimDelta * dir, 5, 99));
      const s_pheno = c.s_pheno;
      const s_fund = r1(clamp(c.s_fund + (biofuelSet.has(c.id) ? ovBrentDelta : 0), 5, 99));
      const s_mkt = c.s_mkt;
      const p_phys = r1((wC * s_clim + wP * s_pheno + wF * s_fund) / physDenom);
      const t_comp = r1(wC * s_clim + wP * s_pheno + wF * s_fund + wM * s_mkt);
      const delta = r1(p_phys - s_mkt);

      let qCode = c.quadrant.code;
      if (c.tier === "core") {
        if (s_mkt >= 68 && c.delta_fund < 0) qCode = "WARN";
        else if (p_phys >= 60 && delta >= 15 && c.delta_fund >= 0) qCode = "Q1";
        else if (t_comp >= 62 && c.delta_fund >= 0 && delta < 15) qCode = "Q2";
        else if (p_phys >= 52 && delta >= 15) qCode = "Q1B";
        else if (delta < 0) qCode = "Q4";
        else qCode = "Q3";
      }
      const qi = quadInfo(qCode);
      return {
        ...c,
        s_clim, s_pheno, s_fund, s_mkt, p_phys, t_comp, delta,
        quadrant: { code: qCode, label: qi.label, action: qi.action },
      };
    });

    const core = commodities.filter((c) => c.tier === "core");
    const wSum = core.reduce((acc, c) => acc + c.weight, 0);
    const aggT = r1(core.reduce((acc, c) => acc + c.t_comp * c.weight, 0) / wSum);
    const aggP = r1(core.reduce((acc, c) => acc + c.p_phys * c.weight, 0) / wSum);
    const aggM = r1(core.reduce((acc, c) => acc + c.s_mkt * c.weight, 0) / wSum);
    const aggD = r1(aggP - aggM);

    const valves = d.risk_valves.map((v) => {
      const nv = { ...v };
      if (v.id === "climate_decay") {
        if (curSoi > -4.0 || d.climate.noaa_disc.jas_lanina_prob >= 65) nv.level = "red";
        else if (d.climate.noaa_disc.jas_lanina_prob >= 50 || d.climate.heat.eq_180_100w < 2.5) nv.level = "amber";
        else nv.level = "green";
        nv.status_label = RISK_LABEL[nv.level];
        nv.current_metric = `30日SOI ${curSoi > 0 ? "+" : ""}${curSoi.toFixed(1)} · RONI +${curRoni.toFixed(2)}°C · H2拉尼娜概率 ${d.climate.noaa_disc.jas_lanina_prob}%`;
      } else if (v.id === "energy_biofuel") {
        if (curBrent < 70) nv.level = "red";
        else if (curBrent < 78) nv.level = "amber";
        else nv.level = "green";
        nv.status_label = RISK_LABEL[nv.level];
        nv.current_metric = `布伦特原油 $${curBrent.toFixed(2)}/桶 · 印尼B50 / 巴西E32运行中`;
      } else {
        nv.status_label = RISK_LABEL[nv.level] || nv.status_label;
      }
      return nv;
    });

    // System Auto-Guidance
    const q1Names = core.filter((c) => c.quadrant.code === "Q1").map((c) => c.name);
    const redCount = valves.filter((v) => v.level === "red").length;
    const guidance = d.system_guidance || {
      active_phase: "h1",
      phase_label: "2027 H1 · 热带左侧主升期",
      phase_reason: `当前 RONI +${curRoni.toFixed(2)}°C，H2 拉尼娜概率 ${d.climate.noaa_disc.jas_lanina_prob}%（未达 60% 换挡线），系统自动锁定上半年热带左侧主线`,
      recommended_profile: redCount > 0 ? "conservative" : "balanced",
      recommended_leverage: redCount > 0 ? 1.2 : 1.5,
    };

    const actionHeadline =
      redCount > 0
        ? `高危风控触发（${redCount} 项红灯）：请立即前往「策略控」执行止损减仓，暂缓新增多头。`
        : aggD >= 15
        ? `当前策略：左侧建仓窗口 · 优先布局 ${q1Names.slice(0, 4).join("、")}（现实紧缺而盘面尚冷）；避开大豆单边多头与高拥挤棉花。`
        : "当前策略：预期差收敛 · 以已有底仓顺势持有为主，收紧移动止盈、严禁高位追多。";

    if (!state.strategyPhase) state.strategyPhase = guidance.active_phase;

    state.computed = {
      preset,
      curRoni, curN34, curBrent, curSoi,
      summary: { composite_temp: aggT, physical_temp: aggP, market_temp: aggM, alpha_gap: aggD },
      commodities,
      valves,
      guidance: { ...guidance, action_headline: actionHeadline, q1_count: q1Names.length },
    };

    // Hide/show local override banner & modal clear link (Rule 2: hide when unused)
    document.getElementById("override-banner").classList.toggle("show", Boolean(ov));
    document.getElementById("clear-cal-wrap").style.display = ov ? "block" : "none";
  }

  // ---------- Render: Header ----------
  function renderHeader() {
    const m = state.raw.meta;
    const dot = document.getElementById("live-dot");
    if (!state.cloudPollingTimer) {
      dot.className = "status-dot" + (m.live_engines_ok < 8 ? " warn" : "");
      const shortTs = String(m.generated_at_cst || "").replace(/^20\d{2}-/, "").replace(/\s*CST$/, "");
      document.getElementById("header-sync-text").textContent =
        `${m.live_engines_ok}/${m.live_engines_total} 在线 · ${shortTs}`;
    }
    document.getElementById("hero-engine-badge").textContent =
      `实时 · ${m.live_engines_ok}/${m.live_engines_total}`;
    document.getElementById("modal-sync-meta").textContent =
      `最近全量同步：${m.generated_at_cst}（CFTC 持仓截至 ${m.cftc_as_of}）`;
  }

  // ---------- Render: Tab 1 (Overview) ----------
  function renderThermometerSVG(temp) {
    const cx = 160, cy = 150, r = 114;
    const clamped = clamp(temp, 0, 100);
    const polar = (pct, rad = r) => {
      const ang = Math.PI * (1 - pct / 100);
      return [cx + rad * Math.cos(ang), cy - rad * Math.sin(ang)];
    };
    const arcPath = (p1, p2) => {
      const [x1, y1] = polar(p1);
      const [x2, y2] = polar(p2);
      return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
    };
    const [tx, ty] = polar(clamped, r);
    const [ix, iy] = polar(clamped, r - 17);
    const zone = thermalZone(clamped);
    const colHex = thermalColorHex(clamped);

    const segments = [
      { a: 0, b: 19.2, col: "#38bdf8" },
      { a: 20.8, b: 39.2, col: "#2dd4bf" },
      { a: 40.8, b: 59.2, col: "#eab308" },
      { a: 60.8, b: 79.2, col: "#f97316" },
      { a: 80.8, b: 100, col: "#ef4444" },
    ];
    const ticks = [0, 20, 40, 60, 80, 100].map((v) => {
      const [lx, ly] = polar(v, r + 17);
      return `<text x="${lx.toFixed(1)}" y="${(ly + 4).toFixed(1)}" text-anchor="middle" font-size="10" fill="var(--text-muted)" class="num">${v}°</text>`;
    }).join("");

    return `
      <svg class="gauge-svg" viewBox="0 0 320 174" role="img" aria-label="农产品厄尔尼诺综合温度 ${clamped.toFixed(1)}摄氏度">
        ${segments.map((s) => `<path d="${arcPath(s.a, s.b)}" fill="none" stroke="${s.col}" stroke-width="16" stroke-linecap="round" opacity="0.24"/>`).join("")}
        <path d="${arcPath(0, Math.max(1, clamped))}" fill="none" stroke="${colHex}" stroke-width="16" stroke-linecap="round"/>
        ${ticks}
        <line x1="${ix.toFixed(1)}" y1="${iy.toFixed(1)}" x2="${tx.toFixed(1)}" y2="${ty.toFixed(1)}" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
        <circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="7" fill="#fff" stroke="${colHex}" stroke-width="3.5"/>
        <text x="${cx}" y="${cy - 34}" text-anchor="middle" font-size="44" font-weight="800" fill="var(--text)" class="num" letter-spacing="-1.5">${clamped.toFixed(1)}°C</text>
        <text x="${cx}" y="${cy - 12}" text-anchor="middle" font-size="11.5" fill="var(--text-secondary)">全球 10 大核心农产品综合热度</text>
      </svg>
      <div class="zone-tag" style="background:${zone.bg};color:${zone.color};">${zone.label}</div>
      <div class="thermal-legend" aria-hidden="true">
        <span><i style="background:#38bdf8;"></i>0–20° 冰点</span>
        <span><i style="background:#2dd4bf;"></i>20–40° 冷区</span>
        <span><i style="background:#eab308;"></i>40–60° 蓄势</span>
        <span><i style="background:#f97316;"></i>60–80° 主升</span>
        <span><i style="background:#ef4444;"></i>80–100° 极端</span>
      </div>
    `;
  }

  function renderQuadrantSVG() {
    const W = 340, H = 265, padL = 36, padR = 16, padT = 18, padB = 32;
    const pw = W - padL - padR, ph = H - padT - padB;
    const sx = (v) => padL + (clamp(v, 10, 100) - 10) / 90 * pw;
    const sy = (v) => padT + (1 - (clamp(v, 25, 100) - 25) / 75) * ph;

    const q1Pts = [
      [sx(10), sy(100)], [sx(85), sy(100)], [sx(45), sy(60)], [sx(10), sy(60)],
    ].map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" ");

    const labelPos = {
      palm_oil: { dx: 9, dy: 3, anchor: "start", short: "棕榈油" },
      sugar: { dx: 9, dy: 5, anchor: "start", short: "白糖" },
      cocoa: { dx: -9, dy: -5, anchor: "end", short: "可可" },
      robusta: { dx: 9, dy: 11, anchor: "start", short: "罗布斯塔" },
      rubber: { dx: -9, dy: -6, anchor: "end", short: "天然橡胶" },
      rice: { dx: -9, dy: 11, anchor: "end", short: "大米" },
      cotton: { dx: -9, dy: 14, anchor: "end", short: "棉花" },
      fishmeal: { dx: -9, dy: 4, anchor: "end", short: "秘鲁鱼粉" },
      arabica: { dx: 9, dy: -6, anchor: "start", short: "阿拉比卡" },
      corn: { dx: -9, dy: 11, anchor: "end", short: "玉米" },
      soybeans: { dx: 9, dy: 4, anchor: "start", short: "大豆" },
      wheat: { dx: 9, dy: 4, anchor: "start", short: "小麦" },
    };

    const nodes = state.computed.commodities.map((c) => {
      const x = sx(c.s_mkt), y = sy(c.p_phys);
      const isSel = c.id === state.selectedScatterId;
      const col =
        c.quadrant.code === "Q1" ? "#10b981" :
        c.quadrant.code === "Q2" ? "#f97316" :
        c.quadrant.code === "Q1B" ? "#eab308" :
        c.tier === "satellite" ? "#ef4444" : "#38bdf8";
      const lp = labelPos[c.id] || { dx: 9, dy: 4, anchor: "start", short: c.name };
      return `
        <g class="q-node" data-cid="${c.id}" style="cursor:pointer;">
          ${isSel ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="12" fill="none" stroke="${col}" stroke-width="2" opacity="0.65"/>` : ""}
          <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${isSel ? 7.5 : (c.tier === "satellite" ? 5.5 : 6.5)}" fill="${col}" stroke="var(--bg-elevated)" stroke-width="2"/>
          <text x="${(x + lp.dx).toFixed(1)}" y="${(y + lp.dy).toFixed(1)}" text-anchor="${lp.anchor}" font-size="${isSel ? "11" : "10"}" font-weight="700" fill="var(--text)">${esc(lp.short)}</text>
        </g>
      `;
    }).join("");

    return `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="12品种物理压力与市场热度四象限地图">
        <polygon points="${q1Pts}" fill="rgba(16,185,129,0.12)" stroke="rgba(16,185,129,0.35)" stroke-dasharray="3,3"/>
        <text x="${padL + 6}" y="${padT + 14}" font-size="10" font-weight="700" fill="#10b981">黄金左侧买区（现实紧·盘面冷）</text>
        <rect x="${sx(72).toFixed(1)}" y="${padT}" width="${(sx(100) - sx(72)).toFixed(1)}" height="${ph}" fill="rgba(239,68,68,0.07)"/>
        <text x="${sx(98).toFixed(1)}" y="${H - padB - 6}" text-anchor="end" font-size="9.5" fill="#ef4444">高拥挤·防追高</text>
        <line x1="${padL}" y1="${sy(60).toFixed(1)}" x2="${W - padR}" y2="${sy(60).toFixed(1)}" stroke="var(--border-strong)" stroke-dasharray="3,3"/>
        <line x1="${sx(25).toFixed(1)}" y1="${sy(25).toFixed(1)}" x2="${sx(100).toFixed(1)}" y2="${sy(100).toFixed(1)}" stroke="var(--text-muted)" stroke-width="1" stroke-dasharray="4,4" opacity="0.5"/>
        <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" stroke="var(--border-strong)"/>
        <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="var(--border-strong)"/>
        <text x="${padL + pw / 2}" y="${H - 7}" text-anchor="middle" font-size="10.5" fill="var(--text-secondary)">市场已计价热度 →</text>
        <text x="12" y="${padT + ph / 2}" text-anchor="middle" font-size="10.5" fill="var(--text-secondary)" transform="rotate(-90 12 ${padT + ph / 2})">物理供需压力 →</text>
        ${[40, 60, 80, 100].map((v) => `<text x="${padL - 5}" y="${(sy(v) + 3).toFixed(1)}" text-anchor="end" font-size="9.5" fill="var(--text-muted)" class="num">${v}°</text>`).join("")}
        ${[20, 40, 60, 80, 100].map((v) => `<text x="${sx(v).toFixed(1)}" y="${H - padB + 13}" text-anchor="middle" font-size="9.5" fill="var(--text-muted)" class="num">${v}°</text>`).join("")}
        ${nodes}
      </svg>
    `;
  }

  function renderScatterTooltip() {
    const tip = document.getElementById("scatter-tooltip");
    if (!state.selectedScatterId) {
      tip.style.display = "none";
      return;
    }
    const c = state.computed.commodities.find((x) => x.id === state.selectedScatterId);
    if (!c) { tip.style.display = "none"; return; }
    tip.style.display = "flex";
    const qi = quadInfo(c.quadrant.code);
    tip.innerHTML = `
      <div>
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <strong>${esc(c.name)}</strong>
          <span class="badge ${qi.cls}">${esc(qi.label)}</span>
        </div>
        <div style="color:var(--text-secondary);margin-top:3px;" class="num">
          综合 ${c.t_comp.toFixed(1)}°C · 物理 ${c.p_phys.toFixed(1)}°C · 盘面 ${c.s_mkt.toFixed(1)}°C · 预期差 <strong style="color:var(--alpha);">${c.delta >= 0 ? "+" : ""}${c.delta.toFixed(1)}°C</strong>
        </div>
      </div>
      <button class="icon-btn primary" id="btn-jump-comm" data-cid="${c.id}" style="height:36px;flex-shrink:0;">详情 →</button>
    `;
    document.getElementById("btn-jump-comm").addEventListener("click", () => {
      state.commFilter = "all";
      state.expandedComms.add(c.id);
      switchTab("commodities", false);
      renderCommodities();
      setTimeout(() => {
        const target = document.getElementById(`comm-card-${c.id}`);
        if (target) target.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 60);
    });
  }

  function renderOverview() {
    const { summary, preset, curRoni, curN34, curBrent, guidance } = state.computed;
    const d = state.raw;

    document.getElementById("thermo-gauge-container").innerHTML = renderThermometerSVG(summary.composite_temp);

    document.getElementById("val-phys-temp").textContent = `${summary.physical_temp.toFixed(1)}°C`;
    document.getElementById("val-phys-temp").style.color = thermalColor(summary.physical_temp);
    document.getElementById("bar-phys-temp").style.width = `${summary.physical_temp}%`;
    document.getElementById("bar-phys-temp").style.background = thermalColor(summary.physical_temp);

    document.getElementById("val-mkt-temp").textContent = `${summary.market_temp.toFixed(1)}°C`;
    document.getElementById("val-mkt-temp").style.color = thermalColor(summary.market_temp);
    document.getElementById("bar-mkt-temp").style.width = `${summary.market_temp}%`;
    document.getElementById("bar-mkt-temp").style.background = thermalColor(summary.market_temp);

    const gapEl = document.getElementById("val-alpha-gap");
    gapEl.textContent = `${summary.alpha_gap >= 0 ? "+" : ""}${summary.alpha_gap.toFixed(1)}°C`;
    document.getElementById("alpha-callout").classList.toggle("cool", summary.alpha_gap < 15);
    document.getElementById("alpha-verdict").textContent = guidance.action_headline;
    document.getElementById("btn-jump-q1").textContent = `查看今日 ${guidance.q1_count} 大黄金左侧品种 →`;

    // Folded model proof & weight presets
    const bt = d.backtest_stats;
    document.getElementById("preset-summary-tag").textContent =
      state.weightPresetId === "baseline"
        ? `· 历史4季胜率 ${preset.win}`
        : `· 已切换：${preset.name}`;
    document.getElementById("preset-backtest-note").textContent = `4季均涨 ${preset.q1_4q} · 胜率 ${preset.win}`;
    document.getElementById("backtest-proof-grid").innerHTML = `
      <div class="proof-cell"><div class="proof-num num">${bt.q1_avg_4q}</div><div class="proof-lbl">左侧买点4季均涨</div></div>
      <div class="proof-cell"><div class="proof-num num">${bt.q1_win_rate_4q}</div><div class="proof-lbl">4季正收益胜率</div></div>
      <div class="proof-cell"><div class="proof-num num">${bt.q1_false_pos_gt5_drop}</div><div class="proof-lbl">深跌&gt;5%误报率</div></div>
    `;
    document.getElementById("weight-presets-row").innerHTML = bt.weight_presets
      .map((p) => `<button class="seg-btn ${p.id === state.weightPresetId ? "active" : ""}" data-preset="${p.id}">${esc(p.name)}</button>`)
      .join("");

    // 4 Core KPI Tiles (unified badges: 实时 / 官报定稿)
    const kpis = [
      {
        lbl: "NOAA 官方 RONI",
        live: d.climate.roni.status === "live",
        val: `+${curRoni.toFixed(2)}°C`,
        color: curRoni >= 2.0 ? "var(--extreme)" : "var(--hot)",
        meta: `≥+2.0°C 极强 · ${d.climate.roni.season}`,
      },
      {
        lbl: "周度 Niño 3.4",
        live: d.climate.wksst.status === "live",
        val: `+${curN34.toFixed(1)}°C`,
        color: "var(--extreme)",
        meta: `连${d.climate.wksst.weeks_ge_3}周≥+3°C · ${d.climate.wksst.as_of}`,
      },
      {
        lbl: "秘鲁沿岸 Niño 1+2",
        live: d.climate.wksst.status === "live",
        val: `+${d.climate.wksst.nino12.toFixed(1)}°C`,
        color: "var(--extreme)",
        meta: `近峰 +${d.climate.wksst.nino12_peak_recent.toFixed(1)}°C · 破纪录`,
      },
      {
        lbl: "布伦特原油",
        live: d.markets.brent.status === "live",
        val: `$${curBrent.toFixed(2)}`,
        color: curBrent < 70 ? "var(--extreme)" : "var(--alpha)",
        meta: `生柴安全线 $70 · ${curBrent >= 70 ? "安全" : "高危!"}`,
      },
    ];
    document.getElementById("hero-kpi-grid").innerHTML = kpis.map((k) => `
      <div class="kpi-tile">
        <div class="kpi-top">
          <span>${esc(k.lbl)}</span>
          <span class="badge ${k.live ? "badge-live" : "badge-base"}">${k.live ? "实时" : "官报定稿"}</span>
        </div>
        <div class="kpi-val num" style="color:${k.color};">${k.val}</div>
        <div class="kpi-meta">${esc(k.meta)}</div>
      </div>
    `).join("");

    // Quadrant Scatter (tap same dot again deselects!)
    const qBox = document.getElementById("quadrant-chart");
    qBox.innerHTML = renderQuadrantSVG();
    renderScatterTooltip();
    qBox.querySelectorAll(".q-node").forEach((node) => {
      node.addEventListener("click", () => {
        const cid = node.getAttribute("data-cid");
        state.selectedScatterId = state.selectedScatterId === cid ? null : cid;
        renderOverview();
      });
    });
  }

  // ---------- Render: Tab 2 (Causal Chain & 2027 Scenarios) ----------
  function renderOceanChartSVG() {
    const sst = (state.raw.climate.wksst.series || []).slice(-20);
    const heat = (state.raw.climate.heat.series || []).slice(-14);
    const W = 340, H = 175, padL = 34, padR = 14, padT = 20, padB = 26;
    const pw = W - padL - padR, ph = H - padT - padB;
    if (!sst.length) return `<div style="padding:16px;text-align:center;color:var(--text-muted);">暂无序列数据</div>`;

    const allVals = [...sst.map((d) => d.nino34), ...heat.map((d) => d.eq_180_100w), 0, 4];
    const minV = Math.floor(Math.min(...allVals) - 0.3);
    const maxV = Math.ceil(Math.max(...allVals) + 0.3);
    const sy = (v) => padT + (1 - (v - minV) / (maxV - minV)) * ph;

    const sstPath = sst.map((p, i) => `${i === 0 ? "M" : "L"} ${(padL + (i / Math.max(1, sst.length - 1)) * pw).toFixed(1)} ${sy(p.nino34).toFixed(1)}`).join(" ");
    const heatPath = heat.map((p, i) => `${i === 0 ? "M" : "L"} ${(padL + (i / Math.max(1, heat.length - 1)) * pw).toFixed(1)} ${sy(p.eq_180_100w).toFixed(1)}`).join(" ");
    const lastSst = sst[sst.length - 1];
    const lastHeat = heat[heat.length - 1];

    return `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="NOAA表层海温与次表层热含量对比">
        <line x1="${padL}" y1="${sy(0).toFixed(1)}" x2="${W - padR}" y2="${sy(0).toFixed(1)}" stroke="var(--border-strong)" stroke-dasharray="3,3"/>
        <text x="${padL - 5}" y="${(sy(0) + 3).toFixed(1)}" text-anchor="end" font-size="9.5" fill="var(--text-muted)" class="num">0°</text>
        <text x="${padL - 5}" y="${(sy(maxV) + 8).toFixed(1)}" text-anchor="end" font-size="9.5" fill="var(--text-muted)" class="num">+${maxV}°</text>
        <path d="${heatPath}" fill="none" stroke="#38bdf8" stroke-width="2.2" stroke-dasharray="4,2"/>
        <path d="${sstPath}" fill="none" stroke="#f97316" stroke-width="2.6" stroke-linecap="round"/>
        <circle cx="${(W - padR).toFixed(1)}" cy="${sy(lastSst.nino34).toFixed(1)}" r="4" fill="#f97316"/>
        ${lastHeat ? `<circle cx="${(W - padR).toFixed(1)}" cy="${sy(lastHeat.eq_180_100w).toFixed(1)}" r="3.5" fill="#38bdf8"/>` : ""}
        <text x="${padL}" y="13" font-size="10" font-weight="700" fill="#f97316">● 表层 Niño 3.4 (+${lastSst.nino34.toFixed(1)}°C)</text>
        <text x="${W - padR}" y="13" text-anchor="end" font-size="10" font-weight="700" fill="#38bdf8">-- 次表层热含量 (+${lastHeat ? lastHeat.eq_180_100w.toFixed(2) : "--"}°C)</text>
        <text x="${padL}" y="${H - 7}" font-size="9.5" fill="var(--text-muted)" class="num">${sst[0].date}</text>
        <text x="${W - padR}" y="${H - 7}" text-anchor="end" font-size="9.5" fill="var(--text-muted)" class="num">${lastSst.date}</text>
      </svg>
    `;
  }

  function renderChainTab() {
    document.getElementById("chain-triggers").innerHTML = CAUSAL_CHAINS.map((ch) =>
      `<button class="trigger-chip ${ch.id === state.selectedChainId ? "active" : ""}" data-chain="${ch.id}">${esc(ch.label)}</button>`
    ).join("");

    const activeChain = CAUSAL_CHAINS.find((c) => c.id === state.selectedChainId) || CAUSAL_CHAINS[0];
    document.getElementById("chain-steps").innerHTML = activeChain.steps.map((s, idx) => `
      <div class="chain-step" data-step="${idx + 1}">
        <div class="chain-stage">${esc(s.stage)}</div>
        <div class="chain-text">${esc(s.text)}</div>
      </div>
    `).join("");

    document.getElementById("bio-lag-list").innerHTML = BIO_LAG_STAGES.map((st) => `
      <div class="lag-item">
        <div class="lag-time num">${esc(st.time)}</div>
        <div class="lag-desc"><strong>${esc(st.title)}：</strong>${esc(st.desc)}</div>
      </div>
    `).join("");

    document.getElementById("ocean-chart").innerHTML = renderOceanChartSVG();

    const sm = state.raw.scenarios_meta;
    document.getElementById("scenario-selector").innerHTML = Object.entries(sm).map(([id, meta]) =>
      `<button class="seg-btn ${id === state.selectedScenarioId ? "active" : ""}" data-scen="${id}">${esc(meta.name)}</button>`
    ).join("");

    const curScen = sm[state.selectedScenarioId];
    const [t0, t1, t2] = curScen.temps;
    document.getElementById("scenario-detail").innerHTML = `
      <div class="scenario-summary">
        <div style="font-weight:700;font-size:13px;margin-bottom:4px;">${esc(curScen.subtitle)}</div>
        <div style="color:var(--text-secondary);margin-bottom:8px;">${esc(curScen.drivers)}</div>
        <div class="scenario-trajectory">
          <div class="traj-box"><div class="traj-lbl">当前实时</div><div class="traj-val num" style="color:${thermalColor(t0)};">${t0.toFixed(1)}°C</div></div>
          <div class="traj-box"><div class="traj-lbl">2027 上半年</div><div class="traj-val num" style="color:${thermalColor(t1)};">${t1.toFixed(1)}°C</div></div>
          <div class="traj-box"><div class="traj-lbl">2027 下半年</div><div class="traj-val num" style="color:${thermalColor(t2)};">${t2.toFixed(1)}°C</div></div>
        </div>
        <div style="margin-top:6px;"><strong>上半年领涨：</strong>${esc(curScen.h1_leaders)}</div>
        <div style="margin-top:3px;"><strong>下半年轮动：</strong>${esc(curScen.h2_leaders)}</div>
      </div>
    `;

    const coreComms = state.computed.commodities.filter((c) => c.tier === "core");
    document.getElementById("scenario-migration-list").innerHTML = coreComms.map((c) => {
      const [, h1T, h2T] = c.scenarios[state.selectedScenarioId];
      const shift = r1(h2T - h1T);
      const shiftBadge =
        shift >= 8 ? `<span class="badge badge-q1">下半年拉尼娜接力 +${shift.toFixed(1)}°C</span>` :
        shift <= -8 ? `<span class="badge badge-warn">下半年退烧 ${shift.toFixed(1)}°C</span>` :
        `<span class="badge badge-base">上下半年 ${shift >= 0 ? "+" : ""}${shift.toFixed(1)}°C</span>`;
      return `
        <div class="mig-row">
          <div class="mig-top"><strong>${esc(c.name)}</strong>${shiftBadge}</div>
          <div class="mig-bars">
            <div class="mini-bar-wrap">
              <span>H1</span>
              <div class="mini-track"><div class="mini-fill" style="width:${h1T}%;background:${thermalColor(h1T)};"></div></div>
              <span class="num" style="width:42px;text-align:right;font-weight:700;color:var(--text);">${h1T.toFixed(1)}°C</span>
            </div>
            <div class="mini-bar-wrap">
              <span>H2</span>
              <div class="mini-track"><div class="mini-fill" style="width:${h2T}%;background:${thermalColor(h2T)};"></div></div>
              <span class="num" style="width:42px;text-align:right;font-weight:700;color:var(--text);">${h2T.toFixed(1)}°C</span>
            </div>
          </div>
        </div>
      `;
    }).join("");
  }

  // ---------- Render: Tab 3 (12 Commodities) ----------
  function renderCommodities() {
    const filters = [
      { id: "all", label: "全部 (12)" },
      { id: "Q1", label: "黄金左侧" },
      { id: "Q2", label: "趋势共振" },
      { id: "latent", label: "拉尼娜潜伏/对冲" },
      { id: "sat", label: "预警卫星 (2)" },
    ];
    document.getElementById("comm-filter-row").innerHTML = filters.map((f) =>
      `<button class="seg-btn ${f.id === state.commFilter ? "active" : ""}" data-cfilter="${f.id}">${f.label}</button>`
    ).join("");

    const sorts = [
      { id: "delta", label: "按预期差" },
      { id: "t_comp", label: "按综合温" },
      { id: "p_phys", label: "按物理压力" },
    ];
    document.getElementById("comm-sort-row").innerHTML = sorts.map((s) =>
      `<button class="seg-btn ${s.id === state.commSort ? "active" : ""}" data-csort="${s.id}">${s.label}</button>`
    ).join("");

    let list = [...state.computed.commodities];
    if (state.commFilter === "Q1") list = list.filter((c) => c.quadrant.code === "Q1");
    else if (state.commFilter === "Q2") list = list.filter((c) => c.quadrant.code === "Q2");
    else if (state.commFilter === "latent") list = list.filter((c) => ["Q1B", "Q3", "Q4"].includes(c.quadrant.code));
    else if (state.commFilter === "sat") list = list.filter((c) => c.tier === "satellite");

    list.sort((a, b) => b[state.commSort] - a[state.commSort]);
    document.getElementById("comm-count-label").textContent =
      `共 ${list.length} 个品种（点卡片展开/收起深度研判）`;

    document.getElementById("commodity-list").innerHTML = list.map((c) => {
      const isOpen = state.expandedComms.has(c.id);
      const qi = quadInfo(c.quadrant.code);
      return `
        <article class="commodity-card ${isOpen ? "open" : ""}" id="comm-card-${c.id}">
          <div class="comm-head" data-toggle-comm="${c.id}">
            <div>
              <div class="comm-name-row">
                <span class="comm-name">${esc(c.name)}</span>
                <span class="badge ${qi.cls}">${esc(qi.label)}</span>
                <span class="comm-chev" aria-hidden="true">▼</span>
              </div>
              <div style="font-size:11.5px;color:var(--text-secondary);margin-top:3px;">${esc(c.lag_quarters)}</div>
            </div>
            <div class="comm-temp-col">
              <div class="comm-temp-big num" style="color:${thermalColor(c.t_comp)};">${c.t_comp.toFixed(1)}°C</div>
              <div class="comm-delta num" style="color:${c.delta >= 15 ? "var(--alpha)" : c.delta < 0 ? "var(--cold)" : "var(--text-secondary)"};">
                预期差 ${c.delta >= 0 ? "+" : ""}${c.delta.toFixed(1)}°C
              </div>
            </div>
          </div>

          <div class="comm-metrics">
            <div class="dim-cell">
              <div class="dim-lbl">气候冲击</div>
              <div class="dim-val num">${c.s_clim.toFixed(0)}°C</div>
              <div class="mini-track"><div class="mini-fill" style="width:${c.s_clim}%;background:${thermalColor(c.s_clim)};"></div></div>
            </div>
            <div class="dim-cell">
              <div class="dim-lbl">物候叠加</div>
              <div class="dim-val num">${c.s_pheno.toFixed(0)}°C</div>
              <div class="mini-track"><div class="mini-fill" style="width:${c.s_pheno}%;background:${thermalColor(c.s_pheno)};"></div></div>
            </div>
            <div class="dim-cell">
              <div class="dim-lbl">供需基本面</div>
              <div class="dim-val num">${c.s_fund.toFixed(0)}°C</div>
              <div class="mini-track"><div class="mini-fill" style="width:${c.s_fund}%;background:${thermalColor(c.s_fund)};"></div></div>
            </div>
            <div class="dim-cell">
              <div class="dim-lbl">市场热度</div>
              <div class="dim-val num">${c.s_mkt.toFixed(0)}°C</div>
              <div class="mini-track"><div class="mini-fill" style="width:${c.s_mkt}%;background:${thermalColor(c.s_mkt)};"></div></div>
            </div>
          </div>

          <div class="comm-quote-line">
            <div><strong style="color:var(--text);">行情参考：</strong>${esc(c.price_display)}</div>
            <div><strong style="color:var(--text);">资金持仓：</strong>${esc(c.cftc_display)}</div>
          </div>

          <div class="comm-expand">
            <div class="dossier-block">
              <div class="dossier-lbl">核心看多逻辑</div>
              <div>${esc(c.bull_thesis)}</div>
            </div>
            <div class="dossier-block">
              <div class="dossier-lbl bear">反方分歧与风险（正反兼听）</div>
              <div>${esc(c.bear_debate)}</div>
            </div>
            <div class="dossier-block">
              <div class="dossier-lbl">历史强厄尔尼诺战绩</div>
              <div>${esc(c.hist_perf)}</div>
            </div>
            <div class="dossier-block">
              <div class="dossier-lbl">中美双轨交易工具</div>
              <div>• <strong>国际/美股：</strong>${esc(c.tools_us)}<br/>• <strong>国内期货：</strong>${esc(c.tools_cn)}</div>
            </div>
          </div>

          <div class="comm-footer">
            <span>物理压力 ${c.p_phys.toFixed(1)}°C · 建议：${esc(qi.action)}</span>
            <a class="source-link" href="${esc(c.source_url)}" target="_blank" rel="noopener">查证 ↗</a>
          </div>
        </article>
      `;
    }).join("");
  }

  // ---------- Render: Tab 4 (Intelligence & Audit) ----------
  function renderIntelTab() {
    // 1. Auto-translated Authoritative News Feed (placed first for immediate scan!)
    const newsCats = [
      { id: "all", label: "全部报道" },
      { id: "climate", label: "气象诊断" },
      { id: "supply", label: "供需产区" },
      { id: "logistics", label: "航运政策" },
      { id: "institutional", label: "机构观点" },
    ];
    document.getElementById("news-filter-row").innerHTML = newsCats.map((n) =>
      `<button class="seg-btn ${n.id === state.newsFilter ? "active" : ""}" data-nfilter="${n.id}">${n.label}</button>`
    ).join("");

    const filteredNews = state.raw.intelligence.filter((item) =>
      state.newsFilter === "all" || item.category === state.newsFilter
    );
    document.getElementById("news-feed-list").innerHTML = filteredNews.length
      ? filteredNews.map((item) => `
          <a class="news-item" href="${esc(item.url)}" target="_blank" rel="noopener">
            <div class="news-meta">
              <span class="badge ${item.pinned ? "badge-q1" : "badge-q1b"}">${esc(item.zh_tag)}</span>
              <span>${esc(item.source)}</span>
              <span class="num">· ${esc(item.published)}</span>
              <span class="badge ${item.live ? "badge-live" : "badge-base"}">${item.live ? "实时" : "官报定稿"}</span>
            </div>
            <div class="news-title">${esc(item.title)} ↗</div>
            ${item.title_en ? `<div class="news-en">原文：${esc(item.title_en)}</div>` : ""}
            ${item.summary ? `<div class="news-sum">${esc(item.summary)}</div>` : ""}
          </a>
        `).join("")
      : `<div style="padding:14px 0;text-align:center;color:var(--text-muted);font-size:12px;">该分类暂无最新报道，再点一次分类按钮可返回全部</div>`;

    // 2. Climate & Hydrology Audit Table (unified badges + .source-link)
    const cl = state.raw.climate;
    const climateRows = [
      { name: "NOAA 官方相对尼诺 RONI", val: `+${cl.roni.value.toFixed(2)}°C`, sub: cl.roni.season, note: "2026新官方标准，≥+2.0°C 确认极强", live: cl.roni.status === "live", url: cl.roni.source_url },
      { name: "周度 Niño 3.4（表层绝对距平）", val: `+${cl.wksst.nino34.toFixed(1)}°C`, sub: cl.wksst.as_of, note: `连${cl.wksst.weeks_ge_3}周≥+3.0°C，叠加全球变暖绝对热胁迫创纪录`, live: cl.wksst.status === "live", url: cl.wksst.source_url },
      { name: "秘鲁沿岸 Niño 1+2", val: `+${cl.wksst.nino12.toFixed(1)}°C`, sub: cl.wksst.as_of, note: "双口径历史最高，秘鲁鱼粉崩溃与厄瓜多尔洪涝物理源头", live: cl.wksst.status === "live", url: cl.wksst.source_url },
      { name: "0–300米 次表层热含量", val: `+${cl.heat.eq_180_100w.toFixed(2)}°C`, sub: cl.heat.as_of, note: `较峰值 +${cl.heat.peak_recent.toFixed(2)}°C 回落，暖水缩水预示春季衰减`, live: cl.heat.status === "live", url: cl.heat.source_url },
      { name: "多变量 ENSO 指数 MEI.v2", val: `+${cl.mei.value.toFixed(2)}`, sub: cl.mei.as_of, note: "海温/风场/气压全面耦合共振", live: cl.mei.status === "live", url: cl.mei.source_url },
      { name: "南方涛动指数 SOI（澳气象局/NOAA）", val: `${cl.bom.soi_30d} / ${cl.soi.value}`, sub: cl.bom.as_of, note: "连续四周回升至 -4 以上即为大气衰减首信号", live: cl.soi.status === "live", url: cl.bom.source_url },
      { name: "印度洋偶极子 IOD", val: `${cl.bom.iod >= 0 ? "+" : ""}${cl.bom.iod.toFixed(2)}°C`, sub: cl.bom.as_of, note: cl.bom.iod_status, live: cl.bom.status === "live", url: cl.bom.source_url },
      { name: "太平洋年代际振荡 PDO", val: `${cl.pdo.value.toFixed(2)}`, sub: cl.pdo.as_of, note: "深度冷相位，大幅抬高 2027 H2 快速翻转拉尼娜概率", live: cl.pdo.status === "live", url: cl.pdo.source_url },
    ];
    document.getElementById("climate-audit-list").innerHTML = climateRows.map((r) => `
      <div class="data-row">
        <div class="data-left">
          <div class="data-name">
            <span>${esc(r.name)}</span>
            <span class="badge ${r.live ? "badge-live" : "badge-base"}">${r.live ? "实时" : "官报定稿"}</span>
          </div>
          <div class="data-note">${esc(r.note)}</div>
        </div>
        <div class="data-right">
          <div class="data-val num">${esc(r.val)}</div>
          <div class="data-sub">${esc(r.sub)}</div>
          <div style="margin-top:4px;"><a class="source-link" href="${esc(r.url)}" target="_blank" rel="noopener">查证 ↗</a></div>
        </div>
      </div>
    `).join("");

    // 3. Logistics & Fertilizers (unified risk labels: 安全/关注/高危)
    const logs = Object.values(state.raw.logistics);
    document.getElementById("logistics-list").innerHTML = logs.map((l) => `
      <div class="data-row">
        <div class="data-left">
          <div class="data-name">
            <span>${esc(l.name)}</span>
            <span class="light-pill ${l.level}">${RISK_LABEL[l.level] || "关注"}</span>
          </div>
          <div class="data-note">${esc(l.alert)}</div>
        </div>
        <div class="data-right">
          <div class="data-val num">${esc(l.metric)}</div>
          <div class="data-sub">${esc(l.as_of)}</div>
          <div style="margin-top:4px;"><a class="source-link" href="${esc(l.source_url)}" target="_blank" rel="noopener">查证 ↗</a></div>
        </div>
      </div>
    `).join("");

    // 4. Market Quotes
    const mCats = [
      { id: "etf", label: "美股农业ETF" },
      { id: "cn", label: "国内主力期货" },
      { id: "global", label: "国际农产品期货" },
      { id: "macro", label: "原油与汇率" },
    ];
    document.getElementById("market-cat-row").innerHTML = mCats.map((c) =>
      `<button class="seg-btn ${c.id === state.marketCat ? "active" : ""}" data-mcat="${c.id}">${c.label}</button>`
    ).join("");

    const mk = state.raw.markets;
    const cn = state.raw.china_futures;
    let cards = [];
    if (state.marketCat === "etf") cards = ["dba", "moo", "cane", "etf_corn", "soyb", "weat"].map((k) => mk[k]);
    else if (state.marketCat === "global") cards = ["corn", "soybeans", "soybean_oil", "wheat", "sugar", "cocoa", "arabica", "cotton", "rice"].map((k) => mk[k]);
    else if (state.marketCat === "macro") cards = ["brent", "wti", "usdbrl", "usdmyr", "usdcny", "dxy"].map((k) => mk[k]);
    else {
      cards = Object.values(cn).map((x) => ({
        symbol: x.code, label: `${x.name} (${x.exchange.split(" ")[0]})`,
        price: x.price, unit: x.unit, chg_1d_pct: x.chg_pct,
        status: x.status, pct_52w: null, source_url: x.source_url,
      }));
    }
    document.getElementById("market-quote-grid").innerHTML = cards.map((q) => `
      <a class="quote-card" href="${esc(q.source_url)}" target="_blank" rel="noopener">
        <div class="quote-sym">
          <span>${esc(q.label)}</span>
          <span class="badge ${q.status === "live" ? "badge-live" : "badge-base"}">${q.status === "live" ? "实时" : "官报定稿"}</span>
        </div>
        <div class="quote-price num">${q.price} <span style="font-size:10.5px;font-weight:500;color:var(--text-muted);">${esc(q.unit || "")}</span></div>
        <div style="font-size:11px;display:flex;justify-content:space-between;">
          <span class="num ${q.chg_1d_pct >= 0 ? "up" : "down"}">${q.chg_1d_pct >= 0 ? "+" : ""}${q.chg_1d_pct}%</span>
          <span class="num" style="color:var(--text-muted);">${q.pct_52w != null ? `年内${q.pct_52w}%水位` : q.symbol}</span>
        </div>
      </a>
    `).join("");

    // 5. Folded 18 Official Sources Registry
    document.getElementById("source-registry-list").innerHTML = state.raw.source_registry.map((s) => `
      <div class="data-row">
        <div class="data-left">
          <div class="data-name">
            <span class="badge ${s.auto ? "badge-live" : "badge-base"}">${s.auto ? "实时" : "官报定稿"}</span>
            <span>${esc(s.name)}</span>
          </div>
          <div class="data-note">${esc(s.freq)} · 红线：${esc(s.trigger)}</div>
        </div>
        <div class="data-right">
          <a class="source-link" href="${esc(s.url)}" target="_blank" rel="noopener">查证 ↗</a>
        </div>
      </div>
    `).join("");
  }

  // ---------- Render: Tab 5 (Strategy, Traps, Risk Valves & Calc) ----------
  function renderStrategyTab() {
    const { valves, guidance } = state.computed;

    document.getElementById("risk-valves-list").innerHTML = valves.map((v) => `
      <div class="valve-card ${v.level}">
        <div class="valve-head">
          <div class="valve-title">${esc(v.title)}</div>
          <span class="light-pill ${v.level}">● ${esc(RISK_LABEL[v.level] || v.status_label)}</span>
        </div>
        <div style="font-size:12px;font-weight:700;margin-bottom:3px;" class="num">${esc(v.current_metric)}</div>
        <div style="font-size:11.5px;color:var(--text-secondary);margin-bottom:4px;"><strong>熔断红线：</strong>${esc(v.threshold)}</div>
        <div style="font-size:12px;color:var(--text);"><strong>应对指引：</strong>${esc(v.action)}</div>
      </div>
    `).join("");

    // System Auto-Judged Phase Note
    document.getElementById("phase-auto-note").innerHTML =
      `<strong>系统当前锁定：${esc(guidance.phase_label)}</strong><div style="color:var(--text-secondary);margin-top:2px;">${esc(guidance.phase_reason)}</div>`;

    document.getElementById("phase-toggle-row").innerHTML = `
      <button class="seg-btn ${state.strategyPhase === "h1" ? "active" : ""}" data-sphase="h1">${guidance.active_phase === "h1" ? "★ 当前执行：2027 上半年" : "回看：2027 上半年"}</button>
      <button class="seg-btn ${state.strategyPhase === "h2" ? "active" : ""}" data-sphase="h2">${guidance.active_phase === "h2" ? "★ 当前执行：2027 下半年" : "下一阶段预案：2027 下半年"}</button>
    `;

    const h1Html = `
      <div class="strat-box">
        <div class="strat-title">① 核心左侧单边主多（现实极紧 · 盘面尚冷）</div>
        <div class="strat-body">
          • <strong>首选·棕榈油：</strong>跨越 2027 Q2–Q4 滞后减产峰；国内用<strong>大商所棕榈油 P</strong>（进口依存~100%），国际用马来毛棕榈油期货。<br/>
          • <strong>政策托底·白糖：</strong>用 <strong>ICE 原糖 / 美股 CANE ETF</strong>（分散远月合约，注：费率 2.80% 且发 K-1），严禁用国内郑糖替代。<br/>
          • <strong>轧空弹性·可可 &amp; 罗布斯塔：</strong>科特迪瓦到港 -47% 叠加基金极度净空，瞄准上半年空头回补。
        </div>
      </div>
      <div class="strat-box">
        <div class="strat-title">② 跨品种中性对冲（剥离美元与宏观衰退波动）</div>
        <div class="strat-body">
          • <strong>多棕榈油 / 空美豆：</strong>收割 +46.7°C 极端相对温差（热带旱灾减产 vs 南美创纪录丰产）。<br/>
          • <strong>多罗布斯塔 / 空阿拉比卡：</strong>收割越南高地旱警 vs 巴西阿拉比卡创纪录丰产的结构分化。
        </div>
      </div>
      <div class="strat-box">
        <div class="strat-title">③ 国内高映射期货 &amp; 美股 ETF 选型提醒</div>
        <div class="strat-body">
          • <strong>国内直连：</strong>大商所棕榈油 P、上期所沪胶 RU / 能源中心 20 号胶 NR（回调低吸，不追高）。<br/>
          • <strong>美股避坑：</strong><strong>DBA</strong> 逾半数为畜牧/玉米/大豆且<strong>不含棕榈油和橡胶</strong>，更适合下半年；<strong>MOO</strong>（农业股/农化农机，低波动 Beta 0.33）可作底仓。
        </div>
      </div>
    `;

    const h2Html = `
      <div class="strat-box">
        <div class="strat-title">① 顺应太平洋相变：拉尼娜接力主升</div>
        <div class="strat-body">
          • <strong>玉米（CBOT / CORN ETF / 大商所 C）：</strong>全球库消比 11 年新低 + 基金极度净空，下半年随拉尼娜干旱预期接棒领涨。<br/>
          • <strong>大豆（CBOT / SOYB ETF / 豆粕）：</strong>上半年作对冲空腿，一旦 H2 拉尼娜概率破 60% 即平空反手做多阿根廷干旱风险。<br/>
          • <strong>棕榈油冲刺全年巅峰：</strong>12–16 个月花序流产账单将在下半年集中释放。
        </div>
      </div>
      <div class="strat-box">
        <div class="strat-title">② 坚决退烧止盈（防 2024 大米暴跌 -29% 重演）</div>
        <div class="strat-body">
          • 拉尼娜改善南亚季风并叠加巴西新榨季复产，下半年果断止盈<strong>大米与白糖</strong>，或切入「多玉米大豆 / 空大米白糖」。
        </div>
      </div>
    `;
    document.getElementById("strategy-cards").innerHTML = state.strategyPhase === "h1" ? h1Html : h2Html;

    document.getElementById("ashare-trap-table").innerHTML = `
      <thead><tr><th>2016 实证对照</th><th>商品期货</th><th>A股龙头</th><th>背离根源</th></tr></thead>
      <tbody>
        ${state.raw.china_ashare_traps.map((t) => `
          <tr>
            <td><strong>${esc(t.commodity)}</strong></td>
            <td class="num up" style="font-weight:800;">${esc(t.fut_ret)}</td>
            <td><strong>${esc(t.stock)}</strong><div class="num down" style="font-weight:800;">${esc(t.stk_ret)}</div></td>
            <td style="color:var(--text-secondary);font-size:11.5px;">${esc(t.reason)}</td>
          </tr>
        `).join("")}
      </tbody>
    `;

    renderCalculator();
  }

  function renderCalculator() {
    const capEl = document.getElementById("calc-capital");
    const curEl = document.getElementById("calc-currency");
    const profEl = document.getElementById("calc-profile");
    const levEl = document.getElementById("calc-leverage");

    const capital = Math.max(0, parseFloat(capEl.value) || 0);
    const currency = curEl.value;
    const profile = profEl.value;
    const lev = Math.max(1, parseFloat(levEl.value) || 1);
    saveJSON(STORAGE_KEYS.calc, { capital, currency, profile, lev });

    // One-tap quick capital chips (no wrestling with iPhone keypad!)
    const quickVals = currency === "USD"
      ? [{ v: 20000, l: "$2万" }, { v: 50000, l: "$5万" }, { v: 100000, l: "$10万" }, { v: 300000, l: "$30万" }]
      : [{ v: 100000, l: "¥10万" }, { v: 300000, l: "¥30万" }, { v: 500000, l: "¥50万" }, { v: 1000000, l: "¥100万" }];
    document.getElementById("calc-quick-amounts").innerHTML = quickVals.map((q) =>
      `<button class="seg-btn ${capital === q.v ? "active" : ""}" data-qamt="${q.v}">${q.l}</button>`
    ).join("");

    const warnEl = document.getElementById("calc-leverage-warning");
    if (lev > 2.0) {
      warnEl.style.display = "block";
      warnEl.textContent = `⚠ 超过 2.0x 安全杠杆红线（当前 ${lev.toFixed(1)}x）：强厄尔尼诺期间交易所易临时提保，高杠杆极易被天气预报短线震荡强平！`;
    } else {
      warnEl.style.display = "none";
    }

    const templates = {
      conservative: [
        { name: "H1 黄金左侧核心（棕榈油/白糖/MOO）", pct: 30 },
        { name: "跨品种中性对冲（多棕油/空大豆）", pct: 25 },
        { name: "H2 拉尼娜潜伏预备仓（玉米/DBA）", pct: 15 },
        { name: "现金与保证金安全垫", pct: 30 },
      ],
      balanced: [
        { name: "H1 黄金左侧核心（棕榈油/白糖/可可/罗豆）", pct: 45 },
        { name: "跨品种中性对冲（多棕油/空大豆）", pct: 20 },
        { name: "H2 拉尼娜潜伏预备仓（玉米/CORN）", pct: 15 },
        { name: "现金与保证金安全垫", pct: 20 },
      ],
      aggressive: [
        { name: "H1 黄金左侧核心（棕榈油/白糖/可可/罗豆）", pct: 55 },
        { name: "趋势共振回调低吸（天然橡胶）", pct: 15 },
        { name: "H2 拉尼娜潜伏预备仓（玉米/大豆）", pct: 15 },
        { name: "现金与保证金安全垫（底线）", pct: 15 },
      ],
    };
    const rows = templates[profile] || templates.balanced;
    const sym = currency === "USD" ? "$" : "¥";
    const fmt = (n) => `${sym}${Math.round(n).toLocaleString("en-US")}`;
    const effExposure = capital * (1 - rows[rows.length - 1].pct / 100) * lev;
    const estStressDD = effExposure * 0.14;

    document.getElementById("calc-output").innerHTML = `
      <div style="background:var(--bg-inset);border-radius:12px;padding:10px 12px;">
        ${rows.map((r) => `
          <div class="alloc-row">
            <span>${esc(r.name)}</span>
            <strong class="num">${r.pct}% · ${fmt(capital * r.pct / 100)}</strong>
          </div>
        `).join("")}
        <div class="alloc-row" style="border-top:1px dashed var(--border-strong);margin-top:4px;padding-top:9px;">
          <span style="color:var(--text-secondary);">名义风险敞口（${lev.toFixed(1)}x 杠杆）</span>
          <strong class="num" style="color:${lev > 2 ? "var(--extreme)" : "var(--accent)"};">${fmt(effExposure)}</strong>
        </div>
        <div class="alloc-row">
          <span style="color:var(--text-secondary);">极端证伪情景压力回撤估算</span>
          <strong class="num down">约 -${fmt(estStressDD)}（-${capital > 0 ? (estStressDD / capital * 100).toFixed(1) : "0.0"}%）</strong>
        </div>
      </div>
    `;
  }

  function renderAll() {
    recomputeModel();
    renderHeader();
    renderOverview();
    renderChainTab();
    renderCommodities();
    renderIntelTab();
    renderStrategyTab();
    populateCalibrationInputs();
    updateTokenUI();
  }

  function populateCalibrationInputs() {
    if (!state.computed) return;
    document.getElementById("cal-roni").value = state.computed.curRoni;
    document.getElementById("cal-nino34").value = state.computed.curN34;
    document.getElementById("cal-brent").value = state.computed.curBrent;
    document.getElementById("cal-soi").value = state.computed.curSoi;
  }

  function updateTokenUI() {
    const saved = loadJSON(STORAGE_KEYS.token, "");
    document.getElementById("token-bound-view").style.display = saved ? "block" : "none";
    document.getElementById("token-setup-view").style.display = saved ? "none" : "block";
  }

  // ---------- Navigation with Per-Tab Scroll Memory (Rule 6: Don't interrupt) ----------
  function switchTab(tabId, preserveScroll = true) {
    if (tabId === state.activeTab) {
      // Native iOS behavior: tapping active tab smoothly scrolls back to top
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    state.tabScrollY[state.activeTab] = window.scrollY;
    state.activeTab = tabId;
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.toggle("active", p.id === `tab-${tabId}`));
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tabId));
    window.scrollTo({ top: preserveScroll ? (state.tabScrollY[tabId] || 0) : 0, behavior: "instant" });
  }

  function applyTheme(theme, notify = false) {
    document.documentElement.setAttribute("data-theme", theme);
    document.getElementById("theme-color-meta").setAttribute("content", theme === "light" ? "#f5f3ee" : "#090d12");
    document.getElementById("theme-icon").innerHTML = theme === "dark" ? SUN_SVG : MOON_SVG;
    saveJSON(STORAGE_KEYS.theme, theme);
    if (notify) showToast(theme === "dark" ? "已切换至暗夜金融模式" : "已切换至浅色研报模式");
  }

  // ---------- Browser Direct CORS Micro-Refresh (Zero Token Needed!) ----------
  async function microRefreshCORS() {
    if (!state.raw) return false;
    let upgraded = false;
    // 1. Live NOAA NWPS Mississippi River Memphis gauge (CORS *)
    try {
      const r = await fetch("https://api.water.noaa.gov/nwps/v1/gauges/MEMT1", { cache: "no-store" });
      if (r.ok) {
        const j = await r.json();
        const obs = j?.status?.observed;
        if (obs?.primary != null) {
          const st = Math.round(Number(obs.primary) * 100) / 100;
          const fl = Math.round(Number(obs.secondary || 0) * 10) / 10;
          const dt = String(obs.validTime || "").slice(0, 10);
          state.raw.logistics.mississippi.metric = `${st} ft · ${fl} kcfs`;
          state.raw.logistics.mississippi.as_of = dt || state.raw.logistics.mississippi.as_of;
          state.raw.logistics.mississippi.level = st < 0 ? "red" : "green";
          upgraded = true;
        }
      }
    } catch {}
    // 2. Live CFTC latest COT date check (CORS *)
    try {
      const r = await fetch(
        "https://publicreporting.cftc.gov/resource/kh3c-gbw2.json?$select=cftc_contract_market_code,report_date_as_yyyy_mm_dd,m_money_positions_long_all,m_money_positions_short_all&$where=cftc_contract_market_code%20in('002602','005602','073732','080732','033661')&$order=report_date_as_yyyy_mm_dd%20DESC&$limit=10",
        { cache: "no-store" }
      );
      if (r.ok) {
        const rows = await r.json();
        const latestDate = rows?.[0]?.report_date_as_yyyy_mm_dd?.slice(0, 10);
        if (latestDate && latestDate > state.raw.meta.cftc_as_of) {
          state.raw.meta.cftc_as_of = latestDate;
          upgraded = true;
        }
      }
    } catch {}
    return upgraded;
  }

  async function loadDashboardData(bustCache = false, silent = false) {
    const refreshBtn = document.getElementById("btn-quick-refresh");
    refreshBtn.classList.add("spinning");
    const prevTs = state.raw?.meta?.generated_at_utc;
    try {
      const url = `./data/dashboard.json${bustCache ? `?t=${Date.now()}` : ""}`;
      const resp = await fetch(url, { cache: bustCache ? "no-store" : "default" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      state.raw = await resp.json();
      state.lastSyncMs = Date.now();
      if (bustCache) await microRefreshCORS();
      renderAll();
      if (bustCache && !silent) {
        showToast(`已同步最新数据（${state.raw.meta.live_engines_ok}/${state.raw.meta.live_engines_total} 公开源实时在线）`);
      } else if (silent && prevTs && prevTs !== state.raw.meta.generated_at_utc) {
        showToast("已为你自动更新至最新云端数据");
      }
    } catch (err) {
      if (!silent) showToast(`同步失败：${err.message}`);
    } finally {
      refreshBtn.classList.remove("spinning");
    }
  }

  // ---------- Real Non-Blocking GitHub Actions Trigger & Live Polling ----------
  async function triggerGitHubActions(token) {
    const statusEl = document.getElementById("actions-dispatch-status");
    const banner = document.getElementById("cloud-sync-banner");
    const bannerTxt = document.getElementById("cloud-sync-text");
    const repo = state.raw?.meta?.repo || "ppqaf/elnino-agri-radar";

    statusEl.textContent = "正在唤醒云端采集引擎…";
    try {
      const resp = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/update-data.yml/dispatches`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.github+json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ref: "main" }),
      });
      if (resp.status !== 204) {
        statusEl.textContent = `触发失败（HTTP ${resp.status}）：请确认密钥具有 Actions 读写权限。`;
        return;
      }

      // Close modal? Don't force — show clear non-blocking banner so user can keep reading!
      const startedAt = Date.now();
      statusEl.textContent = "✅ 云端任务已启动！您可关闭此窗继续看盘，完成后将自动刷新。";
      banner.classList.add("show");
      bannerTxt.textContent = "云端正在排队采集 13 大公开源，完成后自动刷新…";
      document.getElementById("live-dot").className = "status-dot syncing";
      document.getElementById("header-sync-text").textContent = "云端采集中…";
      showToast("已唤醒云端重抓，后台自动跟踪进度");

      clearInterval(state.cloudPollingTimer);
      let ticks = 0;
      state.cloudPollingTimer = setInterval(async () => {
        ticks += 1;
        const elapsed = Math.round((Date.now() - startedAt) / 1000);
        try {
          const r = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/update-data.yml/runs?per_page=1`, {
            headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" },
            cache: "no-store",
          });
          if (r.ok) {
            const j = await r.json();
            const run = j?.workflow_runs?.[0];
            if (run) {
              if (run.status === "completed") {
                clearInterval(state.cloudPollingTimer);
                state.cloudPollingTimer = null;
                banner.classList.remove("show");
                if (run.conclusion === "success") {
                  await loadDashboardData(true, false);
                  statusEl.textContent = "✅ 云端重抓并部署完成，数据已自动刷新！";
                } else {
                  renderHeader();
                  showToast(`云端任务结束（${run.conclusion}）`);
                }
                return;
              }
              const stLabel = run.status === "in_progress" ? "正在抓取 13 大公开源并部署" : "云端排队启动中";
              bannerTxt.textContent = `${stLabel}（已用 ${elapsed}s）· 可正常浏览`;
              document.getElementById("header-sync-text").textContent = `云端同步中 ${elapsed}s`;
            }
          }
        } catch {}
        if (ticks >= 24) {
          clearInterval(state.cloudPollingTimer);
          state.cloudPollingTimer = null;
          banner.classList.remove("show");
          await loadDashboardData(true, false);
        }
      }, 5000);
    } catch (e) {
      statusEl.textContent = `网络错误：${e.message}`;
    }
  }

  // ---------- Event Bindings ----------
  function bindEvents() {
    document.getElementById("toast-undo").addEventListener("click", () => {
      if (undoCallback) {
        const fn = undoCallback;
        undoCallback = null;
        document.getElementById("toast").classList.remove("show");
        fn();
      }
    });

    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    document.getElementById("btn-quick-refresh").addEventListener("click", () => loadDashboardData(true));
    document.getElementById("btn-theme-toggle").addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-theme") || "dark";
      applyTheme(cur === "dark" ? "light" : "dark", true);
    });

    document.getElementById("btn-jump-q1").addEventListener("click", () => {
      state.commFilter = "Q1";
      state.commSort = "delta";
      switchTab("commodities", false);
      renderCommodities();
    });

    // Modal open/close with body scroll lock
    const modal = document.getElementById("update-modal");
    const openModal = () => {
      populateCalibrationInputs();
      updateTokenUI();
      modal.classList.add("open");
      modal.setAttribute("aria-hidden", "false");
      document.body.classList.add("modal-open");
    };
    const closeModal = () => {
      modal.classList.remove("open");
      modal.setAttribute("aria-hidden", "true");
      document.body.classList.remove("modal-open");
    };
    document.getElementById("btn-open-update").addEventListener("click", openModal);
    document.getElementById("btn-close-modal").addEventListener("click", closeModal);
    modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });

    // Modal tabs
    document.getElementById("modal-tab-row").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-mtab]");
      if (!btn) return;
      const t = btn.dataset.mtab;
      document.querySelectorAll("#modal-tab-row .seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.mtab === t));
      ["sync", "calibrate", "ios"].forEach((id) => {
        document.getElementById(`mpane-${id}`).style.display = id === t ? "block" : "none";
      });
    });

    document.getElementById("btn-modal-pull").addEventListener("click", async () => {
      await loadDashboardData(true);
      closeModal();
    });

    document.getElementById("btn-trigger-actions-bound").addEventListener("click", () => {
      const tok = loadJSON(STORAGE_KEYS.token, "");
      if (tok) triggerGitHubActions(tok);
    });

    document.getElementById("btn-trigger-actions-save").addEventListener("click", () => {
      const tok = document.getElementById("gh-token-input").value.trim();
      if (!tok) {
        document.getElementById("actions-dispatch-status").textContent = "请先粘贴 GitHub Token。";
        return;
      }
      saveJSON(STORAGE_KEYS.token, tok);
      document.getElementById("gh-token-input").value = "";
      updateTokenUI();
      triggerGitHubActions(tok);
    });

    // Safe two-step destructive: Unbind GitHub Token (+ Undo!)
    makeSafeDestructive(document.getElementById("btn-unbind-token"), "解绑密钥", "再按确认解绑", () => {
      const prev = loadJSON(STORAGE_KEYS.token, "");
      saveJSON(STORAGE_KEYS.token, null);
      updateTokenUI();
      showToast("已解绑本机密钥", () => {
        saveJSON(STORAGE_KEYS.token, prev);
        updateTokenUI();
        showToast("已恢复本机密钥");
      });
    });

    // Apply Calibration (+ Undo!)
    document.getElementById("btn-apply-cal").addEventListener("click", () => {
      const prev = state.override ? { ...state.override } : null;
      state.override = {
        roni: parseFloat(document.getElementById("cal-roni").value),
        nino34: parseFloat(document.getElementById("cal-nino34").value),
        brent: parseFloat(document.getElementById("cal-brent").value),
        soi: parseFloat(document.getElementById("cal-soi").value),
      };
      saveJSON(STORAGE_KEYS.override, state.override);
      renderAll();
      closeModal();
      showToast("已按手工校准重算全站温度", () => {
        state.override = prev;
        saveJSON(STORAGE_KEYS.override, prev);
        renderAll();
        showToast("已撤销本次校准");
      });
    });

    // Safe two-step destructive: Restore Official Values (+ Undo!)
    const doClearOverride = () => {
      const prev = state.override ? { ...state.override } : null;
      state.override = null;
      saveJSON(STORAGE_KEYS.override, null);
      renderAll();
      showToast("已还原官方实时数值", () => {
        state.override = prev;
        saveJSON(STORAGE_KEYS.override, prev);
        renderAll();
        showToast("已恢复您的手工校准");
      });
    };
    makeSafeDestructive(document.getElementById("btn-reset-override"), "还原官方", "再按确认", doClearOverride);
    makeSafeDestructive(document.getElementById("btn-clear-cal"), "清除本机校准 · 恢复官方数值", "再按一次确认清除", () => {
      doClearOverride();
      closeModal();
    });

    // Delegated clicks inside main (Rule 5: tapping active filter toggles back to 'all'!)
    document.querySelector(".app-main").addEventListener("click", (e) => {
      const presetBtn = e.target.closest("[data-preset]");
      if (presetBtn) {
        state.weightPresetId = presetBtn.dataset.preset;
        renderAll();
        return;
      }
      const chainBtn = e.target.closest("[data-chain]");
      if (chainBtn) {
        state.selectedChainId = chainBtn.dataset.chain;
        renderChainTab();
        return;
      }
      const scenBtn = e.target.closest("[data-scen]");
      if (scenBtn) {
        state.selectedScenarioId = scenBtn.dataset.scen;
        renderChainTab();
        return;
      }
      const cfBtn = e.target.closest("[data-cfilter]");
      if (cfBtn) {
        const next = cfBtn.dataset.cfilter;
        state.commFilter = (state.commFilter === next && next !== "all") ? "all" : next;
        renderCommodities();
        return;
      }
      const csBtn = e.target.closest("[data-csort]");
      if (csBtn) {
        state.commSort = csBtn.dataset.csort;
        renderCommodities();
        return;
      }
      const commHead = e.target.closest("[data-toggle-comm]");
      if (commHead) {
        const cid = commHead.dataset.toggleComm;
        if (state.expandedComms.has(cid)) state.expandedComms.delete(cid);
        else state.expandedComms.add(cid);
        const card = document.getElementById(`comm-card-${cid}`);
        if (card) card.classList.toggle("open");
        return;
      }
      const mcBtn = e.target.closest("[data-mcat]");
      if (mcBtn) {
        state.marketCat = mcBtn.dataset.mcat;
        renderIntelTab();
        return;
      }
      const nfBtn = e.target.closest("[data-nfilter]");
      if (nfBtn) {
        const next = nfBtn.dataset.nfilter;
        state.newsFilter = (state.newsFilter === next && next !== "all") ? "all" : next;
        renderIntelTab();
        return;
      }
      const spBtn = e.target.closest("[data-sphase]");
      if (spBtn) {
        state.strategyPhase = spBtn.dataset.sphase;
        renderStrategyTab();
        return;
      }
      const qamtBtn = e.target.closest("[data-qamt]");
      if (qamtBtn) {
        document.getElementById("calc-capital").value = qamtBtn.dataset.qamt;
        renderCalculator();
        return;
      }
    });

    ["calc-capital", "calc-currency", "calc-profile", "calc-leverage"].forEach((id) => {
      document.getElementById(id).addEventListener("input", renderCalculator);
      document.getElementById(id).addEventListener("change", renderCalculator);
    });

    // Silent freshness check when returning to iPhone PWA after >15 minutes
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && Date.now() - state.lastSyncMs > 15 * 60 * 1000) {
        loadDashboardData(true, true);
      }
    });
  }

  // ---------- Boot ----------
  function init() {
    const savedTheme = loadJSON(STORAGE_KEYS.theme, "dark");
    applyTheme(savedTheme, false);

    // Rule 2: Hide "Add to Home Screen" guide if already running as installed iOS PWA!
    const isStandalone = window.navigator.standalone === true ||
      window.matchMedia?.("(display-mode: standalone)").matches;
    if (isStandalone) {
      const iosBtn = document.getElementById("mtab-ios-btn");
      if (iosBtn) iosBtn.style.display = "none";
    }

    const savedCalc = loadJSON(STORAGE_KEYS.calc, null);
    if (savedCalc) {
      document.getElementById("calc-capital").value = savedCalc.capital ?? 100000;
      document.getElementById("calc-currency").value = savedCalc.currency ?? "CNY";
      document.getElementById("calc-profile").value = savedCalc.profile ?? "balanced";
      document.getElementById("calc-leverage").value = savedCalc.lev ?? 1.5;
    }

    bindEvents();
    loadDashboardData(false);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
