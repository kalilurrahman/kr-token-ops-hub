import { useMemo, useState } from "react";
import { fmt, getHostedModel, ModelField, NumField, usd } from "./calculator-fields";
import { calcBudgetBurnRate, calcCachingROI } from "@/tokenops/data";

export function BudgetCalculator() {
  const [budget, setBudget] = useState(50_000);
  const [day, setDay] = useState(15);
  const [spend, setSpend] = useState(28_000);
  const r = useMemo(
    () =>
      calcBudgetBurnRate({
        monthlyBudgetUSD: budget,
        currentDayOfMonth: day,
        spendToDate: spend,
        projectedGrowthRate: 0,
      }),
    [budget, day, spend],
  );
  const status = r.status === "on-track" ? "ok" : r.status === "warning" ? "warn" : "bad";
  return (
    <div className="calc-card">
      <h2>Budget Burn Rate Monitor</h2>
      <p>
        Project end-of-month spend from current burn, flag warnings, and compute daily budget
        targets.
      </p>
      <div className="calc-grid">
        <form onSubmit={(e) => e.preventDefault()}>
          <NumField label="Monthly budget ($)" value={budget} set={setBudget} />
          <NumField label="Day of month (1–31)" value={day} set={setDay} />
          <NumField label="Spend to date ($)" value={spend} set={setSpend} />
        </form>
        <div className="calc-results">
          <div className="row">
            <span>Daily burn</span>
            <strong>{usd(r.dailyBurnRate)}</strong>
          </div>
          <div className="row">
            <span>Recommended daily</span>
            <strong>{usd(r.recommendedDailyBudget)}</strong>
          </div>
          <div className="row">
            <span>Projected month-end</span>
            <strong>{usd(r.projectedMonthEnd)}</strong>
          </div>
          <div className="row accent">
            <span>Budget utilisation</span>
            <strong>{r.budgetUtilization.toFixed(1)}%</strong>
          </div>
          <div className="row">
            <span>Days until budget hit</span>
            <strong>{r.daysUntilBudgetHit ?? "—"}</strong>
          </div>
          <span className={`calc-status ${status}`}>{r.status}</span>
        </div>
      </div>
    </div>
  );
}

export function CachingCalculator() {
  const [sys, setSys] = useState(2500);
  const [calls, setCalls] = useState(20_000);
  const [pIn, setPIn] = useState(3);
  const [wPrice, setWPrice] = useState(3.75);
  const [rPrice, setRPrice] = useState(0.3);
  const [hit, setHit] = useState(0.7);
  const r = useMemo(
    () =>
      calcCachingROI({
        systemPromptTokens: sys,
        callsPerDay: calls,
        modelInputPrice: pIn,
        cacheWritePrice: wPrice,
        cacheReadPrice: rPrice,
        cacheHitRate: hit,
      }),
    [sys, calls, pIn, wPrice, rPrice, hit],
  );
  return (
    <div className="calc-card">
      <h2>Prompt Caching ROI</h2>
      <p>
        Quantify savings from Anthropic or OpenAI prompt caching given hit rate, write cost, and
        call volume.
      </p>
      <div className="calc-grid">
        <form onSubmit={(e) => e.preventDefault()}>
          <NumField label="System prompt tokens" value={sys} set={setSys} />
          <NumField label="Calls / day" value={calls} set={setCalls} />
          <NumField label="Input $/1M" value={pIn} set={setPIn} step={0.01} />
          <NumField label="Cache write $/1M" value={wPrice} set={setWPrice} step={0.01} />
          <NumField label="Cache read $/1M" value={rPrice} set={setRPrice} step={0.01} />
          <NumField label="Cache hit rate (0–1)" value={hit} set={setHit} step={0.05} />
        </form>
        <div className="calc-results">
          <div className="row">
            <span>Baseline daily</span>
            <strong>{usd(r.baselineDailyCost, 2)}</strong>
          </div>
          <div className="row">
            <span>Cached daily</span>
            <strong>{usd(r.cachedDailyCost, 2)}</strong>
          </div>
          <div className="row accent">
            <span>Daily savings</span>
            <strong>{usd(r.dailySavings, 2)}</strong>
          </div>
          <div className="row">
            <span>Monthly savings</span>
            <strong>{usd(r.monthlySavings)}</strong>
          </div>
          <div className="row">
            <span>Break-even calls</span>
            <strong>{Number.isFinite(r.breakEvenCalls) ? fmt(r.breakEvenCalls) : "—"}</strong>
          </div>
        </div>
      </div>
    </div>
  );
}
