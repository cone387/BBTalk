#!/usr/bin/env python3
"""Generate derivative promo assets from frontend/src/assets/product/promo-16x9.mp4.

Outputs:
1. A compact 5-second privacy-lock + locked quick-compose GIF for README/community embeds.
2. A 1080x1920 (9:16) vertical H.264 MP4 with blurred-background fill and safe-zone copy
   for short-video platforms (Xiaohongshu, Channels, Shorts, etc.).

Requires ffmpeg on PATH or `imageio-ffmpeg` (e.g. `uv run --with imageio-ffmpeg python ...`).
"""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SOURCE = REPO_ROOT / "frontend" / "src" / "assets" / "product" / "promo-16x9.mp4"
DEFAULT_GIF_OUT = REPO_ROOT / "frontend" / "src" / "assets" / "product" / "promo-privacy-lock.gif"
DEFAULT_VERTICAL_OUT = REPO_ROOT / "videos" / "promo-9x16.mp4"

FONT_CANDIDATES_BOLD = (
    r"C:\Windows\Fonts\msyhbd.ttc",
    r"C:\Windows\Fonts\simhei.ttf",
    "/System/Library/Fonts/PingFang.ttc",
    "/System/Library/Fonts/STHeiti Medium.ttc",
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",
    "/usr/share/fonts/truetype/noto/NotoSansCJK-Bold.ttc",
    "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc",
)
FONT_CANDIDATES_REGULAR = (
    r"C:\Windows\Fonts\msyh.ttc",
    r"C:\Windows\Fonts\simhei.ttf",
    "/System/Library/Fonts/PingFang.ttc",
    "/System/Library/Fonts/STHeiti Light.ttc",
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
    "/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc",
    "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc",
)


def resolve_ffmpeg() -> str:
    found = shutil.which("ffmpeg")
    if found:
        return found
    try:
        import imageio_ffmpeg  # type: ignore[import-not-found]

        return imageio_ffmpeg.get_ffmpeg_exe()
    except ImportError as exc:
        raise RuntimeError(
            "ffmpeg not found on PATH and imageio-ffmpeg is not installed. "
            "Install ffmpeg or run via: uv run --with imageio-ffmpeg python scripts/build-promo-derivatives.py"
        ) from exc


def resolve_font(candidates: tuple[str, ...], override: str | None) -> Path:
    if override:
        p = Path(override)
        if not p.is_file():
            raise FileNotFoundError(f"Font file not found: {p}")
        return p
    for raw in candidates:
        p = Path(raw)
        if p.is_file():
            return p
    raise FileNotFoundError(
        "No CJK font found automatically. Pass --font-bold and --font-regular explicitly."
    )


def run_ffmpeg(ffmpeg: str, args: list[str]) -> None:
    cmd = [ffmpeg, "-hide_banner", "-y", *args]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"ffmpeg failed ({res.returncode}):\n{res.stderr[-2000:]}")


def build_privacy_gif(
    ffmpeg: str,
    source: Path,
    output: Path,
    start: float,
    duration: float,
    width: int,
    fps: int,
    max_colors: int,
) -> None:
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="bbtalk-gif-") as tmp:
        palette = Path(tmp) / "palette.png"
        run_ffmpeg(
            ffmpeg,
            [
                "-ss", f"{start:.2f}",
                "-t", f"{duration:.2f}",
                "-i", str(source),
                "-vf", (
                    f"fps={fps},scale={width}:-1:flags=lanczos,"
                    f"palettegen=max_colors={max_colors}:stats_mode=diff"
                ),
                str(palette),
            ],
        )
        run_ffmpeg(
            ffmpeg,
            [
                "-ss", f"{start:.2f}",
                "-t", f"{duration:.2f}",
                "-i", str(source),
                "-i", str(palette),
                "-lavfi", (
                    f"fps={fps},scale={width}:-1:flags=lanczos[x];"
                    f"[x][1:v]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle"
                ),
                "-loop", "0",
                str(output),
            ],
        )


