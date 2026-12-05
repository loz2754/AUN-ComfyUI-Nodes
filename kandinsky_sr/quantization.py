# Vendored from kandinsky-image-sr (MIT): https://github.com/kandinskylab/kandinsky-image-sr
# Copyright (c) Kandinsky Lab. See LICENSE in this directory.
# Local changes: package renamed to `kandinsky_sr`, imports made relative, and Hub loads
# forced offline (`local_files_only=True`) so a missing bundle can never download.

"""Load ImageSR transformer weights with the original Diffusers VAE and pipeline config."""

from __future__ import annotations

import json
from pathlib import Path

import torch
from torch import nn

from . import KandinskyImageSRBakedTransformer3DModel, KandinskyImageSRPipeline

GGUF_ARCHITECTURE = "kandinsky-imagesr"
GGUF_CONFIG = f"{GGUF_ARCHITECTURE}.transformer_config"
CONVROT_GROUP_SIZES = (4, 16, 64, 256, 1024)
W4A8_FORMAT = "asym_w4a8_int8"
_CONVROT_TENSORS = {
    "int8_tensorwise": ("weight_scale",),
    W4A8_FORMAT: ("weight_s_rel", "weight_s_channel", "weight_codebook"),
}


def gguf_config(config) -> str:
    return json.dumps({key: value for key, value in config.items() if not key.startswith("_")}, sort_keys=True)


def image_sr_linear_weights(transformer: KandinskyImageSRBakedTransformer3DModel) -> set[str]:
    return {
        f"{name}.weight"
        for name, module in transformer.named_modules()
        if isinstance(module, nn.Linear)
        and name.startswith("visual_transformer_blocks.")
        and not any(part in transformer._keep_in_fp32_modules for part in name.split("."))
    }


def _load_gguf_transformer(model: str, weights: Path, device: torch.device):
    import gguf
    from accelerate import init_empty_weights
    from diffusers.models.model_loading_utils import load_gguf_checkpoint
    from diffusers.quantizers.gguf.utils import GGUFLinear, GGUFParameter

    cls = KandinskyImageSRBakedTransformer3DModel
    config = cls.load_config(model, subfolder="transformer")
    reader = gguf.GGUFReader(weights)
    architecture = reader.get_field("general.architecture")
    stored_config = reader.get_field(GGUF_CONFIG)
    if architecture is None or architecture.contents() != GGUF_ARCHITECTURE:
        raise ValueError(f"{weights} is not a Kandinsky ImageSR GGUF file")
    if stored_config is None or stored_config.contents() != gguf_config(config):
        raise ValueError("GGUF transformer config does not match the base ImageSR model")
    del reader

    # RoPE has non-persistent buffers that must be initialized from the config.
    with init_empty_weights(include_buffers=False):
        transformer = cls.from_config(config)
    expected = transformer.state_dict()
    tensors = load_gguf_checkpoint(str(weights), return_tensors=True)
    if tensors.keys() != expected.keys():
        raise ValueError("GGUF tensor names do not match the ImageSR transformer")

    for name, value in tensors.items():
        if isinstance(value, GGUFParameter):
            owner, _, attr = name.rpartition(".")
            original = transformer.get_submodule(owner)
            if attr != "weight" or not isinstance(original, nn.Linear) or value.quant_shape != expected[name].shape:
                raise ValueError(f"GGUF tensor {name!r} does not match a transformer linear layer")
            parent, _, child = owner.rpartition(".")
            replacement = GGUFLinear(
                original.in_features,
                original.out_features,
                bias=original.bias is not None,
                compute_dtype=torch.bfloat16,
                device="meta",
            )
            replacement.requires_grad_(False)
            replacement.weight = value.to(device)
            transformer.get_submodule(parent).set_submodule(child, replacement)
            tensors[name] = replacement.weight
        else:
            keep_fp32 = any(key in name.split(".") for key in cls._keep_in_fp32_modules)
            dtype = torch.float32 if keep_fp32 else torch.bfloat16
            tensors[name] = value.to(device=device, dtype=dtype)
    transformer.load_state_dict(tensors, strict=True, assign=True)
    return transformer.to(device=device).requires_grad_(False).eval()


class _ConvRotLinear(nn.Linear):
    """Keep the CUDA 12 fallback local to this layer in standalone inference."""

    def forward(self, input: torch.Tensor) -> torch.Tensor:
        from comfy_kitchen import registry

        with registry.use_backend(self.backend):
            return super().forward(input)


