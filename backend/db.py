import os, datetime as dt
from dotenv import load_dotenv
from sqlalchemy import *

load_dotenv()
engine = create_engine(os.getenv("DATABASE_URL", "sqlite:///coach.db"))
if engine.dialect.name == "sqlite":

    @event.listens_for(engine, "connect")
    def enable(conn, _):
        conn.execute("PRAGMA foreign_keys=ON")


meta = MetaData()


def pk():
    return Column("id", Integer, primary_key=True)


def owner():
    return Column(
        "uid", ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )


users = Table(
    "users",
    meta,
    pk(),
    Column("email", String, unique=True),
    Column("password", String),
    Column("profile", JSON, nullable=False),
)
tokens = Table(
    "tokens",
    meta,
    Column("digest", String, primary_key=True),
    owner(),
    Column("expires", Float),
)
topics = Table(
    "topics",
    meta,
    pk(),
    Column("title", String, unique=True),
    Column("level", String, index=True),
    Column("guide", JSON),
)
sessions = Table(
    "sessions",
    meta,
    pk(),
    owner(),
    Column("topic", ForeignKey("topics.id")),
    Column("mode", String),
    Column("created", Float),
    Column("day", String, index=True),
    Column("seconds", Float),
    Column("spoken", Float),
    Column("report", JSON),
    Column("media", LargeBinary),
)
reviews = Table(
    "reviews",
    meta,
    owner(),
    Column("term", String),
    Column("data", JSON),
    PrimaryKeyConstraint("uid", "term"),
)


def history(c, uid):
    return [
        dict(x)
        for x in c.execute(
            select(
                *[k for k in sessions.c if k.name != "media"],
                sessions.c.media.is_not(None).label("saved")
            )
            .where(sessions.c.uid == uid)
            .order_by(sessions.c.id.desc())
        ).mappings()
    ]


def progress(rows, today):
    days = {}
    for x in rows:
        days[x["day"]] = days.get(x["day"], 0) + x["spoken"]
    streak = best = run = 0
    prev = None
    for d in sorted(days):
        if days[d] < 30:
            continue
        date = dt.date.fromisoformat(d)
        run = run + 1 if prev and (date - prev).days == 1 else 1
        prev = date
        best = max(best, run)
        if 0 <= (today - date).days <= 1:
            streak = run
    return dict(
        days=days, today=str(today), streak=streak, best=best, total=sum(days.values())
    )
