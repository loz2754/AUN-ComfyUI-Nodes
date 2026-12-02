from .aun_bundle_shared import BUNDLE


class AUNFloat:
    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "value": ("FLOAT", {
                    "default": 1.0,
                    "min": -1.0e15,
                    "max": 1.0e15,
                    "step": 0.01,
                    "tooltip": "The float value to output.",
                }),
                "min_value": ("FLOAT", {
                    "default": -1.0e15,
                    "min": -1.0e15,
                    "max": 1.0e15,
                    "step": 0.01,
                    "tooltip": "Lower bound. The output is clamped to this value. Shown only when settings are open.",
                }),
                "max_value": ("FLOAT", {
                    "default": 1.0e15,
                    "min": -1.0e15,
                    "max": 1.0e15,
                    "step": 0.01,
                    "tooltip": "Upper bound. The output is clamped to this value. Shown only when settings are open.",
                }),
                "step": ("FLOAT", {
                    "default": 0.01,
                    "min": 0.000001,
                    "max": 1.0e9,
                    "step": 0.001,
                    "tooltip": "Increment used by the value spinner. Capped to the same number of decimal places as 'decimals'. Shown only when settings are open.",
                }),
                "decimals": ("INT", {
                    "default": 2,
                    "min": 0,
                    "max": 10,
                    "step": 1,
                    "tooltip": "Number of decimal places in the output. Shown only when settings are open.",
                }),
            },
            "optional": {
                "set": ("STRING", {"default": "", "tooltip": "Constant name. When non-empty, this node sets an OBVPM bundle constant readable by an OBVPM Unbundle (get) or KJ Get."}),
            },
        }

    RETURN_TYPES = ("FLOAT", BUNDLE)
    RETURN_NAMES = ("float", "bundle")
    FUNCTION = "out"
    CATEGORY = "AUN Nodes/Utility"
    DESCRIPTION = (
        "A simple float value with optional min/max, step and decimal-place settings. "
        "Only the value is shown by default; click 'Settings' (or right-click -> Show float settings) to reveal them. "
        "The output is clamped to min/max, snapped to step and rounded to the chosen number of decimals. "
        "Set the 'set' widget to a constant name to expose the float as an OBVPM bundle constant."
    )

    def out(self, value, min_value=-1.0e15, max_value=1.0e15, step=0.01, decimals=2, set=""):
        try:
            v = float(value)
        except (TypeError, ValueError):
            v = 0.0
        try:
            lo = float(min_value)
        except (TypeError, ValueError):
            lo = 0.0
        try:
            hi = float(max_value)
        except (TypeError, ValueError):
            hi = lo
        if lo > hi:
            lo, hi = hi, lo
        if v < lo:
            v = lo
        elif v > hi:
            v = hi
        try:
            places = max(0, min(10, int(decimals)))
        except (TypeError, ValueError):
            places = 2
        try:
            st = round(float(step), places)
        except (TypeError, ValueError):
            st = 0.0
        if st <= 0:
            st = 10.0 ** (-places)
        # Snap to the step grid measured from the lower bound.
        v = lo + round((v - lo) / st) * st
        v = max(lo, min(hi, v))
        result = round(v, places)
        bundle = {"float": result}
        return (result, bundle)

NODE_CLASS_MAPPINGS = {"AUNFloat": AUNFloat}
NODE_DISPLAY_NAME_MAPPINGS = {"AUNFloat": "AUN Float"}