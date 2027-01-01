# AUN Custom Nodes Changelog


## [Unreleased]

### Added

### Changed

### Fixed

### Notes

## [2.45.1] - 2027-01-01

### Added

### Changed

- AUN Save Video preview now remembers the user's volume level across runs and reloads.

### Fixed

- AUN LoRA compact strength fields (LoRA Stack With Triggers, LoRA Stack With Triggers Model+Clip, Random LoRA Multi) now accept directly typed negative values.
- Name Crop (`AUNNameCrop`) now has an optional `name` input and returns an empty string when it is not connected.

### Notes
## [2.45.0] - 2026-12-19

### Added

- Save Video V3 (`AUNSaveVideoV3`): new recommended video saver with native `AUDIO` input, trim-to-audio, quality slider mapped to H.264 CRF, output-folder or temp-preview saving, `%token%` filename templates, sidecar export, embedded workflow metadata, OBVPM bundle output and collision naming (`name.ext`, `name 002.ext`, `name 003.ext`). Its user-controlled preview never resizes for the media's aspect ratio, and supports compact Preview Mode (double-click or right-click) with resolution/fps and frame-count pills in a bar above the preview, a `preview_sound` toggle for the default preview mute state, and optional `selected_loras`, `positive_prompt` and `negative_prompt` force-input pins.
- `Restart ComfyUI` command in the top-left Comfy menu (`web/AUN_restart_comfyui.js`), using ComfyUI-Manager's reboot endpoint and automatically reloading once the server is back.

### Changed

- Save Video and Save Video V2 are documented as deprecated in favour of Save Video V3.

### Fixed

- Show Any Multi and Passthrough Any Multi now ignore hidden/blank slot labels from compact and preview modes, so connected output names are still resolved.

### Notes
## [2.44.1] - 2026-12-18

### Added

### Changed

- VHS `Video Combine` outputs with audio now save without the `-audio` and `_00001` filename suffixes: files are named `name.ext`, with `name 002.ext` etc. only on name collisions (wrapper patch in `aun_vhs_audio_suffix.py`; disable with `AUN_VHS_STRIP_AUDIO_SUFFIX=0` / `AUN_VHS_STRIP_COUNTER=0`).

### Fixed

- Manual/Auto Image Switch: the colour picker overlays no longer stay on the canvas when the node is natively collapsed, and are also hidden while the node's workflow tab is inactive.

### Notes

## [2.44.0] - 2026-12-16

