import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Banknote,
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Home,
  Lock,
  Pencil,
  Send,
  ShieldAlert,
  ShoppingBag,
  Tag,
  Utensils,
  X,
  XCircle,
} from "lucide-react";
import { createIdempotencyKey, formatINR } from "../api.js";
import { buildUpiUrl } from "./ProfileDrawer.jsx";
import InfoTip, { NoteTermHints } from "./InfoTip.jsx";

const CATEGORIES = [
  { id: "Food", icon: Utensils },
  { id: "Travel", icon: Car },
  { id: "Rent", icon: Home },
  { id: "Cash", icon: Banknote },
  { id: "Shopping", icon: ShoppingBag },
  { id: "Other", icon: Tag },
];
const QUICK_AMOUNTS = [50, 100, 250, 500, 1000];

function initials(name = "") {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

function statusMeta(status, isMine, settleRequestedBy, currentUserId, friendFirst) {
  switch (status) {
    case "PENDING":
      return isMine
        ? { label: `Waiting for ${friendFirst}`, cls: "pill pill-warn", step: 1 }
        : { label: "Needs your OK", cls: "pill pill-warn", step: 1 };
    case "CONFIRMED":
      return { label: "Agreed", cls: "pill pill-brand", step: 2 };
    case "DISPUTED":
      return { label: "Checking amount", cls: "pill pill-debt", step: 2 };
    case "SETTLE_REQUESTED":
      return settleRequestedBy === currentUserId
        ? { label: `Waiting for ${friendFirst}`, cls: "pill pill-warn", step: 2.5 }
        : { label: "Paid? Check", cls: "pill pill-warn", step: 2.5 };
    case "SETTLED":
      return { label: "Done", cls: "pill pill-muted", step: 3 };
    case "CANCELLED":
      return { label: "Removed", cls: "pill pill-muted", step: 0 };
    default:
      return { label: status, cls: "pill pill-muted", step: 0 };
  }
}

function ProgressDots({ step }) {
  if (step <= 0) return null;
  const labels = ["Sent", "Agreed", "Done"];
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 9, fontSize: 10.5, fontWeight: 700 }}>
      {labels.map((lbl, idx) => {
        const done = step >= idx + 1;
        const active = step >= idx + 0.5 && !done;
        return (
          <React.Fragment key={lbl}>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                color: done ? "var(--brand-dark)" : active ? "var(--warn-dark)" : "var(--ink-muted)",
              }}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: "50%",
                  background: done ? "var(--brand)" : active ? "var(--warn)" : "var(--border-strong)",
                }}
              />
              {lbl}
            </span>
            {idx < 2 && <span style={{ flex: 1, height: 1, background: done ? "var(--brand-border)" : "var(--border)" }} />}
          </React.Fragment>
        );
      })}
    </div>
  );
}

