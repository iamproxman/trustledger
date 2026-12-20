import React from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Award,
  Calendar,
  Car,
  CheckCircle2,
  ExternalLink,
  Home,
  MessageSquare,
  Send,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Users,
} from "lucide-react";

const STEPS = [
  {
    icon: Send,
    color: "var(--info)",
    bg: "var(--info-soft)",
    title: "1. Write down the amount",
    desc: "Paid cash for dinner or a ride? Tap “They Owe Me” or “I Owe Them” and type the amount.",
  },
  {
    icon: CheckCircle2,
    color: "var(--brand-dark)",
    bg: "var(--brand-soft)",
    title: "2. Your friend agrees",
    desc: "Nothing is added to the real balance until the other person taps Confirm. This stops mistakes and fake requests.",
  },
  {
    icon: ExternalLink,
    color: "var(--warn-dark)",
    bg: "var(--warn-soft)",
    title: "3. Pay back when ready",
    desc: "Pay in cash or tap the UPI button to open GPay/PhonePe with the exact amount filled in.",
  },
  {
    icon: ShieldCheck,
    color: "var(--brand-dark)",
    bg: "var(--brand-soft)",
    title: "4. Close it together",
    desc: "One person taps “Mark Settled” and the other taps “Confirm Paid”. Done—saved in history forever.",
  },
];

const STATUS_ITEMS = [
  {
    pill: "pill pill-warn",
    label: "Needs your OK",
    desc: "Just sent. Nothing counts until you tap “Looks right”.",
  },
  {
    pill: "pill pill-brand",
    label: "Agreed",
    desc: "Both people said yes. Now it counts in the balance.",
  },
  {
    pill: "pill pill-debt",
    label: "Checking amount",
    desc: "Someone tapped “Not right”. Penalties pause until you both agree.",
  },
  {
    pill: "pill pill-warn",
    label: "Paid? Check",
    desc: "One person tapped “I paid”. The other taps “Yes, got it”.",
  },
  {
    pill: "pill pill-muted",
    label: "Done",
    desc: "Fully paid and closed by both sides.",
  },
];

const WORD_GUIDE = [
  { icon: Car, word: "Auto fare / Cab fare", meaning: "Money paid for a rickshaw (auto) or taxi ride." },
  { icon: Users, word: "Split", meaning: "One total bill divided equally between friends." },
  { icon: Home, word: "Deposit", meaning: "Advance money paid to book a room or item, usually returned later." },
  { icon: Calendar, word: "Cycle", meaning: "One month of bills grouped together (for example, 2026-12)." },
  { icon: Smartphone, word: "UPI / GPay ID", meaning: "Your phone payment ID (like name@okaxis) used for instant bank transfers." },
  { icon: ShieldAlert, word: "Dispute", meaning: "Politely saying “I think this number is wrong” so you can fix it together." },
];

