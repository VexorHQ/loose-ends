// Loose Ends frontend (UI Kit, @forge/react).
//
// One component serves two places: the project page (the board) and the issue
// panel (one issue's open questions). useProductContext tells us which one
// we're on — a project page has a project key, an issue panel has an issue key.
import React, { useEffect, useState } from "react";
import ForgeReconciler, {
  Box,
  Button,
  Heading,
  Inline,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Text,
  useProductContext,
} from "@forge/react";
import { invoke } from "@forge/bridge";

function waitingLabel(days) {
  if (days < 1) return "asked today";
  if (days < 2) return "waiting 1 day";
  return `waiting ${Math.floor(days)} days`;
}

function LooseEndRow({ end, onResolve, busy }) {
  const [showDetail, setShowDetail] = useState(false);
  return (
    <Box
      backgroundColor="color.background.neutral"
      padding="space.200"
      borderRadius="border.radius.100"
    >
      <Stack space="space.100">
        <Inline space="space.100" alignBlock="center">
          <Lozenge appearance={end.kind === "blocker" ? "removed" : "inprogress"}>
            {end.kind === "blocker" ? "Blocked" : "Question"}
          </Lozenge>
          <Text weight="semibold">{end.issueKey}</Text>
          <Text color="color.text.subtle">{waitingLabel(end.waitingDays)}</Text>
        </Inline>
        <Text>{end.snippet}</Text>
        <Text color="color.text.subtle" size="small">
          Asked by {end.askedBy}
          {end.askedAt ? ` on ${new Date(end.askedAt).toLocaleDateString()}` : ""} —{" "}
          {end.issueSummary}
        </Text>
        <Inline space="space.100">
          <Button appearance="subtle" onClick={() => setShowDetail(!showDetail)}>
            {showDetail ? "Hide full text" : "Show full text"}
          </Button>
          <Button appearance="primary" isDisabled={busy} onClick={() => onResolve(end.id, "answered")}>
            Mark answered
          </Button>
          <Button appearance="subtle" isDisabled={busy} onClick={() => onResolve(end.id, "not-a-question")}>
            Not a question
          </Button>
          <Button appearance="subtle" isDisabled={busy} onClick={() => onResolve(end.id, "ignored")}>
            Ignore
          </Button>
        </Inline>
        {showDetail && <Text>{end.text}</Text>}
      </Stack>
    </Box>
  );
}

function App() {
  const context = useProductContext();
  const [state, setState] = useState({ loading: true, error: null, ends: [], summary: null, notes: [] });
  const [busyId, setBusyId] = useState(null);

  const projectKey = context?.extension?.project?.key || context?.project?.key || null;
  const issueKey = context?.extension?.issue?.key || context?.issue?.key || null;

  async function load() {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      if (issueKey) {
        const res = await invoke("getIssueEnds", { issueKey });
        if (res.error) throw new Error(res.error);
        setState({ loading: false, error: null, ends: res.ends, summary: res.summary, notes: [] });
      } else if (projectKey) {
        const res = await invoke("getBoard", { projectKey });
        if (res.error) throw new Error(res.error);
        setState({ loading: false, error: null, ends: res.ends, summary: res.summary, notes: res.notes || [] });
      } else {
        setState({ loading: false, error: "Open this from a Jira project or an issue.", ends: [], summary: null, notes: [] });
      }
    } catch (e) {
      setState({ loading: false, error: e.message || String(e), ends: [], summary: null, notes: [] });
    }
  }

  useEffect(() => {
    if (projectKey || issueKey) load();
  }, [projectKey, issueKey]);

  async function resolveEnd(id, resolution) {
    setBusyId(id);
    try {
      const res = await invoke("resolveEnd", { looseEndId: id, resolution });
      if (res.error) throw new Error(res.error);
      await load();
    } catch (e) {
      setState((s) => ({ ...s, error: e.message || String(e) }));
    } finally {
      setBusyId(null);
    }
  }

  if (state.loading) {
    return (
      <Box padding="space.300">
        <Spinner size="medium" label="Looking for loose ends…" />
      </Box>
    );
  }

  const title = issueKey ? `Loose ends on ${issueKey}` : `Loose ends in ${projectKey}`;

  return (
    <Box padding="space.300">
      <Stack space="space.200">
        <Heading as="h2">{title}</Heading>
        {state.error && (
          <SectionMessage appearance="warning" title="Something went wrong">
            <Text>{state.error}</Text>
          </SectionMessage>
        )}
        {state.summary && (
          <Text color="color.text.subtle">
            {state.summary.open} open — {state.summary.questions} questions, {state.summary.blockers} blocked.
            {state.summary.oldestWaitingDays > 0 &&
              ` Oldest has been waiting ${Math.floor(state.summary.oldestWaitingDays)} days.`}
          </Text>
        )}
        {state.notes && state.notes.length > 0 && (
          <SectionMessage appearance="information" title="Some data couldn't be read">
            {state.notes.map((n, i) => (
              <Text key={i}>{n}</Text>
            ))}
          </SectionMessage>
        )}
        {state.ends.length === 0 && !state.error && (
          <SectionMessage appearance="confirmation" title="Nothing waiting">
            <Text>
              No open questions or blockers found. A loose end is a question or a
              "waiting on" note in a comment that nobody but the asker has replied
              to.
            </Text>
          </SectionMessage>
        )}
        {state.ends.map((end) => (
          <LooseEndRow key={end.id} end={end} onResolve={resolveEnd} busy={busyId === end.id} />
        ))}
        <Text color="color.text.subtle" size="small">
          A question counts as open when nobody but the person who asked it has
          replied. Mark it answered, not-a-question, or ignored when a human has
          dealt with it — that decision is yours, not the app's.
        </Text>
      </Stack>
    </Box>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
