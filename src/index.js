// Loose Ends: Rovo actions + the UI resolver.
//
// The actions are what the Rovo agent calls and what the MCP module exposes.
// The resolver is what the project page and issue panel call. Both sides share
// the same scan code below, so the board, the panel, the agent and MCP always
// agree with each other.
import Resolver from "@forge/resolver";
import { getIssue, getComments, getProjectIssues, searchIssues, findPerson, personName } from "./jira.js";
import { twgAll, Q, userAri, workItemAri } from "./twg.js";
import { adfToText, findLooseEnds, sortOldestFirst, summarizeLooseEnds, rankAnswerers } from "./logic.js";
import { getResolutions, setResolution } from "./store.js";

const log = (event, data) => console.log(JSON.stringify({ looseEnds: event, ...data }));

const accountIdOf = (payload, context) =>
  context?.accountId || payload?.context?.accountId || null;

// Scan a project for loose ends. Reads the N most recently updated issues
// (those are the ones with recent comments), then the comments on each.
// Returns { ends, summary, notes }.
async function scanProject(projectKey, maxIssues = 25) {
  const notes = [];
  const issues = await getProjectIssues(projectKey, maxIssues);
  const allEnds = [];

  for (const issue of issues) {
    if (!issue.commentCount) continue;
    let comments;
    try {
      comments = await getComments(issue.key);
    } catch (e) {
      notes.push(`could not read comments on ${issue.key}: ${e.message}`);
      continue;
    }
    const ids = comments.map((c) => `${issue.key}:${c.id}`);
    const resolutions = await getResolutions(ids);
    allEnds.push(...findLooseEnds(issue, comments, resolutions));
  }

  // Issues arrive most-recently-updated first; the board is oldest-waiting
  // first (as the demo video shows), so re-sort the merged list.
  const open = sortOldestFirst(allEnds.filter((e) => e.status === "open"));
  return { ends: open, summary: summarizeLooseEnds(allEnds), notes };
}

// Rebuild one loose end from its id (`PROJ-123:456`). Returns null when the
// issue or the comment no longer exists.
async function loadLooseEnd(looseEndId) {
  const [issueKey, commentId] = String(looseEndId || "").split(":");
  if (!issueKey || !commentId) return null;
  const issue = await getIssue(issueKey);
  if (!issue) return null;
  const comments = await getComments(issueKey);
  const resolutions = await getResolutions([looseEndId]);
  const ends = findLooseEnds(issue, comments, resolutions);
  return ends.find((e) => e.id === looseEndId) || null;
}

function projectKeyOf(payload) {
  if (payload?.projectKey) return String(payload.projectKey).trim().toUpperCase();
  if (payload?.context?.jira?.projectKey) return String(payload.context.jira.projectKey).trim().toUpperCase();
  const issueKey = payload?.context?.jira?.issueKey;
  if (issueKey) return String(issueKey).split("-")[0].toUpperCase();
  return null;
}

// --- Rovo actions -----------------------------------------------------------

export async function listLooseEnds(payload) {
  const t0 = Date.now();
  const projectKey = projectKeyOf(payload);
  if (!projectKey) {
    return { error: "Which project? Give me a project key such as PROJ." };
  }

  let askedBy = null;
  const asked = String(payload?.assignee || "").trim();
  if (asked) {
    const person = await findPerson(asked);
    if (person.error) return { error: person.error };
    askedBy = person;
  }

  const maxResults = Math.min(Math.max(parseInt(payload?.maxResults, 10) || 25, 1), 100);
  const { ends, summary, notes } = await scanProject(projectKey, 25);

  let list = ends;
  if (askedBy) {
    list = ends.filter(
      (e) => e.askedByAccountId === askedBy.accountId
    );
  }
  log("list-loose-ends", { projectKey, found: ends.length, ms: Date.now() - t0 });
  return {
    projectKey,
    summary,
    looseEnds: list.slice(0, maxResults).map((e) => ({
      id: e.id,
      issueKey: e.issueKey,
      issueSummary: e.issueSummary,
      issueStatus: e.issueStatus,
      kind: e.kind,
      snippet: e.snippet,
      askedBy: e.askedBy,
      askedAt: e.askedAt,
      waitingDays: e.waitingDays,
    })),
    notes,
  };
}

