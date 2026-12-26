from db import *
from pathlib import Path


def seed():
    with engine.begin() as c:
        for i, title in enumerate(
            Path(__file__)
            .with_name("topics.txt")
            .read_text(encoding="utf-8")
            .splitlines()
        ):
            n = i // 60
            level = ["Easy", "Medium", "Hard"][n]
            category = [
                "Personal stories",
                "Ideas & opinions",
                "Professional scenarios",
            ][n]
            if n == 2:
                category = (
                    "Interview"
                    if i < 140
                    else (
                        "Leadership & debate" if i < 154 else "Presentation & workplace"
                    )
                )
            points = [
                [
                    "Introduce the subject",
                    "Share a specific memory",
                    "Say why it matters",
                ],
                [
                    "State your view",
                    "Compare two perspectives",
                    "Give a real example",
                    "Summarize your position",
                ],
                [
                    "Frame the situation",
                    "Describe your approach",
                    "Address a trade-off",
                    "Close with a result",
                ],
            ][n]
            guide = dict(
                category=category,
                duration=[60, 180, 300][n],
                prep=[15, 30, 60][n],
                description=[
                    "Tell a short personal story about",
                    "Explain your position on",
                    "Respond as if addressing a professional audience:",
                ][n]
                + " "
                + title,
                objectives=[
                    ["Complete sentences", "Steady delivery"],
                    ["Transitions", "Varied vocabulary"],
                    ["Persuasion", "Concise evidence"],
                ][n],
                points=points,
                opening=[
                    "One thing I’d like to share is",
                    "The way I see it,",
                    "Let me start with the main point.",
                ][n],
                vocabulary=[
                    ["usually", "especially", "because"],
                    ["however", "consequently", "perspective"],
                    ["outcome", "constraint", "alternative"],
                ][n],
                mistakes=(
                    ["Switching tense", "Repeating a single adjective"]
                    if not n
                    else ["Unsupported claims", "Missing conclusion"]
                ),
                rubric=["Clarity", "Structure", "Specific details", "Pacing"],
                questions=[
                    "What stands out most about " + title.rstrip(".?") + "?",
                    "What would you change next time?",
                ],
                next=[60 * n + (i + j) % 60 + 1 for j in (1, 2)],
            )
            if not c.scalar(select(topics.c.id).where(topics.c.id == i + 1)):
                c.execute(
                    topics.insert().values(
                        id=i + 1, title=title, level=level, guide=guide
                    )
                )


if __name__ == "__main__":
    seed()
