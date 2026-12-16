// ── Preset Manager ─────────────────────────────────────────────────
// Companion frontend for AUNPresetManager.py.
// The heavy lifting (schema discovery, preset editing) lives in the Setup
// dialog; this file only handles compact mode, the canvas footer preview,
// the Setup title button and widget visibility.
// ────────────────────────────────────────────────────────────────────

import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";
import { collapsedSlotPos, getWidget, applyWidgetHiddenState, isCompact, setCompact, isNodeCollapsed, forceRedraw, findNodeByIdentifier, repairOversizedNode, withUESuppressed, injectStyles } from "./index.js";
import { openPresetSetupDialog, refreshPresetSetupDialog } from "./AUN_preset_manager_setup_dialog.js";
import { showTooltipAtPos, hideTooltip } from "./tooltip.js";

const NODE_CLASS = "AUNPresetManager";
const MAX_ROWS = 20;
const MANUAL_OUTPUT_OFFSET = 3; // selected_values, matched_keyword, matched_index
const MAX_MANUAL_OUTPUTS = 12;
const TITLE_H = 28;
const FOOTER_H = 76;
const FOOTER_PAD = 6;
const FOOTER_BOTTOM = 6;
const MAX_QUEUE_PROMPTS = 10000;
let presetSweepQueuing = false;

// Newer frontends can drop hidden widgets from node.widgets (reactive
// presented view). Keep a snapshot so compact-mode widgets such as
// seed_increment / runs_per_row / preset_data stay readable and serializable.
function snapshotAllWidgets(node) {
  if (!node) return;
  const widgets = Array.isArray(node.widgets) ? node.widgets : [];
  if (!widgets.length) return;
  node.__AUN_allWidgets = [...widgets];
}

function getPmWidget(node, name) {
  const direct = getWidget(node, name);
  if (direct) return direct;
  const all = node?.__AUN_allWidgets;
  if (Array.isArray(all)) return all.find((w) => w?.name === name) ?? null;
  return null;
}

function parsePresetData(node) {
  try {
    const raw = String(getPmWidget(node, "preset_data")?.value ?? "");
    const parsed = JSON.parse(raw || "[]");
    if (Array.isArray(parsed)) return { rows: parsed };
    if (parsed && Array.isArray(parsed.rows)) return parsed;
    return { rows: [] };
  } catch {
    return { rows: [] };
  }
}

function getVisibleRows(node) {
  const w = getPmWidget(node, "visible_rows");
  const val = w?.value;
  return Number.isFinite(val) ? Math.max(1, Math.min(MAX_ROWS, Math.floor(val))) : 5;
}

function getRunsPerRow(node) {
  const val = Number(getPmWidget(node, "runs_per_row")?.value ?? 1);
  return Number.isFinite(val) ? Math.max(1, Math.floor(val)) : 1;
}

function isPresetManagerNode(node) {
  return !!node && (node.comfyClass === NODE_CLASS || node.type === NODE_CLASS);
}

function isTruthyWidget(node, name) {
  const v = getPmWidget(node, name)?.value;
  return v === true || v === 1 || String(v).toLowerCase() === "true";
}

// Effective cycling mode, mirroring resolve_preset_selection on the backend:
// legacy cycle_mode wins when set, otherwise Sequential/Random are encoded in
// the manual_preset dropdown.
function getCycleMode(node) {
  const legacy = String(getPmWidget(node, "cycle_mode")?.value ?? "").trim();
  if (legacy && legacy !== "Off") return legacy;
  const mp = String(getPmWidget(node, "manual_preset")?.value ?? "").trim().toLowerCase();
  if (mp === "sequential") return "Sequential";
  if (mp === "random") return "Random";
  return "Off";
}

function getSweepCount(node) {
  return getVisibleRows(node) * getRunsPerRow(node);
}

function clampPromptCount(count) {
  const n = Math.max(1, Math.floor(Number(count) || 1));
  if (n > MAX_QUEUE_PROMPTS) {
    console.warn(`[AUN] Preset Manager: clamped ${n} queued prompts to ${MAX_QUEUE_PROMPTS}.`);
    return MAX_QUEUE_PROMPTS;
  }
  return n;
}

// True when manual_index is wired. The manual_preset widget is then only a
// fallback used when the resolved index is 0, so the footer is the
// authoritative display and the widget is hidden in compact mode.
function isManualIndexLinked(node) {
  const input = (node?.inputs || []).find((i) => i?.name === "manual_index");
  return !!(input && input.link != null);
}

function isFooterVisible(node) {
  try {
    if (node?.properties && Object.prototype.hasOwnProperty.call(node.properties, "aun_pm_footerVisible")) {
      return !!node.properties.aun_pm_footerVisible;
    }
  } catch (e) {}
  return node?.__AUN_pm_footerVisible !== false;
}

function setFooterVisible(node, visible) {
  node.__AUN_pm_footerVisible = !!visible;
  if (!node.properties) node.properties = {};
  node.properties.aun_pm_footerVisible = !!visible;
}

function getFooterHeight(node) {
  if (!isFooterVisible(node)) return 0;
  if (!isCompact(node) || isNodeCollapsed(node)) return 0;
  return FOOTER_H;
}

function getMinimumCompactHeight(node) {
  if (!isCompact(node) || isNodeCollapsed(node)) return 0;
  const widgetH = globalThis.LiteGraph?.NODE_WIDGET_HEIGHT ?? 22;
  const slotH = globalThis.LiteGraph?.NODE_SLOT_HEIGHT ?? 20;
  // Title + manual_preset combo (hidden when manual_index is wired and the
  // footer takes over the compact view) + converged socket dots + footer.
  const hideCombo = isManualIndexLinked(node) && isFooterVisible(node);
  const comboH = hideCombo ? 0 : widgetH;
  const footerH = isFooterVisible(node) ? (FOOTER_PAD + FOOTER_H + FOOTER_BOTTOM) : 0;
  return TITLE_H + comboH + slotH * 0.6 + footerH;
}

