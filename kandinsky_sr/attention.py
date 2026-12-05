# Vendored from kandinsky-image-sr (MIT): https://github.com/kandinskylab/kandinsky-image-sr
# Copyright (c) Kandinsky Lab. See LICENSE in this directory.
# Local changes: package renamed to `kandinsky_sr`, imports made relative, and a
# SageAttention backend added (upstream ships native/auto/flash/flash3 only).

"""Attention backend selection with a FlashAttention-2 fallback to PyTorch SDPA."""

from __future__ import annotations

from enum import Enum
from typing import Protocol

import torch

# Diffusers' own minimum for its `sage` backend.
REQUIRED_SAGE_VERSION = "2.1.1"


class AttentionBackend(str, Enum):
    """Attention backends the pipeline can run on.

    `AUTO` uses FlashAttention-2 when the `flash-attn` package is usable on a CUDA device
    and PyTorch SDPA otherwise. `SAGE` uses the installed `sageattention` package through
    Diffusers' own backend.
    """

    AUTO = "auto"
    FLASH = "flash"
    FLASH3 = "flash3"
    NATIVE = "native"
    SAGE = "sage"


class AttentionConfigurable(Protocol):
    """Any Diffusers model exposing `set_attention_backend`."""

    def set_attention_backend(self, backend: str) -> None: ...


def configure_attention(
    transformer: AttentionConfigurable, backend: AttentionBackend, device: torch.device
) -> AttentionBackend:
    """Switch the transformer to an attention backend.

    Args:
        transformer: Model whose attention backend is switched, e.g. `pipe.transformer`.
        backend: Requested backend. `AUTO` falls back to `NATIVE` when FlashAttention-2 is unavailable.
        device: Device the transformer runs on. FlashAttention backends need CUDA.

    Returns:
        The backend actually in use.

    Raises:
        ValueError: If a FlashAttention or SageAttention backend is requested on a non-CUDA device.
        RuntimeError: If Diffusers cannot load the requested backend, or SageAttention is missing
            or older than the version Diffusers requires.
    """
    if backend is AttentionBackend.FLASH and device.type != "cuda":
        raise ValueError(f"FlashAttention-2 requires a CUDA device, got {device}")
    if backend is AttentionBackend.FLASH3:
        if device.type != "cuda":
            raise ValueError(f"FlashAttention-3 requires a CUDA device, got {device}")
        transformer.set_attention_backend("_flash_3_hub")
        return backend
    if backend is AttentionBackend.SAGE:
        if device.type != "cuda":
            raise ValueError(f"SageAttention requires a CUDA device, got {device}")
        _require_sageattention()
        transformer.set_attention_backend(AttentionBackend.SAGE.value)
        return backend
    if backend is AttentionBackend.AUTO:
        return try_flash_or_native(transformer, device)
    transformer.set_attention_backend(backend.value)
    return backend


def _require_sageattention() -> None:
    """Fail with an actionable message when Diffusers cannot use SageAttention."""
    try:
        from diffusers.utils import is_sageattention_available, is_sageattention_version
    except ImportError as error:  # pragma: no cover - Diffusers 0.41+ always has these
        raise RuntimeError("Update Diffusers to use SageAttention.") from error
    if is_sageattention_available() and is_sageattention_version(">=", REQUIRED_SAGE_VERSION):
        return
    raise RuntimeError(
        "SageAttention needs the 'sageattention' package, version "
        f"{REQUIRED_SAGE_VERSION} or newer, in ComfyUI's Python environment "
        f"(pip install sageattention>={REQUIRED_SAGE_VERSION}). Pick another attention backend "
        "or install it, then restart ComfyUI."
    )


def try_flash_or_native(transformer: AttentionConfigurable, device: torch.device) -> AttentionBackend:
    """Use FlashAttention-2 when it is usable on `device`, PyTorch SDPA otherwise."""
    if device.type == "cuda":
        try:
            transformer.set_attention_backend(AttentionBackend.FLASH.value)
        except RuntimeError:
            pass
        else:
            return AttentionBackend.FLASH
    transformer.set_attention_backend(AttentionBackend.NATIVE.value)
    return AttentionBackend.NATIVE
