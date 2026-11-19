---
name: loose-ends-triage
description: Triage the open questions and blockers in a Jira project — list them, work out who can answer each one, and record what a human decided.
---

# Loose ends triage

Use this skill when someone asks what's waiting for an answer, what's stuck, or
who can answer a question in Jira. It turns a vague "what's blocked?" into a
short list with owners.

## What a loose end is

A comment that asks a question or says the work is waiting on someone, where
nobody but the person who wrote it has replied since. The detection is a fixed
rule in the app's code, not a judgement call: a `?` in the comment, or a phrase
like "waiting on" / "blocked by". A human can still mark any item answered,
not-a-question, or ignored.

## Steps

1. **List.** Call `list-loose-ends` for the project (or the person, if one was
   named). Read the summary: how many are open, how many are questions, how
   many are blockers, and how long the oldest has waited.
2. **Look at the oldest first.** For the two or three oldest, call
   `question-detail` to see the full comment thread and the issue around it.
   A question that has waited 30 days matters more than one from this morning.
3. **Find who can answer.** Call `who-can-answer` for each one that needs an
   owner. Prefer the assignee, then people who commented on the issue, then
   people who finished similar work. If the top candidate is carrying a lot of
   open work, say so and suggest a teammate instead.
4. **Report.** One line per loose end: issue key, what was asked, who asked,
   how long it's waited, and who can answer it. Then name the one or two that
   need attention first. Keep it short.
5. **Resolve only when asked.** Call `resolve-loose-end` only when the user
   says to mark something answered, not-a-question, or ignored. Never resolve
   on your own, and never guess a resolution.

## When the data is thin

- If an action returns a `notes` entry saying a source couldn't be read, say
  the answer may be incomplete. Don't present a partial list as a complete one.
- If a project has no loose ends, say so and name the project you checked.
- If the user asks about a person and the name matches more than one person,
  stop and ask which one — don't pick one for them.

## References

- `references/detection-rule.md` — the exact rule the code uses, with examples.
- `references/answerer-ranking.md` — how candidates are ranked, and why.
