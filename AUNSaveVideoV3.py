import json
import math
import os
import re
import subprocess
import uuid
import wave
from typing import Mapping

import folder_paths
import numpy as np
import torch
from PIL.PngImagePlugin import PngInfo

from .AUNSaveImage_helpers import merge_selected_lora_input
from .AUNSaveVideo import AUNSaveVideo, FFMPEG_PATH
from .AUNSaveVideoV2 import AUNSaveVideoV2
from .aun_bundle_shared import BUNDLE
from .logger import logger
from .misc import (
    VIDEO_FORMATS_DIRECTORY,
    tensor2pil,
)
from .model_utils import (
    get_lora_short_name as get_lora_short_name_common,
    get_sampler_short_name,
    get_scheduler_short_name,
    get_short_name as get_model_short_name_common,
)

try:
    import piexif  # type: ignore
    import piexif.helper  # type: ignore
except Exception:  # pragma: no cover
    piexif = None


def _to_bhwc_rgb_uint8(t):
    """Normalize an image batch to (N,H,W,3) uint8 for ffmpeg rgb24."""
    if not isinstance(t, torch.Tensor):
        arr = np.asarray(t)
        if arr.ndim == 4 and arr.shape[-1] in (1, 3, 4):
            pass
        elif arr.ndim == 4 and arr.shape[1] in (1, 3, 4):
            arr = np.transpose(arr, (0, 2, 3, 1))
        else:
            raise ValueError("Unsupported images array shape for video writing")
        if arr.shape[-1] == 1:
            arr = np.repeat(arr, 3, axis=-1)
        elif arr.shape[-1] >= 3:
            arr = arr[..., :3]
        if arr.dtype != np.uint8:
            arr = (np.clip(arr, 0.0, 1.0) * 255.0 + 0.5).astype(np.uint8)
        return arr

    x = t
    if x.dtype not in (torch.float16, torch.float32, torch.float64):
        x = x.float()
    if x.dim() == 4 and x.shape[-1] in (1, 3, 4):
        bhwc = x
    elif x.dim() == 4 and x.shape[1] in (1, 3, 4):
        bhwc = x.permute(0, 2, 3, 1).contiguous()
    else:
        raise ValueError(
            f"Unsupported image batch shape {tuple(x.shape)}; expected (N,H,W,C) or (N,C,H,W)"
        )
    c = bhwc.shape[-1]
    if c == 1:
        bhwc = bhwc.repeat(1, 1, 1, 3)
    elif c >= 3:
        bhwc = bhwc[..., :3]
    bhwc = bhwc.clamp(0, 1)
    return (bhwc.detach().cpu().numpy() * 255.0 + 0.5).astype(np.uint8)


