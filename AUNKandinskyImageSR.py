"""AUN Kandinsky ImageSR 2.0: load a model folder and upscale an image in one node.

The Diffusers pipeline is vendored under ``kandinsky_sr`` (MIT, see its LICENSE) so the
node does not depend on a separate custom node pack. Models are read from the regular
ComfyUI folders: ImageSR model folders from ``models/diffusers`` and quantized transformer
weights from ``models/diffusion_models`` / ``models/unet``. No Hugging Face cache is
needed once a model folder is in place.
"""

from __future__ import annotations

import json
import os
from dataclasses import dataclass
from typing import Any

import torch
from comfy.utils import ProgressBar

import comfy.model_management
import comfy.model_patcher
import folder_paths

from .aun_bundle_shared import BUNDLE, pack

MODEL_TYPE = "KANDINSKY_IMAGESR_MODEL"
PIPELINE_CLASS_NAME = "KandinskyImageSRPipeline"
ATTENTION_OPTIONS = ("native", "auto", "flash", "flash3", "sage")
WEIGHT_FOLDERS = ("diffusion_models", "unet")
UNSAFE_FILENAME_CHARS = '<>:"/\\|?*'

# One loaded model folder is enough: the transformer is ~7.5 GB and ComfyUI evicts it from VRAM
# when memory is needed. The cache keeps the compiled pipeline alive between images.
_CACHE: dict[tuple, "LoadedImageSR"] = {}
_CACHE_MAX = 1


@dataclass(frozen=True)
class LoadedImageSR:
    pipeline: Any
    patcher: Any
    model_name: str
    upscale_factors: tuple[int, ...]
    scale_factor: tuple[float, ...]


def _model_folders() -> list[str]:
    """Relative paths of ImageSR model folders under the registered Diffusers roots."""
    found: list[str] = []
    for root in folder_paths.get_folder_paths("diffusers"):
        if not os.path.isdir(root):
            continue
        for dirpath, dirnames, filenames in os.walk(root, followlinks=True):
            if "model_index.json" not in filenames:
                continue
            # A model folder holds no nested model folders; stop descending into its subfolders.
            dirnames.clear()
            try:
                with open(os.path.join(dirpath, "model_index.json"), encoding="utf-8") as handle:
                    metadata = json.load(handle)
            except (OSError, ValueError):
                continue
            if metadata.get("_class_name") != PIPELINE_CLASS_NAME:
                continue
            relative = os.path.relpath(dirpath, root).replace("\\", "/")
            if relative not in found:
                found.append(relative)
    return sorted(found)


def _model_options() -> list[str]:
    """Local model folders only. A combo needs at least one entry, so fall back to an empty value."""
    return _model_folders() or [""]


def _searched_roots() -> str:
    roots = folder_paths.get_folder_paths("diffusers")
    return ", ".join(roots) if roots else "(no diffusers folder registered)"


# Tensor names only a Kandinsky ImageSR transformer carries. Used to keep other
# model files out of the quantized transformer list.
_IMAGE_SR_TENSORS = (
    "visual_embeddings.in_layer.weight",
    "out_layer.out_layer.weight",
    "time_embed_table",
    "visual_transformer_blocks.0.xattn_bias_table",
)
_WEIGHT_KINDS: dict[tuple, str] = {}


def _official_layout(metadata: dict) -> bool:
    """Reject files whose own config describes a different transformer shape."""
    raw = metadata.get("config") or metadata.get("kandinsky-imagesr.transformer_config")
    if not raw:
        return True
    try:
        config = json.loads(raw)
    except ValueError:
        return False
    head_dim = sum(int(value) for value in config.get("axes_dims", (16, 24, 24)))
    heads = config.get("attention_heads")
    model_dim = int(config.get("model_dim", 0))
    if heads is not None and model_dim and int(heads) * head_dim != model_dim:
        # Pruned transformer: narrower attention blocks, which this loader cannot build.
        return False
    return tuple(config.get("patch_size", (1, 2, 2))) == (1, 2, 2)