function resizeNode(node) {
  if (typeof node?.computeSize !== "function") return;
  try {
    const newSize = node.computeSize();
    if (node.size && node.size.length >= 2) {
      node.size[1] = newSize[1];
    } else {
      node.size = newSize;
    }
  } catch (err) {
    console.warn("AUNPresetManager: computeSize failed", err);
  }
}

// ------------------------------------------------------------------
// Match preview (stored by the executed event, computed locally when editing)
// ------------------------------------------------------------------

function getLastMatch(node) {
  return node.__AUN_lastMatch ?? null;
}

// Local preview: select the row from preset_data + current widgets without
// executing. Used before the first run and whenever settings change; the
// executed event replaces it with the real match.
function computeLocalPreview(node) {
  const presetDataRaw = String(getPmWidget(node, "preset_data")?.value ?? "");
  let data = null;
  try { data = JSON.parse(presetDataRaw); } catch { data = null; }
  const rows = data && Array.isArray(data.rows)
    ? data.rows.filter((r) => r && typeof r === "object").slice(0, getVisibleRows(node))
    : [];

  const mpRaw = String(getPmWidget(node, "manual_preset")?.value ?? "1");
  let manualN = parseInt(mpRaw, 10);
  if (Number.isNaN(manualN)) {
    const idx = rows.findIndex((r) => String(r?.name ?? "").trim() === mpRaw.trim());
    manualN = idx >= 0 ? idx + 1 : 1;
  }
  manualN = Math.max(1, Math.min(manualN || 1, getVisibleRows(node)));

  let index = 0;
  let keyword = "";
  if (getPmWidget(node, "match_keywords")?.value === "Yes") {
    const caseSensitive = getPmWidget(node, "case_sensitive")?.value === true;
    const ref = String(getPmWidget(node, "reference_phrase")?.value ?? "");
    if (ref) {
      const search = caseSensitive ? ref : ref.toLowerCase();
      for (let i = 0; i < rows.length; i++) {
        const raw = String(rows[i].keyword ?? "");
        for (const sub of raw.split(",").map((k) => k.trim()).filter(Boolean)) {
          const kw = caseSensitive ? sub : sub.toLowerCase();
          if (kw && search.includes(kw)) {
            index = i + 1;
            keyword = sub;
            break;
          }
        }
        if (index) break;
      }
    }
  }
  if (!index) index = manualN;

  let values = {};
  if (index >= 1 && index <= rows.length) {
    const vals = rows[index - 1].values;
    if (vals && typeof vals === "object") values = vals;
  }
  return { index, keyword, values };
}

const WIDGET_SHORT_LABELS = {
  ckpt_name: "ckpt",
  checkpoint: "ckpt",
  checkpoint_name: "ckpt",
  unet_name: "unet",
  diffusion_model: "model",
  diffusion: "model",
  model_name: "model",
  vae_name: "vae",
  clip_name: "clip",
  sampler: "sampler",
  sampler_name: "sampler",
  scheduler: "sched",
  positive_prompt: "pos",
  negative_prompt: "neg",
  batch_size: "batch",
  aspect_ratio: "aspect",
  aspect_mode: "orient",
  megapixels: "MP",
  multiple: "mult",
  clip_skip: "clip skip",
  speed_lora: "lora",
  speed_lora_model: "lora",
  speed_lora_strength: "lora str",
  filename_prefix: "prefix",
  lora_name: "lora",
  strength_model: "model str",
  strength_clip: "clip str",
};
const WIDGET_WORD_ABBR = {
  strength: "str",
  scheduler: "sched",
  checkpoint: "ckpt",
  positive: "pos",
  negative: "neg",
  resolution: "res",
  megapixels: "MP",
  multiple: "mult",
  weight: "wt",
  diffusion: "model",
};

function shortWidgetName(name) {
  const raw = String(name ?? "").trim();
  if (!raw) return "";
  const mapped = WIDGET_SHORT_LABELS[raw.toLowerCase()];
  if (mapped) return mapped;
  return raw
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => WIDGET_WORD_ABBR[word.toLowerCase()] || word)
    .join(" ");
}

// Local preview only (before a run): strip paths/extensions from file-like
// values. Executed previews use the server-side AUN shorteners instead.
function shortenLocalValue(name, value) {
  if (typeof value !== "string") return value;
  const key = String(name || "").toLowerCase();
  const fileLike = /(ckpt|checkpoint|model|unet|vae|clip|lora|diffusion)/.test(key)
    || /\.(safetensors|ckpt|pt|bin|gguf|pth|sft)$/i.test(value);
  if (!fileLike) return value;
  const base = value.replace(/\\/g, "/").split("/").pop() || value;
  return base.replace(/\.[^.]+$/, "");
}

function buildPreviewText(node) {
  if (isManualIndexLinked(node) && !getLastMatch(node)) {
    return "index linked \u2014 run to resolve preset";
  }
  const preview = getLastMatch(node) || node.__AUN_localPreview;
  if (preview && preview.index > 0) {
    const parts = [];
    const rowName = (function () {
      try {
        const pd = JSON.parse(String(getPmWidget(node, "preset_data")?.value ?? "{}"));
        const rows = Array.isArray(pd?.rows) ? pd.rows : (Array.isArray(pd) ? pd : []);
        const r = rows[preview.index - 1];
        return r && r.name ? String(r.name).trim() : "";
      } catch { return ""; }
    })();
    if (rowName) parts.push(rowName);
    parts.push(preview.keyword ? `#${preview.index} ${preview.keyword}` : `preset ${preview.index}`);
    if (Number(preview.runsPerRow) > 1) {
      parts.push(`run ${preview.runInRow ?? 1}/${preview.runsPerRow}`);
    }
    let values = preview.values;
    if (values && typeof values === "string") {
      try { values = JSON.parse(values); } catch { values = null; }
    }
    const previewValues = Array.isArray(preview.previewValues) ? preview.previewValues : null;
    if (previewValues && previewValues.length) {
      for (const item of previewValues) {
        const name = shortWidgetName(item?.name);
        const value = item?.value;
        if (!name || value == null || value === "" || typeof value === "object") continue;
        parts.push(`${name}=${value}`);
      }
    } else if (values && typeof values === "object") {
      let included = null;
      try {
        const pd = JSON.parse(String(getPmWidget(node, "preset_data")?.value ?? "{}"));
        if (Array.isArray(pd?.widgets)) included = new Set(pd.widgets);
      } catch {}
      for (const [k, v] of Object.entries(values)) {
        if (included && !included.has(k)) continue;
        if (v == null || v === "" || typeof v === "object") continue;
        parts.push(`${shortWidgetName(k)}=${shortenLocalValue(k, v)}`);
      }
    }
    return parts.join("  ");
  }
  const mp = getPmWidget(node, "manual_preset");
  return `preset ${mp?.value ?? 1}`;
}

