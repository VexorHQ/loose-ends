// Tests for the detection rule and the ranking — the part of Loose Ends that
// decides what counts. Run with `npm test` (node --test).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  adfToText,
  isQuestion,
  isBlocker,
  waitingDays,
  snippet,
  findLooseEnds,
  sortOldestFirst,
  summarizeLooseEnds,
  rankAnswerers,
} from "../src/logic.js";

const NOW = new Date("2026-11-19T12:00:00Z");
const daysAgo = (n) => new Date(NOW.getTime() - n * 24 * 60 * 60 * 1000).toISOString();

describe("adfToText", () => {
  it("pulls text out of a simple ADF paragraph", () => {
    assert.equal(
      adfToText({
        type: "doc",
        version: 1,
        content: [{ type: "paragraph", content: [{ type: "text", text: "Hello there" }] }],
      }).trim(),
      "Hello there"
    );
  });

  it("turns a mention into @name and joins paragraphs", () => {
    const doc = {
      type: "doc",
      version: 1,
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Hi " },
            { type: "mention", attrs: { text: "Maya" } },
            { type: "text", text: ", can you check this?" },
          ],
        },
        { type: "paragraph", content: [{ type: "text", text: "Thanks." }] },
      ],
    };
    const text = adfToText(doc);
    assert.match(text, /Hi @Maya, can you check this\?/);
    assert.match(text, /Thanks\./);
  });

  it("passes plain strings through and tolerates null", () => {
    assert.equal(adfToText("plain text"), "plain text");
    assert.equal(adfToText(null), "");
    assert.equal(adfToText(undefined), "");
  });
});

describe("isQuestion", () => {
  it("a '?' makes it a question", () => {
    assert.equal(isQuestion("Do we still need the old API key?"), true);
    assert.equal(isQuestion("What happened to the deploy"), false);
  });

  it("a question starter counts even without a '?'", () => {
    assert.equal(isQuestion("Can someone review this PR"), true);
    assert.equal(isQuestion("Would you mind checking the logs"), true);
    assert.equal(isQuestion("Should we keep the old endpoint"), true);
  });

  it("a statement that starts with a similar word is not a question", () => {
    assert.equal(isQuestion("What we shipped last week: the new search"), false);
    assert.equal(isQuestion("Canary deploy went fine"), false);
    assert.equal(isQuestion(""), false);
  });
});

describe("isBlocker", () => {
  it("recognises waiting and blocked phrases", () => {
    assert.equal(isBlocker("Waiting on the payments team for the new tax table."), true);
    assert.equal(isBlocker("Blocked by the search team — schema not deployed yet."), true);
    assert.equal(isBlocker("Stuck on the auth flow, can't proceed."), true);
    assert.equal(isBlocker("Pending approval from legal."), true);
    assert.equal(isBlocker("Need the endpoint from the API team before I can finish."), true);
  });

  it("does not flag ordinary status updates", () => {
    assert.equal(isBlocker("Deployed to staging, looks good."), false);
    assert.equal(isBlocker("We need to ship this by Friday."), false);
  });
});

describe("waitingDays and snippet", () => {
  it("counts days since the comment, rounded to one decimal", () => {
    assert.equal(waitingDays(daysAgo(2), NOW), 2);
    assert.equal(waitingDays(daysAgo(0.5), NOW), 0.5);
    assert.equal(waitingDays(daysAgo(-1), NOW), 0); // in the future
  });

  it("leaves short text alone and cuts long text at a word boundary", () => {
    assert.equal(snippet("Short."), "Short.");
    const long = "word ".repeat(100).trim();
    const cut = snippet(long);
    assert.ok(cut.length <= 285, `cut is ${cut.length} chars`);
    assert.ok(cut.endsWith("…"));
    assert.ok(!cut.endsWith("wor …"), "cut should not split a word");
  });
});

