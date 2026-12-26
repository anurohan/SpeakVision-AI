"""Keep a single Windows synthesizer alive, serializing framed WAV requests."""
import asyncio
import base64
import subprocess
from pathlib import Path


class Speaker:
    def __init__(self):
        self.process = None
        self.lock = asyncio.Lock()

    async def close(self):
        proc, self.process = self.process, None
        if proc and proc.returncode is None:
            proc.kill()
            await proc.wait()

    async def render(self, text, which):
        async with self.lock:
            try:
                return await asyncio.wait_for(self._request(text, which), 25)
            except BaseException:
                await self.close()
                raise

    async def _request(self, text, which):
        if self.process is None or self.process.returncode is not None:
            self.process = await asyncio.create_subprocess_exec(
                "powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy",
                "Bypass", "-File", str(Path(__file__).with_name("voice.ps1")),
                stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE,
                creationflags=subprocess.CREATE_NO_WINDOW,
            )
        proc = self.process
        proc.stdin.write(str(which).encode() + base64.b64encode(text.encode()) + b"\n")
        await proc.stdin.drain()
        size = int.from_bytes(await proc.stdout.readexactly(4), "little")
        if not 44 <= size <= 64 * 1024 * 1024:
            raise ValueError("Invalid voice response length")
        audio = await proc.stdout.readexactly(size)
        if not audio.startswith(b"RIFF"):
            raise ValueError("Invalid voice response")
        return audio
