const STORAGE_KEY = "bigbang_trading_journal_v1";
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const FULL_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const GRADES = ["A+", "A", "B", "C"];

const DEFAULT_DATA = {
  years: [2025, 2026, 2027],
  selectedYear: 2026,
  selectedMonth: 11,
  settings: {
    accountSize: 40000,
    maxDrawdown: 3200,
    riskPerTrade: 400,
    phase1Target: 2400,
    phase2Target: 3200,
  },
  trades: {
    "2026-11": [
      {
        id: "dec-1",
        date: "4th",
        direction: "SHORT",
        pair: "BTC",
        risk: 400,
        lot: 0.29,
        quality: "B",
        pnl: -487.25,
        rr: "1:5.7",
        actualR: -1.22,
        setup: "Breakdown Continuation",
        mistake: "Execution",
        market: "High Volatility",
        reason:
          "Market volatility and stop-order execution caused realized loss to slightly exceed planned risk. Technical structure was valid, but slippage impacted actual R.",
        lesson:
          "A losing trade is not automatically a mistake, but excess loss due to volatility requires careful execution review and spread awareness.",
      },
      {
        id: "dec-2",
        date: "4th",
        direction: "SHORT",
        pair: "BTC",
        risk: 400,
        lot: 0.29,
        quality: "A",
        pnl: 1906.14,
        rr: "1:5.7",
        actualR: 4.77,
        setup: "Breakdown Continuation",
        mistake: "No mistake",
        market: "High Volatility",
        reason:
          "BTC remained in a clear bearish market structure forming lower highs and lower lows. After the initial breakdown and retest, price rejected resistance and followed through cleanly.",
        lesson:
          "Getting stopped out early does not invalidate bias. Re-entry should only happen with fresh confirmation and disciplined risk sizing.",
      },
      {
        id: "dec-3",
        date: "7th",
        direction: "SHORT",
        pair: "BTC",
        risk: 400,
        lot: 0.28,
        quality: "B",
        pnl: 278.9,
        rr: "1:2",
        actualR: 0.7,
        setup: "Breakdown Continuation",
        mistake: "No mistake",
        market: "Choppy",
        reason:
          "BTC traded along an ascending trendline before breaking down. Kept target conservative near nearby support structure to secure a green day.",
        lesson:
          "A trade does not need to hit max potential target to be successful. Reading nearby support and respecting choppy conditions protects capital.",
      },
      {
        id: "dec-4",
        date: "9th",
        direction: "SHORT",
        pair: "BTC",
        risk: 400,
        lot: 0.53,
        quality: "B",
        pnl: -423.21,
        rr: "1:3",
        actualR: -1.06,
        setup: "Breakdown Continuation",
        mistake: "Trading Management",
        market: "Choppy",
        reason:
          "BTC broke down from ascending structure and moved favorably to roughly $500 unrealized profit before reversing hard to hit stop-loss.",
        lesson:
          "Failed to move stop-loss to breakeven at management threshold. Must strictly protect green open positions when market structure chops.",
      },
      {
        id: "dec-5",
        date: "9th",
        direction: "LONG",
        pair: "BTC",
        risk: 400,
        lot: 0.2,
        quality: "A",
        pnl: 240.1,
        rr: "1:3.2",
        actualR: 0.6,
        setup: "Breakout Continuation",
        mistake: "Trading Management",
        market: "High Volatility",
        reason:
          "BTC consolidated below strong resistance and finally broke above on clean volume. Entered long on retest anticipating bullish continuation.",
        lesson:
          "Closed early at $240 profit while trade ran further. Follow predetermined targets and management rules instead of rushing to bank small green days.",
      },
    ],
  },
};