// ------------------------------------------------------------------
// Auto-title: "<Target> Presets" (never clobbers a user-set title)
// ------------------------------------------------------------------

function getTargetTitle(node) {
  const ident = String(getPmWidget(node, "node_identifier")?.value ?? "").trim();
  if (!ident) return null;
  const ids = ident.split(",").map((x) => x.trim()).filter(Boolean);
  const titles = ids.map((x) => {
    const t = findNodeByIdentifier(node.graph || app?.graph, x, node);
    return t ? (t.title || t.comfyClass || x) : x;
  });
  if (titles.length === 0) return null;
  if (titles.length === 1) return titles[0];
  return titles[0] + " (+" + (titles.length - 1) + ")";
}

function applyAutoTitle(node, targetTitle, defaultTitle) {
  // Leave the node title to the user; do not auto-rename.
  return;
  const prev = node.__AUN_prevAutoTitle;
  const isDefault = !node.title || node.title === defaultTitle || node.title === prev;
  if (isDefault && node.title !== wanted) {
    node.title = wanted;
    node.setDirtyCanvas?.(true, true);
  }
  node.__AUN_prevAutoTitle = wanted;
}

// ------------------------------------------------------------------
// Manual output slots (ANY type) — labels mirror the included widgets
// ------------------------------------------------------------------

function getLiveTargetNames(node) {
  const ident = String(getPmWidget(node, "node_identifier")?.value ?? "").trim();
  const target = ident ? findNodeByIdentifier(node.graph || app?.graph, ident, node) : null;
  if (!target) return [];
  return (target.widgets || [])
    .map((w) => w?.name)
    .filter((n) => n && n !== "preset_data" && n !== "button");
}

function getOutputLabelNames(node) {
  const presetDataRaw = String(getPmWidget(node, "preset_data")?.value ?? "");
  let data = null;
  try { data = JSON.parse(presetDataRaw); } catch { data = null; }
  if (data && Array.isArray(data.widgets)) {
    return data.widgets.slice(0, MAX_MANUAL_OUTPUTS);
  }
  // No explicit inclusion list: use all scanned target widgets.
  return getLiveTargetNames(node).slice(0, MAX_MANUAL_OUTPUTS);
}

// When the target changes, re-point preset_data at the new target's widgets.
// Values for same-named widgets survive; everything else is dropped. Only
// runs when the new target was found and the stored list actually differs.
function retargetPresetData(node) {
  const names = getLiveTargetNames(node);
  if (!names.length) return; // target not found — keep existing data untouched

  const w = getPmWidget(node, "preset_data");
  if (!w) return;
  let data = null;
  try { data = JSON.parse(String(w.value ?? "")); } catch { data = null; }
  if (!data || typeof data !== "object" || Array.isArray(data)) return; // legacy format

  const stored = Array.isArray(data.widgets) ? data.widgets : null;
  if (stored && stored.length === names.length && stored.every((n, i) => n === names[i])) return;

  const keep = new Set(names);
  for (const row of Array.isArray(data.rows) ? data.rows : []) {
    if (row && row.values && typeof row.values === "object") {
      for (const k of Object.keys(row.values)) {
        if (!keep.has(k)) delete row.values[k];
      }
    }
  }
  data.widgets = names;
  w.value = JSON.stringify(data);
}

function relabelOutputs(node) {
  const names = getOutputLabelNames(node);
  const outputs = node.outputs || [];
  for (let i = MANUAL_OUTPUT_OFFSET; i < outputs.length; i++) {
    const idx = i - MANUAL_OUTPUT_OFFSET;
    const label = names[idx];
    outputs[i].name = label || `value_${idx + 1}`;
    outputs[i].label = label || `value_${idx + 1}`;
    outputs[i].tooltip = label
      ? `Preset value for widget '${label}' (manual wiring).`
      : `Unused preset value slot ${idx + 1} (manual wiring).`;
  }
}

// ------------------------------------------------------------------
// Visibility
// ------------------------------------------------------------------

