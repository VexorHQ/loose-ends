// Loose Ends: the part that decides what counts as a loose end.
//
// Everything in this file is a pure function — no Forge calls, no network, no
// dates read from the clock except through the `now` argument. That is deliberate:
// the rules can be tested with `node --test` and the same code runs in the agent
// actions, the MCP tools, and the UI, so all three always agree.
//
// The rule, in short: a comment is a loose end when it asks a question or says
// the work is waiting on someone, and nobody but the person who wrote it has
// replied to it since. A human can still mark it answered, not-a-question, or
// ignored — the rule is a starting point, not a verdict.

const DAY_MS = 24 * 60 * 60 * 1000;
const SNIPPET_LEN = 280;

// Phrases that mean "this work is waiting on someone or something".
const BLOCKER_PATTERNS = [
  /waiting\s+(on|for)\b/i,
  /blocked\s+(by|on)\b/i,
  /stuck\s+(on|waiting)\b/i,
  /need(s|ed)?\s+.{0,50}\s+from\b/i,
  /\bpending\b/i,
  /depends\s+on\b/i,
  /holding\s+(this|it|us)\s+up\b/i,
  /can'?t\s+(proceed|continue|move\s+forward)\b/i,
];

// A comment that starts with one of these is a question even without a "?".
// Kept short on purpose: "Can someone review this" is a question, "What we did
// last week" is not, and the list below tells them apart.
const QUESTION_STARTERS = /^\s*(can|could|would|should|will)\s+(you|someone|anyone|somebody|we)\b/i;

// Jira stores comment bodies as Atlassian Document Format: a tree of nodes.
// Pull the readable text out of it. Mentions become "@name", hard breaks become
// newlines, anything we don't recognise is skipped rather than crashing.
export function adfToText(node) {
  if (!node) return "";
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(adfToText).join("");
  if (node.type === "text") return node.text || "";
  if (node.type === "mention") {
    const name = node.attrs && (node.attrs.text || node.attrs.displayName);
    return name ? `@${name}` : "@someone";
  }
  if (node.type === "hardBreak") return "\n";
  if (Array.isArray(node.content)) {
    const joiner = node.type === "paragraph" || node.type === "heading" ? "\n" : "";
    return node.content.map(adfToText).join("") + joiner;
  }
  return "";
}

export function isQuestion(text) {
  const t = (text || "").trim();
  if (!t) return false;
  if (t.includes("?")) return true;
  return QUESTION_STARTERS.test(t);
}

export function isBlocker(text) {
  const t = (text || "").trim();
  if (!t) return false;
  return BLOCKER_PATTERNS.some((re) => re.test(t));
}

export function waitingDays(askedAtIso, now = new Date()) {
  const ms = new Date(now).getTime() - Date.parse(askedAtIso);
  if (!Number.isFinite(ms) || ms <= 0) return 0;
  return Math.round((ms / DAY_MS) * 10) / 10;
}

export function snippet(text, maxLen = SNIPPET_LEN) {
  const t = (text || "").trim().replace(/\s+/g, " ");
  if (t.length <= maxLen) return t;
  const cut = t.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > maxLen * 0.6 ? cut.slice(0, lastSpace) : cut) + " …";
}