def _classify_weights(path: str) -> str:
    """'gguf' or 'convrot' for a usable quantized ImageSR transformer, '' otherwise.

    Only the file header is read, and the answer is cached per file version.
    """
    try:
        stat = os.stat(path)
    except OSError:
        return ""
    key = (path, stat.st_size, stat.st_mtime_ns)
    if key in _WEIGHT_KINDS:
        return _WEIGHT_KINDS[key]

    kind = ""
    lower = path.lower()
    try:
        if lower.endswith(".gguf"):
            import gguf

            field = gguf.GGUFReader(path).get_field("general.architecture")
            if field is not None and field.contents() == "kandinsky-imagesr":
                kind = "gguf"
        elif lower.endswith(".safetensors"):
            from safetensors import safe_open

            with safe_open(path, framework="pt", device="cpu") as handle:
                names = set(handle.keys())
                metadata = handle.metadata() or {}
            if all(name in names for name in _IMAGE_SR_TENSORS) and _official_layout(metadata):
                # A full-precision copy of the folder's transformer is redundant, not an override.
                if any(name.endswith(".comfy_quant") for name in names):
                    kind = "convrot"
    except Exception:
        kind = ""
    _WEIGHT_KINDS[key] = kind
    return kind


def _weights_roots() -> list[str]:
    """Every registered root of the weight folders, without duplicates."""
    roots: list[str] = []
    for folder in WEIGHT_FOLDERS:
        try:
            paths = folder_paths.get_folder_paths(folder)
        except KeyError:
            continue
        for path in paths:
            if path not in roots:
                roots.append(path)
    return roots


def _walk_gguf_files(root: str) -> list[str]:
    """GGUF files under a weights root, relative to it.

    ComfyUI's own file list only knows ``supported_pt_extensions`` (no ``.gguf`` here), so
    GGUF transformers have to be found by walking the folder.
    """
    found: list[str] = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [name for name in dirnames if not name.startswith(".")]
        for filename in filenames:
            if filename.lower().endswith(".gguf"):
                found.append(os.path.relpath(os.path.join(dirpath, filename), root))
    return found


def _weight_files() -> list[str]:
    """Quantized ImageSR transformers in models/diffusion_models (and the legacy unet folder)."""
    found: list[str] = []
    for folder in WEIGHT_FOLDERS:
        try:
            names = folder_paths.get_filename_list(folder)
        except KeyError:
            names = []
        for name in names:
            if not name.lower().endswith(".safetensors") or name in found:
                continue
            path = folder_paths.get_full_path(folder, name)
            if path and _classify_weights(path):
                found.append(name)
    for root in _weights_roots():
        for name in _walk_gguf_files(root):
            if name in found:
                continue
            if _classify_weights(os.path.join(root, name)):
                found.append(name)
    return sorted(found)


def _resolve_folder(name: str) -> str | None:
    """Resolve a relative model folder name under any registered Diffusers root."""
    if not name or os.path.isabs(name) or ".." in name.replace("\\", "/").split("/"):
        return None
    for root in folder_paths.get_folder_paths("diffusers"):
        candidate = os.path.normpath(os.path.join(root, name))
        if os.path.isfile(os.path.join(candidate, "model_index.json")):
            return candidate
    return None


def _resolve_model(model_folder: str) -> str:
    """Resolve a local model folder path. Never falls back to a Hugging Face download."""
    model_folder = (model_folder or "").strip()
    if not model_folder:
        raise FileNotFoundError(
            "No Kandinsky ImageSR model folder selected. Put a Diffusers model folder containing "
            f"model_index.json in {_searched_roots()}."
        )
    folder = _resolve_folder(model_folder)
    if folder:
        return folder
    if os.path.isdir(model_folder) and os.path.isfile(
        os.path.join(model_folder, "model_index.json")
    ):
        return model_folder
    raise FileNotFoundError(
        f"Kandinsky ImageSR model folder '{model_folder}' was not found in {_searched_roots()}."
    )


def _resolve_weights(weights: str) -> str:
    """Resolve a quantized transformer file from the registered weight folders."""
    weights = (weights or "").strip()
    if not weights:
        return ""
    if os.path.isabs(weights):
        if os.path.isfile(weights):
            return weights
    elif ".." not in weights.replace("\\", "/").split("/"):
        for root in _weights_roots():
            candidate = os.path.normpath(os.path.join(root, weights))
            if os.path.isfile(candidate):
                return candidate
    raise ValueError(
        f"Kandinsky ImageSR: transformer weights '{weights}' were not found in "
        f"{' or '.join(WEIGHT_FOLDERS)}."
    )


