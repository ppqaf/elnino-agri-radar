/* ==========================================================================
   El Niño Agricultural Investment Radar (AEIT) — Frontend Engine (Vanilla JS)
   Zero CDN dependencies; offline-ready iOS PWA with live recomputation.
   ========================================================================== */

(() => {
  "use strict";

  const STORAGE_KEYS = {
    theme: "aeit_theme_v1",
    token: "aeit_gh_pat_v1",
    override: "aeit_manual_override_v1",
    calc: "aeit_calc_v1",
  };

  const state = {
    raw: null,
    computed: null,
    activeTab: "overview",
    weightPresetId: "baseline",
    selectedChainId: "roni",
    selectedScenarioId: "baseline",
    commFilter: "all",
    commSort: "delta",
    expandedComms: new Set(["palm_oil"]),
    marketCat: "etf",
    newsFilter: "all",
    strategyPhase: "h1",
    override: loadJSON(STORAGE_KEYS.override, null),
  };

  // ---------- Causal Ripple-Effect Knowledge Graph (5-Layer Chains) ----------
  const CAUSAL_CHAINS = [
    {
      id: "roni",
      label: "RONI +2.15°C · 沃克环流崩溃",
      steps: [
        { stage: "① 海洋物理源头", text: "NOAA 官方相对尼诺指数 RONI 达 +2.15°C（≥+2.0°C 极强梯队），叠加全球变暖，传统 Niño 3.4 周度飙至 +3.6°C（连 13 周站稳 +3.0°C）。" },
        { stage: "② 大气环流改写", text: "沃克环流剧烈减弱（SOI 跌至深负区间），海洋大陆（印尼、马来西亚）与南亚季风对流持续受抑，热带东南亚遭遇严重旱情，而南美潘帕斯平原转暖湿增雨。" },
        { stage: "③ 多年生作物生物滞后", text: "油棕花序流产与雄花化需 9–16 个月兑现；甘蔗宿根损伤跨榨季释放；天然橡胶叠加次年 Q1 落叶停割期与落叶病；越南中部高地咖啡冬春干旱压制次季坐果。" },
        { stage: "④ 金融情绪错配（核心机会）", text: "期货市场习惯在海洋升温早期抢跑后于冬季回撤（基金平仓转净空），造成「物理冲击 70°C+ vs 市场定价 47–49°C」的 +22°C 以上左侧预期差窗口。" },
        { stage: "⑤ 最终资产传导与操作", text: "2027 H1 黄金左侧做多棕榈油（BMD/大商所P）、白糖（ICE/CANE）、可可、罗布斯塔咖啡；同时避开厄尔尼诺期单产反增的大豆单边多头，可配对「多棕榈油/空大豆」。" },
      ],
    },
    {
      id: "nino12",
      label: "Niño 1+2 +6.0°C · 秘鲁沿岸极暖",
      steps: [
        { stage: "① 极端东部型/沿岸暖水", text: "赤道最东侧秘鲁/厄瓜多尔沿岸 Niño 1+2 周度创 +6.0~+6.4°C 历史破纪录极值（远超 1997 年同期 +3.9°C），确立本轮极端沿岸型特征。" },
        { stage: "② 秘鲁寒流上升流中断", text: "冷营养盐上升流被异常暖水团压制，鳀鱼群迅速向深水与南部逃逸；同时厄瓜多尔沿海对流爆发，诱发特大暴雨洪涝。" },
        { stage: "③ 零滞后渔业崩溃 + 真菌病害", text: "与油棕 12 个月滞后不同，秘鲁渔业呈「零滞后」即时暴跌：A 季仅捕配额 25% 即封港、B 季几乎无望开启；厄瓜多尔可可产区爆发真菌病减产 7–10%。" },
        { stage: "④ 全球蛋白饲料与可可链冲击", text: "全球鱼粉产量骤降 54%，超级蒸汽鱼粉逼近 2,500 美元/吨（~+79%），冲击对虾/三文鱼水产饲料成本，倒逼配方转向浓缩大豆蛋白与磷虾粉。" },
        { stage: "⑤ 交易与风控映射", text: "秘鲁鱼粉温度已达 94.6°C（极端兑现区，警惕 ENFEN 降级后的均值回归）；厄瓜多尔减产叠加科特迪瓦到港 -47% 共同引爆可可空头回补。" },
      ],
    },
    {
      id: "iod_pdo",
      label: "正 IOD 退潮 & 冷 PDO 共振",
      steps: [
        { stage: "① 跨洋盆因子协同", text: "2026 H2 正印度洋偶极子（10 月峰 +0.88°C）与超级厄尔尼诺同频共振；同时北太平洋 PDO 长期深陷深度冷相位（-0.5 至 -1.9）。" },
        { stage: "② 双重干旱压制 + 澳麦意外微调", text: "正 IOD 在 2026 下半年把印度西南季风压至 2015 年来最弱（冬稻播面 -17.6%）；但澳洲周边 +2°C 暖海反为冬麦送水汽，ABARES 逆势上调澳冬作 +13%。" },
        { stage: "③ 2027 Q1 退潮与相变加速", text: "当前 BoM 周度 IOD 已回落至 +0.26°C 中性区，即期干旱放大器退出；但深度冷 PDO 历史上显著提高强厄尔尼诺结束后快速翻转拉尼娜的概率。" },
        { stage: "④ 海洋次表层充放电反转", text: "NOAA GODAS 显示 0–300m 暖水体积环比萎缩超 30%、西太冷水东扩，NOAA 给出 2027 JAS 拉尼娜概率 51%，指向下半年全球降水格局彻底逆转。" },
        { stage: "⑤ 跨季资产轮动指令", text: "H1 绝不盲目追多小麦（澳麦丰产 + 34.1% 高库消比）；H2 一旦拉尼娜成型，果断止盈大米与白糖，将主仓切换至拉尼娜高度受益的玉米与大豆。" },
      ],
    },
    {
      id: "energy_b50",
      label: "布油 $91 + 印尼 B50 / 巴西 E32",
      steps: [
        { stage: "① 地缘能源硬底（迥异于2015/16）", text: "2015–16 厄尔尼诺处于原油暴跌至 $34–54 的通缩周期；而 2026–27 叠加中东冲突，布伦特原油维持在 $90/bbl 上方（同比 +47%）。" },
        { stage: "② 强制生柴掺混制造刚性内需", text: "高油价大幅提升生物燃料经济性：印尼 2026 年 7 月正式落地 B50 强制掺混（生柴消费跳升至 1,630–1,740 万吨），巴西 8 月将乙醇汽油掺混提至 E32。" },
        { stage: "③ 出口抽血与石化成本托底", text: "印尼国内抽血 + 出口专项税提至 12.5% 导致 2026/27 棕榈油出口锐减 14%–20%；巴西乙醇折糖平价锁死原糖下方空间；高油价同步托举合成胶成本利好天然橡胶。" },
        { stage: "④ 库存安全垫被双向掏空", text: "供给端遭遇厄尔尼诺滞后减产、需求端叠加强制生柴刚性消耗，USDA 看 2026/27 全球棕榈油期末库存滑向九年低位 1,368 万吨。" },
        { stage: "⑤ 核心风控红线（布油 $70）", text: "只要布油稳守 $70/bbl 以上且印尼不回退 B50，热带油脂/原糖/橡胶享能源+气候双共振；一旦布油有效破 $70，生柴逻辑即触发二级熔断阀无条件止损。" },
      ],
    },
    {
      id: "fertilizer",
      label: "磷肥 DAP $780/t · 农资成本剪刀差",
      steps: [
        { stage: "① 氮磷剧烈分化", text: "东欧尿素自 4 月 $857 峰值腰斩企稳至 $414/t（62%分位），但磷肥 DAP 受硫磺短缺与中国暂停出口影响，飙居 $779.8/t（历史实际价第 83 百分位）。" },
        { stage: "② 可负担性恶化超 2022 峰值", text: "相对农产品价格而言，磷肥可负担性跌至比 2022 年危机峰值更差水平，直接推升全球种植成本（巴拉圭大豆种植成本同比 +13.1% 至 $861/公顷）。" },
        { stage: "③ 小农减施引发次年单产长尾下滑", text: "马来西亚/印尼油棕小农与拉美农户在肥价高企与干旱双重夹击下削减施肥，进一步放大多年生作物 2027–2028 年的滞后单产降幅。" },
        { stage: "④ 农资农机龙头盈利防线", text: "化肥与农业投入品高景气为上游农化与农机企业提供利润缓冲，显著跑赢传统纯种植类股票。" },
        { stage: "⑤ 跨资产工具映射", text: "美股配置中可将 MOO ETF（重仓拜耳、迪尔、Nutrien、ADM，对标普 3 年 Beta 仅 0.33）作为兼具农资景气防线的低波动组合底座。" },
      ],
    },
    {
      id: "logistics",
      label: "巴拿马/巴拉那/密西西比三大咽喉",
      steps: [
        { stage: "① 全球粮食航运水文同步承压", text: "巴拿马运河 11 月流域降水创纪录偏低；阿根廷巴拉那河上游巴西南部暴雨；美国密西西比河三季度连续第四年遭遇秋收低水位。" },
        { stage: "② 吃水削减与洪峰疏散双夹击", text: "巴拿马运河管理局 ACP 宣布 2026 年 12 月 27 日起新巴拿马型船吃水由 50ft 下调至 49ft；阿根廷 INA 预警罗萨里奥港 1 月底触及 5.30m 疏散线。" },
        { stage: "③ 运费跳涨与港口装运效率损耗", text: "新巴拿马型船单次拍卖槽位曾飙至 250 万美元，密西西比圣路易斯驳船运费 Q3 同比 +34%，南美大豆/玉米装船排队周期拉长。" },
        { stage: "④ 销区到岸基差与交割紧张", text: "即便产区存在丰产库存，运力瓶颈也会在亚洲/欧洲进口端抬高到岸升贴水，强化近月合约的现货升水（Backwardation）结构。" },
        { stage: "⑤ 每日 0 滞后追踪入口", text: "巴拿马加通湖（红线 <83ft）、NOAA 密西西比孟菲斯水文站（红线 <0ft）与巴拉那河罗萨里奥（红线 >5.30m）已接入本终端第 4 页实时巡检。" },
      ],
    },
    {
      id: "cftc_gap",
      label: "CFTC 基金抢跑做空 → +23°C 预期差",
      steps: [
        { stage: "① 金融资金顺周期踩踏", text: "2026 年 9 月农产品风险溢价见顶回落后，10–12 月 CTA 趋势资金与对冲基金大举平仓转净空，压低盘面价格。" },
        { stage: "② 多品种持仓跌入历史冰点", text: "最新 CFTC 双更数据显示：玉米管理基金净空逾 20 万手（52周 0% 分位）、阿拉比卡净多归零（3年 0%）、可可深陷净空（3年 8%）、美豆油持净空。" },
        { stage: "③ 物理减产账单尚未正式结清", text: "与基金悲观仓位截然相反：科特迪瓦可可到港 -47%、全球玉米库消比 21.5% 创 11 年低、马来 11 月棕榈油产量环比骤降 -12.7%。" },
        { stage: "④ 空头回补（Short Squeeze）火药桶", text: "一旦 2027 Q1 产区月报或巴西二季玉米播期证伪悲观预期，极度拥挤的空头仓位将引发暴力平仓轧空，放大上涨斜率。" },
        { stage: "⑤ 纪律化定量捕获法则", text: "AEIT 锁定「物理冲击 ≥60°C + 预期差 ≥+15°C + 基本面收紧」买入信号（历史 4Q 胜率 86.4%）；同时避开基金 88%–92% 极致拥挤的棉花防洗盘。" },
      ],
    },
  ];

  const BIO_LAG_STAGES = [
    { time: "0–2 个月", title: "果实含油合成受抑", desc: "干旱即期压制鲜果串含油率，出油率（OER）率先走软，但总产量尚有惯性。" },
    { time: "5–6 个月", title: "幼果败育与烟霾干扰", desc: "授粉象鼻虫活动受林火烟霾与高温抑制，发育中的年轻果串开始败育脱落。" },
    { time: "9–12 个月", title: "花序流产第一主减产峰", desc: "油棕树因水分亏缺主动脱落发育中的雌花序（MPOB 确认的标准传导主窗口）。" },
    { time: "12–16 个月", title: "核心单产失血巅峰", desc: "2026 H2 印尼/马来干旱账单将于 2027 H2 至 2028 初集中兑现——前两轮棕榈油均在海洋峰值后 +4~5 季度见顶大涨 35%–40%！" },
    { time: "20–24 个月", title: "性别分化偏移（雄花化长尾）", desc: "严重水分胁迫诱发花芽向雄花分化，带来长达两年的长尾减产与高价粘性。" },
  ];

  // ---------- Utility Helpers ----------
  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJSON(key, val) {
    try {
      if (val === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(val));
    } catch {}
  }

  function clamp(v, lo = 0, hi = 100) {
    return Math.max(lo, Math.min(hi, v));
  }

  function r1(v) {
    return Math.round(v * 10) / 10;
  }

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
    if (temp >= 60) return { label: "过热/主升区 (60–80°C)", bg: "var(--hot-soft)", color: "var(--hot)" };
    if (temp >= 40) return { label: "温热/蓄势区 (40–60°C)", bg: "var(--accent-soft)", color: "var(--accent)" };
    if (temp >= 20) return { label: "低温/中性区 (20–40°C)", bg: "var(--cold-soft)", color: "var(--cool)" };
    return { label: "冰点/冷区 (0–20°C)", bg: "var(--cold-soft)", color: "var(--cold)" };
  }

  function quadBadgeClass(code) {
    const map = {
      Q1: "badge-q1",
      Q2: "badge-q2",
      Q1B: "badge-q1b",
      Q3: "badge-q3",
      Q4: "badge-q4",
      WARN: "badge-warn",
      SAT_EXTREME: "badge-extreme",
      SAT_CROWDED: "badge-warn",
    };
    return map[code] || "badge-base";
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2800);
  }

  // ---------- Live Recalculation Engine (Weight Presets + Mobile Calibration) ----------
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

      let quad = { ...c.quadrant };
      if (c.tier === "core") {
        if (s_mkt >= 68 && c.delta_fund < 0) quad = { code: "WARN", label: "衰竭反转警示", action: "坚决获利了结/对冲" };
        else if (p_phys >= 60 && delta >= 15 && c.delta_fund >= 0) quad = { code: "Q1", label: "Q1 黄金左侧", action: "战略左侧建仓" };
        else if (t_comp >= 62 && c.delta_fund >= 0 && delta < 15) quad = { code: "Q2", label: "Q2 景气共振", action: "底仓持有·防过热追高" };
        else if (p_phys >= 52 && delta >= 15) quad = { code: "Q1B", label: "Q1b 跨季潜伏", action: "逢低潜伏·等H2接力" };
        else if (delta < 0) quad = { code: "Q4", label: "Q4 均衡待转", action: "H1对冲空腿·H2待转多" };
        else quad = { code: "Q3", label: "Q3 双低冷区", action: "观望/跨品种空腿" };
      }

      return { ...c, s_clim, s_pheno, s_fund, s_mkt, p_phys, t_comp, delta, quadrant: quad };
    });

    const core = commodities.filter((c) => c.tier === "core");
    const wSum = core.reduce((acc, c) => acc + c.weight, 0);
    const aggT = r1(core.reduce((acc, c) => acc + c.t_comp * c.weight, 0) / wSum);
    const aggP = r1(core.reduce((acc, c) => acc + c.p_phys * c.weight, 0) / wSum);
    const aggM = r1(core.reduce((acc, c) => acc + c.s_mkt * c.weight, 0) / wSum);
    const aggD = r1(aggP - aggM);

    // Re-evaluate Risk Valves dynamically with override values
    const valves = d.risk_valves.map((v) => {
      const nv = { ...v };
      if (v.id === "climate_decay") {
        if (curSoi > -4.0 || d.climate.noaa_disc.jas_lanina_prob >= 65) {
          nv.level = "red";
          nv.status_label = "衰减/切换红警";
        } else if (d.climate.noaa_disc.jas_lanina_prob >= 50 || d.climate.heat.eq_180_100w < 2.5) {
          nv.level = "amber";
          nv.status_label = "拐点监控中";
        } else {
          nv.level = "green";
          nv.status_label = "强耦合安全";
        }
        nv.current_metric = `BoM 30日SOI ${curSoi > 0 ? "+" : ""}${curSoi.toFixed(1)} · RONI ${curRoni > 0 ? "+" : ""}${curRoni.toFixed(2)}°C · JAS拉尼娜 ${d.climate.noaa_disc.jas_lanina_prob}%`;
      } else if (v.id === "energy_biofuel") {
        if (curBrent < 70) {
          nv.level = "red";
          nv.status_label = "熔断触发 (<$70)";
        } else if (curBrent < 78) {
          nv.level = "amber";
          nv.status_label = "逼近生柴底线";
        } else {
          nv.level = "green";
          nv.status_label = "生柴溢价稳固";
        }
        nv.current_metric = `布伦特原油 $${curBrent.toFixed(2)}/bbl · 印尼B50 / 巴西E32运行中`;
      }
      return nv;
    });

    state.computed = {
      preset,
      curRoni,
      curN34,
      curBrent,
      curSoi,
      summary: { composite_temp: aggT, physical_temp: aggP, market_temp: aggM, alpha_gap: aggD },
      commodities,
      valves,
    };

    document.getElementById("override-banner").classList.toggle("show", Boolean(ov));
  }

  // ---------- Render: Header ----------
  function renderHeader() {
    const m = state.raw.meta;
    const dot = document.getElementById("live-dot");
    dot.className = "status-dot" + (m.live_engines_ok < 8 ? " warn" : "");
    const shortTs = String(m.generated_at_cst || "").replace(/^20\d{2}-/, "").replace(/\s*CST$/, "");
    document.getElementById("header-sync-text").textContent =
      `${m.live_engines_ok}/${m.live_engines_total} 在线 · ${shortTs}`;
    document.getElementById("hero-engine-badge").textContent =
      `${m.live_engines_ok}/${m.live_engines_total} LIVE`;
    document.getElementById("modal-sync-meta").textContent =
      `最近云端同步：${m.generated_at_cst}（CFTC 截至 ${m.cftc_as_of}）`;
  }

  // ---------- Render: Tab 1 (Overview & Thermometer) ----------
  function renderThermometerSVG(temp) {
    const cx = 160, cy = 152, r = 116;
    const clamped = clamp(temp, 0, 100);
    // Semicircle from 180deg (left) to 0deg (right)
    function polar(pct, radius = r) {
      const ang = Math.PI * (1 - pct / 100);
      return [cx + radius * Math.cos(ang), cy - radius * Math.sin(ang)];
    }
    function arcPath(p1, p2) {
      const [x1, y1] = polar(p1);
      const [x2, y2] = polar(p2);
      return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
    }
    const [tx, ty] = polar(clamped, r);
    const [ix, iy] = polar(clamped, r - 18);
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
      <svg class="gauge-svg" viewBox="0 0 320 176" role="img" aria-label="AEIT综合温度 ${clamped.toFixed(1)}摄氏度">
        ${segments.map((s) => `<path d="${arcPath(s.a, s.b)}" fill="none" stroke="${s.col}" stroke-width="16" stroke-linecap="round" opacity="0.25"/>`).join("")}
        <path d="${arcPath(0, Math.max(1, clamped))}" fill="none" stroke="${colHex}" stroke-width="16" stroke-linecap="round"/>
        ${ticks}
        <line x1="${ix.toFixed(1)}" y1="${iy.toFixed(1)}" x2="${tx.toFixed(1)}" y2="${ty.toFixed(1)}" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
        <circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="7" fill="#fff" stroke="${colHex}" stroke-width="3.5"/>
        <text x="${cx}" y="${cy - 34}" text-anchor="middle" font-size="44" font-weight="800" fill="var(--text)" class="num" letter-spacing="-1.5">${clamped.toFixed(1)}°C</text>
        <text x="${cx}" y="${cy - 12}" text-anchor="middle" font-size="11.5" fill="var(--text-secondary)">10大核心农产品加权综合温度</text>
      </svg>
      <div class="zone-tag" style="background:${zone.bg};color:${zone.color};">${zone.label}</div>
    `;
  }

  function renderQuadrantSVG() {
    const W = 340, H = 265;
    const padL = 36, padR = 16, padT = 18, padB = 32;
    const pw = W - padL - padR;
    const ph = H - padT - padB;
    const sx = (v) => padL + (clamp(v, 10, 100) - 10) / 90 * pw;
    const sy = (v) => padT + (1 - (clamp(v, 25, 100) - 25) / 75) * ph;

    // Q1 Golden Left-Side Polygon: P >= 60 AND P - S_mkt >= 15 => S_mkt <= P - 15
    const q1Pts = [
      [sx(10), sy(100)],
      [sx(85), sy(100)],
      [sx(45), sy(60)],
      [sx(10), sy(60)],
    ].map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" ");

    const diag1 = [sx(25), sy(25)];
    const diag2 = [sx(100), sy(100)];

    const labelPos = {
      palm_oil: { dx: 8, dy: 3, anchor: "start", short: "棕榈油" },
      sugar: { dx: 8, dy: 5, anchor: "start", short: "白糖" },
      cocoa: { dx: -8, dy: -5, anchor: "end", short: "可可" },
      robusta: { dx: 8, dy: 11, anchor: "start", short: "罗布斯塔" },
      rubber: { dx: -8, dy: -6, anchor: "end", short: "天然橡胶" },
      rice: { dx: -8, dy: 11, anchor: "end", short: "大米" },
      cotton: { dx: -8, dy: 14, anchor: "end", short: "棉花" },
      fishmeal: { dx: -8, dy: 4, anchor: "end", short: "秘鲁鱼粉" },
      arabica: { dx: 8, dy: -6, anchor: "start", short: "阿拉比卡" },
      corn: { dx: -8, dy: 11, anchor: "end", short: "玉米" },
      soybeans: { dx: 8, dy: 4, anchor: "start", short: "大豆" },
      wheat: { dx: 8, dy: 4, anchor: "start", short: "小麦" },
    };

    const nodes = state.computed.commodities.map((c) => {
      const x = sx(c.s_mkt);
      const y = sy(c.p_phys);
      const col =
        c.quadrant.code === "Q1" ? "#10b981" :
        c.quadrant.code === "Q2" ? "#f97316" :
        c.quadrant.code === "Q1B" ? "#eab308" :
        c.tier === "satellite" ? "#ef4444" : "#38bdf8";
      const lp = labelPos[c.id] || { dx: x > W - 64 ? -8 : 8, dy: 4, anchor: x > W - 64 ? "end" : "start", short: c.name };
      return `
        <g class="q-node" data-cid="${c.id}" style="cursor:pointer;">
          <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${c.tier === "satellite" ? 5.5 : 6.5}" fill="${col}" stroke="var(--bg-elevated)" stroke-width="1.8"/>
          <text x="${(x + lp.dx).toFixed(1)}" y="${(y + lp.dy).toFixed(1)}" text-anchor="${lp.anchor}" font-size="10" font-weight="700" fill="var(--text)">${esc(lp.short)}</text>
        </g>
      `;
    }).join("");

    return `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="12品种物理冲击与市场定价预期差四象限图">
        <!-- Q1 Golden Shaded Zone -->
        <polygon points="${q1Pts}" fill="rgba(16,185,129,0.12)" stroke="rgba(16,185,129,0.35)" stroke-dasharray="3,3"/>
        <text x="${padL + 6}" y="${padT + 14}" font-size="10" font-weight="700" fill="#10b981">Q1 黄金左侧买区 (Δ≥+15°C)</text>

        <!-- High Crowding Danger Zone -->
        <rect x="${sx(72).toFixed(1)}" y="${padT}" width="${(sx(100) - sx(72)).toFixed(1)}" height="${ph}" fill="rgba(239,68,68,0.07)"/>
        <text x="${sx(98).toFixed(1)}" y="${H - padB - 6}" text-anchor="end" font-size="9.5" fill="#ef4444">拥挤过热区</text>

        <!-- Axes & Grid -->
        <line x1="${padL}" y1="${sy(60).toFixed(1)}" x2="${W - padR}" y2="${sy(60).toFixed(1)}" stroke="var(--border-strong)" stroke-dasharray="3,3"/>
        <line x1="${diag1[0].toFixed(1)}" y1="${diag1[1].toFixed(1)}" x2="${diag2[0].toFixed(1)}" y2="${diag2[1].toFixed(1)}" stroke="var(--text-muted)" stroke-width="1" stroke-dasharray="4,4" opacity="0.55"/>
        <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" stroke="var(--border-strong)"/>
        <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="var(--border-strong)"/>

        <!-- Axis Labels -->
        <text x="${padL + pw / 2}" y="${H - 7}" text-anchor="middle" font-size="10.5" fill="var(--text-secondary)">市场定价与资金拥挤度 S_mkt →</text>
        <text x="12" y="${padT + ph / 2}" text-anchor="middle" font-size="10.5" fill="var(--text-secondary)" transform="rotate(-90 12 ${padT + ph / 2})">物理冲击温度 P →</text>
        ${[40, 60, 80, 100].map((v) => `<text x="${padL - 5}" y="${(sy(v) + 3).toFixed(1)}" text-anchor="end" font-size="9.5" fill="var(--text-muted)" class="num">${v}</text>`).join("")}
        ${[20, 40, 60, 80, 100].map((v) => `<text x="${sx(v).toFixed(1)}" y="${H - padB + 13}" text-anchor="middle" font-size="9.5" fill="var(--text-muted)" class="num">${v}</text>`).join("")}

        ${nodes}
      </svg>
    `;
  }

  function renderOverview() {
    const { summary, preset, curRoni, curN34, curBrent } = state.computed;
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
    const callout = document.getElementById("alpha-callout");
    callout.classList.toggle("cool", summary.alpha_gap < 15);
    document.getElementById("alpha-verdict").textContent =
      summary.alpha_gap >= 15
        ? "「高实低价」黄金左侧错配：物理减产账单正待兑现，但金融持仓抢跑降温，2027 H1 赔率罕见。"
        : "物理压力与盘面定价趋于收敛，注意精选结构性机会并防高位拥挤回撤。";

    // Weight presets
    document.getElementById("preset-backtest-note").textContent =
      `回测4Q均涨 ${preset.q1_4q} · 胜率 ${preset.win}`;
    document.getElementById("weight-presets-row").innerHTML = d.backtest_stats.weight_presets
      .map((p) => `<button class="seg-btn ${p.id === state.weightPresetId ? "active" : ""}" data-preset="${p.id}">${esc(p.name)} (${p.weights.map((w) => Math.round(w * 100)).join("/")})</button>`)
      .join("");

    // 4 Live Climate/Energy KPI Tiles
    const kpis = [
      {
        lbl: "NOAA RONI",
        badge: d.climate.roni.status === "live" ? "LIVE" : "基准",
        val: `${curRoni >= 0 ? "+" : ""}${curRoni.toFixed(2)}°C`,
        color: curRoni >= 2.0 ? "var(--extreme)" : "var(--hot)",
        meta: `${d.climate.roni.season} · ≥+2.0°C极强`,
      },
      {
        lbl: "周度 Niño 3.4",
        badge: d.climate.wksst.status === "live" ? "LIVE" : "基准",
        val: `${curN34 >= 0 ? "+" : ""}${curN34.toFixed(1)}°C`,
        color: "var(--extreme)",
        meta: `连${d.climate.wksst.weeks_ge_3}周≥+3°C · ${d.climate.wksst.as_of}`,
      },
      {
        lbl: "秘鲁 Niño 1+2",
        badge: d.climate.wksst.status === "live" ? "LIVE" : "基准",
        val: `+${d.climate.wksst.nino12.toFixed(1)}°C`,
        color: "var(--extreme)",
        meta: `近峰+${d.climate.wksst.nino12_peak_recent.toFixed(1)}°C · 破历史极值`,
      },
      {
        lbl: "布伦特原油",
        badge: d.markets.brent.status === "live" ? "LIVE" : "基准",
        val: `$${curBrent.toFixed(2)}`,
        color: curBrent < 70 ? "var(--extreme)" : "var(--alpha)",
        meta: `生柴熔断线 $70 · ${curBrent >= 70 ? "安全" : "触发!"}`,
      },
    ];
    document.getElementById("hero-kpi-grid").innerHTML = kpis
      .map((k) => `
        <div class="kpi-tile">
          <div class="kpi-top">
            <span>${esc(k.lbl)}</span>
            <span class="badge ${k.badge === "LIVE" ? "badge-live" : "badge-base"}">${k.badge}</span>
          </div>
          <div class="kpi-val num" style="color:${k.color};">${k.val}</div>
          <div class="kpi-meta">${esc(k.meta)}</div>
        </div>
      `).join("");

    // Quadrant Scatter
    const qBox = document.getElementById("quadrant-chart");
    qBox.innerHTML = renderQuadrantSVG();
    qBox.querySelectorAll(".q-node").forEach((node) => {
      node.addEventListener("click", () => {
        const cid = node.getAttribute("data-cid");
        const c = state.computed.commodities.find((x) => x.id === cid);
        if (!c) return;
        document.getElementById("scatter-tooltip").innerHTML = `
          <div>
            <strong>${esc(c.name)}</strong> <span class="badge ${quadBadgeClass(c.quadrant.code)}">${esc(c.quadrant.label)}</span>
            <div style="color:var(--text-secondary);margin-top:2px;">综合 ${c.t_comp.toFixed(1)}°C · 物理 ${c.p_phys.toFixed(1)}°C · 市场 ${c.s_mkt.toFixed(1)}°C · 预期差 <strong style="color:var(--alpha);">${c.delta >= 0 ? "+" : ""}${c.delta.toFixed(1)}°C</strong></div>
          </div>
          <button class="icon-btn primary" id="btn-jump-comm" data-cid="${c.id}">详析 →</button>
        `;
        document.getElementById("btn-jump-comm").addEventListener("click", () => {
          state.commFilter = "all";
          state.expandedComms.add(c.id);
          switchTab("commodities");
          renderCommodities();
          setTimeout(() => {
            const target = document.getElementById(`comm-card-${c.id}`);
            if (target) target.scrollIntoView({ behavior: "smooth", block: "center" });
          }, 80);
        });
      });
    });

    // Backtest proof
    const bt = d.backtest_stats;
    document.getElementById("backtest-sample-desc").textContent = bt.sample_desc;
    document.getElementById("backtest-proof-grid").innerHTML = `
      <div class="proof-cell"><div class="proof-num num">${bt.q1_avg_4q}</div><div class="proof-lbl">Q1左侧4Q均涨</div></div>
      <div class="proof-cell"><div class="proof-num num">${bt.q1_win_rate_4q}</div><div class="proof-lbl">4Q正收益胜率</div></div>
      <div class="proof-cell"><div class="proof-num num">${bt.q1_false_pos_gt5_drop}</div><div class="proof-lbl">深跌&gt;5%误报率</div></div>
    `;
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

    const sstPath = sst.map((p, i) => {
      const x = padL + (i / Math.max(1, sst.length - 1)) * pw;
      return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${sy(p.nino34).toFixed(1)}`;
    }).join(" ");

    const heatPath = heat.map((p, i) => {
      const x = padL + (i / Math.max(1, heat.length - 1)) * pw;
      return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${sy(p.eq_180_100w).toFixed(1)}`;
    }).join(" ");

    const zeroY = sy(0);
    const lastSst = sst[sst.length - 1];
    const lastHeat = heat[heat.length - 1];

    return `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="NOAA表层Niño 3.4与次表层热含量对比图">
        <line x1="${padL}" y1="${zeroY.toFixed(1)}" x2="${W - padR}" y2="${zeroY.toFixed(1)}" stroke="var(--border-strong)" stroke-dasharray="3,3"/>
        <text x="${padL - 5}" y="${(zeroY + 3).toFixed(1)}" text-anchor="end" font-size="9.5" fill="var(--text-muted)" class="num">0°</text>
        <text x="${padL - 5}" y="${(sy(maxV) + 8).toFixed(1)}" text-anchor="end" font-size="9.5" fill="var(--text-muted)" class="num">+${maxV}°</text>
        <path d="${heatPath}" fill="none" stroke="#38bdf8" stroke-width="2.2" stroke-dasharray="4,2"/>
        <path d="${sstPath}" fill="none" stroke="#f97316" stroke-width="2.6" stroke-linecap="round"/>
        <circle cx="${(W - padR).toFixed(1)}" cy="${sy(lastSst.nino34).toFixed(1)}" r="4" fill="#f97316"/>
        ${lastHeat ? `<circle cx="${(W - padR).toFixed(1)}" cy="${sy(lastHeat.eq_180_100w).toFixed(1)}" r="3.5" fill="#38bdf8"/>` : ""}
        <text x="${padL}" y="13" font-size="10" font-weight="700" fill="#f97316">● 表层 Niño 3.4 (${lastSst.nino34 >= 0 ? "+" : ""}${lastSst.nino34}°C)</text>
        <text x="${W - padR}" y="13" text-anchor="end" font-size="10" font-weight="700" fill="#38bdf8">-- 次表层 0-300m (${lastHeat ? (lastHeat.eq_180_100w >= 0 ? "+" : "") + lastHeat.eq_180_100w + "°C" : "--"})</text>
        <text x="${padL}" y="${H - 7}" font-size="9.5" fill="var(--text-muted)" class="num">${sst[0].date}</text>
        <text x="${W - padR}" y="${H - 7}" text-anchor="end" font-size="9.5" fill="var(--text-muted)" class="num">${lastSst.date}</text>
      </svg>
    `;
  }

  function renderChainTab() {
    // 1. Triggers & 5-Step Ripple Chain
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

    // 2. Bio Lag Timeline
    document.getElementById("bio-lag-list").innerHTML = BIO_LAG_STAGES.map((st) => `
      <div class="lag-item">
        <div class="lag-time num">${esc(st.time)}</div>
        <div class="lag-desc"><strong>${esc(st.title)}：</strong>${esc(st.desc)}</div>
      </div>
    `).join("");

    // 3. Ocean Recharge-Discharge Chart
    document.getElementById("ocean-chart").innerHTML = renderOceanChartSVG();

    // 4. 2027 Three-Scenario Interactive Simulator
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
          <div class="traj-box"><div class="traj-lbl">2026.12 现值</div><div class="traj-val num" style="color:${thermalColor(t0)};">${t0.toFixed(1)}°C</div></div>
          <div class="traj-box"><div class="traj-lbl">2027 H1 推演</div><div class="traj-val num" style="color:${thermalColor(t1)};">${t1.toFixed(1)}°C</div></div>
          <div class="traj-box"><div class="traj-lbl">2027 H2 推演</div><div class="traj-val num" style="color:${thermalColor(t2)};">${t2.toFixed(1)}°C</div></div>
        </div>
        <div style="margin-top:6px;"><strong>H1 领涨：</strong>${esc(curScen.h1_leaders)}</div>
        <div style="margin-top:3px;"><strong>H2 轮动：</strong>${esc(curScen.h2_leaders)}</div>
      </div>
    `;

    // 10 core commodities migration bars
    const coreComms = state.computed.commodities.filter((c) => c.tier === "core");
    document.getElementById("scenario-migration-list").innerHTML = coreComms.map((c) => {
      const [nowT, h1T, h2T] = c.scenarios[state.selectedScenarioId];
      const shift = r1(h2T - h1T);
      const shiftBadge =
        shift >= 8 ? `<span class="badge badge-q1">H2拉尼娜接力 +${shift}°</span>` :
        shift <= -8 ? `<span class="badge badge-warn">H2退烧 ${shift}°</span>` :
        `<span class="badge badge-base">H1→H2 ${shift >= 0 ? "+" : ""}${shift}°</span>`;
      return `
        <div class="mig-row">
          <div class="mig-top">
            <strong>${esc(c.name)}</strong>
            ${shiftBadge}
          </div>
          <div class="mig-bars">
            <div class="mini-bar-wrap">
              <span>H1</span>
              <div class="mini-track"><div class="mini-fill" style="width:${h1T}%;background:${thermalColor(h1T)};"></div></div>
              <span class="num" style="width:34px;text-align:right;font-weight:700;color:var(--text);">${h1T.toFixed(0)}°</span>
            </div>
            <div class="mini-bar-wrap">
              <span>H2</span>
              <div class="mini-track"><div class="mini-fill" style="width:${h2T}%;background:${thermalColor(h2T)};"></div></div>
              <span class="num" style="width:34px;text-align:right;font-weight:700;color:var(--text);">${h2T.toFixed(0)}°</span>
            </div>
          </div>
        </div>
      `;
    }).join("");
  }

  // ---------- Render: Tab 3 (12 Commodities Radar) ----------
  function renderCommodities() {
    const filters = [
      { id: "all", label: "全部 (12)" },
      { id: "Q1", label: "Q1 黄金左侧" },
      { id: "Q2", label: "Q2 景气共振" },
      { id: "latent", label: "拉尼娜潜伏/对冲" },
      { id: "sat", label: "卫星预警 (2)" },
    ];
    document.getElementById("comm-filter-row").innerHTML = filters.map((f) =>
      `<button class="seg-btn ${f.id === state.commFilter ? "active" : ""}" data-cfilter="${f.id}">${f.label}</button>`
    ).join("");

    const sorts = [
      { id: "delta", label: "按预期差 Δ" },
      { id: "t_comp", label: "按综合温 T" },
      { id: "p_phys", label: "按物理冲击 P" },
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
    document.getElementById("comm-count-label").textContent = `显示 ${list.length} 个品种（点击展开深度档案）`;

    document.getElementById("commodity-list").innerHTML = list.map((c) => {
      const isOpen = state.expandedComms.has(c.id);
      return `
        <article class="commodity-card ${isOpen ? "open" : ""}" id="comm-card-${c.id}">
          <div class="comm-head" data-toggle-comm="${c.id}">
            <div>
              <div class="comm-name-row">
                <span class="comm-name">${esc(c.name)}</span>
                <span class="comm-en">${esc(c.en_name)}</span>
                <span class="badge ${quadBadgeClass(c.quadrant.code)}">${esc(c.quadrant.label)}</span>
              </div>
              <div style="font-size:11.5px;color:var(--text-secondary);margin-top:3px;">
                滞后特征：${esc(c.lag_quarters)}
              </div>
            </div>
            <div class="comm-temp-col">
              <div class="comm-temp-big num" style="color:${thermalColor(c.t_comp)};">${c.t_comp.toFixed(1)}°C</div>
              <div class="comm-delta num" style="color:${c.delta >= 15 ? "var(--alpha)" : c.delta < 0 ? "var(--cold)" : "var(--text-secondary)"};">
                Δ ${c.delta >= 0 ? "+" : ""}${c.delta.toFixed(1)}°C
              </div>
            </div>
          </div>

          <div class="comm-metrics">
            <div class="dim-cell">
              <div class="dim-lbl">气候 S_clim</div>
              <div class="dim-val num">${c.s_clim.toFixed(0)}</div>
              <div class="mini-track"><div class="mini-fill" style="width:${c.s_clim}%;background:${thermalColor(c.s_clim)};"></div></div>
            </div>
            <div class="dim-cell">
              <div class="dim-lbl">物候 S_pheno</div>
              <div class="dim-val num">${c.s_pheno.toFixed(0)}</div>
              <div class="mini-track"><div class="mini-fill" style="width:${c.s_pheno}%;background:${thermalColor(c.s_pheno)};"></div></div>
            </div>
            <div class="dim-cell">
              <div class="dim-lbl">基本面 S_fund</div>
              <div class="dim-val num">${c.s_fund.toFixed(0)}</div>
              <div class="mini-track"><div class="mini-fill" style="width:${c.s_fund}%;background:${thermalColor(c.s_fund)};"></div></div>
            </div>
            <div class="dim-cell">
              <div class="dim-lbl">市场 S_mkt</div>
              <div class="dim-val num">${c.s_mkt.toFixed(0)}</div>
              <div class="mini-track"><div class="mini-fill" style="width:${c.s_mkt}%;background:${thermalColor(c.s_mkt)};"></div></div>
            </div>
          </div>

          <div class="comm-quote-line">
            <div><strong style="color:var(--text);">盘面锚点：</strong>${esc(c.price_display)}</div>
            <div><strong style="color:var(--text);">资金持仓：</strong>${esc(c.cftc_display)}</div>
          </div>

          <div class="comm-expand">
            <div class="dossier-block">
              <div class="dossier-lbl">核心看多逻辑与催化</div>
              <div>${esc(c.bull_thesis)}</div>
            </div>
            <div class="dossier-block">
              <div class="dossier-lbl bear">反方分歧与风险提示（正反兼听）</div>
              <div>${esc(c.bear_debate)}</div>
            </div>
            <div class="dossier-block">
              <div class="dossier-lbl">历史强厄尔尼诺复盘战绩</div>
              <div>${esc(c.hist_perf)}</div>
            </div>
            <div class="dossier-block">
              <div class="dossier-lbl">中美双轨落地工具</div>
              <div>• <strong>国际/美股：</strong>${esc(c.tools_us)}<br/>• <strong>国内期货/联动：</strong>${esc(c.tools_cn)}</div>
            </div>
          </div>

          <div class="comm-footer">
            <span>物理温度 P = ${c.p_phys.toFixed(1)}°C · 操作：${esc(c.quadrant.action)}</span>
            <a href="${esc(c.source_url)}" target="_blank" rel="noopener">查证官方源 (${esc(c.source_label)}) ↗</a>
          </div>
        </article>
      `;
    }).join("");
  }

  // ---------- Render: Tab 4 (Intelligence & Public Audit) ----------
  function renderIntelTab() {
    const cl = state.raw.climate;
    const climateRows = [
      { name: "官方相对尼诺指数 RONI", val: `+${cl.roni.value.toFixed(2)}°C`, sub: cl.roni.season, note: "NOAA 2026官方新口径，≥+2.0°C 稳居极强梯队", live: cl.roni.status === "live", url: cl.roni.source_url },
      { name: "周度 Niño 3.4（绝对距平）", val: `+${cl.wksst.nino34.toFixed(1)}°C`, sub: cl.wksst.as_of, note: `连${cl.wksst.weeks_ge_3}周站稳+3.0°C，叠加全球变暖绝对热胁迫创纪录`, live: cl.wksst.status === "live", url: cl.wksst.source_url },
      { name: "周度 Niño 1+2（秘鲁沿岸）", val: `+${cl.wksst.nino12.toFixed(1)}°C`, sub: cl.wksst.as_of, note: "双口径创历史最高，秘鲁鱼粉崩溃与厄瓜多尔洪涝物理源头", live: cl.wksst.status === "live", url: cl.wksst.source_url },
      { name: "传统 ONI（旧版3月均值）", val: `+${cl.oni.value.toFixed(2)}°C`, sub: cl.oni.season, note: "突破1950年来最高3月均值纪录", live: cl.oni.status === "live", url: cl.oni.source_url },
      { name: "0–300m 次表层热含量（关键拐点）", val: `+${cl.heat.eq_180_100w.toFixed(2)}°C`, sub: cl.heat.as_of, note: `较近期峰值 +${cl.heat.peak_recent.toFixed(2)}°C 回落，暖水体积萎缩预示春季衰减`, live: cl.heat.status === "live", url: cl.heat.source_url },
      { name: "多变量 ENSO 指数 MEI.v2", val: `+${cl.mei.value.toFixed(2)}`, sub: cl.mei.as_of, note: "综合海温/气压/风场/OLR极端正值，确认海气全面共振", live: cl.mei.status === "live", url: cl.mei.source_url },
      { name: "南方涛动指数 SOI（BoM 30日 / NOAA）", val: `${cl.bom.soi_30d} / ${cl.soi.value}`, sub: cl.bom.as_of, note: "红线预警：若30日SOI连四周回升至-4以上，确认大气耦合松动", live: cl.soi.status === "live", url: cl.bom.source_url },
      { name: "印度洋偶极子 IOD（BoM）", val: `${cl.bom.iod >= 0 ? "+" : ""}${cl.bom.iod.toFixed(2)}°C`, sub: cl.bom.as_of, note: cl.bom.iod_status, live: cl.bom.status === "live", url: cl.bom.source_url },
      { name: "太平洋年代际振荡 PDO（NCEI）", val: `${cl.pdo.value.toFixed(2)}`, sub: cl.pdo.as_of, note: "长期深陷冷相位，显著抬高 2027 H2 快速翻转拉尼娜概率", live: cl.pdo.status === "live", url: cl.pdo.source_url },
    ];

    document.getElementById("climate-audit-list").innerHTML = climateRows.map((r) => `
      <div class="data-row">
        <div class="data-left">
          <div class="data-name">
            <span>${esc(r.name)}</span>
            <span class="badge ${r.live ? "badge-live" : "badge-base"}">${r.live ? "LIVE" : "基准"}</span>
          </div>
          <div class="data-note">${esc(r.note)}</div>
        </div>
        <div class="data-right">
          <div class="data-val num">${esc(r.val)}</div>
          <div class="data-sub">${esc(r.sub)} · <a href="${esc(r.url)}" target="_blank" rel="noopener">查证↗</a></div>
        </div>
      </div>
    `).join("");

    // Logistics & Fertilizers
    const logs = Object.values(state.raw.logistics);
    document.getElementById("logistics-list").innerHTML = logs.map((l) => `
      <div class="data-row">
        <div class="data-left">
          <div class="data-name">
            <span>${esc(l.name)}</span>
            <span class="light-pill ${l.level}">${l.level === "red" ? "高危" : l.level === "amber" ? "预警" : "平稳"}</span>
          </div>
          <div class="data-note">${esc(l.alert)}</div>
        </div>
        <div class="data-right">
          <div class="data-val num" style="font-size:12.5px;">${esc(l.metric)}</div>
          <div class="data-sub">${esc(l.as_of)} · <a href="${esc(l.source_url)}" target="_blank" rel="noopener">官方↗</a></div>
        </div>
      </div>
    `).join("");

    // Markets Grid
    const mCats = [
      { id: "etf", label: "美股农业ETF" },
      { id: "cn", label: "国内主力期货" },
      { id: "global", label: "国际农产品期货" },
      { id: "macro", label: "原油与产国汇率" },
    ];
    document.getElementById("market-cat-row").innerHTML = mCats.map((c) =>
      `<button class="seg-btn ${c.id === state.marketCat ? "active" : ""}" data-mcat="${c.id}">${c.label}</button>`
    ).join("");

    const mk = state.raw.markets;
    const cn = state.raw.china_futures;
    let cards = [];
    if (state.marketCat === "etf") {
      cards = ["dba", "moo", "cane", "etf_corn", "soyb", "weat"].map((k) => mk[k]);
    } else if (state.marketCat === "global") {
      cards = ["corn", "soybeans", "soybean_oil", "wheat", "sugar", "cocoa", "arabica", "cotton", "rice"].map((k) => mk[k]);
    } else if (state.marketCat === "macro") {
      cards = ["brent", "wti", "usdbrl", "usdmyr", "usdcny", "dxy"].map((k) => mk[k]);
    } else {
      cards = Object.values(cn).map((x) => ({
        symbol: x.code,
        label: `${x.name} (${x.exchange.split(" ")[0]})`,
        price: x.price,
        unit: x.unit,
        chg_1d_pct: x.chg_pct,
        status: x.status,
        pct_52w: null,
        source_url: x.source_url,
      }));
    }

    document.getElementById("market-quote-grid").innerHTML = cards.map((q) => `
      <a class="quote-card" href="${esc(q.source_url)}" target="_blank" rel="noopener">
        <div class="quote-sym">
          <span>${esc(q.label)}</span>
          <span class="badge ${q.status === "live" ? "badge-live" : "badge-base"}">${q.status === "live" ? "LIVE" : "基准"}</span>
        </div>
        <div class="quote-price num">${q.price} <span style="font-size:10.5px;font-weight:500;color:var(--text-muted);">${esc(q.unit || "")}</span></div>
        <div style="font-size:11px;display:flex;justify-content:space-between;">
          <span class="num ${q.chg_1d_pct >= 0 ? "up" : "down"}">${q.chg_1d_pct >= 0 ? "+" : ""}${q.chg_1d_pct}%</span>
          <span class="num" style="color:var(--text-muted);">${q.pct_52w != null ? `52W ${q.pct_52w}%分位` : q.symbol}</span>
        </div>
      </a>
    `).join("");

    // Authoritative News Feed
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
              ${item.live ? `<span class="badge badge-live">实时抓取</span>` : ""}
            </div>
            <div class="news-title">${esc(item.title)} ↗</div>
            ${item.summary ? `<div class="news-sum">${esc(item.summary)}</div>` : ""}
          </a>
        `).join("")
      : `<div style="padding:16px 0;text-align:center;color:var(--text-muted);font-size:12px;">该分类暂无最新报道，可切换「全部报道」查看</div>`;

    // 18 Official Public Data Sources Registry
    document.getElementById("source-registry-list").innerHTML = state.raw.source_registry.map((s) => `
      <div class="data-row">
        <div class="data-left">
          <div class="data-name">
            <span class="badge ${s.auto ? "badge-live" : "badge-base"}">${s.auto ? "自动抓取" : "官网核验"}</span>
            <span>${esc(s.name)}</span>
          </div>
          <div class="data-note">${esc(s.freq)} · 红线：${esc(s.trigger)}</div>
        </div>
        <div class="data-right">
          <a class="icon-btn" style="height:28px;font-size:11px;" href="${esc(s.url)}" target="_blank" rel="noopener">官网↗</a>
        </div>
      </div>
    `).join("");
  }

  // ---------- Render: Tab 5 (Strategy, Traps, Risk Valves & Calc) ----------
  function renderStrategyTab() {
    // 1. Four-Tier Dynamic Risk Valves
    document.getElementById("risk-valves-list").innerHTML = state.computed.valves.map((v) => `
      <div class="valve-card ${v.level}">
        <div class="valve-head">
          <div class="valve-title">${esc(v.title)}</div>
          <span class="light-pill ${v.level}">● ${esc(v.status_label)}</span>
        </div>
        <div style="font-size:12px;font-weight:700;margin-bottom:3px;" class="num">${esc(v.current_metric)}</div>
        <div style="font-size:11.5px;color:var(--text-secondary);margin-bottom:4px;"><strong>红线阈值：</strong>${esc(v.threshold)}</div>
        <div style="font-size:12px;color:var(--text);"><strong>执行指引：</strong>${esc(v.action)}</div>
      </div>
    `).join("");

    // 2. H1 / H2 Dual-Track Strategy Blueprints
    document.getElementById("phase-toggle-row").innerHTML = `
      <button class="seg-btn ${state.strategyPhase === "h1" ? "active" : ""}" data-sphase="h1">2027 H1 · 热带左侧主升（当前）</button>
      <button class="seg-btn ${state.strategyPhase === "h2" ? "active" : ""}" data-sphase="h2">2027 H2 · 拉尼娜换挡接力</button>
    `;

    const h1Html = `
      <div class="strat-box">
        <div class="strat-title">① 核心左侧单边主多（锚定 Q1 四杰 +32°C~+41°C 预期差）</div>
        <div class="strat-body">
          • <strong>头号主线·棕榈油：</strong>跨越 2027 Q2–Q4 滞后减产峰，国内首选<strong>大商所棕榈油 P2705/2709</strong>（~100% 进口映射），国际用 BMD 毛棕榈油。<br/>
          • <strong>政策硬底·白糖：</strong>用 <strong>ICE #11 原糖 / 美股 CANE ETF</strong>（分散 May/Jul/Mar 合约，注：2.80% 费率且发 K-1），严禁用国内郑糖替代。<br/>
          • <strong>轧空弹性·可可 &amp; 罗布斯塔：</strong>科特迪瓦到港 -47% 叠加基金极度净空，瞄准 H1 空头回补；罗豆逢新豆上市深坑左侧埋伏。
        </div>
      </div>
      <div class="strat-box">
        <div class="strat-title">② 机构级跨品种中性对冲（剥离美元与衰退贝塔）</div>
        <div class="strat-body">
          • <strong>优选组合 A：多棕榈油 / 空 CBOT 大豆（或豆粕）</strong>——收割 +46.7°C 极端相对温差（热带旱灾减产 vs 南美巴西 1.816 亿吨创纪录丰产）。<br/>
          • <strong>优选组合 B：多伦敦罗布斯塔 / 空 ICE 阿拉比卡</strong>——收割越南旱情减产 vs 巴西阿拉比卡创纪录 7,250 万袋的结构分化。
        </div>
      </div>
      <div class="strat-box">
        <div class="strat-title">③ 国内高映射期货 &amp; 美股便捷 ETF 注意事项</div>
        <div class="strat-body">
          • <strong>国内期货：</strong>优先 <strong>大商所棕榈油 P</strong>、<strong>上期所沪胶 RU / 能源中心 20 号胶 NR</strong>（回调低吸不追高）；大商所玉米 C 逢低观察。<br/>
          • <strong>美股 ETF 避坑：</strong><strong>DBA</strong> 逾半数仓位为活牛/猪/玉米/大豆，<strong>完全不含棕榈油和橡胶</strong>，H1 弹性偏弱更适合作为 H2 底仓；<strong>MOO</strong>（农业股/农化农机，0.56% 费率、Beta 0.33）可作稳健底仓。
        </div>
      </div>
    `;

    const h2Html = `
      <div class="strat-box">
        <div class="strat-title">① 顺应太平洋相变：拉尼娜接力多头主升</div>
        <div class="strat-body">
          • <strong>玉米（CBOT / CORN ETF / 大商所 C）：</strong>全球库消比 21.5% 创 11 年新低 + CFTC 20 万手极端净空，Q1 盯巴西二季玉米播期，H2 随拉尼娜干旱预期接棒领涨。<br/>
          • <strong>大豆（CBOT / SOYB ETF / 豆粕）：</strong>上半年充当对冲空腿，一旦 NOAA 将 JAS 拉尼娜概率推升至 60%+，果断平空反手做多交易阿根廷干旱风险。<br/>
          • <strong>棕榈油延续冲顶：</strong>12–16 个月花序流产与雄花化账单令棕榈油在基准情景下于 H2 冲至 88.5°C 全年巅峰。
        </div>
      </div>
      <div class="strat-box">
        <div class="strat-title">② 坚决退烧止盈与反手对冲（防 2024 大米 -29% 重演）</div>
        <div class="strat-body">
          • <strong>大米 &amp; 白糖率先退烧：</strong>拉尼娜显著改善 2027 南亚印度季风，叠加巴西 2027/28 甘蔗大复产（4,300 万吨），H2 果断兑现大米与白糖多头利润，或构建<strong>「多玉米+大豆 / 空大米+白糖」</strong>跨季切换组合。<br/>
          • <strong>DBA ETF 价值回归：</strong>进入 H2 拉尼娜温带谷物周期后，重仓玉米/大豆的 DBA 相关性显著提升，成为便捷的美股综合底仓。
        </div>
      </div>
    `;
    document.getElementById("strategy-cards").innerHTML = state.strategyPhase === "h1" ? h1Html : h2Html;

    // 3. A-Share Trap Table
    const traps = state.raw.china_ashare_traps;
    document.getElementById("ashare-trap-table").innerHTML = `
      <thead>
        <tr><th>2016 实证对照</th><th>商品期货</th><th>对应 A 股龙头</th><th>背离根源</th></tr>
      </thead>
      <tbody>
        ${traps.map((t) => `
          <tr>
            <td><strong>${esc(t.commodity)}</strong></td>
            <td class="num up" style="font-weight:800;">${esc(t.fut_ret)}</td>
            <td><strong>${esc(t.stock)}</strong><div class="num down" style="font-weight:800;">${esc(t.stk_ret)}</div></td>
            <td style="color:var(--text-secondary);font-size:11.5px;">${esc(t.reason)}</td>
          </tr>
        `).join("")}
      </tbody>
    `;

    // 4. Local Position & Leverage Safety Calculator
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

    const warnEl = document.getElementById("calc-leverage-warning");
    if (lev > 2.0) {
      warnEl.style.display = "block";
      warnEl.textContent = `⚠ 违反四级风控硬红线！当前设置 ${lev.toFixed(1)}x 超过建议上限 2.0x。极强厄尔尼诺期间交易所易临时提高保证金，高杠杆裸多极易在天气预报短线摆动中被强平！`;
    } else {
      warnEl.style.display = "none";
    }

    const templates = {
      conservative: [
        { name: "H1 黄金左侧核心（棕榈油/白糖/MOO底仓）", pct: 30 },
        { name: "跨品种中性对冲（多棕油/空大豆 等）", pct: 25 },
        { name: "H2 拉尼娜潜伏预备仓（玉米/DBA）", pct: 15 },
        { name: "现金 & 保证金安全垫（抗提保/展期）", pct: 30 },
      ],
      balanced: [
        { name: "H1 黄金左侧核心（棕榈油/白糖/可可/罗豆）", pct: 45 },
        { name: "跨品种中性对冲（多棕油/空大豆 等）", pct: 20 },
        { name: "H2 拉尼娜潜伏预备仓（玉米/CORN）", pct: 15 },
        { name: "现金 & 保证金安全垫（抗提保/展期）", pct: 20 },
      ],
      aggressive: [
        { name: "H1 黄金左侧核心（棕榈油/白糖/可可/罗豆）", pct: 55 },
        { name: "Q2 景气趋势回调低吸（天然橡胶）", pct: 15 },
        { name: "H2 拉尼娜潜伏预备仓（玉米/大豆切换）", pct: 15 },
        { name: "现金 & 保证金安全垫（最低底线）", pct: 15 },
      ],
    };
    const rows = templates[profile];
    const sym = currency === "USD" ? "$" : "¥";
    const fmt = (n) => `${sym}${Math.round(n).toLocaleString("en-US")}`;
    const effExposure = capital * (1 - rows[rows.length - 1].pct / 100) * lev;
    const estStressDD = effExposure * 0.14; // ~14% adverse move under Scenario C falsification

    document.getElementById("calc-output").innerHTML = `
      <div style="background:var(--bg-inset);border-radius:12px;padding:10px 12px;">
        ${rows.map((r) => `
          <div class="alloc-row">
            <span>${esc(r.name)}</span>
            <strong class="num">${r.pct}% · ${fmt(capital * r.pct / 100)}</strong>
          </div>
        `).join("")}
        <div class="alloc-row" style="border-top:1px dashed var(--border-strong);margin-top:4px;padding-top:9px;">
          <span style="color:var(--text-secondary);">名义风险敞口（按 ${lev.toFixed(1)}x 杠杆）</span>
          <strong class="num" style="color:${lev > 2 ? "var(--extreme)" : "var(--accent)"};">${fmt(effExposure)}</strong>
        </div>
        <div class="alloc-row">
          <span style="color:var(--text-secondary);">情景 C（急冷证伪）压力测试回撤估算</span>
          <strong class="num down">约 -${fmt(estStressDD)}（-${capital > 0 ? (estStressDD / capital * 100).toFixed(1) : "0.0"}%）</strong>
        </div>
      </div>
    `;
  }

  // ---------- Render All ----------
  function renderAll() {
    recomputeModel();
    renderHeader();
    renderOverview();
    renderChainTab();
    renderCommodities();
    renderIntelTab();
    renderStrategyTab();
    populateCalibrationInputs();
  }

  function populateCalibrationInputs() {
    if (!state.computed) return;
    document.getElementById("cal-roni").value = state.computed.curRoni;
    document.getElementById("cal-nino34").value = state.computed.curN34;
    document.getElementById("cal-brent").value = state.computed.curBrent;
    document.getElementById("cal-soi").value = state.computed.curSoi;
  }

  // ---------- Navigation & Theme ----------
  function switchTab(tabId) {
    state.activeTab = tabId;
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.toggle("active", p.id === `tab-${tabId}`));
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tabId));
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    document.getElementById("theme-color-meta").setAttribute("content", theme === "light" ? "#f5f3ee" : "#090d12");
    saveJSON(STORAGE_KEYS.theme, theme);
  }

  // ---------- Data Loading & Cloud Refresh / GitHub Actions Dispatch ----------
  async function loadDashboardData(bustCache = false) {
    const refreshBtn = document.getElementById("btn-quick-refresh");
    refreshBtn.classList.add("spinning");
    try {
      const url = `./data/dashboard.json${bustCache ? `?t=${Date.now()}` : ""}`;
      const resp = await fetch(url, { cache: bustCache ? "no-store" : "default" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      state.raw = await resp.json();
      renderAll();
      if (bustCache) showToast(`已同步最新快照（${state.raw.meta.live_engines_ok}/${state.raw.meta.live_engines_total} 公开源在线）`);
    } catch (err) {
      showToast(`数据同步失败：${err.message}`);
    } finally {
      refreshBtn.classList.remove("spinning");
    }
  }

  async function triggerGitHubActions() {
    const tokenInput = document.getElementById("gh-token-input");
    const statusEl = document.getElementById("actions-dispatch-status");
    const token = tokenInput.value.trim();
    if (!token) {
      statusEl.textContent = "请先填入 GitHub Fine-Grained Token，或直接点击右侧「前往 Actions 手动跑」。";
      return;
    }
    saveJSON(STORAGE_KEYS.token, token);
    statusEl.textContent = "正在向 GitHub Actions 发送实时重抓指令…";
    try {
      const repo = state.raw?.meta?.repo || "ppqaf/elnino-agri-radar";
      const resp = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/update-data.yml/dispatches`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.github+json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ref: "main" }),
      });
      if (resp.status === 204) {
        statusEl.textContent = "✅ 已成功唤醒云端抓取引擎！预计 45 秒后完成并自动为您刷新最新数据…";
        showToast("已触发云端实时抓取（约45秒后自动刷新）");
        setTimeout(() => loadDashboardData(true), 45000);
      } else {
        const txt = await resp.text();
        statusEl.textContent = `触发失败（HTTP ${resp.status}）：请确认 Token 具备该仓库 Actions Read & Write 权限。${txt.slice(0, 80)}`;
      }
    } catch (e) {
      statusEl.textContent = `网络错误：${e.message}`;
    }
  }

  // ---------- Event Bindings ----------
  function bindEvents() {
    // Bottom tab navigation
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    // Header actions
    document.getElementById("btn-quick-refresh").addEventListener("click", () => loadDashboardData(true));
    document.getElementById("btn-theme-toggle").addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-theme") || "dark";
      applyTheme(cur === "dark" ? "light" : "dark");
    });

    // Update Modal open/close
    const modal = document.getElementById("update-modal");
    document.getElementById("btn-open-update").addEventListener("click", () => {
      const savedToken = loadJSON(STORAGE_KEYS.token, "");
      if (savedToken) document.getElementById("gh-token-input").value = savedToken;
      populateCalibrationInputs();
      modal.classList.add("open");
      modal.setAttribute("aria-hidden", "false");
    });
    const closeModal = () => {
      modal.classList.remove("open");
      modal.setAttribute("aria-hidden", "true");
    };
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
    document.getElementById("btn-trigger-actions").addEventListener("click", triggerGitHubActions);

    // Calibration Apply & Reset
    document.getElementById("btn-apply-cal").addEventListener("click", () => {
      state.override = {
        roni: parseFloat(document.getElementById("cal-roni").value),
        nino34: parseFloat(document.getElementById("cal-nino34").value),
        brent: parseFloat(document.getElementById("cal-brent").value),
        soi: parseFloat(document.getElementById("cal-soi").value),
      };
      saveJSON(STORAGE_KEYS.override, state.override);
      renderAll();
      closeModal();
      showToast("已应用本机手工校准并重算温度计");
    });
    const clearOverride = () => {
      state.override = null;
      saveJSON(STORAGE_KEYS.override, null);
      renderAll();
      showToast("已还原云端官方实时快照");
    };
    document.getElementById("btn-clear-cal").addEventListener("click", () => { clearOverride(); closeModal(); });
    document.getElementById("btn-reset-override").addEventListener("click", clearOverride);

    // Delegated clicks inside main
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
        state.commFilter = cfBtn.dataset.cfilter;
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
        state.newsFilter = nfBtn.dataset.nfilter;
        renderIntelTab();
        return;
      }
      const spBtn = e.target.closest("[data-sphase]");
      if (spBtn) {
        state.strategyPhase = spBtn.dataset.sphase;
        renderStrategyTab();
        return;
      }
    });

    // Calculator live updates
    ["calc-capital", "calc-currency", "calc-profile", "calc-leverage"].forEach((id) => {
      document.getElementById(id).addEventListener("input", renderCalculator);
      document.getElementById(id).addEventListener("change", renderCalculator);
    });
  }

  // ---------- Boot ----------
  function init() {
    const savedTheme = loadJSON(STORAGE_KEYS.theme, "dark");
    applyTheme(savedTheme);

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
