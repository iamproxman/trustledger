// Lightweight Server-Sent Events (SSE) hub — zero extra deps, auto-reconnects in browsers.
const clients = new Map(); // userId -> Set<res>

export function addClient(userId, res) {
  const uid = String(userId);
  if (!clients.has(uid)) clients.set(uid, new Set());
  clients.get(uid).add(res);
  return () => {
    const set = clients.get(uid);
    if (!set) return;
    set.delete(res);
    if (set.size === 0) clients.delete(uid);
  };
}

export function emitToUsers(userIds, type, payload = {}) {
  const data = JSON.stringify({ type, payload, ts: Date.now() });
  const unique = new Set(userIds.filter(Boolean).map(String));
  for (const uid of unique) {
    const set = clients.get(uid);
    if (!set) continue;
    for (const res of set) {
      try {
        res.write(`data: ${data}\n\n`);
      } catch {
        set.delete(res);
      }
    }
    if (set.size === 0) clients.delete(uid);
  }
}

export function broadcastAll(type, payload = {}) {
  const data = JSON.stringify({ type, payload, ts: Date.now() });
  for (const [uid, set] of clients.entries()) {
    for (const res of set) {
      try {
        res.write(`data: ${data}\n\n`);
      } catch {
        set.delete(res);
      }
    }
    if (set.size === 0) clients.delete(uid);
  }
}

export function closeAllClients() {
  for (const set of clients.values()) {
    for (const res of set) {
      try {
        res.end();
      } catch {
        // Ignore already-closed sockets
      }
    }
  }
  clients.clear();
}