class AUNSaveVideoV3:
    @classmethod
    def INPUT_TYPES(cls):
        video_formats = ["image/gif", "image/webp", "image/apng"] + [
            "video/" + filename[:-5]
            for filename in sorted(os.listdir(VIDEO_FORMATS_DIRECTORY))
            if filename.endswith(".json")
        ]
        default_format = (
            "video/h264-mp4" if "video/h264-mp4" in video_formats else video_formats[0]
        )
        return {
            "required": {
                "images": (
                    "IMAGE",
                    {"tooltip": "Image frames to combine into the video or animated image."},
                ),
                "frame_rate": (
                    "FLOAT",
                    {
                        "default": 8.0,
                        "min": 1.0,
                        "step": 0.01,
                        "tooltip": "Frames per second. For animated images this sets the frame delay; for videos it sets the frame rate.",
                    },
                ),
                "loop_count": (
                    "INT",
                    {
                        "default": 0,
                        "min": 0,
                        "max": 100,
                        "step": 1,
                        "tooltip": "Animated images only (GIF/APNG/WebP). 0 loops forever; N repeats the animation N times. Ignored for video outputs.",
                    },
                ),
                "path_filename": (
                    "STRING",
                    {
                        "default": "Comfy",
                        "tooltip": "Subfolder and filename template. Supports %token% placeholders (%date%, %model_short%, %sampler_name%, %scheduler%, %steps%, %cfg%, %seed%, %loras%) and %date:format% / %time:format% tokens.",
                    },
                ),
                "output_format": (
                    video_formats,
                    {
                        "default": default_format,
                        "tooltip": "Animated image (GIF/WebP/APNG) or video format. Audio is muxed only for video formats.",
                    },
                ),
                "save_to_output_dir": (
                    "BOOLEAN",
                    {
                        "default": True,
                        "label_on": "Output folder",
                        "label_off": "Temp (preview)",
                        "tooltip": "Save to the ComfyUI output folder. Turn off to write to the temp folder (preview only, cleared on restart).",
                    },
                ),
                "quality": (
                    "INT",
                    {
                        "default": 95,
                        "min": 0,
                        "max": 100,
                        "step": 1,
                        "tooltip": "0-100. Higher is better and larger. Mapped to encoder quality (CRF) for video (95 matches VHS H.264's default CRF 19) or compression level for animated images.",
                    },
                ),
                "save_metadata": (
                    "BOOLEAN",
                    {
                        "default": True,
                        "tooltip": "Embed workflow metadata in the saved file (GIF comment / APNG pnginfo / WebP EXIF / video metadata).",
                    },
                ),
                "save_workflow": (
                    "BOOLEAN",
                    {
                        "default": True,
                        "tooltip": "Include the full workflow JSON in embedded metadata for reproducibility. Only used when save_metadata is on.",
                    },
                ),
                "trim_to_audio": (
                    "BOOLEAN",
                    {
                        "default": False,
                        "tooltip": "End the video where the connected audio ends. Off keeps every frame and the audio simply stops at its end. No effect without audio.",
                    },
                ),
                "preview_sound": (
                    "BOOLEAN",
                    {
                        "default": False,
                        "label_on": "Sound on",
                        "label_off": "Muted",
                        "tooltip": "Start the preview with sound instead of muted. Browsers may require a click on the page before unmuted playback is allowed.",
                    },
                ),
            },
            "optional": {
                "audio": (
                    "AUDIO",
                    {
                        "tooltip": "Optional audio to mux into video outputs. Accepts ComfyUI AUDIO (waveform + sample_rate). For an audio batch the first clip is used.",
                    },
                ),
                "selected_loras": (
                    "STRING",
                    {
                        "forceInput": True,
                        "default": "",
                        "tooltip": "Optional wiring from AUN LoRA loader nodes (selected LoRAs output). Adds runtime-selected LoRAs to %loras% and sidecar metadata; LoRA loaders are still detected automatically from the workflow.",
                    },
                ),
                "positive_prompt": (
                    "STRING",
                    {
                        "forceInput": True,
                        "default": "",
                        "tooltip": "Optional positive prompt text for the sidecar metadata. When left unconnected or empty, the prompt is detected automatically from the workflow.",
                    },
                ),
                "negative_prompt": (
                    "STRING",
                    {
                        "forceInput": True,
                        "default": "",
                        "tooltip": "Optional negative prompt text for the sidecar metadata. When left unconnected or empty, the prompt is detected automatically from the workflow.",
                    },
                ),
                "seed_value": (
                    "INT",
                    {
                        "default": 0,
                        "min": 0,
                        "max": 0xFFFFFFFFFFFFFFFF,
                        "tooltip": "Used if %seed% appears. Inserts seed-<value> (0 is valid). Remove %seed% from the filename to omit.",
                    },
                ),
                "steps_value": (
                    "INT",
                    {
                        "default": 0,
                        "min": 0,
                        "tooltip": "Used if %steps% appears. Inserts steps-<value> when > 0; empty when 0.",
                    },
                ),
                "cfg_value": (
                    "FLOAT",
                    {
                        "default": 0.0,
                        "min": 0.0,
                        "tooltip": "Used if %cfg% appears. Inserts cfg-<value> when > 0; empty when 0.",
                    },
                ),
                "model_name": (
                    "STRING",
                    {
                        "default": "",
                        "multiline": False,
                        "tooltip": "Used if %model% or %model_short% appears. Sanitized for filenames.",
                    },
                ),
                "sampler_name": (
                    "STRING",
                    {
                        "default": "",
                        "multiline": False,
                        "tooltip": "Used if %sampler_name% appears. Shortened with the AUN sampler short-name map.",
                    },
                ),
                "scheduler_value": (
                    "STRING",
                    {
                        "default": "",
                        "multiline": False,
                        "tooltip": "Used if %scheduler% appears. Shortened with the AUN scheduler short-name map.",
                    },
                ),
                "manual_model_name": (
                    "STRING",
                    {
                        "default": "",
                        "multiline": False,
                        "tooltip": "Optional override for %model_short%. Leave empty to shorten model_name automatically.",
                    },
                ),
                "sidecar_format": (
                    [
                        "Output only (text)",
                        "Output only (json)",
                        "Save to file (text)",
                        "Save to file (json)",
                    ],
                    {
                        "default": "Output only (text)",
                        "tooltip": "Export sidecar info through the sidecar_text output, optionally also writing a .txt or .json file next to the video.",
                    },
                ),
                "date_format": (
                    "STRING",
                    {
                        "default": "%Y-%m-%d",
                        "tooltip": "Format used for %date% and %time% in path_filename. Explicit %date:<format>% / %time:<format>% tokens override this.",
                    },
                ),
                "set": (
                    "STRING",
                    {
                        "default": "",
                        "tooltip": "Constant name. When non-empty, this node sets an OBVPM bundle constant readable by an OBVPM Unbundle (get) or KJ Get.",
                    },
                ),
            },
            "hidden": {
                "extra_pnginfo": "EXTRA_PNGINFO",
                "prompt": "PROMPT",
            },
        }

    RETURN_TYPES = ("IMAGE", "STRING", BUNDLE)
    RETURN_NAMES = ("images", "sidecar_text", "bundle")
    OUTPUT_NODE = True
    FUNCTION = "save_video_v3"
    CATEGORY = "AUN Nodes/Video"
    DESCRIPTION = (
        "Save frames as a video or animated image with a user-resizable preview that never changes size on its own. "
        "Supports native AUDIO input (muxed into video formats), trim-to-audio, output-folder or temp preview saving, "
        "compact preview mode with info pills and a sound-on preview toggle, "
        "optional selected_loras, positive_prompt and negative_prompt wiring, "
        "%token% filename templates, sidecar export and embedded workflow metadata. "
        "On name collisions files are saved as name.ext, then name 002.ext, name 003.ext. "
        "Set the 'set' widget to a constant name to expose images/sidecar_text as an OBVPM bundle constant."
    )

    @staticmethod
    def _get_audio_field(audio, key):
        if audio is None:
            return None
        try:
            getter = getattr(audio, "get", None)
            if callable(getter):
                value = getter(key)
                if value is not None:
                    return value
        except Exception:
            pass
        try:
            value = audio[key]
            if value is not None:
                return value
        except Exception:
            pass
        try:
            value = getattr(audio, key)
            if callable(value):
                value = value()
            return value
        except Exception:
            return None

    @classmethod
    def _normalize_audio(cls, audio):
        """Return (waveform[C,T] float32 CPU, sample_rate) or None."""
        if audio is None:
            return None
        waveform = cls._get_audio_field(audio, "waveform")
        sample_rate_raw = cls._get_audio_field(audio, "sample_rate")
        if waveform is None or sample_rate_raw is None:
            logger.warning("AUNSaveVideoV3: audio input has no waveform/sample_rate; saving without audio")
            return None
        try:
            sample_rate = int(sample_rate_raw)
            if sample_rate <= 0:
                raise ValueError("sample_rate must be positive")
        except Exception as exc:
            logger.warning(f"AUNSaveVideoV3: invalid audio sample_rate ({exc}); saving without audio")
            return None
        try:
            if isinstance(waveform, torch.Tensor):
                t = waveform.detach().to(device="cpu", dtype=torch.float32)
            else:
                t = torch.as_tensor(np.asarray(waveform), dtype=torch.float32)
            if t.dim() == 3:
                if t.shape[0] > 1:
                    logger.warning(
                        f"AUNSaveVideoV3: audio waveform batch has {t.shape[0]} clips; using the first clip"
                    )
                t = t[0]
            elif t.dim() == 2:
                pass
            elif t.dim() == 1:
                t = t.unsqueeze(0)
            else:
                raise ValueError(f"unsupported waveform shape {tuple(t.shape)}")
            if t.shape[0] <= 0 or t.shape[1] <= 0:
                raise ValueError(f"empty waveform shape {tuple(t.shape)}")
            t = torch.nan_to_num(t, nan=0.0, posinf=1.0, neginf=-1.0).clamp(-1.0, 1.0)
            return t.contiguous(), sample_rate
        except Exception as exc:
            logger.warning(f"AUNSaveVideoV3: could not read audio waveform ({exc}); saving without audio")
            return None

    @staticmethod
    def _write_wav(path, waveform, sample_rate):
        channels = int(waveform.shape[0])
        pcm = (
            waveform.transpose(0, 1)
            .contiguous()
            .clamp(-1.0, 1.0)
            .mul(32767.0)
            .round()
            .to(torch.int16)
            .numpy()
        )
        with wave.open(path, "wb") as wf:
            wf.setnchannels(channels)
            wf.setsampwidth(2)
            wf.setframerate(sample_rate)
            wf.writeframes(pcm.tobytes())

    @staticmethod
    def _infer_w_h(images):
        try:
            f = images[0]
            if isinstance(f, torch.Tensor) or hasattr(f, "shape"):
                shp = tuple(f.shape)
                if len(shp) == 3:
                    if shp[-1] in (1, 3, 4):
                        return int(shp[1]), int(shp[0])
                    if shp[0] in (1, 3, 4):
                        return int(shp[2]), int(shp[1])
        except Exception:
            pass
        try:
            return int(len(images[0][0])), int(len(images[0]))
        except Exception:
            return 0, 0

    @staticmethod
    def _resolve_filename_tokens(
        template,
        seed_value,
        steps_value,
        cfg_value,
        model_name,
        sampler_name,
        scheduler_value,
        manual_model_name,
        loras_value,
    ):
        try:
            seed_str = "seed-" + str(int(seed_value))
        except Exception:
            seed_str = ""
        try:
            steps_str = "steps-" + str(int(steps_value)) if int(steps_value) > 0 else ""
        except Exception:
            steps_str = ""
        try:
            cfg_num = float(cfg_value)
            cfg_str = ("cfg-%g" % cfg_num) if cfg_num > 0 else ""
        except Exception:
            cfg_str = ""

        if manual_model_name:
            model_short = str(manual_model_name)
        else:
            model_short = get_model_short_name_common(model_name) if model_name else ""

        replacements = {
            "%seed%": seed_str,
            "%seed": seed_str,
            "%steps%": steps_str,
            "%steps": steps_str,
            "%cfg%": cfg_str,
            "%cfg": cfg_str,
            "%model_short%": AUNSaveVideo._sanitize_token_str(model_short),
            "%model_short": AUNSaveVideo._sanitize_token_str(model_short),
            "%model%": AUNSaveVideo._sanitize_token_str(model_name) if model_name else "",
            "%model": AUNSaveVideo._sanitize_token_str(model_name) if model_name else "",
            "%sampler_name%": AUNSaveVideo._sanitize_token_str(
                get_sampler_short_name(sampler_name or "")
            ),
            "%sampler_name": AUNSaveVideo._sanitize_token_str(
                get_sampler_short_name(sampler_name or "")
            ),
            "%scheduler%": AUNSaveVideo._sanitize_token_str(
                get_scheduler_short_name(scheduler_value or "")
            ),
            "%scheduler": AUNSaveVideo._sanitize_token_str(
                get_scheduler_short_name(scheduler_value or "")
            ),
            "%loras%": AUNSaveVideo._sanitize_token_str(loras_value) if loras_value else "",
            "%loras": AUNSaveVideo._sanitize_token_str(loras_value) if loras_value else "",
        }
        resolved = str(template or "")
        for token in sorted(replacements.keys(), key=len, reverse=True):
            resolved = resolved.replace(token, replacements[token] or "")
        resolved = AUNSaveVideo._cleanup_filename_core(resolved)
        return resolved.strip(" .") or "Comfy"

    @staticmethod
    def _resolve_unique_stem(folder, base, format_ext):
        os.makedirs(folder, exist_ok=True)
        strip_counter = os.environ.get("AUN_VHS_STRIP_COUNTER", "1") != "0"
        if not strip_counter:
            candidate = base
            if not os.path.exists(os.path.join(folder, f"{candidate}.{format_ext}")):
                return candidate
            i = 1
            while True:
                candidate = f"{base}_{i:03d}"
                if not os.path.exists(os.path.join(folder, f"{candidate}.{format_ext}")):
                    return candidate
                i += 1

        pattern = re.compile(
            rf"^{re.escape(base)}(?:[ _](\d+))?\D*\..+$", re.IGNORECASE
        )
        max_counter = 0
        try:
            entries = os.listdir(folder)
        except OSError:
            entries = []
        for existing in entries:
            match = pattern.match(existing)
            if not match:
                continue
            if match.group(1):
                try:
                    max_counter = max(max_counter, int(match.group(1)))
                except ValueError:
                    pass
            elif max_counter < 1:
                max_counter = 1
        counter = max_counter + 1
        if counter == 1:
            return base
        return f"{base} {counter:03d}"

    @staticmethod
    def _quality_to_crf(quality):
        """Map the 0-100 quality slider to a VHS-compatible CRF value.

        Quality 95 (the default) maps to CRF 19, matching VHS h264-mp4's
        default, so default output sizes are comparable. Quality 0 maps to
        the worst CRF 51 and quality 100 to CRF 0 (lossless).
        """
        try:
            q = max(0, min(100, int(quality)))
        except Exception:
            q = 95
        if q >= 100:
            return 0
        return int(round(51.0 * (((100 - q) / 100.0) ** (1.0 / 3.0))))

    @staticmethod
    def _merge_selected_loras(items, selected_loras):
        try:
            return merge_selected_lora_input(list(items or []), selected_loras)
        except Exception as exc:
            logger.warning(f"AUNSaveVideoV3: could not parse selected_loras input: {exc}")
            return list(items or [])

    @staticmethod
    def _build_loras_token(prompt, extra_pnginfo, selected_loras="", mode="full", delimiter="+"):
        try:
            items = AUNSaveVideo._extract_loras(prompt, extra_pnginfo)
            items = AUNSaveVideoV3._merge_selected_loras(items, selected_loras)
        except Exception:
            items = []
        allowed = set(["+", "-", "_", ".", " ", ",", ";"])
        d = "+"
        if isinstance(delimiter, str) and len(delimiter) > 0:
            for ch in delimiter:
                if ch in allowed:
                    d = ch
                    break

        def fmt_strength(v):
            try:
                if v is None:
                    return None
                return f"{float(v):.2f}".rstrip("0").rstrip(".")
            except Exception:
                return None

        entries = []
        for it in items:
            raw = it.get("name")
            if not raw:
                continue
            base = get_lora_short_name_common(raw)
            sm = fmt_strength(it.get("strength"))
            sc = fmt_strength(it.get("strengthTwo") or it.get("strength_clip"))
            if mode == "names":
                token = base
            elif mode == "full":
                if sm and sc and sm != sc:
                    token = f"{base}@{sm}-{sc}"
                elif sm:
                    token = f"{base}@{sm}"
                else:
                    token = base
            else:
                token = base
            if base:
                entries.append(token)
        if not entries:
            return ""
        if mode == "count":
            return f"(LORAS-{len(entries)})"
        return f"(LORAS-{d.join(entries)})"

    @staticmethod
    def _escape_ffmetadata(value):
        value = str(value)
        value = value.replace("\\", "\\\\")
        value = value.replace(";", "\\;")
        value = value.replace("#", "\\#")
        value = value.replace("=", "\\=")
        value = value.replace("\n", "\\\n")
        value = value.replace(": NaN}", ': "NaN"}')
        return value

    @classmethod
    def _build_sidecar(cls, images, frame_count, frame_rate, loop_count, quality, date_format, prompt, extra_pnginfo, seed_value, steps_value, cfg_value, model_name, sampler_name, scheduler_value, manual_model_name, loras_delimiter, selected_loras="", positive_prompt="", negative_prompt=""):
        try:
            items = AUNSaveVideo._extract_loras(prompt, extra_pnginfo)
            items = cls._merge_selected_loras(items, selected_loras)
        except Exception:
            items = []

        def fmt_strength(value):
            try:
                if value is None:
                    return None
                return f"{float(value):.2f}"
            except Exception:
                return None

        lora_power_lines = []
        for item in items or []:
            raw = item.get("name")
            if not raw:
                continue
            base = os.path.splitext(os.path.basename(str(raw)))[0]
            if not base:
                continue
            sm = fmt_strength(item.get("strength"))
            sc = fmt_strength(item.get("strengthTwo") or item.get("strength_clip"))
            tag = f"<lora:{base}"
            if sm:
                tag += f":{sm}"
            if sc:
                tag += f":{sc}"
            tag += ">"
            lora_power_lines.append(tag)
        loras_sidecar = "\n".join(line.strip() for line in lora_power_lines).strip()

        pos_prompt, neg_prompt = ("", "")
        if prompt is not None or extra_pnginfo is not None:
            try:
                pos_prompt, neg_prompt = AUNSaveVideo._extract_text_prompts(prompt, extra_pnginfo)
            except Exception:
                pos_prompt, neg_prompt = ("", "")
        if isinstance(positive_prompt, str) and positive_prompt.strip():
            pos_prompt = positive_prompt
        if isinstance(negative_prompt, str) and negative_prompt.strip():
            neg_prompt = negative_prompt
        lora_re = re.compile(r"<lora:([^:>]+):([^:>]+)(?::([^:>]+))?>", re.IGNORECASE)
        if isinstance(pos_prompt, str):
            pos_prompt = re.sub(lora_re, "", pos_prompt)
            pos_prompt = re.sub(r",\s*,", ",", pos_prompt)
            pos_prompt = re.sub(r"\s+", " ", pos_prompt).strip(" ,")
        if isinstance(neg_prompt, str):
            neg_prompt = re.sub(lora_re, "", neg_prompt)
            neg_prompt = re.sub(r",\s*,", ",", neg_prompt)
            neg_prompt = re.sub(r"\s+", " ", neg_prompt).strip(" ,")

        if model_name:
            if manual_model_name:
                model_short = str(manual_model_name)
            else:
                model_short = get_model_short_name_common(model_name)
        else:
            model_short = ""

        try:
            cfg_str = f"{float(cfg_value):.1f}" if cfg_value is not None else ""
        except Exception:
            cfg_str = str(cfg_value) if cfg_value is not None else ""

        width, height = AUNSaveVideoV3._infer_w_h(images)
        return {
            "seed": seed_value,
            "steps": steps_value,
            "cfg": cfg_str,
            "model": os.path.basename(model_name) if model_name else "",
            "model_short": model_short,
            "sampler_name": sampler_name or "",
            "scheduler": scheduler_value or "",
            "loras": loras_sidecar,
            "positive_prompt": pos_prompt,
            "negative_prompt": neg_prompt,
            "frame_rate": frame_rate,
            "loop_count": loop_count,
            "quality": quality,
            "width": width,
            "height": height,
            "count": int(frame_count),
            "timestamp": AUNSaveVideo._build_sidecar_timestamp(date_format),
        }

    @staticmethod
    def _format_sidecar(record, fmt):
        if (fmt or "text").lower() == "json":
            try:
                return json.dumps(record, ensure_ascii=False, indent=2)
            except Exception:
                return json.dumps(record, ensure_ascii=False)
        lines = []
        for key, value in record.items():
            try:
                rendered = json.dumps(value, ensure_ascii=False) if isinstance(value, (dict, list)) else value
            except Exception:
                rendered = value
            lines.append(f"{key}: {rendered}")
        return "\n".join(lines)

    @staticmethod
    def _normalize_sidecar_choice(choice):
        s = str(choice or "").strip().lower()
        if not s or s in {"none", "off", "no"}:
            return ("text", False)
        if "output" in s and "json" in s:
            return ("json", False)
        if "output" in s and "text" in s:
            return ("text", False)
        if ("save" in s or "file" in s) and "json" in s:
            return ("json", True)
        if ("save" in s or "file" in s) and "text" in s:
            return ("text", True)
        if s in {"text", "txt", "text (save)", "txt (save)"}:
            return ("text", True)
        if s in {"json", "jsn", "json (save)"}:
            return ("json", True)
        return ("text", False)

    def save_video_v3(
        self,
        images,
        frame_rate,
        loop_count,
        path_filename="Comfy",
        output_format="video/h264-mp4",
        save_to_output_dir=True,
        quality=95,
        save_metadata=True,
        save_workflow=True,
        trim_to_audio=False,
        preview_sound=False,
        audio=None,
        selected_loras="",
        positive_prompt="",
        negative_prompt="",
        seed_value=0,
        steps_value=0,
        cfg_value=0.0,
        model_name="",
        sampler_name="",
        scheduler_value="",
        manual_model_name="",
        loras_delimiter="+",
        sidecar_format="Output only (text)",
        date_format="%Y-%m-%d",
        set="",
        prompt=None,
        extra_pnginfo=None,
    ):
        if images is None or len(images) == 0:
            raise ValueError("AUN Save Video V3: no image frames were provided")

        format_type, format_mime = str(output_format).split("/", 1)
        video_format = None
        if format_type == "video":
            video_format_path = os.path.join(
                VIDEO_FORMATS_DIRECTORY, format_mime + ".json"
            )
            with open(video_format_path, "r", encoding="utf-8") as stream:
                video_format = json.load(stream)
            format_ext = str(video_format.get("extension") or format_mime)
        else:
            format_ext = format_mime

        if format_type == "video" and FFMPEG_PATH is None:
            raise ProcessLookupError(
                "AUN Save Video V3 requires ffmpeg. Install imageio-ffmpeg or put ffmpeg on PATH."
            )

        audio_info = self._normalize_audio(audio)
        total_frames = int(len(images))
        frames_n = total_frames
        if trim_to_audio and audio_info is not None:
            waveform, sample_rate = audio_info
            audio_duration = float(waveform.shape[1]) / float(sample_rate)
            max_frames = max(1, int(math.floor(audio_duration * float(frame_rate) + 1e-6)))
            frames_n = min(total_frames, max_frames)
        fps = float(frame_rate)
        video_duration = float(frames_n) / fps if fps > 0 else 0.0

        loras_value = ""
        if "%loras" in str(path_filename or ""):
            loras_value = self._build_loras_token(
                prompt,
                extra_pnginfo,
                selected_loras,
                "full",
                loras_delimiter if isinstance(loras_delimiter, str) else "+",
            )

        output_dir = (
            folder_paths.get_output_directory()
            if save_to_output_dir
            else folder_paths.get_temp_directory()
        )
        resolved_path = AUNSaveVideoV2._resolve_datetime_tokens(
            str(path_filename or "Comfy"), date_format
        )
        (
            full_output_folder,
            filename,
            _counter,
            subfolder,
            _prefix,
        ) = folder_paths.get_save_image_path(resolved_path, output_dir)
        final_name = self._resolve_filename_tokens(
            filename,
            seed_value,
            steps_value,
            cfg_value,
            model_name,
            sampler_name,
            scheduler_value,
            manual_model_name,
            loras_value,
        )
        final_stem = self._resolve_unique_stem(
            full_output_folder, final_name, format_ext
        )
        file_path = os.path.join(full_output_folder, f"{final_stem}.{format_ext}")

        metadata = PngInfo()
        video_metadata = {}
        if extra_pnginfo is not None:
            for key in extra_pnginfo:
                if not save_workflow and key == "workflow":
                    continue
                value = json.dumps(extra_pnginfo[key])
                metadata.add_text(key, value)
                video_metadata[key] = value

        sidecar_record = self._build_sidecar(
            images,
            frames_n,
            frame_rate,
            loop_count,
            quality,
            date_format,
            prompt,
            extra_pnginfo,
            seed_value,
            steps_value,
            cfg_value,
            model_name,
            sampler_name,
            scheduler_value,
            manual_model_name,
            loras_delimiter,
            selected_loras,
            positive_prompt,
            negative_prompt,
        )

        if format_type == "image":
            if frames_n < total_frames:
                frames = tensor2pil(images[:frames_n])
            else:
                frames = tensor2pil(images)
            args = {
                "save_all": True,
                "append_images": frames[1:],
                "duration": max(1, round(1000.0 / fps)) if fps > 0 else 100,
                "loop": int(loop_count),
            }
            if format_ext == "gif":
                if save_metadata:
                    args["comment"] = json.dumps(
                        video_metadata, indent=2, sort_keys=True
                    )
            elif format_ext == "apng":
                args["compress_level"] = int(quality) // 11
                if save_metadata:
                    args["pnginfo"] = metadata
            elif format_ext == "webp":
                args["quality"] = int(quality)
                args["minimize_size"] = False
                if save_metadata:
                    if piexif is None:
                        logger.warning(
                            "AUNSaveVideoV3: piexif is not installed; saving WebP without metadata"
                        )
                    else:
                        exif_bytes = piexif.dump(
                            {
                                "Exif": {
                                    piexif.ExifIFD.UserComment: piexif.helper.UserComment.dump(
                                        json.dumps(
                                            video_metadata, indent=2, sort_keys=True
                                        ),
                                        encoding="unicode",
                                    )
                                }
                            }
                        )
                        args["exif"] = exif_bytes
            frames[0].save(file_path, **args)
        else:
            width, height = self._infer_w_h(images)
            if width <= 0 or height <= 0:
                raise ValueError("AUN Save Video V3: could not determine frame size")
            output_quality = self._quality_to_crf(quality)
            fps_str = f"{fps:g}"

            temp_root = os.path.join(
                folder_paths.get_temp_directory(), "AUNSaveVideoV3"
            )
            os.makedirs(temp_root, exist_ok=True)
            temp_dir = os.path.join(temp_root, f"run_{uuid.uuid4().hex}")
            os.makedirs(temp_dir, exist_ok=True)
            try:
                audio_wav_path = None
                if audio_info is not None:
                    waveform, sample_rate = audio_info
                    max_samples = max(1, int(round(video_duration * sample_rate)))
                    if waveform.shape[1] > max_samples:
                        waveform = waveform[:, :max_samples]
                    audio_wav_path = os.path.join(temp_dir, "audio.wav")
                    self._write_wav(audio_wav_path, waveform, sample_rate)

                metadata_path = None
                if save_metadata and video_metadata:
                    metadata_path = os.path.join(temp_dir, "metadata.txt")
                    md = self._escape_ffmetadata(json.dumps(video_metadata))
                    lines = [";FFMETADATA1", "comment=" + md]
                    if save_workflow and "workflow" in video_metadata:
                        lines.append(
                            "workflow="
                            + self._escape_ffmetadata(
                                str(video_metadata.get("workflow", ""))
                            )
                        )
                    with open(metadata_path, "w", encoding="utf-8") as f:
                        f.write("\n".join(lines) + "\n")

                cmd = [
                    FFMPEG_PATH,
                    "-hide_banner",
                    "-loglevel",
                    "error",
                    "-f",
                    "rawvideo",
                    "-pix_fmt",
                    "rgb24",
                    "-s",
                    f"{width}x{height}",
                    "-r",
                    fps_str,
                    "-i",
                    "-",
                ]
                audio_input_index = None
                next_input_index = 1
                if audio_wav_path:
                    cmd += ["-i", audio_wav_path]
                    audio_input_index = next_input_index
                    next_input_index += 1
                metadata_input_index = None
                if metadata_path:
                    cmd += ["-f", "ffmetadata", "-i", metadata_path]
                    metadata_input_index = next_input_index
                    next_input_index += 1

                cmd += ["-crf", str(output_quality)]
                cmd += list(video_format.get("main_pass", []))
                cmd += ["-map", "0:v:0"]
                if audio_input_index is not None:
                    ext_lower = format_ext.lower()
                    if ext_lower == "webm":
                        audio_codec, audio_bitrate = "libopus", "160k"
                    else:
                        audio_codec, audio_bitrate = "aac", "192k"
                    cmd += [
                        "-map",
                        f"{audio_input_index}:a:0",
                        "-c:a",
                        audio_codec,
                        "-b:a",
                        audio_bitrate,
                    ]
                if metadata_input_index is not None:
                    cmd += ["-map_metadata", str(metadata_input_index)]
                    if format_ext.lower() in ("mp4", "mov", "m4v", "ismv"):
                        cmd += ["-movflags", "use_metadata_tags+faststart"]

                env = os.environ.copy()
                if "environment" in video_format:
                    env.update(video_format["environment"])

                stderr_path = os.path.join(temp_dir, "ffmpeg_stderr.log")
                with open(stderr_path, "wb") as err_file:
                    proc = subprocess.Popen(
                        cmd + [file_path],
                        stdin=subprocess.PIPE,
                        stdout=subprocess.DEVNULL,
                        stderr=err_file,
                        env=env,
                    )
                    try:
                        chunk_size = 32
                        for start in range(0, frames_n, chunk_size):
                            end = min(start + chunk_size, frames_n)
                            arr = _to_bhwc_rgb_uint8(images[start:end])
                            proc.stdin.write(arr.tobytes())
                    except (BrokenPipeError, OSError):
                        pass
                    finally:
                        try:
                            proc.stdin.close()
                        except Exception:
                            pass
                    return_code = proc.wait()
                with open(stderr_path, "rb") as err_file:
                    err_text = err_file.read().decode("utf-8", errors="replace").strip()
                if return_code != 0:
                    raise Exception(
                        "AUN Save Video V3: ffmpeg failed:\n" + err_text
                    )
            finally:
                AUNSaveVideo._remove_dir_with_retry(temp_dir)

        previews = [
            {
                "filename": f"{final_stem}.{format_ext}",
                "subfolder": str(subfolder or "").replace("\\", "/"),
                "type": "output" if save_to_output_dir else "temp",
                "format": f"{format_type}/{format_ext}",
                "width": int(sidecar_record.get("width") or 0),
                "height": int(sidecar_record.get("height") or 0),
                "frame_rate": float(frame_rate),
                "count": int(frames_n),
                "preview_sound": bool(preview_sound),
            }
        ]

        record = dict(sidecar_record)
        record.update({"filename": f"{final_stem}.{format_ext}"})
        sidecar_fmt, sidecar_save = self._normalize_sidecar_choice(sidecar_format)
        sidecar_text = self._format_sidecar(record, sidecar_fmt)
        if sidecar_save:
            try:
                sidecar_path = os.path.join(
                    full_output_folder,
                    final_stem + (".json" if sidecar_fmt == "json" else ".txt"),
                )
                with open(sidecar_path, "w", encoding="utf-8") as f:
                    f.write(sidecar_text)
            except Exception as exc:
                logger.warning(f"AUNSaveVideoV3: could not write sidecar file: {exc}")

        bundle = {"images": images, "sidecar_text": sidecar_text}
        return {"ui": {"images": previews}, "result": (images, sidecar_text, bundle)}


NODE_CLASS_MAPPINGS = {"AUNSaveVideoV3": AUNSaveVideoV3}
NODE_DISPLAY_NAME_MAPPINGS = {"AUNSaveVideoV3": "AUN Save Video V3"}
