import React, { useState } from "react";
import { HelpCircle } from "lucide-react";

export default function InfoTip({ text, label = "More info", align = "center" }) {
  const [open, setOpen] = useState(false);

  return (
    <span
      className="info-tip-wrap"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        className="info-tip-btn"
        aria-label={label}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
      >
        <HelpCircle size={13} />
      </button>
      {open && (
        <span className={`info-tip-bubble ${align}`} role="tooltip">
          {text}
        </span>
      )}
    </span>
  );
}

const TERM_GLOSSARY = [
  { match: /auto\s*fare/i, label: "Auto fare", tip: "Money paid for an auto-rickshaw (local three-wheeler taxi) ride." },
  { match: /cab\s*fare/i, label: "Cab fare", tip: "Money paid for a taxi or car ride." },
  { match: /deposit/i, label: "Deposit", tip: "Advance money paid to book a room or item, usually returned later." },
  { match: /split/i, label: "Split", tip: "One total bill shared between two or more people." },
  { match: /\bmalhar\b/i, label: "Malhar", tip: "Name of the restaurant where this bill was paid." },
  { match: /\bgpay\b/i, label: "GPay", tip: "Google Pay — a phone app used to send money straight from a bank." },
  { match: /\bupi\b/i, label: "UPI", tip: "Instant bank-to-bank phone payment used in India (like GPay or PhonePe)." },
];

export function NoteTermHints({ note = "" }) {
  const hits = TERM_GLOSSARY.filter((t) => t.match.test(note));
  if (hits.length === 0) return null;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
      {hits.map((h) => (
        <span key={h.label} className="pill pill-info" style={{ fontSize: 10.5, padding: "2px 7px" }}>
          {h.label}
          <InfoTip text={h.tip} label={`What is ${h.label}?`} align="left" />
        </span>
      ))}
    </div>
  );
}