def _load_convrot_transformer(model: str, weights: Path, device: torch.device):
    from accelerate import init_empty_weights
    from safetensors import safe_open

    try:
        from comfy_kitchen import registry
        from comfy_kitchen.tensor import QuantizedTensor
    except ImportError as error:
        message = "ImageSR ConvRot requires comfy-kitchen. Install kandinsky-image-sr[convrot]."
        raise ImportError(message) from error

    cls = KandinskyImageSRBakedTransformer3DModel
    config = cls.load_config(model, subfolder="transformer")
    # Keep the nonpersistent RoPE buffers initialized, as with GGUF.
    with init_empty_weights(include_buffers=False):
        transformer = cls.from_config(config)
    expected = transformer.state_dict()
    quantizable = image_sr_linear_weights(transformer)
    cuda_version = torch.version.cuda
    # ComfyUI already disables the CUDA 13 kernels on PyTorch cu12x.
    use_reference = bool(cuda_version and int(cuda_version.split(".")[0]) < 13 and registry.is_available("cuda"))
    tensors = {}
    with safe_open(weights, framework="pt", device="cpu") as state:
        keys = set(state.keys())
        metadata = state.metadata() or {}
        if not any(key.endswith(".comfy_quant") for key in keys):
            raise ValueError(
                f"{Path(weights).name} is a full-precision transformer, not a quantized one. Turn "
                "Quantized off: the model folder already supplies its own transformer."
            )
        stored = metadata.get(GGUF_CONFIG)
        if stored is None and metadata.get("config"):
            try:
                declared = json.loads(metadata["config"])
            except ValueError:
                declared = {}
            heads = declared.get("attention_heads")
            head_dim = sum(int(value) for value in declared.get("axes_dims", (16, 24, 24)))
            if heads is not None and int(heads) * head_dim != int(declared.get("model_dim", 0)):
                raise ValueError(
                    f"{Path(weights).name} is a pruned ImageSR transformer ({heads} attention heads per "
                    "block); this loader builds the official 20-head layout only."
                )
        if stored != gguf_config(config):
            raise ValueError("ConvRot weights must contain the matching ImageSR transformer configuration")
        layers = {}
        extra = set()
        for key in keys:
            if not key.endswith(".comfy_quant"):
                continue
            layer = key.removesuffix(".comfy_quant")
            marker = state.get_tensor(key)
            if marker.dtype != torch.uint8 or marker.ndim != 1 or marker.numel() > 4096:
                raise ValueError(f"Invalid ConvRot metadata for {layer}")
            try:
                quant = json.loads(bytes(marker.tolist()))
            except ValueError as error:
                raise ValueError(f"Invalid ConvRot metadata for {layer}") from error
            if not isinstance(quant, dict) or not isinstance(quant.get("format"), str):
                raise ValueError(f"Invalid ConvRot metadata for {layer}")
            layout = quant["format"]
            if layout not in _CONVROT_TENSORS:
                raise ValueError(f"Unsupported ConvRot format {layout!r} for {layer}")
            layers[f"{layer}.weight"] = quant
            extra.add(key)
            extra.update(f"{layer}.{suffix}" for suffix in _CONVROT_TENSORS[layout])
        if not layers or keys != expected.keys() | extra or not layers.keys() <= quantizable:
            raise ValueError("ConvRot tensor names do not match the ImageSR transformer")

        for name, reference in expected.items():
            value = state.get_tensor(name)
            if name in layers:
                layer = name.removesuffix(".weight")
                quant = layers[name]
                data, layout, params = _read_convrot_weight(state, layer, value, reference.shape, quant, device)
                tensors[name] = nn.Parameter(QuantizedTensor(data, layout, params), requires_grad=False)
                if use_reference and device.type == "cuda":
                    backend = (
                        "triton" if quant["format"] == W4A8_FORMAT and registry.is_available("triton") else "eager"
                    )
                    linear = transformer.get_submodule(layer)
                    replacement = _ConvRotLinear(
                        linear.in_features, linear.out_features, bias=linear.bias is not None, device="meta"
                    )
                    replacement.backend = backend
                    transformer.set_submodule(layer, replacement)
            else:
                if value.shape != reference.shape or not value.is_floating_point():
                    raise ValueError(f"Expected a matching floating-point ImageSR tensor for {name}")
                keep_fp32 = any(key in name.split(".") for key in cls._keep_in_fp32_modules)
                tensors[name] = value.to(device=device, dtype=torch.float32 if keep_fp32 else torch.bfloat16)

    transformer.load_state_dict(tensors, strict=True, assign=True)
    return transformer.to(device=device).requires_grad_(False).eval()


