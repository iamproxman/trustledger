import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, HelpCircle, LayoutDashboard, MapPin, MessageSquare, Users, X } from "lucide-react";
import { apiRequest, getToken, setToken } from "./api.js";
import AuthScreen from "./components/AuthScreen.jsx";
import Sidebar from "./components/Sidebar.jsx";
import ChatLedger from "./components/ChatLedger.jsx";
import GroupLedger from "./components/GroupLedger.jsx";
import SummaryView from "./components/SummaryView.jsx";
import GuideView from "./components/GuideView.jsx";
import ProfileDrawer from "./components/ProfileDrawer.jsx";
import Modal from "./components/Modal.jsx";

export default function App() {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [friends, setFriends] = useState([]);
  const [groups, setGroups] = useState([]);
  const [incoming, setIncoming] = useState([]);
  const [outgoing, setOutgoing] = useState([]);
  const [activeView, setActiveView] = useState("ledger");
  const [selectedFriendId, setSelectedFriendId] = useState(null);
  const [selectedGroupId, setSelectedGroupId] = useState(null);
  const [entries, setEntries] = useState([]);
  const [messages, setMessages] = useState([]);
  const [groupEntries, setGroupEntries] = useState([]);
  const [summary, setSummary] = useState(null);
  const [showAddFriend, setShowAddFriend] = useState(false);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [drawerMode, setDrawerMode] = useState(null); // null | "self" | "friend"
  const [identifier, setIdentifier] = useState("");
  const [groupForm, setGroupForm] = useState({ name: "", description: "", memberIds: [] });
  const [toast, setToast] = useState(null);
  const [nearbyAlerts, setNearbyAlerts] = useState([]);
  const [nearbyEnabled, setNearbyEnabled] = useState(false);
  const [nearbyOpen, setNearbyOpen] = useState(false);
  const [mobilePanel, setMobilePanel] = useState("list");

  const notify = useCallback((message, type = "info") => {
    setToast({ message, type });
    setTimeout(() => setToast((t) => (t?.message === message ? null : t)), 3200);
  }, []);

  const loadFriends = useCallback(async () => {
    const data = await apiRequest("/friends");
    setFriends(data.accepted);
    setIncoming(data.incoming);
    setOutgoing(data.outgoing);
    setSelectedFriendId((prev) => prev || data.accepted[0]?.user.id || null);
  }, []);

  const loadGroups = useCallback(async () => {
    const data = await apiRequest("/groups");
    setGroups(data.groups);
    setSelectedGroupId((prev) => prev || data.groups[0]?.id || null);
  }, []);

  const loadThread = useCallback(async (friendId) => {
    if (!friendId) {
      setEntries([]);
      setMessages([]);
      return;
    }
    const [entryData, msgData] = await Promise.all([
      apiRequest(`/entries/thread/${friendId}`),
      apiRequest(`/messages/thread/${friendId}`),
    ]);
    setEntries(entryData.entries);
    setMessages(msgData.messages || []);
  }, []);

  const loadGroupEntries = useCallback(async (groupId) => {
    if (!groupId) {
      setGroupEntries([]);
      return;
    }
    const data = await apiRequest(`/groups/${groupId}/entries`);
    setGroupEntries(data.entries);
  }, []);

  const loadSummary = useCallback(async () => {
    const data = await apiRequest("/summary/dashboard");
    setSummary(data);
  }, []);

  useEffect(() => {
    if (!getToken()) {
      setBooting(false);
      return;
    }
    apiRequest("/auth/me")
      .then((d) => {
        setUser(d.user);
        setNearbyEnabled(Boolean(d.user.shareLocation));
      })
      .catch(() => setToken(null))
      .finally(() => setBooting(false));
  }, []);

  useEffect(() => {
    if (!user) return;
    Promise.all([loadFriends(), loadGroups(), loadSummary()]).catch((err) => notify(err.message, "error"));
  }, [user, loadFriends, loadGroups, loadSummary, notify]);

  useEffect(() => {
    if (!user || !selectedFriendId) return;
    setEntries([]);
    setMessages([]);
    loadThread(selectedFriendId).catch((err) => notify(err.message, "error"));
  }, [user, selectedFriendId, loadThread, notify]);

  useEffect(() => {
    if (!user || !selectedGroupId) return;
    loadGroupEntries(selectedGroupId).catch((err) => notify(err.message, "error"));
  }, [user, selectedGroupId, loadGroupEntries, notify]);

  const handleLogout = () => {
    setToken(null);
    setUser(null);
    setFriends([]);
    setGroups([]);
    setEntries([]);
    setGroupEntries([]);
    setSummary(null);
    setSelectedFriendId(null);
    setSelectedGroupId(null);
    setDrawerMode(null);
  };

  const handleAddFriend = async (e) => {
    e.preventDefault();
    try {
      await apiRequest("/friends/request", { method: "POST", body: { identifier } });
      setIdentifier("");
      setShowAddFriend(false);
      notify("Friend request sent");
      await loadFriends();
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    try {
      const data = await apiRequest("/groups", { method: "POST", body: groupForm });
      setGroupForm({ name: "", description: "", memberIds: [] });
      setShowCreateGroup(false);
      notify("Group created");
      await loadGroups();
      setSelectedGroupId(data.groupId);
      setActiveView("groups");
      setMobilePanel("main");
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleRespondRequest = async (friendshipId, action) => {
    try {
      await apiRequest(`/friends/${friendshipId}/respond`, { method: "PATCH", body: { action } });
      notify(action === "accept" ? "Friend added to your circle" : "Request removed");
      await Promise.all([loadFriends(), loadSummary()]);
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleCreateEntry = async (payload, idempotencyKey) => {
    try {
      await apiRequest("/entries", { method: "POST", body: payload, idempotencyKey });
      notify("Entry logged — awaiting mutual confirmation");
      await Promise.all([loadThread(payload.friendId), loadFriends(), loadSummary()]);
    } catch (err) {
      notify(err.message, "error");
      throw err;
    }
  };

  const checkNearby = useCallback(async () => {
    try {
      const data = await apiRequest("/friends/nearby?radius=500");
      const alerts = data.alerts || [];
      setNearbyAlerts(alerts);
      if (alerts.length > 0) {
        const a = alerts[0];
        notify(`${a.name} is nearby (~${a.distanceMeters} m) · Pending ₹${(a.pendingOwedToMePaise / 100).toFixed(0)}`, "info");
      }
    } catch {
      // Quietly skip background polling errors
    }
  }, [notify]);

  const enableWithCoords = async (lat, lng, note) => {
    await apiRequest("/auth/location", {
      method: "PATCH",
      body: { enabled: true, lat, lng },
    });
    setNearbyEnabled(true);
    notify(note || "Nearby in-app reminders ON (within 500 m)");
    await checkNearby();
  };

  const toggleNearby = async () => {
    if (nearbyEnabled) {
      await apiRequest("/auth/location", { method: "PATCH", body: { enabled: false } });
      setNearbyEnabled(false);
      setNearbyAlerts([]);
      notify("Nearby reminders turned off");
      return;
    }

    // In-app notifications only — no browser Notification permission popup.
    // On mobile LAN HTTP where browsers block GPS, fall back to a shared local check-in pin.
    const isSecure = window.isSecureContext || window.location.hostname === "localhost";
    if (!navigator.geolocation || !isSecure) {
      try {
        await enableWithCoords(18.5204, 73.8567, "Nearby alerts ON (shared local pin — HTTPS needed for live GPS)");
      } catch (err) {
        notify(err.message, "error");
      }
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await enableWithCoords(pos.coords.latitude, pos.coords.longitude);
        } catch (err) {
          notify(err.message, "error");
        }
      },
      async () => {
        try {
          await enableWithCoords(18.5204, 73.8567, "Nearby alerts ON (using local demo pin)");
        } catch (err) {
          notify(err.message, "error");
        }
      },
      { timeout: 4000 }
    );
  };

  useEffect(() => {
    if (!user || !nearbyEnabled) return undefined;
    checkNearby();
    const timer = setInterval(checkNearby, 30000);
    return () => clearInterval(timer);
  }, [user, nearbyEnabled, checkNearby]);

  // Real-time Server-Sent Events stream (chat messages, ledger changes, groups, nearby alerts)
  useEffect(() => {
    if (!user) return undefined;
    const token = getToken();
    if (!token) return undefined;

    const es = new EventSource(`/api/events?token=${encodeURIComponent(token)}`);
    es.onmessage = (evt) => {
      try {
        const event = JSON.parse(evt.data);
        if (event.type === "message") {
          const msg = event.payload;
          const otherId = msg.sender === user.id ? msg.recipient : msg.sender;
          if (otherId === selectedFriendId) {
            setMessages((prev) =>
              prev.some((m) => m.id === msg.id)
                ? prev
                : [...prev, { ...msg, isMine: msg.sender === user.id }]
            );
          } else if (msg.sender !== user.id) {
            notify(`New message: ${msg.text.slice(0, 40)}`);
          }
        } else if (event.type === "ledger_update") {
          Promise.all([
            selectedFriendId ? loadThread(selectedFriendId) : Promise.resolve(),
            loadFriends(),
            loadSummary(),
          ]).catch(() => {});
        } else if (event.type === "group_update") {
          Promise.all([
            selectedGroupId ? loadGroupEntries(selectedGroupId) : Promise.resolve(),
            loadGroups(),
            loadFriends(),
            loadSummary(),
          ]).catch(() => {});
        } else if (event.type === "nearby_update" && nearbyEnabled) {
          checkNearby();
        }
      } catch {
        // Ignore keepalive/parse noise
      }
    };

    return () => es.close();
  }, [
    user,
    selectedFriendId,
    selectedGroupId,
    nearbyEnabled,
    loadThread,
    loadGroupEntries,
    loadFriends,
    loadGroups,
    loadSummary,
    checkNearby,
    notify,
  ]);

  const handleEditEntry = async (entryId, payload) => {
    try {
      await apiRequest(`/entries/${entryId}`, { method: "PATCH", body: payload });
      notify("Entry updated");
      await Promise.all([loadThread(selectedFriendId), loadFriends(), loadSummary()]);
    } catch (err) {
      notify(err.message, "error");
      throw err;
    }
  };

  const handleSendMessage = async (friendId, text) => {
    try {
      const data = await apiRequest("/messages", { method: "POST", body: { friendId, text } });
      setMessages((prev) =>
        prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message]
      );
    } catch (err) {
      notify(err.message, "error");
      throw err;
    }
  };

  const handleEntryAction = async (entryId, action, reason = "") => {
    try {
      await apiRequest(`/entries/${entryId}/action`, { method: "PATCH", body: { action, reason } });
      notify("Ledger updated");
      await Promise.all([
        selectedFriendId ? loadThread(selectedFriendId) : Promise.resolve(),
        selectedGroupId ? loadGroupEntries(selectedGroupId) : Promise.resolve(),
        loadFriends(),
        loadGroups(),
        loadSummary(),
      ]);
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleSplitGroup = async (groupId, payload) => {
    try {
      await apiRequest(`/groups/${groupId}/split`, { method: "POST", body: payload });
      notify("Split sent to group members");
      await Promise.all([loadGroupEntries(groupId), loadGroups(), loadFriends(), loadSummary()]);
    } catch (err) {
      notify(err.message, "error");
      throw err;
    }
  };

  const handleSaveProfile = async (form) => {
    try {
      const data = await apiRequest("/auth/profile", { method: "PATCH", body: form });
      setUser(data.user);
      notify("Payment details saved");
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleCopy = async (text, msg) => {
    try {
      await navigator.clipboard.writeText(text);
      notify(msg);
    } catch {
      notify("Could not copy", "error");
    }
  };

  if (booting) {
    return (
      <div className="empty-state" style={{ height: "100%" }}>
        Loading TrustLedger...
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onAuth={(u) => setUser(u)} />;
  }

  const activeFriend = friends.find((f) => f.user.id === selectedFriendId) || null;
  const activeGroup = groups.find((g) => g.id === selectedGroupId) || null;

  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column" }}>
      <div
        style={{
          background: nearbyEnabled ? "#134e4a" : "var(--rail-bg)",
          color: "var(--rail-ink)",
          padding: "7px 14px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          fontSize: 12,
          borderBottom: "1px solid var(--rail-border)",
          flexWrap: "wrap",
        }}
      >
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: nearbyEnabled ? "#ccfbf1" : "var(--rail-muted)" }}>
          <MapPin size={14} color={nearbyEnabled ? "#5eead4" : "currentColor"} />
          {nearbyEnabled
            ? "Nearby reminders ON (within 500 m)"
            : "Nearby reminders OFF — tap to turn on"}
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {nearbyEnabled && (
            <button type="button" className="btn btn-rail btn-sm" onClick={checkNearby}>
              Check Now
            </button>
          )}
          <button
            type="button"
            className={`btn btn-sm ${nearbyEnabled ? "btn-ghost" : "btn-primary"}`}
            onClick={toggleNearby}
          >
            {nearbyEnabled ? "Turn Off" : "Enable Nearby Alerts"}
          </button>
        </div>
      </div>

      {nearbyAlerts.length > 0 && (() => {
        const hasCaution = nearbyAlerts.some((a) => a.score < 60);
        const firstNames = nearbyAlerts.map((a) => a.name.split(" ")[0]).join(", ");
        return (
          <div style={{ position: "relative", zIndex: 20 }}>
            <button
              type="button"
              className="warn-banner"
              onClick={() => setNearbyOpen((o) => !o)}
              style={{
                width: "100%",
                border: "none",
                borderBottom: `1px solid ${hasCaution ? "var(--debt-border)" : "var(--warn-border)"}`,
                background: hasCaution ? "var(--debt-soft)" : "var(--warn-soft)",
                color: hasCaution ? "var(--debt-dark)" : "var(--warn-dark)",
                cursor: "pointer",
                textAlign: "left",
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <AlertTriangle size={15} />
                <span>
                  <strong>{firstNames}</strong> nearby ({nearbyAlerts.length}) ·{" "}
                  {nearbyOpen ? "Tap to hide" : "Tap to see who & pending"}
                </span>
              </span>
              <span style={{ fontSize: 12, fontWeight: 700 }}>{nearbyOpen ? "▲" : "▼"}</span>
            </button>

            <AnimatePresence>
              {nearbyOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.14 }}
                  style={{
                    background: "var(--surface-card)",
                    borderBottom: "1px solid var(--border-strong)",
                    padding: "8px 16px",
                    boxShadow: "var(--shadow-md)",
                  }}
                >
                  {nearbyAlerts.map((a) => {
                    const isCaution = a.score < 60;
                    return (
                      <div key={a.userId} className="list-row" style={{ padding: "8px 0" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <strong>{a.name}</strong>
                          <span className={isCaution ? "pill pill-debt" : "pill pill-warn"}>
                            Score {a.score}
                          </span>
                          <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                            ~{a.distanceMeters} m away
                          </span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span
                            className="mono"
                            style={{ fontWeight: 700, color: isCaution ? "var(--debt-dark)" : "var(--warn-dark)" }}
                          >
                            ₹{(a.pendingOwedToMePaise / 100).toFixed(0)}
                          </span>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => {
                              setSelectedFriendId(a.userId);
                              setActiveView("ledger");
                              setMobilePanel("main");
                              setNearbyOpen(false);
                            }}
                          >
                            Open
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })()}

      <div className="app-shell" style={{ flex: 1, minHeight: 0 }}>
        <Sidebar
          user={user}
          friends={friends}
          groups={groups}
          incoming={incoming}
          outgoing={outgoing}
          activeView={activeView}
          selectedFriendId={selectedFriendId}
          selectedGroupId={selectedGroupId}
          onSelectView={(v) => {
            setActiveView(v);
            setMobilePanel(v === "summary" || v === "guide" ? "main" : "list");
          }}
          onSelectFriend={(id) => {
            setSelectedFriendId(id);
            setActiveView("ledger");
            setMobilePanel("main");
          }}
          onSelectGroup={(id) => {
            setSelectedGroupId(id);
            setActiveView("groups");
            setMobilePanel("main");
          }}
          onOpenAddFriend={() => setShowAddFriend(true)}
          onOpenCreateGroup={() => setShowCreateGroup(true)}
          onOpenOwnProfile={() => setDrawerMode("self")}
          onRespondRequest={handleRespondRequest}
          onLogout={handleLogout}
          hiddenOnMobile={mobilePanel === "main"}
        />

        <main className={`main ${mobilePanel === "list" ? "hide-mobile" : ""}`}>
          {activeView === "guide" ? (
            <GuideView
              onBack={() => {
                setActiveView("ledger");
                setMobilePanel("list");
              }}
            />
          ) : activeView === "summary" ? (
            <SummaryView summary={summary} currentUserId={user.id} onRefresh={loadSummary} />
          ) : activeView === "groups" ? (
            <GroupLedger
              group={activeGroup}
              entries={groupEntries}
              currentUserId={user.id}
              onSplit={handleSplitGroup}
              onEntryAction={handleEntryAction}
              onBackMobile={() => setMobilePanel("list")}
            />
          ) : (
            <ChatLedger
              friend={activeFriend}
              entries={entries}
              messages={messages}
              currentUserId={user.id}
              onCreateEntry={handleCreateEntry}
              onEditEntry={handleEditEntry}
              onSendMessage={handleSendMessage}
              onEntryAction={handleEntryAction}
              onOpenFriendProfile={() => setDrawerMode("friend")}
              onBackMobile={() => setMobilePanel("list")}
            />
          )}
        </main>
      </div>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        <button
          type="button"
          className={activeView === "ledger" ? "active" : ""}
          onClick={() => {
            setActiveView("ledger");
            setMobilePanel("list");
          }}
        >
          <MessageSquare size={18} />
          Circle
        </button>
        <button
          type="button"
          className={activeView === "groups" ? "active" : ""}
          onClick={() => {
            setActiveView("groups");
            setMobilePanel("main");
          }}
        >
          <Users size={18} />
          Groups
        </button>
        <button
          type="button"
          className={activeView === "summary" ? "active" : ""}
          onClick={() => {
            setActiveView("summary");
            setMobilePanel("main");
          }}
        >
          <LayoutDashboard size={18} />
          Summary
        </button>
        <button
          type="button"
          className={activeView === "guide" ? "active" : ""}
          onClick={() => {
            setActiveView("guide");
            setMobilePanel("main");
          }}
        >
          <HelpCircle size={18} />
          Guide
        </button>
      </nav>

      <AnimatePresence>
        {drawerMode === "self" && (
          <ProfileDrawer
            target={user}
            isSelf
            onClose={() => setDrawerMode(null)}
            onSaveProfile={handleSaveProfile}
            onCopy={handleCopy}
          />
        )}
        {drawerMode === "friend" && activeFriend && (
          <ProfileDrawer
            target={activeFriend}
            isSelf={false}
            onClose={() => setDrawerMode(null)}
            onCopy={handleCopy}
          />
        )}
      </AnimatePresence>

      {showAddFriend && (
        <Modal title="Add Friend to Your Circle" onClose={() => setShowAddFriend(false)}>
          <form onSubmit={handleAddFriend} style={{ display: "grid", gap: 12 }}>
            <div className="field">
              <label htmlFor="friend-id">Email or @handle</label>
              <input
                id="friend-id"
                className="input"
                required
                placeholder="friend@example.com or @rohan_demo"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
              />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setShowAddFriend(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Send Request
              </button>
            </div>
          </form>
        </Modal>
      )}

      {showCreateGroup && (
        <Modal title="Create a Split Group" onClose={() => setShowCreateGroup(false)}>
          <form onSubmit={handleCreateGroup} style={{ display: "grid", gap: 12 }}>
            <div className="field">
              <label htmlFor="g-name">Group Name</label>
              <input
                id="g-name"
                className="input"
                required
                placeholder="Goa Weekend, Flat 402"
                value={groupForm.name}
                onChange={(e) => setGroupForm((p) => ({ ...p, name: e.target.value }))}
              />
            </div>
            <div className="field">
              <label htmlFor="g-desc">Description (optional)</label>
              <input
                id="g-desc"
                className="input"
                placeholder="Shared trip or household expenses"
                value={groupForm.description}
                onChange={(e) => setGroupForm((p) => ({ ...p, description: e.target.value }))}
              />
            </div>
            <div className="field">
              <label>Select Members</label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {friends.map((f) => {
                  const selected = groupForm.memberIds.includes(f.user.id);
                  return (
                    <button
                      key={f.user.id}
                      type="button"
                      className={`chip ${selected ? "active" : ""}`}
                      onClick={() =>
                        setGroupForm((p) => ({
                          ...p,
                          memberIds: selected
                            ? p.memberIds.filter((id) => id !== f.user.id)
                            : [...p.memberIds, f.user.id],
                        }))
                      }
                    >
                      {f.user.name}
                    </button>
                  );
                })}
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setShowCreateGroup(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={groupForm.memberIds.length === 0}>
                Create Group
              </button>
            </div>
          </form>
        </Modal>
      )}

      <AnimatePresence>
        {toast && (
          <motion.div
            className={`toast ${toast.type === "error" ? "error" : ""}`}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
          >
            {toast.message}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
