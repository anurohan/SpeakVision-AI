import { useEffect, useState, useRef } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  api,
  levels,
  modes,
  clock,
  dateOffset,
  recommendation,
  type Props,
} from "./core";
import { ArrowRight, Volume2 } from "lucide-react";
export function Library({ h, topics, index }: Props & { index: number }) {
  const [level, set] = useState(
      index === 2 ? "Hard" : index === 3 ? "Medium" : h.profile.level,
    ),
    [q, search] = useState("");
  const options = topics.filter(
    (t) => t.level === level && t.title.toLowerCase().includes(q.toLowerCase()),
  );
  const nav = useNavigate();
  return (
    <>
      <h1>{modes[index]}</h1>
      <p>
        {
          [
            "Pick a topic and practice at your own pace.",
            "Select a starting point. Change topics at any time.",
            "Choose a prompt, then configure your interviewer.",
            "Choose a topic for a moderated discussion.",
            "Choose a prompt. Slides are optional.",
            "Six stages · 4 minutes each · Practice estimates only",
          ][index]
        }
      </p>
      {index === 5 ? (
        <Link className="btn" to="121">
          Set up assessment
        </Link>
      ) : (
        <>
          <div className="row wrap">
            {levels.map((l) => (
              <button
                className={l === level ? "btn" : "outline"}
                onClick={() => set(l)}
                key={l}
              >
                {l}
              </button>
            ))}
            <input
              placeholder="Search topics"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            <button
              disabled={!options.length}
              onClick={() =>
                nav(
                  String(
                    options[Math.floor(Math.random() * options.length)].id,
                  ),
                )
              }
            >
              Surprise me
            </button>
          </div>
          <p>
            {options.length} topics ·{" "}
            {
              ["30 sec – 2 min", "2 – 5 min", "5 – 10 min"][
                levels.indexOf(level)
              ]
            }
          </p>
          <div className="tiles">
            {options.map((t) => (
              <Link className="card tile" key={t.id} to={String(t.id)}>
                <small>{t.guide.category}</small>
                <h3>{t.title}</h3>
                <div className="row between">
                  {t.guide.duration / 60} min <ArrowRight size={17} />
                </div>
              </Link>
            ))}
          </div>
        </>
      )}
    </>
  );
}
export function SettingsPage({ h, refresh }: Props) {
  const [p, set] = useState({ visual: "Human", ...h.profile }),
    [authPending, setAuthPending] = useState(false),
    [action, choose] = useState("register"),
    [msg, tell] = useState(""),
    nav = useNavigate();
  function field(key: string, label: string, options?: string[]) {
    const props = {
      value: p[key],
      onChange: (e: any) =>
        set({
          ...p,
          [key]:
            typeof p[key] === "number"
              ? Number(e.target.value)
              : e.target.value,
        }),
    };
    return (
      <label>
        {label}
        {options ? (
          <select {...props}>
            {options.map((v) => (
              <option value={v} key={v}>
                {v || "System default"}
              </option>
            ))}
          </select>
        ) : (
          <input
            {...props}
            type={typeof p[key] === "number" ? "number" : "text"}
            step="any"
            required
          />
        )}
      </label>
    );
  }
  return (
    <>
      <h1>Settings</h1>
      {authPending && <p role="status">Loading account preferences…</p>}
      <div className="stack" inert={authPending}>
        {!h.email ? (
          <form
            className="card stack"
            onSubmit={async (e) => {
              e.preventDefault();
              setAuthPending(true);
              try {
                await api("auth/" + action, "POST", {
                  ...Object.fromEntries(new FormData(e.currentTarget)),
                  zone: p.zone,
                });
                const r = await refresh();
                set(r.data.profile);
                if (action === "login") nav("/");
              } finally {
                setAuthPending(false);
              }
            }}
          >
            <h3>
              {action === "register"
                ? "Keep your guest progress"
                : "Welcome back"}
            </h3>
            {action === "register" && (
              <input name="name" placeholder="Name" required />
            )}
            <input type="email" name="email" required placeholder="Email" />
            <input
              type="password"
              name="password"
              minLength={8}
              required
              placeholder="Password · 8+ characters"
            />
            <div className="row">
              <button className="btn">
                {action === "register" ? "Create account" : "Sign in"}
              </button>
              <button
                type="button"
                onClick={() =>
                  choose(action === "register" ? "login" : "register")
                }
              >
                {action === "register" ? "Sign in instead" : "Register instead"}
              </button>
            </div>
          </form>
        ) : (
          <div className="card row between">
            {h.email}
            <button
              onClick={async () => {
                await api("logout", "POST");
                location.replace("/");
              }}
            >
              Sign out
            </button>
          </div>
        )}
        {!p.assessed && (
          <section className="card">
            <h3>Find your starting level</h3>
            <p>
              Introduce yourself, explain a choice and defend it. Review your
              recording and pick the level that feels right.
            </p>
            <div className="row">
              <Link to="/practice/1">Try a short introduction →</Link>
              <button
                onClick={async () => {
                  await api("profile", "PUT", { ...p, assessed: true });
                  set({ ...p, assessed: true });
                  await refresh();
                }}
              >
                Skip assessment
              </button>
            </div>
          </section>
        )}
        <form
          className="card stack"
          onSubmit={async (e) => {
            e.preventDefault();
            await api("profile", "PUT", p);
            await refresh();
            tell("Preferences saved");
          }}
        >
          <h3>Learning preferences</h3>
          <div className="tiles">
            {field("name", "Display name")}
            {field("level", "English level", levels)}
            {field("goal", "Daily minutes (1–120)")}
            {field("focus", "Learning goal")}
            {field("zone", "Time zone")}
            {field(
              "avatar",
              "Coach",
              h.coaches.map((c: any) => c.name),
            )}
            {field("visual", "Coach display", [
              "Human",
              "Pulse",
              "Orbit",
              "Aurora",
              "Halo",
              "Spectrum",
            ])}
            {field("voice", "Voice", [
              "",
              ...speechSynthesis.getVoices().map((v) => v.name),
            ])}
            {field("speed", "Voice speed (0.5–2)")}
          </div>
          {[
            [
              "retain",
              "Keep new recordings on this server until I delete them",
            ],
            ["notify", "Show in-app daily goal reminders"],
          ].map(([k, label]) => (
            <label key={k}>
              <input
                type="checkbox"
                checked={p[k]}
                onChange={(e) => set({ ...p, [k]: e.target.checked })}
              />
              {label}
            </label>
          ))}
          <p>
            Camera and microphone are requested only when starting practice.
            Revoke access in your browser’s site settings. Transcripts and
            feedback are saved even when recordings are off.
          </p>
          <p>
            Chat:{" "}
            {h.ai
              ? "Configured · sends text to provider"
              : "Local prompts only"}{" "}
            · Whisper: {h.whisper ? "Enabled" : "Off"} · Server RAM: {h.memory}%
          </p>
          <button className="btn">Save preferences</button>
          {msg}
        </form>
        <button
          className="danger"
          onClick={async () => {
            if (
              confirm(
                "Permanently delete your account, recordings and all progress?",
              )
            ) {
              await api("account", "DELETE");
              location.replace("/");
            }
          }}
        >
          Delete account and data
        </button>
      </div>
    </>
  );
}
export function HistoryPage({ h, topics }: Pick<Props, "h" | "topics">) {
  return (
    <div className="stack">
      {h.rows.length ? (
        h.rows.map((x: any) => (
          <Link key={x.id} className="card row between" to={"/report/" + x.id}>
            <div>
              <h3>{topics[x.topic - 1].title}</h3>
              <p>
                {x.mode} · {x.day} · {clock(x.seconds)}{" "}
                {x.saved ? "· Replay" : ""}
              </p>
            </div>
            <ArrowRight />
          </Link>
        ))
      ) : (
        <section className="card">
          <p>No sessions yet. Your recordings and feedback will appear here.</p>
          <Link to="/practice">Choose a topic →</Link>
        </section>
      )}
    </div>
  );
}
export function Report({ h, topics, refresh }: Props) {
  const id = Number(useParams().id),
    x = h.rows.find((s: any) => s.id === id),
    video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (x?.report.pending) {
      const timer = setInterval(() => refresh(), 2500);
      return () => clearInterval(timer);
    }
  }, [x?.report.pending]);
  if (!x) return <Link to="/history">Return to history</Link>;
  const r = x.report,
    t = topics[x.topic - 1],
    markers = [...r.segments, ...r.events, ...r.mistakes].sort(
      (a, b) => a.t - b.t,
    );
  return (
    <div className="stack">
      <h1>{t.title}</h1>
      <p>
        {x.mode} · {x.day} · {clock(x.seconds)} · Estimated active voice{" "}
        {clock(x.spoken)}
      </p>
      {x.saved && (
        <>
          <video controls ref={video} src={"/api/media/" + id} />
          <button
            onClick={async () => {
              if (confirm("Delete this recording? Feedback stays.")) {
                await api("media/" + id, "DELETE");
                await refresh();
              }
            }}
          >
            Delete recording
          </button>
        </>
      )}
      <section className="card stack">
        <h3>Speech metrics</h3>
        {r.words ? (
          <p>
            {r.words} words · {r.wpm ?? "—"} words/min (whole session) ·{" "}
            {r.fillers} fillers · {r.diversity}% unique words
          </p>
        ) : (
          "No transcript available. Language metrics unavailable."
        )}
        {r.notes.join(" ")}
        <h3>Original transcript</h3>
        {r.segments.map((s: any) => s.text).join(" ") || "Unavailable"}
        <h3>Local revision · check suggestions</h3>
        <div>{r.corrected || "Unavailable"}</div>
        <p>
          Pronunciation not assessed. Camera observations depend on framing and
          movement style.
        </p>
      </section>
      {r.pending && (
        <p role="status">
          Preparing AI feedback… You can return to this report later.
        </p>
      )}
      {r.ai && (
        <section className="card whitespace-pre-wrap">
          <h3>AI coaching · estimates</h3>
          {r.ai}
        </section>
      )}
      <section className="card stack">
        <h3>Next exercise</h3>
        {r.mistakes[0]?.why || "Repeat your answer with one concrete example."}
        <p>{t.guide.points.join(" → ")}</p>
        <Link to={"/practice/" + t.guide.next[0]}>
          Try {topics[t.guide.next[0] - 1].title} →
        </Link>
      </section>
      <section className="card stack">
        <h3>Timeline & suggestions</h3>
        {markers.map((m, i) => (
          <button
            className="line"
            disabled={!x.saved}
            key={i}
            onClick={() => {
              if (video.current) {
                video.current.currentTime = m.t;
                video.current.play();
              }
            }}
          >
            <strong>{clock(m.t)}</strong>{" "}
            {m.text ||
              m.kind + " · " + m.original + " → " + m.better + " · " + m.why}
          </button>
        ))}
      </section>
      {r.messages.length > 0 && (
        <section className="card">
          <h3>Conversation</h3>
          {r.messages.map((m: any, i: number) => (
            <p key={i}>
              {m.name || m.role}: {m.content}
            </p>
          ))}
        </section>
      )}
    </div>
  );
}
const lex: Record<string, string[]> = {
  usually: ["Most of the time", "I usually practice before class."],
  especially: ["In particular", "I especially enjoy debate."],
  because: ["For the reason that", "I chose it because it saves time."],
  however: ["In contrast", "However, there is a cost."],
  consequently: ["As a result", "Consequently, we changed our plan."],
  perspective: ["A point of view", "I understand your perspective."],
  outcome: ["The final result", "The outcome exceeded our goal."],
  constraint: ["A limitation", "Time was our biggest constraint."],
  alternative: ["A different option", "We tested an alternative approach."],
};
export function Learning({
  h,
  topics,
  refresh,
  page,
}: Props & { page: string }) {
  const rows: any[] = h.rows,
    p = h.progress,
    errors = rows.flatMap((x, i) =>
      x.report.mistakes.map((m: any) => ({ ...m, day: x.day, i })),
    );
  const groups = Array.from(new Set(errors.map((x) => x.kind)))
    .map((k) => errors.filter((x) => x.kind === k))
    .sort((a, b) => b.length - a.length);
  async function save(term: string, stage: number, sentence = "") {
    await api("review", "PUT", {
      term,
      stage,
      sentence,
      due: Date.now() + 86400000 * (stage ? 2 ** (stage - 1) : 0),
    });
    await refresh();
  }
  if (page === "mistakes")
    return (
      <div className="stack">
        <h1>My mistakes</h1>
        <p>Pattern matches are suggestions, not definitive corrections.</p>
        {!groups.length && "No patterns detected yet."}
        {groups.map((g) => {
          const m = g[0];
          return (
            <section className="card stack" key={m.kind}>
              <h3>
                {m.kind} · {g.length} occurrences
              </h3>
              <p>
                {g.at(-1).day} — {m.day} · {g.filter((x) => x.i < 3).length} in
                last three sessions
              </p>
              {g.map((x, i) => (
                <div key={i}>
                  {x.original} → <b>{x.better}</b>
                </div>
              ))}
              {m.why}
              <button
                onClick={() => save(m.kind, h.reviews[m.kind]?.stage ? 0 : 1)}
              >
                {h.reviews[m.kind]?.stage ? "Understood ✓" : "Mark understood"}
              </button>
            </section>
          );
        })}
      </div>
    );
  const words = Array.from(
    new Set<string>(rows.flatMap((x) => topics[x.topic - 1].guide.vocabulary)),
  );
  if (page === "vocabulary")
    return (
      <>
        <h1>Vocabulary builder</h1>
        <p>
          Suggested words from your practice topics. Open a card to review it.
        </p>
        {!words.length && (
          <Link to="/practice">Practice a topic to collect words →</Link>
        )}
        <div className="tiles">
          {words.map((w) => {
            const r = h.reviews[w];
            return (
              <details key={w} className="card">
                <summary>
                  {w} ·{" "}
                  {r?.due > Date.now()
                    ? "Review " + new Date(r.due).toLocaleDateString()
                    : "Due now"}
                </summary>
                <p>{lex[w].join(" · ")}</p>
                <button
                  aria-label="Listen"
                  onClick={() =>
                    speechSynthesis.speak(new SpeechSynthesisUtterance(w))
                  }
                >
                  <Volume2 />
                </button>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    save(
                      w,
                      Math.min(12, (r?.stage || 0) + 1),
                      String(new FormData(e.currentTarget).get("sentence")),
                    );
                  }}
                >
                  <input
                    name="sentence"
                    defaultValue={r?.sentence}
                    placeholder="Use it in a sentence"
                  />
                  <button>Remembered</button>
                  <button type="button" onClick={() => save(w, 0, r?.sentence)}>
                    Again
                  </button>
                </form>
              </details>
            );
          })}
        </div>
      </>
    );
  const t = recommendation(h, topics),
    week = Array.from(
      { length: 7 },
      (_, i) => p.days[dateOffset(p.today, -i)] || 0,
    ).filter((v) => v >= 30).length;
  return (
    <div className="stack">
      <h1>Daily challenges</h1>
      <section className="card stack">
        <h3>{t.title}</h3>
        {groups[0]?.[0].why || "Make your main point in one clear sentence."}
        {words.length > 0 && " Include the word “" + words[0] + "”."}
        <Link to={"/practice/" + t.id}>Start challenge →</Link>
      </section>
      {[
        [
          "Daily speaking minutes",
          Math.floor((p.days[p.today] || 0) / 60),
          h.profile.goal,
        ],
        ["Active days this week", week, 5],
        ["Consistency", p.best, 7],
        ["30-day challenge", p.best, 30],
        ["Words collected", words.length, 9],
        ["Interviews", rows.filter((x) => x.mode.startsWith("Mock")).length, 1],
        ["Unique topics", new Set(rows.map((x) => x.topic)).size, 10],
      ].map(([label, v, n]) => (
        <section className="card" key={label}>
          {label} · {v} / {n} {v >= n ? "✓" : ""}
          <progress value={v} max={n} />
        </section>
      ))}
    </div>
  );
}