function updateVisibility(node) {
  const count = getVisibleRows(node);
  const compact = isCompact(node);
  const indexLinked = isManualIndexLinked(node);

  // A wiring change invalidates the last run's match display.
  if (node.__AUN_pm_indexLinked !== indexLinked) {
    node.__AUN_pm_indexLinked = indexLinked;
    node.__AUN_lastMatch = null;
  }

  for (const name of ["visible_rows", "case_sensitive", "match_keywords", "node_identifier", "runs_per_row", "counter_target", "counter_widget", "auto_queue", "seed_increment", "seed_widget"]) {
    applyWidgetHiddenState(getPmWidget(node, name), compact);
  }
  applyWidgetHiddenState(getPmWidget(node, "preset_data"), true);
  applyWidgetHiddenState(getPmWidget(node, "reset_token"), true);
  const sweepBtn = node.__AUN_sweepTitleButton;
  if (sweepBtn) sweepBtn.__aunHidden = getCycleMode(node) !== "Sequential";
  // With an external index the combo is a fallback only; hide it in compact
  // mode when the footer is there to show the resolved preset, so the two
  // cannot disagree.
  applyWidgetHiddenState(
    getPmWidget(node, "manual_preset"),
    compact && indexLinked && isFooterVisible(node),
  );

  node.__AUN_localPreview = computeLocalPreview(node);

  relabelOutputs(node);
  applySlotLabels(node, compact);
  applyAutoTitle(node, getTargetTitle(node), "Preset Manager");

   const mpW = getPmWidget(node, "manual_preset");
   if (mpW) {
     const rows = parsePresetData(node)?.rows || [];
     const opts = Array.from({ length: count }, (_, i) => {
       const r = rows[i] || {};
       const nm = String(r.name || "").trim();
       return nm ? nm : String(i + 1);
     });
     if (!opts.includes("Sequential")) opts.push("Sequential");
     if (!opts.includes("Random")) opts.push("Random");
     mpW.type = "combo";
     mpW.options = mpW.options || {};
     mpW.options.values = opts;
     if (!opts.includes(String(mpW.value))) mpW.value = opts[0] || "1";
   }

  if (compact && !isNodeCollapsed(node)) {
    node.size[1] = getMinimumCompactHeight(node);
  } else if (!compact) {
    resizeNode(node);
  }
  node.setDirtyCanvas?.(true, true);
  forceRedraw(node);
}

// In compact mode the output/input sockets converge to one position (like
// the repo's collapse-connections look) and their labels are hidden.
// Labels are stored/restored exactly (same pattern as the collapse
// connections extension) so expanded mode always brings them back.
function applySlotLabels(node, compact) {
  for (const slot of [...(node.outputs || []), ...(node.inputs || [])]) {
    if (slot.widget) continue; // converted-widget input — leave its label alone
    if (compact) {
      if (slot.label !== " ") {
        slot.__aun_pm_origLabel = slot.label;
      }
      slot.label = " ";
    } else {
      if ("__aun_pm_origLabel" in slot) {
        slot.label = slot.__aun_pm_origLabel;
        delete slot.__aun_pm_origLabel;
      } else if (slot.label === " ") {
        delete slot.label;
      }
    }
  }
}

function toggleCompactMode(node) {
  if (!node) return;
  setCompact(node, !isCompact(node));
  updateVisibility(node);
}

// ------------------------------------------------------------------
// Canvas footer preview (drawn, not DOM — keeps FPS healthy)
// ------------------------------------------------------------------

// Break an overlong token into width-fitting chunks, preferring separators
// so names/values wrap instead of being cut off.
function breakLongToken(ctx, token, maxWidth) {
  const chunks = [];
  let rest = token;
  while (rest) {
    if (ctx.measureText(rest).width <= maxWidth) {
      chunks.push(rest);
      break;
    }
    let lo = 1;
    let hi = rest.length;
    let best = 1;
    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (ctx.measureText(rest.slice(0, mid)).width <= maxWidth) {
        best = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    let cut = best;
    const prefix = rest.slice(0, best);
    const lastDelim = Math.max(
      prefix.lastIndexOf("="),
      prefix.lastIndexOf("_"),
      prefix.lastIndexOf("."),
      prefix.lastIndexOf("-"),
      prefix.lastIndexOf("\\"),
      prefix.lastIndexOf("/"),
    );
    if (lastDelim >= Math.max(0, best - 12)) cut = lastDelim + 1;
    if (cut <= 0) cut = 1;
    chunks.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  return chunks;
}

function drawFooterBox(ctx, node) {
  const footerH = getFooterHeight(node);
  if (footerH <= 0) return;
  const w = node?.size?.[0] ?? 300;
  const h = node?.size?.[1] ?? 0;
  const x0 = 8;
  const x1 = w - 8;
  const y0 = h - FOOTER_H - FOOTER_BOTTOM;
  const y1 = y0 + footerH;

  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.07)";
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x0, y0, x1 - x0, y1 - y0, 4);
  } else {
    ctx.rect(x0, y0, x1 - x0, y1 - y0);
  }
  ctx.fill();
  // Keep any remaining overlong token inside the footer.
  ctx.clip();

  ctx.font = "13px sans-serif";
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  ctx.fillStyle = "rgba(225,225,225,0.92)";
  const text = buildPreviewText(node);
  const maxWidth = Math.max(10, x1 - x0 - 14);
  const words = text.split(/\s+/).filter(Boolean);
  const lineH = 17;
  let y = y0 + 8;
  let line = "";

  const drawLine = (value) => {
    if (!value || y + lineH > y1 - 2) return false;
    ctx.fillText(value, x0 + 6, y);
    y += lineH;
    return true;
  };

  const drawToken = (word) => {
    for (const chunk of breakLongToken(ctx, word, maxWidth)) {
      if (!drawLine(chunk)) return false;
    }
    return true;
  };

  for (const word of words) {
    if (ctx.measureText(word).width > maxWidth) {
      if (line) {
        if (!drawLine(line)) break;
        line = "";
      }
      if (!drawToken(word)) break;
      continue;
    }
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      if (!drawLine(line)) break;
      line = word;
    } else {
      line = test;
    }
  }
  if (line) drawLine(line);
  ctx.restore();
}

// ------------------------------------------------------------------
// Setup title button
// ------------------------------------------------------------------

