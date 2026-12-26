import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Routes,
  Route,
  NavLink,
  Link,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import {
  AudioLines,
  LayoutDashboard,
  Mic,
  MessagesSquare,
  BriefcaseBusiness,
  Users,
  Presentation,
  Trophy,
  BookOpen,
  BookOpenCheck,
  ChartNoAxesCombined,
  History,
  Settings,
  Sun,
  Moon,
  Menu,
  ChevronRight,
  Flame,
  Clock3,
  CircleCheckBig,
  Target,
  ArrowRight,
  Play,
  Sparkles,
  GraduationCap,
  UserRound,
} from "lucide-react";
import { motion } from "framer-motion";
import {
  ui,
  api,
  warn,
  modes,
  recommendation,
  dateOffset,
  type Props,
} from "./core";
import { Library, SettingsPage, HistoryPage, Learning, Report } from "./pages";
import { Studio } from "./Studio";
import "@fontsource-variable/inter";
import "./style.css";
const Analytics = React.lazy(() => import("./Analytics"));
const icons = [
  Mic,
  MessagesSquare,
  BriefcaseBusiness,
  Users,
  Presentation,
  GraduationCap,
];
const paths = [
  "practice",
  "conversation",
  "interview",
  "discussion",
  "presentation",
  "assessment",
];
const links: [string, string, any][] = [
  ["", "Dashboard", LayoutDashboard],
  ...paths.map((p, i): [string, string, any] => [p, modes[i], icons[i]]),
  ["challenges", "Daily Challenges", Trophy],
  ["vocabulary", "Vocabulary Builder", BookOpen],
  ["mistakes", "My Mistakes", BookOpenCheck],
  ["analytics", "Progress Analytics", ChartNoAxesCombined],
  ["history", "Session History", History],
  ["settings", "Settings", Settings],
];
import { Focus } from "./Focus";
function Dashboard({ h, topics }: Props) {
  const p = h.progress,
    t = recommendation(h, topics),
    goal = h.profile.goal,
    today = p.days[p.today] || 0;
  return (
    <>
      <div className="row between">
        <div>
          <h1>
            {h.profile.name === "Guest"
              ? "Welcome to SpeakVision"
              : "Welcome, " + h.profile.name.split(" ")[0]}
            !
          </h1>
          <p>
            {h.profile.notify && today < goal * 60
              ? "Today’s goal: " +
                Math.ceil(goal - today / 60) +
                " more minutes of speaking."
              : "Small steps every day build confident communication."}
          </p>
        </div>
        <span className="pill orange">
          <Flame size={17} />
          {p.streak} day streak
        </span>
      </div>
      <div className="dashboard">
        <div>
          <section className="hero">
            <img src="/mic.svg" alt="" />
            <div className="relative">
              <small className="row">
                <Sparkles size={16} />
                RECOMMENDED FOR YOU
              </small>
              <h2>{t.title}</h2>
              <div className="row">
                <span className="tag">{t.level}</span>
                <Clock3 size={15} />
                {t.guide.duration / 60} min · Speaking practice
              </div>
              <Link className="btn white" to={"/practice/" + t.id}>
                <Play size={15} fill="currentColor" />
                Start practice
                <ArrowRight size={17} />
              </Link>
            </div>
          </section>
          <Focus h={h} topic={t} />
          <h2>Practice modes</h2>
          <div className="tiles">
            {modes.map((m, i) => {
              const Icon = icons[i];
              return (
                <Link className="card tile" to={"/" + paths[i]} key={m}>
                  <div className="row between">
                    <i className={"c" + i}>
                      <Icon />
                    </i>
                    <ChevronRight size={17} />
                  </div>
                  <h3>{m}</h3>
                  <p>
                    {
                      [
                        "Choose from 180 guided topics",
                        "Talk freely with an AI partner",
                        "Prepare for your next interview",
                        "Share ideas and debate",
                        "Rehearse with your slides",
                        "Check your interview skills",
                      ][i]
                    }
                  </p>
                </Link>
              );
            })}
          </div>
        </div>
        <div className="stack">
          <section className="card">
            <div className="row between">
              <h3>Daily goal</h3>
              <Link aria-label="Edit goal" to="/settings">
                <Target size={20} />
              </Link>
            </div>
            <div
              className="ring"
              style={{
                background:
                  "conic-gradient(var(--accent) " +
                  Math.min(100, today / goal / 0.6) +
                  "%,var(--line) 0)",
              }}
            >
              <div>
                <strong>
                  {Math.floor(today / 60)} <em>/ {goal}</em>
                </strong>
                <p>minutes</p>
              </div>
            </div>
            <div className="week">
              {Array.from({ length: 7 }, (_, i) => {
                const d = dateOffset(p.today, i - 6);
                return (
                  <div key={d}>
                    {"SMTWTFS"[new Date(d).getUTCDay()]}
                    <b
                      className={
                        p.days[d] >= 30 ? "done" : i === 6 ? "current" : ""
                      }
                    >
                      {p.days[d] >= 30 ? "✓" : Number(d.slice(-2))}
                    </b>
                  </div>
                );
              })}
            </div>
          </section>
          <section className="card">
            <h3>Your progress</h3>
            {[
              [Clock3, "Speaking minutes", Math.floor(p.total / 60)],
              [CircleCheckBig, "Sessions", h.rows.length],
              [Flame, "Longest streak", p.best + " days"],
            ].map(([Icon, label, v]: any) => (
              <div key={label} className="row metric">
                <Icon size={18} />
                {label}
                <strong>{v}</strong>
              </div>
            ))}
            <Link className="row" to="/analytics">
              View analytics <ArrowRight size={16} />
            </Link>
          </section>
        </div>
      </div>
      <div className="row between">
        <h2>Recent sessions</h2>
        <Link to="/history">View history →</Link>
      </div>
      <HistoryPage h={{ ...h, rows: h.rows.slice(0, 3) }} topics={topics} />
    </>
  );
}
function App() {
  const { dark, menu, error } = ui(),
    loc = useLocation(),
    nav = useNavigate();
  const home = useQuery({
    queryKey: ["home"],
    queryFn: async () => {
      try {
        return await api("home");
      } catch (e: any) {
        if (e.message !== "Sign in again") throw e;
        await api("auth/guest", "POST", {
          zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        });
        return api("home");
      }
    },
    retry: false,
    refetchOnWindowFocus: false,
  });
  const topics = useQuery({
    queryKey: ["topics"],
    queryFn: () => api("topics"),
  });
  if (home.error || topics.error)
    return (
      <div className="card">
        Couldn’t reach SpeakVision.{" "}
        <button onClick={() => location.reload()}>Retry</button>
      </div>
    );
  if (!home.data || !topics.data)
    return <div className="skeleton">Loading SpeakVision…</div>;
  const h = home.data,
    props = { h, topics: topics.data, refresh: home.refetch },
    slug = loc.pathname.split("/")[1];
  return (
    <div className={dark ? "dark app" : "app"}>
      <aside className={menu ? "open" : ""}>
        <Link className="brand" to="/">
          <i>
            <AudioLines />
          </i>
          SpeakVision <span>AI</span>
        </Link>
        {links.map(([path, title, Icon], i) => (
          <React.Fragment key={path}>
            {[1, 7, 10].includes(i) && (
              <small>
                {i === 1 ? "TRAINING" : i === 7 ? "LEARNING" : "INSIGHTS"}
              </small>
            )}
            <NavLink
              end={!path}
              to={"/" + path}
              onClick={() => ui.setState({ menu: false })}
            >
              <Icon />
              {title}
            </NavLink>
          </React.Fragment>
        ))}
        <button
          className="user"
          onClick={() => {
            ui.setState({ menu: false });
            nav("/settings");
          }}
        >
          <i>
            <UserRound />
          </i>
          <div>
            {h.profile.name}
            <p>{h.email ? h.profile.level : "Sign in or register"}</p>
          </div>
          <ChevronRight />
        </button>
      </aside>
      <main>
        <header>
          <button
            className="mobile"
            aria-label="Menu"
            onClick={() => ui.setState({ menu: !menu })}
          >
            <Menu />
          </button>
          {links.find((x) => x[0] === slug)?.[1] || "Session report"}
          <div className="grow" />
          <button
            aria-label="Switch theme"
            onClick={() => {
              localStorage.theme = dark ? "light" : "dark";
              ui.setState({ dark: !dark });
            }}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          <Link className="avatar" to="/settings">
            {h.profile.name[0].toUpperCase()}
          </Link>
        </header>
        {error && (
          <button
            role="alert"
            className="alert"
            onClick={() => ui.setState({ error: "" })}
          >
            {error} ×
          </button>
        )}
        <motion.article
          key={loc.pathname}
          initial={{ opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <React.Suspense fallback={<div className="skeleton">Loading…</div>}>
            <Routes>
              <Route path="/" element={<Dashboard {...props} />} />
              {paths.map((p, i) => (
                <React.Fragment key={p}>
                  <Route path={p} element={<Library {...props} index={i} />} />
                  <Route
                    path={p + "/:id"}
                    element={<Studio {...props} index={i} />}
                  />
                </React.Fragment>
              ))}
              <Route
                path="history"
                element={
                  <>
                    <h1>Session history</h1>
                    <HistoryPage {...props} />
                  </>
                }
              />
              <Route path="report/:id" element={<Report {...props} />} />
              <Route path="settings" element={<SettingsPage {...props} />} />
              <Route path="analytics" element={<Analytics {...props} />} />
              <Route path="*" element={<Learning {...props} page={slug} />} />
            </Routes>
          </React.Suspense>
        </motion.article>
      </main>
    </div>
  );
}
window.addEventListener("unhandledrejection", (e) => warn(e.reason));
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={new QueryClient()}>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </QueryClientProvider>,
);
