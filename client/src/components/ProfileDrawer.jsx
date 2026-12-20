import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Building2,
  Check,
  Copy,
  ExternalLink,
  Save,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  X,
} from "lucide-react";
import { formatINR } from "../api.js";
import InfoTip from "./InfoTip.jsx";

function initials(name = "") {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

export function buildUpiUrl({ upiId, name, amountPaise, note = "TrustLedger settlement" }) {
  if (!upiId) return "";
  const params = new URLSearchParams({
    pa: upiId,
    pn: name || "TrustLedger User",
    cu: "INR",
    tn: note,
  });
  if (amountPaise && amountPaise > 0) {
    params.set("am", (amountPaise / 100).toFixed(2));
  }
  return `upi://pay?${params.toString()}`;
}

export default function ProfileDrawer({ target, isSelf, onClose, onSaveProfile, onCopy }) {
  const person = isSelf ? target : target?.user;
  const rel = isSelf ? null : target?.reliability;
  const net = isSelf ? 0 : target?.netPaise || 0;

  const [form, setForm] = useState({
    name: person?.name || "",
    upiId: person?.upiId || "",
    bankName: person?.bankName || "",
    bankLast4: person?.bankLast4 || "",
    bankIfsc: person?.bankIfsc || "",
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm({
      name: person?.name || "",
      upiId: person?.upiId || "",
      bankName: person?.bankName || "",
      bankLast4: person?.bankLast4 || "",
      bankIfsc: person?.bankIfsc || "",
    });
  }, [person?.id, person?.name, person?.upiId, person?.bankName, person?.bankLast4, person?.bankIfsc]);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!person) return null;

  const upiUrl = buildUpiUrl({
    upiId: person.upiId,
    name: person.name,
    amountPaise: net < 0 ? Math.abs(net) : 0,
    note: `Settle with ${person.name} via TrustLedger`,
  });

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveProfile(form);
    } finally {
      setSaving(false);
    }
  };

  const scoreColor =
    !rel ? "var(--brand)" : rel.score >= 85 ? "var(--brand)" : rel.score >= 60 ? "var(--warn)" : "var(--debt)";

  return (
    <>
      <motion.div
        className="drawer-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      />
      <motion.aside
        className="profile-drawer"
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", damping: 28, stiffness: 280 }}
        role="dialog"
        aria-label={`${person.name} profile`}
      >
        <div className="drawer-head">
          <strong style={{ fontSize: 15 }}>{isSelf ? "Your Profile & Payment Info" : "Member Profile"}</strong>
          <button type="button" className="btn-icon rail" onClick={onClose} aria-label="Close profile drawer">
            <X size={18} />
          </button>
        </div>

        <div className="drawer-body">
          {/* Header Card */}
          <div className="drawer-card" style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div className={`avatar lg ${rel?.tier === "Trusted" ? "trusted" : rel?.tier === "Caution" ? "caution" : ""}`}>
              {initials(person.name)}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 17, fontWeight: 700 }}>{person.name}</div>
              <div style={{ fontSize: 12.5, color: "var(--ink-muted)" }}>@{person.handle}</div>
              <div style={{ fontSize: 12, color: "var(--ink-muted)", marginTop: 2 }}>{person.email}</div>
              <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                {person.upiId && (
                  <span className="pill pill-info">
                    <Smartphone size={11} /> UPI Ready
                  </span>
                )}
                {rel && (
                  <span
                    className={
                      rel.tier === "Trusted" ? "pill pill-brand" : rel.tier === "Caution" ? "pill pill-debt" : "pill pill-warn"
                    }
                  >
                    {rel.tier === "Trusted" ? <ShieldCheck size={11} /> : <AlertTriangle size={11} />}
                    {rel.tier} · {rel.score}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Friend-only: Net balance & Reliability breakdown */}
          {!isSelf && rel && (
            <>
              <div className="drawer-card">
                <div className="kpi-label">NET LEDGER POSITION</div>
                <div
                  className="mono"
                  style={{
                    fontSize: 24,
                    fontWeight: 700,
                    marginTop: 4,
                    color: net > 0 ? "var(--brand-dark)" : net < 0 ? "var(--debt-dark)" : "var(--ink)",
                  }}
                >
                  {net === 0
                    ? "₹0 · All Settled"
                    : net > 0
                    ? `${person.name.split(" ")[0]} owes you ${formatINR(net)}`
                    : `You owe ${person.name.split(" ")[0]} ${formatINR(net)}`}
                </div>
                {net < 0 && upiUrl && (
                  <a
                    href={upiUrl}
                    className="btn btn-info"
                    style={{ width: "100%", marginTop: 12 }}
                  >
                    <ExternalLink size={15} /> Pay {formatINR(net)} via GPay / UPI
                  </a>
                )}
              </div>

              <div className="drawer-card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong style={{ fontSize: 13.5 }}>Reliability Score</strong>
                  <span className="mono" style={{ fontWeight: 700, color: scoreColor }}>
                    {rel.score}/100
                  </span>
                </div>
                <div className="score-bar-track">
                  <div className="score-bar-fill" style={{ width: `${rel.score}%`, background: scoreColor }} />
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 12, fontSize: 12 }}>
                  <div style={{ background: "var(--surface-subtle)", padding: "8px 10px", borderRadius: 10 }}>
                    On-time: <strong>{rel.settledOnTime}</strong>
                  </div>
                  <div style={{ background: "var(--surface-subtle)", padding: "8px 10px", borderRadius: 10 }}>
                    Response: <strong>{rel.responseRate}%</strong>
                  </div>
                  <div style={{ background: "var(--surface-subtle)", padding: "8px 10px", borderRadius: 10 }}>
                    Overdue: <strong style={{ color: rel.overdueConfirmed > 0 ? "var(--debt-dark)" : "inherit" }}>{rel.overdueConfirmed}</strong>
                  </div>
                  <div style={{ background: "var(--surface-subtle)", padding: "8px 10px", borderRadius: 10 }}>
                    Disputed: <strong style={{ color: rel.disputed > 0 ? "var(--warn-dark)" : "inherit" }}>{rel.disputed}</strong>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Payment Details: editable for Self, copy/deep-link for Friend */}
          {isSelf ? (
            <form className="drawer-card" onSubmit={handleSave} style={{ display: "grid", gap: 11 }}>
              <strong style={{ fontSize: 13.5, display: "flex", alignItems: "center", gap: 6 }}>
                <Building2 size={15} color="var(--brand-dark)" /> Your GPay / Bank Details
              </strong>
              <p style={{ margin: 0, fontSize: 12, color: "var(--ink-muted)" }}>
                Shown only to accepted friends so they can settle with a single UPI deep link.
              </p>
              <div className="field">
                <label htmlFor="p-name">Display Name</label>
                <input
                  id="p-name"
                  className="input"
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                />
              </div>
              <div className="field">
                <label htmlFor="p-upi" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                  UPI / GPay ID
                  <InfoTip
                    text="Your payment ID (like name@okaxis) from GPay or PhonePe, so friends can pay you in one tap."
                    label="What is UPI ID?"
                    align="left"
                  />
                </label>
                <input
                  id="p-upi"
                  className="input mono"
                  placeholder="yourname@okaxis"
                  value={form.upiId}
                  onChange={(e) => setForm((p) => ({ ...p, upiId: e.target.value }))}
                />
              </div>
              <div className="field">
                <label htmlFor="p-bank">Bank Name</label>
                <input
                  id="p-bank"
                  className="input"
                  placeholder="HDFC Bank"
                  value={form.bankName}
                  onChange={(e) => setForm((p) => ({ ...p, bankName: e.target.value }))}
                />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <div className="field">
                  <label htmlFor="p-last4">Last 4 Digits</label>
                  <input
                    id="p-last4"
                    className="input mono"
                    maxLength={4}
                    placeholder="4821"
                    value={form.bankLast4}
                    onChange={(e) => setForm((p) => ({ ...p, bankLast4: e.target.value.replace(/\D/g, "") }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="p-ifsc" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                    IFSC Code
                    <InfoTip
                      text="The 11-letter code printed in your bank passbook that identifies your bank branch."
                      label="What is IFSC?"
                      align="right"
                    />
                  </label>
                  <input
                    id="p-ifsc"
                    className="input mono"
                    maxLength={11}
                    placeholder="HDFC0001234"
                    value={form.bankIfsc}
                    onChange={(e) => setForm((p) => ({ ...p, bankIfsc: e.target.value.toUpperCase() }))}
                  />
                </div>
              </div>
              <button className="btn btn-primary" type="submit" disabled={saving}>
                <Save size={14} /> {saving ? "Saving..." : "Save Payment Details"}
              </button>
            </form>
          ) : (
            <div className="drawer-card" style={{ display: "grid", gap: 10 }}>
              <strong style={{ fontSize: 13.5, display: "flex", alignItems: "center", gap: 6 }}>
                <Building2 size={15} color="var(--brand-dark)" /> Direct Settlement Details
              </strong>
              {person.upiId ? (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    background: "var(--surface-subtle)",
                    padding: "9px 11px",
                    borderRadius: 10,
                    border: "1px solid var(--border)",
                  }}
                >
                  <span className="mono" style={{ fontSize: 12.5 }}>
                    {person.upiId}
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => onCopy(person.upiId, "UPI ID copied")}
                  >
                    <Copy size={13} /> Copy
                  </button>
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: 12.5, color: "var(--ink-muted)" }}>
                  No UPI ID added yet. Ask {person.name.split(" ")[0]} to update their profile.
                </p>
              )}

              {(person.bankName || person.bankIfsc) && (
                <div style={{ fontSize: 12.5, color: "var(--ink-secondary)", display: "grid", gap: 3 }}>
                  {person.bankName && (
                    <div>
                      Bank: <strong>{person.bankName}</strong>{" "}
                      {person.bankLast4 && <span className="mono">(•••• {person.bankLast4})</span>}
                    </div>
                  )}
                  {person.bankIfsc && (
                    <div>
                      IFSC: <span className="mono">{person.bankIfsc}</span>
                    </div>
                  )}
                </div>
              )}

              {upiUrl && (
                <a href={upiUrl} className="btn btn-ghost btn-sm" style={{ justifyContent: "space-between" }}>
                  <span>Open GPay / UPI App Link</span>
                  <ExternalLink size={13} />
                </a>
              )}
            </div>
          )}

          {/* Dispute Resolution Box */}
          <div className="drawer-card" style={{ background: "var(--surface-subtle)" }}>
            <strong style={{ fontSize: 13, display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
              <ShieldAlert size={14} color="var(--warn-dark)" /> How Disputes Are Settled
            </strong>
            <ul style={{ margin: 0, paddingLeft: 16, fontSize: 12, color: "var(--ink-secondary)", lineHeight: 1.55 }}>
              <li>Disputed entries pause overdue penalties immediately.</li>
              <li>Both sides can discuss the amount and click <strong>Mark Settled</strong> once agreed.</li>
              <li>The other party taps <strong>Confirm Paid</strong> to close it immutably.</li>
            </ul>
            <div style={{ marginTop: 8, fontSize: 11.5, color: "var(--brand-dark)", fontWeight: 600, display: "flex", gap: 4, alignItems: "center" }}>
              <Check size={13} /> Every state change is audit-logged
            </div>
          </div>
        </div>
      </motion.aside>
    </>
  );
}
