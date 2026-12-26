import io
import wave
from functools import lru_cache

# Stable indices: the first four also serve as the discussion panel.
CAST = {
    "Leo": ("am_michael", 1.02, "direct and practical"),
    "Maya": ("af_heart", 0.98, "warm and encouraging"),
    "Oliver": ("bm_george", 0.96, "measured and analytical"),
    "Iris": ("bf_emma", 1.00, "curious and precise"),
    "Eli": ("am_puck", 1.08, "energetic and informal"),
    "Zoe": ("af_bella", 1.06, "friendly and playful"),
    "Theo": ("bm_daniel", 0.93, "patient and reflective"),
    "Clara": ("bf_alice", 0.95, "formal and structured"),
    "Miles": ("am_onyx", 1.00, "concise and candid"),
    "Nina": ("af_sarah", 0.92, "calm and reassuring"),
}


@lru_cache(maxsize=1)
def engine():
    import onnxruntime as rt
    from kokoro_onnx import Kokoro
    options = rt.SessionOptions()
    options.intra_op_num_threads = 4
    session = rt.InferenceSession("data/kokoro-v1.0.int8.onnx", options,
                                  providers=["CPUExecutionProvider"])
    return Kokoro.from_session(session, "data/voices-v1.0.bin")


def render(text, index):
    import numpy as np
    voice, speed, _ = list(CAST.values())[index]
    samples, rate = engine().create(text, voice=voice, speed=speed,
        lang="en-gb" if voice.startswith("b") else "en-us", trim=False)
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as wav:
        wav.setparams((1, 2, rate, 0, "NONE", "NONE"))
        wav.writeframes((np.clip(samples, -1, 1)*32767).astype("<i2").tobytes())
    return buffer.getvalue()
