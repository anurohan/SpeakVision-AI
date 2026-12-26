from db import *
import coach, time, secrets, hashlib, asyncio, collections, json
from fastapi import (
    FastAPI,
    BackgroundTasks,
    Request,
    Response,
    Depends,
    HTTPException,
    WebSocket,
    WebSocketDisconnect,
)
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from zoneinfo import ZoneInfo
from typing import Literal
import psutil

from contextlib import asynccontextmanager
from speaker import Speaker
import voices as cast
from pydantic import field_validator
import logging
import httpx

speaker = Speaker()
voice_lock = asyncio.Lock()


async def warm_local_services():
    jobs = []
    if os.getenv("TTS_URL") == "kokoro":
        jobs.append(asyncio.to_thread(cast.engine))
    if os.getenv("TTS_URL") == "windows":
        jobs.append(speaker.render("Ready.", 0))
    if os.getenv("WHISPER") == "1":
        jobs.append(asyncio.to_thread(coach.model))
    if coach.configured() and os.environ["CHAT_URL"].startswith(
        ("http://localhost:11434/", "http://127.0.0.1:11434/")
    ):
        jobs.append(warm_ollama())
    for result in await asyncio.gather(*jobs, return_exceptions=True):
        if isinstance(result, Exception):
            logging.warning("Local warmup failed: %s", type(result).__name__)


async def warm_ollama():
    async with httpx.AsyncClient(timeout=60, trust_env=False) as client:
        response = await client.post("http://127.0.0.1:11434/api/generate",
            json={"model": os.environ["CHAT_MODEL"], "keep_alive": "30m", "stream": False})
        response.raise_for_status()


@asynccontextmanager
async def lifespan(app):
    task = asyncio.create_task(warm_local_services())
    try:
        yield
    finally:
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)
        await speaker.close()


app = FastAPI(title="SpeakVision AI", lifespan=lifespan)
limit = 80 * 1024 * 1024
rates = collections.defaultdict(list)


def allowed(key, n):
    now = time.time()
    rates[key] = [x for x in rates[key] if now - x < 60]
    if len(rates[key]) >= n:
        return False
    rates[key].append(now)
    return True