function installSetupTitleButton(node) {
  if (node.__AUN_pm_setupTitleInstalled) return;
  if (typeof node.addTitleButton !== "function") return;
  node.__AUN_pm_setupTitleInstalled = true;

  const setupW = 54;
  const BTN_H = 18;
  const btn = node.addTitleButton({
    name: "AUN_pm_setup",
    text: "Setup",
    fontSize: 11,
    height: BTN_H,
    cornerRadius: 4,
  });
  btn.getWidth = function getWidth() { return this.visible ? setupW : 0; };
  btn.draw = function draw(ctx, x, y) {
    if (!this.visible) return;
    const x0 = x + (this.xOffset || 0);
    const y0 = y + (this.yOffset || 0);
    const h = this.height || BTN_H;
    this._last_area = [x0, y0, setupW, h];
    const mouse = app?.canvas?.graph_mouse;
    const local = Array.isArray(mouse) && Array.isArray(node.pos)
      ? [mouse[0] - node.pos[0], mouse[1] - node.pos[1]]
      : null;
    const hovered = !!local && local[0] >= x0 - 0.5 && local[0] <= x0 + setupW + 0.5 && local[1] >= y0 - 0.5 && local[1] <= y0 + h + 0.5;
    ctx.save();
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") ctx.roundRect(x0 + 0.5, y0 + 0.5, setupW - 1, h - 1, 4);
    else ctx.rect(x0 + 0.5, y0 + 0.5, setupW - 1, h - 1);
    ctx.fillStyle = hovered ? "rgba(255,255,255,0.28)" : "rgba(255,255,255,0.14)";
    ctx.fill();
    ctx.strokeStyle = hovered ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.32)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = hovered ? "#ffffff" : "#dbe4ff";
    ctx.font = "11px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("\u2699 Setup", x0 + setupW / 2, y0 + h / 2 + 0.5);
    ctx.restore();
  };
  btn.isPointInside = function isPointInside(x, y) {
    const a = this._last_area;
    if (!a) return false;
    return x >= a[0] && x <= a[0] + a[2] && y >= a[1] && y <= a[1] + a[3];
  };

  const origOnTitleButtonClick = node.onTitleButtonClick?.bind(node);
  node.onTitleButtonClick = function onTitleButtonClick(button, canvas) {
    if (button && button.name === "AUN_pm_setup") {
      openPresetSetupDialog(this, {
        onChanged: (n) => { updateVisibility(n); forceRedraw(n); },
      });
      return;
    }
    if (origOnTitleButtonClick) origOnTitleButtonClick(button, canvas);
  };
}

// ------------------------------------------------------------------
// Reset cycle
// ------------------------------------------------------------------

function resetPresetCycle(node) {
  if (!node) return;
  const w = getPmWidget(node, "reset_token");
  if (w) w.value = (Number(w.value) || 0) + 1;
  node.__AUN_lastMatch = null;
  node.__AUN_localPreview = computeLocalPreview(node);
  forceRedraw(node);
}

// ------------------------------------------------------------------
// Automatic full-sweep queueing (auto_queue + Sweep title button)
// ------------------------------------------------------------------

// A sequential cycle visits visible_rows x runs_per_row prompts. Backend
// cycling advances once per queued prompt, so queueing that many copies is
// all a full sweep needs. Multiple auto-enabled managers use the largest
// sweep so every manager completes its cycle.
function getAutoQueueSweep(graph) {
  let sweep = 0;
  for (const node of graph?._nodes || []) {
    if (!isPresetManagerNode(node)) continue;
    if (!isTruthyWidget(node, "auto_queue")) continue;
    if (getCycleMode(node) !== "Sequential") continue;
    sweep = Math.max(sweep, getSweepCount(node));
  }
  return sweep;
}

async function queuePresetSweep(node) {
  if (!app || typeof app.queuePrompt !== "function") return;
  if (!node || getCycleMode(node) !== "Sequential") return;
  const count = clampPromptCount(getSweepCount(node));
  const prev = presetSweepQueuing;
  presetSweepQueuing = true;
  try {
    // Queue one prompt at a time (batchCount = 1) so every frontend version
    // submits exactly `count` prompts; the bypass flag stops the queue patch
    // from expanding each one again.
    for (let i = 0; i < count; i++) {
      await app.queuePrompt(0, 1);
    }
  } catch (err) {
    console.warn("[AUN] Preset Manager: Queue sweep failed", err);
  } finally {
    presetSweepQueuing = prev;
  }
}

function patchAutoQueue() {
  if (!app || typeof app.queuePrompt !== "function" || app.__AUN_pm_queuePatched) return;
  app.__AUN_pm_queuePatched = true;
  const origQueuePrompt = app.queuePrompt.bind(app);
  app.queuePrompt = async function patchedPresetQueuePrompt(number, batchCount = 1, ...rest) {
    let count = batchCount;
    if (!presetSweepQueuing) {
      const sweep = getAutoQueueSweep(this?.graph || app?.graph);
      if (sweep > 1) {
        const base = Math.max(1, Math.floor(Number(batchCount ?? 1)) || 1);
        count = clampPromptCount(base * sweep);
      }
    }
    return origQueuePrompt(number, count, ...rest);
  };
}

