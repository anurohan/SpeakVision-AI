import { create } from "zustand";
export const ui = create(() => ({
  dark: globalThis.localStorage?.theme === "dark",
  menu: false,
  error: "",
}));
export function warn(e: any) {
  ui.setState({ error: e.message || String(e) });
}
export async function api(path: string, method = "GET", data?: unknown) {
  const r = await fetch("/api/" + path, {
    method,
    headers: {
      "Content-Type":
        data instanceof Blob ? "application/octet-stream" : "application/json",
    },
    body: data instanceof Blob ? data : JSON.stringify(data),
  });
  const json = await r.json();
  if (!r.ok)
    throw Error(
      typeof json.detail === "string"
        ? json.detail
        : "Check your inputs and try again",
    );
  return json;
}
export const levels = ["Easy", "Medium", "Hard"];
export const modes = [
  "Speaking Practice",
  "AI Conversation",
  "Mock Interview",
  "Group Discussion",
  "Presentation Practice",
  "Placement Assessment",
];
export const clock = (s: number) =>
  Math.floor(s / 60)
    .toString()
    .padStart(2, "0") +
  ":" +
  Math.floor(s % 60)
    .toString()
    .padStart(2, "0");
export const dateOffset = (d: string, i: number) =>
  new Date(Date.parse(d) + 86400000 * i).toISOString().slice(0, 10);
export function recommendation(h: any, topics: any[]) {
  let pool = topics.filter((t) => t.level === h.profile.level);
  let seen = h.rows.map((x: any) => x.topic);
  let target = h.profile.focus
    .toLowerCase()
    .split(/\W+/)
    .filter((x: string) => x.length > 3);
  const recent = h.rows.slice(0, 6);
  const struggling = recent.filter(
    (r: any) =>
      r.report.mistakes.length >= 3 ||
      r.report.events.some((e: any) => e.text.startsWith("Pause ·")),
  ).length;
  if (struggling >= 2) {
    const prior = pool.find((t) => t.id === recent[0]?.topic);
    if (prior) return prior;
  }
  if (
    h.progress.streak >= 3 &&
    recent.length >= 3 &&
    recent.every(
      (r: any) => r.report.words > 40 && r.report.mistakes.length < 2,
    )
  ) {
    const next = topics.find(
      (t) =>
        levels.indexOf(t.level) === levels.indexOf(h.profile.level) + 1 &&
        !seen.includes(t.id),
    );
    if (next) return next;
  }
  return (
    pool.find(
      (t) =>
        !seen.includes(t.id) &&
        target.some((x: string) =>
          (t.title + t.guide.category).toLowerCase().includes(x),
        ),
    ) ||
    pool.find((t) => !seen.includes(t.id)) ||
    pool[seen.length % pool.length]
  );
}
export type Props = { h: any; topics: any[]; refresh: () => Promise<any> };