describe("findLooseEnds", () => {
  // One thread where every later comment is a new question or blocker.
  // Under the rule, a new question is not a reply to an old one, so all four
  // stay open.
  const issue = { key: "PROJ-1", summary: "Remove the old API key", status: "In Progress" };
  const comments = [
    { id: "1", authorAccountId: "alice", authorName: "Alice", created: daysAgo(10), body: "Do we still need the old API key after the migration?" },
    { id: "2", authorAccountId: "carol", authorName: "Carol", created: daysAgo(5), body: "Waiting on the payments team for the new tax table." },
    { id: "3", authorAccountId: "dave", authorName: "Dave", created: daysAgo(4), body: "Should we keep the old endpoint for one more release?" },
    { id: "4", authorAccountId: "erin", authorName: "Erin", created: daysAgo(2), body: "Can someone review this PR?" },
  ];

  it("finds open questions and blockers, oldest first", () => {
    const ends = findLooseEnds(issue, comments, {}, NOW).filter((e) => e.status === "open");
    assert.deepEqual(
      ends.map((e) => e.id),
      ["PROJ-1:1", "PROJ-1:2", "PROJ-1:3", "PROJ-1:4"]
    );
    assert.equal(ends[0].kind, "question");
    assert.equal(ends[1].kind, "blocker");
    assert.equal(ends[0].waitingDays, 10);
  });

  it("a new question is not a reply to an old one", () => {
    const ends = findLooseEnds(issue, comments, {}, NOW);
    // Alice's question (#1) is followed by a blocker and two questions from
    // other people. None of those count as a reply, so it stays open.
    const alice = ends.find((e) => e.id === "PROJ-1:1");
    assert.equal(alice.status, "open");
    assert.equal(alice.repliesAfter, 0);
  });

  it("a reply from the asker themselves does not close it", () => {
    const selfTalk = [
      { id: "1", authorAccountId: "dave", authorName: "Dave", created: daysAgo(4), body: "Should we keep the old endpoint for one more release?" },
      { id: "2", authorAccountId: "dave", authorName: "Dave", created: daysAgo(3), body: "Actually, I'll just remove it." },
    ];
    const ends = findLooseEnds({ key: "PROJ-2", summary: "Keep the endpoint", status: "In Progress" }, selfTalk, {}, NOW);
    assert.equal(ends[0].status, "open");
    assert.equal(ends[0].repliesAfter, 0);
  });

  it("a plain reply from someone else closes the question", () => {
    const withReply = [
      { id: "1", authorAccountId: "dave", authorName: "Dave", created: daysAgo(4), body: "Should we keep the old endpoint for one more release?" },
      { id: "2", authorAccountId: "bob", authorName: "Bob", created: daysAgo(1), body: "Yes, keep it for one more release — the mobile app still calls it." },
    ];
    const ends = findLooseEnds({ key: "PROJ-3", summary: "Keep the endpoint", status: "In Progress" }, withReply, {}, NOW);
    assert.equal(ends[0].status, "answered");
    assert.equal(ends[0].answeredByReply, true);
    assert.equal(ends[0].repliesAfter, 1);
  });

  it("a stored resolution wins over the computed state", () => {
    const ends = findLooseEnds(issue, comments, { "PROJ-1:1": { status: "ignored", by: "bob", at: daysAgo(1) } }, NOW);
    const ignored = ends.find((e) => e.id === "PROJ-1:1");
    assert.equal(ignored.status, "ignored");
    assert.equal(ignored.resolvedBy, "bob");
  });

  it("summarises the board", () => {
    const ends = findLooseEnds(issue, comments, {}, NOW);
    const s = summarizeLooseEnds(ends);
    assert.equal(s.open, 4);
    assert.equal(s.questions, 3);
    assert.equal(s.blockers, 1);
    assert.equal(s.oldestWaitingDays, 10);
    assert.equal(s.waitingOver7Days, 1);
  });
});

describe("sortOldestFirst", () => {
  it("orders ends merged from several issues oldest first, not issue order", () => {
    // scanProject concatenates issues most-recently-updated first, so a
    // newer end from a fresh issue can precede an older end from a stale
    // one. The board must still show the longest-waiting end first.
    const merged = [
      { id: "NEW-2:1", askedAt: daysAgo(1), waitingDays: 1 },
      { id: "OLD-1:1", askedAt: daysAgo(10), waitingDays: 10 },
      { id: "MID-3:1", askedAt: daysAgo(5), waitingDays: 5 },
    ];
    assert.deepEqual(
      sortOldestFirst(merged).map((e) => e.id),
      ["OLD-1:1", "MID-3:1", "NEW-2:1"]
    );
    // Input order is left alone.
    assert.equal(merged[0].id, "NEW-2:1");
  });

  it("breaks same-day ties by exact askedAt and sinks unparseable dates", () => {
    const ends = [
      { id: "B:1", askedAt: "2026-11-19T10:00:00Z", waitingDays: 0.1 },
      { id: "A:1", askedAt: "2026-11-19T08:00:00Z", waitingDays: 0.1 },
      { id: "C:1", askedAt: null, waitingDays: 0 },
    ];
    assert.deepEqual(
      sortOldestFirst(ends).map((e) => e.id),
      ["A:1", "B:1", "C:1"]
    );
  });
});

describe("rankAnswerers", () => {
  it("dedupes by account, keeps the highest weight and all reasons, sorts by weight then name", () => {
    const ranked = rankAnswerers(
      [
        { accountId: "a", displayName: "Zoe", reason: "assigned", weight: 3 },
        { accountId: "b", displayName: "Maya", reason: "commented", weight: 2 },
        { accountId: "a", displayName: "Zoe", reason: "finished similar work", weight: 2 },
        { accountId: "c", displayName: "Ana", reason: "teammate", weight: 1 },
      ],
      5
    );
    assert.deepEqual(
      ranked.map((r) => r.accountId),
      ["a", "b", "c"]
    );
    assert.deepEqual(ranked[0].reasons, ["assigned", "finished similar work"]);
  });

  it("caps the list and skips entries without an account id", () => {
    const ranked = rankAnswerers(
      [
        { accountId: null, displayName: "Ghost", reason: "?", weight: 9 },
        { accountId: "x", displayName: "X", reason: "r", weight: 1 },
        { accountId: "y", displayName: "Y", reason: "r", weight: 1 },
      ],
      1
    );
    assert.equal(ranked.length, 1);
  });
});