def _read_convrot_weight(state, layer, value, shape, quant, device):
    from comfy_kitchen.tensor import AsymW4A8Int8Layout, TensorWiseINT8Layout

    n, k = shape
    group = quant.get("convrot_groupsize", 256)
    if (
        value.dtype != torch.int8
        or quant.get("convrot") is not True
        or type(group) is not int
        or group not in CONVROT_GROUP_SIZES
        or k % group
    ):
        raise ValueError(f"Invalid ConvRot weight or rotation group for {layer}")

    if quant["format"] == W4A8_FORMAT:
        group_size = quant.get("group_size")
        relative = state.get_tensor(f"{layer}.weight_s_rel")
        channel = state.get_tensor(f"{layer}.weight_s_channel")
        codebook = state.get_tensor(f"{layer}.weight_codebook")
        if (
            value.shape != (n, k // 2)
            or type(group_size) is not int
            or group_size < 4
            or (16 % group_size and group_size % 16)
            or k % 16
            or k % group_size
            or relative.shape != (n, k // group_size)
            or relative.dtype not in (torch.float8_e4m3fn, torch.float32)
            or channel.shape != (n,)
            or channel.dtype != torch.float32
            or codebook.shape != (16,)
            or codebook.dtype != torch.float32
            or not torch.isfinite(relative.float()).all()
            or not ((channel > 0) & torch.isfinite(channel)).all()
            or not torch.isfinite(codebook).all()
        ):
            raise ValueError(f"Invalid W4A8 ConvRot weight or scales for {layer}")
        params = AsymW4A8Int8Layout.Params(
            scale=relative.to(device),
            orig_dtype=torch.bfloat16,
            orig_shape=tuple(shape),
            s_channel=channel.to(device),
            codebook=codebook.to(device),
            group_size=group_size,
            convrot_groupsize=group,
        )
        return value.to(device), "AsymW4A8Int8Layout", params

    scale = state.get_tensor(f"{layer}.weight_scale")
    if (
        value.shape != shape
        or scale.dtype != torch.float32
        or scale.shape not in ((n,), (n, 1))
        or not ((scale > 0) & torch.isfinite(scale)).all()
    ):
        raise ValueError(f"Invalid INT8 ConvRot weight or scales for {layer}")
    params = TensorWiseINT8Layout.Params(
        scale=scale.reshape(-1, 1).to(device),
        orig_dtype=torch.bfloat16,
        orig_shape=tuple(shape),
        convrot=True,
        convrot_groupsize=group,
    )
    return value.to(device), "TensorWiseINT8Layout", params


def load_quantized_pipeline(
    model: str, weights: str | Path, device: str | torch.device = "cuda"
) -> KandinskyImageSRPipeline:
    """Use a local GGUF, ConvRot Safetensors or TorchAO transformer with ImageSR."""
    device = torch.device(device)
    weights = Path(weights)
    if weights.is_file() and weights.suffix.lower() == ".gguf":
        transformer = _load_gguf_transformer(model, weights, device)
    elif weights.is_file() and weights.suffix.lower() == ".safetensors":
        transformer = _load_convrot_transformer(model, weights, device)
    elif weights.is_dir():
        if device.type != "cuda" or torch.cuda.get_device_capability(device) < (8, 9):
            raise ValueError("TorchAO FP8 ImageSR requires an NVIDIA GPU with compute capability 8.9 or newer")
        # Diffusers casts during reload. TorchAO needs the normal Tensor subclass
        # dispatch here, even if the caller wraps a whole workflow in inference mode.
        with torch.inference_mode(False), torch.no_grad():
            transformer = KandinskyImageSRBakedTransformer3DModel.from_pretrained(
                weights, dtype=torch.bfloat16, device_map={"": str(device)}, local_files_only=True
            )
        base_config = transformer.load_config(model, subfolder="transformer")
        actual = {key: transformer.config[key] for key in base_config if not key.startswith("_")}
        if gguf_config(base_config) != gguf_config(actual):
            raise ValueError("Quantized transformer config does not match the base ImageSR model")
    else:
        raise ValueError("weights must point to ImageSR GGUF, ConvRot Safetensors or a TorchAO directory")
    pipeline = KandinskyImageSRPipeline.from_pretrained(
        model, transformer=transformer, dtype=torch.bfloat16, local_files_only=True
    )
    pipeline.vae.to(device)
    return pipeline
