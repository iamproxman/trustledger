import React from "react";
import {
  Check,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Plus,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { formatINR } from "../api.js";

function initials(name = "") {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

export default function Sidebar({
  user,
  friends,
  groups,
  incoming,
  outgoing,
  activeView,
  selectedFriendId,
  selectedGroupId,
  onSelectView,
  onSelectFriend,
  onSelectGroup,
  onOpenAddFriend,
  onOpenCreateGroup,
  onOpenOwnProfile,
  onRespondRequest,
  onLogout,
  hiddenOnMobile,
}) {
  return (
    <aside className={`sidebar ${hiddenOnMobile ? "hide-mobile" : ""}`}>
      <div className="sidebar-header">
        <div className="brand-row">
          <div className="brand-badge">
            <ShieldCheck size={17} />
          </div>
          TrustLedger
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button
            type="button"
            className="btn-icon rail"
            onClick={() => onSelectView("guide")}
            title="Simple App Guide"
            aria-label="Open simple app guide"
            style={{ color: activeView === "guide" ? "#5eead4" : undefined }}
          >
            <HelpCircle size={17} />
          </button>
          <button type="button" className="btn btn-rail btn-sm" onClick={onOpenAddFriend}>
            <UserPlus size={13} /> Add
          </button>
        </div>
      </div>

      <div className="nav-tabs">
        <button
          type="button"
          className={`nav-tab ${activeView === "ledger" ? "active" : ""}`}
          onClick={() => onSelectView("ledger")}
        >
          <MessageSquare size={14} /> Circle
        </button>
        <button
          type="button"
          className={`nav-tab ${activeView === "groups" ? "active" : ""}`}
          onClick={() => onSelectView("groups")}
        >
          <Users size={14} /> Groups
        </button>
        <button
          type="button"
          className={`nav-tab ${activeView === "summary" ? "active" : ""}`}
          onClick={() => onSelectView("summary")}
        >
          <LayoutDashboard size={14} /> Summary
        </button>
      </div>

      <div className="sidebar-scroll">
        {incoming.length > 0 && (
          <>
            <div className="section-head">
              <span className="section-label">Requests ({incoming.length})</span>
            </div>
            {incoming.map((req) => (
              <div
                key={req.friendshipId}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "8px 10px",
                  borderRadius: 12,
                  background: "rgba(217, 119, 6, 0.16)",
                  border: "1px solid rgba(240, 202, 125, 0.3)",
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{req.user.name}</div>
                  <div style={{ fontSize: 11, color: "var(--rail-muted)" }}>@{req.user.handle}</div>
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  aria-label="Accept request"
                  onClick={() => onRespondRequest(req.friendshipId, "accept")}
                >
                  <Check size={14} />
                </button>
                <button
                  type="button"
                  className="btn btn-rail btn-sm"
                  aria-label="Reject request"
                  onClick={() => onRespondRequest(req.friendshipId, "reject")}
                >
                  <X size={14} />
                </button>
              </div>
            ))}
          </>
        )}

        <div className="section-head">
          <span className="section-label">Circle ({friends.length})</span>
        </div>
        {friends.length === 0 ? (
          <div style={{ padding: "14px 10px", fontSize: 12.5, color: "var(--rail-muted)", textAlign: "center" }}>
            No friends yet. Tap <strong>Add</strong> to invite someone.
          </div>
        ) : (
          friends.map((f) => {
            const isActive = activeView === "ledger" && selectedFriendId === f.user.id;
            const net = f.netPaise;
            const tierCls = f.reliability.tier.toLowerCase();
            return (
              <button
                key={f.friendshipId}
                type="button"
                className={`friend-row ${isActive ? "active" : ""}`}
                onClick={() => onSelectFriend(f.user.id)}
              >
                <div className={`avatar ${tierCls}`}>{initials(f.user.name)}</div>
                <div className="friend-meta">
                  <div className="friend-name">
                    <span>{f.user.name}</span>
                    {f.actionRequired > 0 && (
                      <span className="rail-score steady">{f.actionRequired}</span>
                    )}
                  </div>
                  <div className="friend-sub">
                    <span>@{f.user.handle}</span>
                    <span className={`rail-score ${tierCls}`}>{f.reliability.score}</span>
                  </div>
                </div>
                <div
                  className="friend-balance mono"
                  style={{ color: net > 0 ? "#5eead4" : net < 0 ? "#fda4af" : "var(--rail-muted)" }}
                >
                  {net === 0 ? "Settled" : `${net > 0 ? "+" : "-"}${formatINR(net)}`}
                </div>
              </button>
            );
          })
        )}

        <div className="section-head" style={{ marginTop: 10 }}>
          <span className="section-label">Groups ({groups.length})</span>
          <button
            type="button"
            className="btn-icon rail"
            style={{ padding: 4 }}
            onClick={onOpenCreateGroup}
            title="Create group"
            aria-label="Create group"
          >
            <Plus size={14} />
          </button>
        </div>
        {groups.length === 0 ? (
          <button type="button" className="btn btn-rail btn-sm" onClick={onOpenCreateGroup} style={{ margin: "2px 4px" }}>
            <Plus size={13} /> New Group
          </button>
        ) : (
          groups.map((g) => {
            const isActive = activeView === "groups" && selectedGroupId === g.id;
            return (
              <button
                key={g.id}
                type="button"
                className={`friend-row ${isActive ? "active" : ""}`}
                onClick={() => onSelectGroup(g.id)}
              >
                <div className="avatar group">
                  <Users size={16} />
                </div>
                <div className="friend-meta">
                  <div className="friend-name">{g.name}</div>
                  <div className="friend-sub">{g.members.length} members</div>
                </div>
                <div
                  className="friend-balance mono"
                  style={{
                    color: g.myNetPaise > 0 ? "#5eead4" : g.myNetPaise < 0 ? "#fda4af" : "var(--rail-muted)",
                  }}
                >
                  {g.myNetPaise === 0 ? "Settled" : `${g.myNetPaise > 0 ? "+" : "-"}${formatINR(g.myNetPaise)}`}
                </div>
              </button>
            );
          })
        )}

        {outgoing.length > 0 && (
          <>
            <div className="section-head" style={{ marginTop: 8 }}>
              <span className="section-label">Sent ({outgoing.length})</span>
            </div>
            {outgoing.map((req) => (
              <div key={req.friendshipId} style={{ fontSize: 12, color: "var(--rail-muted)", padding: "4px 8px" }}>
                Waiting for <strong>{req.user.name}</strong>
              </div>
            ))}
          </>
        )}
      </div>

      <div className="sidebar-footer">
        <button type="button" className="profile-trigger" onClick={onOpenOwnProfile} title="Open your profile & UPI details">
          <div className="avatar" style={{ width: 34, height: 34, fontSize: 12 }}>
            {initials(user.name)}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {user.name}
            </div>
            <div style={{ fontSize: 11, color: "var(--rail-muted)" }}>
              {user.upiId ? user.upiId : "Tap to add UPI / Bank"}
            </div>
          </div>
        </button>
        <button type="button" className="btn-icon rail" onClick={onLogout} title="Sign out" aria-label="Sign out">
          <LogOut size={16} />
        </button>
      </div>
    </aside>
  );
}
