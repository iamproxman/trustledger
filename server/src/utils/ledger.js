export function getCycleKey(dateInput = new Date(), cycleDay = 1) {
  const d = new Date(dateInput);
  const day = d.getUTCDate();
  let year = d.getUTCFullYear();
  let month = d.getUTCMonth(); // 0-indexed
  if (day < cycleDay) {
    month -= 1;
    if (month < 0) {
      month = 11;
      year -= 1;
    }
  }
  return `${year}-${String(month + 1).padStart(2, "0")}`;
}

/**
 * Computes minimum cash-flow settlement transfers from pairwise signed balances.
 * Input: array of { from: userId, to: userId, amountPaise: positive int }
 * Meaning: `from` owes `to` `amountPaise`.
 */
export function simplifyDebts(edges) {
  const net = new Map();
  for (const { from, to, amountPaise } of edges) {
    if (!amountPaise || amountPaise <= 0 || from === to) continue;
    net.set(from, (net.get(from) || 0) - amountPaise);
    net.set(to, (net.get(to) || 0) + amountPaise);
  }

  const debtors = [];
  const creditors = [];
  for (const [userId, balance] of net.entries()) {
    if (balance < 0) debtors.push({ userId, amount: -balance });
    else if (balance > 0) creditors.push({ userId, amount: balance });
  }

  // Largest first minimizes the number of transfers in practice.
  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);

  const transfers = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].amount, creditors[j].amount);
    if (pay > 0) {
      transfers.push({
        from: debtors[i].userId,
        to: creditors[j].userId,
        amountPaise: pay,
      });
    }
    debtors[i].amount -= pay;
    creditors[j].amount -= pay;
    if (debtors[i].amount === 0) i += 1;
    if (creditors[j].amount === 0) j += 1;
  }

  return transfers;
}

/**
 * Objective 0-100 reliability score from verifiable ledger events only.
 * Unconfirmed PENDING requests never reduce the score directly; only
 * confirmed overdue entries and disputes affect it.
 */
export function computeReliabilityScore(entries, userId, now = new Date()) {
  const uid = String(userId);
  let settledOnTime = 0;
  let settledLate = 0;
  let overdueConfirmed = 0;
  let disputed = 0;
  let actedPrompts = 0;
  let totalPrompts = 0;

  for (const e of entries) {
    const isDebtor = String(e.debtor) === uid;
    const isCreatedByOther = String(e.createdBy) !== uid;

    if (isCreatedByOther && ["CONFIRMED", "DISPUTED", "SETTLED", "PENDING"].includes(e.status)) {
      totalPrompts += 1;
      if (e.status !== "PENDING") actedPrompts += 1;
    }

    if (e.status === "DISPUTED" && (isDebtor || String(e.creditor) === uid)) {
      disputed += 1;
    }

    if (!isDebtor) continue;

    if (e.status === "SETTLED") {
      if (e.dueDate && e.settledAt && new Date(e.settledAt) > new Date(e.dueDate)) {
        settledLate += 1;
      } else {
        settledOnTime += 1;
      }
    } else if (e.status === "CONFIRMED" && e.dueDate && new Date(e.dueDate) < now) {
      overdueConfirmed += 1;
    }
  }

  let score = 80; // Neutral baseline for new accounts with no history
  score += Math.min(20, settledOnTime * 4);
  score -= settledLate * 6;
  score -= overdueConfirmed * 12;
  score -= disputed * 4;
  score = Math.max(0, Math.min(100, Math.round(score)));

  const responseRate = totalPrompts === 0 ? 100 : Math.round((actedPrompts / totalPrompts) * 100);
  const tier = score >= 85 ? "Trusted" : score >= 60 ? "Steady" : "Caution";

  return {
    score,
    tier,
    settledOnTime,
    settledLate,
    overdueConfirmed,
    disputed,
    responseRate,
  };
}

/**
 * Clean-cycle streak rewards: counts consecutive months with >= 1 settled entry
 * and 0 overdue confirmed debts (prevents Rs.1 x 1000 reward farming).
 */
export function computeCleanStreak(entries, userId, now = new Date()) {
  const uid = String(userId);
  const byCycle = new Map();

  for (const e of entries) {
    if (String(e.debtor) !== uid) continue;
    const key = e.cycleKey;
    if (!byCycle.has(key)) byCycle.set(key, { settled: 0, overdue: 0 });
    const bucket = byCycle.get(key);
    if (e.status === "SETTLED") bucket.settled += 1;
    if (e.status === "CONFIRMED" && e.dueDate && new Date(e.dueDate) < now) {
      bucket.overdue += 1;
    }
  }

  const cycles = [...byCycle.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  let streak = 0;
  for (const [, stats] of cycles) {
    if (stats.overdue === 0 && stats.settled > 0) streak += 1;
    else break;
  }

  const rewards = [
    { id: "clean-1", title: "1st Clean Cycle", threshold: 1, perk: "Verified Badge" },
    { id: "clean-3", title: "3-Month Streak", threshold: 3, perk: "1 Month Pro Free" },
    { id: "clean-6", title: "6-Month Trusted", threshold: 6, perk: "Priority Cycle Insights" },
  ].map((r) => ({ ...r, unlocked: streak >= r.threshold }));

  return { streak, rewards };
}