def _sanitize_label(name: str) -> str:
    cleaned = "".join("_" if ch in UNSAFE_FILENAME_CHARS or ord(ch) < 32 else ch for ch in name)
    return cleaned.strip(" .") or "KandinskyImageSR"


def _model_label(model_folder: str) -> str:
    """Filename-safe display name for a resolved model folder path (or a bare name)."""
    if os.path.isdir(model_folder):
        name = os.path.basename(os.path.normpath(model_folder))
    else:
        name = model_folder.rstrip("/").rsplit("/", 1)[-1]
    return _sanitize_label(name)


def _weights_label(weights: str) -> str:
    """Filename-safe name of the quantized transformer actually loaded, without its extension."""
    name = os.path.splitext(os.path.basename(os.path.normpath(weights)))[0]
    return _sanitize_label(name)


def _pipeline_module():
    try:
        import diffusers
        import transformers
        from packaging.version import Version
    except Exception as exc:  # pragma: no cover - ComfyUI always ships these
        raise RuntimeError(
            "Kandinsky ImageSR needs diffusers and transformers in ComfyUI's Python environment."
        ) from exc
    if Version(diffusers.__version__) < Version("0.41.0"):
        raise RuntimeError(
            f"Kandinsky ImageSR requires Diffusers 0.41.0 or newer (found {diffusers.__version__}). "
            "Update Diffusers in ComfyUI's Python environment, then restart ComfyUI."
        )
    if Version(transformers.__version__) < Version("5.20"):
        raise RuntimeError(
            f"Kandinsky ImageSR requires Transformers 5.20 or newer (found {transformers.__version__}). "
            "Update Transformers in ComfyUI's Python environment, then restart ComfyUI."
        )
    from . import kandinsky_sr

    return kandinsky_sr


def _build(
    model_folder: str,
    weights: str,
    attention: str,
    compile_flags: tuple[bool, bool, bool],
) -> LoadedImageSR:
    kandinsky_sr = _pipeline_module()
    from diffusers.models.attention_dispatch import attention_backend

    from .kandinsky_sr.attention import AttentionBackend, configure_attention

    device = comfy.model_management.get_torch_device()
    if device.type != "cuda":
        raise ValueError("Kandinsky ImageSR requires a CUDA device with bfloat16 support.")
    if not torch.cuda.is_bf16_supported(including_emulation=False):
        raise ValueError(f"Kandinsky ImageSR requires native bfloat16 on {torch.cuda.get_device_name(device)}.")

    if weights:
        from .kandinsky_sr.quantization import load_quantized_pipeline

        if os.path.isdir(weights):
            comfy.model_management.free_memory(12 << 30, device)
            pipe = load_quantized_pipeline(model_folder, weights, device)
        else:
            pipe = load_quantized_pipeline(model_folder, weights, "cpu")
    else:
        pipe = kandinsky_sr.KandinskyImageSRPipeline.from_pretrained(
            model_folder, dtype=torch.bfloat16, local_files_only=True
        )

    # Diffusers also sets a process-wide default. Restore it for other ComfyUI models.
    with attention_backend():
        configure_attention(pipe.transformer, AttentionBackend(attention), device)

    compile_vae_decoder, compile_vae_encoder, compile_dit = compile_flags
    if compile_vae_decoder:
        pipe.compile_vae_decoder()
    if compile_vae_encoder:
        pipe.compile_vae_encoder()
    if compile_dit:
        pipe.compile_transformer_blocks()

    module = torch.nn.ModuleDict({"transformer": pipe.transformer, "vae": pipe.vae})
    patcher = comfy.model_patcher.ModelPatcher(
        module, load_device=device, offload_device=torch.device("cpu")
    )
    return LoadedImageSR(
        pipeline=pipe,
        patcher=patcher,
        model_name=_weights_label(weights) if weights else _model_label(model_folder),
        upscale_factors=tuple(int(value) for value in pipe.upscale_factors),
        scale_factor=tuple(float(value) for value in pipe.config.get("scale_factor", (1.0, 1.0, 1.0))),
    )


