// Small helpers over the Jira REST API, all called as the person using the app,
// so nobody ever sees an issue they couldn't open themselves.
import api, { route } from "@forge/api";

const ISSUE_FIELDS = "summary,status,assignee,reporter,issuetype,components,labels,created,updated,comment";

async function readJson(res, what) {
  if (!res.ok) {
    throw new Error(`${what} failed (${res.status})`);
  }
  return res.json();
}

// One issue, with the fields Loose Ends needs. Returns null on 404.
export async function getIssue(issueKey) {
  const key = String(issueKey || "").trim().toUpperCase();
  if (!key) return null;
  const res = await api
    .asUser()
    .requestJira(route`/rest/api/3/issue/${key}?fields=${ISSUE_FIELDS}`);
  if (res.status === 404) return null;
  const issue = await readJson(res, `read ${key}`);
  return normalizeIssue(issue);
}

export function normalizeIssue(issue) {
  const f = issue.fields || {};
  return {
    id: issue.id,
    key: issue.key,
    summary: f.summary || "",
    status: f.status?.name || "",
    statusCategory: f.status?.statusCategory?.key || "",
    assignee: f.assignee
      ? { accountId: f.assignee.accountId, displayName: f.assignee.displayName }
      : null,
    reporter: f.reporter
      ? { accountId: f.reporter.accountId, displayName: f.reporter.displayName }
      : null,
    issueType: f.issuetype?.name || "",
    components: (f.components || []).map((c) => c.name),
    labels: f.labels || [],
    created: f.created || null,
    updated: f.updated || null,
    commentCount: f.comment?.total ?? 0,
  };
}

// All comments on an issue, oldest first, in the shape logic.js expects.
export async function getComments(issueKey) {
  const key = String(issueKey || "").trim().toUpperCase();
  const comments = [];
  let startAt = 0;
  const maxResults = 100;
  for (;;) {
    const res = await api
      .asUser()
      .requestJira(
        route`/rest/api/3/issue/${key}/comment?startAt=${startAt}&maxResults=${maxResults}&orderBy=created`
      );
    const page = await readJson(res, `read comments of ${key}`);
    for (const c of page.comments || []) {
      comments.push({
        id: String(c.id),
        authorAccountId: c.author?.accountId || null,
        authorName: c.author?.displayName || "Unknown",
        created: c.created,
        body: c.body,
      });
    }
    if (page.isLast || (page.comments || []).length < maxResults) break;
    startAt += maxResults;
    if (startAt >= 500) break; // an issue with 500+ comments has bigger problems
  }
  return comments;
}

// Issues in a project, most recently updated first. Capped so one call can't
// turn into hundreds of comment fetches on a huge project.
export async function getProjectIssues(projectKey, maxResults = 50) {
  const jql = `project = ${String(projectKey).trim().toUpperCase()} ORDER BY updated DESC`;
  const res = await api
    .asUser()
    .requestJira(
      route`/rest/api/3/search/jql?jql=${encodeURIComponent(jql)}&fields=${ISSUE_FIELDS}&maxResults=${maxResults}`
    );
  const page = await readJson(res, `search project ${projectKey}`);
  return (page.issues || []).map(normalizeIssue);
}

// Issues matching a JQL query. Used for "similar work" when ranking answerers.
export async function searchIssues(jql, maxResults = 20) {
  const res = await api
    .asUser()
    .requestJira(
      route`/rest/api/3/search/jql?jql=${encodeURIComponent(jql)}&fields=${ISSUE_FIELDS}&maxResults=${maxResults}`
    );
  const page = await readJson(res, "search issues");
  return (page.issues || []).map(normalizeIssue);
}

// Resolve a name or email to one active Jira user. Refuses ambiguous matches
// instead of guessing — the caller should ask the user which one they meant.
export async function findPerson(text) {
  const res = await api
    .asUser()
    .requestJira(route`/rest/api/3/user/search?query=${encodeURIComponent(text)}&maxResults=5`);
  const users = (await readJson(res, "search users")).filter(
    (u) => u.accountType === "atlassian" && u.active
  );
  if (users.length === 0) return { error: `no active person matches "${text}"` };
  if (users.length > 1) {
    return {
      error: `"${text}" matches ${users.length} people: ${users
        .map((u) => u.displayName)
        .join(", ")}. Ask which one.`,
    };
  }
  return { accountId: users[0].accountId, displayName: users[0].displayName };
}

export async function personName(accountId) {
  const res = await api
    .asUser()
    .requestJira(route`/rest/api/3/user?accountId=${encodeURIComponent(accountId)}`);
  if (!res.ok) return accountId;
  return (await res.json()).displayName || accountId;
}