export async function questionDetail(payload) {
  const id = String(payload?.looseEndId || "").trim();
  if (!id) return { error: "Which loose end? Give me its id." };
  const [issueKey, commentId] = id.split(":");
  if (!issueKey || !commentId) return { error: `That id doesn't look like a loose end id: ${id}.` };

  const issue = await getIssue(issueKey);
  if (!issue) return { error: `${issueKey} does not exist or you cannot see it.` };
  const comments = await getComments(issueKey);
  const resolutions = await getResolutions([id]);
  const ends = findLooseEnds(issue, comments, resolutions);
  const end = ends.find((e) => e.id === id);
  if (!end) return { error: `I can't find a loose end with id ${id}. It may have been deleted with its issue.` };

  const thread = comments.map((c) => ({
    id: c.id,
    author: c.authorName,
    created: c.created,
    text: adfToText(c.body),
  }));
  return {
    looseEnd: end,
    issue: {
      key: issue.key,
      summary: issue.summary,
      status: issue.status,
      assignee: issue.assignee?.displayName || null,
    },
    thread,
  };
}

export async function whoCanAnswer(payload, context) {
  const id = String(payload?.looseEndId || "").trim();
  if (!id) return { error: "Which loose end? Give me its id." };
  const end = await loadLooseEnd(id);
  if (!end) return { error: `I can't find a loose end with id ${id}.` };

  const notes = [];
  const candidates = [];
  const issue = await getIssue(end.issueKey);
  const comments = await getComments(end.issueKey);

  if (issue?.assignee) {
    candidates.push({ accountId: issue.assignee.accountId, displayName: issue.assignee.displayName, reason: `assigned to ${issue.key}`, weight: 3 });
  }
  if (issue?.reporter && issue.reporter.accountId !== issue.assignee?.accountId) {
    candidates.push({ accountId: issue.reporter.accountId, displayName: issue.reporter.displayName, reason: `reported ${issue.key}`, weight: 2 });
  }
  const commenters = new Map();
  for (const c of comments) {
    if (!c.authorAccountId || c.authorAccountId === end.askedByAccountId) continue;
    commenters.set(c.authorAccountId, c.authorName);
  }
  for (const [accountId, displayName] of commenters) {
    candidates.push({ accountId, displayName, reason: `commented on ${issue.key}`, weight: 2 });
  }

  // People who finished similar work: same project and issue type, done in
  // the last 180 days. Their assignees have done this kind of work before.
  try {
    const typeClause = issue?.issueType ? ` AND issuetype = "${issue.issueType}"` : "";
    const similar = await searchIssues(
      `project = ${issue.key.split("-")[0]}${typeClause} AND statusCategory = Done AND resolved >= -180d ORDER BY resolved DESC`,
      20
    );
    for (const s of similar) {
      if (s.assignee) {
        candidates.push({ accountId: s.assignee.accountId, displayName: s.assignee.displayName, reason: `finished similar work (${s.key})`, weight: 2 });
      }
    }
  } catch (e) {
    notes.push(`could not search for similar finished work: ${e.message}`);
  }

  // The assignee's teams, from the Teamwork Graph — teammates are the next
  // people to ask when the assignee is away or overloaded. If the graph can't
  // be read on this site, the Jira answers above still stand.
  if (issue?.assignee) {
    const teams = await twgAll("userTeams", Q.userTeams, { userId: userAri(issue.assignee.accountId) }, "atlassianUserInTeams");
    if (!teams.ok) {
      notes.push(`teamwork graph could not be read: ${teams.error}`);
    } else {
      for (const team of teams.nodes.slice(0, 3)) {
        const members = await twgAll("teamMembers", Q.teamMembers, { teamAri: team.id }, "atlassianTeamMembers");
        if (!members.ok) {
          notes.push(`members of ${team.displayName} could not be read: ${members.error}`);
          continue;
        }
        for (const m of members.nodes) {
          if (m.accountId === end.askedByAccountId) continue;
          candidates.push({ accountId: m.accountId, displayName: m.name, reason: `on the same team as the assignee (${team.displayName})`, weight: 1 });
        }
      }
    }

    // Workload check on the top candidate, so the agent can say "they're
    // carrying a lot right now" instead of just naming them.
    const workload = await twgAll("assignedWork", Q.assignedWork, { userId: userAri(issue.assignee.accountId) }, "atlassianUserAssignedJiraWorkItems");
    if (workload.ok) {
      const open = workload.nodes.filter((w) => w.status?.name && !/^(done|closed|resolved)$/i.test(w.status.name));
      if (open.length >= 10) {
        notes.push(`${issue.assignee.displayName} has ${open.length} open items right now, so a teammate may be faster.`);
      }
    }
  }

  const answerers = rankAnswerers(candidates, 5);
  log("who-can-answer", { looseEndId: id, candidates: answerers.length });
  return { looseEnd: end, answerers, notes };
}