### Added
- Preset Manager: new `auto_queue` boolean. When enabled with `manual_preset = Sequential`, a normal Queue click submits `visible_rows × runs_per_row` prompts (multiplied by the queue batch count) so a full cycle is queued in one click. Also added a **Sweep** title-bar button and *AUN: Queue full sweep* menu action that queue one full sweep (`visible_rows × runs_per_row`) explicitly, plus an *AUN: Auto-queue sweep* menu toggle.
- Preset Manager: new `seed_increment` / `seed_widget` inputs. With `seed_increment > 0` in Sequential mode, every prompt of a sweep uses the same seed (read from the target's seed widget on the first sweep) and each new sweep adds `seed_increment`. Works with `auto_queue` and the Sweep button. Set the target's `control_after_generate` to fixed so ComfyUI does not step the seed widget per queued prompt.
- Preset Manager: the graphToPrompt sync now sends the live value of every widget (including hidden `seed_increment`, `runs_per_row`, etc.) so newer frontends cannot drop or stale them from the queued prompt.

### Changed

### Fixed

### Notes
## [2.43.3] - 2026-12-16

### Added

### Changed

### Fixed
- Global Collapse Connections no longer floors a collapsed node at its pre-collapse height: the saved height is only used to restore the node on expand, while a genuinely hand-dragged height is tracked separately as the floor. Multi-output nodes such as `AUNPathFilenameV2` now close their freed output-slot rows instead of showing 1–2 lines of blank space at the bottom.

### Notes
## [2.43.2] - 2026-12-06

### Added

### Changed

### Fixed
- Keyword FaceID Settings and Keyword Preset Selector compact footers no longer stay on the canvas after switching workflow tabs. The footer registry is now keyed by node identity (node ids restart per workflow, so id-keyed entries collided between tabs), and both nodes hide their footer unless its node lives in the graph the canvas is showing.

### Notes
## [2.43.1] - 2026-12-05

### Added

### Changed

### Fixed
- Bookmarks now resolve the active workflow from the canvas graph instead of `app.rootGraph`, which frontend 1.62 can leave pointing at an earlier workflow tab. A bookmark jump can no longer change which workflow is displayed; subgraph navigation is unaffected. Added `window.__AUN_bookmarkHandler` as a load fingerprint for diagnostics.

### Notes
## [2.43.0] - 2026-12-05

### Added

### Changed

### Fixed
- Kandinsky ImageSR: collapsing the node now closes the three extra output-slot rows instead of leaving blank space at the bottom, and the converged output labels are blanked while collapsed instead of drawing on top of one another. The node runs its own Collapse Connections (it is in the global extension's skip list) so the collapsed height comes from the slot rows and the label hiding is applied at draw time.

### Notes
## [2.42.0] - 2026-12-05

### Added

- Kandinsky ImageSR (`AUNKandinskyImageSR`): load a Kandinsky ImageSR 2.0 model folder and upscale an image in one node. The `model_folder` widget lists Diffusers model folders from `models/diffusers` (VAE + pipeline settings); a `quantized` toggle reveals an optional `transformer_override` picker for GGUF/INT8 ConvRot weights from `models/diffusion_models`, filtered to files that carry the official transformer layout. The node is local-only (no Hugging Face download, missing folders raise a missing-model error), the loaded pipeline is cached, and the node outputs `model_name`/`label` for filenaming plus an OBVPM bundle via `set`. `attention` also offers SageAttention (`sage`) when the `sageattention` package is installed, and an `advanced` toggle reveals the three `torch.compile` switches (hiding them keeps their settings). DiT compilation also works with quantized ConvRot transformers (their linears become Dynamo graph breaks). The Diffusers pipeline is vendored under `kandinsky_sr/` (MIT).

### Changed

### Fixed

### Notes
## [2.41.0] - 2026-12-04

### Added

### Changed
- **AUN Match Replace**: items that share a `find` token now resolve as one group. The first item (top to bottom) whose names match wins, so a slot can handle several possible people (for example `accent2` for John, Adam or Noah). `default_value` is applied once per token only when no item in the group matches, and `valueN` in the bundle reports the value used for that item's token.

### Fixed

### Notes
## [2.40.1] - 2026-12-03

### Added

### Changed

### Fixed
- Bookmarks no longer fire from background workflow tabs on frontend 1.61.5+: the per-node window listeners were replaced by one global handler that only resolves shortcuts in the active workflow, so pressing a key no longer switches to the tab that owns it.
- Image Slider comparer and video preview overlays from inactive workflow tabs are hidden instead of being left floating over the active tab's canvas.
- Text Index Switch 4 (and the other Text Index Switch nodes) compact labels and the Inputs "Text Selection" divider no longer stay on the canvas after switching workflow tabs. The overlay cleanup matched nodes by id, and node ids restart per workflow, so a background tab's node could share an id with an active one and dodge the hide; it now matches node objects.

### Notes
## [2.40.0] - 2026-12-03

### Added
- New **AUN Match Replace** (`AUNMatchReplace`) node: each of up to 10 independent items matches a reference string against its own comma-separated names list (whole-word, case/punctuation normalised) and replaces its own user-named token in a prompt with that item's value. Items leave each other's tokens alone, so one item can resolve `accent1` for one person while another resolves `accent2` for a second person. A no-match item falls back to `default_value`. Item slots autogrow as references are connected; all per-item values and matched names are also exposed in the bundle.

### Changed

### Fixed

### Notes
## [2.39.0] - 2026-12-03

### Added
- Wireless Bundle's **Sources…** dialog: outputs are grouped by node, each group has **Add all**, outputs can be ticked and added together (**Add selected**, **Select all shown**, **Clear**), and the filter narrows the list. Outputs already in the bundle and nodes the bundle already feeds are marked and disabled.
- Wireless Bundle: **AUN: add outputs to Wireless Bundle** on any node's right-click menu adds all of that node's outputs at once (one item per packer when the graph has several), reported as a toast.
- Wireless Bundle: a **Get** button on each field row creates a Split Bundle reading that field by name, with every other field hidden.
- Wireless Bundle field list: a filter plus **All on**, **All off**, **Remove off** and **Remove missing**.
- Wireless Bundle source list: **Collapse all** / **Expand all**, with the folded set remembered per packer.
- AUN dialogs (Wireless Bundle, Split Bundle settings, Merge Bundles) can be dragged by their header so they no longer sit over the nodes being edited.
- New bundle fields use the output name when free, otherwise a qualified `Title.output` name, so duplicate output names stay distinguishable.
- Wireless Bundle and Split Bundle now support up to 64 fields/outputs (was 32).

### Changed

### Fixed
- Wireless Bundle: a name that clashes with another field is outlined while editing instead of being silently suffixed on OK.

### Notes
## [2.38.0] - 2026-12-02

### Added
- `AUNFloat`: a simple FLOAT node with optional min/max, step and decimals settings behind a Settings toggle, plus bundle (`set`/`bundle`) support.
- Bundle (`set`/`bundle`) support for the path/filename family: `AUNPathFilename`, `AUNPathFilenameV2`, `AUNPathFilenameVideo`, `AUNPathFilenameVideoV2`, `AUNPathFilenameVideoResolved`, `AUNFilenameResolverPreviewV2`, `MainFolderManualName`.
- Bundle (`set`/`bundle`) support for the image/save family: `AUNSaveImage`, `AUNSaveVideo`, `AUNSaveVideoV2`, `AUNH3BatchSplit`, `AUNH3SplitVideoBatch`.

### Changed

### Fixed
- Bundle nodes: a bypassed group no longer cuts a bundle chain. Bypassed Split Bundle readers, and the Wireless Bundle / Merge Bundles packers they read, are put back in the prompt for that build (muted and ordinary setters are left alone), so the frontend resolves the group's bypassed neighbours as usual and a downstream VAE Decode receives the active latent instead of `None`. Wireless Bundle fields also follow a bypassed source through its matching input.
- AUN Load Image Pro: **Collapse Connections** now frees the output-slot rows from the node's height floor (the dots share one anchor), and collapsing returns a hand-set node to its pinned height. A height now counts as hand-set only from a real corner drag — layout resizes can no longer overwrite it.

### Notes

## [2.37.0] - 2026-11-28

### Added
- AUN Load Image Pro: the single-mode image picker is now searchable — a search field at the top of the list filters on any part of the file path (space-separated terms must all match), with arrow-key/Enter selection, the folder prefix dimmed, the current file marked, and a 400-row cap that points you at the search when the list is longer.
- AUN Load Image Pro: a **Gallery** picker for folder mode. Point it at a folder, search the thumbnails and check the files to include; the selection filters the folder list, so `next`/`previous`/`random`/`fixed`/`range`/`search` and **All matches** run over the checked files. Thumbnails are served by a new local read-only route that returns small JPEGs only.

### Changed
- AUN Load Image Pro: folder settings now live under a **Folder** group (closed by default), whose header shows the current folder and batch (`Women · next`). **All matches** moved inside it.

### Fixed
- AUN Load Image Pro sizing: LiteGraph's height floor no longer stacks the output-slot column on top of the card, so the node can be pulled ~180px shorter and no longer leaves dead space around the result preview. Auto-sizing keeps a small preview allowance; a hand-set height is pinned per node (saved with the workflow) and restored when a group closes; the card's width floor now applies only to brand-new nodes.
- AUN Load Image Pro: at narrow node widths the before/after thumbnails shrink and the shape/change note ellipsizes instead of being covered by the pictures.
- AUN Load Image Pro: with Gallery on and **search** mode, a pattern that matches none of the checked files now falls back to the gallery selection (with a console note) instead of stopping the run.

### Notes
## [2.36.1] - 2026-11-26

### Added

### Changed
- AUN Load Image Pro: **Size** and every setting it reads, plus **Bundle name**, now live under **More**, which starts closed — the card is much more compact. The node also keeps any size you set by hand: changing modes or folding/unfolding **More** no longer resizes it, and a workflow restores its saved height exactly.

### Fixed

### Notes
## [2.36.0] - 2026-11-26

### Added
- AUN Load Image Pro (`AUNImageLoaderPro`): a card-style all-in-one image loader that takes the best of AusBoss's Load Image (`AUSBOSS_NODES_LoadImage`), AUN Load & Resize Image (`AUNImageLoadResize`) and AUN Load Image Single/Batch (`AUNImageSingleBatch3`). Single upload or folder batch (increment/decrement/random/fixed/range/search with wildcard, regex and `Name [7-14]` patterns), live before/after preview with click-to-pick crop, live "in → out" size line, and 11 size modes (megapixels, longest side, scale, fit inside, fit + pad, crop to fill, crop, crop to ratio, stretch, FramePack bucket, off). Outputs image, mask, raw and cleaned filename, size, original size and an OBVPM bundle. Backed by `aun_load_image_shared.py` and the new `web/aun_*` card helpers.

### Changed

### Fixed

### Notes
## [2.35.15] - 2026-11-25

### Added
- AUN Wildcard Add-To-Prompt: added a `freeze` option (UI label "Freeze populated text", visible in compact mode) that reuses and displays the most recent populated text instead of re-randomizing wildcards.

### Changed

### Fixed
- Bundle tracing now works from plain bundle setters, not just from `Merge Bundles` and `Wireless Bundle`. Hovering a `Split Bundle`, OBVPM Unbundle or KJ Get output that is fed by (or reads the constant of) a setter such as an `AUNInputs*` loader now outlines that node and labels the field with the constant it comes from; selecting the reader outlines it, **Alt-click** jumps to it, and right-click → **Bundle sources…** lists every field. Reroutes and KJ Gets are never mistaken for setters.
- Hover tracing now asks the frontend for each pin's real position (`getInputPos` / `getOutputPos`), so pins are hit where they are drawn in widget-heavy, compact and connection-collapsed nodes instead of by a row estimate. Hovering down a node no longer highlights sources that its pins have nothing to do with.
- Selecting a plain bundle setter no longer makes the tracer outline it and print its whole field list above its title bar; selection targets stay `Merge Bundles`, `Wireless Bundle` and the readers.

### Notes
## [2.35.14] - 2026-11-22

### Added
- Image loader nodes (`AUNImgLoader`, `AUNImg2Img`, `AUNImageLoadResize` and the `image_upload` combo of `AUNImageSingleBatch3`) now list images inside subfolders of the ComfyUI `input` directory as `subfolder/image.ext`. Listing is provided by the new shared helper `aun_input_files_shared.list_input_images()` (recursive, natural sort, hidden/system folders skipped, capped at 10,000 entries).

### Changed
- `AUNImgLoader`, `AUNImg2Img` and `AUNImageLoadResize` now return only the file's base name from the `filename` / `cleaned filename` outputs when a subfolder image is selected.

### Fixed
- `AUNImageSingleBatch3`: the filename label now updates while scrolling the image combo in Single Image Upload mode instead of only after a run. Implemented with a shared RAF poll because node draw hooks are not called in Vue node mode.
- `IS_CHANGED()` now accepts the optional `set` widget in `AUNManualAutoImageSwitch`, `AUNEmptyLatent` and `AUNLoraLoaderModelOnlyFromString`, removing the `unexpected keyword argument 'set'` warnings in the server log.

### Notes
## [2.35.13] - 2026-11-21

### Added
- Added `AUNH3BatchSplit` (MiniMax H3 Batch, Split Per Image) and `AUNH3SplitVideoBatch` (MiniMax H3 Split Video Batch), adapted from the `comfyui-h3-image-batch` pack. The first patches a model clone so MiniMax H3 samples a batch one image at a time and repeats the latent; the second splits a batched video decode into one clip per item (with its own audio) for Save Video / VHS Video Combine.
- Added an all-clips grid preview for batched video saves: when a run produces two or more clips, every clip is shown inline and the stock single-clip preview is hidden.
- `AUNH3BatchSplit` imports `comfy.nested_tensor` lazily, so a future ComfyUI move of that module can no longer stop the whole AUN pack from loading.

### Changed

### Fixed
- The all-clips preview now only resizes nodes it attached its own widget to. Previously every output node was resized after each run, which reset user-set and workflow-restored heights and, for nodes that persist height on `onResize`, saved the shrunken height back into the workflow.

### Notes
## [2.35.12] - 2026-11-21

### Added

### Changed

### Fixed
- Preset Manager: the canvas footer now shows model/sampler/scheduler/LoRA values through the AUN short-name helpers and uses compact widget labels. Overlong tokens wrap at separators instead of being truncated, and footer text is clipped to the footer box.

### Notes
## [2.35.11] - 2026-11-20

### Added
- Preset Manager: new `runs_per_row`, `counter_target` and `counter_widget` inputs. Hold each preset row for N queued runs and optionally write a 1..N run index to another node at queue time (e.g. a text index switch in Select mode), so every prompt runs before the checkpoint changes. The queue-time row/run is recorded on the prompt so the manager's outputs match the applied values.
- Preset Manager: new Reset title-bar button and `AUN: Restart cycle at row 1` node menu action. Sequential/Random cycling still continues across runs by default; clicking Reset makes the next run start at row 1, then continue cycling from there.

### Changed
- Preset Manager: the `manual_preset` dropdown now lists **Random** alongside **Sequential**; `runs_per_row` applies to both.

### Fixed
- Preset Manager / Apply Preset To Node: queue-time widget sync events are now deferred and replayed one preset group per run, so the target's widgets (e.g. `ckpt_name`) and the Preset Manager footer track the executing prompt in a multi-prompt batch instead of jumping to the last queued row. Generation is unchanged — presets are still applied at queue time before validation/caching.

### Notes
## [2.35.10] - 2026-11-20

### Added
- `AUNSaveImageV2`: added optional `set` STRING input and `bundle` (OBVPM_BUNDLE) output exposing `filename`/`sidecar_text` as a bundle constant. Registered as a bundle setter; the `set` widget is hidden in Preview Mode.

### Changed
- `AUNWildcardAddToPrompt`: added a right-click "Collapse Connections" / "Show Connections" option (double-click still toggles compact mode).

### Fixed
- `AUNWildcardAddToPrompt`: compact-mode auto-height now includes the title bar and slot rail, so the populated-text box is no longer clipped at the bottom.

### Notes
## [2.35.9] - 2026-11-15

### Added

### Changed

### Fixed

- `AUNLoRAsByPromptIndex` / `AUNRandomLoraModelOnlyMulti`: linking an external index no longer swallows the widget. Root cause: the node's local `computeSize` wrapper reported **zero height** for any `hidden` widget, and a widget that has been converted to an input still reports `hidden === true` (its row is suppressed by the connection, not by the extension). The row therefore collapsed onto the row below, so the input's socket dot landed on the wrong row — or, when the row was dropped from layout, in the title bar. The wrapper now keys off `visibility.suppression` (`byExtension` vs `byConnection`), matching the shared `ensureHiddenAware`, so a connection-suppressed row keeps its full height. Auto-height no longer temporarily reassigns `node.widgets` (which went through the frontend's reactive widget view and re-committed widget order on every resize) — `node.computeSize()` already skips extension-hidden rows. `onConnectionsChange` and every load path clear a stale extension-hidden flag on connected widget inputs and re-run the layout, and the compact live monitor now tracks which widget inputs are wired so the row re-settles immediately after a connect or disconnect.

### Notes
## [2.35.8] - 2026-11-15

### Fixed
- Node overlays no longer show through the ComfyUI side panels (Workflows, Apps, Console, bottom panel) on frontend 1.61+: the shell now isolates its own stacking contexts and places the panels at `z-1`..`z-3`, so `position: fixed` overlays on `document.body` (z-index 5–12) always painted over them. All node-pinned overlays now mount in `web/canvas_overlay.js` — one layer inside the canvas wrapper (isolated + clipped), re-parented rather than recreated on shell re-render, with a `document.body` viewport fallback for older frontends. Affected: Show Any Multi, Passthrough Any Multi, Scan And Show Widgets, TextIndexSwitch3 compact label and Inputs divider, Random LoRA Multi (rows + footer), Random LoRA compact info button, LoRA Stack With Triggers (rows + footer, both variants), Keyword FaceID Settings / Preset Selector footers, Manual/Auto Image Switch colour swatch, video preview and image slider comparer DOM widgets, bookmark jump buttons. Menus, tooltips, popups and modal dialogs intentionally stay body-level.
- Overlays are additionally clipped to the canvas area, so a node scrolled under an open panel can no longer draw over it; panel transparency and the floating-sidebar style no longer let overlay text bleed through.

### Notes
- Node overlay providers now use `attachCanvasOverlay()` / `canvasOverlayOrigin()` from `web/index.js`; see `docs/ARCHITECTURE.md`.

## [2.35.7] - 2026-11-14

### Fixed
- Node height runaway on ComfyUI frontend 1.61.2: compact / collapse-connections mode overrode `getInputPos`/`getOutputPos` to report slot 0 for every slot, and 1.61 derives layout from slot geometry — for widget-backed input 0 the node then grew by one row (`NODE_SLOT_HEIGHT` + gap) on every arrange pass, without bound (e.g. `AUNInputsMiniMaxH3Basic` reaching ~150 000 px). All compact/collapse slot getters now share `collapsedSlotPos()` (`web/utils.js`), which anchors on a slot that is never derived from widget layout. Affected: AUN Inputs family, Preset Manager, KSampler/SaveImage/Global collapse, Random LoRA, LoRA Stack With Triggers, TextIndexSwitch3, Show/Passthrough Any Multi, Image Slider Comparer, Universal Instant, VHS Combine Preview, Scan And Show Widgets, Manual/Auto Image Switch, Keyword FaceID.
- Existing workflows saved with an inflated node height self-repair on load: `repairOversizedNode()` (`web/utils.js`) clamps nodes taller than 5000 px back to their computed size (Preset Manager and the AUN Inputs family).
- Hidden-widget layout hardening for frontend ≥ 1.61: `ensureHiddenAware()` no longer injects a fixed `computeSize` into DOM widgets that only expose `computeLayoutSize`, `hiddenWidgetComputeSize()` returns `[0, 0]` instead of `[0, -4]`, and `computeSize` results are cloned before mutation instead of being modified in place.

### Notes

## [2.35.6] - 2026-11-08

### Added
- Preset Manager: runtime application for a linked `manual_index` in **Random / Increment / Range** modes. When the index only exists during execution, the targets are ordered after the manager and the resolved row is written into their prompt inputs while it runs, so they execute with the same preset the node displays. `AUNApplyPresetToNode`'s execution-time path uses the same ordering.
- Preset Manager: deterministic linked indices (literal/primitive INT nodes and AUN index switches in **Select** mode) are resolved at queue time, including the source node's own clamping.
- Preset Manager setup dialog: wide/full-screen toggle (saved per browser), per-row field panels with their own scroll area and expand button, widget chips collapsed by default with a live included-count summary, and a responsive field grid.
- `docs/preset-manager-execution-ordering.md`: documents the ordering + execution-time write pattern for reuse by other nodes.

### Changed
- Preset Manager setup dialog: the widget filter now also filters chips and auto-expands the chip list; per-target All/None buttons act on the filtered list.
- Preset Manager compact view: `manual_preset` hides when `manual_index` is wired and the footer is visible, so the combo cannot disagree with the resolved preset. Hiding the footer brings the combo back.
- Preset Manager footer: shows `index linked — run to resolve preset` before the first run with a linked index, and rewiring clears the last-run match display.
- Preset Manager: `manual_preset` tooltip now explains it is the fallback when a linked index resolves to 0.
- Multi-target application emits one `AUN_apply_preset_applied` event per target (both the manager and Apply node paths), so every target's canvas widgets sync.
- `docs/ARCHITECTURE.md` / `docs/INDEX.md`: registered the new guide and the `AUNApplyPresetToNode` helper row.

### Fixed
- Preset Manager: multi-target identifiers (`"1,3"`) only applied preset values to the last target.
- Preset Manager: field edits could be lost if the dialog was closed or re-rendered before the input lost focus; fields now save on `input` and flush on close/rebuild.
- Preset Manager: combos with no stored value displayed the first option as if it were selected; they now show `— not set —`, and clearing the selection removes the key.
- Preset Manager: captured multi-target rows now display and edit correctly (per-target maps); widget names unique to one target also keep a flat value for manual outputs.
- Preset Manager: the live `preset_data` widget is now forced into the queued prompt via a `graphToPrompt` hook, avoiding stale/empty hidden-widget serialization.
- Preset Manager setup dialog: the widget chips section could squeeze the row editor to almost no height with many widgets.

### Notes

## [2.35.5] - 2026-11-08

### Added
- `Path Filename Resolved (Video)` (`AUNPathFilenameVideoResolved`): new optional forced-input `selected_lora`. Wire an index-driven loader's runtime `selected LoRAs` output (e.g. `AUNLoRAsByPromptIndex`) into it and those LoRAs are merged into the sidecar `loras` block, so Range/Random prompt indices are recorded correctly.
- LoRA extraction now understands index-driven loaders (`AUNLoRAsByPromptIndex`, `AUNRandomLoraModelOnlyMulti`): when `prompt_index` is a literal number, the LoRAs actually applied for that index (including per-slot enable toggles and model/clip strengths) are reported by the shared extractor, so `AUNSaveImage`, `AUNSaveVideo`/`AUNSaveVideoV2` and `AUNPathFilenameVideoResolved` sidecars all list them automatically.

### Changed
- `AUNPathFilenameVideoResolved` now builds its sidecar `loras` block with the same extractor as `AUNSaveImage` (adds `AUNRandomLoraModelOnly`, LoRA tag/LoraManager text loaders) instead of the limited `AUNSaveVideo._extract_loras` path.
- The `selected_lora` merge logic in `AUNSaveImage` moved to `AUNSaveImage_helpers.merge_selected_lora_input()` and is shared with `AUNPathFilenameVideoResolved` (same tag/plain-name parsing and basename dedupe; duplicates inside the wired string are now also removed).

### Fixed
- `AUNSaveImage_helpers.extract_loras()` no longer aborts its prompt scan when `extra_pnginfo` is missing (API-only prompts), which previously produced an empty LoRA list.

### Notes
- Credit: the bundle format, `set`-name constants and the `obvpm*` compatibility hooks are **OBVPM**'s design (https://github.com/chanon/comfyui-obvpm) by **chanon**. AUN's bundle nodes build directly on that work; it is now acknowledged in the README, `docs/BUNDLE_NODES.md` and the bundle source files.
## [2.35.4] - 2026-11-05

### Added
- `Split Bundle`: the title can be hand-typed. Double-clicking the node title and naming it makes that title the node's own: it survives reloads, a changed constant and switching `get` off. Loading a workflow no longer re-derives the title (KJ's Get nodes behave the same way) — it only records an exact `Get <current constant>` title as generated, so any other hand-typed name is kept. The typed title is mirrored into `properties.aun_split_manual_title` (title-accessor watcher and serialize-time save). Right-click → **Reset title** clears it and returns to the generated title.

### Changed

### Fixed

### Notes

## [2.35.3] - 2026-11-05

### Added

### Changed

### Fixed
- Node context menus no longer disappear when another extension's `getExtraMenuOptions` hook throws. AUN's own menu hooks now catch failures from the rest of the chain, so the stock menu plus AUN's items still render — previously a single throwing pack (e.g. `comfyui-custom-scripts` scanning LiteGraph's `null` separators on preview nodes such as `AUN Image Single/Batch 3`) could suppress the entire right-click menu. AUN also stopped inserting `null` menu separators itself, since other packs' menu scanners do not expect them.

### Notes

## [2.35.2] - 2026-11-03

### Added
- `Wireless Bundle` (`AUNWirelessBundle`): packs named values into one bundle, with or without wires. **Sources…** lists every node output in the graph; a picked output travels with no wire, injected as an ordinary link when the prompt is built. Wired inputs and wireless sources share one ordered list — drag to reorder, tick to switch a field off (packs as `None`); fields default to the output name, can be renamed, and stay in place when a source is muted, bypassed or deleted. The `set` name exposes the bundle as a constant for Split Bundle, OBVPM's Unbundle or a KJ Get. Sources are limited to the node's own graph; wireless sources become real upstream dependencies, so they always run (use a wired bundle for lazy branches).
- `web/aun_bundle_constants.js`: shared `applyGeneratedTitle`/`isGeneratedTitle` (the `Get <name>`/`Set <name>` title logic both bundle nodes use) and `eachGraphLink`/`outputIsWired`/`wiredOutputNames` for output-slot work.
- `web/utils.js`: shared `fitNodeSize()` (moved out of Split Bundle). A brand-new node fits width and height; after that only the height follows content and the width only grows. Used by Split Bundle and Wireless Bundle; Wireless Bundle also refits its height when wired sockets appear or disappear.
- `Split Bundle`: right-clicking a setter node — an AUN setter, OBVPM's Bundle/Value Presets, or a KJ Set — offers **Add Split Bundle (get)**. It creates a Split Bundle beside the setter, already `get`-mode with that node's constant name and its pins built; the item is disabled when the setter has no name.
- `Split Bundle`: the **Fields…** dialog has **Select all** / **Select none** buttons, so the whole output-pin list can be ticked or unticked in one click. A connected pin still cannot be hidden, so *Select none* leaves wired fields ticked.
- Bundle tracing now covers Wireless Bundle and Split Bundle. Selecting the Wireless Bundle, a Split Bundle reading it (wire or `get`), or any node fed by that Split outlines the nodes that really supply each field; hovering a Split output pin labels `field ← node · no wire` (or `in_N` for wired fields), **Alt-click** jumps to the source, and right-click → **Bundle sources…** lists every field with a *Go to* button. Merge Bundles and OBVPM Unbundles share the same engine, so a Wireless Bundle read through either traces the same way; disabled fields show `· off`, muted sources `· muted`, and missing sources are listed with the reason.

### Changed

### Fixed
- `Wireless Bundle`: a source that the bundle already feeds can no longer create a dependency loop. The Sources dialog refuses it with the reason — including when a Split Bundle or Unbundle reads the bundle by its `get` name, which has no wire to show the loop — and the prompt pass raises a named `ConstantRefusal` instead of ComfyUI's bare circular-dependency error. Disabled fields are exempt.
- `Wireless Bundle`: reloading a workflow (F5) no longer leaves the node expanded to the height of its 32 declared input slots. The pool is trimmed at creation, before the saved inputs are restored, and on load the height follows the real pins again — a saved expanded height is discarded, while a width the user chose is kept and grown if the content needs it.

### Notes
## [2.35.1] - 2026-11-02

### Fixed
- `Split Bundle`: a newly added node now opens at its content size in both width and height instead of the default node box. Loaded and pasted nodes still keep their saved size (the fit only runs when the node was not restored from a workflow), and a later source change still only grows the width, so a node the user widened stays wide.

### Notes

## [2.35.0] - 2026-11-02

### Added
- `Split Bundle` (`AUNSplitBundle`): reads the `bundle` output every AUN setter node produces and turns it into one output pin per field. Works two ways: wire a bundle in, or turn `get` on and name a constant — the browser resolves the name to the node that sets it (nearest graph first, then outward, including from inside a subgraph), so no wire is needed. `constant` is a drop-down of every setter in the graph (refreshed as setters are added or renamed), with an empty entry meaning "use the wire". Bundles are plain name/value mappings, so this node needs no other node pack. Pins follow `aunBundleNames` (older AUN nodes' `obvpmBundleNames` is still read), a name wins over a wire when both are present, and a muted/bypassed source leaves its pins named but empty.
- `web/aun_bundle_constants.js`: one shared resolver for bundle constants (`fieldsOf`, `findSetter`, `resolveConstantSource`, `registerPromptPass`, `walkPromptNodes`). Merge Bundles and Split Bundle both use it, and all AUN prompt passes now share a single `app.graphToPrompt` wrapper instead of adding one each.

### Changed

### Fixed
- Merge Bundles: constant names no longer consume a new bundle input each time the prompt is built. Other extensions wrap `app.graphToPrompt`, so the same output object could pass through several AUN wrappers; the shared wrapper now applies each pass once per prompt (the slot fix still repeats), and an already-resolved constant reuses its existing input. This removes the `N constant(s) are selected but only M bundle input(s) are free` refusal on workflows with many wired bundles.
- Merge Bundles: raised the input ceiling from 16 to 64 so a heavily wired merge node still has room for its named constants.
- `Split Bundle`: `constant` is now a real combo widget, so the setter list renders as a drop-down (changing a STRING widget's `type` after creation did not rebuild its control). Switching or losing a bundle source also clears the output plan and the hidden `fields` value, and every run sends the plan the node is showing, so the previous source's fields can no longer be replayed.
- `Split Bundle`: `constant` is hidden while `get` is off, and a new **Fields…** dialog lists the output pins for drag-to-reorder. The order is saved in the node's properties, follows the workflow, and new fields are appended after the ordered ones. **Reset order** puts the rows back in the bundle's own order (the saved order only rearranges them). Each field also has a tick box: unticking it hides that output pin while the field stays in the bundle, and **Show all** brings them back. A pin with a connection cannot be hidden until it is unplugged. Reordering makes each field's wires follow it to its new pin, and hiding removes only unwired pins, so no connection is ever left pointing at a different field.
- `Merge Bundles`: the selected constants can be reordered by dragging as well as with ▲▼. Both bundle dialogs now share `web/aun_dialog_shared.js` instead of each keeping its own copy of the overlay, buttons and styling.
- `Split Bundle`: the node now resizes itself to its pins when the chosen constant changes — it shrinks when the new bundle has fewer fields and grows when it has more. Width is only grown, so a node the user widened stays wide; loading a workflow keeps the saved size.
- `Split Bundle`: turning `get` off now restores the node's own title instead of keeping `Get <name>`. A workflow saved while `get` was on could restore the generated title as the node's title, and the old code then stored that as the title to put back. Older saves that already stored `Get <name>` there are ignored too, so an existing `Get Lora` clears; any title in the `Get <something>` form is treated as this node's own generated title (a hand-typed name in that exact form would be reset).

### Notes

## [2.34.30] - 2026-11-02

### Added

### Changed

### Fixed
- Workflow tab hover tooltips no longer truncate long workflow names: the popover now wraps the name and widens up to the viewport instead of clipping it at 250px.

### Notes
## [2.34.29] - 2026-11-02

### Added

### Changed

### Fixed
- `Add to Prompt Multi`: collapsing the node with the native title-bar collapse dot now also hides its compact-mode rows and resolved-prompt footer instead of leaving them drawn over the collapsed node, and the node no longer resizes itself back open while collapsed.

### Notes
## [2.34.28] - 2026-11-01

### Added
- `Merge Bundles`: **tracing**, all the way back. **Selecting the Unbundle, the merge node, or any node fed by that Unbundle** outlines every real source — a consumer's input is followed through the Unbundle and the merge to the node that actually supplies the field. Hovering an outlined node (or an input/output pin, on the classic canvas) labels it with the fields it supplies and how they arrived (wire or constant, muted marked); **Alt-click** a pin jumps to its source; right-clicking the merge node → *Sources…* lists every merged field with its source and a Go to button. Labels are drawn at the sources, not at the cursor, so they do not fight ComfyUI's own pin tooltip. UI only — no wires are added, and nothing in the OBVPM pack is changed.

### Changed

### Fixed

### Notes
## [2.34.27] - 2026-10-31

### Added
- `Merge Bundles` (`AUNMergeBundles`): merges several OBVPM bundles into one wire, so a single OBVPM Unbundle shows the values from all of the connected nodes instead of one bundle's fields. Bundles merge in input order; a field name two bundles share is kept once and the later copy renames to `name_2`, `name_3`, … The node grows one spare input as each fills, skips empty inputs and bypassed nodes, and its `set` widget exposes the merged bundle as an OBVPM bundle constant.
- `Merge Bundles`: the node's **title follows its `set` name** (`Set ckpt`), like OBVPM's own Set node; the title it replaced is restored when the name is cleared, including across a save and reload.
- `Merge Bundles`: bundles can also be merged **without wires**, by the constant name their node already sets (this pack's loaders, an OBVPM Bundle with *set* on, or a KJ Set). The node's **Constants…** button (also right-click → *Constants…*) opens a popup that lists the names visible in the graph: click to add, ▲▼ to change their merge order, ✕ to remove, OK to apply. There is no text box to type into. Named bundles merge after the wired ones, in the listed order, and their fields appear on an OBVPM Unbundle like any other. A source that is muted or bypassed is **skipped**: its values are left out, but its field names keep their place, so muting one reference image never renames the others (the muted one's outputs are simply None). A name that matches nothing, or a setter with no bundle output, still refuses to queue with a message naming it.

### Changed

### Fixed

### Notes
## [2.34.26] - 2026-10-29

### Added

### Changed

### Fixed
- `Inputs Basic + Prompt Switch`: the "Text Selection" divider no longer pads the last widget while widget positions are still unknown (workflow load), which added an empty row between the `set` widget and the resolution footer until the node was toggled.
- `Inputs Basic + Prompt Switch`: the node keeps its own computed height on workflow load instead of also re-asserting the height saved in the graph.
- "Configure widgets" no longer deletes a widget's `computeSize`; it saves and restores the previous implementation, so AUN nodes that size their own widgets stay laid out correctly (dividers and widget gaps no longer collapse when a node is a widget-config target).

### Notes
## [2.34.25] - 2026-10-29

### Added

### Changed

### Fixed
- `Inputs Basic + Prompt Switch` (and the text index switch family): numbered text slots now show only their first line (the prompt title) at a fixed one-line height, so stretching the node taller in non-compact mode no longer spreads the slots apart with growing gaps.

### Notes
## [2.34.24] - 2026-10-29

### Added

### Changed

### Fixed
- `AUNInputsBasic`/`AUNKSampler*` "Configure widgets": user-set node sizes are now preserved on workflow load (targeted nodes no longer resize on open).
- `AUNStringListBuilder`: text widgets no longer spill past the node's bottom edge after an F5 reload that follows a manual resize.

### Notes
## [2.34.23] - 2026-10-29

### Added

### Changed

### Fixed
- `AUNInputsBasic`/`AUNKSampler*` "Configure widgets": preserve user-set node sizes when applying/reverting widget visibility (the in-app graph reload no longer resets node sizes).

### Notes
## [2.34.22] - 2026-10-28

### Added

### Changed

### Fixed
- `AUNInputsBasic`/`AUNKSampler*` "Configure widgets": on nodes with links connected to widgets, applying or reverting widget visibility now reloads the graph in place so links stay attached to the correct widgets (previously required a browser refresh).

### Notes
## [2.34.21] - 2026-10-27

### Added
- `AUNWidgetConfig`: helper node with a checkbox dialog (and button) to manage which nodes get the right-click 'Configure widgets' option; saves to `web/AUN_widget_config_targets.js` via a server endpoint. Supports non-AUN node classes.

### Changed

### Fixed

### Notes
## [2.34.20] - 2026-10-27

### Added

### Changed

### Fixed
- `AUNTextIndexSwitch3`/`4`/`5`: text-edit modal no longer auto-selects all text; double-clicking a word keeps that word selected and scrolled into view; modal no longer jumps to the top-left.

### Notes
## [2.34.19] - 2026-10-27

### Added

### Changed

### Fixed
- `AUNWildcardAddToPrompt`: hide the OBVPM `set` widget in compact mode so the node footer no longer drops off the bottom edge.

### Notes
## [2.34.18] - 2026-10-27

### Added
- `AUNInputsBasicSwitch`: added optional `set` STRING input and `bundle` (OBVPM_BUNDLE) output exposing `model`/`clip`/`vae`/`ckpt_name`/`sampler`/`scheduler`/`cfg`/`steps`/`latent`/`width`/`height`/`seed`/`batch_size`/`text`/`label`/`index` as an OBVPM constant. Registered as an OBVPM setter in the slot fix.
- `AUNImgLoader`: added optional `set` STRING input and `bundle` (OBVPM_BUNDLE) output exposing `image`/`mask`/`filename`/`cleaned_filename` as an OBVPM constant. Registered as an OBVPM setter in the slot fix.
- `AUNKSamplerPlusV2`, `AUNKSamplerPlusv4`: added optional `set` STRING input and `bundle` (OBVPM_BUNDLE) output exposing `base_image`/`image_upscaled`/`latent_upscaled`/`both_upscaled`/`refined_image`/`latent`/`upscaled_type`. Registered as OBVPM setters in the slot fix.
- `AUNEmptyLatent`: added optional `set` STRING input and `bundle` (OBVPM_BUNDLE) output exposing `latent`/`width`/`height`/`seed`. Registered as an OBVPM setter in the slot fix.
- `AUNWan22MoE`: added optional `set` STRING input and `bundle` (OBVPM_BUNDLE) output exposing `latent`/`image`. Registered as an OBVPM setter in the slot fix.
- `AUNShowAnyMulti`, `AUNPassthroughAnyMulti`: added OBVPM/wildcard type handling so image tensors arriving via OBVPM Get render as image previews; added `tensor_info` field; added right-click "Show/Hide Image Preview" toggle.

### Changed
- `AUNShowAnyMulti`, `AUNPassthroughAnyMulti`: default `Max Value Len` raised from 500 to 2000.

### Fixed

### Notes
## [2.34.17] - 2026-10-26

### Added

### Changed
- `AUNStringListBuilder`: extra node height is now distributed across string boxes by content size (line count) instead of equally; boxes can shrink to ~2 lines; user-set height/width respected even when adding inputs.

### Fixed
- `AUNStringListBuilder`: fixed resize jitter/feedback loop by measuring base height with stretch extras zeroed.

### Notes

## [2.34.16] - 2026-10-25

### Added
- `AUNAnyIndexSwitch`: added optional `set` STRING input and `bundle` (OBVPM_BUNDLE) output exposing `output`/`label` as an OBVPM constant. Registered as an OBVPM setter in the slot fix.
- `AUNCheckpointLoaderWithClipSkip`: added optional `set` STRING input and `bundle` (OBVPM_BUNDLE) output exposing `model`/`clip`/`vae`/`name`/`clip_skip` as an OBVPM constant. Registered as an OBVPM setter in the slot fix.
- `AUNLoraLoaderModelOnlyFromString`: added optional `set` STRING input and `bundle` (OBVPM_BUNDLE) output exposing `model`/`resolved_lora` as an OBVPM constant. Registered as an OBVPM setter in the slot fix.
- `AUNLoraStackWithTriggers` and `AUNLoraStackWithTriggersModelClip`: added optional `set` STRING input and `bundle` (OBVPM_BUNDLE) output exposing their outputs as OBVPM constants. Registered as OBVPM setters in the slot fix.
- `AUNLoRAsByPromptIndex`: added optional `set` STRING input and `bundle` (OBVPM_BUNDLE) output exposing its outputs as an OBVPM constant. Registered as an OBVPM setter in the slot fix. The `set` widget is hidden and edited via the right-click menu.
- `KSamplerInputs`: added optional `set` STRING input and `bundle` (OBVPM_BUNDLE) output exposing `sampler`/`scheduler`/`cfg`/`steps` as an OBVPM constant. Registered as an OBVPM setter in the slot fix.

### Changed

### Fixed

### Notes
## [2.34.15] - 2026-10-25

### Added
- Text index switches (`AUNTextIndexSwitch`, `3`, `4`, `5`, `5Diffusers`, `Random`, `RandomV2`): added optional `set` STRING input and `bundle` (OBVPM_BUNDLE) output exposing their outputs as OBVPM constants. Registered as OBVPM setters in the slot fix. Also fixed compact-mode height and `set` widget clipping in `AUNTextIndexSwitch3`.

### Changed

### Fixed

### Notes
## [2.34.14] - 2026-10-25

### Added
- `AUNImageSingleBatch3`: added optional `set` STRING input and `bundle` (OBVPM_BUNDLE) output, exposing `image`/`filename`/`cleaned_filename` as an OBVPM constant for OBVPM Unbundle (get) / KJ Get. Registered as an OBVPM setter in the slot fix.
- `AUNImageLoadResize`, `AUNImageResize`, `AUNManualAutoImageSwitch`: added optional `set` STRING input and `bundle` (OBVPM_BUNDLE) output exposing all node outputs as OBVPM constants. Registered as OBVPM setters in the slot fix.
- `AUNKSamplerPlusv3`: added optional `set` STRING input and `bundle` (OBVPM_BUNDLE) output exposing all pass outputs as an OBVPM constant. Registered as an OBVPM setter in the slot fix.
- `AUNPromptCycler`, `AUNMultiPromptCycler`, `AUNWildcardAddToPrompt`: added optional `set` STRING input and `bundle` (OBVPM_BUNDLE) output exposing their outputs as OBVPM constants. Registered as OBVPM setters in the slot fix.

### Changed

### Fixed

### Notes
## [2.34.13] - 2026-10-24

### Added
- `ref_image` optional input on all AUN Inputs nodes: aspect mode is set automatically to match a connected reference image's orientation.

### Changed

### Fixed

### Notes
## [2.34.12] - 2026-10-21

### Added

### Changed

### Fixed

- Preset Manager: added right-click "AUN: Hide/Show footer" option (persisted).

### Notes
## [2.34.11] - 2026-10-21

### Added

### Changed

### Fixed

- Preset Manager: removed Random from the cycling dropdown (Sequential only); use an external index for random selection.

### Notes
## [2.34.10] - 2026-10-21

### Added

### Changed

### Fixed

- Preset Manager footer now prefers the last executed/queued match over the local preview, fixing stale row display.
- Preset Manager: added right-click "AUN: Hide/Show footer" option (persisted).
- Preset Manager: removed Random from the cycling dropdown (Sequential only); use an external index for random selection.

### Notes
## [2.34.9] - 2026-10-21

### Added

### Changed

### Fixed

- Preset Manager: fixed `Sequential`/`Random` cycling when selected via the `manual_preset` dropdown.

### Notes
## [2.34.8] - 2026-10-21

### Added

### Changed

### Fixed

- Preset Manager: combined cycling into the `manual_preset` dropdown (Sequential/Random entries) instead of a separate `cycle_mode` widget.

### Notes
## [2.34.7] - 2026-10-21

### Added

### Changed

### Fixed

- Preset Manager: combined cycling into the `manual_preset` dropdown (Sequential/Random entries) instead of a separate `cycle_mode` widget.

### Notes
## [2.34.6] - 2026-10-21

### Added

### Changed

### Fixed

- Preset Manager footer now updates on queue-time auto-apply (wireless path), even when the manager node does not execute.
- Preset Manager footer now prefers the last executed/queued match over the local preview, fixing stale row display.
- Preset Manager: added `cycle_mode` (Off/Sequential/Random) for wireless per-run cycling through visible rows.

### Notes
## [2.34.5] - 2026-10-21

### Added

### Changed

### Fixed

- Preset Manager: made `manual_index` a forceInput INT input to avoid extra widget clutter.
- Preset Manager footer now updates on queue-time auto-apply (wireless path), even when the manager node does not execute.

### Notes
## [2.34.4] - 2026-10-21

### Added

### Changed

### Fixed

- Preset Manager: added optional `manual_index` (INT, forceInput) input to select a preset row directly from an integer index (e.g. AUNPromptCycler output) without adapter nodes or visible widget clutter.

### Notes
## [2.34.3] - 2026-10-21

### Added

### Changed

### Fixed

- Preset Manager / Apply Preset To Node: keyword matching now works when `reference_phrase` is wired from another node (including dynamic AUN switch nodes), applying the matched preset to target nodes automatically.
- Preset Manager: added optional `manual_index` (INT) input to select a preset row directly from an integer index (e.g. AUNPromptCycler output) without adapter nodes.

### Notes
## [2.34.2] - 2026-10-21

### Fixed

- Self-contained fix for "Return type mismatch ... received_type(MODEL)" on synced installs: AUN now patches OBVPM's unpatched slot-0 assumption at runtime (graphToPrompt post-fix + KJ Get resolveVirtualOutput), so AUN Inputs nodes work even when the local OBVPM is upstream/unpatched.

## [2.34.1] - 2026-10-21

### Fixed

- OBVPM constant slot for AUN Inputs nodes is now derived from the node's actual `OBVPM_BUNDLE` output at runtime instead of a hardcoded index, fixing "Return type mismatch ... received_type(MODEL)" when the frontend JS state is stale (e.g. manager-synced installs).

## [2.34.0] - 2026-10-20

### Added

- `AUNInputs` bundle support: OBVPM bundle support and widget config on Inputs nodes.
- VHS `Video Combine` outputs with audio now save without the `-audio` filename suffix (wrapper patch in `aun_vhs_audio_suffix.py`; disable with `AUN_VHS_STRIP_AUDIO_SUFFIX=0`).
- Preset Manager: named presets, multi-target capture/apply, per-target values, search filter, manual preset combo, footer preview, and widget visibility controls.

### Changed

- Image Slider Comparer: overlay is now positioned by a RAF loop, fixing breakage on newer ComfyUI frontends.
- Preset Manager: improved auto-title, modal combo colors, widget chip grouping/sizing, and setup dialog layout.
- Inputs: restored AUN-only safer widget config (reverted universal widget config).

### Fixed

- Preset Manager: sync applied values to frontend, apply values at queue time, hide hidden widgets from footer preview, fix widget names and resize-on-toggle.
- Image Slider Comparer: robust height persistence to avoid locked oversized nodes.

### Notes
## [2.33.0] - 2026-09-30

### Added

- `AUNInputsWan22Basic`: resolution widgets (width/height/aspect/megapixels/multiple) driving a built-in empty video latent output plus `width`/`height`/`batch size` outputs — no `EmptyHunyuanLatentVideo` node needed. Resolution overlay extended to the node.
- Example workflows reorganized into `docs/example_workflows/Image/` and `Video/`; two new MiniMaxH3 T2V graphs (basic + FastVideo); READMEs updated with a Video showcase block.

### Changed

- Wan2.2 example workflows rewired to the built-in latent and node resolution outputs; orphaned loader removed from the MiniMaxH3 T2V graph.

### Fixed

### Notes
## [2.32.0] - 2026-09-27

### Added

- Shared `withUESuppressed()` helper (`web/utils.js`, exported via `web/index.js`) giving AUN double-click actions precedence over Use Everywhere's restrictions dialog.
- LoRA dropdown overlays: live search box (substring over full path + display name, Enter selects first match).
- LoRA info modal: manual trigger-word entry with comma-paste support; words persist per-LoRA (`userTrainedWords` in `{lora}.aun-info.json`) and render as `U` tokens.
- LoRA info modal: delete option on user-added trigger words, optionally stripping them from the node trigger field (`removeWord` context on all four modal consumers).
- New node `AUNInputsMiniMaxH3Basic` ("AUN Inputs MiniMaxH3 Basic"): UNET with weight dtype, minimax CLIP, separate video/audio VAEs, optional turbo LoRA, sampler settings, resolution helpers, and seconds-to-frame-length conversion wiring straight into MiniMaxH3 ref-to-video + KSampler.
- New node `AUNCleanVRAM` ("AUN Clean VRAM"): pass-through that unloads cached models and empties the CUDA cache mid-workflow.
- RIFE integration: new `enable` input on `AUNRIFE` (off = untouched passthrough, no model load, same-run gating with no bypass delay); `rife` toggle + `rife_multiplier` + `rife multiplier`/`rife` outputs on `AUNInputsMiniMaxH3Basic` and `AUNInputsWan22Basic` (`fps`/`frame_rate` switch to the post-interpolation rate, `frames` stays the base sampling count).
- Example workflows: MiniMaxH3 ref-to-video, Wan2.2 T2V and I2V with RIFE (`docs/example_workflows/`, indexed in its README).
- VHS Video Combine preview-mode toggle (`web/AUN_vhs_video_combine_preview.js`), exempted from global collapse; `AUNInputsMiniMaxH3Basic` added to collapse-connections targets/skip lists and the resolution overlay (slot indices resolved by output name).
- Image Slider Comparer supports up to five pairs; StringListBuilder stretch sizing with per-widget gap.

### Changed

- Double-click on AUN-handled nodes now suppresses UE's restrictions dialog for that gesture (its broadcast flag is hidden for the single task and restored immediately after); on UE's own nodes the UE dialog wins. Documented in the Collapse × UE quirks guide.
- Manual modal word entry persists only (never auto-inserts into the trigger field); insertion stays explicit via token selection.
- Stack/Random-Multi per-slot inputs moved from required to optional (widget order preserved), so hidden/inactive slots omitted from the queue payload never fail prompt validation.

### Fixed

- Widget reconciliation in both LoRA stack `applyCompact` paths heals stranded filtered `node.widgets` arrays (with a console tripwire naming healed widgets).

### Notes
## [2.31.0] - 2026-09-22

### Added

- New nodes `AUNInputsWan22Basic` ("AUN Inputs Wan2.2 Basic") and `AUNWan22MoE` ("Wan2.2 MoE KSampler"), registered in `__init__.py`.
- Collapse Connections: shared `syncCollapseVueLabels()` helper (`web/utils.js`, exported via `web/index.js`) hiding collapsed slot labels in VueNodes mode via a `data-node-id`-scoped stylesheet, keeping slot data intact for Use Everywhere matching.
- New guide `docs/COLLAPSE_CONNECTIONS_USE_EVERYWHERE.md` (indexed in `docs/INDEX.md`, linked from README and the controller node doc) documenting Collapse × Use Everywhere quirks.

### Changed

### Fixed

- Collapse Connections broke Use Everywhere broadcasts: collapsed slots stored a truthy `" "` label, which UE's `label || name` matching read instead of the real slot name (fatal for nodes with duplicated output types such as Wan22Basic's `MODEL` ×2). Collapse now stores falsy `""` so UE falls back to slot names; restore paths accept both `" "` (legacy sessions) and `""`.
- Fixed piled-up slot labels on collapsed nodes in canvas mode: the draw-time blanking is now applied around `drawSlots` (which runs after `onDrawForeground`, where the per-frame blanking had been erasing the earlier swap before the text pass).
- `model_utils.py`: added `EpicRealismXL4PhtReal` short name.

### Notes

- `AUNInputsWan22Basic` sampler/scheduler outputs deliberately stay `AnyType("*")` (real links into KSampler converted inputs and text nodes take priority over UE broadcastability); use normal links or UE Combo Clone for those two values.
## [2.30.2] - 2026-09-16

### Added

### Changed

### Fixed

- `web/widgets.js` `ensureHiddenAware()`: no longer collapses connection-suppressed widgets to zero height. Frontend >=1.55 keeps a connected widget-backed input as a label-only row (`occupiesCanvasRow()`), so only extension-hidden rows return height 0. Fixes AUN Save Image / V2 input slots shrinking and converging when links are connected to widget inputs on ComfyUI frontend 1.55.9 (legacy canvas, normal mode).

### Notes
## [2.30.1] - 2026-09-13

### Added

### Changed

### Fixed

- AUN Bookmark: jumping to a bookmark placed inside a subgraph now auto-enters the subgraph chain before panning/zooming (nested levels supported). Bookmark jump buttons stay visible from any graph level, and duplicate shortcut keys resolve by preferring the bookmark in the currently visible graph.

### Notes
## [2.30.0] - 2026-09-05

### Added

- `AUNImageSingleBatch3` search mode: name + trailing-number range queries (e.g. `John [7-14]`, `John [1-5, 7-14]`, `[7-14]`). Name matches case-insensitive substring; bracket matches trailing number only, so `John 101.png` is correctly excluded from `[7-14]`.
- `AUNImageSingleBatch3` search mode: `;`-separated OR clauses (e.g. `Jane; John [7-14]`). Order preserved, no duplicates.

### Changed

- `AUNImageSingleBatch3` batch folder listing now uses human/natural sort (`John 2.png` < `John 10.png` < `John 101.png`) in all batch modes instead of lexicographic order.

### Fixed

### Notes
## [2.29.1] - 2026-09-05

### Added

- Short name for the `epicrealismXL_vxviLastfameRealism` checkpoint in `MODEL_SHORT_NAMES`.

### Changed

### Fixed

- `AUNExtractPowerLoras.py`: split multi-statement single lines (`is_bypassed = True; break`, single-line `if`) into separate statements for registry scanner compliance (E701/E702).

### Notes
## [2.29.0] - 2026-09-04

### Added

- New modules from the Phase 2 split: `AUNSaveImage_helpers.py` (private helpers for `AUNSaveImage`), `AUNAudioInputOptions.py`, `AUNJoinVideos.py` (internal to `AUNSaveVideo`, unregistered as before).

### Changed

- `AUNSaveImage.py` slimmed to the node class (helpers extracted byte-exact); sampler/scheduler short names now use shared `model_utils` helpers (identical behavior).
- `AUNSaveVideo.py` slimmed to the node class (helper nodes moved out; dead file-local mappings removed).
- `misc.py` is helpers-only: dead unregistered `JNodes_*` classes removed.
- `docs/ARCHITECTURE.md` refreshed for the new layout.

### Fixed

- Frontend ≥ v1.53.4 sent hidden STRING widget values (e.g. `AUNMultiUniversal` slot labels) as `{}` in the prompt: our `graphToPrompt` shim now only injects primitives, falls back to the `properties._aun_values` snapshot, and never injects `{}` objects. Reported upstream as ComfyUI_frontend #17007; root cause was in our shim.

### Notes
## [2.28.0] - 2026-09-04

### Added

- New `docs/ARCHITECTURE.md`: helper→consumer matrix (Python + JS), family clusters, and "start here" pointers for new nodes.
- New `tools/audit_js_utils.py --fail-on-missing` guardrail: flags local redefinitions of shared `web/` utilities.

### Changed

- JS dedup: 14 frontend files now import `getWidget`, `isCompact`/`setCompact`, `matchesTarget`, `getAllGraphs`, `findNodeById`, `parsePositiveInt`, and `isNodeCollapsed` from `web/index.js` instead of carrying local copies. Deliberately different locals are marked with `NOTE: local <name> kept intentionally` comments.

### Fixed

- `AUN_titles_toggle.js`: removed 4 inline `getAllGraphs` copies and a duplicate `matchesTarget`, both now shared.
## [2.27.0] - 2026-09-04

### Added

- AUNMultiUniversal: append a trailing backtick to a slot label (e.g. `FaceID``) to hide it from the `Labels` output while the slot still controls its nodes and `Switch N` output normally.

### Fixed

- AUNShowAnyMulti / AUNPassthroughAnyMulti: reset node width (min 300) and height from computed size on first load instead of only ever growing the height.
- AUNMultiUniversal / AUNMultiGroupUniversal: switch "on" label falls back to "Active 🟢" instead of a bare emoji.

### Notes

- Documented the ComfyUI frontend v1.53.4+ `STRING` widget serialization issue (prompt `inputs` sent as `{}`; works on v1.51.9) in `docs/frontend-widget-serialization-issue.md`. Reported upstream as ComfyUI_frontend #17007. No code changes made for it pending an upstream fix.
## [2.26.0] - 2026-08-31

### Changed

- Rolled back the Nodes 2.0 / Vue frontend work (Vue ports, `aun-compat.js`/`aun-settings.js` shims) to a stable legacy baseline.
- Re-applied two general fixes on top of `v2.24.0`: compact-overlay hiding for natively collapsed LoRAs-by-Prompt-Index nodes, and Show-Any-Multi settings restore from `_aun_values` with full `widgets_values` serialization.

### Notes

- If upgrading from the Nodes 2.0 / Vue frontend release (`2.25.0`–`2.25.1`) and stale `web/vue/`, `web/aun-compat.js`, and `web/aun-settings.js` remain in the install folder, these are inert leftovers of that work and can be safely deleted.

## [2.24.0] - 2026-08-28

### Added

- AUNPresetManager: scan-and-load preset manager with keyword matching, live-setup dialog, preset1 auto-run, expandable scrollable footer with draggable scrollbar, and compact mode with auto-title.
- AUNApplyPresetToNode: queue-time value application with local preview footer, `only_widgets` wildcard filter, `aliases` source=target mapping, and compact mode.
- Live preview footer on Preset Manager — changing preset number or settings instantly shows the stored values without waiting for a run.

### Changed

- Replaced AUNAutoPopulatePresets with the two-node preset architecture (Preset Manager + Apply Preset To Node).
- Collapse Connections SKIP_CLASSES updated to include the new preset nodes.

### Removed

- AUNAutoPopulatePresets and all related frontend code (setup dialog, widgets modal).

### Notes

- Workflows using AUNAutoPopulatePresets will show it as missing on load; rebuild with the new nodes.
## [2.23.0] - 2026-08-27

### Added

- AUNAutoPopulatePresets: new node for auto-populating preset configurations.
- Widget value persistence for universal/group multi-nodes (via `aun_persistence_shared.js`).

### Changed

- AUNMultiGroupUniversal/AUNMultiUniversal: moved most inputs from required to optional for better workflow flexibility.
- Bookmark Jump: improved button deduplication and graph ID tracking for visibility.

### Fixed

- All Graph button deduplication when both aun-comfyui-nodes and aun-node-control are active.

### Notes

- Added `opencode.json` for agent configuration.
## [2.22.0] - 2026-08-21

### Added

- AUN Bookmark Jump: draggable canvas buttons that simulate keypresses to jump to AUN Bookmark nodes. Buttons track canvas position (world coordinates), auto-populate labels from bookmark node titles, support rename/change key/remove via right-click context menu. "+" button in menu bar with ComfyUI Settings toggle to hide it.

### Changed

- AUNUniversalInstant: added `__aun_remoteCollapse` method for remote control from AUNCollapseConnectionsController. Collapse toggle now properly restores slot labels when disabling collapse.

### Fixed

### Notes

- Removed AUNBookmarkButton node (replaced by frontend-only Bookmark Jump extension).

## [2.21.0] - 2026-08-20

### Added

- AUNKeywordPresetSelector: keyword-matched preset selector with compact mode, footer overlay, and right-click menu controls.
- AUNKeywordFaceIDSettings: keyword-matched FaceID/IPAdapter settings selector with compact mode, preset_number output, and match_keywords toggle.
- Collapse connections: subgraph nodes are now skipped by All Graph and double-click collapse to prevent interference with ComfyUI's subgraph expand/collapse.

### Changed

- AUNKeywordFaceIDSettings: removed separate default settings block; manual_preset (1-6) always selects the active bundle. Replaced manual_priority with match_keywords (Yes/No) toggle. Added preset_number output.
- Overlay positioning now uses app.canvas?.graph instead of app.graph so overlays correctly hide when entering subgraphs.
- Collapse slot label restore: replaced delete slot.label with proper restore from backup across AUNTextIndexSwitch3, AUN_global_collapse_connections, and AUN_inputs_basic_collapse_connections.

### Fixed

- AUNInputsBasicSwitch widget names (mode, sampler, index, range) no longer blanked by collapse_connections — applyCollapseSlotLabels now only affects output slot labels.
- computeSize override in AUNTextIndexSwitch3 uses try/finally to prevent widgets_start_y corruption on exception.
- Compact/divider overlays hide instead of being destroyed for nodes outside the current graph.
- Compact overlay data structures changed from WeakMap to Map for reliable iteration.

### Notes
## [2.20.0] - 2026-08-17

## [2.20.0] - 2026-08-17

### Added

- AUNInputsDiffusersBasic: 9 optional override input sockets (`diffusion_input`, `clip_input`, `vae_input`, `clip_type_input`, `sampler_input`, `scheduler_input`, `cfg_input`, `steps_input`, `seed_input`) with case-insensitive filename resolution and `IS_CHANGED` for forced re-execution.
- AUNTextIndexSwitch5Diffusers: diffusers variant of Text Index Switch 5 that parses diffusers-specific `key=value` tokens (`diffusion_name`, `clip_name`, `vae_name`, `clip_type`) and outputs each as a typed value. Editor popup provides dropdown selectors for diffusion model, CLIP, VAE, and CLIP type files.

### Changed

### Fixed

### Notes

## [2.19.0] - 2026-08-17

### Added

- AUNInputsBasicSwitch: fuses a text index switch with Inputs Basic into a single node — select one of up to 20 text slots and load the checkpoint, latent, and sampler settings in one place. Selected text is scanned for `key=value` tokens (`model`, `sampler`, `scheduler`, `cfg`, `steps`, `seed`) which override matching loader widgets and are removed from the text output.

### Changed

- AUNTextIndexSwitch3 compact mode refactor: param output sockets converge to a single dot and node height shrinks to fit visible content.
- AUNInputsBasicSwitch integrated into collapse connections, index selected indicator, and resolution overlay systems.

### Fixed

### Notes

## [2.18.0] - 2026-08-16

### Added

- AUNTextIndexSwitch5: like Text Index Switch 4 but also scans the selected text for `key=value` tokens (model, sampler, scheduler, cfg, steps, seed), outputs each as a typed value that can feed downstream nodes, and removes those tokens from the text output. In compact mode the param outputs converge to a single dot below the text/label/index outputs.
- AUNInputsBasic: optional `model_input`, `sampler_input`, `scheduler_input`, `cfg_input`, `steps_input`, and `seed_input` sockets that override the matching widget values when connected. Checkpoint names are resolved case-insensitively against installed checkpoints (falls back to the widget value if no match).

### Changed

- AUNInputsBasic collapse mode now converges input slots together with outputs and shrinks the node height accordingly.
- AUNTextIndexSwitch3/4/5 compact mode: param output sockets converge to a single dot at the slot below the index output, and the node height shrinks to fit the visible content.

### Fixed

### Notes
## [2.17.0] - 2026-08-11

### Added

- Collapse Connections Controller: new 'All Graph' run-bar button in ComfyUI's top action bar (toggleable via Settings → AUN). It is the only whole-graph control and collapses every eligible node in the graph directly, with or without a controller on the canvas.

### Changed

- Collapse Connections Controller: the whole-graph `AllNodes`/`AllGraph` control is removed from the node entirely (use the 'All Graph' run-bar button instead). `AllSwitch` stays a boolean toggle with clearer labels (`All slots`/`Individual slots`) and tooltip.
- Collapse Connections Controller: the 'All Graph' off behavior setting is removed — the run-bar button simply expands all eligible nodes again when turned off.

### Fixed

### Notes
## [2.16.0] - 2026-08-11

### Added

- AUN Collapse Connections Controller (`AUNCollapseConnectionsController`): control the 'collapse connections' behavior (compact socket lines) for individual nodes targeted by Node ID. Modeled on the AUN Node Controller: up to 20 slots (`label_i`, `targets_i`, `switch_i`) plus an `AllSwitch`. Slot toggles now apply **instantly** on the canvas (like the double-click/right-click toggle) and slot switches auto-sync to the real collapse state of their targets. Has its own compact mode (double-click the node body or right-click → AUN: Compact mode) and can also drive AUN nodes that ship their own collapse-connections renderer. Requires the experimental 'Global collapse connections' setting to be enabled; while it is off the node shows a persistent warning overlay on its body.
- AUN Collapse Connections Controller: new `AllNodes` (All Graph) toggle that hides connections for every node in the graph with 2+ connection slots at once, overriding the slot switches while on. New setting "Collapse Connections Controller: 'All Graph' off behavior" (Settings → AUN) chooses whether turning it off returns to slot control or expands everything.

### Changed

- Collapse Connections Controller: targeting is now by Node ID only (the `target_type_i` widget was removed) — matches how node IDs are referenced everywhere else in the pack, and avoids title ambiguity. IDs are comma-separated.

### Fixed

- Collapse Connections Controller: remote collapse/expand of AUN nodes no longer overrides user-set node sizing. Remote toggles now mirror each AUN node's own collapse behavior — AUNSaveImage / AUNSaveImageV2 and AUNShowAnyMulti / AUNPassthroughAnyMulti keep their user-set height, while the AUN Inputs and AUN KSampler nodes still shrink/expand natively.

### Notes
## [2.15.0] - 2026-08-09

### Added

- AUN Scan And Show Widgets (`AUNScanAndShowWidgets`): new "Select Widgets" picker — a searchable multi-select dropdown on the node body that whitelists exactly which widgets are shown/output. Selection is populated live from the scanned node, overrides Include patterns while active (Exclude still applies), and clears when the node identifier changes.

### Changed

### Fixed

### Notes
## [2.14.0] - 2026-08-08

### Added

- AUN Scan And Show Widgets (`AUNScanAndShowWidgets`): scan any node by ID/title, display widget values as overlay cards, and provide up to 350 dynamic ANY-type output slots. Features filter modal (include/exclude wildcard patterns), collapse connections, type badge toggle, and max value length control.

### Changed

- Removed `AUNScanNodeWidgets` (superseded by `AUNScanAndShowWidgets`)

### Fixed

### Notes

## [2.13.4] - 2026-08-07

### Added

- Collapse connections support for LoRA nodes: `AUNRandomLoraModelOnly`, `AUNRandomLoraModelOnlyMulti`, `AUNLoRAsByPromptIndex`, `AUNLoraStackWithTriggers`, `AUNLoraStackWithTriggersModelClip`
- Collapse connections support for Universal controller nodes: `AUNMultiUniversal` (Node Controller), `AUNMultiGroupUniversal` (Group Controller)
- Right-click menu entry "Collapse Connections" / "Show Connections" on supported nodes (independent of compact mode)

### Changed

### Fixed

### Notes

- Collapse connections is a per-node toggle via right-click menu only (not double-click)
- Same property key `collapse_connections` used across all supported nodes
- Supported nodes excluded from global collapse extension via SKIP_CLASSES

## [2.13.3] - 2026-08-06

### Added

### Changed

### Fixed

- Image slider comparer height regression: collapse/expand no longer restores height correctly after manual resize decrease was enabled. Added resize-handle drag detection (`__aun_cmp_resizing` flag) so `computeSize` skips the `Math.max(userH)` guard only during active drags, allowing decrease while preserving collapse/expand restoration.
- Resize detection now uses correct LiteGraph properties (`node_over` instead of `node_under_mouse`, `resizing_node` as fallback).

### Notes

## [2.13.2] - 2026-08-06

### Added

### Changed

### Fixed

- Slot labels appearing blank after restart on KSampler v3, Inputs Basic, Manual Auto Image Switch, Save Image, and Global Collapse nodes. Root cause: label save used truthy check (`slot.label &&`) which failed when `slot.label` was `undefined` (slots using `slot.name` for display), and restore tried to set the saved value instead of deleting the override to fall back to `slot.name`.
- Image slider comparer node height could not be decreased manually. `computeSize` enforced the saved user height as an absolute minimum via `Math.max`, preventing the user from dragging the node shorter.

### Notes

## [2.13.1] - 2026-08-06

### Added

### Changed

- Global Collapse Connections: renamed setting to "⚠ EXPERIMENTAL — Global collapse connections (compact socket lines)" with prominent warning about potential clashes with core nodes and third-party custom node packs.
- Global Collapse Connections: README updated with experimental warning.

### Fixed

- Global Collapse Connections: slot labels no longer overwritten on every frame draw, which broke the built-in "Rename Slot" feature (right-click slot dot). Labels are now saved before hiding and correctly restored when uncollapsing.
- Global Collapse Connections: feature is now fully inert when disabled — no hooks installed on any nodes, no labels modified, no double-click or context menu interference.
- Global Collapse Connections: labels now correctly preserved across collapse/uncollapse toggles.
- Collapse Connections (all variants): fixed the same label overwrite issue in AUN KSampler, AUN Save Image, AUN Manual/Auto Image Switch, and AUN Inputs Basic collapse extensions.

### Notes

- This is a patch release fixing regressions introduced by the global collapse connections feature in v2.13.0.

## [2.13.0] - 2026-08-06

### Added

- Global Collapse Connections: a ComfyUI setting (Settings → AUN) that enables per-node collapse connections on any non-AUN node via double-click or right-click menu. AUN nodes with their own Collapse Connections or Compact Mode are excluded. Persists across F5 and tab switches. User-set node sizes are preserved.

### Changed

### Fixed

### Notes

## [2.12.1] - 2026-08-05

### Added

- AUNImageSliderComparer Slide mode: right-click menu now offers "Slider Mode" toggle to switch between Drag (click and drag) and Slide (hover to scrub) interaction modes.

### Changed

- Updated AUNImageSliderComparer description and documentation to reflect Drag/Slide mode options.

### Fixed

- AUNImageSliderComparer Slide mode: corrected clip direction so the right image appears from the left and expands rightward as the slider moves (was revealing from the opposite edge).

### Notes

## [2.12.0] - 2026-08-04

### Added

- Example workflow PNGs and JSONs for: Inputs, SavePipeline, Prompts, ImageSliderComparer, KSamplerPlus, ShowAnyMulti
- Before/after collapse-connections comparison images in README
- `tools/embed_workflow_png.py` for embedding ComfyUI workflow JSON into PNG files
- Updated CONTRIBUTING.md with node-docs audit instructions

### Changed

- Reorganized prompt-related nodes from `AUN Nodes/Text` and `AUN Nodes/Utility` into a dedicated `AUN Nodes/Prompts` category: AUNAddToPrompt, AUNAddToPromptMulti, AUNMultiNegPrompt, AUNPromptCycler, AUNRandomIndexSwitch, AUNRandomTextIndexSwitch, AUNRandomTextIndexSwitchV2, AUNTextIndexSwitch, AUNTextIndexSwitch3, AUNTextIndexSwitch4, AUNWildcardAddToPrompt
- Added input tooltips and DESCRIPTION to AUNRIFE and AudioInputOptions nodes

### Fixed

### Notes

- All new workflow PNGs have ComfyUI workflow JSON embedded for drop-load compatibility
## [2.11.0] - 2026-08-02

### Added

- New `AUNRIFE` ("RIFE Frame Interpolation") node: generates intermediate frames between input frames using RIFE (Real-Time Intermediate Flow Estimation) v4.7. Takes a batched IMAGE tensor and a `multiplier` (2–10) to produce smoother slow-motion or higher frame-rate sequences. Model weights (`rife47` / `rife49`) are downloaded from HuggingFace to `ComfyUI/models/rife` on first use; an optional `ensemble` mode runs the model twice and averages results for better quality. Extracted and adapted from the ComfyUI_Fill-Nodes pack.

### Changed

### Fixed

### Notes
## [2.10.0] - 2026-08-02

### Added

- New `AUNImageSliderComparer` ("AUN Image Slider Comparer") node: compares up to five named pairs of images with a draggable slider. Each input socket is labelled with the name of the connected output slot, batched images are matched by index (a single-frame shows to both sides), and Pair plus Frame dropdowns select which pair and frame to view. The node title and an in-node header always show the active pair. Inputs accept either a batched tensor or a list of frames (e.g. a source node with `output_is_list` enabled). The header shows each side's dimensions; right-click offers open/download of the current frame; a `save_active` toggle saves the displayed frame into the output folder with a configurable prefix.

### Changed

### Fixed

- Fixed AUNSaveImage / AUNSaveImageV2 "Preview Mode": hidden widgets (`save_active`, `prefix`, etc.) no longer reappear after a page reload or tab switch — the collapsed widget state is now re-applied after the graph is configured.
- Fixed AUNSaveVideo / AUNSaveVideoV2: the inline media preview now follows the node's native collapse control and is dropped when the node scrolls off-screen (previously left floating at the old viewport position).

### Notes
## [2.9.0] - 2026-07-31

### Added

- New `AUNLoRAsByPromptIndex` ("LoRAs by Prompt Index") node: a multi-prompt LoRA loader (up to 20 prompts x 3 slots each, with per-slot model/clip strength, trigger words, and enable toggles) driven by a `prompt_index` input. It is a fully independent successor to `AUNRandomLoraModelOnlyMulti` (kept for backwards compatibility) and adds a no-empty-slots display — empty LoRA dropdowns are hidden in full mode, so only configured LoRAs appear (purely cosmetic; execution is identical). Its Setup dialog shows each prompt's configured slots with a single "+ Add LoRA" row to fill the next empty slot. Range/Random selection is supplied by whichever upstream node drives `prompt_index`.

### Changed

### Fixed

### Notes
## [2.8.3] - 2026-07-29

### Added

- OUTPUT_NODE attribute added to AUNPassthroughAnyMulti class

### Changed

- Enhanced label assignment in updateInputLabels and updateOutputLabels functions
- Refactored computeSize function and removed unused SIZE_KEY logic

### Fixed

- Fixed computeSize function to correctly handle width based on properties
- Fixed computeSize function to correctly handle height and remove redundant setSize calls

### Notes
## [2.8.2] - 2026-07-26

### Added

### Changed

- AUNPassthroughAnyMulti outputs now return STRING type with text summaries instead of raw passthrough — useful for feeding names, paths, or dimension strings to downstream text/path nodes
- IMAGE output includes caption (up to 4 words) and dimensions (e.g. "Load Image 1344 x 768")

### Fixed

### Notes

- Removed dangerous connection warning system (no longer relevant since outputs are always STRING)
## [2.8.1] - 2026-07-26

### Added

- New node: `AUNPassthroughAnyMulti` — passthrough node with up to 20 autogrow inputs, collapse connections, mirrored output labels, and inline overlay display
- Configurable max value length with truncation and hover tooltips for Show Any Multi
- Crash warning toast when connecting MODEL/CLIP/VAE outputs to Show Text nodes — prevents confusing WebSocket serialization crashes
- `_sanitize_for_json` to ensure JSON-safe output from any input type

### Changed

- Model/CLIP/VAE filenames now shown in Show Any Multi display instead of raw object names

### Fixed

- Manual node resize height no longer lost when connecting/disconnecting slots
- WebSocket crash when downstream nodes (e.g. ShowText|pysssss) receive Model/CLIP/VAE types via passthrough

### Notes
## [2.8.0] - 2026-07-25

### Added

- New node: Show Any Multi (`AUNShowAnyMulti`) — universal "show any" node that shows text, numbers, images, Model, Clip, VAE, etc. (with standard ComfyUI socket colors) and inline image previews for IMAGE inputs. Accepts up to 20 autogrow inputs. Features a collapse connections mode, and a right-click toggle to show/hide type badges.

### Changed

### Fixed

- **Height preservation on F5**: Node height now correctly persists across workflow reloads by overriding `computeSize()` during graph loading with a saved-height floor, then restoring the original after the initial resize pass completes.
- **Slot labels with collapsed source nodes**: Fixed slot name reading when the source node has collapsed connections — now reads `outSlot.name` directly instead of `outSlot.label` (which collapse handlers poison to `" "`).

### Notes
## [2.7.3] - 2026-07-12

### Added

- New `__init__.py` import and `web/AUNShowMultiText.js` extension for the **AUNShowMultiText** node — displays multi-line overlay text constrained within the node body.

### Changed

### Fixed

- **Widget name disappearing on collapse toggle**: Fixed `onDrawForeground` in `web/AUN_ksampler_collapse_connections.js`, `web/AUN_save_image_collapse_connections.js`, and `web/AUNShowMultiText.js` to skip `slot.label` deletion for widget-linked inputs, preserving widget display names after toggling collapse mode.
- **AUNShowMultiText overlay containment**: Overlay content now stays within node bounds (uses `getContentYOffset` helper, clamps to `Math.max(0, …)`, hides when available space < 20px).
- **AUNShowMultiText no auto-resize**: Removed all `computeSize` override and auto-resize logic — node height is never changed by text content or collapse toggle.
- **AUNShowMultiText collapse toggle preserves height**: Toggle only flips property + redraws canvas; no `setSize` or `computeSize` override on toggle.

### Notes

## [2.7.2] - 2026-07-10

### Fixed

- **Preview Mode infinite recursion**: Fixed critical bug in `web/AUN_save_image_collapse_connections.js` where `_origComputeSize` captured the overridden `computeSize` instead of the original, causing infinite recursion when the node was not in Preview Mode. This prevented workflows with AUNSaveImage/AUNSaveImageV2 nodes from loading correctly.
- **Preview Mode node resize**: Fixed missing `setSize()` calls in `toggle()` and `loadedGraphNode` so the node visually resizes when entering/exiting Preview Mode instead of keeping full height with hidden widgets.

## [2.7.1] - 2026-07-09

### Added

- **Preview Mode** for AUN Save Image V2 (and legacy AUN Save Image). Double-click or right-click → "Preview Mode" to hide all widgets and show only the image preview. Right-click → "Show Controls" to restore widgets. Node size stays frozen during preview mode.
- New `web/AUN_save_image_collapse_connections.js` extension.

## [2.7.0] - 2026-07-08

### Added

- New `web/AUN_inputs_basic_collapse_connections.js` extension: **Collapse Connections** mode for all AUN Inputs nodes (`AUNInputs`, `AUNInputsBasic`, `AUNInputsRefine`, `AUNInputsRefineBasic`, `AUNInputsDiffusers`, `AUNInputsDiffusersBasic`, `AUNInputsDiffusersRefineBasic`, `AUNInputsHybrid`). Double-click or right-click → "Collapse Connections" to hide output labels and converge all output connection lines to a single point, reducing node height while preserving connections.
- AUN Inputs node descriptions now document the Collapse Connections feature.
- README.md: new "Collapse Connections" section with toggle instructions and usage notes.

### Fixed

- `web/tooltip.js`: ghost tooltips from stale (deleted) nodes — stale-node check in mousemove loop skips and prunes entries for nodes no longer in `app.graph._nodes`.
- `web/tooltip.js`: tooltips no longer obscure LoRA dropdown popups — mousemove handler returns early when `.AUN-lora-dropdown-popup` is present in the DOM.
- `web/tooltip.js`: tooltips hide on pointerdown (click suppression) — capture-phase `document` listener + 400ms `clickSuppress` cooldown prevents tooltip from obscuring dropdown overlays.
- `web/tooltip.js`: `comboWidgets` map now cleared on graph sync to remove stale entries from deleted nodes.

## [2.6.0] - 2026-07-06

### Added

- New `web/tooltip.js` module: canvas-based hover tooltip system that shows the full selected value for combo/dropdown widgets across all nodes; works with canvas-rendered widgets (modern ComfyUI frontend) via `setupComboWidgetTooltips`/`teardownComboWidgetTooltips`; uses `app.canvas.graph_mouse` coordinate conversion for hit detection.
- ComfyUI Settings toggle `AUN.ComboTooltip.Enabled` to enable/disable combo widget value tooltips.
- Hover tooltips on LoRA dropdown labels and triggers in `aun_lora_dropdown_shared.js`, showing full LoRA path and formatted name via `import { showTooltip, hideTooltip, formatLoraTooltip } from "./tooltip.js"`.

### Changed

- `AUN_lora_stack_with_triggers.js`, `AUN_lora_stack_with_triggers_model_clip.js`, `AUN_random_lora_multi.js`: removed native `title` attributes from LoRA label containers (replaced by custom tooltip popups).

## [2.5.0] - 2026-07-04

### Added

- New node: `AUNAnyIndexSwitch` — dynamic input labeling with "Node Title" / "Slot Label" modes; auto-label updates on connection/disconnection and title-change polling.
- New shared module: `AUNResolutionHelper` — centralized aspect ratio resolution with ratio-based presets (1:1, 16:9, etc.), megapixels targeting, and multiple-of rounding.
- New shared module: `web/aun_lora_dropdown_shared.js` — clickable LoRA label dropdowns with tree/folder browser in compact overlays.
- `AUNGetConnectedNodeTitles`: `visible_inputs` widget (1-10) to control displayed input sockets with dynamic socket management and connected-link confirmation dialog.
- All Inputs nodes (`AUNInputs`, `AUNInputsBasic`, `AUNInputsDiffusers`, `AUNInputsDiffusersBasic`, `AUNInputsDiffusersRefineBasic`, `AUNInputsHybrid`, `AUNInputsRefine`, `AUNInputsRefineBasic`): `megapixels` and `multiple` widgets for ratio-based resolution calculation.
- `AUNLoraStackWithTriggers`: `selected_LoRAs` passthrough input/output that generates `<lora:filename:strength>` tags.
- `AUNImageLoadResize`: `OUTPUT_NODE = True` with `width`/`height` instance attributes exposed.
- `AUNGetConnectedNodeTitles` Python backend: lazy evaluation support on optional inputs.

### Changed

- All 8 Inputs nodes: refactored to use shared `AUNResolutionHelper` instead of duplicated preset maps and inline dimension logic; aspect ratio options now include ratio modes (1:1, 16:9, etc.) alongside fixed presets.
- Resolution overlay (`web/AUN_inputs_resolution_overlay.js`): extended to cover all 8 Inputs nodes (was `AUNInputsBasic` only); now reads resolved width/height from `app.nodeOutputs` post-execution for accurate display with `api.status` listener.
- `AUNGetConnectedNodeTitles` frontend: complete rewrite with dynamic socket count (1-10), auto-label updates, title-change polling, and `selected_title` output preservation on socket changes.
- `AUNLoraStackWithTriggers`: return types reordered — `selected LoRAs` added between MODEL and labels; `prompt` output removed.
- LoRA stack compact overlays (`AUNLoraStackWithTriggers`, `AUNLoraStackWithTriggersModelClip`, `AUNRandomLoraModelOnlyMulti`): LoRA labels now clickable with dropdown tree browser via `makeLoraLabelClickable`.
- `AUN_add_to_prompt_multi` compact mode: footer rendering uses `x0`/`x1` bounds for consistent padding; font size normalized to 12px; background changed to semi-transparent black.
- `AUN_wildcard_add_to_prompt`: increased compact mode padding (bottom padding 30→68) and maxHeight (42→60px) for better text display.

### Fixed

- `AUNLoraStackWithTriggers` / `AUNLoraStackWithTriggersModelClip`: LoRA basename extraction regex corrected (`.+$` → `\.[^.]+$`) to properly strip file extensions.
- Resolution overlay linked value read: uses `origin_slot` instead of hardcoded index 0; `parseFloat` instead of `Number` for numeric conversion.
- `AUNLoraStackWithTriggers` / `AUNLoraStackWithTriggersModelClip`: empty lora value string (`""`) now correctly treated as "None".
- `AUNGetConnectedNodeTitles` `IS_CHANGED` now always returns `time.time()` to force re-execution.

### Notes
## [2.4.3] - 2026-06-27

### Added

- `AUNAddToPromptMulti`: `forceInput` on `master_prompt` widget, tooltip text, resolved prompt footer in compact mode showing addon-only output text via `onDrawForeground`
- `AUNTextIndexSwitch3`: capped minimum/maximum widgets for `AUNTextIndexSwitch4`

### Changed

- `AUNAddToPromptMulti`: `master_prompt` parameter defaults to `None` instead of `""`; output returns UI dict with `addon_only` prompt alongside `result` tuple; final prompt separator changed from `", "` to `" "`; `IS_CHANGED` always returns `time.time()` to force re-execution on every queue (avoids stale cache on mode changes)
- `AUNWildcardAddToPrompt`: `populated_text` hidden/cleared when mode is `off`, restored when switching to `on`/`random`

### Fixed

- `AUNTextIndexSwitch3`: preserve existing widget options object when updating index `max`/`min` (avoid replacing shared reference that could break other node type options)
- `AUNLoraStackWithTriggers` / `AUNLoraStackWithTriggersModelClip`: drag-drop reorder no longer clears trigger words mid-swap via `__AUN_stackSwapping` guard flag
- All LoRA nodes (`AUNRandomLoraModelOnly`, `AUNRandomLoraModelOnlyMulti`, `AUNLoraStackWithTriggers`, `AUNLoraStackWithTriggersModelClip`): changing a LoRA selection now clears associated trigger words from that slot
- `AUNLoraStackWithTriggersModelClip`: `resolveStackTriggersForDisplay` returns `null` when `apply_stack` is off, hiding trigger words from overlay footer
- `AUNRandomLoraModelOnly` / `AUNRandomLoraModelOnlyMulti`: `resolveTriggersForDisplay` returns `null` when `apply_lora` is off

### Notes
## [2.4.2] - 2026-06-19

### Added

- New `docs/example_workflows/` folder with embedded workflow PNG and standalone JSON demonstrating PromptCycler + Random Multi-LoRA.
- New `#### LoRA` sub-section in README between File Management and Image; moved Extract Power LoRAs, Random LoRA Model Loader, Random Multi-LoRA Model Loader, and LoRA Stack With Triggers Model Clip out of Utility.

### Changed

- README grammar/spelling fixes and subject-verb agreement corrections.
- Added "Prompt Cycling with Multi-LoRA Selection" example workflow section.
- Removed "(Experimental)" tag from Random Multi-LoRA Model Loader in README.

### Fixed

- `AUNTextIndexSwitch3` compact mode text edit popup now positions near the node instead of centered on the screen.

### Notes

## [2.4.1] - 2026-06-17

### Added

- Registered `AudioInputOptions` node in `__init__.py` (was defined in `AUNSaveVideo.py` but never exposed to the node registry).

### Changed

- Moved LoRA nodes (`AUNLoraLoaderModelOnlyFromString`, `AUNLoraStackWithTriggers`, `AUNLoraStackWithTriggersModelClip`, `AUNRandomLoraModelOnly`, `AUNRandomLoraModelOnlyMulti`, `AUNRandomModelBundleSwitch`) from `AUN Nodes/Utility` to `AUN Nodes/Loras` for better menu organization.
- Moved `AUNKSamplerPlusV2` from `AUN Nodes/Sampling` to `AUN Nodes/Deprecated/KSampler`.
- Moved `AUNSaveImage` from `AUN Nodes/Image` to `AUN Nodes/Deprecated/Image`.
- Moved `AUNSaveVideo` and `AUNSaveVideoV2` from `AUN Nodes/Video` to `AUN Nodes/Deprecated/Video`.
- `AUNSaveImage` display name: "(Legacy)" → "(Deprecated)".
- `AUNSaveVideo` display name: "(Legacy)" → "(Deprecated)".
- `AUNSaveVideoV2` display name: "(Recommended)" → "(Deprecated)".
- `AUNSaveImageV2` display name: removed "(Recommended)" tag.
- `AUNBoolean` display name: "Boolean" → "Random Boolean".
- `AUNKSamplerPlusV2` display name: now tagged "(Deprecated)".
- `AUNKSamplerPlusv4` display name: "KSampler Plus V4" → "AUN KSampler 2-Model".
- `AUNRandomLoraModelOnlyMulti` display name: removed "(Experimental)" tag.
- `JoinVideosInDirectory` display name: now tagged "(Deprecated)".
- Updated descriptions on `AUNKSamplerPlusv3`, `AUNKSamplerPlusv4`, and `AUNRandomLoraModelOnlyMulti`.
- Major README.md rewrite with friendlier language, better explanations, and deprecation callouts.

### Fixed

- `AudioInputOptions` category set to `AUN Nodes/Deprecated/Video` (was missing a category).

### Notes

## [2.4.0] - 2026-06-14

### Added

- **LoRA Info dialog**: Per-image CivitAI metadata (seed, steps, CFG, sampler, model, prompts) shown on previews.
- **LoRA Info dialog**: Trained words show source indicators — `[C]` for CivitAI and `[M]` for metadata with color-coded badges.
- **LoRA Info dialog**: Editable user fields section with Strength Min, Strength Max, and Additional Notes; values persist to `{lora}.aun-info.json` sidecar via Save/Cancel buttons.
- **LoRA Info dialog**: Video preview support with `preload="metadata"` and `playsinline`.
- **LoRA Info dialog**: Cancel button alongside Save edits during inline editing.

### Changed

- **LoRA Info dialog**: Local + remote previews merge (deduped by `src`, up to 6 total) instead of OR replacement.
- **LoRA Info dialog**: Previews displayed in a 2-column grid, positioned below user fields section.
- **LoRA Info dialog**: Metadata section starts collapsed with matching button text ("▾ Less..." / "▸ More...").
- **LoRA Info dialog**: Larger fonts, more padding, wider cards for metadata pills.
- **AUNMultiGroupUniversal / AUNMultiUniversal**: `show_AllSwitch` now hides the "All Groups" master toggle in compact groups mode (individual per-group toggles remain visible).

### Fixed

- **LoRA Info dialog**: Name field no longer skipped when title equals filename stem.
- **LoRA Info dialog**: Strength Min/Max fields always appear even without CivitAI data.
- **LoRA Info dialog**: Saving cleared Name/Notes values now persists correctly (empty string stored instead of `null`).
## [2.3.0] - 2026-06-14

### Added

- New node: **AUNStringListBuilder** — compile up to 20 multiline strings into an `AUN_STRING_LIST` with dynamic input visibility; node auto-resizes based on `num_inputs`.
- New node: **AUNStringListIndex** — select a string from an `AUN_STRING_LIST` by 1-based index.
- Added `"Mute+Collapse"` mode to **AUNMultiUniversal** and **AUNMultiGroupUniversal** — mutes then bypasses target nodes, bypassing collapse for a clean canvas.
- Added `show_AllSwitch` toggle widget to **AUNMultiUniversal** and **AUNMultiGroupUniversal** — keeps the AllSwitch visible even in compact mode.
- Added `slot_count` widget to **AUNMultiBypassIndex** and **AUNMultiMuteIndex** — control how many of the 20 node ID sets are active; unused slots are hidden.
- Expanded **AUNMultiMuteIndex** from 10 to 20 node ID sets, matching AUNMultiBypassIndex.

### Changed

- **AUNMultiBypassIndex** now clears mute state before applying bypass, ensuring nodes don't remain muted after being bypassed.
- **AUNMultiMuteIndex** now clears bypass state before applying mute, ensuring nodes don't remain bypassed after being muted.
- Simplified canvas transform monitor in LoRA stack JS extensions — removed unstable-frame detection in favor of direct event listeners on the DOM canvas.
- Added scrollable footer styling to **AUNLoraStackWithTriggersModelClip** compact overlay.
- Deleted legacy JS files (`AUNMultiBypassIndex.js`, `AUN_multi_bypass_index_instant.js`) — functionality consolidated into backend.

### Fixed

### Notes
## [2.2.22] - 2026-06-10

### Fixed
- Fixed `AUNRandomLoraModelOnlyMulti` compact mode label overlay not updating during Random/Increment/Range execution — `traceLinkValue` now respects `__AUN_lastExecutedIndex` from the execution event rather than the stale widget value.

### Notes

## [2.2.21] - 2026-06-10

### Added
- Added per-slot enable/disable toggles to `AUNRandomLoraModelOnlyMulti` compact mode — disabled slots are skipped during execution and their trigger words are excluded from the combined output.

### Changed
- Reordered label resolution in `AUNRandomLoraModelOnly` compact mode Select mode to prefer the widget value over the execution index, ensuring the displayed label matches what the user sees selected.
- Reordered upstream label lookup in `AUNRandomLoraModelOnlyMulti` to check switch/index widget values before falling back to cached execution outputs.

### Fixed
- Fixed trigger de-duplication in `_combine_trigger_and_base` across all four LoRA nodes (`AUNLoraStackWithTriggers`, `AUNLoraStackWithTriggersModelClip`, `AUNRandomLoraModelOnly`, `AUNRandomLoraModelOnlyMulti`) — now deduplicates across both trigger words and base prompt together instead of only within trigger words.
- Fixed `AUNTextIndexSwitch3` compact mode index widget update so `AUNTextIndexSwitch4` nodes in compact mode now correctly update their index widget visual state.

### Notes
## [2.2.20] - 2026-06-09

### Added

### Changed

- **Completely rewrote `AUNAddToPromptMulti` compact mode overlay** from a DOM-based approach (HTML elements injected into the page) to a native canvas-based rendering system using `onDrawForeground`. This eliminates DOM overlay positioning issues, flickering, and synchronization problems with canvas pan/zoom operations. The new implementation draws mode badges, addon labels, and order badges directly on the node canvas with proper hit-area detection via `onMouseDown`.

### Fixed

### Notes

## [2.2.19] - 2026-06-07

### Added

- Added `hide_preview` toggle to `AUNImageSingleBatch3` — when enabled, suppresses the image preview in the ComfyUI UI while still returning the image tensor for downstream nodes.
- Added frontend extension `web/AUN_image_single_batch_hide_preview.js` to handle preview hiding and display the loaded filename in a styled text widget with ellipsis truncation.

### Changed

- Refactored `AUNImageSingleBatch3` to inherit from `PreviewImage`, enabling native ComfyUI image preview infrastructure and consistent output behavior via `OUTPUT_NODE = True`.
- Updated `AUNImageSingleBatch3` to always return structured UI/result payloads (consistent with ComfyUI output-node conventions), replacing the previous bare-tuple return path.

### Fixed

### Notes

## [2.2.18] - 2026-06-06

### Added

### Changed

- Updated `AUNPromptCycler` to use `"manual"` as the default cycle mode.
- Refactored `AUNTextIndexSwitch4` to use a dictionary (`_node_states`) for persistent state management (index and range index) per node instance, replacing class-level variables.
- Improved `AUNTextIndexSwitch3` compact overlay by using the widget's native `inputEl` in the edit popup, ensuring dynamic prompt features like autocomplete work correctly.
- Updated model short names in `model_utils.py`, updated `"fucktasticRealCheckpointPony_10"` to `"FcktasticRealPny1"`, and added `"fucktasticRealCheckpointPony_52"` as `"FcktasticRealPny52"`.

### Fixed

### Notes

## [2.2.16] - 2026-05-30

### Added

### Changed

### Fixed

- Fixed `AUNTextIndexSwitch3` compact overlay hiding incorrectly — `isNodeCovered` now uses full-node AABB overlap with z-order (`index`) matching the proven approach in `AUNRandomLoraModelOnlyMulti`, and skips collapsed nodes so they no longer occlude the overlay.

### Notes
## [2.2.15] - 2026-05-29

### Added

- Added `AUNPromptCycler` node — cycles through an infinite number of prompts with support for sequential, random, manual, range (e.g. `1,2,4-8,11`), and search modes. Supports custom titles via `Title: Prompt text` format. Emits `AUN_prompt_cycler_selected` WebSocket events for downstream compact-mode overlays.

### Changed

- Moved `AUNAddToPromptMulti` category from `AUN/Prompt Modifiers` to `AUN Nodes/Text` for consistency.
- Removed unused `labels` output from `AUNRandomLoraModelOnlyMulti` along with internal label-tracking logic, simplifying the return tuple and reducing overhead.
- Added new model short names to `model_utils.py`: `damnIllustriousPony_v50Noobai`, `eventHorizonNexusNSFW_illustrious1DMD2`, `fucktasticRealCheckpointPony_10`, `novaAnimeXL_ilV190`.

### Fixed

- Fixed `AUNTextIndexSwitch3` compact overlay not hiding when another node visually covers it — now performs AABB overlap detection using z-order (`order` property) to determine occlusion.
- Fixed `AUNTextIndexSwitch3` width preservation by simplifying logic to always preserve the user's current width instead of relying on a separately tracked manual width value.
- Fixed `AUNAddToPromptMulti` overlay occlusion detection using `order` (drawing z-order) instead of `index` (execution order), preventing incorrect hide/show behavior.
- Fixed `AUNRandomLoraModelOnlyMulti` compact overlay not displaying labels from upstream `AUNPromptCycler` nodes — now reads `prompt_title` output and listens for `AUN_prompt_cycler_selected` WebSocket events.
- Fixed `AUNRandomLoraModelOnlyMulti` label slot index check (`!= null` → `>= 0`) to correctly handle slot index `0`.

### Notes
## [2.2.14] - 2026-05-26

## [2.2.13] - 2026-05-25

### Fixed

- Fixed `AUNAddToPromptMulti` compact overlay flickering and vanishing issues by optimizing DOM updates and ensuring correct element references during repositioning.

### Fixed

- Fixed `AUNAddToPromptMulti` not re-executing when an addon is in `random` mode by adding an `IS_CHANGED` method that returns a unique timestamp for random-mode configurations, ensuring random decisions are re-evaluated on every queue.
- Simplified `AUNAddToPromptMulti` compact overlay row management by replacing indirect rowData objects with direct element references, reducing DOM update complexity and improving maintainability.

### Added

- Added shared JavaScript utility modules (`constants.js`, `event-bus.js`, `graph-traversal.js`, `group-state.js`, `index.js`, `utils.js`, `widgets.js`) as a single source of truth for magic numbers, property keys, graph traversal, widget helpers, and compact-mode utilities.
- Added optional `label` input/output to `AUNRandomLoraModelOnlyMulti` so an upstream node (e.g., TextIndexSwitch4) can supply a display label.
- Added documentation for `AUNRandomLoraModelOnlyMulti` (`docs/AUNRandomLoraModelOnlyMulti_README.md`).
- Added documentation for `AUNTextIndexSwitch4` (`docs/AUNTextIndexSwitch4_README.md`).

### Changed

- Refactored all compact-mode overlay frontend extensions to import shared utilities from the new module index instead of duplicating helpers inline. Affected files: bypass, mute, collapse state, set-bypass-state-group, set-mute-state-group, LoRA stackers, universal controllers, and add-to-prompt-multi.
- Replaced broken `DOMMatrix`-based coordinate transformation (`buildCanvasMatrix`) with a simple `graphToScreen` formula across all overlay-positioning code, fixing device pixel ratio issues, wrong offset properties, and double-counting that caused compact overlays to not appear when the canvas was panned or zoomed.
- Updated documentation for `AUNRandomLoraModelOnly`, `AUNLoraStackWithTriggersModelClip`, `AUNAddToPromptMulti`, and `AUNMultiUniversal` to reflect recent feature additions (CLIP input, footer toggles, right-click menus, INT socket exposure).
- Added 5 missing entries (`AUNAddToPromptMulti`, `AUNRandomLoraModelOnlyMulti`, `AUNTextIndexSwitch4`, `AUNRandomTextIndexSwitchV2`, `AUNWildcardAddToPrompt`) to `docs/INDEX.md`.

### Fixed

- Fixed `AUNRandomLoraModelOnly` returning the composed prompt instead of the raw `base_prompt` in its early-return path when no LoRA is selected.
- Fixed missing space in `__init__.py` import (`from.` → `from .`) for `AUNKSamplerPlusv4`.

### Notes
## [2.2.11] - 2026-05-17

### Fixed

- Fixed unwanted optional input slots appearing on `AUNTextIndexSwitch4` when changing slot count. Root cause was `AUN_text_index_switch_labels.js` creating duplicate inputs via `node.addInput()` — resolved by removing `AUNTextIndexSwitch4` from the labels file `NODE_CONFIG` as it doesn't require label management.

## [2.2.10] - 2026-05-17

### Added

- Added `selected_LoRAs` passthrough input/output to `AUNLoraStackWithTriggersModelClip` and `AUNRandomLoraModelOnly` — upstream `<lora:...>` tags are concatenated with locally generated tags, enabling chained LoRA stacks.
- Added compact mode to `AUNWildcardAddToPrompt` via double-click node header toggle, hiding configuration widgets and showing only `mode` and `populated_text`.
- Added per-addon mode selectors (`on`/`off`/`random`) to `AUNAddToPromptMulti` compact overlay, replacing simple checkboxes with dropdowns for probabilistic addon control.
- Added `AUNAddToPromptMulti` documentation (`docs/AUNAddToPromptMulti_README.md`).

### Changed

- `AUNAddToPromptMulti` compact overlay rows now use mode dropdowns instead of checkboxes, with color-coded backgrounds (green=on, gray=off, brown=random).
- `AUNAddToPromptMulti` overlay z-index reduced from 11 to 1 to avoid overlapping UI elements incorrectly.
- `AUNMultiUniversal` and `AUNMultiGroupUniversal` backends now send explicit `state_changes` arrays with each update message, defining exactly which node states (mute, bypass, collapse) to modify. Frontend falls back to deriving state changes from `mode` for backward compatibility.
- `AUNMultiUniversal` and `AUNMultiGroupUniversal` compact mode overlay inputs preserve connected links — hidden inputs are only disabled (greyed out) when unconnected, preventing accidental disconnection when toggling compact mode.
- `AUNTextIndexSwitch3` now preserves manual node width across workflow loads and auto-resize operations.
- `AUNTextIndexSwitch3` hidden input slots are now visually hidden on the canvas (drawn over with background-colored circles).
- `AUNRandomLoraModelOnly` output names updated: `selected_lora` → `selected LoRAs`, `index` → `index`, `prefixed_label` → `labels`, `trigger_words` → `trigger_words`, `prefixed_trigger_prompt` → `trigger + prompt`.

### Fixed

- Fixed `AUNRandomLoraModelOnlyMulti` drag-to-swap causing overlay destruction — added guard flag to prevent LoRA widget callbacks from triggering `applyCompact()` mid-swap.
- Fixed `AUNAddToPromptMulti` compact overlay not hiding when node is collapsed.

### Notes
## [2.2.9] - 2026-05-15

### Fixed

- Fixed `AUNTextIndexSwitch3` compact overlay not updating in dynamic modes (Increment/Random/Range) — now reads the last executed index from WebSocket events instead of the static widget value.
- Fixed `AUNTextIndexSwitch4` displaying the slot highlighter (blue strip + arrow) from `AUN_index_selected_indicator.js` — separated visual highlighter from index tracking so only Random Text Index Switch nodes receive the highlight.
- Fixed compact label popup appearing far from the node when the canvas is panned — now correctly accounts for canvas offset (`ds.offset`) in screen coordinate conversion.

### Changed

## [2.2.7] - 2026-05-15

### Added

- Added JavaScript frontend for `AUNAddToPromptMulti` with dynamic addon visibility (hides inactive addon slots based on `num_addons`).
- Added compact mode to `AUNAddToPromptMulti` via double-click or right-click menu, with overlay checkboxes for enabled toggles and Before/After order selectors.
- Added minimum height enforcement on `AUNAddToPromptMulti` to prevent manual resize below usable thresholds.

### Changed

- Enhanced `AUNAddToPromptMulti` node description to document compact mode and order controls.
## [2.2.6] - 2026-05-14

### Added

- New node: Text Index Switch 4 (`AUNTextIndexSwitch4`) with built-in mode selection (Select, Increment, Random, Range). Combines index generation and text switching in a single node, supporting up to 20 text slots with compact mode support.

### Changed

- Enhanced `AUNTextIndexSwitch3` frontend with improved compact mode overlay handling and widget visibility management.
- Enhanced `AUNStrip` with improved string cleaning capabilities.
- Enhanced `AUNTextIndexSwitch3` Python backend with improved slot management.
- Updated model utilities with enhanced functionality.

### Fixed

## [2.2.3] - 2026-05-08

### Fixed

- Fixed overlay widget duplication glitch in compact mode LoRA nodes (AUNRandomLoraModelOnlyMulti, AUNLoraStackWithTriggersModelClip) by properly managing DOM element lifecycle and preventing element accumulation.
- Fixed overlay widgets persisting on screen when dragging nodes or switching tabs by implementing global drag monitoring and visibility change detection.
- Fixed overlay widget visibility detection to properly track when nodes are being dragged (drag-to-reorder vs canvas drag) and when window loses focus.

## [2.2.2] - 2026-05-08

### Fixed

- Fixed drag-to-adjust numeric values on strength inputs in compact mode by making only LoRA labels draggable instead of entire row (AUNLoraStackWithTriggersModelClip, AUNRandomLoraModelOnlyMulti).

## [2.2.1] - 2026-05-08

### Added

- Added footer display in compact mode for LoRA nodes showing trigger words with smart text wrapping (AUNRandomLoraModelOnly, AUNRandomLoraModelOnlyMulti, AUNLoraStackWithTriggersModelClip).
- Added node property toggle to show/hide footer in LoRA nodes, allowing users to control footer visibility via right-click menu.
- Added drag-to-reorder support for LoRA slots in compact mode overlays (AUNLoraStackWithTriggersModelClip, AUNRandomLoraModelOnlyMulti, AUNLoraStackWithTriggers).
- Added `selected_lora` input to AUNSaveImage for LoRA metadata tracking from output nodes (e.g., AUNRandomLoraModelOnly).
- New experimental node: Random Multi-LoRA Model Loader (AUNRandomLoraModelOnlyMulti) supporting up to 20 prompts with 3 LoRA slots per prompt.

### Changed

- Enhanced AUNRandomLoraModelOnly with CLIP support: now accepts optional CLIP input for per-slot clip strength control.
- Made "Hide clip strength" setting apply globally in both full and compact modes for all LoRA nodes.
- Improved compact mode height calculation in LoRA nodes to shrink to minimum when footer is hidden.
- Updated node descriptions to document double-click toggles, right-click menu options, and property controls.
- Enhanced AUNRandomLoraModelOnly compact mode to show apply_lora switch visibility in Select mode.
- Improved select mode handling in AUNRandomLoraModelOnly to better track execution index vs widget value.
- **DEPRECATION**: AUNLoraStackWithTriggers is now marked for removal in favor of AUNLoraStackWithTriggersModelClip, which provides superior CLIP support, compact mode with overlay UI, drag-to-reorder, and footer display.

### Fixed

- Fixed footer text truncation in LoRA nodes by removing canvas clipping rect during rendering.
- Fixed footer height calculation to account for text wrapping and ensure proper descender space.
- Fixed node height adjustment when toggling footer visibility to properly resize to minimum.
- Fixed LoRA stack compact mode initialization to properly set COMPACT_LABEL_HEIGHT constant.
- Fixed clip strength synchronization to maintain value parity when hidden across all LoRA nodes.

## [2.1.11] - 2026-05-06

### Added

### Changed

- `AUNRandomLoraModelOnly` now exposes `base_prompt` as an optional external input instead of a required inline widget, matching the LoRA stack nodes more closely.
- `AUNMultiUniversal` and `AUNMultiGroupUniversal` now switch cleanly between `manual` and `index-driven` control, with the frontend promoting the correct mode-specific control socket at runtime.

### Fixed

- Fixed the compact-mode `AUNRandomLoraModelOnly` UI so the hidden `base_prompt` no longer leaves a stray connection target outside the node body.
- Fixed `AUNMultiUniversal` and `AUNMultiGroupUniversal` compact/widget-backed input handling so connected converted inputs stay aligned correctly in compact mode instead of jumping to the top-left or exposing unrelated hidden slot widgets.
- Fixed `AUNMultiUniversal` and `AUNMultiGroupUniversal` mode switching so the `Index` control exposes as an `INT`, accepts external links correctly in `index-driven` mode, and forcibly disconnects when switching back to `manual`.

### Notes

## [2.1.10] - 2026-05-05

### Added

- Added LoRA info lookup support with a backend metadata endpoint and shared frontend dialog that can show local sidecar metadata, previews, trained words, and live Civitai hash matches.
- Added compact-mode LoRA info buttons for `AUNRandomLoraModelOnly`, `AUNLoraStackWithTriggers`, and `AUNLoraStackWithTriggersModelClip`, including one-click insertion of trained words into trigger fields.

### Changed

- Renamed the trigger-related outputs on the LoRA loader/stack nodes to cleaner UI labels such as `trigger words`, `trigger + prompt`, and `prompt`.
- Updated the stack compact UIs so model strength editing, row sizing, and compact layout restoration behave more reliably after load and resize events.

### Fixed

- Fixed compact LoRA stack controls so collapsed nodes hide overlay rows correctly and hidden clip-strength behavior stays in sync.
- Fixed random LoRA compact state tracking so the frontend keeps the selected LoRA value available for runtime status and info lookup.

### Notes

## [2.1.9] - 2026-05-05

### Added

- Added `AUNLoraStackWithTriggers` and `AUNLoraStackWithTriggersModelClip` for stacking multiple LoRAs with per-slot triggers, adjustable visible slot count, and compact frontend controls.
- Added dedicated docs for the new LoRA stack nodes and shared LoRA-extraction helpers for downstream metadata/saver integrations.

### Changed

- Updated LoRA metadata extraction and saver integrations to recognize the new stack nodes and emit cleaner stack-derived LoRA sidecar text.
- Improved Random LoRA compact runtime label updates and normalized node-id handling for frontend execution events.

### Fixed

- Fixed the `AUNLoraStackWithTriggers` and `AUNLoraStackWithTriggersModelClip` frontend extensions so their load-time compact/layout restore logic only runs on their own node types, preventing unrelated node widget glitches and saved-size resets.

### Notes

## [2.1.8] - 2026-05-05

### Added

### Changed

### Fixed

- Fixed the `AUNLoraStackWithTriggers` and `AUNLoraStackWithTriggersModelClip` frontend extensions so their load-time compact/layout restore logic only runs on their own node types, preventing unrelated node widget glitches and saved-size resets.

### Notes

## [2.1.7] - 2026-05-04

### Added

- Added `AUNRandomModelBundleSwitch` as `Model and Text Selector`, with a compact UI, slot-status footer, and an `index` output that can drive other control nodes.
- Added `AUNRandomLoraModelOnly`, a compact LoRA slot selector/loader with runtime footer updates and optional inline LoRA info display.
- Added `AUNLoraLoaderModelOnlyFromString` for workflows that need to load a LoRA from a string path/name instead of a combo widget.
- Added `AUNKSamplerPlusV2` for progressive two-pass sampling with latent/image upscale and optional final refinement.
- `AUNRandomTextIndexSwitch` and `AUNRandomTextIndexSwitchV2` now display a blue row highlight and **▶** arrow on the selected text input slot after each workflow run, making it easy to see which input was active at a glance.
- Added dedicated docs for the Model and Text Selector, Random LoRA Model Loader, and Random Text Index Switch V2.
- `AUNMultiUniversal` and `AUNMultiGroupUniversal` now support `index-driven` control mode so an external `INT` can select the active slot directly.
- Added `AUNInputsDiffusersBasic` and `AUNInputsDiffusersRefineBasic` for lighter diffusion-model loading flows, including optional refine-model output for diffusion-only setups.
- Added a `prefixed_label` output to `AUNRandomTextIndexSwitchV2` so workflows can use the combined slot prefix and connected title, such as `1-Beach`.

### Changed

- Renamed `AUNRandomModelBundleSwitch` in the UI to `Model and Text Selector` and updated docs/readme coverage for the new naming and control patterns.
- Standardized compact-mode menu wording across the updated compact-capable nodes.
- Added contributor guidance for safer randomness patterns and release/update workflow expectations.
- `AUNMultiUniversal` and `AUNMultiGroupUniversal` now pair naturally with `AUNRandomModelBundleSwitch.index` when you want one selector to drive bypass/mute/collapse dashboards.
- `AUNInputsRefine` and `AUNInputsRefineBasic` now use a dedicated `speed_lora_full_both` toggle instead of overloading `speed_lora_ratio`, so the ratio remains available for normal main/refine strength splitting.
- `AUNExtractWidgetValue` can now optionally concatenate the widget name with the resolved value.

### Fixed

- Restored compatibility for existing `AUNMultiUniversal` and `AUNMultiGroupUniversal` workflows by preserving the original serialized widget order while adding `control_mode` and `Index`.
- Replaced several global `random.*` calls and global seeding patterns with local or system RNG usage so unrelated nodes do not interfere with each other.
- Improved `AUNGraphScraper` resolution inside subgraphs by scoping prompt-node matching with `UNIQUE_ID` namespace data.
- Fixed compact UI/runtime state issues across the new selector nodes, including persisted compact mode restore and reliable runtime-selected footer updates.
- `AUNRandomTextIndexSwitchV2` now keeps the plain `label` output unprefixed while exposing prefixed self-naming input labels like `4-Volcanoes` in the UI and through the new `prefixed_label` output.

### Notes

- Existing workflows that use `AUNInputsRefine` or `AUNInputsRefineBasic` may need their SpeedLoRA-related widgets checked or adjusted after loading because the input set changed.

## [2.1.5] - 2026-04-29

### Added

### Changed

- `AUNMultiNegPrompt` now supports up to 20 manually entered negative prompts with a `visible_inputs` control so the node can stay compact while still matching the larger text-switch range.
- `AUNMultiNegPrompt` can sync its visible negative count from an upstream selector connected to `which_negative`, keeping paired positive/negative selector setups aligned.

### Fixed

- Restored safer workflow compatibility for `AUNMultiNegPrompt` by preserving the legacy serialized widget order while expanding the node to 20 prompt slots.
- Fixed `AUNMultiNegPrompt` frontend layout and visibility handling so hidden prompt fields collapse correctly and the last visible multiline field no longer overlaps the `which_negative` control.

### Notes

- `AUNMultiNegPrompt` is now intended for manual negative-prompt entry that follows the selected index from `AUNRandomTextIndexSwitch` or similar selector nodes.

## [2.1.4] - 2026-04-26

### Added

- New `AUNWildcardAddToPrompt` node for adding randomized wildcard-driven text into prompts.
- New local `wildcards` starter library and selector workflow so users can begin with bundled wildcard files and customize them in-place.

### Changed

- Added a dedicated wildcard selector UI for `AUNWildcardAddToPrompt` and simplified the node so it randomizes on each execution without exposing seed controls.
- Scoped wildcard discovery to the local `aun-comfyui-nodes/wildcards` folder so the node behaves as a self-contained AUN feature.

### Notes

- The bundled wildcard files are intended as starter content for new users and can be edited or removed without changing the node code.

## [2.1.3] - 2026-04-25

### Added

- New `AUNManualAutoImageSwitch` node to replace the older manual/auto image subgraph with one direct node that switches filename selection and image output together.

### Changed

- Added compact-mode overlay controls and inline color-picker UI for `AUNManualAutoImageSwitch`, including a node description hint for showing hidden overlay options.
- Published documentation for `AUNManualAutoImageSwitch` in the main README, docs index, and a dedicated node README.

### Fixed

- Worked around promoted subgraph widget issues by moving the manual/auto image behavior into a dedicated node instead of relying on a subgraph toggle.

### Notes

- `AUNManualAutoImageSwitch` is intended as the more reliable replacement for workflows that previously used a manual/auto image subgraph, especially when promoted widgets are involved.

## [2.1.2] - 2026-04-22

### Added

- Added release automation tooling for the repository:
  - `tools/release.ps1` for local version bump, changelog promotion, commit, and tag creation.
  - `RELEASE_CHECKLIST.md` to document the dev, release, and validation workflow.
  - A tag-triggered GitHub release workflow.

### Changed

- Updated `AUNManualAutoTextSwitch` to expose `ManualName` as a separate output and align the output contract with the selected/manual naming flow.

### Fixed

- Corrected `AUNManualAutoTextSwitch` input handling so `Filename` is treated as a required input instead of falling back to `None`.

### Notes

- This release introduced the first pass of the repository release automation used for GitHub and registry publishing.

## [2.1.1] - 2026-04-22

### Added

- New `AUNInputsRefineBasic` node for the lighter `Inputs Basic` workflow with an optional separate refine checkpoint output.
- New `AUNManualAutoTextSwitch` node for switching between an automatically generated filename and a manually entered name, while also outputting the current mode as a boolean for downstream workflow control.

### Changed

- Added published documentation for `AUNManualAutoTextSwitch` in the main README and docs index.

## [2.0.1] - 2026-04-18

### Fixed

- Cleaned up published package metadata so `dependencies` contains only valid Python package requirements.
- Removed the duplicate Comfy registry publish workflow to avoid repeated publish attempts from the same `pyproject.toml` change.

## [2.0.0] - 2026-04-18

## [1.1.0] - 2026-04-16

### Added

- New recommended V2 file-management and save workflow nodes:
  - `AUNPathFilenameV2`
  - `AUNPathFilenameVideoV2`
  - `AUNSaveImageV2`
  - `AUNSaveVideoV2`
- New preview/compatibility helper nodes for resolver-based workflows:
  - `AUNFilenameResolverPreviewV2`
- New `AUNInputsBasic` node.
- New shared `aun_path_filename_shared.py` helpers for combined path/filename building, token resolution, and name cropping.
- New README pages for the V2 builder, resolver, saver, and path/filename nodes.

### Changed

- File-management and save nodes are now labeled `Legacy` or `Recommended` in node search to make migration paths clearer.
- README and node docs now describe the V2 migration path, with `path_filename` as the primary end-to-end contract.
- Canonical placeholder syntax is now documented and supported as `%token%` across the newer builder flow, while older `%token` forms remain accepted for compatibility.
- `AUNPathFilename` and `AUNPathFilenameVideo` are now explicitly documented and presented as legacy builders for existing workflows.
- `AUNPathFilenameV2` now covers the richer image naming workflow directly, including manual/auto naming and `max_num_words`, so the preview builder is no longer needed for standard image workflows.
- `AUNPathFilenameVideoResolved` documentation was updated to reflect its resolved output contract and current sidecar schema.

### Fixed

- Restored backward compatibility for legacy image/video save and path nodes where widget ordering, older placeholder forms, or older workflow contracts could break saved graphs.
- Fixed image and video saver handling for `%date%`, `%time%`, and explicit `%date:<format>%` / `%time:<format>%` style placeholders.
- Fixed sidecar timestamp formatting so ComfyUI-style date patterns such as `yyyy-MM-dd` resolve correctly.
- Fixed video preview metadata so saved mp4/webm outputs return the correct preview format and normalized subfolder paths.
- Fixed the inline browser preview extension so `AUNSaveVideoV2` previews render the same way as the legacy video saver.
- Fixed sidecar output/schema inconsistencies so filename data stays in `filename` and redundant standalone `extension` fields are no longer emitted in the updated preview/V2 flow.
- Fixed `AUNSaveImage` and `AUNSaveVideo` token replacement so both canonical `%token%` and legacy `%token` placeholders resolve correctly.

### Notes

- Legacy nodes remain available for older workflows.
- The V2 family is the recommended non-breaking migration path for new workflows.

## [0.1.0] - 2026-01-12

### Added

- Dependency support for easier installs:
  - `requirements.txt` (runtime deps like `piexif`, `opencv-python-headless`, `imageio-ffmpeg`)
  - `install.py` (ComfyUI-Manager friendly dependency installer)
- README documentation for VHS `Video Combine` integration via `vhs_patch.py`
- **AUNRandomTextIndexSwitch**: New combined node that merges `AUNRandomIndexSwitch` and `AUNTextIndexSwitch` functionality
  - Generates index via Select/Increment/Random modes
  - Selects from up to 20 text inputs (with `visible_inputs` to reduce socket clutter)
  - Outputs selected text, label, and generated index
  - Includes JavaScript extension for automatic input labeling based on connected node titles
  - Executes on workflow queue for proper timing

### Updated

- `AUNSaveVideo`: optional-import handling for `cv2`/`piexif` and safer ffmpeg fallback
- `AUNSaveImage`: `piexif` is now optional (non-PNG still saves without EXIF insertion)
- `KSamplerInputs`: removed unused heavy imports to reduce dependency surface
- **README.md**: Added documentation for the new `AUNRandomTextIndexSwitch` node
- **docs/AUNRandomTextIndexSwitch_README.md**: Comprehensive documentation for the new node
- **AUN_text_index_switch_labels.js**: Extended to support the new combined node for automatic input labeling

### Technical Changes

- Node registration updated in `__init__.py`
- JavaScript extensions enhanced for broader node support
- Improved input widget handling for labeling functionality

## Previous Versions

_For changes prior to this changelog, see individual node comments and commit history._
