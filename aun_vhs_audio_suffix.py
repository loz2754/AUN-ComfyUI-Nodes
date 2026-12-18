"""Fix VHS Video Combine output filenames.

Strips the '-audio' suffix VHS appends to muxed output files and removes the
'_00001' counter suffix, restoring the old-style naming (name.ext, then
name 002.ext when a file with that name already exists). Wraps the registered
VHS_VideoCombine.combine_video after all custom nodes are loaded and fixes the
returned preview/output paths. VHS files themselves are never modified.
Disable with AUN_VHS_STRIP_AUDIO_SUFFIX=0 and/or AUN_VHS_STRIP_COUNTER=0.
"""

import functools
import os
import re
import threading
import time

import nodes as comfy_nodes

from .logger import logger

_AUDIO_SUFFIX = "-audio"
_COUNTER_RE = re.compile(r"^(?P<base>.+)_(?P<counter>\d{5,})$")
_POLL_INTERVAL = 0.5
_POLL_ATTEMPTS = 240

_STRIP_AUDIO = True
_STRIP_COUNTER = True


def _strip_audio_suffix(name):
    stem, ext = os.path.splitext(name)
    if stem.endswith(_AUDIO_SUFFIX):
        return stem[: -len(_AUDIO_SUFFIX)] + ext
    return None


def _dedupe(paths):
    seen = set()
    deduped = []
    for p in paths:
        if p not in seen:
            seen.add(p)
            deduped.append(p)
    return deduped


def _next_folder_stem(base, folder, old_stem):
    pattern = re.compile(rf"^{re.escape(base)}(?:[ _](\d+))?\D*\..+$", re.IGNORECASE)
    max_counter = 0
    for existing in os.listdir(folder):
        if os.path.splitext(existing)[0] == old_stem:
            continue
        match = pattern.match(existing)
        if not match:
            continue
        if match.group(1):
            counter = int(match.group(1))
            if counter > max_counter:
                max_counter = counter
        elif max_counter < 1:
            max_counter = 1
    counter = max_counter + 1
    if counter == 1:
        return base
    return f"{base} {counter:03}"


def _strip_counter(preview, output_files):
    fullpath = preview.get("fullpath")
    if not fullpath:
        return output_files
    folder, basename = os.path.split(fullpath)
    old_stem = os.path.splitext(basename)[0]
    match = _COUNTER_RE.match(old_stem)
    if not match:
        return output_files
    target_stem = _next_folder_stem(match.group("base"), folder, old_stem)

    rename_map = {}
    candidates = list(output_files)
    workflow = preview.get("workflow")
    if workflow:
        workflow_path = os.path.join(folder, workflow)
        if workflow_path not in candidates:
            candidates.append(workflow_path)
    for path in candidates:
        path_folder, path_name = os.path.split(path)
        if path_folder != folder:
            continue
        stem, ext = os.path.splitext(path_name)
        if stem == old_stem:
            rename_map[path] = os.path.join(folder, target_stem + ext)

    for old_path, new_path in rename_map.items():
        if old_path != new_path and os.path.exists(old_path):
            os.replace(old_path, new_path)

    if workflow and os.path.splitext(workflow)[0] == old_stem:
        preview["workflow"] = target_stem + os.path.splitext(workflow)[1]
    preview_name = preview.get("filename")
    if preview_name:
        p_stem, p_ext = os.path.splitext(preview_name)
        if p_stem == old_stem:
            preview["filename"] = target_stem + p_ext
    preview["fullpath"] = rename_map.get(fullpath, fullpath)
    return _dedupe([rename_map.get(p, p) for p in output_files])


def _rewrite_output(result):
    try:
        if not isinstance(result, dict):
            return result
        gifs = (result.get("ui") or {}).get("gifs")
        if not gifs:
            return result
        preview = gifs[0]
        old_path = preview.get("fullpath")
        old_name = preview.get("filename")
        if not old_path or not old_name:
            return result
        save_output, output_files = result["result"][0]

        new_path = _strip_audio_suffix(old_path) if _STRIP_AUDIO else None
        new_name = _strip_audio_suffix(old_name) if _STRIP_AUDIO else None
        if new_path is not None:
            if new_path != old_path:
                os.replace(old_path, new_path)
            output_files = [new_path if p == old_path else p for p in output_files]
            preview["filename"] = new_name if new_name is not None else os.path.basename(new_path)
            preview["fullpath"] = new_path
        output_files = _dedupe(output_files)

        if _STRIP_COUNTER:
            output_files = _strip_counter(preview, output_files)

        result["result"] = ((save_output, output_files),)
    except Exception as e:
        logger.warning(f"VHS filename rewrite skipped: {e}")
    return result


def _patch_vhs():
    cls = comfy_nodes.NODE_CLASS_MAPPINGS.get("VHS_VideoCombine")
    if cls is None:
        return False
    if getattr(cls, "_aun_suffix_patched", False):
        return True
    original = cls.combine_video

    @functools.wraps(original)
    def combine_video(self, *args, **kwargs):
        return _rewrite_output(original(self, *args, **kwargs))

    cls.combine_video = combine_video
    cls._aun_suffix_patched = True
    logger.info("VHS filename patch is active on Video Combine")
    return True


def _wait_and_patch():
    for _ in range(_POLL_ATTEMPTS):
        if _patch_vhs():
            return
        time.sleep(_POLL_INTERVAL)


def _init():
    global _STRIP_AUDIO, _STRIP_COUNTER
    _STRIP_AUDIO = os.environ.get("AUN_VHS_STRIP_AUDIO_SUFFIX", "1") != "0"
    _STRIP_COUNTER = os.environ.get("AUN_VHS_STRIP_COUNTER", "1") != "0"
    if not _STRIP_AUDIO and not _STRIP_COUNTER:
        logger.info("VHS filename patch disabled via environment")
        return
    if _patch_vhs():
        return
    threading.Thread(target=_wait_and_patch, daemon=True).start()


_init()
