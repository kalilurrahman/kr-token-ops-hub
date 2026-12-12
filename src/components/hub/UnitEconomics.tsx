import { useState } from "react";
import { fmt, fmtN } from "./hub-data";
import { Metric, Slider } from "./hub-controls";

export function UnitEconomics() {
  const [cost, setCost] = useState(50_000);
  const [users, setUsers] = useState(10_000);
  const [reqs, setReqs] = useState(1_000_000);
  const [rev, setRev] = useState(200_000);
  const [outcomes, setOutcomes] = useState(50_000);
  const [manual, setManual] = useState(15);

  const cpUser = cost / users;
  const cpReq = cost / reqs;
  const cpOutcome = cost / outcomes;
  const manualTotal = outcomes * manual;
  const roi = ((manualTotal - cost) / cost) * 100;
  const tokenPct = rev > 0 ? (cost / rev) * 100 : null;
  const margin = rev > 0 ? rev - cost : null;
  const health =
    tokenPct === null
      ? "n/a (no revenue set)"
      : tokenPct < 10
        ? "healthy (under 10%)"
        : tokenPct < 25
          ? "watch — above 10%"
          : "concerning — above 25%";

  return (
    <section className="hub-pane">
      <div className="hub-card">
        <div className="hub-sec-title">Unit economics calculator</div>
        <Slider
          label="Monthly total token cost ($)"
          v={cost}
          set={setCost}
          min={1000}
          max={500_000}
          step={1000}
          fmt={(n) => "$" + n.toLocaleString()}
        />
        <Slider
          label="Monthly active users"
          v={users}
          set={setUsers}
          min={100}
          max={500_000}
          step={100}
          fmt={(n) => n.toLocaleString()}
        />
        <Slider
          label="Monthly requests"
          v={reqs}
          set={setReqs}
          min={10_000}
          max={10_000_000}
          step={10_000}
          fmt={fmtN}
        />
        <Slider
          label="Monthly feature revenue ($)"
          v={rev}
          set={setRev}
          min={0}
          max={1_000_000}
          step={1000}
          fmt={(n) => "$" + n.toLocaleString()}
        />
        <Slider
          label="Successful outcomes / month"
          v={outcomes}
          set={setOutcomes}
          min={100}
          max={1_000_000}
          step={100}
          fmt={(n) => n.toLocaleString()}
        />
        <Slider
          label="Manual cost per outcome ($)"
          v={manual}
          set={setManual}
          min={0}
          max={100}
          step={1}
          fmt={(n) => "$" + n}
        />
      </div>

      <div className="hub-metrics">
        <Metric
          label="Cost per user"
          val={cpUser < 1 ? "$" + cpUser.toFixed(3) : "$" + cpUser.toFixed(2)}
        />
        <Metric
          label="Cost per request"
          val={cpReq < 0.01 ? "$" + cpReq.toFixed(4) : "$" + cpReq.toFixed(3)}
        />
        <Metric
          label="Cost per outcome"
          val={cpOutcome < 1 ? "$" + cpOutcome.toFixed(3) : "$" + cpOutcome.toFixed(2)}
        />
        <Metric label="ROI vs manual" val={roi.toFixed(0) + "%"} tone={roi > 0 ? "green" : "red"} />
        {tokenPct !== null && (
          <Metric
            label="Token cost % revenue"
            val={tokenPct.toFixed(1) + "%"}
            tone={tokenPct < 10 ? "green" : tokenPct < 25 ? "amber" : "red"}
          />
        )}
        {margin !== null && (
          <Metric label="Feature margin" val={fmt(margin)} tone={margin > 0 ? "green" : "red"} />
        )}
      </div>

      <div className="hub-insight">
        <b>Unit economics:</b> Each request costs <b>${cpReq.toFixed(4)}</b> in tokens. Automating{" "}
        {outcomes.toLocaleString()} outcomes saves <b>{fmt(manualTotal - cost)}/month</b> vs. manual
        at ${manual}/outcome — <b>{roi.toFixed(0)}% ROI</b>. Token cost as % of revenue:{" "}
        <b>
          {tokenPct !== null ? tokenPct.toFixed(1) + "% — " + health : "set feature revenue above"}
        </b>
        .
      </div>
    </section>
  );
}
