# Bundle Set Nodes and Split Bundle

> **Credit:** the bundle format, the `set`-name constant and the `obvpm*` compatibility hooks are the design of **OBVPM** ([comfyui-obvpm](https://github.com/chanon/comfyui-obvpm)) by **chanon**. AUN's bundle setters, Merge Bundles, Split Bundle and Wireless Bundle build directly on that work — thank you.

Track of AUN nodes adapted to act as bundle setters (a `set` STRING input + a `bundle` `OBVPM_BUNDLE` output), and of the `Split Bundle` reader that turns a bundle back into fields. A bundle is a plain dict, so the wire type string is kept as an opaque compatibility token: AUN neither imports nor needs another node pack to produce or read one.

## Reading bundles

`AUNSplitBundle` ("Split Bundle") has one output pin per field:

- **wired**: a bundle output goes into its `bundle` input;
- **by name**: `get` on + `constant` set to another node's `set` name, resolved at prompt build across subgraphs with no wire. The `constant` picker is a drop-down (and is hidden while `get` is off);
- **pin order**: the **Fields…** button opens a dialog that lists the output pins for drag-to-reorder. The order is stored as field names in `properties.aun_split_order`; fields the saved order does not mention keep the bundle's own order after the ordered ones. **Reset order** restores the bundle's own order in the dialog (the bundle resolves its fields; the saved order only rearranges them). Reordering snapshots each field's wires before renaming the pins and re-homes them with `node.connect()`, so a wire follows its field to the new pin (a link with no target node, such as a subgraph output, has its origin slot retargeted directly).
- **hidden fields**: a tick box per row hides that field's output pin; the hidden names are stored in `properties.aun_split_hidden`. **Select all** clears them and **Select none** hides every field that has no connection. A connected pin cannot be hidden, and hiding removes pins only after the remaining wires have been re-homed.
- **field getter**: each field row in a Wireless Bundle's **Sources…** dialog has a **Get** button. It adds a Split Bundle beside the packer with `get` on, the constant filled, and every other field hidden — a one-pin reader for that field. It is disabled until the packer has a `set` name.
- **title**: while `get` is on with a name the title follows it (`Get <name>`). Double-clicking the title and typing another name makes it the node's own title — `customTitle()` only treats the default name and the exact `Get <current constant>` title as generated, so any other hand-typed title counts as the user's. Loading a workflow never re-derives the title (like KJ's Get nodes); it only notes an exact generated title in `properties.aun_split_generated_title`. The typed title is kept in `properties.aun_split_manual_title` (title-accessor watcher plus serialize-time save), so it survives constant changes and turning `get` off. Right-click → **Reset title** clears both and returns to the generated title.
- **bypass and mute**: bypassed Split Bundle readers are put back in the prompt for that build, along with the packers they read, the way a bypassed Set still feeds its Get. A bundle chain through a bypassed group therefore keeps carrying its values, with each bypassed neighbour resolved by the frontend as usual. A **muted** node stays out, fields keep their pins and pack `None`. Ordinary setters (loaders, samplers, Save nodes) are never revived while bypassed: running them can load models or write files.

Field names come from `aunBundleNames`; older AUN nodes still expose `obvpmBundleNames`, which is read as a fallback. OBVPM's Unbundle and KJ Get are optional readers if that pack is installed, not requirements.

Right-clicking a setter node (AUN, OBVPM's Bundle/Value Presets, or a KJ Set) offers **Add Split Bundle (get)**: `AUN_split_bundle.js` patches `getExtraMenuOptions` on any node definition whose inputs declare a `set` STRING (plus KJ's `SetNode`), then adds a Split Bundle to the right of the setter with `get` on and the constant filled. The item is disabled when `setNameOf()` returns nothing, so a setter with an empty name cannot create a dangling getter.

## Packing bundles

`AUNWirelessBundle` ("Wireless Bundle") builds a bundle from named values:

- **wireless**: **Sources…** lists every node output in the node's own graph, grouped by node. Each group folds with its arrow, and **Collapse all** / **Expand all** fold every group the filter is showing (the folded set is remembered on the packer). Each group has **Add all**, a **+** adds one output on the spot, and outputs can be ticked and added together with **Add selected**; the filter narrows the list, and **Select all shown** ticks everything it is showing. Outputs already in the bundle and nodes the bundle already feeds (a loop) are marked and cannot be added. A picked output is injected as an ordinary `in_N` link when the prompt is built, so no wire is drawn. The prompt pass uses the executing node's id prefix, so a node inside a subgraph works; sources are limited to that graph (an output inside a child subgraph is reachable only through its instance node).
- **right-click**: any node with outputs offers **AUN: add outputs to Wireless Bundle** — every output of that node is added in one go. With more than one packer in the graph, one menu item is offered per packer (named by its `set` constant), and the result is reported as a toast.
- **naming**: a new field takes the output's own name when it is free, otherwise it is qualified by the source node (`KSampler.image`), so two nodes that both output `image` stay distinguishable. Existing names are never rewritten.
- **field list**: the Fields section has its own filter plus **All on**, **All off**, **Remove off** and **Remove missing** (fields whose source no longer resolves). A renamed field that clashes with another is outlined in red.
- **capacity**: a bundle holds up to 64 fields, and Split Bundle reads up to 64.
- **wired**: ordinary `in_N` sockets. Both kinds share one slot pool: wired fields occupy the low slots (kept contiguous, one spare socket), wireless fields take the top slots; `names` and `plan` (hidden widgets) tell the server which slot feeds each name and which fields are switched off (`null` → `None`).
- **stored model**: `properties.aun_bundle_fields` — one row per field (`kind`, `name`, `enabled`, and for wireless the source id/title/output). Wired rows carry the socket, so reordering rows changes only the bundle order, not which wire feeds a field.
- **source resolution**: node id first, then a unique title match, then output name → index. A missing or muted source keeps the field and packs `None`; a bypassed source is followed through its matching-type input, the same way ComfyUI passes a normal wire through a bypassed node, and only a dead-ended chain packs `None`.
- **loops**: a wireless field is an implied dependency, so picking a node the bundle already feeds would make the prompt depend on itself. The Sources dialog refuses it (directly, or through a Split Bundle/Unbundle reading the bundle's `set` name) with the node named; the prompt pass also runs a cycle check after injecting every wireless link and raises a `ConstantRefusal` naming the field and source, instead of ComfyUI's bare circular-dependency error. Disabled fields are exempt.
- **hooks**: `aunBundleNames` / `obvpmBundleNames`, `aunConstantWidget` / `obvpmConstantWidget` and the matching output getters, so Split Bundle and OBVPM readers treat it like any other setter. The `set` name drives the `Set <name>` title through the shared `applyGeneratedTitle`.

Wireless sources become real upstream dependencies and always execute — this node trades laziness for no wires; a wired bundle is still the tool for carrying values along an unchosen branch.

## Tracing

`AUN_merge_bundles.js` owns the shared bundle tracer (selection outlines, pin hover, Alt-click, **Bundle sources…**). It is producer-agnostic:

- a **producer** is Merge Bundles or Wireless Bundle. `entriesFor(node)` asks a node with an `aunBundleFieldEntries` hook for `{final, source, input, skipped, disabled, error}` entries in the same shape as Merge's plan; otherwise it uses Merge's `bundlePlan`.
- any other **setter** (the AUN loaders, the other `set` nodes, OBVPM's Value Presets) is a trace source too: it has an `OBVPM_BUNDLE` output and publishes its field names, so every field traces back to the setter itself and is labelled with the constant it sets. Reroutes and KJ Gets are never mistaken for setters.
- a **reader** is OBVPM's Unbundle, `AUNSplitBundle`, or a KJ Get. `producerFor(reader)` follows a wire (through Reroutes), a `get`/`constant` name, or a KJ Set's input to the producer or setter.
- hovering a reader's output pin resolves `field → entriesFor(producer)`; hovering any node's input pin follows the same chain from the consumer side (`traceThroughInput`). Pin hit-testing asks the frontend for `getInputPos` / `getOutputPos`, so widget rows, compact mode and connection-collapsed nodes keep the pins and the pointer in step.
- selecting a producer or reader outlines every source node; selecting a downstream node outlines the sources of the fields its inputs use.
- the Wireless hook reports wireless rows as `input: "no wire"`, disabled rows as `disabled`, muted sources as `skipped`, and unresolved rows with an `error`, so the labels say `· no wire`, `· off`, `· muted`, or the reason.

## Pattern (applied to each setter node)

1. Python: import `BUNDLE` from `.aun_bundle_shared`; add optional `set` STRING input; add `BUNDLE` as last output named `bundle` containing a dict of the node's outputs; accept `set=""` in the function; return the bundle in every return path; update `DESCRIPTION`.
2. JS: create `web/AUN_<node>_obvpm_constant.js` setting `obvpmConstantWidget = "set"`, runtime `obvpmConstantOutput` (finds the `OBVPM_BUNDLE` slot), and `obvpmBundleNames` returning the field-name list. The shared resolver also accepts the AUN-native names (`aunConstantWidget`, `aunConstantOutput`, `aunBundleNames`).
3. `web/AUN_bundle_slot_fix.js`: add the node class to `AUN_INPUT_CLASSES` so OBVPM/KJ slot-0 assumptions are corrected if those readers are present.
4. Update node README + CHANGELOG entry.

## Completed (verified working)

- `AUNImageSingleBatch3` — bundle fields: `image`, `filename`, `cleaned_filename`
- `AUNImageLoadResize` — bundle fields: `image`, `mask`, `filename`, `cleaned_filename`, `width`, `height`
- `AUNImageResize` — bundle fields: `image`, `mask`, `width`, `height`
- `AUNImgLoader` — bundle fields: `image`, `mask`, `filename`, `cleaned_filename`
- `AUNManualAutoImageSwitch` — bundle fields: `filename`, `manual_name`, `name_mode`, `image`
- `AUNKSamplerPlusv3` — bundle fields: `base_image`, `image_upscaled`, `latent_upscaled`, `both_upscaled`, `refined_image`, `latent`, `upscaled_type`
- `AUNPromptCycler` — bundle fields: `prompt`, `prompt_title`, `index`
- `AUNMultiPromptCycler` — bundle fields: `prompt`, `prompt_title`
- `AUNWildcardAddToPrompt` — bundle fields: `prompt`, `populated_text`
- `AUNTextIndexSwitch` — bundle fields: `text`, `label`
- `AUNTextIndexSwitch3` — bundle fields: `text`, `label`, `index`
- `AUNTextIndexSwitch4` — bundle fields: `text`, `label`, `index`
- `AUNTextIndexSwitch5` — bundle fields: `text`, `label`, `index`, `model`, `sampler`, `scheduler`, `cfg`, `steps`, `seed`
- `AUNTextIndexSwitch5Diffusers` — bundle fields: `text`, `label`, `index`, `diffusion_name`, `clip_name`, `vae_name`, `clip_type`, `sampler`, `scheduler`, `cfg`, `steps`, `seed`
- `AUNRandomTextIndexSwitch` — bundle fields: `text`, `label`, `index`
- `AUNRandomTextIndexSwitchV2` — bundle fields: `text`, `label`, `index`, `prefixed_label`
- `AUNAnyIndexSwitch` — bundle fields: `output`, `label`
- `AUNCheckpointLoaderWithClipSkip` — bundle fields: `model`, `clip`, `vae`, `name`, `clip_skip`
- `AUNLoraLoaderModelOnlyFromString` — bundle fields: `model`, `resolved_lora`
- `AUNLoraStackWithTriggers` — bundle fields: `model`, `selected_loras`, `labels`, `trigger_words`, `trigger_prompt`
- `AUNLoraStackWithTriggersModelClip` — bundle fields: `model`, `clip`, `selected_loras`, `labels`, `trigger_words`, `trigger_prompt`
- `AUNLoRAsByPromptIndex` — bundle fields: `model`, `clip`, `selected_loras`, `index`, `trigger_words`, `trigger_prompt`. The `set` widget is kept invisible (zero-size + no canvas draw + DOM hidden) and edited via right-click → "AUN: Set OBVPM constant name…" because its overlay system clips a visible widget.
- `KSamplerInputs` — bundle fields: `sampler`, `scheduler`, `cfg`, `steps`
- `AUNKSamplerPlusV2` / `AUNKSamplerPlusv4` — bundle fields: `base_image`, `image_upscaled`, `latent_upscaled`, `both_upscaled`, `refined_image`, `latent`, `upscaled_type`
- `AUNEmptyLatent` — bundle fields: `latent`, `width`, `height`, `seed`
- `AUNWan22MoE` — bundle fields: `latent`, `image`
- `AUNPathFilename` — bundle fields: `path`, `filename`
- `AUNPathFilenameV2` — bundle fields: `path_filename`, `date_format`
- `AUNPathFilenameVideo` — bundle fields: `path`, `filename`, `path_filename`
- `AUNPathFilenameVideoV2` — bundle fields: `path_filename`, `date_format`
- `AUNPathFilenameVideoResolved` — bundle fields: `path_filename`, `sidecar_text`
- `AUNFilenameResolverPreviewV2` — bundle fields: `path_filename`, `sidecar_text`
- `MainFolderManualName` — bundle fields: `MainFolder`, `Filename`, `name_mode`
- `AUNSaveImage` — bundle fields: `filename`, `sidecar_text`
- `AUNSaveVideo` / `AUNSaveVideoV2` — bundle fields: `images`, `sidecar_text`
- `AUNH3BatchSplit` — bundle fields: `model`, `latent`
- `AUNH3SplitVideoBatch` — bundle fields: `images`, `audio`
- `AUNFloat` — bundle fields: `float`
- `AUNInputsBasicSwitch` — bundle fields: `model`, `clip`, `vae`, `ckpt_name`, `sampler`, `scheduler`, `cfg`, `steps`, `latent`, `width`, `height`, `seed`, `batch_size`, `text`, `label`, `index`
- `AUNSaveImageV2` — bundle fields: `filename`, `sidecar_text` (the `set` widget is hidden in Preview Mode)
- `AUNSplitBundle` — the reader: one output per field, wired or by constant name. No pack required.

## Next candidates (path/filename + image/save done)

- Settings / presets (`AUNKeywordFaceIDSettings`, `AUNKeywordPresetSelector`, `AUNPresetManager`, `AUNApplyPresetToNode`)
- Random LoRA loaders (`AUNRandomLoraModelOnly`, `AUNRandomLoraModelOnlyMulti`)
- Model name helpers (`AUNModelNamePass`, `AUNExtractModelName`, `AUNExtractPowerLoras`, `AUNModelShorten`)
- Prompt/text nodes (high value for bundle passing)
- Latent / inputs-adjacent nodes
- Any multi-output node where get-by-name reduces wiring

## Notes

- Audits pass: `generate_readme_nodes.py`, `audit_node_docs.py --fail-on-missing`, `audit_js_utils.py --fail-on-missing`.
- Restart ComfyUI after changes.