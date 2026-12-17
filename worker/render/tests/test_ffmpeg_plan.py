import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from render.ffmpeg_plan import (  # noqa: E402
    build_chapter_args,
    build_photo_args,
    build_title_args,
    chapter_duration_sec,
    is_allowed_asset_url,
    validate_manifest,
    wrap_text,
)


def manifest():
    return {
        'title': 'For Dad',
        'intro': '70th birthday',
        'outro': 'Made with love',
        'photos': ['https://clean-yak-411.convex.cloud/api/storage/photo1'],
        'chapters': [
            {
                'creditName': 'Aunt Mai',
                'creditRelationship': 'sister',
                'audioUrl': 'https://clean-yak-411.convex.cloud/api/storage/abc',
                'sceneUrl': 'https://clean-yak-411.convex.cloud/api/storage/scene',
                'audioStartMs': 0,
                'audioEndMs': 30000,
                'caption': 'He fixed my bike in the rain.',
            }
        ],
    }


def test_manifest_validation_accepts_good_manifest():
    assert validate_manifest(manifest()) == []


def test_manifest_rejects_bad_urls_and_durations():
    bad = manifest()
    bad['chapters'][0]['audioUrl'] = 'http://169.254.169.254/latest/meta-data'
    bad['chapters'][0]['audioEndMs'] = 1000
    errors = validate_manifest(bad)
    assert any('audioUrl not allowed' in e for e in errors)
    assert any('duration out of range' in e for e in errors)
    assert validate_manifest({'chapters': []}) != []
    assert validate_manifest({'chapters': [dict(manifest()['chapters'][0], sceneUrl='https://evil.example/x.png')]}) != []
    assert validate_manifest(dict(manifest(), photos=['https://evil.example/x.png'])) != []
    assert validate_manifest(dict(manifest(), photos=['https://clean-yak-411.convex.cloud/x'] * 9)) != []


def test_allowed_urls():
    assert is_allowed_asset_url('https://clean-yak-411.convex.cloud/api/storage/x')
    assert is_allowed_asset_url('https://modest-robin-218.convex.site/x')
    assert not is_allowed_asset_url('http://clean-yak-411.convex.cloud/x')
    assert not is_allowed_asset_url('https://clean-yak-411.convex.cloud.evil.com/x')
    assert not is_allowed_asset_url('file:///etc/passwd')


def test_chapter_args_and_durations():
    ch = manifest()['chapters'][0]
    assert chapter_duration_sec(ch) == 30.0
    args = build_chapter_args('img.png', 'a.wav', 'm.mp3', 30.0, 'out.mp4', 'drawtext=x', 1000)
    assert args[0] == 'ffmpeg'
    assert '-filter_complex' in args
    assert 'amix=inputs=2' in args[args.index('-filter_complex') + 1]
    assert args[-1] == 'out.mp4'
    args_no_music = build_chapter_args('img.png', 'a.wav', None, 20.0, 'out.mp4', 'vf', 0)
    assert 'amix' not in args_no_music[args_no_music.index('-filter_complex') + 1]


def test_photo_args():
    args = build_photo_args('p.jpg', 2.2, 'out.mp4')
    assert args[0] == 'ffmpeg'
    assert '-filter_complex' in args
    assert args[-1] == 'out.mp4'


def test_title_args_and_wrap():
    args = build_title_args('For Dad', '70th birthday', 3.0, '/tmp/x.mp4')
    assert args[0] == 'ffmpeg' and '/tmp/x.mp4' in args
    wrapped = wrap_text('a ' * 80, width=40, max_lines=3)
    assert len(wrapped.splitlines()) <= 3