function installResetTooltipWatcher() {
  if (app.__AUN_pm_resetTooltipInstalled) return;
  if (!app?.canvas?.canvas) return;
  app.__AUN_pm_resetTooltipInstalled = true;

  // Core shows a separate node-description tooltip when hovering the title
  // bar; hide it while the pointer is on a title button.
  injectStyles(
    "__AUN_pm_resetTooltipSuppressStyle",
    "body.AUN-pm-reset-hover .node-tooltip { display: none !important; }",
  );

  const resetTooltipText = "Restart the cycle at row 1 for the next run.\nThe rest of the batch continues from there.";
  const sweepTooltipText = (node) => {
    const rows = getVisibleRows(node);
    const runs = getRunsPerRow(node);
    return `Queue a full sweep: ${rows} \u00d7 ${runs} = ${rows * runs} prompts.`;
  };
  let hoveredNode = null;
  let hoveredText = "";

  const update = (event) => {
    const graph = app.canvas?.graph || app.graph;
    const mouse = app.canvas?.graph_mouse;
    let hit = null;
    let text = "";
    if (Array.isArray(mouse) && Array.isArray(graph?._nodes)) {
      for (const node of graph._nodes) {
        if (!node || node.flags?.collapsed) continue;
        const sweepBtn = node.__AUN_sweepTitleButton;
        if (sweepBtn?.visible && !sweepBtn.__aunHidden && sweepBtn.isPointInside(mouse[0] - node.pos[0], mouse[1] - node.pos[1])) {
          hit = node;
          text = sweepTooltipText(node);
          break;
        }
        const resetBtn = node.__AUN_resetTitleButton;
        if (resetBtn?.visible && resetBtn.isPointInside(mouse[0] - node.pos[0], mouse[1] - node.pos[1])) {
          hit = node;
          text = resetTooltipText;
          break;
        }
      }
    }
    if (hit === hoveredNode && text === hoveredText) return;
    hoveredNode = hit;
    hoveredText = text;
    document.body.classList.toggle("AUN-pm-reset-hover", !!hit);
    if (hit) {
      showTooltipAtPos(event.clientX, event.clientY, text, { delay: 150 });
    } else {
      hideTooltip();
    }
  };

  app.canvas.canvas.addEventListener("pointermove", update, { passive: true });
  app.canvas.canvas.addEventListener("pointerleave", () => {
    hoveredNode = null;
    hoveredText = "";
    document.body.classList.remove("AUN-pm-reset-hover");
    hideTooltip();
  }, { passive: true });
}

function installResetTitleButton(node) {
  if (node.__AUN_pm_resetTitleInstalled) return;
  if (typeof node.addTitleButton !== "function") return;
  node.__AUN_pm_resetTitleInstalled = true;

  const resetW = 48;
  const BTN_H = 18;
  const btn = node.addTitleButton({
    name: "AUN_pm_reset",
    text: "Reset",
    fontSize: 11,
    height: BTN_H,
    cornerRadius: 4,
  });
  btn.getWidth = function getWidth() { return this.visible ? resetW : 0; };
  btn.draw = function draw(ctx, x, y) {
    if (!this.visible) return;
    const x0 = x + (this.xOffset || 0);
    const y0 = y + (this.yOffset || 0);
    const h = this.height || BTN_H;
    this._last_area = [x0, y0, resetW, h];
    const mouse = app?.canvas?.graph_mouse;
    const local = Array.isArray(mouse) && Array.isArray(node.pos)
      ? [mouse[0] - node.pos[0], mouse[1] - node.pos[1]]
      : null;
    const hovered = !!local && local[0] >= x0 - 0.5 && local[0] <= x0 + resetW + 0.5 && local[1] >= y0 - 0.5 && local[1] <= y0 + h + 0.5;
    ctx.save();
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") ctx.roundRect(x0 + 0.5, y0 + 0.5, resetW - 1, h - 1, 4);
    else ctx.rect(x0 + 0.5, y0 + 0.5, resetW - 1, h - 1);
    ctx.fillStyle = hovered ? "rgba(255,255,255,0.28)" : "rgba(255,255,255,0.14)";
    ctx.fill();
    ctx.strokeStyle = hovered ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.32)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = hovered ? "#ffffff" : "#dbe4ff";
    ctx.font = "11px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("\u21ba Reset", x0 + resetW / 2, y0 + h / 2 + 0.5);
    ctx.restore();
  };
  btn.isPointInside = function isPointInside(x, y) {
    const a = this._last_area;
    if (!a) return false;
    return x >= a[0] && x <= a[0] + a[2] && y >= a[1] && y <= a[1] + a[3];
  };
  node.__AUN_resetTitleButton = btn;

  const origOnTitleButtonClick = node.onTitleButtonClick?.bind(node);
  node.onTitleButtonClick = function onTitleButtonClick(button, canvas) {
    if (button && button.name === "AUN_pm_reset") {
      document.body.classList.remove("AUN-pm-reset-hover");
      hideTooltip();
      resetPresetCycle(this);
      return;
    }
    if (origOnTitleButtonClick) origOnTitleButtonClick(button, canvas);
  };

  installResetTooltipWatcher();
}

function installSweepTitleButton(node) {
  if (node.__AUN_pm_sweepTitleInstalled) return;
  if (typeof node.addTitleButton !== "function") return;
  node.__AUN_pm_sweepTitleInstalled = true;

  const sweepW = 64;
  const BTN_H = 18;
  const btn = node.addTitleButton({
    name: "AUN_pm_sweep",
    text: "Sweep",
    fontSize: 11,
    height: BTN_H,
    cornerRadius: 4,
  });
  btn.__aunHidden = getCycleMode(node) !== "Sequential";
  btn.getWidth = function getWidth() { return this.visible && !this.__aunHidden ? sweepW : 0; };
  btn.draw = function draw(ctx, x, y) {
    if (!this.visible || this.__aunHidden) return;
    const x0 = x + (this.xOffset || 0);
    const y0 = y + (this.yOffset || 0);
    const h = this.height || BTN_H;
    this._last_area = [x0, y0, sweepW, h];
    const mouse = app?.canvas?.graph_mouse;
    const local = Array.isArray(mouse) && Array.isArray(node.pos)
      ? [mouse[0] - node.pos[0], mouse[1] - node.pos[1]]
      : null;
    const hovered = !!local && local[0] >= x0 - 0.5 && local[0] <= x0 + sweepW + 0.5 && local[1] >= y0 - 0.5 && local[1] <= y0 + h + 0.5;
    ctx.save();
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") ctx.roundRect(x0 + 0.5, y0 + 0.5, sweepW - 1, h - 1, 4);
    else ctx.rect(x0 + 0.5, y0 + 0.5, sweepW - 1, h - 1);
    ctx.fillStyle = hovered ? "rgba(255,255,255,0.28)" : "rgba(255,255,255,0.14)";
    ctx.fill();
    ctx.strokeStyle = hovered ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.32)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = hovered ? "#ffffff" : "#dbe4ff";
    ctx.font = "11px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("\u25b6 Sweep", x0 + sweepW / 2, y0 + h / 2 + 0.5);
    ctx.restore();
  };
  btn.isPointInside = function isPointInside(x, y) {
    if (this.__aunHidden) return false;
    const a = this._last_area;
    if (!a) return false;
    return x >= a[0] && x <= a[0] + a[2] && y >= a[1] && y <= a[1] + a[3];
  };
  node.__AUN_sweepTitleButton = btn;

  const origOnTitleButtonClick = node.onTitleButtonClick?.bind(node);
  node.onTitleButtonClick = function onTitleButtonClick(button, canvas) {
    if (button && button.name === "AUN_pm_sweep") {
      document.body.classList.remove("AUN-pm-reset-hover");
      hideTooltip();
      queuePresetSweep(this);
      return;
    }
    if (origOnTitleButtonClick) origOnTitleButtonClick(button, canvas);
  };

  installResetTooltipWatcher();
}

