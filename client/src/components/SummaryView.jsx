import React from "react";
import { ArrowRight, Award, RefreshCw, ShieldCheck } from "lucide-react";
import { formatINR } from "../api.js";
import InfoTip from "./InfoTip.jsx";

export default function SummaryView({ summary, currentUserId, onRefresh }) {
  if (!summary) {
    return (
      <div className="empty-state">
        <p>Loading your ledger summary...</p>
      </div>
    );
  }

  const { kpis, simplifiedTransfers, reliability, rewards, cycles } = summary;
  const savedSteps = Math.max(0, kpis.activeEdgeCount - simplifiedTransfers.length);

  return (
    <div className="summary-scroll">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 22, letterSpacing: "-0.02em" }}>Cycle Summary &amp; Trust</h2>
          <p style={{ margin: "4px 0 0", fontSize: 13.5, color: "var(--ink-muted)" }}>
            Only mutually confirmed entries affect your net balance and simplified settlement plan.
          </p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onRefresh}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      <div className="kpi-grid">
        <div className="card">
          <div className="kpi-label">Net Balance</div>
          <div
            className="kpi-value mono"
            style={{ color: kpis.netPaise > 0 ? "var(--brand)" : kpis.netPaise < 0 ? "var(--debt)" : "var(--ink)" }}
          >
            {kpis.netPaise > 0 ? "+" : kpis.netPaise < 0 ? "-" : ""}
            {formatINR(kpis.netPaise)}
          </div>
        </div>
        <div className="card">
          <div className="kpi-label">To Receive</div>
          <div className="kpi-value mono" style={{ color: "var(--brand)" }}>
            {formatINR(kpis.toReceivePaise)}
          </div>
        </div>
        <div className="card">
          <div className="kpi-label">To Pay</div>
          <div className="kpi-value mono" style={{ color: "var(--debt)" }}>
            {formatINR(kpis.toPayPaise)}
          </div>
        </div>
        <div className="card">
          <div className="kpi-label">Awaiting Your Action</div>
          <div className="kpi-value mono" style={{ color: kpis.pendingInbox > 0 ? "var(--warn)" : "var(--ink)" }}>
            {kpis.pendingInbox}
          </div>
        </div>
      </div>

      <div className="two-col">
        <div className="card">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
            <h3 style={{ margin: 0, fontSize: 15.5, display: "flex", alignItems: "center", gap: 6 }}>
              Simplified Settlement Plan
              <InfoTip
                text="If A owes B and B owes C, this combines them so fewer people need to send money."
                label="How this works"
                align="left"
              />
            </h3>
            {savedSteps > 0 && <span className="pill pill-brand">Saved {savedSteps} transfer(s)</span>}
          </div>
          {simplifiedTransfers.length === 0 ? (
            <p style={{ fontSize: 13.5, color: "var(--ink-muted)", margin: "8px 0 0" }}>
              Your circle is completely settled up. Zero transfers needed.
            </p>
          ) : (
            simplifiedTransfers.map((t, idx) => (
              <div key={idx} className="list-row">
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <strong>{t.from.id === currentUserId ? "You" : t.from.name}</strong>
                  <ArrowRight size={14} style={{ color: "var(--ink-muted)" }} />
                  <strong>{t.to.id === currentUserId ? "You" : t.to.name}</strong>
                </div>
                <span className="mono" style={{ fontWeight: 700, color: "var(--brand)" }}>
                  {formatINR(t.amountPaise)}
                </span>
              </div>
            ))
          )}
        </div>

        <div className="card">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
            <h3 style={{ margin: 0, fontSize: 15.5, display: "flex", alignItems: "center", gap: 6 }}>
              <ShieldCheck size={17} color="var(--brand)" /> Your Reliability Score
              <InfoTip
                text="A trust score from 0 to 100. Paying back on time raises it; late confirmed bills lower it."
                label="About reliability score"
                align="left"
              />
            </h3>
            <span className="pill pill-brand">{reliability.tier}</span>
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
            <span className="mono" style={{ fontSize: 38, fontWeight: 700 }}>
              {reliability.score}
            </span>
            <span style={{ color: "var(--ink-muted)", fontSize: 14 }}>/ 100</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 14, fontSize: 12.5 }}>
            <div style={{ background: "var(--surface-subtle)", padding: "8px 10px", borderRadius: 10 }}>
              On-time settled: <strong>{reliability.settledOnTime}</strong>
            </div>
            <div style={{ background: "var(--surface-subtle)", padding: "8px 10px", borderRadius: 10 }}>
              Response rate: <strong>{reliability.responseRate}%</strong>
            </div>
            <div style={{ background: "var(--surface-subtle)", padding: "8px 10px", borderRadius: 10 }}>
              Overdue: <strong>{reliability.overdueConfirmed}</strong>
            </div>
            <div style={{ background: "var(--surface-subtle)", padding: "8px 10px", borderRadius: 10 }}>
              Disputed: <strong>{reliability.disputed}</strong>
            </div>
          </div>
        </div>
      </div>

      <div className="two-col">
        <div className="card">
          <h3 style={{ margin: "0 0 10px", fontSize: 15.5, display: "flex", alignItems: "center", gap: 6 }}>
            <Award size={17} color="var(--warn)" /> Clean-Cycle Streak Rewards
            <InfoTip
              text="Months where you paid back on time with zero late bills. Each clean month counts toward your streak."
              label="About streak rewards"
              align="left"
            />
          </h3>
          <p style={{ margin: "0 0 10px", fontSize: 12.5, color: "var(--ink-muted)" }}>
            Current streak: <strong>{rewards.streak} clean cycle(s)</strong> with zero overdue confirmed debts.
          </p>
          {rewards.rewards.map((r) => (
            <div key={r.id} className="list-row">
              <div>
                <div style={{ fontWeight: 600 }}>{r.title}</div>
                <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>{r.perk}</div>
              </div>
              <span className={r.unlocked ? "pill pill-brand" : "pill pill-muted"}>
                {r.unlocked ? "Unlocked" : `${r.threshold} mo`}
              </span>
            </div>
          ))}
        </div>

        <div className="card">
          <h3 style={{ margin: "0 0 10px", fontSize: 15.5 }}>Monthly Cycle History</h3>
          {cycles.length === 0 ? (
            <p style={{ fontSize: 13.5, color: "var(--ink-muted)", margin: 0 }}>
              No confirmed cycle activity yet.
            </p>
          ) : (
            cycles.map((c) => (
              <div key={c.cycleKey} className="list-row">
                <div>
                  <div className="mono" style={{ fontWeight: 700 }}>
                    {c.cycleKey}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                    {c.settledCount} settled · {c.openCount} open
                  </div>
                </div>
                <div className="mono" style={{ textAlign: "right", fontSize: 12.5 }}>
                  <div style={{ color: "var(--brand)" }}>+{formatINR(c.receivedPaise)}</div>
                  <div style={{ color: "var(--debt)" }}>-{formatINR(c.paidPaise)}</div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
