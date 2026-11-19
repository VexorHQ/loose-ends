// Forge storage for loose-end resolutions.
//
// The app never writes to Jira. When a human marks a loose end answered,
// not-a-question, or ignored, that decision lives here, keyed by the loose-end
// id (`PROJ-123:456`). Everything is per site, and uninstalling the app removes
// it under the Forge storage lifecycle.
//
// Uses the current Forge Key-Value Store package (@forge/kvs). The older
// `storage` export from @forge/api was removed in @forge/api v8 — importing
// it fails at runtime, so don't go back to it.
import { kvs } from "@forge/kvs";

const keyFor = (looseEndId) => `resolution:${looseEndId}`;

export async function getResolutions(looseEndIds) {
  const out = {};
  for (const id of looseEndIds || []) {
    const stored = await kvs.get(keyFor(id));
    if (stored) out[id] = stored;
  }
  return out;
}

export async function getResolution(looseEndId) {
  return kvs.get(keyFor(looseEndId));
}

export async function setResolution(looseEndId, status, byAccountId) {
  const record = {
    status,
    by: byAccountId || null,
    at: new Date().toISOString(),
  };
  await kvs.set(keyFor(looseEndId), record);
  return record;
}
