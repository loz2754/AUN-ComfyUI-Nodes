# Vendored from kandinsky-image-sr (MIT): https://github.com/kandinskylab/kandinsky-image-sr
# Copyright (c) Kandinsky Lab. See LICENSE in this directory.
# Local changes: package renamed to `kandinsky_sr`, imports made relative, and the
# published `kandinsky_image_sr` module name aliased so downloaded bundles still load.

"""Kandinsky ImageSR 2.0 Diffusers pipeline (vendored into AUN)."""

import sys

from diffusers import ModelMixin
from diffusers.pipelines.pipeline_loading_utils import LOADABLE_CLASSES

from .baked_transformer import KandinskyImageSRBakedTransformer3DModel
from .pipeline import KandinskyImageSROutput, KandinskyImageSRPipeline

# model_index.json names this package as the transformer's library. Diffusers imports that
# name and checks LOADABLE_CLASSES before loading any component, so alias the published name
# here instead of rewriting every downloaded bundle.
sys.modules.setdefault("kandinsky_image_sr", sys.modules[__name__])
LOADABLE_CLASSES.setdefault("kandinsky_image_sr", {"ModelMixin": ["save_pretrained", "from_pretrained"]})

__all__ = [
    "KandinskyImageSRBakedTransformer3DModel",
    "KandinskyImageSROutput",
    "KandinskyImageSRPipeline",
    "ModelMixin",
]
# Version of the vendored upstream pipeline, not of the AUN node pack.
__version__ = "1.1.2"
