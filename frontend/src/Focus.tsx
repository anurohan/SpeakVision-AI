import { Link } from "react-router-dom";
import { ArrowUpRight, AudioLines } from "lucide-react";

const phrases: Record<string, string> = {
  usually: "I usually start my day with a walk.",
  especially: "I enjoy sports, especially cricket.",
  because: "I chose this topic because it matters to me.",
  however: "It was difficult. However, I kept going.",
  consequently: "We missed the bus. Consequently, we arrived late.",
  perspective: "From my perspective, the benefits outweigh the cost.",
  outcome: "The outcome was better than we expected.",
  constraint: "Time was our biggest constraint.",
  alternative: "A cheaper alternative would be to share resources.",
  recently: "I recently learned a new skill.",
  instead: "I decided to try a different approach instead.",
  finally: "Finally, we found a solution.",
  although: "Although I was nervous, I spoke clearly.",
  example: "For example, I practised with a friend.",
  prefer: "I prefer working in a team.",
};

export function focusData(h: any, topic: any) {
  const recent = h.rows.filter((x: any) => x.report.words > 0).slice(0, 6);
  const used = new Set(
    recent.flatMap((x: any) =>
      x.report.segments.flatMap(
        (s: any) => s.text.toLowerCase().match(/[a-z]+/g) || [],
      ),
    ),
  );
  const pool = [
    ...new Set<string>([...topic.guide.vocabulary, ...Object.keys(phrases)]),
  ];
  const rank = (w: string) =>
    Number(used.has(w)) + 2 * Number(!!h.reviews[w]?.stage);
  const words = pool.sort((a, b) => rank(a) - rank(b)).slice(0, 3);
  const mistakes = recent
    .flatMap((x: any) => x.report.mistakes)
    .filter((m: any) => !h.reviews[m.kind]?.stage);
  const counts = new Map<string, number>();
  for (const m of mistakes) counts.set(m.kind, (counts.get(m.kind) || 0) + 1);
  const top = mistakes.sort(
    (a: any, b: any) => counts.get(b.kind)! - counts.get(a.kind)!,
  )[0];
  const rate = (r: any) => (100 * r.fillers) / r.words;
  const delta =
    recent.length > 1
      ? Number((rate(recent[0].report) - rate(recent[1].report)).toFixed(1))
      : null;
  return { words, top, count: top ? counts.get(top.kind) : 0, delta, recent };
}

export function Focus({ h, topic }: { h: any; topic: any }) {
  const { words, top, count, delta, recent } = focusData(h, topic);
  const last = recent[0]?.report;
  return (
    <section className="card focusPanel">
      <div className="row between wrap">
        <h3 className="row">
          <AudioLines size={20} />
          Your conversation focus
        </h3>
        <Link className="row" to={"/conversation/" + topic.id}>
          Practise now <ArrowUpRight size={16} />
        </Link>
      </div>
      {last && (
        <div className="focusStats">
          <div>
            <strong>{last.words}</strong>Latest word count
          </div>
          <div>
            <strong>{last.diversity}%</strong>Unique words
          </div>
          <div>
            <strong>{last.fillers}</strong>Fillers
          </div>
        </div>
      )}
      <p>
        {delta === null
          ? last
            ? "Complete another transcript to compare your filler rate."
            : "Complete a session with a transcript to see your speaking trends."
          : delta === 0
            ? "Your filler rate is unchanged from the previous transcript."
            : Math.abs(delta) +
              " " +
              (delta < 0 ? "fewer" : "more") +
              " fillers per 100 words than in your previous transcript."}
      </p>
      <div className="drill">
        <b>
          {top
            ? top.kind +
              " · " +
              count +
              " flags in " +
              recent.length +
              " recent transcripts"
            : "Try a 30-second answer"}
        </b>
        <p>
          {top?.why ||
            "Give your opinion, explain why, then add one real example."}
        </p>
        {top && (
          <details>
            <summary>See your correction</summary>
            {top.original} → <b>{top.better}</b>
          </details>
        )}
      </div>
      <b>Words to try next</b>
      <p>Pick one to use in your next answer.</p>
      <div className="wordList">
        {words.map((w) => (
          <details key={w}>
            <summary>{w}</summary>
            <p>
              {phrases[w] ||
                "Try using this word in a sentence about " + topic.title + "."}
            </p>
          </details>
        ))}
      </div>
    </section>
  );
}