// Turn one issue's comments into loose ends.
//
// issue:    { key, summary, status }
// comments: [{ id, authorAccountId, authorName, created, body }] sorted oldest first.
//           `body` is ADF or a plain string.
// resolutions: { [looseEndId]: { status, by, at } } from Forge storage.
// now:      a Date (or something Date can parse).
//
// A comment is a candidate when it asks a question or flags a blocker. It is
// "open" when no comment after it comes from anyone other than its author.
// A stored resolution always wins over the computed state.
export function findLooseEnds(issue, comments, resolutions = {}, now = new Date()) {
  const sorted = [...(comments || [])].sort(
    (a, b) => Date.parse(a.created) - Date.parse(b.created)
  );

  // Work out which comments are candidates first. A later comment only counts
  // as a reply when it isn't itself a new question or blocker — a new question
  // is a new loose end, not an answer to the old one.
  const annotated = sorted.map((comment) => {
    const text = adfToText(comment.body).trim();
    const question = isQuestion(text);
    return { comment, text, question, blocker: !question && isBlocker(text) };
  });

  const ends = [];

  annotated.forEach(({ comment, text, question, blocker }, idx) => {
    if (!text || (!question && !blocker)) return;

    const id = `${issue.key}:${comment.id}`;
    const repliesAfter = annotated
      .slice(idx + 1)
      .filter(
        (a) =>
          !a.question &&
          !a.blocker &&
          a.comment.authorAccountId &&
          a.comment.authorAccountId !== comment.authorAccountId
      ).length;

    const stored = resolutions[id];
    let status = "open";
    let resolvedBy = null;
    let resolvedAt = null;
    let answeredByReply = false;
    if (stored) {
      status = stored.status;
      resolvedBy = stored.by || null;
      resolvedAt = stored.at || null;
    } else if (repliesAfter > 0) {
      status = "answered";
      answeredByReply = true;
    }

    ends.push({
      id,
      issueKey: issue.key,
      issueSummary: issue.summary || "",
      issueStatus: issue.status || "",
      kind: question ? "question" : "blocker",
      text,
      snippet: snippet(text),
      askedBy: comment.authorName || "Unknown",
      askedByAccountId: comment.authorAccountId || null,
      askedAt: comment.created,
      waitingDays: waitingDays(comment.created, now),
      repliesAfter,
      answeredByReply,
      status,
      resolvedBy,
      resolvedAt,
    });
  });

  // Oldest waiting first — the point of the board is to see what's been stuck
  // the longest, not what just arrived.
  return sortOldestFirst(ends);
}

// Oldest waiting first, across issues as well as within one. findLooseEnds
// sorts a single issue's ends; scanProject concatenates issues in
// most-recently-updated order, so the board must re-sort the merged list or
// it ends up newest-first. Sort by the exact askedAt time — waitingDays is
// rounded to a tenth of a day, which ties ends asked hours apart. Ends with
// an unparseable askedAt sink to the bottom instead of breaking the sort.
export function sortOldestFirst(ends) {
  const askedMs = (e) => {
    const ms = Date.parse(e && e.askedAt);
    return Number.isFinite(ms) ? ms : Number.POSITIVE_INFINITY;
  };
  return [...(ends || [])].sort(
    (a, b) => askedMs(a) - askedMs(b) || (b.waitingDays || 0) - (a.waitingDays || 0)
  );
}

export function summarizeLooseEnds(ends) {
  const open = ends.filter((e) => e.status === "open");
  return {
    total: ends.length,
    open: open.length,
    questions: open.filter((e) => e.kind === "question").length,
    blockers: open.filter((e) => e.kind === "blocker").length,
    oldestWaitingDays: open.length ? Math.max(...open.map((e) => e.waitingDays)) : 0,
    waitingOver7Days: open.filter((e) => e.waitingDays > 7).length,
    waitingOver30Days: open.filter((e) => e.waitingDays > 30).length,
  };
}

// Merge candidate answerers into one ranked list. Callers assign the weights;
// this only dedupes (keeping the highest weight and joining the reasons) and
// sorts. `candidates` is [{ accountId, displayName, reason, weight }].
export function rankAnswerers(candidates, limit = 5) {
  const byId = new Map();
  for (const c of candidates || []) {
    if (!c || !c.accountId) continue;
    const prev = byId.get(c.accountId);
    if (prev) {
      prev.weight = Math.max(prev.weight, c.weight || 0);
      if (c.reason && !prev.reasons.includes(c.reason)) prev.reasons.push(c.reason);
    } else {
      byId.set(c.accountId, {
        accountId: c.accountId,
        displayName: c.displayName || c.accountId,
        weight: c.weight || 0,
        reasons: c.reason ? [c.reason] : [],
      });
    }
  }
  return [...byId.values()]
    .sort((a, b) => b.weight - a.weight || a.displayName.localeCompare(b.displayName))
    .slice(0, limit)
    .map(({ accountId, displayName, reasons }) => ({ accountId, displayName, reasons }));
}
