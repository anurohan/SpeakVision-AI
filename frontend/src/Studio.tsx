import { Button } from "./button";
import { lazy, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api, modes, clock, warn, type Props } from "./core";
import { speak } from "./voice";
const Avatar = lazy(() => import("./Avatar"));
const roles = [
  "Moderator · neutral",
  "Asha · optimistic advocate",
  "Noah · skeptical analyst",
  "Ira · practical problem solver",
];
const interview = [
  "HR",
  "Behavioral",
  "Technical",
  "Software engineering",
  "Campus placement",
  "Project discussion",
  "Resume-based",
];
const stages = [
  "Introduce yourself",
  "Why should we hire you?",
  "Describe a conflict using STAR",
  "Explain an algorithm to a beginner",
  "Impromptu: a world without phones",
  "Present a project and its impact",
];
export function Studio({
  h,
  topics,
  index,
  refresh,
}: Props & { index: number }) {
  const nav = useNavigate(),
    initial = topics[Number(useParams().id) - 1] || topics[0],
    talk = [1, 2, 3].includes(index),
    group = index === 3,
    assessment = index === 5;
  const [local, useLocal] = useState(h.whisper),
    [pauseMs, setPauseMs] = useState(850),
    [reviewVoice, setReviewVoice] = useState(false),
    [topic, change] = useState(initial),
    g = topic.guide,
    [profile, setProfile] = useState({
      visual: "Human",
      ...h.profile,
      level: topic.level,
      tts: h.tts,
    }),
    [camera, cam] = useState(false),
    [overlay, show] = useState(true),
    [retain, keep] = useState(profile.retain),
    [hints, hint] = useState(true),
    [liveText, toggle] = useState(true),
    [script, write] = useState(""),
    [type, choose] = useState("HR"),
    [duration, dur] = useState(
      assessment ? 1440 : index === 2 ? 600 : g.duration,
    ),
    [prep, count] = useState(0),
    [elapsed, tick] = useState(0),
    [state, stateSet] = useState("Idle"),
    [running, run] = useState(false),
    [busy, setBusy] = useState(false),
    [status, info] = useState("Not connected"),
    [vision, view] = useState("Tracking off"),
    [speech, notice] = useState(""),
    [partial, interim] = useState(""),
    [draft, edit] = useState(""),
    [lines, render] = useState<any[]>([]),
    [slides, slide] = useState(""),
    [pdf, setPdf] = useState(false),
    [speaker, who] = useState(0),
    [retry, recover] = useState(false);
  const video = useRef<HTMLVideoElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    meter = useRef<HTMLMeterElement>(null),
    lip = useRef(0);
  const ref = useRef<any>({
      state: "Idle",
      offset: 0,
      spoken: 0,
      events: [],
      segments: [],
      messages: [],
      chunks: [],
      turn: 0,
    }),
    s = ref.current;
  const mode = modes[index] + (index === 2 ? " · " + type : "");
  const coachIndex = Math.max(
    0,
    h.coaches.findIndex((c: any) => c.name === profile.avatar),
  );
  const coach = h.coaches[coachIndex];
  function stopPreview() {
    if (s.preview) {
      s.preview.abort();
      s.preview = null;
      lip.current = 0;
      set("Idle");
    }
  }
  function preview() {
    if (s.preview) {
      stopPreview();
      return;
    }
    const ctl = new AbortController();
    s.preview = ctl;
    set("Speaking");
    speak(
      "Hi, I'm " +
        profile.avatar +
        ". Let's practise together. Would you rather travel by train or by car?",
      profile,
      coachIndex,
      lip,
      () => {
        if (!ctl.signal.aborted) {
          s.preview = null;
          set("Idle");
        }
      },
      ctl.signal,
    );
  }
  function set(v: string) {
    s.state = v;
    stateSet(v);
  }
  function now() {
    return s.offset + (s.start ? (performance.now() - s.start) / 1000 : 0);
  }
  function event(text: string, t = now()) {
    s.events.push({ text, t });
  }
  function display() {
    render([...(talk ? s.messages : s.segments)]);
  }
  function interrupt() {
    if (s.turnRec?.state === "recording") {
      s.turnRec.ondataavailable = null;
      s.turnRec.stop();
    }
    s.turnRec = null;
    s.voiceStart = 0;
    s.silence = 0;
    s.abort?.abort();
    lip.current = 0;
    s.recognition?.abort();
    clearTimeout(s.delay);
    s.pending = "";
    interim("");
  }
  function clean() {
    s.preview?.abort();
    s.closed = true;
    interrupt();
    clearInterval(s.timer);
    s.stopVision?.();
    s.stream?.getTracks().forEach((t: MediaStreamTrack) => t.stop());
    s.ctx?.close().catch(() => {});
    s.ws?.close();
  }
  useEffect(
    () => () => {
      s.gone = true;
      clean();
    },
    [],
  );
  useEffect(() => {
    if (prep > 0) {
      const id = setTimeout(() => count(prep - 1), 1000);
      return () => clearTimeout(id);
    }
  }, [prep]);
  useEffect(
    () => () => {
      if (slides) URL.revokeObjectURL(slides);
    },
    [slides],
  );
  function listen() {
    if (s.closed || s.state === "Paused") return;
    set("Listening");
    if (local && !talk) {
      notice("Local Whisper will transcribe after practice.");
      return;
    }
    if (local && talk) {
      const rec = new MediaRecorder(
        new MediaStream(s.stream.getAudioTracks()),
        { mimeType: "audio/webm", audioBitsPerSecond: 64000 },
      );
      s.turnRec = rec;
      s.voiceStart = 0;
      s.silence = 0;
      rec.ondataavailable = async (e) => {
        if (s.closed || s.turnRec !== rec) return;
        set("Thinking");
        try {
          const result = await api("transcribe", "POST", e.data);
          if (s.closed || s.turnRec !== rec || s.state !== "Thinking") return;
          const text = result.map((x: any) => x.text).join(" ");
          if (!text) {
            notice("No speech detected. Try again.");
            listen();
            return;
          }
          if (reviewVoice) {
            s.reviewAt = s.voiceStart || now();
            edit(text);
            set("Reviewing");
            notice("Check what I heard, edit if needed, then press Send.");
            return;
          }
          s.segments.push({ text, t: s.voiceStart || now() });
          notice("");
          set("Listening");
          send(text, false, true);
        } catch (e: any) {
          if (s.turnRec === rec) {
            notice(e.message);
            set("Error");
          }
        }
      };
      rec.start();
      return;
    }
    const Recognition =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;
    if (!Recognition || s.failed) {
      notice(
        "Live recognition unavailable. Type a turn or use local Whisper for solo practice.",
      );
      return;
    }
    const r = new Recognition();
    s.recognition = r;
    r.lang = "en-US";
    r.continuous = true;
    r.interimResults = true;
    r.onspeechstart = () => (s.at = now());
    r.onresult = (e: any) => {
      if (s.state !== "Listening" || s.recognition !== r) return;
      let temp = "";
      clearTimeout(s.delay);
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const line = e.results[i][0].transcript.trim();
        if (e.results[i].isFinal && line) {
          s.segments.push({ t: s.at ?? now(), text: line });
          s.at = undefined;
          s.pending = (s.pending || "") + " " + line;
          display();
        } else temp += line;
      }
      interim(temp);
      if (talk && !temp && s.pending)
        s.delay = setTimeout(
          () => send(s.pending.trim(), false, true),
          pauseMs,
        );
    };
    r.onerror = (e: any) => {
      if (!["aborted", "no-speech"].includes(e.error)) {
        s.failed = true;
        notice(
          "Recognition: " + e.error + ". Type a turn or retry recognition.",
        );
      }
    };
    r.onend = () => {
      if (
        !s.failed &&
        s.state === "Listening" &&
        !s.closed &&
        s.recognition === r
      )
        setTimeout(() => {
          if (s.state === "Listening" && s.recognition === r) listen();
        }, 300);
    };
    try {
      r.start();
    } catch {
      notice("Could not start live recognition.");
    }
  }
  function say(text: string, n = 0) {
    interrupt();
    set("Speaking");
    who(n);
    s.messages.push({
      role: "assistant",
      name: group ? roles[n] : profile.avatar,
      content: text,
    });
    display();
    const a = new AbortController();
    s.abort = a;
    speak(
      text,
      profile,
      group && n ? n : coachIndex,
      lip,
      () => {
        if (!a.signal.aborted)
          setTimeout(() => {
            if (!a.signal.aborted) {
              if (group && n === 0 && !s.introduced) {
                s.introduced = true;
                requestPanel();
              } else listen();
            }
          }, 180);
      },
      a.signal,
    );
  }
  function requestPanel() {
    if (s.ws?.readyState !== 1) {
      listen();
      return;
    }
    s.n = 1 + (s.turn++ % 3);
    s.seq = (s.seq || 0) + 1;
    s.sent = performance.now();
    set("Thinking");
    s.ws.send(
      JSON.stringify({
        turn: s.seq,
        speaker: roles[s.n],
        mode,
        topic: topic.title,
        level: topic.level,
        messages: [
          ...s.messages
            .slice(-22)
            .map((m: any) => ({ role: m.role, content: m.content })),
          {
            role: "user",
            content: "Share your own viewpoint now, then ask me to respond.",
          },
        ],
      }),
    );
  }
  function connect() {
    const ws = new WebSocket(
      (location.protocol === "https:" ? "wss" : "ws") +
        "://" +
        location.host +
        "/api/live",
    );
    s.ws = ws;
    ws.onopen = () => {
      if (s.ws === ws) info("Connected");
    };
    ws.onclose = () => {
      if (s.ws !== ws || s.closed) return;
      info("Disconnected");
      if (s.state === "Thinking") {
        set("Error");
        notice("Connection lost. Reconnect and retry.");
      }
    };
    ws.onmessage = (e) => {
      if (s.state !== "Thinking" || s.ws !== ws) return;
      const data = JSON.parse(e.data);
      if (data.turn !== s.seq) return;
      if (data.delta) {
        interim((v) => v + data.delta);
        return;
      }
      interim("");
      info("Connected · " + Math.round(performance.now() - s.sent) + " ms");
      if (data.error) {
        set("Error");
        notice(data.error);
        edit(s.messages.at(-1)?.content || "");
      } else say(data.text, s.n);
    };
  }
  function send(text: string, help = false, recognized = false) {
    text = text.trim();
    if (!text || s.closed || s.state === "Paused" || s.state === "Thinking")
      return;
    if (s.ws?.readyState !== 1) {
      notice("Reconnect before sending.");
      edit(text);
      return;
    }
    const retryTurn =
      s.messages.at(-1)?.role === "user" && s.messages.at(-1).content === text;
    interrupt();
    notice("");
    edit("");
    set("Thinking");
    if (!retryTurn) {
      if (!recognized && !help)
        s.segments.push(
          s.reviewAt != null
            ? { t: s.reviewAt, text }
            : { t: now(), text, typed: true },
        );
      s.reviewAt = undefined;
      s.messages.push({ role: "user", content: text });
    }
    display();
    s.n = group ? 1 + (s.turn++ % 3) : 0;
    s.sent = performance.now();
    s.seq = (s.seq || 0) + 1;
    s.ws.send(
      JSON.stringify({
        turn: s.seq,
        speaker: group ? roles[s.n] : profile.avatar,
        mode,
        topic: topic.title + (index === 2 ? " Resume/context: " + script : ""),
        level: topic.level,
        messages: s.messages
          .slice(-24)
          .map(({ role, content }: any) => ({ role, content })),
        help,
      }),
    );
  }
  async function start() {
    stopPreview();
    setBusy(true);
    notice("");
    count(0);
    try {
      s.closed = false;
      s.failed = false;
      s.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: camera ? { width: 640, height: 480, frameRate: 20 } : false,
      });
      if (s.gone) {
        clean();
        return;
      }
      if (camera) {
        video.current!.srcObject = s.stream;
        view("Loading landmarks…");
        import("./vision")
          .then((v) =>
            v.track(
              video.current!,
              canvas.current!,
              () => !s.closed && s.state !== "Paused",
              event,
              view,
            ),
          )
          .then((stop) => {
            if (s.closed) stop();
            else s.stopVision = stop;
          })
          .catch(() => view("Landmarks unavailable"));
      }
      s.ctx = new AudioContext();
      const a = s.ctx.createAnalyser();
      s.ctx.createMediaStreamSource(s.stream).connect(a);
      const data = new Float32Array(a.fftSize);
      s.rec = new MediaRecorder(s.stream, {
        mimeType: camera
          ? MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
            ? "video/webm;codecs=vp8,opus"
            : "video/webm"
          : "audio/webm",
        videoBitsPerSecond: 550000,
        audioBitsPerSecond: 64000,
      });
      s.rec.ondataavailable = (e: any) => {
        if (e.data.size) {
          s.chunks.push(e.data);
          s.bytes = (s.bytes || 0) + e.data.size;
          if (s.bytes > 78 * 1024 * 1024 && s.rec.state === "recording") {
            notice("Recording limit reached. Saving now.");
            stop();
          }
        }
      };
      s.rec.onerror = () =>
        notice("Recording interrupted. Saving available data.");
      s.rec.onstop = () => {
        if (!s.gone) {
          s.offset = now();
          s.start = 0;
          clean();
          run(false);
          upload();
        }
      };
      s.closed = false;
      s.start = performance.now();
      s.rec.start(1000);
      run(true);
      s.stream.getAudioTracks()[0].onended = () => {
        notice("Microphone disconnected.");
        stop();
      };
      if (talk) {
        connect();
        say(
          group
            ? "Welcome. Today we are discussing " +
                topic.title +
                ". What is your opening position?"
            : index === 2
              ? "Let’s start the " +
                type +
                " interview. " +
                (type === "HR"
                  ? topic.title
                  : (
                      {
                        Behavioral:
                          "Tell me about a disagreement you resolved.",
                        Technical:
                          "Explain a technical concept you recently learned.",
                        "Software engineering":
                          "What trade-off did you make in a system design?",
                        "Campus placement":
                          "What makes you a good fit for this role?",
                        "Project discussion":
                          "What part of your project did you own?",
                        "Resume-based":
                          "Walk me through a relevant experience on your resume.",
                      } as Record<string, string>
                    )[type])
              : "Let’s talk about " +
                topic.title +
                ". What comes to mind first?",
        );
      } else listen();
      let last = now(),
        stage = -1;
      s.timer = setInterval(() => {
        if (s.state === "Paused") return;
        const t = now();
        tick(t);
        a.getFloatTimeDomainData(data);
        const rms = Math.sqrt(
          data.reduce((sum, v) => sum + v * v, 0) / data.length,
        );
        if (meter.current) meter.current.value = rms * 8;
        if (s.state === "Listening") lip.current = Math.min(1, rms * 9);
        if (s.turnRec?.state === "recording") {
          if (rms > 0.012) {
            s.voiceStart ||= t;
            s.silence = 0;
          } else if (s.voiceStart) s.silence ||= t;
          if (
            (s.silence && t - s.silence > pauseMs / 1000) ||
            (s.voiceStart && t - s.voiceStart > 65)
          )
            s.turnRec.stop();
        }
        if (s.state === "Listening" && rms > 0.012) {
          s.spoken += Math.min(0.15, t - last);
          if (s.quiet && t - s.quiet > 2.5)
            event("Pause · " + (t - s.quiet).toFixed(1) + " seconds", s.quiet);
          s.quiet = 0;
        } else if (s.state === "Listening") {
          s.quiet ||= t;
        } else s.quiet = 0;
        last = t;
        if (assessment && stage !== Math.floor(t / 240) && t < 1440) {
          stage = Math.floor(t / 240);
          event(stages[stage]);
        }
        if (assessment && t >= 1440) stop();
      }, 100);
    } catch (e: any) {
      clean();
      notice(
        "Could not start: " +
          e.message +
          ". Check site permissions or turn off camera and retry.",
      );
    } finally {
      setBusy(false);
    }
  }
  function pause() {
    if (state === "Paused") {
      s.start = performance.now();
      s.rec.resume();
      set("Idle");
      listen();
    } else {
      s.offset = now();
      s.start = 0;
      set("Paused");
      interrupt();
      s.rec.pause();
      event("Practice paused");
    }
  }
  function stop() {
    if (s.rec?.state !== "inactive") {
      s.closed = true;
      set("Idle");
      interrupt();
      s.rec.stop();
    }
  }
  async function upload() {
    setBusy(true);
    recover(false);
    const metadata = {
      topic: initial.id,
      mode,
      seconds: s.offset,
      spoken: Math.min(s.offset, s.spoken),
      segments: s.segments,
      events: s.events,
      messages: s.messages,
      retain,
      transcribe: local,
    };
    const blob = new Blob([
      JSON.stringify(metadata) + "\n",
      ...(retain || (local && !talk) ? s.chunks : []),
    ]);
    try {
      const id = await api("sessions", "POST", blob);
      await refresh();
      nav("/report/" + id);
    } catch (e) {
      warn(e);
      recover(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="stack">
      <small>
        {mode} · {topic.level}
      </small>
      <h1>
        {assessment
          ? stages[Math.min(5, Math.floor(elapsed / 240))]
          : topic.title}
      </h1>
      <div className="studio">
        <section className="card stack">
          {talk && (
            <>
              <Avatar
                name={profile.avatar}
                state={state}
                lip={lip}
                visual={profile.visual}
                index={coachIndex}
              />
              <p>
                {h.ai
                  ? "Configured AI"
                  : "Development fallback · scripted prompts"}{" "}
                · {status} ·{" "}
                {h.neural
                  ? "Local neural voice"
                  : h.tts
                    ? "Audio lip sync enabled"
                    : "Browser voice"}
              </p>
              {group && (
                <div className="row wrap">
                  {roles.map((r, i) => (
                    <span key={r} className={speaker === i ? "pill" : "tag"}>
                      {r}
                    </span>
                  ))}
                </div>
              )}
            </>
          )}
          <video hidden={!camera} autoPlay playsInline muted ref={video} />
          <canvas ref={canvas} hidden={!camera || !overlay} />
          {camera && (
            <>
              <p>{vision}</p>
              <label>
                <input
                  type="checkbox"
                  checked={overlay}
                  onChange={() => show(!overlay)}
                />
                Landmark view
              </label>
            </>
          )}
          {slides &&
            (pdf ? (
              <iframe title="Slides" src={slides} />
            ) : (
              <img alt="Slide preview" src={slides} />
            ))}
          <div className="row between">
            <h2>
              {prep ? "Prepare " + clock(prep) : clock(elapsed)}{" "}
              {!prep && !talk && " / " + clock(duration)}
            </h2>
            <b className="danger">
              {running
                ? state === "Paused"
                  ? "Paused"
                  : "● Recording"
                : busy
                  ? "Processing…"
                  : "Ready"}
            </b>
          </div>
          {running && (
            <>
              {retain && (
                <small role="status">
                  {s.bytes
                    ? "Captured " + Math.ceil(s.bytes / 1024) + " KB"
                    : "Waiting for media..."}
                </small>
              )}
              <meter
                ref={meter}
                min="0"
                max="1"
                aria-label="Microphone level"
              />
              <p>
                {state} · {clock(elapsed)}{" "}
                {elapsed >= duration
                  ? "Target reached"
                  : "Target " + clock(duration)}
              </p>
            </>
          )}
          {!running && !retry ? (
            <>
              <div className="row wrap">
                <button
                  className="outline"
                  disabled={busy}
                  onClick={() => count(prep ? 0 : g.prep)}
                >
                  {prep ? "Cancel" : "Prepare " + g.prep + "s"}
                </button>
                <Button disabled={busy} onClick={start}>
                  Start recording
                </Button>
              </div>
              <p>
                Starting requests microphone{camera ? " and camera" : ""}{" "}
                access.{" "}
                {local
                  ? "Audio is transcribed on this server."
                  : "Browser recognition may process speech online."}{" "}
                {h.ai ? "Text is sent to your configured AI provider." : ""}{" "}
                {retain
                  ? "Recording saved on this server."
                  : "Only text and analysis retained."}
              </p>
            </>
          ) : retry ? (
            <button onClick={upload}>Retry saving session</button>
          ) : (
            <div className="row wrap">
              <button className="outline" onClick={pause}>
                {state === "Paused" ? "Resume" : "Pause"}
              </button>
              <Button onClick={stop}>End & review</Button>
              {talk && state === "Speaking" && (
                <button
                  onClick={() => {
                    interrupt();
                    listen();
                  }}
                >
                  Interrupt
                </button>
              )}
            </div>
          )}
          {speech && <p role="status">{speech}</p>}
          {talk && running && (
            <>
              <form
                className="row"
                onSubmit={(e) => {
                  e.preventDefault();
                  send(draft);
                }}
              >
                <input
                  placeholder="Type a turn or Hindi idea"
                  value={draft}
                  onChange={(e) => edit(e.target.value)}
                />
                <button disabled={state === "Thinking" || state === "Paused"}>
                  Send
                </button>
              </form>
              <div className="row wrap">
                {local && state === "Listening" && (
                  <button
                    className="outline"
                    onClick={() => {
                      if (s.turnRec?.state === "recording") s.turnRec.stop();
                    }}
                  >
                    Send voice turn
                  </button>
                )}
                {group && (
                  <button
                    disabled={state !== "Listening"}
                    onClick={() => {
                      interrupt();
                      requestPanel();
                    }}
                  >
                    Invite next speaker
                  </button>
                )}
                <button onClick={() => send(draft, true)}>
                  {" "}
                  Help me say this in English
                </button>
                {index === 1 && (
                  <button
                    disabled={state === "Paused" || state === "Thinking"}
                    onClick={() => {
                      const pool = topics.filter(
                          (t) => t.level === topic.level && t.id !== topic.id,
                        ),
                        next = pool[Math.floor(Math.random() * pool.length)];
                      change(next);
                      say(
                        "Let’s switch to " +
                          next.title +
                          ". What do you think?",
                      );
                    }}
                  >
                    Change topic
                  </button>
                )}
                {status === "Disconnected" && (
                  <button onClick={connect}>Reconnect</button>
                )}
              </div>
            </>
          )}
          {running && speech && (!local || talk) && (
            <button
              disabled={state === "Paused"}
              onClick={() => {
                interrupt();
                s.failed = false;
                notice("");
                listen();
              }}
            >
              Retry microphone recognition
            </button>
          )}
          <label>
            <input
              type="checkbox"
              checked={liveText}
              onChange={() => toggle(!liveText)}
            />
            Live transcript
          </label>
          {liveText && (
            <div className="transcript">
              {lines.map((m, i) => (
                <p key={i}>
                  {m.name || "You"}: {m.text || m.content}
                </p>
              ))}
              {partial}
            </div>
          )}
        </section>
        <div className="stack">
          <fieldset disabled={running || busy || retry} className="card stack">
            <h3>Session setup</h3>
            {index === 2 && (
              <select value={type} onChange={(e) => choose(e.target.value)}>
                {interview.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            )}
            {talk && (
              <>
                <label>
                  Avatar
                  <select
                    value={profile.avatar}
                    onChange={(e) => {
                      stopPreview();
                      setProfile({ ...profile, avatar: e.target.value });
                    }}
                  >
                    {["Female", "Male"].map((g) => (
                      <optgroup key={g} label={g}>
                        {h.coaches
                          .filter((c: any) => c.gender === g)
                          .map((c: any) => (
                            <option key={c.name} value={c.name}>
                              {c.name} · {c.accent}
                            </option>
                          ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
                <p>
                  {coach.style} ·{" "}
                  {h.neural
                    ? coach.accent + " English"
                    : "Voice depends on your provider"}
                </p>
                <button type="button" className="outline" onClick={preview}>
                  {!running && state === "Speaking"
                    ? "Stop preview"
                    : "Preview voice"}
                </button>
                <div
                  role="group"
                  aria-label="Coach display"
                  className="visualChoices"
                >
                  {[
                    "Human",
                    "Pulse",
                    "Orbit",
                    "Aurora",
                    "Halo",
                    "Spectrum",
                  ].map((v, i) => (
                    <button
                      key={v}
                      type="button"
                      aria-pressed={profile.visual === v}
                      onClick={() => setProfile({ ...profile, visual: v })}
                    >
                      <span
                        style={{
                          background: [
                            "#8075db",
                            "#28d9ff",
                            "#ac83ff",
                            "#35eac0",
                            "#ffaf50",
                            "#f979cb",
                          ][i],
                        }}
                      />
                      {v}
                    </button>
                  ))}
                </div>
              </>
            )}
            {!assessment && (
              <label>
                Target seconds
                <input
                  type="number"
                  min="30"
                  max="3600"
                  value={duration}
                  onChange={(e) => dur(+e.target.value)}
                />
              </label>
            )}
            {h.whisper && (
              <label>
                <input
                  type="checkbox"
                  checked={local}
                  onChange={() => useLocal(!local)}
                />
                Local Whisper instead of browser recognition
              </label>
            )}
            {talk && (
              <>
                <label>
                  Wait after I stop speaking
                  <select
                    value={pauseMs}
                    onChange={(e) => setPauseMs(Number(e.target.value))}
                  >
                    <option value={600}>Quick · 0.6 s</option>
                    <option value={850}>Balanced · 0.85 s</option>
                    <option value={1550}>Long pauses · 1.55 s</option>
                  </select>
                </label>
                {local && (
                  <label>
                    <input
                      type="checkbox"
                      checked={reviewVoice}
                      onChange={(e) => setReviewVoice(e.target.checked)}
                    />{" "}
                    Review voice text before sending
                  </label>
                )}
              </>
            )}
            <label>
              <input
                type="checkbox"
                checked={camera}
                onChange={() => cam(!camera)}
              />
              Camera & local tracking
            </label>
            <label>
              <input
                type="checkbox"
                checked={retain}
                onChange={() => keep(!retain)}
              />
              Save recording for replay
            </label>
            {index === 4 && (
              <label>
                Optional PDF or image
                <input
                  type="file"
                  accept="application/pdf,image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setPdf(f.type === "application/pdf");
                      slide(URL.createObjectURL(f));
                    }
                  }}
                />
              </label>
            )}
          </fieldset>
          <section className="card stack">
            <button onClick={() => hint(!hints)}>
              {hints ? "Hide" : "Show"} talking points
            </button>
            {hints && (
              <>
                <p>{g.description}</p>
                {(assessment ? stages : g.points).map((v: string) => (
                  <div key={v}>• {v}</div>
                ))}
                <p>
                  {index === 2
                    ? "STAR: Situation → Task → Action → Result"
                    : g.opening + "…"}
                </p>
                <p>Focus: {g.objectives.join(" · ")}</p>
                <strong>{g.vocabulary.join(" · ")}</strong>
                <details>
                  <summary>Review guide</summary>
                  <p>Watch for: {g.mistakes.join(" · ")}</p>
                  <p>{g.questions.join(" ")}</p>
                  <p>Rubric: {g.rubric.join(" · ")}</p>
                </details>
              </>
            )}
            <textarea
              placeholder={
                index === 2
                  ? "Resume or interview context"
                  : "Optional teleprompter notes"
              }
              value={script}
              onChange={(e) => write(e.target.value)}
            />
          </section>
        </div>
      </div>
    </div>
  );
}
