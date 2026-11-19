# How Loose Ends decides what counts

The app's code (`src/logic.js`) uses fixed rules. This file states them, with
examples, so a person reading the skill knows exactly what "open" means.

## A comment is a candidate when it is a question or a blocker

**Question** — the comment contains a `?`, or it starts with one of these
(two words, because "Can someone review this" is a question and "What we did
last week" is not):

- Can / Could / Would / Should / Will + you / someone / anyone / somebody / we

**Blocker** — the comment contains one of these phrases:

- "waiting on", "waiting for", "blocked by", "blocked on", "stuck on",
  "stuck waiting", "pending", "depends on", "holding this/it/us up",
  "can't proceed", "can't continue", "can't move forward", "need … from …"

A comment that is both is treated as a question (the `?` is the stronger
signal).

## A candidate is open when nobody but the asker replied

Look at the comments after it in the same issue. If any of them is from someone
other than the person who wrote the candidate — and is not itself a new
question or blocker — it counts as a reply, and the candidate is answered. A
new question is a new loose end, not an answer to the old one. If only the
asker commented after it (talking to themselves), it stays open.

A stored resolution (answered / not-a-question / ignored) always wins over
the computed state. Deleting the issue removes its loose ends with it.

## Examples

| Comment | Result |
|---|---|
| "Do we still need the old API key after the migration?" — no reply | Open question |
| "Do we still need the old API key?" — a teammate replied "Yes, until Friday" | Answered (by reply) |
| "Waiting on the API team for the new endpoint." — no reply | Open blocker |
| "What we shipped last week: …" — no `?` | Not a candidate |
| "Can someone review this PR?" — no reply | Open question |
