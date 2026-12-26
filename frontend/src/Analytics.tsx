import { useState } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
} from "recharts";
import { dateOffset, levels, type Props } from "./core";
export default function Analytics({ h, topics }: Props) {
  const [range, set] = useState(7),
    [metric, pick] = useState("minutes"),
    p = h.progress,
    rows: any[] = h.rows;
  const data = Array.from({ length: range }, (_, i) => {
    const day = dateOffset(p.today, i - range + 1),
      list = rows.filter((r) => r.day === day && r.report.words),
      avg = (k: string) =>
        list.length
          ? Math.round(list.reduce((a, x) => a + x.report[k], 0) / list.length)
          : null;
    return {
      day: day.slice(5),
      minutes: +((p.days[day] || 0) / 60).toFixed(1),
      wpm: avg("wpm"),
      fillers: avg("fillers"),
      diversity: avg("diversity"),
      flags: list.length
        ? list.reduce((a, x) => a + x.report.mistakes.length, 0)
        : null,
    };
  });
  const recent = rows.filter((x) => x.report.words),
    last = recent[0]?.report,
    first = recent.at(-1)?.report;
  const month = p.today.slice(0, 7),
    start = month + "-01",
    days = Array.from({ length: 31 }, (_, i) => dateOffset(start, i)).filter(
      (d) => d.startsWith(month),
    );
  const counts: Record<string, number> = {};
  rows
    .flatMap((r) => r.report.mistakes)
    .forEach((m) => (counts[m.kind] = (counts[m.kind] || 0) + 1));
  return (
    <div className="stack">
      <h1>Progress analytics</h1>
      <section className="card stack">
        <div className="row wrap">
          <select value={range} onChange={(e) => set(+e.target.value)}>
            <option value={7}>Past week</option>
            <option value={30}>Past month</option>
          </select>
          <select value={metric} onChange={(e) => pick(e.target.value)}>
            {["minutes", "wpm", "fillers", "diversity", "flags"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </div>
        <ResponsiveContainer width="100%" height={235}>
          <LineChart data={data}>
            <CartesianGrid vertical={false} stroke="#ddd" />
            <XAxis dataKey="day" />
            <YAxis width={36} />
            <Tooltip />
            <Line strokeWidth={3} stroke="#6554ea" dataKey={metric} />
          </LineChart>
        </ResponsiveContainer>
        <p>
          Minutes use estimated voice activity. Speech rates, fillers and unique
          word percentages are session averages. Flags count local suggestions.
        </p>
      </section>
      <div className="tiles">
        {levels.map((l) => {
          const n = new Set(
            rows
              .filter((r) => topics[r.topic - 1].level === l)
              .map((r) => r.topic),
          ).size;
          return (
            <div key={l} className="card">
              {l} · {n}/60 topics
              <progress max={60} value={n} />
            </div>
          );
        })}
      </div>
      <section className="card">
        <h3>{month} · Practice calendar</h3>
        <div className="calendar">
          {days.map((d) => (
            <span
              key={d}
              title={d + " · " + Math.floor(p.days[d] || 0) + "s"}
              style={{
                background: p.days[d]
                  ? "rgba(101,84,234," +
                    Math.min(1, 0.25 + p.days[d] / (60 * h.profile.goal)) +
                    ")"
                  : undefined,
              }}
            >
              {d.slice(-2)}
            </span>
          ))}
        </div>
        <p>
          {p.streak} day streak · Best {p.best} ·{" "}
          {days.filter((d) => d < p.today && !(p.days[d] >= 30)).length} missed
          days this month · 30 seconds active speech qualifies.
        </p>
      </section>
      {last && (
        <section className="card">
          <h3>First → latest transcript</h3>
          <p>
            WPM {first.wpm} → {last.wpm} · Fillers {first.fillers} →{" "}
            {last.fillers} · Diversity {first.diversity}% → {last.diversity}%
          </p>
          <ResponsiveContainer width="100%" height={240}>
            <RadarChart
              data={[
                { skill: "Unique words %", value: last.diversity },
                {
                  skill: "Non-filler %",
                  value: 100 - (100 * last.fillers) / last.words,
                },
                {
                  skill: "Voice time %",
                  value: (100 * recent[0].spoken) / (recent[0].seconds || 1),
                },
              ]}
            >
              <PolarGrid />
              <PolarAngleAxis dataKey="skill" />
              <Radar dataKey="value" fill="#6954df" fillOpacity={0.4} />
            </RadarChart>
          </ResponsiveContainer>
          <p>Descriptive ratios, not quality scores.</p>
          {Object.entries(counts).map(([k, n]) => (
            <p key={k}>
              {k}: {n}
            </p>
          ))}
        </section>
      )}
      <div className="card">
        Interviews: {rows.filter((x) => x.mode.startsWith("Mock")).length} ·
        Group discussion turns:{" "}
        {
          rows
            .filter((x) => x.mode.startsWith("Group"))
            .flatMap((x) =>
              x.report.messages.filter((m: any) => m.role === "user"),
            ).length
        }
      </div>
    </div>
  );
}