export default function ChatLedger({
  friend,
  entries,
  messages = [],
  currentUserId,
  onCreateEntry,
  onEditEntry,
  onSendMessage,
  onEntryAction,
  onOpenFriendProfile,
  onBackMobile,
}) {
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState(null);
  const [chatText, setChatText] = useState("");
  const [sendingChat, setSendingChat] = useState(false);
  const [direction, setDirection] = useState("THEY_OWE_ME");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("Food");
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const [unreadBelow, setUnreadBelow] = useState(0);
  const scrollRef = useRef(null);
  const nearBottomRef = useRef(true);
  const prevLenRef = useRef(0);
  const prevFriendRef = useRef(null);

  const scrollToBottom = (behavior = "smooth") => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    setUnreadBelow(0);
    setShowScrollBtn(false);
    nearBottomRef.current = true;
  };

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const isNear = distanceFromBottom < 140;
    nearBottomRef.current = isNear;
    setShowScrollBtn(!isNear);
    if (isNear) setUnreadBelow(0);
  };

  const totalCount = entries.length + messages.length;
  const activeFriendId = friend?.user?.id || null;

  useEffect(() => {
    if (!activeFriendId) return;
    if (prevFriendRef.current !== activeFriendId) {
      prevFriendRef.current = activeFriendId;
      prevLenRef.current = totalCount;
      // Instant jump to latest message when switching chats.
      requestAnimationFrame(() => scrollToBottom("auto"));
      return;
    }
    if (totalCount > prevLenRef.current) {
      const added = totalCount - prevLenRef.current;
      prevLenRef.current = totalCount;
      if (nearBottomRef.current) {
        requestAnimationFrame(() => scrollToBottom("smooth"));
      } else {
        setUnreadBelow((n) => n + added);
        setShowScrollBtn(true);
      }
    } else {
      prevLenRef.current = totalCount;
    }
  }, [activeFriendId, totalCount]);

  if (!friend) {
    return (
      <div className="empty-state">
        <div>
          <h3 style={{ margin: "0 0 6px", color: "var(--ink)" }}>Select a friend to open their ledger</h3>
          <p style={{ margin: 0, fontSize: 13.5 }}>
            Every expense uses mutual confirmation before it counts toward balances or cycles.
          </p>
        </div>
      </div>
    );
  }

  const openComposer = (dir) => {
    setEditingEntryId(null);
    setAmount("");
    setNote("");
    setDirection(dir);
    setComposerOpen(true);
  };

  const openEditComposer = (entry) => {
    setEditingEntryId(entry.id);
    setDirection(entry.theyOweMe ? "THEY_OWE_ME" : "I_OWE_THEM");
    setAmount(String(entry.amountPaise / 100));
    setCategory(entry.category);
    setNote(entry.note || "");
    setComposerOpen(true);
  };

  const submit = async (e) => {
    e.preventDefault();
    const numeric = Number(amount);
    if (!Number.isFinite(numeric) || numeric < 1) return;
    setSending(true);
    try {
      if (editingEntryId) {
        await onEditEntry(editingEntryId, {
          amountRupees: numeric,
          category,
          note: note.trim(),
        });
      } else {
        await onCreateEntry(
          {
            friendId: friend.user.id,
            direction,
            amountRupees: numeric,
            category,
            note: note.trim(),
          },
          createIdempotencyKey()
        );
      }
      setAmount("");
      setNote("");
      setEditingEntryId(null);
      setComposerOpen(false);
    } finally {
      setSending(false);
    }
  };

  const handleSendChat = async (e) => {
    e.preventDefault();
    const trimmed = chatText.trim();
    if (!trimmed || !onSendMessage) return;
    setSendingChat(true);
    try {
      await onSendMessage(friend.user.id, trimmed);
      setChatText("");
    } finally {
      setSendingChat(false);
    }
  };

  const handleDispute = (entryId) => {
    const reason = window.prompt("Optional reason for flagging this amount:");
    if (reason === null) return;
    onEntryAction(entryId, "dispute", reason);
  };

  const timeline = [
    ...entries.map((item) => ({ kind: "entry", id: `e-${item.id}`, createdAt: item.createdAt, item })),
    ...messages.map((item) => ({ kind: "msg", id: `m-${item.id}`, createdAt: item.createdAt, item })),
  ].sort((a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0) || a.id.localeCompare(b.id));

  const rel = friend.reliability;
  const lowScore = rel.score < 60;
  const net = friend.netPaise;
  const upiUrl = buildUpiUrl({
    upiId: friend.user.upiId,
    name: friend.user.name,
    amountPaise: net < 0 ? Math.abs(net) : 0,
    note: `Settle with ${friend.user.name} via TrustLedger`,
  });

  return (
    <>
      <div className="chat-header">
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button
            type="button"
            className="btn-icon"
            onClick={onBackMobile}
            aria-label="Back to friends"
            style={{ display: "none" }}
            id="back-mobile-btn"
          >
            <ArrowLeft size={18} />
          </button>
          <button
            type="button"
            className="header-profile-btn"
            onClick={onOpenFriendProfile}
            title="View profile, reliability score & payment details"
          >
            <div className={`avatar ${rel.tier.toLowerCase()}`}>{initials(friend.user.name)}</div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                <strong style={{ fontSize: 15.5 }}>{friend.user.name}</strong>
                <span className={lowScore ? "pill pill-debt" : rel.score >= 85 ? "pill pill-brand" : "pill pill-warn"}>
                  {rel.score} · {rel.tier}
                </span>
                <ChevronRight size={15} color="var(--ink-muted)" />
              </div>
              <div style={{ fontSize: 12, color: "var(--ink-muted)", marginTop: 1 }}>
                @{friend.user.handle} · {friend.user.upiId ? friend.user.upiId : "Tap for profile & payment info"}
              </div>
            </div>
          </button>
        </div>

        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: 10.5, color: "var(--ink-muted)", fontWeight: 700 }}>NET BALANCE</div>
          <div
            className="mono"
            style={{
              fontSize: 17.5,
              fontWeight: 700,
              color: net > 0 ? "var(--brand-dark)" : net < 0 ? "var(--debt-dark)" : "var(--ink-muted)",
            }}
          >
            {net === 0 ? "₹0 Settled" : net > 0 ? `Owes you ${formatINR(net)}` : `You owe ${formatINR(net)}`}
          </div>
        </div>
      </div>

      {lowScore && (
        <div className="warn-banner">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <AlertTriangle size={16} />
            <span>
              Caution: {friend.user.name}&apos;s score is <strong>{rel.score}/100</strong> ({rel.overdueConfirmed}{" "}
              overdue, {rel.disputed} disputed).
            </span>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenFriendProfile}>
            View Details
          </button>
        </div>
      )}

      <div className="chat-scroll" ref={scrollRef} onScroll={handleScroll}>
        {timeline.length === 0 ? (
          <div className="empty-state" style={{ padding: 24 }}>
            <p style={{ margin: 0, fontSize: 13.5 }}>
              No messages or entries with <strong>{friend.user.name}</strong> yet. Say hi or tap below to log a cash split.
            </p>
          </div>
        ) : (
          timeline.map((row) => {
            if (row.kind === "msg") {
              const m = row.item;
              return (
                <motion.div
                  key={row.id}
                  className={`entry-row ${m.isMine ? "mine" : ""}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.14 }}
                >
                  <div
                    style={{
                      maxWidth: "min(360px, 82%)",
                      padding: "9px 13px",
                      borderRadius: m.isMine ? "16px 16px 4px 16px" : "16px 16px 16px 4px",
                      background: m.isMine ? "var(--brand-dark)" : "var(--surface-card)",
                      color: m.isMine ? "#fff" : "var(--ink)",
                      border: m.isMine ? "none" : "1px solid var(--border)",
                      fontSize: 13.5,
                      lineHeight: 1.42,
                      boxShadow: "var(--shadow-sm)",
                    }}
                  >
                    <div>{m.text}</div>
                    <div
                      style={{
                        fontSize: 10,
                        marginTop: 3,
                        textAlign: "right",
                        opacity: m.isMine ? 0.78 : 0.55,
                      }}
                    >
                      {new Date(m.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                    </div>
                  </div>
                </motion.div>
              );
            }

            const entry = row.item;
            const friendFirst = friend.user.name.split(" ")[0];
            const st = statusMeta(entry.status, entry.isMine, entry.settleRequestedBy, currentUserId, friendFirst);
            const canConfirm = entry.status === "PENDING" && !entry.isMine;
            const canEdit = entry.status === "PENDING" && entry.isMine;
            const canCancel = entry.status === "PENDING" && entry.isMine;
            const canRequestSettle = ["CONFIRMED", "DISPUTED"].includes(entry.status);
            const canConfirmSettle =
              entry.status === "SETTLE_REQUESTED" && entry.settleRequestedBy !== currentUserId;
            // Creator edits/undoes their own pending entry instead of flagging it "Not right".
            const canDispute =
              (entry.status === "PENDING" && !entry.isMine) ||
              ["CONFIRMED", "SETTLE_REQUESTED"].includes(entry.status);

            return (
              <motion.div
                key={row.id}
                className={`entry-row ${entry.isMine ? "mine" : ""}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18 }}
              >
                <div className={`entry-card ${entry.theyOweMe ? "credit" : "debit"}`}>
                  {entry.editedAt && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 5,
                        background: "var(--warn-soft)",
                        color: "var(--warn-dark)",
                        border: "1px solid var(--warn-border)",
                        borderRadius: 8,
                        padding: "3px 8px",
                        fontSize: 10.5,
                        fontWeight: 700,
                        marginBottom: 8,
                      }}
                    >
                      <Pencil size={11} />
                      Edited{" "}
                      {new Date(entry.editedAt).toLocaleString("en-IN", {
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                      {entry.editCount > 1 ? ` (${entry.editCount}×)` : ""}
                    </div>
                  )}

                  <div className="entry-top">
                    <div>
                      <div
                        style={{
                          fontSize: 11.5,
                          fontWeight: 700,
                          color: entry.theyOweMe ? "var(--brand-dark)" : "var(--debt-dark)",
                        }}
                      >
                        {entry.theyOweMe ? `${friend.user.name} owes you` : `You owe ${friend.user.name}`}
                      </div>
                      <div className="entry-amount mono">{formatINR(entry.amountPaise)}</div>
                    </div>
                    <span className={st.cls}>{st.label}</span>
                  </div>

                  <ProgressDots step={st.step} />

                  {entry.note && (
                    <>
                      <div className="entry-note">
                        <Lock size={12} style={{ marginTop: 3, flexShrink: 0, opacity: 0.65 }} />
                        <span>{entry.note}</span>
                        <InfoTip
                          text="Private note — only you and this friend can read this."
                          label="About this note"
                          align="right"
                        />
                      </div>
                      <NoteTermHints note={entry.note} />
                    </>
                  )}

                  {(canConfirm || canEdit || canCancel || canRequestSettle || canConfirmSettle || canDispute) && (
                    <div className="entry-actions">
                      {canConfirm && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => onEntryAction(entry.id, "confirm")}
                        >
                          <CheckCircle2 size={13} /> Looks right
                        </button>
                      )}
                      {canConfirmSettle && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => onEntryAction(entry.id, "confirm_settle")}
                        >
                          <CheckCircle2 size={13} /> Yes, got it
                        </button>
                      )}
                      {canRequestSettle && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => onEntryAction(entry.id, "request_settle")}
                        >
                          {entry.theyOweMe ? "Mark received" : "I paid"}
                        </button>
                      )}
                      {canDispute && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ color: "var(--debt-dark)" }}
                          onClick={() => handleDispute(entry.id)}
                        >
                          <ShieldAlert size={13} /> Not right
                        </button>
                      )}
                      {canEdit && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => openEditComposer(entry)}
                        >
                          <Pencil size={13} /> Edit
                        </button>
                      )}
                      {canCancel && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => onEntryAction(entry.id, "cancel")}
                        >
                          <XCircle size={13} /> Undo
                        </button>
                      )}
                    </div>
                  )}

                  <div className="entry-foot">
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                      {entry.category} · Cycle {entry.cycleKey}
                      <InfoTip
                        text="This month's group of expenses. Everything resets fresh next month."
                        label="What is a cycle?"
                        align="left"
                      />
                    </span>
                    <span>
                      {new Date(entry.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                    </span>
                  </div>
                </div>
              </motion.div>
            );
          })
        )}
      </div>

      {/* Bottom Chat Input + GPay-Style Action Dock */}
      <AnimatePresence>
        {showScrollBtn && (
          <motion.button
            type="button"
            className="scroll-bottom-btn"
            aria-label="Scroll to latest"
            onClick={() => scrollToBottom("smooth")}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
          >
            <ChevronDown size={20} />
            {unreadBelow > 0 && <span className="scroll-bottom-badge">{unreadBelow}</span>}
          </motion.button>
        )}
      </AnimatePresence>

      <div className="action-dock-wrap">
        <AnimatePresence>
          {composerOpen && (
            <motion.form
              className="composer-sheet"
              onSubmit={submit}
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 14, scale: 0.97 }}
              transition={{ duration: 0.18 }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <strong style={{ fontSize: 14.5 }}>
                  {editingEntryId
                    ? "Edit pending entry"
                    : direction === "THEY_OWE_ME"
                    ? `${friend.user.name.split(" ")[0]} owes you`
                    : `You owe ${friend.user.name.split(" ")[0]}`}
                </strong>
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => {
                    setComposerOpen(false);
                    setEditingEntryId(null);
                  }}
                  aria-label="Close"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="amount-hero">
                <span>₹</span>
                <input
                  type="number"
                  min="1"
                  step="1"
                  required
                  autoFocus
                  placeholder="0"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="mono"
                />
              </div>

              <div className="chip-row">
                {QUICK_AMOUNTS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    className={`chip mono ${Number(amount) === amt ? "active" : ""}`}
                    onClick={() => setAmount(String(amt))}
                  >
                    ₹{amt}
                  </button>
                ))}
              </div>

              <div className="chip-row">
                {CATEGORIES.map(({ id, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    className={`chip ${category === id ? "active" : ""}`}
                    onClick={() => setCategory(id)}
                  >
                    <Icon size={12} /> {id}
                  </button>
                ))}
              </div>

              <input
                className="input"
                type="text"
                maxLength={240}
                placeholder="Short note (e.g., Dinner bill, shared auto ride)"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                style={{ marginBottom: 12 }}
              />

              <button
                className={`btn ${direction === "THEY_OWE_ME" ? "btn-primary" : "btn-danger"}`}
                type="submit"
                disabled={sending}
                style={{ width: "100%" }}
              >
                <Send size={15} />{" "}
                {sending ? "Saving..." : editingEntryId ? "Save Changes" : "Send Confirmation Request"}
              </button>
            </motion.form>
          )}
        </AnimatePresence>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 7,
            width: "100%",
            maxWidth: 640,
            pointerEvents: "auto",
          }}
        >
          <form
            onSubmit={handleSendChat}
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              gap: 6,
              background: "var(--surface-card)",
              border: "1px solid var(--border-strong)",
              borderRadius: 999,
              padding: "5px 6px 5px 14px",
              boxShadow: "var(--shadow-md)",
            }}
          >
            <input
              type="text"
              maxLength={500}
              placeholder={`Message ${friend.user.name.split(" ")[0]}...`}
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              style={{
                flex: 1,
                border: "none",
                background: "transparent",
                outline: "none",
                fontSize: 13.5,
                color: "var(--ink)",
              }}
            />
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              style={{ borderRadius: 999, padding: "7px 12px" }}
              disabled={sendingChat || !chatText.trim()}
              aria-label="Send message"
            >
              <Send size={14} />
            </button>
          </form>

          <div className="action-dock">
            <button type="button" className="dock-btn request" onClick={() => openComposer("THEY_OWE_ME")}>
              <ArrowDownLeft size={16} /> They Owe Me
            </button>
            <button type="button" className="dock-btn owe" onClick={() => openComposer("I_OWE_THEM")}>
              <ArrowUpRight size={16} /> I Owe Them
            </button>
            {net < 0 && upiUrl && (
              <a href={upiUrl} className="dock-btn pay" title="Open GPay / UPI app with exact balance">
                <ExternalLink size={14} /> Pay {formatINR(net)}
              </a>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
