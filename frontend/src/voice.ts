export async function speak(
  text: string,
  profile: any,
  which: number,
  lip: { current: number },
  done: () => void,
  signal: AbortSignal,
) {
  if (profile.tts) {
    try {
      const response = await fetch("/api/voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, which }),
        signal,
      });
      if (!response.ok) throw Error();
      const ctx = new AudioContext(),
        src = ctx.createBufferSource(),
        meter = ctx.createAnalyser();
      src.buffer = await ctx.decodeAudioData(await response.arrayBuffer());
      if (signal.aborted) {
        ctx.close();
        return;
      }
      await ctx.resume();
      if (signal.aborted) {
        ctx.close();
        return;
      }
      src.playbackRate.value = profile.speed;
      src.connect(meter);
      meter.connect(ctx.destination);
      const data = new Uint8Array(meter.frequencyBinCount);
      const timer = setInterval(() => {
        meter.getByteFrequencyData(data);
        lip.current = data.reduce((a, b) => a + b, 0) / data.length / 75;
      }, 40);
      src.onended = () => {
        clearInterval(timer);
        lip.current = 0;
        ctx.close();
        done();
      };
      signal.addEventListener("abort", () => src.stop());
      src.start();
      return;
    } catch {
      if (signal.aborted) return;
    }
  }
  const u = new SpeechSynthesisUtterance(text),
    voices = speechSynthesis.getVoices().filter((v) => v.lang.startsWith("en"));
  u.voice =
    (which === 0 && voices.find((v) => v.name === profile.voice)) ||
    voices[which % voices.length] ||
    null;
  u.lang = "en-US";
  u.rate = profile.speed * (profile.level === "Easy" ? 0.88 : 1);
  u.pitch =
    [1, 1.04, 0.86, 1.12, 1.09, 1.17, 0.93, 0.97, 0.78, 1.08][which] ?? 1;
  let timer: ReturnType<typeof setInterval>;
  const clear = () => {
    clearInterval(timer);
    lip.current = 0;
  };
  u.onstart = () => {
    if (signal.aborted) return;
    timer = setInterval(() => {
      lip.current = 0.12 + 0.19 * Math.abs(Math.sin(performance.now() * 0.014));
    }, 50);
  };
  u.onend = u.onerror = () => {
    clear();
    if (!signal.aborted) done();
  };
  signal.addEventListener("abort", clear, { once: true });
  signal.addEventListener("abort", () => speechSynthesis.cancel());
  speechSynthesis.speak(u);
}