def origin(req):
    return not req.headers.get("origin") or req.headers["origin"] in os.getenv(
        "ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",")


@app.middleware("http")
async def security(req: Request, next):
    if not origin(req):
        return JSONResponse({"detail": "Origin denied"}, 403)
    if req.method not in ("GET", "HEAD") and not allowed(
        (req.client.host, req.url.path.startswith("/api/auth")),
        15 if req.url.path.startswith("/api/auth") else 100,
    ):
        return JSONResponse({"detail": "Try again in a minute"}, 429)
    if int(req.headers.get("content-length", 0)) > limit:
        return JSONResponse({"detail": "Recording exceeds 80 MiB"}, 413)
    res = await next(req)
    res.headers["Cache-Control"] = "no-store"
    return res


def digest(s):
    return hashlib.sha256(s.encode()).hexdigest()


def lookup(req):
    with engine.connect() as c:
        return (
            c.execute(
                select(users)
                .join(tokens)
                .where(
                    tokens.c.digest == digest(req.cookies.get("sv", "")),
                    tokens.c.expires > time.time(),
                )
            )
            .mappings()
            .first()
        )


def auth(req: Request):
    u = lookup(req)
    if not u:
        raise HTTPException(401, "Sign in again")
    return u


class Profile(BaseModel):
    name: str = Field(default="Guest", min_length=1, max_length=60)
    level: Literal["Easy", "Medium", "Hard"] = "Easy"
    goal: int = Field(default=10, ge=1, le=120)
    zone: str = "UTC"
    focus: str = Field(default="Everyday English", max_length=150)
    avatar: str = "Maya"
    visual: Literal["Human","Pulse","Orbit","Aurora","Halo","Spectrum"] = "Human"

    @field_validator("avatar")
    @classmethod
    def valid_avatar(cls, value):
        if value not in cast.CAST:
            raise ValueError("Unknown coach")
        return value
    voice: str = ""
    speed: float = Field(default=1, ge=0.5, le=2)
    retain: bool = False
    notify: bool = False
    assessed: bool = False


class Account(BaseModel):
    email: str = Field(default="", max_length=200)
    password: str = Field(default="", max_length=128)
    name: str = Field(default="Guest", max_length=60)
    zone: str = "UTC"


def zone(z):
    try:
        return ZoneInfo(z)
    except Exception:
        raise HTTPException(422, "Invalid timezone")


def password(p, s):
    return (
        s + ":" + hashlib.scrypt(p.encode(), salt=s.encode(), n=16384, r=8, p=1).hex()
    )


@app.post("/api/auth/{action}")
def login(
    action: Literal["guest", "register", "login"],
    a: Account,
    req: Request,
    res: Response,
):
    email = a.email.strip().lower()
    zone(a.zone)
    if action != "guest" and ("@" not in email or len(a.password) < 8):
        raise HTTPException(422, "Enter an email and at least 8 password characters")
    current = lookup(req)
    with engine.begin() as c:
        u = c.execute(select(users).where(users.c.email == email)).mappings().first()
        if action == "login":
            if not u or not secrets.compare_digest(
                u.password, password(a.password, u.password.split(":")[0])
            ):
                raise HTTPException(401, "Invalid login")
            uid = u.id
        else:
            if u:
                raise HTTPException(409, "Email already registered")
            values = dict(
                email=email or None,
                password=password(a.password, secrets.token_hex(16)) if email else None,
                profile=Profile(
                    name=a.name.strip() or "Guest", zone=a.zone
                ).model_dump(),
            )
            if current and not current.email and email:
                uid = current.id
                values["profile"] = {
                    **current.profile,
                    "name": values["profile"]["name"],
                }
                c.execute(users.update().where(users.c.id == uid).values(**values))
            else:
                uid = c.execute(users.insert().values(**values)).inserted_primary_key[0]
        token = secrets.token_urlsafe(32)
        c.execute(
            tokens.delete().where(
                (tokens.c.expires < time.time())
                | (tokens.c.digest == digest(req.cookies.get("sv", "")))
            )
        )
        c.execute(
            tokens.insert().values(
                uid=uid, digest=digest(token), expires=time.time() + 2592000
            )
        )
    res.set_cookie(
        "sv",
        token,
        httponly=True,
        samesite="strict",
        secure=os.getenv("SECURE_COOKIE") == "1",
        max_age=2592000,
    )
    return True


@app.post("/api/logout")
def logout(req: Request, res: Response):
    with engine.begin() as c:
        c.execute(
            tokens.delete().where(tokens.c.digest == digest(req.cookies.get("sv", "")))
        )
    res.delete_cookie("sv")


@app.delete("/api/account")
def remove(u=Depends(auth)):
    with engine.begin() as c:
        c.execute(users.delete().where(users.c.id == u.id))


@app.put("/api/profile")
def save(p: Profile, u=Depends(auth)):
    zone(p.zone)
    with engine.begin() as c:
        c.execute(
            users.update().where(users.c.id == u.id).values(profile=p.model_dump())
        )


@app.get("/api/home")
def home(u=Depends(auth)):
    with engine.connect() as c:
        rows = history(c, u.id)
        return dict(
            profile=u.profile,
            email=u.email,
            rows=rows,
            progress=progress(rows, dt.datetime.now(zone(u.profile["zone"])).date()),
            reviews={
                x.term: x.data
                for x in c.execute(select(reviews).where(reviews.c.uid == u.id))
            },
            ai=coach.configured(),
            tts=bool(os.getenv("TTS_URL")),
            neural=os.getenv("TTS_URL") == "kokoro",
            coaches=[dict(name=name, accent="British" if voice.startswith("b") else "American",
                          style=style, gender="Female" if voice[1]=="f" else "Male")
                     for name,(voice,_,style) in cast.CAST.items()],
            whisper=os.getenv("WHISPER") == "1",
            memory=psutil.virtual_memory().percent,
        )


@app.get("/api/topics")
def library(level: str = "", q: str = ""):
    stmt = select(topics)
    if level:
        stmt = stmt.where(topics.c.level == level)
    if q:
        stmt = stmt.where(topics.c.title.ilike("%" + q + "%"))
    with engine.connect() as c:
        return [dict(x) for x in c.execute(stmt.order_by(topics.c.id)).mappings()]


class Review(BaseModel):
    term: str = Field(max_length=100)
    sentence: str = Field(default="", max_length=500)
    stage: int = Field(ge=0, le=12)
    due: float


@app.put("/api/review")
def review(r: Review, u=Depends(auth)):
    with engine.begin() as c:
        c.execute(
            reviews.delete().where(reviews.c.uid == u.id, reviews.c.term == r.term)
        )
        c.execute(reviews.insert().values(uid=u.id, term=r.term, data=r.model_dump()))


class Segment(BaseModel):
    typed: bool = False
    t: float = Field(ge=0)
    text: str = Field(max_length=5000)


class Finish(BaseModel):
    topic: int
    mode: str = Field(max_length=100)
    seconds: float = Field(ge=0, le=86400)
    spoken: float = Field(ge=0)
    segments: list[Segment]
    events: list[Segment]
    messages: list[dict[str, str]]
    retain: bool
    transcribe: bool = True


@app.post("/api/sessions")
async def finish(req: Request, tasks: BackgroundTasks, u=Depends(auth)):
    from pydantic import ValidationError

    try:
        body = bytearray()
        async for chunk in req.stream():
            if len(body) + len(chunk) > limit:
                raise HTTPException(413, "File too large")
            body.extend(chunk)
        if len(body) > limit:
            raise HTTPException(413, "File too large")
        header, media = bytes(body).split(b"\n", 1)
        f = Finish.model_validate_json(header)
    except (ValidationError, ValueError):
        raise HTTPException(422, "Invalid session")
    if f.spoken > f.seconds or any(x.t > f.seconds + 1 for x in f.events + f.segments):
        raise HTTPException(422, "Invalid timeline")
    if media and not media.startswith(bytes.fromhex("1a45dfa3")):
        raise HTTPException(422, "Expected WebM")
    with engine.connect() as c:
        topic = c.execute(select(topics).where(topics.c.id == f.topic)).first()
    if not topic:
        raise HTTPException(404, "Unknown topic")
    now = time.time()
    day = str(dt.datetime.fromtimestamp(now, zone(u.profile["zone"])).date())
    seg = [s.model_dump(exclude_defaults=True) for s in f.segments]
    notes = []
    if f.retain and not media:
        notes.append(
            "No recording was captured. Check your microphone and wait for "
            "the captured KB counter before ending the next session."
        )
    if os.getenv("WHISPER") == "1" and media and f.transcribe and not f.messages:
        try:
            seg = await asyncio.to_thread(coach.transcribe, media)
        except Exception:
            notes.append(
                "Local Whisper unavailable; using browser transcript if present."
            )
    report = coach.analyze(seg, f.seconds)
    report.update(
        events=[s.model_dump() for s in f.events], messages=f.messages, notes=notes
    )
    report["pending"] = bool(coach.configured() and seg)
    with engine.begin() as c:
        sid = c.execute(
            sessions.insert().values(
                uid=u.id,
                topic=f.topic,
                mode=f.mode,
                created=now,
                day=day,
                seconds=f.seconds,
                spoken=f.spoken,
                report=report,
                media=media if media and f.retain else None,
            )
        ).inserted_primary_key[0]
    if report["pending"]:
        tasks.add_task(
            enrich,
            sid,
            u.id,
            [
                topic.title,
                f.mode,
                topic.guide,
                f.messages,
                f.events and [e.model_dump() for e in f.events],
            ],
            report,
        )
    return sid


async def enrich(sid, uid, context, report):
    try:
        report["ai"] = await coach.feedback(context, report["segments"])
    except Exception:
        report["notes"].append("AI feedback unavailable. Local metrics only.")
    report["pending"] = False
    with engine.begin() as c:
        c.execute(
            sessions.update()
            .where(sessions.c.id == sid, sessions.c.uid == uid)
            .values(report=report)
        )


@app.post("/api/transcribe")
async def utterance(req: Request, u=Depends(auth)):
    if os.getenv("WHISPER") != "1":
        raise HTTPException(503, "Local recognition disabled")
    if int(req.headers.get("content-length", 0)) not in range(1, 4000001):
        raise HTTPException(413, "Keep turns under 4 MB")
    data = await req.body()
    if not data.startswith(bytes.fromhex("1a45dfa3")):
        raise HTTPException(422, "Expected WebM")
    try:
        return await asyncio.to_thread(coach.transcribe, data)
    except Exception:
        raise HTTPException(503, "Whisper unavailable. Check the local model.")


@app.get("/api/media/{id}")
def media(id: int, u=Depends(auth)):
    with engine.connect() as c:
        data = c.scalar(
            select(sessions.c.media).where(sessions.c.id == id, sessions.c.uid == u.id)
        )
    if not data:
        raise HTTPException(404)
    return Response(data, media_type="video/webm")


@app.delete("/api/media/{id}")
def erase(id: int, u=Depends(auth)):
    with engine.begin() as c:
        c.execute(
            sessions.update()
            .where(sessions.c.id == id, sessions.c.uid == u.id)
            .values(media=None)
        )


@app.websocket("/api/live")
async def live(ws: WebSocket):
    if not origin(ws) or not lookup(ws):
        return await ws.close(code=1008)
    await ws.accept()
    try:
        while True:
            d = await ws.receive_json()
            if not lookup(ws) or not allowed(("live", ws.client.host), 60):
                return await ws.close(code=1008)
            try:

                async def delta(token):
                    await ws.send_json({"delta": token, "turn": d.get("turn")})

                await ws.send_json(
                    {
                        "text": await coach.reply(d, delta),
                        "ai": coach.configured(),
                        "turn": d.get("turn"),
                    }
                )
            except Exception:
                await ws.send_json(
                    {
                        "turn": d.get("turn"),
                        "error": "Chat unavailable. Check provider and retry.",
                    }
                )
    except WebSocketDisconnect:
        pass


class Voice(BaseModel):
    text: str = Field(min_length=1, max_length=3000)
    which: int = Field(ge=0, le=len(cast.CAST)-1)


@app.post("/api/voice")
async def voice(v: Voice, u=Depends(auth)):
    import httpx

    if not os.getenv("TTS_URL"):
        raise HTTPException(503, "No voice provider")
    if os.getenv("TTS_URL") == "kokoro":
        async with voice_lock:
            try:
                audio = await asyncio.to_thread(cast.render, v.text, v.which)
                return Response(audio, media_type="audio/wav")
            except Exception:
                logging.exception("Neural voice unavailable")
                raise HTTPException(503, "Neural voice unavailable")
    if os.getenv("TTS_URL") == "windows":
        try:
            audio = await speaker.render(v.text, v.which % 2)
        except Exception as exc:
            raise HTTPException(502, "Windows voice unavailable") from exc
        return Response(audio, media_type="audio/wav")
    voices = os.getenv("TTS_VOICES", "alloy,echo,nova,onyx").split(",")
    key = os.getenv("TTS_KEY")
    async with httpx.AsyncClient(timeout=20) as client:
        try:
            result = await client.post(
                os.environ["TTS_URL"],
                headers={"Authorization": "Bearer " + key} if key else {},
                json={
                    "input": v.text,
                    "voice": voices[v.which % len(voices)],
                    "model": os.getenv("TTS_MODEL", "tts-1"),
                },
            )
            result.raise_for_status()
            return Response(result.content, media_type="audio/mpeg")
        except httpx.HTTPError:
            raise HTTPException(502, "Voice provider unavailable")
