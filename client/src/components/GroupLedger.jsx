import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ExternalLink,
  Plus,
  Send,
  Users,
  X,
} from "lucide-react";
import { formatINR } from "../api.js";
import { buildUpiUrl } from "./ProfileDrawer.jsx";
import InfoTip from "./InfoTip.jsx";

const CATEGORIES = ["Food", "Travel", "Rent", "Cash", "Shopping", "Other"];
const QUICK_AMOUNTS = [200, 500, 1000, 2000, 4000];

export default function GroupLedger({ group, entries, currentUserId, onSplit, onEntryAction, onBackMobile }) {
  const [composerOpen, setComposerOpen] = useState(false);
  const [totalRupees, setTotalRupees] = useState("");
  const [category, setCategory] = useState("Food");
  const [note, setNote] = useState("");
  const [includeMe, setIncludeMe] = useState(true);
  const [selectedIds, setSelectedIds] = useState([]);
  const [sending, setSending] = useState(false);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const scrollRef = useRef(null);
  const prevGroupRef = useRef(null);

  const scrollToBottom = (behavior = "smooth") => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    setShowScrollBtn(false);
  };

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    setShowScrollBtn(el.scrollHeight - el.scrollTop - el.clientHeight > 140);
  };

  useEffect(() => {
    if (!group?.id) return;
    if (prevGroupRef.current !== group.id) {
      prevGroupRef.current = group.id;
      requestAnimationFrame(() => scrollToBottom("auto"));
    } else if (!showScrollBtn) {
      requestAnimationFrame(() => scrollToBottom("smooth"));
    }
  }, [group?.id, entries.length]);

  if (!group) {
    return (
      <div className="empty-state">
        <div>
          <h3 style={{ margin: "0 0 6px", color: "var(--ink)" }}>Select or create a group</h3>
          <p style={{ margin: 0, fontSize: 13.5 }}>
            Split dinners, trips, and rent equally across friends with automatic mutual confirmation.
          </p>
        </div>
      </div>
    );
  }

  const otherMembers = group.members.filter((m) => m.id !== currentUserId);
  const activeIds = selectedIds.length > 0 ? selectedIds.filter((id) => otherMembers.some((m) => m.id === id)) : otherMembers.map((m) => m.id);
  const divisor = Math.max(1, activeIds.length + (includeMe ? 1 : 0));
  const perPerson = Number(totalRupees) >= 2 ? Math.floor((Number(totalRupees) * 100) / divisor) : 0;

  const toggleMember = (id) => {
    const base = selectedIds.length > 0 ? selectedIds : otherMembers.map((m) => m.id);
    if (base.includes(id)) {
      if (base.length <= 1) return; // Keep at least one other member selected
      setSelectedIds(base.filter((x) => x !== id));
    } else {
      setSelectedIds([...base, id]);
    }
  };

  const submitSplit = async (e) => {
    e.preventDefault();
    if (Number(totalRupees) < 2) return;
    setSending(true);
    try {
      await onSplit(group.id, {
        totalRupees: Number(totalRupees),
        category,
        note: note.trim(),
        memberIds: activeIds,
        includeMe,
      });
      setTotalRupees("");
      setNote("");
      setSelectedIds([]);
      setIncludeMe(true);
      setComposerOpen(false);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <div className="chat-header">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button
            type="button"
            className="btn-icon"
            onClick={onBackMobile}
            aria-label="Back"
            style={{ display: "none" }}
            id="group-back-btn"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="avatar group">
            <Users size={18} />
          </div>
          <div>
            <strong style={{ fontSize: 16 }}>{group.name}</strong>
            <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>
              {group.members.map((m) => m.name.split(" ")[0]).join(", ")}
              {group.description ? ` · ${group.description}` : ""}
            </div>
          </div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: "var(--ink-muted)" }}>YOUR GROUP NET</div>
          <div
            className="mono"
            style={{
              fontSize: 18,
              fontWeight: 700,
              color: group.myNetPaise > 0 ? "var(--brand-dark)" : group.myNetPaise < 0 ? "var(--debt-dark)" : "var(--ink)",
            }}
          >
            {group.myNetPaise === 0
              ? "₹0 Settled"
              : group.myNetPaise > 0
              ? `+${formatINR(group.myNetPaise)}`
              : `-${formatINR(group.myNetPaise)}`}
          </div>
        </div>
      </div>

      <div className="chat-scroll" ref={scrollRef} onScroll={handleScroll}>
        {/* Group simplified settlement plan */}
        {group.simplifiedTransfers.length > 0 && (
          <div className="card" style={{ padding: "14px 16px" }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--ink-muted)", marginBottom: 8, display: "flex", alignItems: "center", gap: 5 }}>
              GROUP SETTLEMENT PLAN
              <InfoTip
                text="Minimum transfers needed to clear all confirmed expenses in this group."
                label="What is the group settlement plan?"
                align="left"
              />
            </div>
            {group.simplifiedTransfers.map((t, idx) => {
              const iAmPayer = t.from.id === currentUserId;
              const upi = buildUpiUrl({
                upiId: t.to.upiId,
                name: t.to.name,
                amountPaise: t.amountPaise,
                note: `${group.name} settlement`,
              });
              return (
                <div key={idx} className="list-row" style={{ padding: "7px 0" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
                    <strong>{iAmPayer ? "You" : t.from.name}</strong>
                    <ArrowRight size={13} color="var(--ink-muted)" />
                    <strong>{t.to.id === currentUserId ? "You" : t.to.name}</strong>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span className="mono" style={{ fontWeight: 700, color: "var(--brand-dark)" }}>
                      {formatINR(t.amountPaise)}
                    </span>
                    {iAmPayer && upi && (
                      <a href={upi} className="btn btn-info btn-sm">
                        <ExternalLink size={12} /> UPI
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {entries.length === 0 ? (
          <div className="empty-state" style={{ padding: 24 }}>
            <p style={{ margin: 0, fontSize: 13.5 }}>No splits in this group yet. Tap <strong>Split Expense</strong> below.</p>
          </div>
        ) : (
          entries.map((entry) => {
            const isMine = entry.createdBy === currentUserId;
            const canConfirm = entry.status === "PENDING" && !isMine && entry.debtor === currentUserId;
            return (
              <motion.div
                key={entry.id}
                className={`entry-row ${isMine ? "mine" : ""}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <div className={`entry-card ${entry.creditor === currentUserId ? "credit" : "debit"}`}>
                  <div className="entry-top">
                    <div>
                      <div style={{ fontSize: 11.5, fontWeight: 700, color: "var(--ink-secondary)" }}>
                        {entry.debtorName} owes {entry.creditorName}
                      </div>
                      <div className="entry-amount mono">{formatINR(entry.amountPaise)}</div>
                    </div>
                    <span className="pill pill-muted">{entry.status}</span>
                  </div>
                  {entry.note && <div className="entry-note">{entry.note}</div>}
                  {canConfirm && (
                    <div className="entry-actions">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => onEntryAction(entry.id, "confirm")}
                      >
                        Confirm Share
                      </button>
                    </div>
                  )}
                  <div className="entry-foot">
                    <span>{entry.category}</span>
                    <span>{new Date(entry.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
                  </div>
                </div>
              </motion.div>
            );
          })
        )}
      </div>

      <AnimatePresence>
        {showScrollBtn && (
          <motion.button
            type="button"
            className="scroll-bottom-btn"
            style={{ bottom: 86 }}
            aria-label="Scroll to latest"
            onClick={() => scrollToBottom("smooth")}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
          >
            <ChevronDown size={20} />
          </motion.button>
        )}
      </AnimatePresence>

      <div className="action-dock-wrap">
        <AnimatePresence>
          {composerOpen && (
            <motion.form
              className="composer-sheet"
              onSubmit={submitSplit}
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 14, scale: 0.97 }}
              transition={{ duration: 0.18 }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong style={{ fontSize: 14.5 }}>
                  Split with {activeIds.length} member(s){includeMe ? " + you" : ""}
                </strong>
                <button type="button" className="btn-icon" onClick={() => setComposerOpen(false)}>
                  <X size={16} />
                </button>
              </div>
              <div className="chip-row" style={{ marginTop: 8, marginBottom: 4 }}>
                <button
                  type="button"
                  className={`chip ${includeMe ? "active" : ""}`}
                  onClick={() => setIncludeMe((v) => !v)}
                >
                  You
                </button>
                {otherMembers.map((m) => {
                  const on = activeIds.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      className={`chip ${on ? "active" : ""}`}
                      onClick={() => toggleMember(m.id)}
                    >
                      {m.name.split(" ")[0]}
                    </button>
                  );
                })}
              </div>
              <div className="amount-hero">
                <span>₹</span>
                <input
                  type="number"
                  min="2"
                  step="1"
                  required
                  autoFocus
                  placeholder="0"
                  value={totalRupees}
                  onChange={(e) => setTotalRupees(e.target.value)}
                  className="mono"
                />
                {perPerson > 0 && (
                  <span className="pill pill-brand">{formatINR(perPerson)} / person</span>
                )}
              </div>
              <div className="chip-row">
                {QUICK_AMOUNTS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    className={`chip mono ${Number(totalRupees) === amt ? "active" : ""}`}
                    onClick={() => setTotalRupees(String(amt))}
                  >
                    ₹{amt}
                  </button>
                ))}
              </div>
              <div className="chip-row">
                {CATEGORIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`chip ${category === c ? "active" : ""}`}
                    onClick={() => setCategory(c)}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <input
                className="input"
                placeholder="What was this for? (e.g., Goa villa, scooter rent)"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                style={{ marginBottom: 12 }}
              />
              <button className="btn btn-primary" type="submit" disabled={sending} style={{ width: "100%" }}>
                <Send size={15} /> {sending ? "Splitting..." : "Send Split Requests"}
              </button>
            </motion.form>
          )}
        </AnimatePresence>

        <div className="action-dock">
          <button type="button" className="dock-btn request" onClick={() => setComposerOpen((o) => !o)}>
            <Plus size={16} /> Split Expense in {group.name}
          </button>
        </div>
      </div>
    </>
  );
}
