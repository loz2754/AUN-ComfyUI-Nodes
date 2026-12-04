import re

from .aun_bundle_shared import BUNDLE


class AUNMatchReplace:
    MAX_ITEMS = 10

    @classmethod
    def INPUT_TYPES(cls):
        inputs = {
            "required": {
                "prompt": ("STRING", {
                    "multiline": True,
                    "default": "",
                    "tooltip": "Text to rewrite. Type a prompt here or connect one; every matching find token is replaced.",
                }),
                "items": ("INT", {
                    "default": 1,
                    "min": 1,
                    "max": cls.MAX_ITEMS,
                    "step": 1,
                    "tooltip": "How many item slots are active (1-10). Slot N uses referenceN, findN, namesN and valueN. Connecting a reference to the last slot adds the next one automatically.",
                }),
                "case_sensitive": ("BOOLEAN", {
                    "default": False,
                    "tooltip": "Match names and find tokens case-sensitively.",
                }),
                "default_value": ("STRING", {
                    "default": "English",
                    "tooltip": "Value used for a find token when none of the items using that token matches. Applied once per token.",
                }),
            },
            "optional": {},
        }
        for i in range(1, cls.MAX_ITEMS + 1):
            inputs["optional"]["reference%d" % i] = ("STRING", {
                "forceInput": True,
                "tooltip": "Reference text for item %d (for example a loader's cleaned_filename). Leave unconnected to skip this item." % i,
            })
            inputs["optional"]["find%d" % i] = ("STRING", {
                "default": "",
                "tooltip": "Token to replace for item %d. This is a plain text token; type the same token in the prompt, for example accent%d. Items that share a token are resolved together: the first item with a name match wins." % (i, i),
            })
            inputs["optional"]["names%d" % i] = ("STRING", {
                "default": "",
                "tooltip": "Comma-separated names for item %d. Any whole-word match uses value%d." % (i, i),
            })
            inputs["optional"]["value%d" % i] = ("STRING", {
                "default": "",
                "tooltip": "Replacement for item %d when a name matches, for example British. Items that share a find token use the first matching item's value." % i,
            })
        inputs["optional"]["set"] = ("STRING", {
            "default": "",
            "tooltip": "Constant name. When non-empty, this node sets an OBVPM bundle constant readable by an OBVPM Unbundle (get) or KJ Get.",
        })
        return inputs

    RETURN_TYPES = ("STRING", BUNDLE)
    RETURN_NAMES = ("prompt", "bundle")
    FUNCTION = "match_replace"
    CATEGORY = "AUN Nodes/Prompts"
    DESCRIPTION = (
        "Rewrite a prompt by matching each item's reference against its own list of names, "
        "then replacing that item's find token with its value. Item 1 can replace accent1 while "
        "item 2 replaces accent2. Items that share the same find token are resolved together: the "
        "first item (top to bottom) whose names match wins, and default_value is used once for the "
        "token only when no item in that group matches. Names are matched whole-word after "
        "normalising case and punctuation, so Dani matches Dani_01 but not Daniel. Leave a "
        "reference or find token empty to skip that item."
    )

    @staticmethod
    def _normalise(text, case_sensitive):
        text = re.sub(r"[\W_]+", " ", str(text or ""), flags=re.UNICODE)
        text = re.sub(r"\s+", " ", text).strip()
        return text if case_sensitive else text.lower()

    @staticmethod
    def _split_names(raw):
        return [part.strip() for part in re.split(r"[,;\n]+", str(raw or "")) if part.strip()]

    @classmethod
    def _first_match(cls, reference, names, case_sensitive):
        ref = cls._normalise(reference, case_sensitive)
        if not ref:
            return ""
        haystack = " %s " % ref
        for name in names:
            needle = cls._normalise(name, case_sensitive)
            if needle and (" %s " % needle) in haystack:
                return name
        return ""

    @staticmethod
    def _replace_token(text, token, value, case_sensitive):
        if not token:
            return text
        pattern = r"(?<!\w)%s(?!\w)" % re.escape(token)
        flags = 0 if case_sensitive else re.IGNORECASE
        return re.sub(pattern, lambda _match: value, text, flags=flags)

    def match_replace(self, prompt, items, case_sensitive=False, default_value="English", set="", **kwargs):
        text = str(prompt or "")
        try:
            count = max(1, min(self.MAX_ITEMS, int(items or 1)))
        except (TypeError, ValueError):
            count = 1

        case = bool(case_sensitive)
        fallback = str(default_value or "")

        records = []
        for i in range(1, self.MAX_ITEMS + 1):
            reference = kwargs.get("reference%d" % i, "")
            if isinstance(reference, (list, tuple)):
                reference = next(
                    (str(item) for item in reference if str(item or "").strip()),
                    "",
                )
            reference = str(reference or "").strip()
            token = str(kwargs.get("find%d" % i, "") or "").strip()
            names = self._split_names(kwargs.get("names%d" % i, ""))
            value = str(kwargs.get("value%d" % i, "") or "")

            active = i <= count
            matched_name = ""
            if active and reference and token:
                matched_name = self._first_match(reference, names, case)

            records.append({
                "index": i,
                "active": active,
                "reference": reference,
                "token": token,
                "key": token if case else token.lower(),
                "value": value,
                "matched_name": matched_name,
                "resolved": "",
            })

        # Items sharing a find token form one group. The first item with a name
        # match wins; default_value applies once, only if nothing in the group
        # matches. A group whose items all have an empty reference is skipped.
        groups = {}
        for record in records:
            if not record["active"] or not record["token"]:
                continue
            groups.setdefault(record["key"], []).append(record)

        for group in groups.values():
            if not any(record["reference"] for record in group):
                continue
            winner = next(
                (record for record in group if record["matched_name"]), None
            )
            used = winner["value"] if winner else fallback
            text = self._replace_token(text, group[0]["token"], used, case)
            for record in group:
                record["resolved"] = used

        bundle = {}
        for record in records:
            bundle["value%d" % record["index"]] = record["resolved"]
            bundle["matched_name%d" % record["index"]] = record["matched_name"]

        return (text, bundle)


NODE_CLASS_MAPPINGS = {"AUNMatchReplace": AUNMatchReplace}
NODE_DISPLAY_NAME_MAPPINGS = {"AUNMatchReplace": "AUN Match Replace"}