// ------------------------------------------------------------------
// Prompt sync: guarantee the live preset_data string reaches the queue.
// Newer frontends can serialize hidden widgets as stale/empty values; the
// backend must always see the JSON currently stored on the node.
// ------------------------------------------------------------------

function patchPromptPresetData() {
  if (app.__AUN_pm_promptPatched) return;
  const origGraphToPrompt = app.graphToPrompt?.bind(app);
  if (typeof origGraphToPrompt !== "function") return;
  app.__AUN_pm_promptPatched = true;
  app.graphToPrompt = async function patchedPresetGraphToPrompt(graph, options) {
    const result = await origGraphToPrompt(graph, options);
    try {
      const prompt = result?.output;
      if (!prompt || typeof prompt !== "object") return result;
      const graphRef = graph || app?.graph;
      for (const node of graphRef?._nodes || []) {
        if (!isPresetManagerNode(node)) continue;
        const entry = prompt[String(node.id)];
        if (!entry || typeof entry !== "object") continue;
        const inputs = (entry.inputs ||= {});
        // Hidden widgets can serialize stale/missing values on newer
        // frontends, so always send the live primitive value for every
        // widget (preset_data, reset_token, seed_increment, runs_per_row...).
        // Prefer the live presented widgets; the snapshot supplies hidden
        // ones the frontend dropped from node.widgets.
        const seenWidgets = new Set();
        const widgets = [
          ...(node.widgets || []),
          ...(Array.isArray(node.__AUN_allWidgets) ? node.__AUN_allWidgets : []),
        ];
        for (const widget of widgets) {
          if (!widget?.name || seenWidgets.has(widget.name)) continue;
          seenWidgets.add(widget.name);
          if (widget.options?.serialize === false || widget.serialize === false) continue;
          const current = inputs[widget.name];
          // A linked input is a [nodeId, slot] pair — never clobber it.
          if (Array.isArray(current) && current.length === 2) continue;
          let value = widget.value;
          if (
            value !== null &&
            typeof value === "object" &&
            !Array.isArray(value) &&
            typeof value.value !== "object"
          ) {
            value = value.value;
          }
          const t = typeof value;
          if (t === "string" || t === "number" || t === "boolean") {
            inputs[widget.name] = value;
          }
        }
      }
    } catch (err) {
      console.warn("[AUN] preset_manager prompt sync failed", err);
    }
    return result;
  };
}

patchPromptPresetData();
patchAutoQueue();

// ------------------------------------------------------------------
// Extension registration
// ------------------------------------------------------------------

