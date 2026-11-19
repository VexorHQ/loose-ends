# Loose Ends — design notes

## The problem, in one sentence

Questions asked in Jira comments go unanswered, and nobody can list what's still
waiting for an answer.

A developer writes "Do we still need the old API key after the migration?" on a
ticket. Nobody replies. Three weeks later the ticket is closed, the question was
never answered, and someone else opens a new ticket asking the same thing. The
asker was blocked, the answer (if anyone knew it) stayed in someone's head, and
there is no place in Jira to see "what's still waiting".

This isn't a new complaint. In 2017 someone asked on the Atlassian Community how
to find questions in Jira that have no answer yet, because "@name is great but if
the addressed person is not responding it is hard to search for such questions".
The answer they got was a manual workaround: a custom field called "Flagged" plus
an automation rule. Nine years later there is still no product that does it.

## Who it's for

Any team that discusses work in Jira comments — which is most software teams.
Three people care about it:

- The person who asked, because they're blocked and nobody noticed.
- The person who could answer, because they don't know the question is waiting
  on them.
- The team lead, because "what's stuck and why" is the first thing they ask in
  every standup, and today the answer comes from memory.

## What the app does

Loose Ends reads the comments on a project's issues and finds two kinds of
unfinished business:

1. **Questions** — a comment that asks something (it contains a `?`, or it
   starts with a question word) and nobody but the asker has replied to it
   since.
2. **Blockers** — a comment that says the work is waiting on someone or
   something ("waiting on", "blocked by", "need this from", "pending").

Each one is a "loose end": the question or blocker text, who asked, when, which
issue it's on, how long it's been waiting, and who is most likely able to answer
it. The app shows them in four places:

- **Project page** — the board: every open loose end in the project, sorted by
  how long it's been waiting, with filters and a way to mark each one answered,
  not-a-question, or ignored.
- **Issue panel** — the open loose ends on the issue you're looking at.
- **Rovo agent** — ask in plain language: "what questions are waiting for an
  answer?", "what's waiting on me?", "who can answer the question on PROJ-123?"
- **MCP tools** — the same four capabilities exposed through the Atlassian MCP
  server, so an external agent (Claude, Cursor, VS Code) can use them too.

Resolutions (answered / not-a-question / ignored) are stored in Forge storage on
the site. The app never writes to Jira issues and never edits a comment. It only
reads Jira data and keeps its own small record of what a human already dealt with.

## The detection rule, stated plainly

Loose Ends calls a question "open" when nobody but the asker has replied to it
in the same issue — and a comment that asks a new question doesn't count as a
reply to the old one. (That last part matters: without it, every question on an
active issue would look answered the moment anyone posted anything after it.)
That's it. It's a simple rule, and it's written down in the app and in the
README so nobody is surprised by it.

It's a heuristic, not magic. A reply isn't always an answer, and a question mark
isn't always a question. That's why a human can mark any loose end answered,
not-a-question, or ignored — and why the app shows its evidence (the exact
comment, the author, the date) next to every item instead of hiding it behind a
score.

The numbers come from code, not from a model. The Rovo agent phrases what the
code found; it never invents a loose end, an answer, or a person. That matters
for trust: if the app says "nobody answered this", a lead should be able to
check it in two clicks.

## Why this, and not the other ideas

Three other concepts were researched and dropped, because each one already has a
Codegeist 2026 entry or a mature Marketplace app doing the same thing:

- **Release readiness** ("can we ship this version?") — a Devpost entry called
  Ship Check, published 31 Oct 2026, does exactly this with the same module
  shape. A Marketplace app does it too.
- **Decision log** ("what did we decide?") — four 2026 entries (Decision Trail,
  Decision Keeper, DecisionLog, Decision Drift Guard) plus a Marketplace app.
- **Estimation from history** (cycle time / Monte Carlo) — five mature
  Marketplace apps (Empirical, Forecastwell, Throughput and Cycle Time, and
  others) already sell this.

The unanswered-question problem has none of that. The 2017 thread is still the
best evidence that people want it, and nobody built it.

## How it's built

One Forge app, Node.js 22 runtime. No external services, no API keys, no egress.
Everything runs inside Atlassian's cloud.

| Piece | What it is |
|---|---|
| `jira:projectPage` | The loose-ends board for the project |
| `jira:issuePanel` | Open loose ends on the current issue |
| `rovo:agent` | The Loose Ends agent in Rovo chat |
| `rovo:skill` | A triage playbook the agent loads when relevant |
| `action` (4) | `list-loose-ends`, `question-detail`, `who-can-answer` (all GET), `resolve-loose-end` (UPDATE, writes only to Forge storage) |
| `rovo:mcp` | The same four actions as MCP tools |
| `function` | The resolvers and action handlers |
| Forge storage (`@forge/kvs`) | Resolutions: answered / not-a-question / ignored |

The logic that decides what counts as a loose end lives in `src/logic.js` as
pure functions with no Forge or network code, so it can be tested directly with
`node --test`. The Jira calls live in `src/jira.js`, the Teamwork Graph calls in
`src/twg.js`, storage in `src/store.js`. The agent prompt is a resource file
(`prompts/agent-prompt.md`); the triage playbook is a `rovo:skill`
(`skills/loose-ends-triage/SKILL.md`).

"Who can answer this?" is answered from the Teamwork Graph: people who worked
on related issues, the issue's assignee and recent commenters, and their teams.
If the graph can't be read on a site, the app falls back to the Jira data it
already has (assignee, reporter, commenters) and says so in the answer, rather
than guessing.

All reads go through `api.asUser()`, so a person only ever sees loose ends from
issues they can already open.

## What the judges will see

The demo uses a small sample project created by `scripts/seed-demo-data.js`
(a Node script that talks to Jira's REST API with an API token). It creates a
project with a handful of issues and comments, some of which contain questions
that were never answered and blockers that are still waiting. The video walks
through it in under five minutes: open the project page, see the board, open an
issue and see its panel, ask the Rovo agent "what's waiting for an answer?",
mark one answered, watch it leave the board.

## Limits, stated honestly

- Detection is a heuristic. It will miss a question phrased without a question
  mark, and it can flag a rhetorical question. The human override (answered /
  not-a-question / ignore) is part of the product, not an afterthought.
- The app needs comments to work with. A brand-new empty project has no loose
  ends, which is correct but makes for a boring demo — hence the seed script.
- Rovo needs a paid Jira plan (a Standard or Premium trial includes it). The
  project page and issue panel work without Rovo.
- Teamwork Graph is in Preview. If a site can't reach it, the "who can answer"
  answer falls back to Jira data and says so.
- The app does not use the Forge LLM module (it bills the developer with no
  free allowance). The only model involved is Rovo itself, through the agent.

## Entry facts

- Category: Apps for Software Teams.
- Bonus prizes entered: Best Agents (rovo:agent + reusable rovo:skill and
  rovo:action), Best app with Atlassian MCP (rovo:mcp + the open-source
  `skill.md` at the repo root), Best apps with Teamwork Graph integration.
- Not entered: Best Marketplace published app (a listing would need a paid-app
  vendor setup, and the app is free).
