#!/usr/bin/env python3
"""Ingest downloaded photos/flyers or Meta exports (directory or ZIP) into assets/ and database.json.

Generates matching thumbnails in assets/thumbs/ (max 720px wide, JPEG), skips
files already referenced in database.json, and inserts new entries sorted newest-first.

Examples:
    python3 scripts/ingest_media.py ~/Downloads/bandstand_nov.zip --date 2026-11-09 \\
        --credit "@through_rebeseyes" \\
        --credit-url "https://shoprebeloves.pixieset.com/folder/d9tMbOB9todM/" \\
        --prefix photo_rebe_20261109 --caption "Birmingham Bandstand at The Nick"

    python3 scripts/ingest_media.py ~/Downloads/instagram-export.zip --prefix photo_ig \\
        --meta-export --since 2026-06-01

    python3 scripts/ingest_media.py ./incoming_flyers --prefix flyer_202612 --date 2026-12-26
"""
import argparse
import json
import re
import sys
import tempfile
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / 'assets'
THUMBS = ASSETS / 'thumbs'
DB = ROOT / 'database.json'
IMAGE_EXTS = {'.jpg', '.jpeg', '.png', '.webp'}
META_JSON_PATTERN = re.compile(r'(posts|your_posts).*\.json$', re.IGNORECASE)


def fix_meta_text(text: str) -> str:
    """Fix Meta JSON exports' latin-1 escaped UTF-8 strings (e.g. Caf\\u00c3\\u00a9 -> Café)."""
    if not text:
        return ''
    try:
        return text.encode('latin-1').decode('utf-8').strip()
    except (UnicodeEncodeError, UnicodeDecodeError):
        return text.strip()


def infer_date(path: Path) -> str | None:
    """Try to extract YYYY-MM-DD from filename or EXIF DateTimeOriginal."""
    m = re.search(r'(20\d{2})[-_]?(\d{2})[-_]?(\d{2})', path.stem)
    if m:
        y, mo, d = m.groups()
        try:
            datetime(int(y), int(mo), int(d))
            return f'{y}-{mo}-{d}'
        except ValueError:
            pass
    try:
        with Image.open(path) as img:
            exif = img.getexif()
            raw = exif.get(36867) or exif.get(306)  # DateTimeOriginal / DateTime
            if raw:
                return datetime.strptime(raw[:10], '%Y:%m:%d').strftime('%Y-%m-%d')
    except Exception:
        pass
    return None


def ts_to_date(ts: int | float | None) -> str | None:
    if not ts:
        return None
    try:
        return datetime.fromtimestamp(float(ts), tz=timezone.utc).strftime('%Y-%m-%d')
    except (ValueError, OSError):
        return None


def slugify(text: str) -> str:
    return re.sub(r'[^a-z0-9_]+', '_', text.lower()).strip('_')


def safe_resolve(base: Path, rel_uri: str) -> Path | None:
    """Resolve a Meta export relative URI inside base, rejecting path traversal."""
    base_resolved = base.resolve()
    candidate = (base / rel_uri).resolve()
    try:
        candidate.relative_to(base_resolved)
    except ValueError:
        return None
    return candidate if candidate.is_file() and candidate.suffix.lower() in IMAGE_EXTS else None


def save_image_and_thumb(src: Path, dest_name: str, max_thumb_w: int = 720) -> tuple[str, str]:
    ASSETS.mkdir(parents=True, exist_ok=True)
    THUMBS.mkdir(parents=True, exist_ok=True)

    full_path = ASSETS / dest_name
    thumb_path = THUMBS / f'{Path(dest_name).stem}.jpg'

    with Image.open(src) as img:
        img = ImageOps.exif_transpose(img)
        if img.mode in ('RGBA', 'LA', 'P'):
            img = img.convert('RGB')
        if full_path.suffix.lower() in ('.jpg', '.jpeg'):
            img.save(full_path, 'JPEG', quality=88, optimize=True)
        else:
            img.save(full_path, optimize=True)

        w, h = img.size
        target_w = min(max_thumb_w, w)
        if target_w < w:
            target_h = round(h * (target_w / w))
            thumb = img.resize((target_w, target_h), Image.Resampling.LANCZOS)
        else:
            thumb = img.copy()
        thumb.save(thumb_path, 'JPEG', quality=82, optimize=True)

    return f'assets/{dest_name}', f'assets/thumbs/{thumb_path.name}'


def collect_meta_items(root: Path, since: str | None = None) -> list[dict]:
    """Extract image records from Instagram/Facebook Download Your Information JSON files."""
    items: list[dict] = []
    json_files = [
        p for p in sorted(root.rglob('*.json'))
        if '__MACOSX' not in p.parts and not p.name.startswith('._') and META_JSON_PATTERN.search(p.name)
    ]
    for jf in json_files:
        try:
            payload = json.loads(jf.read_text(encoding='utf-8'))
        except Exception:
            continue
        if not isinstance(payload, list):
            continue

        for post in payload:
            if not isinstance(post, dict):
                continue
            post_ts = post.get('creation_timestamp') or post.get('timestamp')
            post_caption = fix_meta_text(post.get('title', ''))
            if not post_caption:
                for d in post.get('data') or []:
                    if isinstance(d, dict) and d.get('post'):
                        post_caption = fix_meta_text(d['post'])
                        break

            # Instagram format: post["media"] -> list of {uri, creation_timestamp, title}
            media_list = list(post.get('media') or [])
            # Facebook format: post["attachments"][i]["data"][j]["media"] -> {uri, title, description}
            for att in post.get('attachments') or []:
                if not isinstance(att, dict):
                    continue
                for d in att.get('data') or []:
                    if isinstance(d, dict) and isinstance(d.get('media'), dict):
                        media_list.append(d['media'])

            for m in media_list:
                if not isinstance(m, dict) or not m.get('uri'):
                    continue
                resolved = safe_resolve(root, m['uri'])
                if not resolved:
                    continue
                date = ts_to_date(m.get('creation_timestamp') or post_ts) or infer_date(resolved)
                if since and date and date < since:
                    continue
                caption = fix_meta_text(m.get('title') or m.get('description') or post_caption)
                items.append({
                    'path': resolved,
                    'date': date,
                    'caption': caption,
                })
    return items