app.registerExtension({
  name: "AUN.PresetManager",

  async beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData.name !== NODE_CLASS) return;
    patchPromptPresetData();
    patchAutoQueue();

    const origComputeSize = nodeType.prototype.computeSize;
    if (typeof origComputeSize === "function") {
      nodeType.prototype.computeSize = function (out) {
        if (isCompact(this) && !isNodeCollapsed(this)) {
          const s = origComputeSize.call(this, out);
          s[1] = getMinimumCompactHeight(this);
          return s;
        }
        return origComputeSize.apply(this, arguments);
      };
    }

    const onNodeCreated = nodeType.prototype.onNodeCreated;
    nodeType.prototype.onNodeCreated = function () {
      onNodeCreated?.apply(this, arguments);
      snapshotAllWidgets(this);

      const vis = getPmWidget(this, "visible_rows");
      if (vis && !vis.__aun_pm_hooked) {
        vis.__aun_pm_hooked = true;
        const orig = vis.callback;
        vis.callback = function (v) {
          if (orig) orig.call(this, v);
          requestAnimationFrame(() => updateVisibility(this.node));
        };
      }

      const mpW = getPmWidget(this, "manual_preset");
      if (mpW && !mpW.__aun_pm_hooked) {
        mpW.__aun_pm_hooked = true;
        const orig = mpW.callback;
        mpW.callback = function (v) {
          if (orig) orig.call(this, v);
          requestAnimationFrame(() => updateVisibility(this.node));
        };
      }

      const identW = getPmWidget(this, "node_identifier");
      if (identW && !identW.__aun_pm_hooked) {
        identW.__aun_pm_hooked = true;
        const orig = identW.callback;
        identW.callback = function (v) {
          if (orig) orig.call(this, v);
          requestAnimationFrame(() => {
            retargetPresetData(this.node);
            updateVisibility(this.node);
            refreshPresetSetupDialog(this.node);
          });
        };
      }

      const originalDblClick = this.onDblClick;
      this.onDblClick = function (event, pos) {
        originalDblClick?.apply(this, arguments);
        if (Array.isArray(pos) && typeof pos[1] === "number" && pos[1] < 0) return;
        // AUN double-click takes precedence over UE's restrictions dialog.
        withUESuppressed(this, () => toggleCompactMode(this));
      };

      // Converge all sockets to one position while compact — same visual
      // language as the repo's collapse-connections mode.
      if (!this.__aun_pm_posHooked) {
        this.__aun_pm_posHooked = true;
        const origGetOutputPos = this.getOutputPos.bind(this);
        const origGetInputPos = this.getInputPos.bind(this);
        this.getOutputPos = function (index) {
          return isCompact(this) ? collapsedSlotPos(this, false, origGetOutputPos) : origGetOutputPos(index);
        };
        this.getInputPos = function (index) {
          return isCompact(this) ? collapsedSlotPos(this, true, origGetInputPos) : origGetInputPos(index);
        };
      }

      installSetupTitleButton(this);
      installResetTitleButton(this);
      installSweepTitleButton(this);
      requestAnimationFrame(() => updateVisibility(this));
    };

    const onConfigure = nodeType.prototype.onConfigure;
    nodeType.prototype.onConfigure = function () {
      onConfigure?.apply(this, arguments);
      snapshotAllWidgets(this);
      requestAnimationFrame(() => {
        updateVisibility(this);
        repairOversizedNode(this);
      });
    };

    // Connect / disconnect manual_index: toggle the fallback widget and
    // recompute the compact height.
    const origOnConnectionsChange = nodeType.prototype.onConnectionsChange;
    nodeType.prototype.onConnectionsChange = function () {
      origOnConnectionsChange?.apply(this, arguments);
      requestAnimationFrame(() => updateVisibility(this));
    };

    const protoOrigDrawFg = nodeType.prototype.onDrawForeground;
    nodeType.prototype.onDrawForeground = function (ctx) {
      protoOrigDrawFg?.apply(this, arguments);
      drawFooterBox(ctx, this);
    };

    const originalGetMenuOptions = nodeType.prototype.getMenuOptions;
    nodeType.prototype.getMenuOptions = function () {
      const options = originalGetMenuOptions
        ? originalGetMenuOptions.apply(this, arguments)
        : [];
      options.push({
        content: isCompact(this) ? "AUN: Show all widgets" : "AUN: Compact mode",
        callback: () => {
          toggleCompactMode(this);
        },
      });
       options.push({
         content: "AUN: Setup presets...",
         callback: () => {
           openPresetSetupDialog(this, {
             onChanged: (n) => { updateVisibility(n); forceRedraw(n); },
           });
         },
       });
       options.push({
         content: "AUN: Restart cycle at row 1",
         callback: () => resetPresetCycle(this),
       });
       if (getCycleMode(this) === "Sequential") {
         options.push({
           content: `AUN: Queue full sweep (${getSweepCount(this)} prompts)`,
           callback: () => { queuePresetSweep(this); },
         });
       }
       options.push({
         content: isTruthyWidget(this, "auto_queue")
           ? "AUN: Auto-queue sweep (on)"
           : "AUN: Auto-queue sweep (off)",
         callback: () => {
           const w = getPmWidget(this, "auto_queue");
           if (!w) return;
           w.value = !isTruthyWidget(this, "auto_queue");
           updateVisibility(this);
           forceRedraw(this);
         },
       });
       options.push({
         content: isFooterVisible(this) ? "AUN: Hide footer" : "AUN: Show footer",
         callback: () => {
           setFooterVisible(this, !isFooterVisible(this));
           updateVisibility(this);
           forceRedraw(this);
         },
       });
       return options;
    };
  },

  nodeCreated(node) {
    if (node.comfyClass !== NODE_CLASS) return;
    requestAnimationFrame(() => updateVisibility(node));
  },

  loadedGraphNode(node) {
    if (node.comfyClass !== NODE_CLASS) return;
    requestAnimationFrame(() => updateVisibility(node));
  },
});

// ------------------------------------------------------------------
// WebSocket: executed event updates the footer preview
// ------------------------------------------------------------------

function applyPresetManagerExecuted(detail) {
  if (!detail || !app?.graph) return;
  const node = app.graph.getNodeById?.(detail.node_id);
  if (!node) return;
  if (node.comfyClass !== NODE_CLASS && node.type !== NODE_CLASS) return;

  node.__AUN_localPreview = null; // the real run result takes over
  node.__AUN_lastMatch = {
    index: Number(detail.matched_index ?? 0),
    keyword: detail.matched_keyword ?? "",
    values: detail.selected_values ?? "{}",
    previewValues: Array.isArray(detail.preview_values) ? detail.preview_values : null,
    runInRow: Number(detail.run_in_row ?? 1),
    runsPerRow: Number(detail.runs_per_row ?? 1),
  };
  forceRedraw(node);
}

// Queue-time executed events arrive in a burst for a batch; replay one
// group per execution_start so the footer follows the running prompt.
const deferredExecutedGroups = new Map();
let deferredExecutedFallback = 0;

function replayNextDeferredExecutedGroup() {
  const first = deferredExecutedGroups.entries().next();
  if (first.done) return false;
  const [key, group] = first.value;
  deferredExecutedGroups.delete(key);
  for (const detail of group) applyPresetManagerExecuted(detail);
  return true;
}

api.addEventListener("AUN_preset_manager_executed", ({ detail }) => {
  if (!detail) return;
  if (detail.deferred) {
    const key = detail.apply_seq != null
      ? `seq:${detail.apply_seq}`
      : `seq:fallback:${++deferredExecutedFallback}`;
    const group = deferredExecutedGroups.get(key);
    if (group) group.push(detail);
    else deferredExecutedGroups.set(key, [detail]);
    return;
  }
  applyPresetManagerExecuted(detail);
});

api.addEventListener("execution_start", () => {
  replayNextDeferredExecutedGroup();
});

api.addEventListener("status", ({ detail }) => {
  const remaining = detail?.status?.exec_info?.queue_remaining
    ?? detail?.exec_info?.queue_remaining;
  if (remaining === 0) deferredExecutedGroups.clear();
});

app.registerExtension({
  name: "AUN.PresetManager.ManualPresetCombo",
  async beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData.name !== "AUNPresetManager") return;
    if (nodeData.input && nodeData.input.required && nodeData.input.required.manual_preset) {
      nodeData.input.required.manual_preset = [["1"], { default: "1" }];
    }
  }
});
