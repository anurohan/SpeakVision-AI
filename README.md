# SpeakVision AI

**Practise spoken English, get specific feedback, and pick a focus for your next conversation.**

![SpeakVision AI demo: selecting a topic, talking to Maya, reviewing a grammar correction and tracking progress](docs/demo.gif)

The walkthrough uses a guest account, a typed example and a local AI reply. It is a silent, condensed capture of the app.

## How it works

![Choose a topic, speak, receive an AI response, review feedback and improve your next session](docs/workflow.gif)

| Practice | What you can do |
| --- | --- |
| Guided speaking | Explore 180 prompts across Easy, Medium and Hard. |
| Live conversation | Choose from 10 coaches, preview their voices, adjust response pauses, or review the transcript before sending. |
| Interview preparation | Rehearse mock interviews, group discussions, presentations and a six-stage assessment. |
| Feedback | Replay retained recordings, inspect timestamped corrections and review camera observations. |
| Dashboard | Compare filler rates, track speaking time and streaks, and practise suggested vocabulary. |

## Quick start · Windows

Use Chrome, Python 3.11 with the
Windows py launcher, and Node.js 22.12+ with npm. First setup needs internet
for packages and any selected speech models.

~~~powershell
git clone https://github.com/anurohan/SpeakVision-AI.git
cd SpeakVision-AI
.\start.bat
~~~

The first frontend start copies the MediaPipe runtime from npm and downloads
two checksum-verified avatar models for non-commercial practice. Later starts
reuse the local files. If downloads fail, voice mode remains available.
Basic practice works without AI credentials. To enable the local AI shown
in the demo, follow the configuration section below.

Double-click [start.bat](./start.bat), or run from the project root:

~~~powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\start.ps1
~~~

Open http://localhost:5173 and keep the terminal open. Stop with Ctrl+C.
The launcher prepares the virtual environment, installs missing dependencies,
runs Alembic and seeds 60 topics per difficulty without resetting accounts.
It reuses a matching API or selects a free backend port if 8000 is occupied.
Use one launcher at a time. A separately running Ollama service stays running.

## First session

Choose Speaking Practice, select a level and topic, then allow the microphone.
Camera tracking and saving media are separate choices. End & review saves
feedback. Enable saving before starting if you want replay. Register from
Settings to keep access across browsers; guest access depends on the cookie.
Set your timezone and goal before practising. History uses the session's
local date. Deleting media keeps feedback; deleting the account removes both.

## Architecture and configuration

React/Vite proxies /api and /api/live (WebSocket) to FastAPI. SQLAlchemy
stores profiles, sessions, retained WebM and reviews in backend/coach.db by
default. Back up the database with the server stopped. MediaPipe runs in
the browser. Whisper may process uploaded audio even when replay is off.
Browser speech recognition may use an online service. AI chat and coaching
send text to the selected endpoint; external TTS sends text for synthesis.
Do not expose these development servers to the internet.

For a fresh configuration copy [the template](./backend/.env.example) to
backend/.env **only if absent**. Restart the API after changes.

| Feature | Configuration |
|---|---|
| Free basic practice | No key required. Without chat, prompts are scripted, not AI. Local metrics are estimates. |
| Offline transcription | WHISPER=1 and WHISPER_MODEL=tiny.en. First use downloads weights; a local model directory also works. |
| Local chat | Install Ollama, run `ollama pull llama3.2:3b`, set CHAT_URL=http://127.0.0.1:11434/v1/chat/completions and CHAT_MODEL=llama3.2:3b. Launcher attempts to start Ollama. |
| Other chat | Set CHAT_URL to a full OpenAI-compatible streaming chat completions endpoint, CHAT_MODEL and AI_KEY. Keep secrets server-side. |
| Voice | TTS_URL=kokoro enables ten local neural voices. TTS_URL=windows uses installed Windows voices. Otherwise use browser synthesis or an audio/speech endpoint with TTS_KEY, TTS_MODEL and comma-separated TTS_VOICES. |
| Avatars | The downloaded models are for non-commercial practice. Override VITE_MAYA_GLB and VITE_LEO_GLB in frontend/.env.local with paths to your own licensed GLBs. Restart Vite. Facial animation needs compatible jaw and blink morphs. |

Avatar credits: [TalkingHead example assets by met4citizen](https://github.com/met4citizen/TalkingHead#readme).
Maya uses brunette.glb from Ready Player Me ([CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/)).
Leo uses avatarsdk.glb from AvatarSDK (non-commercial use). Models are renamed,
posed and animated at runtime. Replace both before commercial distribution.

## Coaches and audio displays

![Ten human coach looks and five audio-reactive displays](docs/coach-options.png)

Use **Settings → Coach** and **Coach display** to save defaults. In a conversation,
choose a different coach for just that session and select **Preview voice** before recording.
The ten human looks are styled variants of two animated rigs. Switch to Pulse, Orbit,
Aurora, Halo or Spectrum for a face-free view that reacts to the microphone and reply audio.

| English pronunciation | Male voices | Female voices |
| --- | --- | --- |
| American | Leo, Eli, Miles | Maya, Zoe, Nina |
| British | Oliver, Theo | Iris, Clara |

New Windows setups default to Kokoro. Existing users can set `TTS_URL=kokoro`
in backend/.env and relaunch. The launcher installs kokoro-onnx and downloads
about 121 MB of [voice assets](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0)
once. Synthesis runs locally on CPU. Windows and browser fallbacks depend on
installed voices and may repeat voices or accents.

## Verification checklist

With the app running, use a second PowerShell terminal from the root:

~~~powershell
Push-Location backend
& ..\.venv\Scripts\python.exe -m pytest -q
Pop-Location
Push-Location frontend
npm.cmd test
npm.cmd run build
npm.cmd run e2e
Pop-Location
~~~

- Backend: isolated SQLite tests cover accounts, catalog, session data,
  validation, deletion, timezone/streak boundaries and scripted WebSocket turns.
- Chrome: simulated devices cover 180 topics, permission denial, recording,
  pause, landmarks, replay, deletion, conversation, training modes and login.
  A configured chat provider must be reachable. Browser tests create temporary
  accounts on the running server; use a separate test database for private deployments.
- Manual: check physical mic levels, camera framing, spoken turn-taking,
  both avatars, feedback timestamps, history after restart and mobile layout.
  Automated tests do not certify coaching accuracy or physical devices.

## Troubleshooting

- Port 5173 busy: use the existing app or stop its frontend before relaunching.
  For API errors inspect backend/server.log. If packages changed, run
  `npm.cmd ci --prefix frontend` and
  `& .\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt`.
- Chat unavailable: check `ollama list` and the model name. For scripted mode
  remove CHAT_URL and CHAT_MODEL and restart. Browser voice or typed turns
  can be used when speech services are unavailable.
- No camera/mic: allow access for localhost in Chrome and Windows privacy
  settings. Wait for captured KB before ending a short replay recording.
  Keep uploads below 80 MiB. If 3D fails, enable hardware acceleration.
