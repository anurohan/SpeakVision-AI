import {
  FilesetResolver,
  PoseLandmarker,
  HandLandmarker,
  FaceLandmarker,
} from "@mediapipe/tasks-vision";
export async function track(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  active: () => boolean,
  emit: (s: string) => void,
  status: (s: string) => void,
) {
  const wasm = await FilesetResolver.forVisionTasks("/wasm");
  const options = (name: string) => ({
    baseOptions: { modelAssetPath: "/" + name + ".task" },
    runningMode: "VIDEO" as const,
  });
  const pose = await PoseLandmarker.createFromOptions(
    wasm,
    options("pose_landmarker_lite"),
  );
  const hands = await HandLandmarker.createFromOptions(wasm, {
    ...options("hand_landmarker"),
    numHands: 2,
  });
  const face = await FaceLandmarker.createFromOptions(
    wasm,
    options("face_landmarker"),
  );
  let prev: any,
    shoulder: any,
    count = 0,
    max = 0,
    last = 0;
  const ctx = canvas.getContext("2d")!;
  function frame() {
    if (!active() || video.readyState < 2) return;
    const time = performance.now(),
      p = pose.detectForVideo(video, time).landmarks[0],
      h = hands.detectForVideo(video, time).landmarks,
      f = face.detectForVideo(video, time).faceLandmarks[0];
    ctx.clearRect(0, 0, 300, 150);
    ctx.fillStyle = "#59fdeb";
    for (const v of [
      ...(p?.slice(0, 17) || []),
      ...h.flat(),
      ...[f?.[1], f?.[33], f?.[263]].filter(Boolean),
    ])
      ctx.fillRect(v.x * 300, v.y * 150, 2, 2);
    const visible = p && p[11].visibility > 0.6 && p[12].visibility > 0.6;
    status(
      "Face " +
        (f ? "visible" : "unavailable") +
        " · Shoulders " +
        (visible ? "visible" : "unavailable") +
        " · Hands " +
        (h.length || "unavailable"),
    );
    if (prev && h.length) {
      const d = Math.hypot(prev.x - h[0][0].x, prev.y - h[0][0].y);
      if (d > 0.055) count++;
      max = Math.max(max, d);
    }
    prev = h[0]?.[0];
    if (time - last > 8000) {
      last = time;
      if (count >= 7)
        emit(
          "Frequent wrist movement (" +
            count +
            " shifts, largest " +
            Math.round(max * 100) +
            "% of normalized frame). Try a deliberate pause between points.",
        );
      count = max = 0;
      if (visible) {
        const y = (p[11].y + p[12].y) / 2;
        if (shoulder !== undefined && Math.abs(y - shoulder) > 0.13)
          emit("Upper body changed height in frame.");
        shoulder = y;
        if (Math.abs(p[11].y - p[12].y) > 0.07)
          emit("Shoulders appear tilted. Check camera angle if useful.");
      }
      if (f && Math.abs((f[1].x - f[33].x) / (f[263].x - f[33].x) - 0.5) > 0.24)
        emit(
          "Face appears turned to one side. Consider checking your framing.",
        );
    }
  }
  const timer = setInterval(() => {
    try {
      frame();
    } catch {
      clearInterval(timer);
      status("Tracking unavailable");
    }
  }, 240);
  return () => {
    clearInterval(timer);
    pose.close();
    face.close();
    hands.close();
  };
}
