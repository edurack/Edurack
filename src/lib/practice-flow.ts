// A guest handoff contains question IDs only. Never write anonymous answers to an account.
const key = "edurack:preview:v1";
export function rememberPreview(scope: string, ids: string[]) {
  try { sessionStorage.setItem(key, JSON.stringify({ scope, ids, at: Date.now() })); }
  catch { /* The return URL still preserves the chapter. */ }
}

export function previewIds(scope: string): string[] {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (saved?.scope === scope && Date.now() - saved.at < 3600000 && Array.isArray(saved.ids))
      return saved.ids.filter((id: unknown) => typeof id === "string");
  } catch { /* Optional same-tab handoff. */ }
  return [];
}

export function afterPreview<T extends { id: string }>(questions: T[], seen: string[]) {
  if (!seen.length) return questions;
  const remaining = questions.filter(q => !seen.includes(q.id));
  return remaining.length ? remaining : questions;
}

// Keep the submitted question visible until Next, even when its status changed.
export function sessionRows<T extends { id: string; status: string }>(
  rows: T[], filter: "new" | "unsolved" | "wrong" | "all",
) {
  return rows.filter(q => filter === "all" || (filter === "new"
    ? q.status === "new" || q.status === "revealed"
    : filter === "unsolved" ? q.status !== "correct" : q.status === "wrong"));
}

export function reviewIds(results: Record<string, { isCorrect: boolean; revealed: boolean }>) {
  return Object.keys(results).filter(id => results[id].revealed || !results[id].isCorrect);
}