def collect_sources(source: Path, tmp_dir: Path) -> tuple[Path, list[Path]]:
    if source.is_file() and source.suffix.lower() == '.zip':
        with zipfile.ZipFile(source) as zf:
            zf.extractall(tmp_dir)
        files = [p for p in sorted(tmp_dir.rglob('*')) if p.is_file() and p.suffix.lower() in IMAGE_EXTS]
        return tmp_dir, [p for p in files if '__MACOSX' not in p.parts and not p.name.startswith('._')]
    if source.is_dir():
        files = [p for p in sorted(source.iterdir()) if p.is_file() and p.suffix.lower() in IMAGE_EXTS]
        return source, [p for p in files if '__MACOSX' not in p.parts and not p.name.startswith('._')]
    if source.is_file() and source.suffix.lower() in IMAGE_EXTS:
        return source.parent, [source]
    raise SystemExit(f'Unsupported source: {source}')


def main() -> int:
    parser = argparse.ArgumentParser(description='Ingest photos/flyers or Meta exports into assets/ and database.json.')
    parser.add_argument('source', type=Path, help='Image file, directory, or ZIP archive')
    parser.add_argument('--prefix', default='photo', help='Filename prefix (e.g. photo_rebe_20261109 or flyer_20261226)')
    parser.add_argument('--date', help='Override date (YYYY-MM-DD)')
    parser.add_argument('--since', help='Only include Meta export items on or after YYYY-MM-DD')
    parser.add_argument('--meta-export', action='store_true', help='Force Meta JSON export parsing (auto-detected if posts*.json is present)')
    parser.add_argument('--caption', default='', help='Caption for added media entries')
    parser.add_argument('--alt', default='', help='Alt text (defaults to caption or filename)')
    parser.add_argument('--credit', default='', help='Photographer credit (e.g. @through_rebeseyes)')
    parser.add_argument('--credit-url', default='', help='URL for photographer credit')
    parser.add_argument('--dry-run', action='store_true', help='Preview changes without writing files')
    args = parser.parse_args()

    data = json.loads(DB.read_text())
    known_srcs = {m.get('src') for m in data.get('media', [])}

    with tempfile.TemporaryDirectory() as tmp:
        root, plain_sources = collect_sources(args.source, Path(tmp))
        meta_items = collect_meta_items(root, since=args.since) if (args.meta_export or args.source.is_dir() or args.source.suffix.lower() == '.zip') else []

        if meta_items:
            records = meta_items
            print(f'Detected {len(records)} image(s) from Meta export metadata.')
        else:
            records = [{'path': p, 'date': None, 'caption': ''} for p in plain_sources]

        if not records:
            print('No images found.')
            return 0

        added = []
        for idx, rec in enumerate(records, start=1):
            src: Path = rec['path']
            suffix = '.jpg' if src.suffix.lower() in ('.jpg', '.jpeg', '.webp') else src.suffix.lower()
            base = slugify(args.prefix)
            name = f'{base}{suffix}' if len(records) == 1 else f'{base}_{idx:02d}{suffix}'
            rel_src = f'assets/{name}'
            if rel_src in known_srcs:
                print(f'Skip (already in database.json): {rel_src}')
                continue

            date = args.date or rec['date'] or infer_date(src) or datetime.now().strftime('%Y-%m-%d')
            caption = args.caption or rec['caption'] or f'Live photo ({date})'
            entry = {
                'src': rel_src,
                'thumb': f'assets/thumbs/{Path(name).stem}.jpg',
                'date': date,
                'caption': caption,
                'alt': args.alt or caption or f'John Polar live photo from {date}',
            }
            if args.credit:
                entry['credit'] = args.credit
            if args.credit_url:
                entry['creditUrl'] = args.credit_url

            if args.dry_run:
                print(f'[dry-run] Would add {rel_src} (date={date}, caption={caption!r}) from {src.name}')
            else:
                rel_src, rel_thumb = save_image_and_thumb(src, name)
                entry['src'] = rel_src
                entry['thumb'] = rel_thumb
                print(f'Added {rel_src} (thumb: {rel_thumb}, date={date})')
            added.append(entry)
            known_srcs.add(rel_src)

        if added and not args.dry_run:
            data['media'] = sorted(data.get('media', []) + added, key=lambda m: m.get('date', ''), reverse=True)
            DB.write_text(json.dumps(data, indent=4, ensure_ascii=False) + '\n')
            print(f'Updated {DB} (+{len(added)} entries).')
    return 0


if __name__ == '__main__':
    sys.exit(main())
