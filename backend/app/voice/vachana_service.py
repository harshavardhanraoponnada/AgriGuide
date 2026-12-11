"""Vachana AI MP3 magic-byte validation, FFmpeg transcoding, and text sanitization (Python FastAPI parity)."""

from __future__ import annotations

import os
import re
import subprocess
import tempfile
from pathlib import Path


def is_valid_mp3_bytes(data: bytes) -> bool:
    if not data or len(data) < 4:
        return False
    if data[:4] in (b"RIFF", b"OggS", b"fLaC") or data[0] == 0x7B:
        return False
    if data[:3] == b"ID3":
        return len(data) >= 10
    b0, b1, b2 = data[0], data[1], data[2]
    is_sync = b0 == 0xFF and (b1 & 0xE0) == 0xE0
    version_bits = (b1 & 0x18) >> 3
    layer_bits = (b1 & 0x06) >> 1
    bitrate_idx = (b2 & 0xF0) >> 4
    sample_rate_idx = (b2 & 0x0C) >> 2
    return (
        is_sync
        and version_bits != 0x01
        and layer_bits == 0x01
        and bitrate_idx != 0x0F
        and sample_rate_idx != 0x03
    )


def sanitize_text_for_speech(text: str, max_chars: int = 1200) -> str:
    cleaned = re.sub(r"\[S\d+(?:,\s*S\d+)*\]", "", text, flags=re.IGNORECASE)
    cleaned = re.sub(r"https?://\S+", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"[*_`#>]+", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned[:max_chars].strip()


def transcode_to_validated_mp3(
    data: bytes,
    input_ext: str = "wav",
    sample_rate: int = 48000,
    channels: int = 1,
) -> bytes:
    """Guarantees magic-byte-validated MP3 output; converts WAV or raw 48kHz s16le linear PCM from Vachana TTS."""
    if is_valid_mp3_bytes(data):
        return data

    in_path = None
    out_path = None
    try:
        with tempfile.NamedTemporaryFile(suffix=f".{input_ext}", delete=False) as in_file:
            in_file.write(data)
            in_path = Path(in_file.name)
        with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False) as out_file:
            out_path = Path(out_file.name)

        cmd = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y"]
        if input_ext == "pcm":
            cmd.extend(["-f", "s16le", "-ar", str(sample_rate), "-ac", str(channels)])
        cmd.extend(
            [
                "-i",
                str(in_path),
                "-vn",
                "-ar",
                "22050",
                "-ac",
                "1",
                "-b:a",
                "128k",
                "-f",
                "mp3",
                str(out_path),
            ]
        )

        subprocess.run(cmd, check=True, timeout=25)
        mp3_bytes = out_path.read_bytes()
        if not is_valid_mp3_bytes(mp3_bytes):
            raise ValueError("Transcoded audio failed MP3 magic-byte validation.")
        return mp3_bytes
    finally:
        for p in (in_path, out_path):
            if p and p.exists():
                os.unlink(p)
