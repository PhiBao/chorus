"""FFmpeg film renderer for Chorus (pure plan helpers + async renderer)."""
from __future__ import annotations

import asyncio
import json
import os
import shutil
import subprocess
import tempfile
import textwrap
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

ALLOWED_HOST_SUFFIXES = ('.convex.cloud', '.convex.site')

FONT_SANS = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
FONT_SERIF = '/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf'


def is_allowed_asset_url(url: str) -> bool:
    try:
        parsed = urlparse(url)
    except Exception:
        return False
    if parsed.scheme != 'https':
        return False
    host = (parsed.hostname or '').lower()
    return any(host.endswith(suffix) for suffix in ALLOWED_HOST_SUFFIXES)


def validate_manifest(manifest: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    if not isinstance(manifest, dict):
        return ['manifest must be an object']
    chapters = manifest.get('chapters')
    if not isinstance(chapters, list) or len(chapters) == 0:
        errors.append('chapters required')
        chapters = []
    if len(chapters) > 15:
        errors.append('too many chapters')
    for i, ch in enumerate(chapters):
        if not isinstance(ch, dict):
            errors.append(f'chapter {i} invalid')
            continue
        for key in ('audioUrl', 'creditName'):
            if not isinstance(ch.get(key), str) or not ch.get(key):
                errors.append(f'chapter {i} missing {key}')
        if isinstance(ch.get('audioUrl'), str) and not is_allowed_asset_url(ch['audioUrl']):
            errors.append(f'chapter {i} audioUrl not allowed')
        if ch.get('sceneUrl') and not is_allowed_asset_url(str(ch['sceneUrl'])):
            errors.append(f'chapter {i} sceneUrl not allowed')
        start = ch.get('audioStartMs', 0)
        end = ch.get('audioEndMs')
        if not isinstance(start, (int, float)) or start < 0:
            errors.append(f'chapter {i} invalid start')
        if not isinstance(end, (int, float)) or end <= start:
            errors.append(f'chapter {i} invalid end')
        elif end - start < 5000 or end - start > 60000:
            errors.append(f'chapter {i} duration out of range')
    if manifest.get('musicUrl') and not is_allowed_asset_url(str(manifest['musicUrl'])):
        errors.append('musicUrl not allowed')
    photos = manifest.get('photos')
    if photos is not None:
        if not isinstance(photos, list) or len(photos) > 8:
            errors.append('photos must be a list of up to 8 URLs')
        else:
            for i, photo in enumerate(photos):
                if not isinstance(photo, str) or not is_allowed_asset_url(photo):
                    errors.append(f'photo {i} URL not allowed')
    return errors


def wrap_text(text: str, width: int = 54, max_lines: int = 3) -> str:
    clean = ' '.join((text or '').split())
    lines = textwrap.wrap(clean, width=width)[:max_lines]
    return '\n'.join(lines)


def chapter_duration_sec(ch: dict[str, Any]) -> float:
    return max(1.0, (float(ch.get('audioEndMs', 0)) - float(ch.get('audioStartMs', 0))) / 1000.0)


def build_drawtext_filters(
    duration: float,
    name_file: str,
    relationship_file: str,
    caption_file: str,
    has_scene: bool,
) -> str:
    """Build drawtext filters for lower-third credit and burned-in caption."""
    filters = []
    filters.append(
        f"drawtext=fontfile={FONT_SANS}:textfile={name_file}:fontcolor=white:fontsize=44:"
        f"shadowcolor=black@0.7:shadowx=2:shadowy=2:x=80:y=h-250"
    )
    filters.append(
        f"drawtext=fontfile={FONT_SANS}:textfile={relationship_file}:fontcolor=white@0.9:fontsize=28:"
        f"shadowcolor=black@0.7:shadowx=1:shadowy=1:x=82:y=h-192"
    )
    filters.append(
        f"drawtext=fontfile={FONT_SANS}:textfile={caption_file}:fontcolor=white:fontsize=32:"
        f"line_spacing=8:box=1:boxcolor=black@0.55:boxborderw=16:x=(w-text_w)/2:y=h-150:"
        f"enable='between(t,0.5,{max(1.0, duration - 0.3):.2f})'"
    )
    if not has_scene:
        filters.append(
            f"drawtext=fontfile={FONT_SERIF}:text='Chorus':fontcolor=0x14110F@0.35:fontsize=120:"
            f"x=(w-text_w)/2:y=(h-text_h)/2"
        )
    return ','.join(filters)


def build_chapter_args(
    image_input: str,
    audio_input: str,
    music_input: str | None,
    duration: float,
    out_path: str,
    vf: str,
    audio_start_ms: float,
) -> list[str]:
    """Return ffmpeg argv for one chapter segment."""
    args = ['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error']
    args += ['-loop', '1', '-t', f'{duration:.2f}', '-i', image_input]
    args += ['-ss', f'{audio_start_ms / 1000.0:.2f}', '-t', f'{duration:.2f}', '-i', audio_input]
    if music_input:
        args += ['-stream_loop', '-1', '-i', music_input]
    filter_complex = (
        f"[0:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,"
        f"zoompan=z='min(zoom+0.0006,1.08)':d={max(1, int(duration * 30))}:s=1920x1080:fps=30,"
        f"{vf}[v];"
        f"[1:a]aresample=48000,volume=1.0[a1]"
    )
    if music_input:
        filter_complex += ";[2:a]aresample=48000,volume=0.16[a2];[a1][a2]amix=inputs=2:duration=first[aout]"
    else:
        filter_complex += ";[a1]anull[aout]"
    args += ['-filter_complex', filter_complex, '-map', '[v]', '-map', '[aout]']
    args += ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-pix_fmt', 'yuv420p']
    args += ['-c:a', 'aac', '-b:a', '128k', '-shortest', '-r', '30', out_path]
    return args


def build_photo_args(photo_input: str, duration: float, out_path: str) -> list[str]:
    """Return ffmpeg argv for a short photo montage segment."""
    vf = (
        "[0:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,"
        f"zoompan=z='min(zoom+0.0004,1.06)':d={max(1, int(duration * 30))}:s=1920x1080:fps=30,format=yuv420p[v]"
    )
    return [
        'ffmpeg', '-y', '-hide_banner', '-loglevel', 'error',
        '-loop', '1', '-t', f'{duration:.2f}', '-i', photo_input,
        '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000',
        '-filter_complex', vf,
        '-map', '[v]', '-map', '1:a',
        '-t', f'{duration:.2f}',
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '128k', '-shortest', '-r', '30', out_path,
    ]


def build_title_args(text: str, subtitle: str, duration: float, out_path: str, dark: bool = False) -> list[str]:
    bg = '0x14110F' if dark else '0xF6F1E7'
    fg = '0xF6F1E7' if dark else '0x14110F'
    sub_fg = '0xD8CEBD' if dark else '0x4A4138'
    title_file = out_path + '.title.txt'
    sub_file = out_path + '.sub.txt'
    Path(title_file).write_text(wrap_text(text, 30, 3), encoding='utf-8')
    Path(sub_file).write_text(wrap_text(subtitle, 50, 2), encoding='utf-8')
    vf = (
        f"drawtext=fontfile={FONT_SERIF}:textfile={title_file}:fontcolor={fg}:fontsize=96:"
        f"x=(w-text_w)/2:y=(h-text_h)/2-60,"
        f"drawtext=fontfile={FONT_SANS}:textfile={sub_file}:fontcolor={sub_fg}:fontsize=36:"
        f"x=(w-text_w)/2:y=h/2+140"
    )
    return [
        'ffmpeg', '-y', '-hide_banner', '-loglevel', 'error',
        '-f', 'lavfi', '-i', f'color=c={bg}:s=1920x1080:r=30:d={duration:.2f}',
        '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000',
        '-vf', vf, '-t', f'{duration:.2f}',
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '128k', '-shortest', out_path,
    ]


async def _download(url: str, dest: Path) -> None:
    import httpx
    async with httpx.AsyncClient(timeout=120.0, follow_redirects=True) as client:
        async with client.stream('GET', url) as res:
            res.raise_for_status()
            with dest.open('wb') as f:
                async for chunk in res.aiter_bytes():
                    f.write(chunk)


async def _run(args: list[str]) -> None:
    proc = await asyncio.create_subprocess_exec(*args, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE)
    _, stderr = await proc.communicate()
    if proc.returncode != 0:
        raise RuntimeError(f"ffmpeg failed: {stderr.decode(errors='ignore')[-600:]}")


async def render_film(manifest: dict[str, Any], out_path: Path) -> None:
    errors = validate_manifest(manifest)
    if errors:
        raise ValueError('; '.join(errors))
    work = Path(tempfile.mkdtemp(prefix='chorus-render-'))
    try:
        # Intro
        segments: list[Path] = []
        intro_path = work / '00-intro.mp4'
        await _run(build_title_args(str(manifest.get('title') or 'A Chorus film'), str(manifest.get('intro') or ''), 3.5, str(intro_path)))
        segments.append(intro_path)

        music_path: str | None = None
        if manifest.get('musicUrl'):
            music_path = str(work / 'music.bin')
            await _download(manifest['musicUrl'], Path(music_path))

        for idx, ch in enumerate(manifest['chapters']):
            duration = chapter_duration_sec(ch)
            audio_path = work / f'{idx:02d}-audio.bin'
            await _download(ch['audioUrl'], audio_path)
            if ch.get('sceneUrl'):
                image_path = work / f'{idx:02d}-scene.bin'
                await _download(ch['sceneUrl'], image_path)
                has_scene = True
            else:
                image_path = work / f'{idx:02d}-card.png'
                await _run([
                    'ffmpeg', '-y', '-hide_banner', '-loglevel', 'error',
                    '-f', 'lavfi', '-i', 'color=c=0xECE4D4:s=1920x1080',
                    '-frames:v', '1', str(image_path),
                ])
                has_scene = False
            name_file = str(work / f'{idx:02d}-name.txt')
            rel_file = str(work / f'{idx:02d}-rel.txt')
            cap_file = str(work / f'{idx:02d}-cap.txt')
            Path(name_file).write_text(ch.get('creditName', ''), encoding='utf-8')
            Path(rel_file).write_text(ch.get('creditRelationship', ''), encoding='utf-8')
            Path(cap_file).write_text(wrap_text(ch.get('caption', '')), encoding='utf-8')
            vf = build_drawtext_filters(duration, name_file, rel_file, cap_file, has_scene)
            seg_path = work / f'{idx + 1:02d}-chapter.mp4'
            args = build_chapter_args(
                str(image_path), str(audio_path), music_path, duration, str(seg_path), vf,
                float(ch.get('audioStartMs', 0)),
            )
            await _run(args)
            segments.append(seg_path)

        for idx, photo_url in enumerate(manifest.get('photos') or []):
            photo_path = work / f'photo-{idx:02d}.bin'
            await _download(str(photo_url), photo_path)
            photo_seg = work / f'{50 + idx:02d}-photo.mp4'
            await _run(build_photo_args(str(photo_path), 2.2, str(photo_seg)))
            segments.append(photo_seg)

        outro_path = work / '99-outro.mp4'
        await _run(build_title_args(str(manifest.get('outro') or 'Made with Chorus'), '', 3.0, str(outro_path), dark=True))
        segments.append(outro_path)

        list_file = work / 'concat.txt'
        list_file.write_text(''.join(f"file '{p}'\n" for p in segments), encoding='utf-8')
        out_path.parent.mkdir(parents=True, exist_ok=True)
        await _run([
            'ffmpeg', '-y', '-hide_banner', '-loglevel', 'error',
            '-f', 'concat', '-safe', '0', '-i', str(list_file),
            '-c', 'copy', '-movflags', '+faststart', str(out_path),
        ])
    finally:
        shutil.rmtree(work, ignore_errors=True)