export default function GuideView({ onBack }) {
  return (
    <div className="summary-scroll">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 22, letterSpacing: "-0.02em" }}>Simple App Guide</h2>
          <p style={{ margin: "4px 0 0", fontSize: 13.5, color: "var(--ink-muted)" }}>
            Everything in TrustLedger explained in plain words. No real money is stored here.
          </p>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={onBack}>
          <MessageSquare size={14} /> Back to Circle
        </button>
      </div>

      {/* 4-Step Visual Flow */}
      <div className="card">
        <h3 style={{ margin: "0 0 14px", fontSize: 16 }}>How It Works (4 Easy Steps)</h3>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: 12,
          }}
        >
          {STEPS.map(({ icon: Icon, color, bg, title, desc }, idx) => (
            <motion.div
              key={title}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
              style={{
                background: "var(--surface)",
                border: "1px solid var(--border)",
                borderRadius: 14,
                padding: 14,
              }}
            >
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  background: bg,
                  color,
                  display: "grid",
                  placeItems: "center",
                  marginBottom: 10,
                }}
              >
                <Icon size={18} />
              </div>
              <div style={{ fontSize: 13.5, fontWeight: 700, marginBottom: 4 }}>{title}</div>
              <div style={{ fontSize: 12.5, color: "var(--ink-secondary)", lineHeight: 1.45 }}>{desc}</div>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Arrows quick legend */}
      <div className="two-col">
        <div className="card">
          <h3 style={{ margin: "0 0 10px", fontSize: 15.5 }}>Which Button Do I Tap?</h3>
          <div className="list-row">
            <span className="pill pill-brand">
              <ArrowDownLeft size={13} /> They Owe Me
            </span>
            <span style={{ fontSize: 12.5, color: "var(--ink-secondary)", textAlign: "right" }}>
              You paid for your friend. They need to pay you back.
            </span>
          </div>
          <div className="list-row">
            <span className="pill pill-debt">
              <ArrowUpRight size={13} /> I Owe Them
            </span>
            <span style={{ fontSize: 12.5, color: "var(--ink-secondary)", textAlign: "right" }}>
              Your friend paid for you. You need to pay them back.
            </span>
          </div>
          <div className="list-row">
            <span className="pill pill-info">
              <Users size={13} /> Groups
            </span>
            <span style={{ fontSize: 12.5, color: "var(--ink-secondary)", textAlign: "right" }}>
              Divide one big bill (trip, room, dinner) equally among everyone.
            </span>
          </div>
          <div className="list-row">
            <span className="pill pill-warn">
              <Award size={13} /> Rewards
            </span>
            <span style={{ fontSize: 12.5, color: "var(--ink-secondary)", textAlign: "right" }}>
              Pay back on time all month to keep a clean streak and earn badges.
            </span>
          </div>
        </div>

        {/* Trust Score Colors */}
        <div className="card">
          <h3 style={{ margin: "0 0 10px", fontSize: 15.5 }}>What Do the Score Colors Mean?</h3>
          <p style={{ margin: "0 0 10px", fontSize: 12.5, color: "var(--ink-muted)" }}>
            Only people in your friend circle can see this score—never strangers.
          </p>
          <div className="list-row">
            <span className="pill pill-brand">
              <ShieldCheck size={12} /> 85 – 100 · Trusted
            </span>
            <span style={{ fontSize: 12.5, color: "var(--ink-secondary)" }}>Always pays back on time.</span>
          </div>
          <div className="list-row">
            <span className="pill pill-warn">60 – 84 · Steady</span>
            <span style={{ fontSize: 12.5, color: "var(--ink-secondary)" }}>Normal, mostly reliable.</span>
          </div>
          <div className="list-row">
            <span className="pill pill-debt">
              <AlertTriangle size={12} /> Below 60 · Caution
            </span>
            <span style={{ fontSize: 12.5, color: "var(--ink-secondary)" }}>Has late or unpaid bills.</span>
          </div>
        </div>
      </div>

      {/* Status Labels */}
      <div className="card">
        <h3 style={{ margin: "0 0 10px", fontSize: 15.5 }}>Status Labels Explained</h3>
        {STATUS_ITEMS.map((item) => (
          <div key={item.label} className="list-row" style={{ alignItems: "flex-start" }}>
            <span className={item.pill} style={{ flexShrink: 0 }}>
              {item.label}
            </span>
            <span style={{ fontSize: 12.5, color: "var(--ink-secondary)", textAlign: "right", maxWidth: 420 }}>
              {item.desc}
            </span>
          </div>
        ))}
      </div>

      {/* Simple Word Dictionary */}
      <div className="card">
        <h3 style={{ margin: "0 0 12px", fontSize: 15.5 }}>Common Words You Might See</h3>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
            gap: 10,
          }}
        >
          {WORD_GUIDE.map(({ icon: Icon, word, meaning }) => (
            <div
              key={word}
              style={{
                display: "flex",
                gap: 10,
                padding: 12,
                borderRadius: 12,
                background: "var(--surface)",
                border: "1px solid var(--border)",
              }}
            >
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 9,
                  background: "var(--surface-subtle)",
                  color: "var(--brand-dark)",
                  display: "grid",
                  placeItems: "center",
                  flexShrink: 0,
                }}
              >
                <Icon size={16} />
              </div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700 }}>{word}</div>
                <div style={{ fontSize: 12, color: "var(--ink-secondary)", lineHeight: 1.4, marginTop: 2 }}>
                  {meaning}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Mini Illustration: Debt Simplification */}
      <div className="card" style={{ background: "var(--surface-subtle)" }}>
        <h3 style={{ margin: "0 0 8px", fontSize: 15 }}>Example: Why Fewer Payments Help</h3>
        <p style={{ margin: "0 0 12px", fontSize: 12.5, color: "var(--ink-secondary)" }}>
          If <strong>Rohan</strong> owes <strong>Manas ₹600</strong>, and <strong>Priya</strong> owes{" "}
          <strong>Rohan ₹600</strong>, nobody needs to send money twice!
        </p>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexWrap: "wrap",
            gap: 10,
            background: "var(--surface-card)",
            border: "1px solid var(--border)",
            borderRadius: 12,
            padding: 14,
            fontSize: 13.5,
            fontWeight: 700,
          }}
        >
          <span className="pill pill-info">Priya</span>
          <ArrowRight size={16} color="var(--brand-dark)" />
          <span className="mono" style={{ color: "var(--brand-dark)" }}>
            ₹600
          </span>
          <ArrowRight size={16} color="var(--brand-dark)" />
          <span className="pill pill-brand">Manas</span>
          <span style={{ fontSize: 12, fontWeight: 500, color: "var(--ink-muted)" }}>
            (Rohan is already even!)
          </span>
        </div>
      </div>
    </div>
  );
}