def build_vertical_mp4(
    ffmpeg: str,
    source: Path,
    output: Path,
    font_bold: Path,
    font_regular: Path,
    crf: int,
) -> None:
    """Render 1080x1920 vertical video using a clean blurred backdrop + safe-zone copy."""
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="bbtalk-vert-") as tmp:
        tmp_dir = Path(tmp)
        # Copy fonts & text files into temp dir and run with cwd=tmp_dir to avoid Windows
        # drive-letter/colon escaping bugs in ffmpeg's drawtext filter.
        fb = tmp_dir / "bold.ttc"
        fr = tmp_dir / "regular.ttc"
        shutil.copy2(font_bold, fb)
        shutil.copy2(font_regular, fr)

        t_badge = tmp_dir / "badge.txt"
        t_head1 = tmp_dir / "head1.txt"
        t_head2 = tmp_dir / "head2.txt"
        t_foot1 = tmp_dir / "foot1.txt"
        t_foot2 = tmp_dir / "foot2.txt"
        t_badge.write_text("MIT 开源  ·  私密自托管  ·  全端官方同步", encoding="utf-8")
        t_head1.write_text("写给自己的私人碎碎念", encoding="utf-8")
        t_head2.write_text("防偷窥锁屏 · 锁定也能写", encoding="utf-8")
        t_foot1.write_text("Web  ·  Windows  ·  iOS  ·  Android", encoding="utf-8")
        t_foot2.write_text("bbtalk.space   |   github.com/cone387/BBTalk", encoding="utf-8")

        filter_complex = ";".join(
            [
                "[0:v]split=2[bg_in][fg_in]",
                "[bg_in]scale=1080:1920:force_original_aspect_ratio=increase,"
                "crop=1080:1920,boxblur=48:8,"
                "drawbox=x=0:y=0:w=1080:h=1920:color=white@0.58:t=fill[bg]",
                "[fg_in]scale=1080:608:flags=lanczos[fg]",
                "[bg][fg]overlay=0:656:shortest=1,"
                "drawbox=x=0:y=654:w=1080:h=2:color=0x1e293b@0.08:t=fill,"
                "drawbox=x=0:y=1264:w=1080:h=2:color=0x1e293b@0.08:t=fill,"
                "drawtext=fontfile=regular.ttc:textfile=badge.txt:fontsize=30:"
                "fontcolor=0x475569:x=(w-text_w)/2:y=290:"
                "box=1:boxcolor=white@0.72:boxborderw=18,"
                "drawtext=fontfile=bold.ttc:textfile=head1.txt:fontsize=66:"
                "fontcolor=0x0f172a:x=(w-text_w)/2:y=385,"
                "drawtext=fontfile=bold.ttc:textfile=head2.txt:fontsize=64:"
                "fontcolor=0xf96951:x=(w-text_w)/2:y=485,"
                "drawtext=fontfile=bold.ttc:textfile=foot1.txt:fontsize=36:"
                "fontcolor=0x1e293b:x=(w-text_w)/2:y=1395,"
                "drawtext=fontfile=regular.ttc:textfile=foot2.txt:fontsize=32:"
                "fontcolor=0x475569:x=(w-text_w)/2:y=1462,"
                "format=yuv420p[outv]",
            ]
        )

        old_cwd = Path.cwd()
        try:
            os.chdir(tmp_dir)
            run_ffmpeg(
                ffmpeg,
                [
                    "-i", str(source.resolve()),
                    "-filter_complex", filter_complex,
                    "-map", "[outv]",
                    "-map", "0:a?",
                    "-c:v", "libx264",
                    "-preset", "medium",
                    "-crf", str(crf),
                    "-r", "30",
                    "-c:a", "aac",
                    "-ar", "48000",
                    "-b:a", "128k",
                    "-movflags", "+faststart",
                    "-shortest",
                    str(output.resolve()),
                ],
            )
        finally:
            os.chdir(old_cwd)


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=DEFAULT_SOURCE)
    parser.add_argument("--gif-out", type=Path, default=DEFAULT_GIF_OUT)
    parser.add_argument("--vertical-out", type=Path, default=DEFAULT_VERTICAL_OUT)
    parser.add_argument("--gif-start", type=float, default=5.4)
    parser.add_argument("--gif-duration", type=float, default=5.0)
    parser.add_argument("--gif-width", type=int, default=720)
    parser.add_argument("--gif-fps", type=int, default=10)
    parser.add_argument("--gif-colors", type=int, default=128)
    parser.add_argument("--vertical-crf", type=int, default=22)
    parser.add_argument("--font-bold", type=str, default=None)
    parser.add_argument("--font-regular", type=str, default=None)
    parser.add_argument("--skip-gif", action="store_true")
    parser.add_argument("--skip-vertical", action="store_true")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    source = args.source.resolve()
    if not source.is_file():
        print(f"Source video not found: {source}", file=sys.stderr)
        return 1

    ffmpeg = resolve_ffmpeg()
    if not args.skip_gif:
        build_privacy_gif(
            ffmpeg=ffmpeg,
            source=source,
            output=args.gif_out.resolve(),
            start=args.gif_start,
            duration=args.gif_duration,
            width=args.gif_width,
            fps=args.gif_fps,
            max_colors=args.gif_colors,
        )
        size_kb = args.gif_out.resolve().stat().st_size / 1024
        print(f"GIF written: {args.gif_out} ({size_kb:.1f} KiB)")

    if not args.skip_vertical:
        font_bold = resolve_font(FONT_CANDIDATES_BOLD, args.font_bold)
        font_regular = resolve_font(FONT_CANDIDATES_REGULAR, args.font_regular)
        build_vertical_mp4(
            ffmpeg=ffmpeg,
            source=source,
            output=args.vertical_out.resolve(),
            font_bold=font_bold,
            font_regular=font_regular,
            crf=args.vertical_crf,
        )
        size_mb = args.vertical_out.resolve().stat().st_size / (1024 * 1024)
        print(f"Vertical MP4 written: {args.vertical_out} ({size_mb:.2f} MiB)")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