export async function resolveLooseEnd(payload, context) {
  const id = String(payload?.looseEndId || "").trim();
  const resolution = String(payload?.resolution || "").trim();
  if (!id) return { error: "Which loose end? Give me its id." };
  if (!["answered", "not-a-question", "ignored"].includes(resolution)) {
    return { error: `Resolution must be "answered", "not-a-question", or "ignored" — not "${resolution}".` };
  }
  const end = await loadLooseEnd(id);
  if (!end) return { error: `I can't find a loose end with id ${id}.` };
  const record = await setResolution(id, resolution, accountIdOf(payload, context));
  return { looseEndId: id, resolution: record.status, resolvedAt: record.at };
}

// --- UI resolver (project page + issue panel) -------------------------------

const resolver = new Resolver();

resolver.define("getBoard", async (req) => {
  const projectKey = String(req.payload?.projectKey || "").trim().toUpperCase();
  if (!projectKey) return { error: "No project key." };
  const { ends, summary, notes } = await scanProject(projectKey, 50);
  return { projectKey, ends, summary, notes };
});

resolver.define("getIssueEnds", async (req) => {
  const issueKey = String(req.payload?.issueKey || "").trim().toUpperCase();
  if (!issueKey) return { error: "No issue key." };
  const issue = await getIssue(issueKey);
  if (!issue) return { error: `${issueKey} does not exist or you cannot see it.` };
  const comments = await getComments(issueKey);
  const ids = comments.map((c) => `${issueKey}:${c.id}`);
  const resolutions = await getResolutions(ids);
  const ends = findLooseEnds(issue, comments, resolutions).filter((e) => e.status === "open");
  return { issueKey, issue, ends, summary: summarizeLooseEnds(ends) };
});

resolver.define("resolveEnd", async (req) => {
  const id = String(req.payload?.looseEndId || "").trim();
  const resolution = String(req.payload?.resolution || "").trim();
  if (!id || !["answered", "not-a-question", "ignored"].includes(resolution)) {
    return { error: "Bad loose end id or resolution." };
  }
  const accountId = req.context?.accountId || null;
  const record = await setResolution(id, resolution, accountId);
  return { looseEndId: id, resolution: record.status, resolvedAt: record.at };
});

resolver.define("whoAmI", async (req) => {
  const accountId = req.context?.accountId || null;
  if (!accountId) return { displayName: null };
  return { displayName: await personName(accountId) };
});

export const resolverHandler = resolver.getDefinitions();
export const handler = resolverHandler;
