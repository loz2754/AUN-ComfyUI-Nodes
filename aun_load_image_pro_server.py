"""Local thumbnail and listing routes for the AUN Load Image Pro gallery.

The gallery dialog points at a folder on disk, so ComfyUI's /view route
(which only serves input/output/temp) cannot show its pictures. These routes
fill that gap and deliberately serve only small JPEG thumbnails, never the
original files.

Safety: a name must be a bare filename with an image extension, the resolved
path must stay inside the requested folder (symlinks included), and files
above the size cap are refused.
"""

from __future__ import annotations

import asyncio
import io
import os
import re
import threading
import time
from collections import OrderedDict

from aiohttp import web
from PIL import Image, ImageOps
from server import PromptServer

_IMAGE_EXTENSIONS = {
    ".avif", ".bmp", ".gif", ".jpeg", ".jpg", ".png",
    ".tif", ".tiff", ".webp",
}
_THUMB_SIZE = 160
_THUMB_CACHE_LIMIT = 512
_MAX_FILE_BYTES = 80 * 1024 * 1024
_LIST_TTL = 5.0
_LIST_CACHE_LIMIT = 32
_LIST_CAP = 5000

_lock = threading.Lock()
_thumbs: "OrderedDict[tuple, bytes]" = OrderedDict()
_list_cache: "OrderedDict[str, tuple[int, float, tuple[str, ...]]]" = OrderedDict()


def _natural_key(value: str):
    return [int(part) if part.isdigit() else part.lower() for part in re.split(r"(\d+)", value)]


def _safe_folder(value: str) -> str | None:
    text = str(value or "").strip()
    if not text:
        return None
    try:
        folder = os.path.abspath(os.path.expanduser(text))
    except OSError:
        return None
    return folder if os.path.isdir(folder) else None


def _is_image_name(name: str) -> bool:
    if not name or name.startswith("."):
        return False
    if os.path.basename(name) != name:
        return False
    return os.path.splitext(name)[1].lower() in _IMAGE_EXTENSIONS


def _safe_file(folder: str, name: str) -> str | None:
    if not _is_image_name(name):
        return None
    try:
        real_folder = os.path.realpath(folder)
        path = os.path.realpath(os.path.join(real_folder, name))
        if os.path.commonpath([real_folder, path]) != real_folder:
            return None
    except (OSError, ValueError):
        return None
    return path if os.path.isfile(path) else None


def _list_images(folder: str) -> list[str]:
    now = time.monotonic()
    try:
        mtime = os.stat(folder).st_mtime_ns
    except OSError:
        mtime = 0
    with _lock:
        cached = _list_cache.get(folder)
        if cached and cached[0] == mtime and (now - cached[1]) < _LIST_TTL:
            _list_cache.move_to_end(folder)
            return list(cached[2])

    names: list[str] = []
    try:
        with os.scandir(folder) as entries:
            for entry in entries:
                try:
                    if entry.is_file() and _is_image_name(entry.name):
                        names.append(entry.name)
                except OSError:
                    continue
    except OSError:
        names = []
    names.sort(key=_natural_key)
    names = names[:_LIST_CAP]

    with _lock:
        _list_cache[folder] = (mtime, now, tuple(names))
        _list_cache.move_to_end(folder)
        while len(_list_cache) > _LIST_CACHE_LIMIT:
            _list_cache.popitem(last=False)
    return names


def _thumbnail(path: str, stamp: tuple[int, int]) -> bytes | None:
    key = (path, stamp)
    with _lock:
        found = _thumbs.get(key)
        if found is not None:
            _thumbs.move_to_end(key)
            return found
    try:
        if os.path.getsize(path) > _MAX_FILE_BYTES:
            return None
        with Image.open(path) as picture:
            picture = ImageOps.exif_transpose(picture)
            picture = picture.convert("RGB")
            picture.thumbnail((_THUMB_SIZE, _THUMB_SIZE), Image.LANCZOS)
            buffer = io.BytesIO()
            picture.save(buffer, format="JPEG", quality=82, optimize=True)
            data = buffer.getvalue()
    except Exception:
        return None
    with _lock:
        _thumbs[key] = data
        _thumbs.move_to_end(key)
        while len(_thumbs) > _THUMB_CACHE_LIMIT:
            _thumbs.popitem(last=False)
    return data


@PromptServer.instance.routes.get("/aun/load_image_pro/list")
async def aun_gallery_list(request: web.Request) -> web.Response:
    folder = _safe_folder(request.query.get("folder", ""))
    if not folder:
        return web.json_response({"error": "Folder not found."}, status=404)
    names = await asyncio.to_thread(_list_images, folder)
    return web.json_response({"folder": folder, "files": names, "count": len(names)})


@PromptServer.instance.routes.get("/aun/load_image_pro/thumb")
async def aun_gallery_thumb(request: web.Request) -> web.Response:
    folder = _safe_folder(request.query.get("folder", ""))
    path = _safe_file(folder, request.query.get("name", "")) if folder else None
    if not path:
        return web.Response(status=404)
    try:
        stat = os.stat(path)
        stamp = (stat.st_mtime_ns, stat.st_size)
    except OSError:
        return web.Response(status=404)
    data = await asyncio.to_thread(_thumbnail, path, stamp)
    if data is None:
        return web.Response(status=404)
    return web.Response(
        body=data,
        content_type="image/jpeg",
        headers={
            "Cache-Control": "public, max-age=3600",
            "X-Content-Type-Options": "nosniff",
        },
    )