let state = loadState();
let charts = {};
let mlDirection = "LONG";
let mt5Direction = "LONG";
let lastMt5SummaryText = "";

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_DATA);
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.years) || parsed.years.length === 0)
      parsed.years = [2025, 2026, 2027];
    if (!parsed.trades || Array.isArray(parsed.trades)) parsed.trades = {};
    return parsed;
  } catch {
    return structuredClone(DEFAULT_DATA);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function getMonthKey(year = state.selectedYear, month = state.selectedMonth) {
  return `${year}-${month}`;
}

function getMonthTrades(
  year = state.selectedYear,
  month = state.selectedMonth,
) {
  return state.trades[getMonthKey(year, month)] || [];
}

function parseTradeDay(dateStr) {
  if (!dateStr) return null;
  const s = String(dateStr).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return parseInt(s.slice(8, 10), 10);
  const m = s.match(/\d+/);
  return m ? parseInt(m[0], 10) : null;
}

function normalizeGrade(q) {
  const s = String(q || "")
    .trim()
    .toUpperCase();
  if (s === "A+") return "A+";
  if (s === "A") return "A";
  if (s === "B" || s === "B+") return "B";
  if (s === "C" || s === "C+") return "C";
  return "C";
}

function computeGradeStats(trades) {
  return GRADES.map((g) => {
    const list = trades.filter((t) => normalizeGrade(t.quality) === g);
    const wins = list.filter((t) => Number(t.pnl) > 0).length;
    const pnl = list.reduce((a, t) => a + Number(t.pnl || 0), 0);
    const wr = list.length ? (wins / list.length) * 100 : 0;
    return {
      grade: g,
      count: list.length,
      wins,
      losses: list.length - wins,
      pnl,
      wr,
    };
  });
}

function fmtMoney(val, showPlus = false) {
  const num = Number(val) || 0;
  const sign = num < 0 ? "-" : showPlus && num > 0 ? "+" : "";
  return `${sign}$${Math.abs(num).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function showToast(msg) {
  const toast = document.getElementById("toast");
  document.getElementById("toastMsg").textContent = msg;
  toast.classList.remove("hidden");
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => toast.classList.add("hidden"), 2600);
}

function computeStats(trades) {
  const totalTrades = trades.length;
  const wins = trades.filter((t) => t.pnl > 0);
  const losses = trades.filter((t) => t.pnl < 0);
  const totalPnl = trades.reduce((acc, t) => acc + Number(t.pnl || 0), 0);
  const grossWin = wins.reduce((acc, t) => acc + Number(t.pnl || 0), 0);
  const grossLoss = Math.abs(
    losses.reduce((acc, t) => acc + Number(t.pnl || 0), 0),
  );
  const winRate = totalTrades ? (wins.length / totalTrades) * 100 : 0;
  const avgWin = wins.length ? grossWin / wins.length : 0;
  const avgLoss = losses.length ? -(grossLoss / losses.length) : 0;
  const profitFactor =
    grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? Infinity : 0;
  const avgR = totalTrades
    ? trades.reduce((a, t) => a + Number(t.actualR || 0), 0) / totalTrades
    : 0;
  const expectancy = totalTrades ? totalPnl / totalTrades : 0;
  const largestWin = wins.length ? Math.max(...wins.map((t) => t.pnl)) : 0;
  const largestLoss = losses.length ? Math.min(...losses.map((t) => t.pnl)) : 0;

  let maxConsecLoss = 0,
    curLoss = 0;
  trades.forEach((t) => {
    if (t.pnl < 0) {
      curLoss++;
      if (curLoss > maxConsecLoss) maxConsecLoss = curLoss;
    } else {
      curLoss = 0;
    }
  });

  return {
    totalTrades,
    wins: wins.length,
    losses: losses.length,
    totalPnl,
    winRate,
    avgWin,
    avgLoss,
    profitFactor,
    avgR,
    expectancy,
    largestWin,
    largestLoss,
    maxConsecLoss,
  };
}

function renderSidebar() {
  const yearSelect = document.getElementById("yearSelect");
  state.years.sort((a, b) => a - b);
  yearSelect.innerHTML = state.years
    .map(
      (y) =>
        `<option value="${y}" ${y === state.selectedYear ? "selected" : ""}>${y}</option>`,
    )
    .join("");
  document.getElementById("sidebarYearLabel").textContent = state.selectedYear;
  document.getElementById("headerAccountSize").textContent = fmtMoney(
    state.settings.accountSize,
  );

  const monthGrid = document.getElementById("monthGrid");
  monthGrid.innerHTML = MONTHS.map((m, idx) => {
    const count = getMonthTrades(state.selectedYear, idx).length;
    const isActive = idx === state.selectedMonth;
    return `<button data-month="${idx}" class="month-pill ${isActive ? "active" : ""} ${count > 0 ? "has-trades" : ""} py-1.5 px-1 rounded-lg text-[11px] font-medium relative">
      ${m}
      ${count > 0 && !isActive ? '<span class="w-1.5 h-1.5 rounded-full bg-[#FFD700] absolute top-1 right-1"></span>' : ""}
    </button>`;
  }).join("");

  monthGrid.querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.selectedMonth = Number(btn.dataset.month);
      saveState();
      renderAll();
    });
  });
}

function switchView(viewName) {
  document
    .querySelectorAll('main section[id^="view-"]')
    .forEach((sec) => sec.classList.add("hidden"));
  const target = document.getElementById(`view-${viewName}`);
  if (target) target.classList.remove("hidden");

  document.querySelectorAll(".nav-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.view === viewName);
  });

  const titles = {
    dashboard: [
      `${FULL_MONTHS[state.selectedMonth]} ${state.selectedYear} Dashboard`,
      "BigBang Performance Analytics & Prop Firm Tracker",
    ],
    journal: [
      `${FULL_MONTHS[state.selectedMonth]} ${state.selectedYear} Trade Journal`,
      "Log, filter, inspect reasons & lessons learned",
    ],
    yearly: [
      `${state.selectedYear} Yearly Overview`,
      "Annual aggregated analytics across all 12 months",
    ],
    marginlab: [
      "Margin Lab Calculator",
      "Switch between MT5 Prop Firm (Lots) and Crypto Exchange (Leverage)",
    ],
    settings: [
      "Account & Backup",
      "Prop firm parameters, JSON backup & portability",
    ],
  };
  document.getElementById("pageTitle").textContent = titles[viewName][0];
  document.getElementById("pageSubtitle").textContent = titles[viewName][1];

  if (viewName === "yearly") renderYearly();
  if (viewName === "marginlab") {
    calcMt5Lab();
    calcMarginLab();
  }
  if (viewName === "settings") populateSettings();
  lucide.createIcons();
}

function switchMarginLabMode(mode) {
  const mt5Div = document.getElementById("ml-mode-mt5");
  const exDiv = document.getElementById("ml-mode-exchange");
  const sub = document.getElementById("mlModeSubtitle");
  if (mode === "mt5") {
    mt5Div.classList.remove("hidden");
    exDiv.classList.add("hidden");
    sub.textContent = "BTC Prop Firm / MT5 Lot Size & Margin Health Engine";
    calcMt5Lab();
  } else {
    mt5Div.classList.add("hidden");
    exDiv.classList.remove("hidden");
    sub.textContent = "Crypto Exchange Leverage, Liquidation & Fees Calculator";
    calcMarginLab();
  }
  lucide.createIcons();
}

function floorToStep(val, step) {
  if (step <= 0) return val;
  return Math.floor(val / step + 1e-9) * step;
}

function calcMt5Lab() {
  const equity = parseFloat(document.getElementById("mt5Equity").value) || 0;
  const existingMargin =
    parseFloat(document.getElementById("mt5ExistingMargin").value) || 0;
  const maxMarginPct =
    parseFloat(document.getElementById("mt5MaxMarginPct").value) || 80;
  const entry = parseFloat(document.getElementById("mt5Entry").value) || 0;
  const leverage = Math.max(
    1,
    parseFloat(document.getElementById("mt5Leverage").value) || 1,
  );
  const contractSize = Math.max(
    0.0001,
    parseFloat(document.getElementById("mt5ContractSize").value) || 1,
  );
  const lotStep = Math.max(
    0.0001,
    parseFloat(document.getElementById("mt5LotStep").value) || 0.001,
  );
  const riskUsd = parseFloat(document.getElementById("mt5RiskUsd").value) || 0;
  const slPct = parseFloat(document.getElementById("mt5SlSlider").value) || 0.8;

  document.getElementById("mt5SlPctLabel").textContent = `${slPct.toFixed(2)}%`;

  const stopMove = entry * (slPct / 100);
  const stopPrice =
    mt5Direction === "LONG" ? entry - stopMove : entry + stopMove;

  const lossPerLot = stopMove * contractSize;
  const rawRiskLots = lossPerLot > 0 ? riskUsd / lossPerLot : 0;

  const allowedMargin = equity * (maxMarginPct / 100);
  const availableMargin = Math.max(0, allowedMargin - existingMargin);
  const marginPerLot = (entry * contractSize) / leverage;
  const rawMaxLotsByMargin =
    marginPerLot > 0 ? availableMargin / marginPerLot : 0;

  const isMarginCapped =
    rawRiskLots > rawMaxLotsByMargin && rawMaxLotsByMargin >= 0;
  const finalRawLots = isMarginCapped ? rawMaxLotsByMargin : rawRiskLots;
  const decimals = Math.max(0, (lotStep.toString().split(".")[1] || "").length);
  const finalLots = floorToStep(finalRawLots, lotStep);

  const plannedRisk = finalLots * lossPerLot;
  const newTradeMargin = finalLots * marginPerLot;
  const totalMarginAfter = existingMargin + newTradeMargin;
  const marginUsagePct = equity > 0 ? (totalMarginAfter / equity) * 100 : 0;
  const remainingAllowance = Math.max(0, allowedMargin - totalMarginAfter);

  document.getElementById("mt5OutLots").textContent =
    finalLots.toFixed(decimals);
  document.getElementById("mt5OutPlannedRisk").textContent =
    fmtMoney(plannedRisk);
  document.getElementById("mt5OutStopMove").textContent = fmtMoney(stopMove);
  document.getElementById("mt5OutStopPrice").textContent = fmtMoney(stopPrice);

  document.getElementById("mt5OutMarginPct").textContent =
    `${marginUsagePct.toFixed(1)}%`;
  const barW = Math.min(100, Math.max(0, marginUsagePct));
  const barEl = document.getElementById("mt5MarginBar");
  barEl.style.width = `${barW}%`;
  barEl.className =
    marginUsagePct > maxMarginPct
      ? "h-full bg-rose-500 transition-all duration-300"
      : "h-full bg-gradient-to-r from-[#B8860B] to-[#FFD700] transition-all duration-300";

  document.getElementById("mt5LimitMarker").style.left =
    `${Math.min(100, Math.max(0, maxMarginPct))}%`;
  document.getElementById("mt5LimitLabel").textContent =
    `${maxMarginPct}% LIMIT`;

  document.getElementById("mt5OutTotalMargin").textContent =
    `$${Math.round(totalMarginAfter).toLocaleString()}`;
  document.getElementById("mt5OutAllowedMargin").textContent =
    `$${Math.round(allowedMargin).toLocaleString()}`;
  document.getElementById("mt5OutRemainingMargin").textContent =
    `$${Math.round(remainingAllowance).toLocaleString()}`;

  document.getElementById("mt5BreakRiskLots").textContent =
    `${floorToStep(rawRiskLots, lotStep).toFixed(decimals)} lots`;
  document.getElementById("mt5BreakMaxLots").textContent =
    `${floorToStep(rawMaxLotsByMargin, lotStep).toFixed(decimals)} lots`;
  document.getElementById("mt5BreakFinalLots").textContent =
    `${finalLots.toFixed(decimals)} lots`;

  const badge = document.getElementById("mt5StatusBadge");
  const statusNote = document.getElementById("mt5OutStatusNote");
  const limitingNote = document.getElementById("mt5LimitingFactorNote");

  if (isMarginCapped) {
    badge.className =
      "inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30";
    badge.innerHTML =
      '<span class="w-1.5 h-1.5 rounded-full bg-amber-400"></span> Margin Capped';
    statusNote.textContent =
      "Position size was reduced to stay within your maximum margin limit.";
    limitingNote.textContent =
      "Your firm margin cap is the limiting factor. Risk is lower than your fixed cash target.";
  } else {
    badge.className =
      "inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30";
    badge.innerHTML =
      '<span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span> Within Limit';
    statusNote.textContent =
      "Risk-based size fits within your remaining margin allowance.";
    limitingNote.textContent =
      "Your cash risk calculation is the limiting factor. Margin headroom remains available after this trade.";
  }

  lastMt5SummaryText = `BigBang Margin Lab (MT5 BTC ${mt5Direction})\nEntry: ${fmtMoney(entry)} | SL: ${fmtMoney(stopPrice)} (${slPct.toFixed(2)}%)\nLot Size: ${finalLots.toFixed(decimals)} lots | Leverage: 1:${leverage}\nPlanned Risk: ${fmtMoney(plannedRisk)} | Margin After Trade: $${Math.round(totalMarginAfter).toLocaleString()} (${marginUsagePct.toFixed(1)}%)`;
}

function calcMarginLab() {
  const balance = parseFloat(document.getElementById("mlBalance").value) || 0;
  const riskPct = parseFloat(document.getElementById("mlRiskPct").value) || 0;
  const entry = parseFloat(document.getElementById("mlEntry").value) || 0;
  const stop = parseFloat(document.getElementById("mlStop").value) || 0;
  const tp = parseFloat(document.getElementById("mlTp").value) || 0;
  const lev = parseFloat(document.getElementById("mlLeverage").value) || 1;
  const feePct = parseFloat(document.getElementById("mlFee").value) || 0;
  const mode = document.getElementById("mlMarginMode").value;

  document.getElementById("mlLevLabel").textContent = `${lev}x`;

  const riskAmt = balance * (riskPct / 100);
  const slDist = Math.abs(entry - stop);
  const slPct = entry > 0 ? (slDist / entry) * 100 : 0;
  const units = slDist > 0 ? riskAmt / slDist : 0;
  const notional = units * entry;
  const margin = lev > 0 ? notional / lev : 0;
  const fees = notional * (feePct / 100) * 2;
  const tpDist = Math.abs(tp - entry);
  const rrr = slDist > 0 ? tpDist / slDist : 0;
  const grossProfit = units * tpDist;
  const netProfit = grossProfit - fees;
  const liqPrice =
    mlDirection === "LONG"
      ? Math.max(0, entry * (1 - 1 / lev + 0.005))
      : entry * (1 + 1 / lev - 0.005);

  document.getElementById("mlOutRiskAmt").textContent = fmtMoney(riskAmt);
  document.getElementById("mlOutSlPct").textContent =
    `SL Distance: ${slPct.toFixed(2)}%`;
  document.getElementById("mlOutUnits").textContent = units.toFixed(4);
  document.getElementById("mlOutNotional").textContent =
    `Notional: ${fmtMoney(notional)}`;
  document.getElementById("mlOutMargin").textContent = fmtMoney(margin);
  document.getElementById("mlOutLevInfo").textContent =
    `At ${lev}x ${mode.charAt(0).toUpperCase() + mode.slice(1)}`;
  document.getElementById("mlOutLiq").textContent = fmtMoney(liqPrice);
  document.getElementById("mlOutProfit").textContent = fmtMoney(grossProfit);
  document.getElementById("mlOutRrr").textContent =
    `Risk / Reward: 1 : ${rrr.toFixed(2)}`;
  document.getElementById("mlOutFees").textContent = fmtMoney(fees);
  document.getElementById("mlOutNetProfit").textContent =
    `Net TP: ${fmtMoney(netProfit, true)}`;

  const liqDanger =
    mlDirection === "LONG" ? liqPrice >= stop : liqPrice <= stop;
  const warnEl = document.getElementById("mlOutLiqWarn");
  warnEl.textContent = liqDanger
    ? "⚠ Liquidation before Stop Loss!"
    : "Safe buffer beyond SL";
  warnEl.className = `text-xs mt-1 ${liqDanger ? "text-rose-400 font-semibold" : "text-emerald-400"}`;

  const totalBar = slDist + tpDist;
  const lossW = totalBar > 0 ? (slDist / totalBar) * 100 : 50;
  document.getElementById("mlBarLoss").style.width = `${lossW}%`;
  document.getElementById("mlBarProfit").style.width = `${100 - lossW}%`;
  document.getElementById("mlSummaryNote").textContent =
    `To risk ${fmtMoney(riskAmt)} (${riskPct}%) on a ${mlDirection} trade at ${fmtMoney(entry)} with a stop-loss at ${fmtMoney(stop)}, open ${units.toFixed(4)} units (${fmtMoney(notional)} position). With ${lev}x leverage, you need ${fmtMoney(margin)} margin.`;
}

function renderDashboard() {
  const trades = getMonthTrades();
  const s = computeStats(trades);
  document.getElementById("dashboardKpis").innerHTML = [
    {
      label: "Total Net P&L",
      value: fmtMoney(s.totalPnl, true),
      sub: `${s.wins}W / ${s.losses}L (${s.totalTrades} trades)`,
      color: s.totalPnl >= 0 ? "text-emerald-400" : "text-rose-400",
      icon: "trending-up",
    },
    {
      label: "Win Rate",
      value: `${s.winRate.toFixed(1)}%`,
      sub: `Profit Factor: ${s.profitFactor === Infinity ? "∞" : s.profitFactor.toFixed(2)}`,
      color: "text-[#FFD700]",
      icon: "target",
    },
    {
      label: "Average R / Trade",
      value: `${s.avgR >= 0 ? "+" : ""}${s.avgR.toFixed(2)}R`,
      sub: `Expectancy: ${fmtMoney(s.expectancy, true)}`,
      color: s.avgR >= 0 ? "text-emerald-400" : "text-rose-400",
      icon: "activity",
    },
    {
      label: "Avg Win / Avg Loss",
      value: fmtMoney(s.avgWin),
      sub: `Avg Loss: ${fmtMoney(s.avgLoss)}`,
      color: "text-white",
      icon: "bar-chart-3",
    },
  ]
    .map(
      (k) => `
    <div class="bg-[#121216] border border-zinc-800/80 rounded-2xl p-5 hover:border-[#FFD700]/40 transition">
      <div class="flex items-center justify-between mb-2">
        <span class="text-[11px] uppercase tracking-wider text-zinc-400 font-medium">${k.label}</span>
        <i data-lucide="${k.icon}" class="w-4 h-4 text-[#FFD700]"></i>
      </div>
      <div class="text-2xl font-display ${k.color}">${k.value}</div>
      <p class="text-xs text-zinc-400 mt-1">${k.sub}</p>
    </div>
  `,
    )
    .join("");

  document.getElementById("equityBadge").textContent =
    `Net: ${fmtMoney(s.totalPnl, true)}`;

  let running = 0;
  const eqLabels = ["Start", ...trades.map((t, i) => `#${i + 1} (${t.date})`)];
  const eqData = [0, ...trades.map((t) => (running += Number(t.pnl || 0)))];
  if (charts.equity) charts.equity.destroy();
  const eqCtx = document.getElementById("equityChart").getContext("2d");
  const grad = eqCtx.createLinearGradient(0, 0, 0, 260);
  grad.addColorStop(0, "rgba(255, 215, 0, 0.32)");
  grad.addColorStop(1, "rgba(255, 215, 0, 0.0)");
  charts.equity = new Chart(eqCtx, {
    type: "line",
    data: {
      labels: eqLabels,
      datasets: [
        {
          label: "Cumulative P&L ($)",
          data: eqData,
          borderColor: "#FFD700",
          backgroundColor: grad,
          borderWidth: 2.5,
          fill: true,
          tension: 0.35,
          pointRadius: 4,
          pointBackgroundColor: "#09090B",
          pointBorderColor: "#FFD700",
          pointBorderWidth: 2,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: {
          grid: { color: "#1f1f24" },
          ticks: { color: "#a1a1aa", font: { size: 11 } },
        },
        y: {
          grid: { color: "#1f1f24" },
          ticks: { color: "#a1a1aa", callback: (v) => "$" + v },
        },
      },
    },
  });

  const longs = trades.filter((t) => t.direction === "LONG");
  const shorts = trades.filter((t) => t.direction === "SHORT");
  if (charts.direction) charts.direction.destroy();
  charts.direction = new Chart(document.getElementById("directionChart"), {
    type: "doughnut",
    data: {
      labels: ["Long", "Short"],
      datasets: [
        {
          data: [longs.length, shorts.length],
          backgroundColor: ["#10b981", "#f43f5e"],
          borderColor: "#121216",
          borderWidth: 3,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "68%",
      plugins: {
        legend: {
          position: "bottom",
          labels: { color: "#e4e4e7", boxWidth: 10, font: { size: 11 } },
        },
      },
    },
  });

  const longPnl = longs.reduce((a, t) => a + Number(t.pnl || 0), 0);
  const shortPnl = shorts.reduce((a, t) => a + Number(t.pnl || 0), 0);
  document.getElementById("directionStats").innerHTML = `
    <div class="bg-[#09090B] rounded-lg p-2.5 border border-zinc-800"><p class="text-[10px] text-zinc-400 uppercase">Long (${longs.length})</p><p class="text-xs font-bold ${longPnl >= 0 ? "text-emerald-400" : "text-rose-400"} mt-0.5">${fmtMoney(longPnl, true)}</p></div>
    <div class="bg-[#09090B] rounded-lg p-2.5 border border-zinc-800"><p class="text-[10px] text-zinc-400 uppercase">Short (${shorts.length})</p><p class="text-xs font-bold ${shortPnl >= 0 ? "text-emerald-400" : "text-rose-400"} mt-0.5">${fmtMoney(shortPnl, true)}</p></div>
  `;

  if (charts.tradePnl) charts.tradePnl.destroy();
  charts.tradePnl = new Chart(document.getElementById("tradePnlChart"), {
    type: "bar",
    data: {
      labels: trades.map((t, i) => `#${i + 1} ${t.pair}`),
      datasets: [
        {
          data: trades.map((t) => t.pnl),
          backgroundColor: trades.map((t) =>
            t.pnl >= 0 ? "#10b981" : "#f43f5e",
          ),
          borderRadius: 6,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { display: false }, ticks: { color: "#a1a1aa" } },
        y: {
          grid: { color: "#1f1f24" },
          ticks: { color: "#a1a1aa", callback: (v) => "$" + v },
        },
      },
    },
  });

  // --- Cumulative Waterfall Prop Firm Progress (within selected year) ---
  const p1Target = state.settings.phase1Target || 3000;
  const p2Target = state.settings.phase2Target || 4000;
  const fundedRef = state.settings.maxDrawdown || 4000;

  let cumulativePnl = 0;
  Object.entries(state.trades || {}).forEach(([key, monthTrades]) => {
    const parts = key.split("-");
    if (parts.length !== 2 || !Array.isArray(monthTrades)) return;
    const y = Number(parts[0]);
    const m = Number(parts[1]);
    if (y === state.selectedYear && m <= state.selectedMonth) {
      cumulativePnl += monthTrades.reduce(
        (sum, t) => sum + (parseFloat(t.pnl) || 0),
        0,
      );
    }
  });

  const p1Earned = Math.max(0, Math.min(cumulativePnl, p1Target));
  const p1Pct = (p1Earned / p1Target) * 100;
  const p1Passed = cumulativePnl >= p1Target;

  const p2Pool = Math.max(0, cumulativePnl - p1Target);
  const p2Earned = Math.min(p2Pool, p2Target);
  const p2Pct = (p2Earned / p2Target) * 100;
  const p2Passed = p1Passed && p2Pool >= p2Target;

  const fundedEarned = Math.max(0, cumulativePnl - (p1Target + p2Target));
  const fundedPct = (fundedEarned / fundedRef) * 100;
  const fundedBarW = Math.min(100, fundedPct);
  const fundedMult = fundedEarned / fundedRef;

  const propPanel = document.getElementById("propProgressPanel");
  propPanel.innerHTML = `
    <div>
      <div class="flex justify-between text-xs mb-1">
        <span class="text-zinc-300">Phase 1 Target (${fmtMoney(p1Target)})</span>
        <span class="${p1Passed ? "text-emerald-400" : "text-[#FFD700]"} font-bold">${p1Pct.toFixed(1)}%</span>
      </div>
      <div class="w-full h-2.5 bg-zinc-900 rounded-full overflow-hidden border border-zinc-800">
        <div class="h-full ${p1Passed ? "bg-emerald-500" : "bg-gradient-to-r from-[#B8860B] to-[#FFD700]"} transition-all duration-300" style="width:${p1Pct}%"></div>
      </div>
      ${
        p1Passed
          ? `<p class="text-[10px] text-emerald-400 font-bold uppercase tracking-wider mt-1">✓ PASSED</p>`
          : `<p class="text-[10px] text-zinc-500 mt-1">${fmtMoney(p1Earned)} / ${fmtMoney(p1Target)}</p>`
      }
    </div>

    <div class="${p1Passed ? "" : "opacity-50"}">
      <div class="flex justify-between text-xs mb-1">
        <span class="text-zinc-300">Phase 2 Target (${fmtMoney(p2Target)})</span>
        <span class="text-emerald-400 font-bold">${p2Pct.toFixed(1)}%</span>
      </div>
      <div class="w-full h-2.5 bg-zinc-900 rounded-full overflow-hidden border border-zinc-800">
        <div class="h-full bg-emerald-500 transition-all duration-300" style="width:${p2Pct}%"></div>
      </div>
      ${
        p2Passed
          ? `<p class="text-[10px] text-emerald-400 font-bold uppercase tracking-wider mt-1">✓ PASSED</p>`
          : p1Passed
            ? `<p class="text-[10px] text-zinc-400 mt-1">${fmtMoney(p2Earned)} / ${fmtMoney(p2Target)}</p>`
            : `<p class="text-[10px] text-zinc-500 mt-1">Locked — Pass Phase 1 first</p>`
      }
    </div>

    <div class="${p2Passed ? "" : "opacity-50"}">
      <div class="flex justify-between text-xs mb-1">
        <span class="text-zinc-300">Funded Stage (Ref: ${fmtMoney(fundedRef)})</span>
        <span class="text-[#FFD700] font-bold">${fundedPct.toFixed(1)}%</span>
      </div>
      <div class="w-full h-2.5 bg-zinc-900 rounded-full overflow-hidden border border-zinc-800">
        <div class="h-full bg-gradient-to-r from-[#FFD700] to-emerald-400 transition-all duration-300" style="width:${fundedBarW}%"></div>
      </div>
      ${
        p2Passed
          ? `<p class="text-[10px] text-[#FFD700] font-semibold mt-1">${fmtMoney(fundedEarned)} earned (${fundedMult.toFixed(2)}x actual capital)</p>`
          : `<p class="text-[10px] text-zinc-500 mt-1">Locked — Pass Phase 2 first</p>`
      }
    </div>

    <div class="grid grid-cols-2 gap-2 pt-2 border-t border-zinc-800/80 text-xs">
      <div class="bg-[#09090B] p-2.5 rounded-lg border border-zinc-800"><span class="text-zinc-400 block text-[10px]">Largest Win</span><span class="text-emerald-400 font-bold">${fmtMoney(s.largestWin)}</span></div>
      <div class="bg-[#09090B] p-2.5 rounded-lg border border-zinc-800"><span class="text-zinc-400 block text-[10px]">Largest Loss</span><span class="text-rose-400 font-bold">${fmtMoney(s.largestLoss)}</span></div>
      <div class="bg-[#09090B] p-2.5 rounded-lg border border-zinc-800"><span class="text-zinc-400 block text-[10px]">Max Drawdown Limit</span><span class="text-white font-bold">${fmtMoney(state.settings.maxDrawdown)}</span></div>
      <div class="bg-[#09090B] p-2.5 rounded-lg border border-zinc-800"><span class="text-zinc-400 block text-[10px]">Max Consec. Losses</span><span class="text-[#FFD700] font-bold">${s.maxConsecLoss}</span></div>
    </div>
  `;

  // --- GFT-Style Extra Insights, Monthly P&L Calendar & Grade Performance ---
  let extraEl = document.getElementById("gftExtrasSection");
  if (!extraEl && propPanel) {
    extraEl = document.createElement("div");
    extraEl.id = "gftExtrasSection";
    extraEl.className = "mt-6 space-y-6";
    const propCard = propPanel.closest(".grid") || propPanel.parentElement;
    if (propCard && propCard.parentElement) {
      propCard.parentElement.insertBefore(extraEl, propCard.nextSibling);
    }
  }

  if (extraEl) {
    const monthEntries = [];
    for (let mIdx = 0; mIdx < 12; mIdx++) {
      const mTrades = getMonthTrades(state.selectedYear, mIdx);
      if (mTrades.length > 0) {
        const pnl = mTrades.reduce(
          (sum, t) => sum + (parseFloat(t.pnl) || 0),
          0,
        );
        monthEntries.push({ month: mIdx, pnl, count: mTrades.length });
      }
    }
    const bestMonth = monthEntries.length
      ? monthEntries.reduce((a, b) => (b.pnl > a.pnl ? b : a))
      : null;
    const worstMonth = monthEntries.length
      ? monthEntries.reduce((a, b) => (b.pnl < a.pnl ? b : a))
      : null;

    let maxWinStreak = 0,
      maxLossStreak = 0,
      curWin = 0,
      curLoss = 0;
    trades.forEach((t) => {
      const p = parseFloat(t.pnl) || 0;
      if (p > 0) {
        curWin++;
        curLoss = 0;
        maxWinStreak = Math.max(maxWinStreak, curWin);
      } else if (p < 0) {
        curLoss++;
        curWin = 0;
        maxLossStreak = Math.max(maxLossStreak, curLoss);
      }
    });

    const byDay = {};
    trades.forEach((t) => {
      const d = parseTradeDay(t.date);
      if (!d || d < 1 || d > 31) return;
      if (!byDay[d]) byDay[d] = { pnl: 0, count: 0 };
      byDay[d].pnl += parseFloat(t.pnl) || 0;
      byDay[d].count += 1;
    });
    const tradingDays = Object.keys(byDay).length;
    const winDays = Object.values(byDay).filter((d) => d.pnl > 0).length;
    const dayWinRate = tradingDays
      ? ((winDays / tradingDays) * 100).toFixed(1)
      : "0.0";

    const firstDayOfWeek =
      (new Date(state.selectedYear, state.selectedMonth, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(
      state.selectedYear,
      state.selectedMonth + 1,
      0,
    ).getDate();
    let calCells = "";
    for (let i = 0; i < firstDayOfWeek; i++) {
      calCells += `<div class="h-16 rounded-lg bg-[#09090B]/40 border border-zinc-900"></div>`;
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const info = byDay[d];
      const boxCls = !info
        ? "bg-[#09090B] border-zinc-800/80 text-zinc-500"
        : info.pnl > 0
          ? "bg-emerald-950/50 border-emerald-500/40 text-emerald-400"
          : info.pnl < 0
            ? "bg-rose-950/50 border-rose-500/40 text-rose-400"
            : "bg-zinc-900 border-zinc-700 text-zinc-300";
      calCells += `
        <div class="h-16 p-1.5 rounded-lg border ${boxCls} flex flex-col justify-between">
          <span class="text-[10px] opacity-75">${String(d).padStart(2, "0")}</span>
          ${info ? `<div class="text-right leading-tight"><div class="text-[11px] font-bold">${fmtMoney(info.pnl, true)}</div><div class="text-[9px] text-zinc-400">${info.count} trade${info.count > 1 ? "s" : ""}</div></div>` : ""}
        </div>`;
    }

    const mGradeStats = computeGradeStats(trades);

    extraEl.innerHTML = `
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div class="bg-[#121216] border border-zinc-800/80 rounded-xl p-4">
          <span class="text-[11px] text-zinc-400 uppercase tracking-wider">Best Month (${state.selectedYear})</span>
          <div class="text-lg font-bold text-emerald-400 mt-1">${bestMonth ? fmtMoney(bestMonth.pnl, true) : "$0.00"}</div>
          <div class="text-[11px] text-zinc-500 mt-0.5">${bestMonth ? `${FULL_MONTHS[bestMonth.month]} • ${bestMonth.count} trades` : "No trades yet"}</div>
        </div>
        <div class="bg-[#121216] border border-zinc-800/80 rounded-xl p-4">
          <span class="text-[11px] text-zinc-400 uppercase tracking-wider">Worst Month (${state.selectedYear})</span>
          <div class="text-lg font-bold text-rose-400 mt-1">${worstMonth ? fmtMoney(worstMonth.pnl, true) : "$0.00"}</div>
          <div class="text-[11px] text-zinc-500 mt-0.5">${worstMonth ? `${FULL_MONTHS[worstMonth.month]} • ${worstMonth.count} trades` : "No trades yet"}</div>
        </div>
        <div class="bg-[#121216] border border-zinc-800/80 rounded-xl p-4">
          <span class="text-[11px] text-zinc-400 uppercase tracking-wider">Max Win / Loss Streak</span>
          <div class="text-lg font-bold mt-1"><span class="text-emerald-400">${maxWinStreak}W</span> <span class="text-zinc-600">/</span> <span class="text-rose-400">${maxLossStreak}L</span></div>
          <div class="text-[11px] text-zinc-500 mt-0.5">${FULL_MONTHS[state.selectedMonth]} consecutive trades</div>
        </div>
        <div class="bg-[#121216] border border-zinc-800/80 rounded-xl p-4">
          <span class="text-[11px] text-zinc-400 uppercase tracking-wider">Profitable Days</span>
          <div class="text-lg font-bold text-[#FFD700] mt-1">${dayWinRate}%</div>
          <div class="text-[11px] text-zinc-500 mt-0.5">${winDays} win day${winDays === 1 ? "" : "s"} of ${tradingDays} trading day${tradingDays === 1 ? "" : "s"}</div>
        </div>
      </div>

      <div class="bg-[#121216] border border-zinc-800/80 rounded-xl p-4">
        <div class="flex items-center justify-between mb-3">
          <div>
            <h3 class="text-sm font-bold text-white">${FULL_MONTHS[state.selectedMonth]} ${state.selectedYear} Trading Calendar</h3>
            <p class="text-[11px] text-zinc-400">Daily P&L and execution count</p>
          </div>
          <span class="text-[11px] px-2.5 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-300">${tradingDays} Trading Days</span>
        </div>
        <div class="grid grid-cols-7 gap-1.5 text-center text-[10px] text-zinc-500 uppercase mb-1.5">
          <div>Mon</div><div>Tue</div><div>Wed</div><div>Thu</div><div>Fri</div><div>Sat</div><div>Sun</div>
        </div>
        <div class="grid grid-cols-7 gap-1.5">${calCells}</div>
      </div>

      <div class="bg-[#121216] border border-zinc-800/80 rounded-2xl p-5">
        <div class="flex items-center justify-between mb-4">
          <div>
            <h3 class="text-sm font-bold text-white">${FULL_MONTHS[state.selectedMonth]} ${state.selectedYear} Setup Grade Performance</h3>
            <p class="text-[11px] text-zinc-400">Trade distribution, cumulative P&L, and win rate across A+, A, B & C</p>
          </div>
          <span class="text-[11px] px-2.5 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-300">${trades.length} Total Trades</span>
        </div>
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
          <div class="h-44"><canvas id="monthlyGradeCountChart"></canvas></div>
          <div class="h-44"><canvas id="monthlyGradePnlChart"></canvas></div>
        </div>
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          ${mGradeStats
            .map(
              (g) => `
            <div class="bg-[#09090B] border border-zinc-800 rounded-xl p-3">
              <div class="flex items-center justify-between mb-1">
                <span class="px-2 py-0.5 rounded bg-[#FFD700]/15 text-[#FFD700] font-bold">${g.grade}</span>
                <span class="text-zinc-400">${g.count} trade${g.count === 1 ? "" : "s"}</span>
              </div>
              <div class="text-base font-display ${g.pnl > 0 ? "text-emerald-400" : g.pnl < 0 ? "text-rose-400" : "text-zinc-500"}">${fmtMoney(g.pnl, true)}</div>
              <div class="text-[10px] text-zinc-500 mt-0.5">Win rate: <strong class="text-zinc-200">${g.wr.toFixed(1)}%</strong> (${g.wins}W / ${g.losses}L)</div>
            </div>
          `,
            )
            .join("")}
        </div>
      </div>
    `;

    if (charts.monthlyGradeCount) charts.monthlyGradeCount.destroy();
    charts.monthlyGradeCount = new Chart(
      document.getElementById("monthlyGradeCountChart"),
      {
        type: "bar",
        data: {
          labels: mGradeStats.map((g) => g.grade),
          datasets: [
            {
              label: "Trades Taken",
              data: mGradeStats.map((g) => g.count),
              backgroundColor: ["#FFD700", "#10b981", "#3b82f6", "#f43f5e"],
              borderRadius: 6,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            title: {
              display: true,
              text: "Trades Taken by Grade",
              color: "#a1a1aa",
              font: { size: 11 },
            },
          },
          scales: {
            x: { grid: { display: false }, ticks: { color: "#e4e4e7" } },
            y: {
              beginAtZero: true,
              grid: { color: "#1f1f24" },
              ticks: { color: "#a1a1aa", stepSize: 1 },
            },
          },
        },
      },
    );

    if (charts.monthlyGradePnl) charts.monthlyGradePnl.destroy();
    charts.monthlyGradePnl = new Chart(
      document.getElementById("monthlyGradePnlChart"),
      {
        type: "bar",
        data: {
          labels: mGradeStats.map((g) => g.grade),
          datasets: [
            {
              label: "Net P&L ($)",
              data: mGradeStats.map((g) => g.pnl),
              backgroundColor: mGradeStats.map((g) =>
                g.pnl >= 0 ? "#10b981" : "#f43f5e",
              ),
              borderRadius: 6,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            title: {
              display: true,
              text: "Cumulative P&L by Grade ($)",
              color: "#a1a1aa",
              font: { size: 11 },
            },
          },
          scales: {
            x: { grid: { display: false }, ticks: { color: "#e4e4e7" } },
            y: {
              grid: { color: "#1f1f24" },
              ticks: { color: "#a1a1aa", callback: (v) => "$" + v },
            },
          },
        },
      },
    );
  }

  const groupBy = (key) => {
    const map = {};
    trades.forEach((t) => {
      const k = t[key] || "Other";
      if (!map[k]) map[k] = { count: 0, wins: 0, pnl: 0 };
      map[k].count++;
      if (t.pnl > 0) map[k].wins++;
      map[k].pnl += Number(t.pnl || 0);
    });
    return Object.entries(map);
  };

  document.getElementById("setupBreakdownBody").innerHTML =
    groupBy("setup")
      .map(
        ([k, v]) =>
          `<tr><td class="py-2 text-zinc-200">${k}</td><td class="py-2 text-right text-zinc-400">${v.count}</td><td class="py-2 text-right text-zinc-300">${((v.wins / v.count) * 100).toFixed(0)}%</td><td class="py-2 text-right font-semibold ${v.pnl >= 0 ? "text-emerald-400" : "text-rose-400"}">${fmtMoney(v.pnl, true)}</td></tr>`,
      )
      .join("") ||
    `<tr><td colspan="4" class="py-4 text-center text-zinc-500">No trades yet</td></tr>`;
  document.getElementById("marketBreakdownBody").innerHTML =
    groupBy("market")
      .map(
        ([k, v]) =>
          `<tr><td class="py-2 text-zinc-200">${k}</td><td class="py-2 text-right text-zinc-400">${v.count}</td><td class="py-2 text-right text-zinc-300">${((v.wins / v.count) * 100).toFixed(0)}%</td><td class="py-2 text-right font-semibold ${v.pnl >= 0 ? "text-emerald-400" : "text-rose-400"}">${fmtMoney(v.pnl, true)}</td></tr>`,
      )
      .join("") ||
    `<tr><td colspan="4" class="py-4 text-center text-zinc-500">No trades yet</td></tr>`;
  document.getElementById("mistakeBreakdownBody").innerHTML =
    groupBy("mistake")
      .map(
        ([k, v]) =>
          `<tr><td class="py-2 text-zinc-200">${k}</td><td class="py-2 text-right text-zinc-400">${v.count}</td><td class="py-2 text-right font-semibold ${v.pnl >= 0 ? "text-emerald-400" : "text-rose-400"}">${fmtMoney(v.pnl, true)}</td></tr>`,
      )
      .join("") ||
    `<tr><td colspan="3" class="py-4 text-center text-zinc-500">No trades yet</td></tr>`;
}

function renderJournal() {
  const trades = getMonthTrades();
  const q = document.getElementById("searchTradesInput").value.toLowerCase();
  const dir = document.getElementById("filterDirection").value;
  const res = document.getElementById("filterResult").value;
  const filtered = trades.filter((t) => {
    if (dir !== "ALL" && t.direction !== dir) return false;
    if (res === "WIN" && t.pnl <= 0) return false;
    if (res === "LOSS" && t.pnl >= 0) return false;
    if (
      q &&
      !`${t.pair} ${t.setup} ${t.mistake} ${t.reason} ${t.lesson}`
        .toLowerCase()
        .includes(q)
    )
      return false;
    return true;
  });

  const tbody = document.getElementById("tradesTableBody");
  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="12" class="px-4 py-10 text-center text-zinc-500">No trades found for ${FULL_MONTHS[state.selectedMonth]} ${state.selectedYear}. Click "Add Trade" to log one!</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map(
      (t, i) => `
    <tr class="hover:bg-zinc-900/60 transition cursor-pointer" data-open-trade="${t.id}">
      <td class="px-4 py-3 text-zinc-500">${i + 1}</td>
      <td class="px-4 py-3 text-zinc-200 font-medium">${t.date}</td>
      <td class="px-4 py-3"><span class="px-2 py-0.5 rounded text-[10px] font-bold ${t.direction === "LONG" ? "bg-emerald-500/15 text-emerald-400" : "bg-rose-500/15 text-rose-400"}">${t.direction}</span></td>
      <td class="px-4 py-3 font-bold text-white">${t.pair}</td>
      <td class="px-4 py-3 text-zinc-300">${fmtMoney(t.risk)}</td>
      <td class="px-4 py-3 text-zinc-300">${t.lot}</td>
      <td class="px-4 py-3"><span class="px-1.5 py-0.5 rounded bg-[#FFD700]/15 text-[#FFD700] font-bold">${normalizeGrade(t.quality)}</span></td>
      <td class="px-4 py-3 font-bold ${t.pnl >= 0 ? "text-emerald-400" : "text-rose-400"}">${fmtMoney(t.pnl, true)}</td>
      <td class="px-4 py-3 font-semibold ${t.actualR >= 0 ? "text-emerald-400" : "text-rose-400"}">${Number(t.actualR).toFixed(2)}R</td>
      <td class="px-4 py-3 text-zinc-300">${t.setup}</td>
      <td class="px-4 py-3 text-zinc-400">${t.mistake}</td>
      <td class="px-4 py-3 text-right whitespace-nowrap" onclick="event.stopPropagation()">
        <button data-edit-trade="${t.id}" class="p-1.5 text-zinc-400 hover:text-[#FFD700]" title="Edit"><i data-lucide="pencil" class="w-3.5 h-3.5"></i></button>
        <button data-del-trade="${t.id}" class="p-1.5 text-zinc-400 hover:text-rose-400" title="Delete"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
      </td>
    </tr>
  `,
    )
    .join("");

  tbody
    .querySelectorAll("[data-open-trade]")
    .forEach((row) =>
      row.addEventListener("click", () => openDrawer(row.dataset.openTrade)),
    );
  tbody
    .querySelectorAll("[data-edit-trade]")
    .forEach((btn) =>
      btn.addEventListener("click", () =>
        openTradeModal(btn.dataset.editTrade),
      ),
    );
  tbody
    .querySelectorAll("[data-del-trade]")
    .forEach((btn) =>
      btn.addEventListener("click", () => deleteTrade(btn.dataset.delTrade)),
    );
  lucide.createIcons();
}

function renderYearly() {
  document.getElementById("yearlyTitleYear").textContent = state.selectedYear;
  const allTrades = MONTHS.flatMap((_, idx) =>
    getMonthTrades(state.selectedYear, idx),
  );
  const ys = computeStats(allTrades);
  document.getElementById("yearlyKpis").innerHTML = [
    {
      label: "Annual Net P&L",
      value: fmtMoney(ys.totalPnl, true),
      color: ys.totalPnl >= 0 ? "text-emerald-400" : "text-rose-400",
    },
    { label: "Total Trades", value: ys.totalTrades, color: "text-white" },
    {
      label: "Annual Win Rate",
      value: `${ys.winRate.toFixed(1)}%`,
      color: "text-[#FFD700]",
    },
    {
      label: "Profit Factor",
      value: ys.profitFactor === Infinity ? "∞" : ys.profitFactor.toFixed(2),
      color: "text-white",
    },
  ]
    .map(
      (k) =>
        `<div class="bg-[#121216] border border-zinc-800/80 rounded-2xl p-5"><p class="text-[11px] uppercase tracking-wider text-zinc-400">${k.label}</p><p class="text-2xl font-display ${k.color} mt-1">${k.value}</p></div>`,
    )
    .join("");

  const monthlyPnls = MONTHS.map(
    (_, idx) => computeStats(getMonthTrades(state.selectedYear, idx)).totalPnl,
  );
  if (charts.yearly) charts.yearly.destroy();
  charts.yearly = new Chart(document.getElementById("yearlyBarChart"), {
    type: "bar",
    data: {
      labels: MONTHS,
      datasets: [
        {
          data: monthlyPnls,
          backgroundColor: monthlyPnls.map((v) =>
            v > 0 ? "#FFD700" : v < 0 ? "#f43f5e" : "#27272a",
          ),
          borderRadius: 6,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { display: false }, ticks: { color: "#a1a1aa" } },
        y: {
          grid: { color: "#1f1f24" },
          ticks: { color: "#a1a1aa", callback: (v) => "$" + v },
        },
      },
    },
  });

  document.getElementById("yearlyMonthsGrid").innerHTML = FULL_MONTHS.map(
    (name, idx) => {
      const ms = computeStats(getMonthTrades(state.selectedYear, idx));
      return `<button data-jump-month="${idx}" class="text-left bg-[#121216] border border-zinc-800/80 hover:border-[#FFD700] rounded-2xl p-4 transition group"><div class="flex items-center justify-between mb-2"><span class="font-semibold text-white group-hover:text-[#FFD700] transition">${name}</span><span class="text-[10px] px-2 py-0.5 rounded bg-zinc-900 text-zinc-400">${ms.totalTrades} trades</span></div><p class="text-lg font-display ${ms.totalPnl > 0 ? "text-emerald-400" : ms.totalPnl < 0 ? "text-rose-400" : "text-zinc-500"}">${fmtMoney(ms.totalPnl, true)}</p><p class="text-[11px] text-zinc-500 mt-1">Win rate: ${ms.winRate.toFixed(1)}%</p></button>`;
    },
  ).join("");

  document.querySelectorAll("[data-jump-month]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.selectedMonth = Number(btn.dataset.jumpMonth);
      saveState();
      renderAll();
      switchView("dashboard");
    });
  });

  // --- Advanced Yearly Insights & Visual Charts ---
  let yrExtra = document.getElementById("yearlyExtrasSection");
  if (!yrExtra) {
    yrExtra = document.createElement("div");
    yrExtra.id = "yearlyExtrasSection";
    yrExtra.className = "mt-6 space-y-6";
    const gridEl = document.getElementById("yearlyMonthsGrid");
    if (gridEl && gridEl.parentElement) {
      gridEl.parentElement.insertBefore(yrExtra, gridEl.nextSibling);
    }
  }

  if (yrExtra) {
    const bestTrade = allTrades.length
      ? allTrades.reduce((a, b) => (Number(b.pnl) > Number(a.pnl) ? b : a))
      : null;
    const worstTrade = allTrades.length
      ? allTrades.reduce((a, b) => (Number(b.pnl) < Number(a.pnl) ? b : a))
      : null;

    const activeMonths = MONTHS.map((name, idx) => ({
      name: FULL_MONTHS[idx],
      ...computeStats(getMonthTrades(state.selectedYear, idx)),
    })).filter((m) => m.totalTrades > 0);

    const bestMonth = activeMonths.length
      ? activeMonths.reduce((a, b) => (b.totalPnl > a.totalPnl ? b : a))
      : null;
    const worstMonth = activeMonths.length
      ? activeMonths.reduce((a, b) => (b.totalPnl < a.totalPnl ? b : a))
      : null;

    // Monthly Trade Count & Overtrading Stats (6 trades/month cap)
    const MONTHLY_TRADE_CAP = 6;
    const monthlyCounts = MONTHS.map(
      (_, idx) => getMonthTrades(state.selectedYear, idx).length,
    );
    const overtradedMonths = activeMonths.filter(
      (m) => m.totalTrades > MONTHLY_TRADE_CAP,
    ).length;
    const avgTradesPerActiveMonth = activeMonths.length
      ? (allTrades.length / activeMonths.length).toFixed(1)
      : "0.0";
    const tradeStatusLabel =
      activeMonths.length === 0
        ? "No Data"
        : overtradedMonths > 0
          ? `${overtradedMonths} Overtraded Mo.`
          : "Within 6/mo Rule";
    const tradeStatusCls =
      overtradedMonths > 0
        ? "bg-rose-500/15 text-rose-400 border-rose-500/30"
        : "bg-emerald-500/15 text-emerald-400 border-emerald-500/30";

    // Annual Long vs Short Stats
    const yrLongs = allTrades.filter((t) => t.direction === "LONG");
    const yrShorts = allTrades.filter((t) => t.direction === "SHORT");
    const yrLongPnl = yrLongs.reduce((a, t) => a + Number(t.pnl || 0), 0);
    const yrShortPnl = yrShorts.reduce((a, t) => a + Number(t.pnl || 0), 0);
    const yrLongWins = yrLongs.filter((t) => Number(t.pnl) > 0).length;
    const yrShortWins = yrShorts.filter((t) => Number(t.pnl) > 0).length;
    const yrLongWR = yrLongs.length ? (yrLongWins / yrLongs.length) * 100 : 0;
    const yrShortWR = yrShorts.length
      ? (yrShortWins / yrShorts.length) * 100
      : 0;

    let biasVerdict = "Even / No trades yet";
    let biasVerdictCls = "text-zinc-400";
    if (allTrades.length > 0 && yrLongPnl > yrShortPnl) {
      biasVerdict = "Longs performed better this year";
      biasVerdictCls = "text-emerald-400";
    } else if (allTrades.length > 0 && yrShortPnl > yrLongPnl) {
      biasVerdict = "Shorts performed better this year";
      biasVerdictCls = "text-rose-400";
    }

    const yGradeStats = computeGradeStats(allTrades);

    yrExtra.innerHTML = `
      <div class="pt-4 border-t border-zinc-800/80 space-y-6">
        <!-- Row 1: Equity Curve & Setup P&L -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div class="bg-[#121216] border border-zinc-800/80 rounded-2xl p-5">
            <h3 class="text-sm font-bold text-white mb-1">${state.selectedYear} Cumulative Equity Curve</h3>
            <p class="text-[11px] text-zinc-400 mb-3">Running P&L across every trade logged this year</p>
            <div class="h-56"><canvas id="yearlyEquityChart"></canvas></div>
          </div>
          <div class="bg-[#121216] border border-zinc-800/80 rounded-2xl p-5">
            <h3 class="text-sm font-bold text-white mb-1">Annual P&L by Setup</h3>
            <p class="text-[11px] text-zinc-400 mb-3">Which setups are driving your yearly edge</p>
            <div class="h-56"><canvas id="yearlySetupChart"></canvas></div>
          </div>
        </div>

        <!-- Row 2: Monthly Trade Count & Long vs Short -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div class="bg-[#121216] border border-zinc-800/80 rounded-2xl p-5">
            <div class="flex items-start justify-between gap-2 mb-3">
              <div>
                <h3 class="text-sm font-bold text-white">Monthly Trade Frequency</h3>
                <p class="text-[11px] text-zinc-400">Trades taken per month vs. your ${MONTHLY_TRADE_CAP}-trade cap</p>
              </div>
              <span class="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border ${tradeStatusCls} whitespace-nowrap">${tradeStatusLabel}</span>
            </div>
            <div class="h-48"><canvas id="yearlyCountChart"></canvas></div>
            <div class="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-zinc-800/80 text-center text-xs">
              <div class="bg-[#09090B] rounded-lg p-2 border border-zinc-800">
                <p class="text-[10px] text-zinc-500 uppercase">Avg / Month</p>
                <p class="font-bold text-white mt-0.5">${avgTradesPerActiveMonth}</p>
              </div>
              <div class="bg-[#09090B] rounded-lg p-2 border border-zinc-800">
                <p class="text-[10px] text-zinc-500 uppercase">Active Months</p>
                <p class="font-bold text-[#FFD700] mt-0.5">${activeMonths.length} / 12</p>
              </div>
              <div class="bg-[#09090B] rounded-lg p-2 border border-zinc-800">
                <p class="text-[10px] text-zinc-500 uppercase">Overtraded Mo.</p>
                <p class="font-bold ${overtradedMonths > 0 ? "text-rose-400" : "text-emerald-400"} mt-0.5">${overtradedMonths}</p>
              </div>
            </div>
          </div>

          <div class="bg-[#121216] border border-zinc-800/80 rounded-2xl p-5 flex flex-col">
            <div class="flex items-start justify-between gap-2 mb-3">
              <div>
                <h3 class="text-sm font-bold text-white">Annual Long vs. Short Breakdown</h3>
                <p class="text-[11px] text-zinc-400">Direction count, net gain, and overall win rate</p>
              </div>
              <span class="text-[11px] font-semibold ${biasVerdictCls}">${biasVerdict}</span>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center flex-1">
              <div class="h-44"><canvas id="yearlyDirectionChart"></canvas></div>
              <div class="space-y-2.5 text-xs">
                <div class="bg-[#09090B] p-3 rounded-xl border border-zinc-800">
                  <div class="flex justify-between items-center mb-1">
                    <span class="font-bold text-emerald-400 uppercase tracking-wider text-[10px]">Longs (${yrLongs.length})</span>
                    <span class="text-zinc-400">WR: <strong class="text-white">${yrLongWR.toFixed(1)}%</strong></span>
                  </div>
                  <div class="text-base font-display ${yrLongPnl >= 0 ? "text-emerald-400" : "text-rose-400"}">${fmtMoney(yrLongPnl, true)}</div>
                  <div class="text-[10px] text-zinc-500 mt-0.5">${yrLongWins}W / ${yrLongs.length - yrLongWins}L</div>
                </div>
                <div class="bg-[#09090B] p-3 rounded-xl border border-zinc-800">
                  <div class="flex justify-between items-center mb-1">
                    <span class="font-bold text-rose-400 uppercase tracking-wider text-[10px]">Shorts (${yrShorts.length})</span>
                    <span class="text-zinc-400">WR: <strong class="text-white">${yrShortWR.toFixed(1)}%</strong></span>
                  </div>
                  <div class="text-base font-display ${yrShortPnl >= 0 ? "text-emerald-400" : "text-rose-400"}">${fmtMoney(yrShortPnl, true)}</div>
                  <div class="text-[10px] text-zinc-500 mt-0.5">${yrShortWins}W / ${yrShorts.length - yrShortWins}L</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Row 3: Annual Setup Grade Performance (A+, A, B, C) -->
        <div class="bg-[#121216] border border-zinc-800/80 rounded-2xl p-5">
          <div class="flex items-center justify-between mb-4">
            <div>
              <h3 class="text-sm font-bold text-white">${state.selectedYear} Annual Setup Grade Performance</h3>
              <p class="text-[11px] text-zinc-400">Overall A+, A, B & C distribution, net P&L, and win rates for the year</p>
            </div>
            <span class="text-[11px] px-2.5 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-300">${allTrades.length} Total Trades</span>
          </div>
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
            <div class="h-44"><canvas id="yearlyGradeCountChart"></canvas></div>
            <div class="h-44"><canvas id="yearlyGradePnlChart"></canvas></div>
          </div>
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            ${yGradeStats
              .map(
                (g) => `
              <div class="bg-[#09090B] border border-zinc-800 rounded-xl p-3">
                <div class="flex items-center justify-between mb-1">
                  <span class="px-2 py-0.5 rounded bg-[#FFD700]/15 text-[#FFD700] font-bold">${g.grade}</span>
                  <span class="text-zinc-400">${g.count} trade${g.count === 1 ? "" : "s"}</span>
                </div>
                <div class="text-base font-display ${g.pnl > 0 ? "text-emerald-400" : g.pnl < 0 ? "text-rose-400" : "text-zinc-500"}">${fmtMoney(g.pnl, true)}</div>
                <div class="text-[10px] text-zinc-500 mt-0.5">Win rate: <strong class="text-zinc-200">${g.wr.toFixed(1)}%</strong> (${g.wins}W / ${g.losses}L)</div>
              </div>
            `,
              )
              .join("")}
          </div>
        </div>

        <!-- Row 4: Distinct Highlight Cards (below charts) -->
        <div>
          <p class="text-[11px] uppercase tracking-widest text-zinc-500 font-semibold mb-3">${state.selectedYear} Annual Highlights</p>
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div class="bg-[#0d0d11] border border-emerald-500/25 rounded-2xl p-4">
              <span class="text-[10px] text-zinc-400 uppercase tracking-wider">Best Trade</span>
              <div class="text-lg font-display text-emerald-400 mt-1">${bestTrade ? fmtMoney(bestTrade.pnl, true) : "$0.00"}</div>
              <div class="text-[11px] text-zinc-500 mt-0.5">${bestTrade ? `${bestTrade.pair} ${bestTrade.direction} • ${Number(bestTrade.actualR).toFixed(2)}R` : "No trades yet"}</div>
            </div>
            <div class="bg-[#0d0d11] border border-rose-500/25 rounded-2xl p-4">
              <span class="text-[10px] text-zinc-400 uppercase tracking-wider">Worst Trade</span>
              <div class="text-lg font-display text-rose-400 mt-1">${worstTrade ? fmtMoney(worstTrade.pnl, true) : "$0.00"}</div>
              <div class="text-[11px] text-zinc-500 mt-0.5">${worstTrade ? `${worstTrade.pair} ${worstTrade.direction} • ${Number(worstTrade.actualR).toFixed(2)}R` : "No trades yet"}</div>
            </div>
            <div class="bg-[#0d0d11] border border-[#FFD700]/25 rounded-2xl p-4">
              <span class="text-[10px] text-zinc-400 uppercase tracking-wider">Best Month</span>
              <div class="text-lg font-display text-emerald-400 mt-1">${bestMonth ? fmtMoney(bestMonth.totalPnl, true) : "$0.00"}</div>
              <div class="text-[11px] text-zinc-500 mt-0.5">${bestMonth ? `${bestMonth.name} • ${bestMonth.totalTrades} trade${bestMonth.totalTrades > 1 ? "s" : ""}` : "No trades yet"}</div>
            </div>
            <div class="bg-[#0d0d11] border border-zinc-800 rounded-2xl p-4">
              <span class="text-[10px] text-zinc-400 uppercase tracking-wider">Worst Month</span>
              <div class="text-lg font-display text-rose-400 mt-1">${worstMonth ? fmtMoney(worstMonth.totalPnl, true) : "$0.00"}</div>
              <div class="text-[11px] text-zinc-500 mt-0.5">${worstMonth ? `${worstMonth.name} • ${worstMonth.totalTrades} trade${worstMonth.totalTrades > 1 ? "s" : ""}` : "No trades yet"}</div>
            </div>
          </div>
        </div>
      </div>
    `;

    // 1. Annual Cumulative Equity Curve
    let runYr = 0;
    const yrEqLabels = ["Start", ...allTrades.map((t, i) => `#${i + 1}`)];
    const yrEqData = [
      0,
      ...allTrades.map((t) => (runYr += Number(t.pnl || 0))),
    ];
    if (charts.yearlyEquity) charts.yearlyEquity.destroy();
    const yEqCtx = document
      .getElementById("yearlyEquityChart")
      .getContext("2d");
    const yGrad = yEqCtx.createLinearGradient(0, 0, 0, 220);
    yGrad.addColorStop(0, "rgba(255, 215, 0, 0.30)");
    yGrad.addColorStop(1, "rgba(255, 215, 0, 0.0)");
    charts.yearlyEquity = new Chart(yEqCtx, {
      type: "line",
      data: {
        labels: yrEqLabels,
        datasets: [
          {
            data: yrEqData,
            borderColor: "#FFD700",
            backgroundColor: yGrad,
            borderWidth: 2.5,
            fill: true,
            tension: 0.35,
            pointRadius: 3,
            pointBackgroundColor: "#09090B",
            pointBorderColor: "#FFD700",
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: {
            grid: { color: "#1f1f24" },
            ticks: { color: "#a1a1aa", font: { size: 10 } },
          },
          y: {
            grid: { color: "#1f1f24" },
            ticks: { color: "#a1a1aa", callback: (v) => "$" + v },
          },
        },
      },
    });

    // 2. Annual P&L by Setup Chart
    const setupMap = {};
    allTrades.forEach((t) => {
      const k = t.setup || "Other";
      setupMap[k] = (setupMap[k] || 0) + Number(t.pnl || 0);
    });
    const setupLabels = Object.keys(setupMap);
    const setupVals = Object.values(setupMap);
    if (charts.yearlySetup) charts.yearlySetup.destroy();
    charts.yearlySetup = new Chart(
      document.getElementById("yearlySetupChart"),
      {
        type: "bar",
        data: {
          labels: setupLabels.length ? setupLabels : ["No data"],
          datasets: [
            {
              data: setupVals.length ? setupVals : [0],
              backgroundColor: setupVals.map((v) =>
                v >= 0 ? "#10b981" : "#f43f5e",
              ),
              borderRadius: 6,
            },
          ],
        },
        options: {
          indexAxis: "y",
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: {
              grid: { color: "#1f1f24" },
              ticks: { color: "#a1a1aa", callback: (v) => "$" + v },
            },
            y: {
              grid: { display: false },
              ticks: { color: "#e4e4e7", font: { size: 11 } },
            },
          },
        },
      },
    );

    // 3. Monthly Trade Frequency Bar Chart (with 6/mo rule cap line)
    if (charts.yearlyCount) charts.yearlyCount.destroy();
    charts.yearlyCount = new Chart(
      document.getElementById("yearlyCountChart"),
      {
        type: "bar",
        data: {
          labels: MONTHS,
          datasets: [
            {
              label: "Trades Taken",
              data: monthlyCounts,
              backgroundColor: monthlyCounts.map((c) =>
                c === 0
                  ? "#27272a"
                  : c > MONTHLY_TRADE_CAP
                    ? "#f43f5e"
                    : "#FFD700",
              ),
              borderRadius: 5,
            },
            {
              label: `${MONTHLY_TRADE_CAP}/mo Limit`,
              data: MONTHS.map(() => MONTHLY_TRADE_CAP),
              type: "line",
              borderColor: "rgba(244, 63, 94, 0.7)",
              borderDash: [5, 5],
              borderWidth: 1.5,
              pointRadius: 0,
              fill: false,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              display: true,
              position: "bottom",
              labels: { color: "#a1a1aa", boxWidth: 10, font: { size: 10 } },
            },
          },
          scales: {
            x: { grid: { display: false }, ticks: { color: "#a1a1aa" } },
            y: {
              beginAtZero: true,
              suggestedMax: Math.max(MONTHLY_TRADE_CAP + 2, ...monthlyCounts),
              grid: { color: "#1f1f24" },
              ticks: { color: "#a1a1aa", stepSize: 2 },
            },
          },
        },
      },
    );

    // 4. Annual Long vs Short Doughnut Chart
    if (charts.yearlyDirection) charts.yearlyDirection.destroy();
    charts.yearlyDirection = new Chart(
      document.getElementById("yearlyDirectionChart"),
      {
        type: "doughnut",
        data: {
          labels: ["Long", "Short"],
          datasets: [
            {
              data: [yrLongs.length, yrShorts.length],
              backgroundColor: ["#10b981", "#f43f5e"],
              borderColor: "#121216",
              borderWidth: 3,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: "66%",
          plugins: {
            legend: {
              position: "bottom",
              labels: { color: "#e4e4e7", boxWidth: 10, font: { size: 11 } },
            },
          },
        },
      },
    );

    // 5. Annual Grade Count Chart
    if (charts.yearlyGradeCount) charts.yearlyGradeCount.destroy();
    charts.yearlyGradeCount = new Chart(
      document.getElementById("yearlyGradeCountChart"),
      {
        type: "bar",
        data: {
          labels: yGradeStats.map((g) => g.grade),
          datasets: [
            {
              data: yGradeStats.map((g) => g.count),
              backgroundColor: ["#FFD700", "#10b981", "#3b82f6", "#f43f5e"],
              borderRadius: 6,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            title: {
              display: true,
              text: "Annual Trades Taken by Grade",
              color: "#a1a1aa",
              font: { size: 11 },
            },
          },
          scales: {
            x: { grid: { display: false }, ticks: { color: "#e4e4e7" } },
            y: {
              beginAtZero: true,
              grid: { color: "#1f1f24" },
              ticks: { color: "#a1a1aa", stepSize: 1 },
            },
          },
        },
      },
    );

    // 6. Annual Grade P&L Chart
    if (charts.yearlyGradePnl) charts.yearlyGradePnl.destroy();
    charts.yearlyGradePnl = new Chart(
      document.getElementById("yearlyGradePnlChart"),
      {
        type: "bar",
        data: {
          labels: yGradeStats.map((g) => g.grade),
          datasets: [
            {
              data: yGradeStats.map((g) => g.pnl),
              backgroundColor: yGradeStats.map((g) =>
                g.pnl >= 0 ? "#10b981" : "#f43f5e",
              ),
              borderRadius: 6,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            title: {
              display: true,
              text: "Annual P&L by Grade ($)",
              color: "#a1a1aa",
              font: { size: 11 },
            },
          },
          scales: {
            x: { grid: { display: false }, ticks: { color: "#e4e4e7" } },
            y: {
              grid: { color: "#1f1f24" },
              ticks: { color: "#a1a1aa", callback: (v) => "$" + v },
            },
          },
        },
      },
    );
  }
}

function openYearModal() {
  renderYearsList();
  document.getElementById("yearModal").classList.remove("hidden");
  document.getElementById("yearModal").classList.add("flex");
  lucide.createIcons();
}
function closeYearModal() {
  document.getElementById("yearModal").classList.add("hidden");
  document.getElementById("yearModal").classList.remove("flex");
}

function renderYearsList() {
  const container = document.getElementById("yearsListContainer");
  container.innerHTML = state.years
    .sort((a, b) => a - b)
    .map(
      (y) => `
    <div class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border ${y === state.selectedYear ? "border-[#FFD700] bg-[#FFD700]/15 text-[#FFD700]" : "border-zinc-700 bg-[#09090B] text-zinc-200"} text-xs font-semibold">
      <button type="button" data-select-year="${y}">${y}</button>
      ${state.years.length > 1 ? `<button type="button" data-remove-year="${y}" class="text-zinc-500 hover:text-rose-400 ml-1" title="Remove Year">&times;</button>` : ""}
    </div>
  `,
    )
    .join("");
  container.querySelectorAll("[data-select-year]").forEach((btn) =>
    btn.addEventListener("click", () => {
      state.selectedYear = Number(btn.dataset.selectYear);
      saveState();
      renderAll();
      renderYearsList();
      showToast(`Switched to ${state.selectedYear}`);
    }),
  );
  container.querySelectorAll("[data-remove-year]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const y = Number(btn.dataset.removeYear);
      state.years = state.years.filter((item) => item !== y);
      if (state.selectedYear === y) state.selectedYear = state.years[0];
      saveState();
      renderAll();
      renderYearsList();
      showToast(`Removed year ${y}`);
    }),
  );
}

function openTradeModal(tradeId = null) {
  const form = document.getElementById("tradeForm");
  form.reset();
  document.getElementById("tradeIdInput").value = "";
  if (tradeId) {
    const t = getMonthTrades().find((x) => x.id === tradeId);
    if (!t) return;
    document.getElementById("tradeModalTitle").textContent = "Edit Trade";
    document.getElementById("tradeIdInput").value = t.id;
    document.getElementById("tradeDateInput").value = t.date;
    document.getElementById("tradeDirectionInput").value = t.direction;
    document.getElementById("tradePairInput").value = t.pair;
    document.getElementById("tradeQualityInput").value = normalizeGrade(
      t.quality,
    );
    document.getElementById("tradeRiskInput").value = t.risk;
    document.getElementById("tradeLotInput").value = t.lot;
    document.getElementById("tradePnlInput").value = t.pnl;
    document.getElementById("tradeRrInput").value = t.rr;
    document.getElementById("tradeSetupInput").value = t.setup;
    document.getElementById("tradeMistakeInput").value = t.mistake;
    document.getElementById("tradeMarketInput").value = t.market;
    document.getElementById("tradeReasonInput").value = t.reason;
    document.getElementById("tradeLessonInput").value = t.lesson;
  } else {
    document.getElementById("tradeModalTitle").textContent =
      `Log Trade (${FULL_MONTHS[state.selectedMonth]} ${state.selectedYear})`;
  }
  document.getElementById("tradeModal").classList.remove("hidden");
  document.getElementById("tradeModal").classList.add("flex");
}

function closeTradeModal() {
  document.getElementById("tradeModal").classList.add("hidden");
  document.getElementById("tradeModal").classList.remove("flex");
}
function deleteTrade(id) {
  state.trades[getMonthKey()] = getMonthTrades().filter((t) => t.id !== id);
  saveState();
  renderAll();
  showToast("Trade deleted");
}

function openDrawer(id) {
  const t = getMonthTrades().find((x) => x.id === id);
  if (!t) return;
  document.getElementById("drawerContent").innerHTML = `
    <div class="flex items-center justify-between"><div class="flex items-center gap-2"><span class="text-xl font-display text-white">${t.pair}</span><span class="px-2 py-0.5 rounded text-[11px] font-bold ${t.direction === "LONG" ? "bg-emerald-500/15 text-emerald-400" : "bg-rose-500/15 text-rose-400"}">${t.direction}</span></div><span class="text-lg font-display ${t.pnl >= 0 ? "text-emerald-400" : "text-rose-400"}">${fmtMoney(t.pnl, true)}</span></div>
    <div class="grid grid-cols-2 gap-3 text-xs">
      <div class="bg-[#09090B] p-3 rounded-xl border border-zinc-800"><span class="text-zinc-500 block">Date</span><strong class="text-white">${t.date}</strong></div>
      <div class="bg-[#09090B] p-3 rounded-xl border border-zinc-800"><span class="text-zinc-500 block">Actual R</span><strong class="${t.actualR >= 0 ? "text-emerald-400" : "text-rose-400"}">${Number(t.actualR).toFixed(2)}R</strong></div>
      <div class="bg-[#09090B] p-3 rounded-xl border border-zinc-800"><span class="text-zinc-500 block">Setup</span><strong class="text-white">${t.setup}</strong></div>
      <div class="bg-[#09090B] p-3 rounded-xl border border-zinc-800"><span class="text-zinc-500 block">Market</span><strong class="text-white">${t.market}</strong></div>
    </div>
    <div><h4 class="text-xs uppercase tracking-wider text-[#FFD700] font-semibold mb-1.5">Trade Reason &amp; Analysis</h4><p class="text-xs text-zinc-300 leading-relaxed bg-[#09090B] p-4 rounded-xl border border-zinc-800">${t.reason || "No reason recorded."}</p></div>
    <div><h4 class="text-xs uppercase tracking-wider text-[#FFD700] font-semibold mb-1.5">Lessons Learned</h4><p class="text-xs text-zinc-300 leading-relaxed bg-[#09090B] p-4 rounded-xl border border-zinc-800">${t.lesson || "No lesson recorded."}</p></div>
  `;
  document.getElementById("drawerBackdrop").classList.remove("hidden");
  document.getElementById("detailDrawer").classList.remove("translate-x-full");
}
function closeDrawer() {
  document.getElementById("drawerBackdrop").classList.add("hidden");
  document.getElementById("detailDrawer").classList.add("translate-x-full");
}

function populateSettings() {
  document.getElementById("setAccountSize").value = state.settings.accountSize;
  document.getElementById("setMaxDrawdown").value = state.settings.maxDrawdown;
  document.getElementById("setRiskPerTrade").value =
    state.settings.riskPerTrade;
  document.getElementById("setPhase1Target").value =
    state.settings.phase1Target;
  document.getElementById("setPhase2Target").value =
    state.settings.phase2Target;
}

function renderAll() {
  renderSidebar();
  renderDashboard();
  renderJournal();
  renderYearly();

  const titleEl = document.getElementById("pageTitle");
  const activeView =
    document.querySelector(".nav-btn.active")?.dataset.view || "dashboard";
  if (titleEl && activeView === "dashboard") {
    titleEl.textContent = `${FULL_MONTHS[state.selectedMonth]} ${state.selectedYear} Dashboard`;
  } else if (titleEl && activeView === "journal") {
    titleEl.textContent = `${FULL_MONTHS[state.selectedMonth]} ${state.selectedYear} Trade Journal`;
  } else if (titleEl && activeView === "yearly") {
    titleEl.textContent = `${state.selectedYear} Yearly Overview`;
  }

  lucide.createIcons();
}

document.addEventListener("DOMContentLoaded", () => {
  renderAll();
  calcMt5Lab();
  calcMarginLab();

  document
    .getElementById("mobileMenuBtn")
    .addEventListener("click", () =>
      document.getElementById("sidebarContent").classList.toggle("hidden"),
    );
  document
    .querySelectorAll(".nav-btn")
    .forEach((btn) =>
      btn.addEventListener("click", () => switchView(btn.dataset.view)),
    );
  document.getElementById("yearSelect").addEventListener("change", (e) => {
    state.selectedYear = Number(e.target.value);
    saveState();
    renderAll();
  });
  document
    .getElementById("editYearsBtn")
    .addEventListener("click", openYearModal);
  document
    .getElementById("manageYearsBtnTop")
    .addEventListener("click", openYearModal);
  document
    .getElementById("closeYearModalBtn")
    .addEventListener("click", closeYearModal);

  document.getElementById("addYearForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const y = Number(document.getElementById("newYearInput").value);
    if (!y || y < 2000 || y > 2100) return;
    if (!state.years.includes(y)) {
      state.years.push(y);
      state.selectedYear = y;
      saveState();
      renderAll();
      renderYearsList();
      showToast(`Added year ${y}!`);
    } else {
      state.selectedYear = y;
      saveState();
      renderAll();
      renderYearsList();
      showToast(`Switched to ${y}`);
    }
    document.getElementById("newYearInput").value = "";
  });

  document
    .getElementById("mlPlatformSelect")
    .addEventListener("change", (e) => switchMarginLabMode(e.target.value));

  [
    "mt5StartSize",
    "mt5Equity",
    "mt5ExistingMargin",
    "mt5MaxMarginPct",
    "mt5Entry",
    "mt5Leverage",
    "mt5ContractSize",
    "mt5LotStep",
    "mt5RiskUsd",
    "mt5SlSlider",
  ].forEach((id) => {
    document.getElementById(id).addEventListener("input", calcMt5Lab);
  });

  document.getElementById("mt5LongBtn").addEventListener("click", () => {
    mt5Direction = "LONG";
    document.getElementById("mt5LongBtn").className =
      "px-4 py-1.5 rounded-lg text-xs font-bold bg-[#FFD700] text-black transition";
    document.getElementById("mt5ShortBtn").className =
      "px-4 py-1.5 rounded-lg text-xs font-bold text-zinc-400 hover:text-white transition";
    calcMt5Lab();
  });
  document.getElementById("mt5ShortBtn").addEventListener("click", () => {
    mt5Direction = "SHORT";
    document.getElementById("mt5ShortBtn").className =
      "px-4 py-1.5 rounded-lg text-xs font-bold bg-[#FFD700] text-black transition";
    document.getElementById("mt5LongBtn").className =
      "px-4 py-1.5 rounded-lg text-xs font-bold text-zinc-400 hover:text-white transition";
    calcMt5Lab();
  });

  document.querySelectorAll(".mt5-sl-preset").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.getElementById("mt5SlSlider").value = btn.dataset.slPreset;
      document
        .querySelectorAll(".mt5-sl-preset")
        .forEach(
          (b) =>
            (b.className =
              "mt5-sl-preset px-2.5 py-1 rounded-md text-[11px] font-semibold bg-[#09090B] border border-zinc-800 text-zinc-300 hover:border-[#FFD700] hover:text-[#FFD700] transition"),
        );
      btn.className =
        "mt5-sl-preset px-2.5 py-1 rounded-md text-[11px] font-semibold bg-[#FFD700]/15 border border-[#FFD700]/60 text-[#FFD700] transition";
      calcMt5Lab();
    });
  });

  document
    .getElementById("mt5ResetExampleBtn")
    .addEventListener("click", () => {
      document.getElementById("mt5StartSize").value = 50000;
      document.getElementById("mt5Equity").value = 50000;
      document.getElementById("mt5ExistingMargin").value = 0;
      document.getElementById("mt5MaxMarginPct").value = 80;
      document.getElementById("mt5Entry").value = 63200;
      document.getElementById("mt5Leverage").value = 2;
      document.getElementById("mt5ContractSize").value = 1;
      document.getElementById("mt5LotStep").value = 0.001;
      document.getElementById("mt5RiskUsd").value = 400;
      document.getElementById("mt5SlSlider").value = 0.8;
      calcMt5Lab();
      showToast("MT5 example reset");
    });

  document.getElementById("mt5CopyBtn").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(lastMt5SummaryText);
      showToast("Calculation copied!");
    } catch {
      showToast("Copy not supported in this browser");
    }
  });

  [
    "mlBalance",
    "mlRiskPct",
    "mlEntry",
    "mlStop",
    "mlTp",
    "mlLeverage",
    "mlFee",
    "mlMarginMode",
  ].forEach((id) => {
    document.getElementById(id).addEventListener("input", calcMarginLab);
  });
  document.getElementById("mlLongBtn").addEventListener("click", () => {
    mlDirection = "LONG";
    document.getElementById("mlLongBtn").className =
      "px-4 py-1.5 rounded-md text-xs font-bold bg-[#FFD700] text-black transition";
    document.getElementById("mlShortBtn").className =
      "px-4 py-1.5 rounded-md text-xs font-bold text-zinc-400 hover:text-white transition";
    calcMarginLab();
  });
  document.getElementById("mlShortBtn").addEventListener("click", () => {
    mlDirection = "SHORT";
    document.getElementById("mlShortBtn").className =
      "px-4 py-1.5 rounded-md text-xs font-bold bg-[#FFD700] text-black transition";
    document.getElementById("mlLongBtn").className =
      "px-4 py-1.5 rounded-md text-xs font-bold text-zinc-400 hover:text-white transition";
    calcMarginLab();
  });
  document.getElementById("mlQuickResetBtn").addEventListener("click", () => {
    document.getElementById("mlBalance").value = state.settings.accountSize;
    calcMarginLab();
    showToast("Synced with account balance");
  });

  document
    .getElementById("openNewTradeBtn")
    .addEventListener("click", () => openTradeModal());
  document
    .getElementById("headerAddTradeBtn")
    .addEventListener("click", () => openTradeModal());
  document
    .getElementById("closeTradeModalBtn")
    .addEventListener("click", closeTradeModal);
  document
    .getElementById("cancelTradeModalBtn")
    .addEventListener("click", closeTradeModal);
  document
    .getElementById("closeDrawerBtn")
    .addEventListener("click", closeDrawer);
  document
    .getElementById("drawerBackdrop")
    .addEventListener("click", closeDrawer);

  document.getElementById("tradeForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const key = getMonthKey();
    if (!state.trades[key]) state.trades[key] = [];
    const existingId = document.getElementById("tradeIdInput").value;
    const risk =
      parseFloat(document.getElementById("tradeRiskInput").value) || 1;
    const pnl = parseFloat(document.getElementById("tradePnlInput").value) || 0;
    const tradeObj = {
      id: existingId || `t-${Date.now()}`,
      date: document.getElementById("tradeDateInput").value.trim(),
      direction: document.getElementById("tradeDirectionInput").value,
      pair: document
        .getElementById("tradePairInput")
        .value.trim()
        .toUpperCase(),
      quality: normalizeGrade(
        document.getElementById("tradeQualityInput").value,
      ),
      risk,
      lot: parseFloat(document.getElementById("tradeLotInput").value) || 0,
      pnl,
      rr: document.getElementById("tradeRrInput").value.trim(),
      actualR: risk > 0 ? pnl / risk : 0,
      setup: document.getElementById("tradeSetupInput").value,
      mistake: document.getElementById("tradeMistakeInput").value,
      market: document.getElementById("tradeMarketInput").value,
      reason: document.getElementById("tradeReasonInput").value.trim(),
      lesson: document.getElementById("tradeLessonInput").value.trim(),
    };
    if (existingId) {
      state.trades[key] = state.trades[key].map((t) =>
        t.id === existingId ? tradeObj : t,
      );
      showToast("Trade updated!");
    } else {
      state.trades[key].push(tradeObj);
      showToast("Trade logged!");
    }
    saveState();
    closeTradeModal();
    renderAll();
  });

  ["searchTradesInput", "filterDirection", "filterResult"].forEach((id) =>
    document.getElementById(id).addEventListener("input", renderJournal),
  );

  document.getElementById("saveSettingsBtn").addEventListener("click", () => {
    state.settings.accountSize =
      parseFloat(document.getElementById("setAccountSize").value) || 40000;
    state.settings.maxDrawdown =
      parseFloat(document.getElementById("setMaxDrawdown").value) || 3200;
    state.settings.riskPerTrade =
      parseFloat(document.getElementById("setRiskPerTrade").value) || 400;
    state.settings.phase1Target =
      parseFloat(document.getElementById("setPhase1Target").value) || 2400;
    state.settings.phase2Target =
      parseFloat(document.getElementById("setPhase2Target").value) || 3200;
    saveState();
    renderAll();
    showToast("Account parameters saved!");
  });

  document.getElementById("exportCsvBtn").addEventListener("click", () => {
    const trades = getMonthTrades();
    const header = [
      "Date",
      "Direction",
      "Pair",
      "Risk",
      "Lot",
      "Quality",
      "PnL",
      "ActualR",
      "Setup",
      "Mistake",
      "Market",
      "Reason",
      "Lesson",
    ];
    const rows = trades.map((t) =>
      header
        .map(
          (h) =>
            `"${String(t[h.toLowerCase()] ?? t[h] ?? "").replace(/"/g, '""')}"`,
        )
        .join(","),
    );
    const blob = new Blob([[header.join(","), ...rows].join("\n")], {
      type: "text/csv",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `BigBang_${FULL_MONTHS[state.selectedMonth]}_${state.selectedYear}.csv`;
    a.click();
  });

  document.getElementById("exportJsonBtn").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `BigBang_Journal_Backup_${state.selectedYear}.json`;
    a.click();
  });

  document.getElementById("importJsonInput").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        state = JSON.parse(reader.result);
        saveState();
        renderAll();
        showToast("Backup imported successfully!");
      } catch {
        showToast("Invalid JSON backup file");
      }
    };
    reader.readAsText(file);
  });

  document.getElementById("resetDemoBtn").addEventListener("click", () => {
    state = structuredClone(DEFAULT_DATA);
    saveState();
    renderAll();
    showToast("Reset to default BTC data");
  });
});