def _get_loaded(
    model_folder: str,
    weights: str,
    attention: str,
    compile_flags: tuple[bool, bool, bool],
) -> LoadedImageSR:
    device = comfy.model_management.get_torch_device()
    key = (model_folder, weights, attention, compile_flags, str(device))
    entry = _CACHE.get(key)
    if entry is not None:
        return entry

    if _CACHE:
        _CACHE.clear()
        comfy.model_management.free_memory(1 << 30, device)

    entry = _build(model_folder, weights, attention, compile_flags)
    while len(_CACHE) >= _CACHE_MAX:
        _CACHE.pop(next(iter(_CACHE)))
    _CACHE[key] = entry
    return entry


class AUNKandinskyImageSR:
    DESCRIPTION = (
        "Load a Kandinsky ImageSR 2.0 model folder and upscale an image in one node. The model "
        "folder must already exist in models/diffusers (the node never downloads models) and "
        "supplies the VAE plus pipeline settings. Turn on Quantized to swap the folder's BF16 "
        "transformer for a GGUF or INT8/W4A8 ConvRot file from models/diffusion_models, and turn "
        "on Advanced to reveal the torch.compile switches (hiding them keeps their settings). The "
        "loaded pipeline is cached, so extra images with the same settings do not reload or "
        "recompile the model. Returns the upscaled image plus model name and label strings for "
        "filenaming, and sets an OBVPM bundle constant when 'set' is filled in."
    )

    @classmethod
    def INPUT_TYPES(cls):
        models = _model_options()
        return {
            "required": {
                "image": ("IMAGE", {"tooltip": "Image or image batch to upscale."}),
                "model_folder": (
                    models,
                    {
                        "default": models[0],
                        "tooltip": "Kandinsky ImageSR model folder from models/diffusers. Supplies the "
                        "VAE and pipeline settings (scales, creativity table, tile size). The folder "
                        "must already be downloaded; this node never downloads models.",
                    },
                ),
                "quantized": (
                    "BOOLEAN",
                    {
                        "default": False,
                        "label_on": "Quantized 🟢",
                        "label_off": "BF16 🔴",
                        "tooltip": "Off uses the model folder's own BF16 transformer. On reveals the "
                        "quantized transformer override (GGUF, INT8/W4A8 ConvRot or FP8).",
                    },
                ),
                "scale": (
                    ["x1", "x2", "x4"],
                    {"default": "x4", "tooltip": "Output scale. x1 enhances at the original resolution."},
                ),
                "creativity": (
                    "INT",
                    {
                        "default": 4,
                        "min": 0,
                        "max": 8,
                        "step": 1,
                        "tooltip": "Calibrated detail level. 4 is the default strength for each scale.",
                    },
                ),
                "attention": (
                    list(ATTENTION_OPTIONS),
                    {
                        "default": "native",
                        "tooltip": "Attention kernel. 'native' is PyTorch SDPA; 'auto' uses "
                        "FlashAttention-2 when it is installed; 'flash' and 'flash3' force it "
                        "('flash3' needs a Hopper GPU); 'sage' uses SageAttention and needs the "
                        "sageattention package (2.1.1 or newer).",
                    },
                ),
                "advanced": (
                    "BOOLEAN",
                    {
                        "default": False,
                        "label_on": "Advanced 🟢",
                        "label_off": "Simple 🔴",
                        "tooltip": "Show the torch.compile switches. Hiding them does not "
                        "change the current compile settings.",
                    },
                ),
                "compile_vae_decoder": (
                    "BOOLEAN",
                    {"default": False, "label_on": "On", "label_off": "Off", "tooltip": "Compile the VAE decoder on the first run. Hidden while Advanced is off but still applied."},
                ),
                "compile_vae_encoder": (
                    "BOOLEAN",
                    {"default": False, "label_on": "On", "label_off": "Off", "tooltip": "Compile the VAE encoder on the first run. Hidden while Advanced is off but still applied."},
                ),
                "compile_dit": (
                    "BOOLEAN",
                    {"default": False, "label_on": "On", "label_off": "Off", "tooltip": "Compile the repeated transformer blocks. Hidden while Advanced is off but still applied."},
                ),
                "label_prefix": (
                    "STRING",
                    {
                        "default": "ImageSR",
                        "multiline": False,
                        "tooltip": "Prefix for the 'label' output used in filenames.",
                    },
                ),
            },
            "optional": {
                "imagesr_model": (
                    MODEL_TYPE,
                    {
                        "forceInput": True,
                        "tooltip": "Optional pre-loaded ImageSR model. When connected the node skips "
                        "loading and uses this model instead.",
                    },
                ),
                "transformer_override": (
                    [""] + _weight_files(),
                    {
                        "default": "",
                        "tooltip": "Quantized ImageSR transformer from models/diffusion_models (GGUF or "
                        "INT8/W4A8 ConvRot). Only files carrying the official transformer layout are "
                        "listed. Ignored unless Quantized is on; empty uses the folder's BF16 transformer.",
                    },
                ),
                "set": (
                    "STRING",
                    {
                        "default": "",
                        "tooltip": "Constant name. When non-empty, this node sets an OBVPM bundle "
                        "constant readable by an OBVPM Unbundle (get) or KJ Get.",
                    },
                ),
            },
        }

    RETURN_TYPES = ("IMAGE", "STRING", "STRING", BUNDLE)
    RETURN_NAMES = ("image", "model_name", "label", "bundle")
    FUNCTION = "upscale"
    CATEGORY = "AUN Nodes/Kandinsky"

    @classmethod
    @torch.inference_mode(False)
    @torch.no_grad()
    def upscale(
        cls,
        image: torch.Tensor,
        model_folder: str,
        quantized: bool,
        scale: str,
        creativity: int,
        attention: str,
        advanced: bool,
        compile_vae_decoder: bool,
        label_prefix: str = "ImageSR",
        imagesr_model: LoadedImageSR | None = None,
        transformer_override: str = "",
        compile_vae_encoder: bool = False,
        compile_dit: bool = False,
        set: str = "",
    ):
        factor = {"x1": 1, "x2": 2, "x4": 4}[scale]
        weights = transformer_override.strip() if quantized else ""
        if imagesr_model is None:
            resolved_model = _resolve_model(model_folder)
            resolved_weights = _resolve_weights(weights)
            entry = _get_loaded(
                resolved_model,
                resolved_weights,
                attention,
                (bool(compile_vae_decoder), bool(compile_vae_encoder), bool(compile_dit)),
            )
        else:
            entry = imagesr_model

        # Also accept a model loaded by the upstream pack, which only exposes pipeline/patcher.
        pipeline = getattr(entry, "pipeline", None)
        if pipeline is None:
            raise ValueError("Kandinsky ImageSR: the imagesr_model input did not provide a pipeline.")
        upscale_factors = tuple(getattr(entry, "upscale_factors", ()) or pipeline.upscale_factors)
        model_name = getattr(entry, "model_name", "") or _model_label(model_folder)
        scale_factor = tuple(
            getattr(entry, "scale_factor", ()) or pipeline.config.get("scale_factor", (1.0, 1.0, 1.0))
        )

        if factor not in upscale_factors:
            supported = ", ".join(f"x{value}" for value in upscale_factors)
            raise ValueError(f"Kandinsky ImageSR: this model folder supports {supported}, not {scale}.")

        _, height, width, _ = image.shape
        output_pixels = height * width * factor**2
        # Reserve room for the tile activations and full-resolution blend buffers.
        memory_required = (4 << 30) + 32 * output_pixels
        comfy.model_management.load_models_gpu(
            [entry.patcher], memory_required=memory_required, force_full_load=True
        )

        progress = ProgressBar(len(image))
        results = []
        for item in image.unbind(0):
            comfy.model_management.throw_exception_if_processing_interrupted()
            result = pipeline(
                item.movedim(-1, 0),
                upscale_factor=factor,
                creativity=creativity,
                output_type="pt",
            )
            results.append(result.images.movedim(1, -1))
            progress.update(1)
        output = results[0] if len(results) == 1 else torch.cat(results, dim=0)
        output = output.to(comfy.model_management.intermediate_device())

        creativity_text = str(int(creativity))
        label = " ".join(
            part for part in (str(label_prefix or "").strip(), scale, f"c{creativity_text}") if part
        )
        packed = pack(
            {
                "image": output,
                "model_name": model_name,
                "label": label,
                "attention": attention,
                "transformer_override": weights,
                "factor": factor,
                "upscale_factors": upscale_factors,
                "scale_factor": scale_factor,
            }
        )
        return (output, model_name, label, packed)
