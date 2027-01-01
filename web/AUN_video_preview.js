// Minimal inline media preview for AUN save video nodes.
// This mirrors the ComfyUI-JNodes behavior but is scoped to AUN nodes only.

import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";
import { applyWidgetHiddenState } from "./widgets.js";
import {
  attachCanvasOverlay,
  canvasOverlayOrigin,
  collapsedSlotPos,
  syncCollapseVueLabels,
  withUESuppressed,
} from "./index.js";

const PREVIEW_REGISTRY = new WeakMap();
const SUPPORTED_NODE_NAMES = new Set(["AUNSaveVideo", "AUNSaveVideoV2", "AUNSaveVideoV3"]);
// V3 keeps the node size the user chose: the preview fills whatever space is
// left below the widgets and never feeds its media aspect ratio into node size.
const FIXED_SIZE_NODE_NAMES = new Set(["AUNSaveVideoV3"]);

const COMPACT_KEY = "collapse_connections";
const PREVIEW_VOLUME_PROP = "aun_v3_preview_volume";
const SAVED_HEIGHT_KEY = "__aun_v3_saved_height";
const COMPACT_HEIGHT_KEY = "__aun_v3_saved_height_compact";
const PREVIEW_WIDGET_PREFIX = "AUN_media_preview_";
const PILL_BAR_HEIGHT = 24;
// Stored blank slot label: falsy "" so downstream slot readers (Show Any Multi,
// Use Everywhere, ...) fall back to the real slot name. Canvas drawing swaps it
// to a space only while painting slots so the label stays visually hidden.
const HIDDEN_SLOT_LABEL = "";
const DRAW_SPACE_LABEL = " ";

function isBlankSlotLabel(value) {
  return value === "" || value === " " || value === "\u200B";
}

function isFixedSizeNode(node) {
  return (
    FIXED_SIZE_NODE_NAMES.has(node?.comfyClass) ||
    FIXED_SIZE_NODE_NAMES.has(node?.type)
  );
}

function isPreviewWidget(widget) {
  return (
    typeof widget?.name === "string" &&
    widget.name.startsWith(PREVIEW_WIDGET_PREFIX)
  );
}

function isCompactPreview(node) {
  return !!node?.properties?.[COMPACT_KEY];
}

function getPreviewSoundSetting(node) {
  const w = node?.widgets?.find((widget) => widget?.name === "preview_sound");
  if (!w) return undefined;
  return !!w.value;
}

function clampVolume(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 1;
  return Math.min(1, Math.max(0, n));
}

function getSavedPreviewVolume(node) {
  const raw = node?.properties?.[PREVIEW_VOLUME_PROP];
  if (raw === undefined || raw === null || raw === "") return 1;
  return clampVolume(raw);
}

function savePreviewVolume(node, volume) {
  if (!node) return;
  const v = clampVolume(volume);
  node.properties = node.properties || {};
  if (node.properties[PREVIEW_VOLUME_PROP] === v) return;
  node.properties[PREVIEW_VOLUME_PROP] = v;
}

function saveModeHeight(node, height, compact = isCompactPreview(node)) {
  if (!node) return;
  const h = Number(height);
  if (!Number.isFinite(h) || h <= 0) return;
  node.properties = node.properties || {};
  node.properties[compact ? COMPACT_HEIGHT_KEY : SAVED_HEIGHT_KEY] = h;
}

function getSavedModeHeight(node, compact = isCompactPreview(node)) {
  const props = node?.properties || {};
  const primary = Number(compact ? props[COMPACT_HEIGHT_KEY] : props[SAVED_HEIGHT_KEY]);
  if (Number.isFinite(primary) && primary > 0) return primary;
  if (compact) {
    // Migrate older workflows that kept a single height for both modes.
    const legacy = Number(props[SAVED_HEIGHT_KEY]);
    if (Number.isFinite(legacy) && legacy > 0) return legacy;
  }
  return 0;
}

function restoreModeHeight(node, targetCompact, previousHeight) {
  const savedH = getSavedModeHeight(node, targetCompact);
  if (savedH > 0) {
    node.size[1] = savedH;
    return;
  }
  if (targetCompact) {
    if (Number.isFinite(previousHeight) && previousHeight > 0) {
      node.size[1] = previousHeight;
    }
    return;
  }
  try {
    const fitH = Number(node.computeSize?.()?.[1]);
    if (Number.isFinite(fitH) && fitH > 0) {
      node.size[1] = Math.max(previousHeight || 0, fitH);
    }
  } catch (_) {}
}

function applyCompactWidgetVisibility(node) {
  if (!node?.widgets) return;
  const compact = isCompactPreview(node);
  for (const w of node.widgets) {
    if (!w || isPreviewWidget(w)) continue;
    applyWidgetHiddenState(w, compact);
  }
}

function syncCompactSlotLabels(node) {
  if (!node) return false;
  const compact = isCompactPreview(node);
  let changed = false;
  for (const slot of [...(node.inputs || []), ...(node.outputs || [])]) {
    if (!slot) continue;
    if (node.widgets?.length && slot.widget) continue;
    if (!compact) {
      if ("__aunV3OrigLabel" in slot) {
        const orig = slot.__aunV3OrigLabel;
        delete slot.__aunV3OrigLabel;
        if (orig === undefined) delete slot.label;
        else slot.label = orig;
        changed = true;
      } else if (isBlankSlotLabel(slot.label)) {
        delete slot.label;
        changed = true;
      }
      continue;
    }
    if (!("__aunV3OrigLabel" in slot)) {
      slot.__aunV3OrigLabel = slot.label;
    }
    if (!isBlankSlotLabel(slot.label)) {
      slot.label = HIDDEN_SLOT_LABEL;
      changed = true;
    }
  }
  return changed;
}

function installDrawSlotLabelSwap(node) {
  if (node?.__aun_v3_drawslots_hooked) return;
  if (typeof node?.drawSlots !== "function") return;
  const origDrawSlots = node.drawSlots;
  node.drawSlots = function () {
    if (!isCompactPreview(this)) {
      return origDrawSlots.apply(this, arguments);
    }
    const swapped = [];
    for (const slot of [...(this.inputs || []), ...(this.outputs || [])]) {
      if (!slot) continue;
      if (this.widgets?.length && slot.widget) continue;
      if (slot.label !== HIDDEN_SLOT_LABEL) continue;
      slot.label = DRAW_SPACE_LABEL;
      swapped.push(slot);
    }
    try {
      return origDrawSlots.apply(this, arguments);
    } finally {
      for (const slot of swapped) {
        if (slot.label === DRAW_SPACE_LABEL) slot.label = HIDDEN_SLOT_LABEL;
      }
    }
  };
  node.__aun_v3_drawslots_hooked = true;
}

function markV3Dirty(node) {
  try {
    node?.graph?.setDirtyCanvas?.(true, true);
    app?.graph?.setDirtyCanvas?.(true, true);
  } catch (_) {}
}

function applyCompactPreview(node, next) {
  if (!node) return;
  node.properties = node.properties || {};
  const target = !!next;
  const wasCompact = !!node.properties[COMPACT_KEY];
  if (wasCompact === target) return;
  const currentHeight = Number(node.size?.[1]);
  if (
    !node.__aun_configuring &&
    Number.isFinite(currentHeight) &&
    currentHeight > 0 &&
    getSavedModeHeight(node, wasCompact) <= 0
  ) {
    saveModeHeight(node, currentHeight, wasCompact);
  }
  node.properties[COMPACT_KEY] = target;
  node.__aun_toggling_compact = true;
  try {
    applyCompactWidgetVisibility(node);
    syncCompactSlotLabels(node);
    restoreModeHeight(node, target, currentHeight);
  } finally {
    node.__aun_toggling_compact = false;
  }
  markV3Dirty(node);
  // Some frontends re-run widget layout a frame after visibility changes and
  // would auto-grow the node back to the full controls height. Reinforce the
  // target mode's stored height once layout settles.
  const toggleSeq = (node.__aun_v3_toggle_seq = (node.__aun_v3_toggle_seq || 0) + 1);
  requestAnimationFrame(() => {
    if (node.__aun_v3_toggle_seq !== toggleSeq) return;
    if (isCompactPreview(node) !== target) return;
    const savedH = getSavedModeHeight(node, target);
    if (savedH > 0 && node.size?.[1] !== savedH) {
      node.size[1] = savedH;
      markV3Dirty(node);
    }
  });
  try {
    syncCollapseVueLabels();
  } catch (_) {}
}

function toggleCompactPreview(node) {
  if (!node) return;
  applyCompactPreview(node, !isCompactPreview(node));
}

function setupV3CompactNode(node) {
  if (!node || !isFixedSizeNode(node)) return;

  if (!node.__aun_v3_compact_hooked) {
    node.properties = node.properties || {};

    const origGetOutputPos = node.getOutputPos?.bind(node);
    node.getOutputPos = function (index) {
      if (isCompactPreview(this)) {
        return collapsedSlotPos(this, false, origGetOutputPos);
      }
      return origGetOutputPos ? origGetOutputPos(index) : [this.pos?.[0] ?? 0, this.pos?.[1] ?? 0];
    };

    const origGetInputPos = node.getInputPos?.bind(node);
    node.getInputPos = function (index) {
      if (isCompactPreview(this)) {
        return collapsedSlotPos(this, true, origGetInputPos);
      }
      return origGetInputPos ? origGetInputPos(index) : [this.pos?.[0] ?? 0, this.pos?.[1] ?? 0];
    };

    const origResize = node.onResize;
    node.onResize = function () {
      origResize?.apply(this, arguments);
      if (this.__aun_configuring || this.__aun_toggling_compact) return;
      if (!isFixedSizeNode(this)) return;
      const height = Number(this.size?.[1]);
      if (!Number.isFinite(height) || height <= 0) return;
      // The canvas sets resizing_node for the whole corner drag: that is the
      // reliable "the user sized this" signal. Layout / computeSize passes must
      // never overwrite the stored per-mode height.
      if (app?.canvas?.resizing_node === this) {
        saveModeHeight(this, height, isCompactPreview(this));
        return;
      }
      if (app?.canvas && "resizing_node" in app.canvas) return;
      clearTimeout(this.__aun_v3_resize_timer);
      const self = this;
      this.__aun_v3_resize_timer = setTimeout(() => {
        if (self.__aun_configuring || self.__aun_toggling_compact) return;
        if (!isFixedSizeNode(self)) return;
        const h = Number(self.size?.[1]);
        if (!Number.isFinite(h) || h <= 0) return;
        try {
          const floor = Number(self.computeSize?.()?.[1]);
          if (Number.isFinite(floor) && Math.abs(h - floor) <= 1) return;
        } catch (_) {}
        saveModeHeight(self, h, isCompactPreview(self));
      }, 150);
    };

    const origConfigure = node.onConfigure;
    node.onConfigure = function () {
      this.__aun_configuring = true;
      origConfigure?.apply(this, arguments);
      applyCompactWidgetVisibility(this);
      syncCompactSlotLabels(this);
      installDrawSlotLabelSwap(this);
      const compact = isCompactPreview(this);
      const savedH = getSavedModeHeight(this, compact);
      if (savedH > 0) {
        this.size[1] = savedH;
        saveModeHeight(this, savedH, compact);
      }
      this.__aun_configuring = false;
      try {
        syncCollapseVueLabels();
      } catch (_) {}
    };

    const origDrawFg = node.onDrawForeground;
    node.onDrawForeground = function (ctx) {
      origDrawFg?.apply(this, arguments);
      try {
        if (syncCompactSlotLabels(this)) {
          this.graph?.setDirtyCanvas(true, false);
        }
      } catch (_) {}
    };

    const origDblClick = node.onDblClick;
    node.onDblClick = function (event, pos) {
      origDblClick?.apply(this, arguments);
      if (Array.isArray(pos) && typeof pos[1] === "number" && pos[1] < 0) return;
      if (app?.canvas?.interacting_widget || app?.canvas?.active_widget) return;
      const el = document.activeElement;
      if (
        el &&
        (el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          el.classList?.contains("litegraph") ||
          el.id?.includes("widget"))
      )
        return;
      withUESuppressed(this, () => toggleCompactPreview(this));
    };

    const origMenu = node.getExtraMenuOptions;
    node.getExtraMenuOptions = function (canvas, options) {
      try {
        origMenu?.apply(this, [canvas, options]);
      } catch (e) {
        console.warn("[AUN] menu hook failed", e);
      }
      const on = isCompactPreview(this);
      options.push({
        content: on ? "Show Controls" : "Preview Mode",
        callback: () => toggleCompactPreview(this),
      });
    };

    node.__aun_v3_compact_hooked = true;
  }

  // Re-apply on every load: nodeCreated fires before properties are restored
  // from the workflow JSON; loadedGraphNode/onConfigure also call this.
  applyCompactWidgetVisibility(node);
  syncCompactSlotLabels(node);
  installDrawSlotLabelSwap(node);
  try {
    syncCollapseVueLabels();
  } catch (_) {}
}

// Nodes that currently own a DOM media preview, for per-frame collapse sync.
const PREVIEW_NODES = new Set();

// Off-screen nodes are culled by LiteGraph, so the media widget's draw()/
// offsetDOMWidget never runs and the DOM preview would stay pinned at its old
// screen spot after a viewport jump (e.g. bookmark), with no node body to
// dismiss. Treat them like hidden.
function isPreviewOffScreen(node, canvas) {
  if (!canvas?.canvas || !node?.pos || !node?.size) return false;
  const ds = canvas.ds;
  if (!ds) return false;
  const rect = canvas.canvas.getBoundingClientRect();
  const scale = ds.scale;
  const x = rect.left + (node.pos[0] + ds.offset[0]) * scale;
  const y = rect.top + (node.pos[1] + ds.offset[1]) * scale;
  const w = (node.size[0] || 300) * scale;
  const h = (node.size[1] || 100) * scale;
  const m = 64;
  return x + w < -m || x > rect.width + m || y + h < -m || y > rect.height + m;
}

// Keep the DOM preview in sync with the node's native collapsed state
// (ComfyUI's collapse dot). When collapsed, draw() isn't called for the
// widget, so the overlay would otherwise stay visible.
function applyPreviewVisibility(node) {
  const state = PREVIEW_REGISTRY.get(node);
  if (!state) return;
  // Inactive workflow tabs keep their graphs (and nodes) alive on frontend
  // 1.61.5+, so previews from a hidden workflow must not float over the
  // active tab.
  const hiddenGraph = !!(node?.graph && app?.canvas?.graph && node.graph !== app.canvas.graph);
  const hidden =
    !!node?.flags?.collapsed || hiddenGraph || isPreviewOffScreen(node, app?.canvas);
  for (const w of state.widgets) {
    if (!w?.inputEl) continue;
    w.inputEl.style.display =
      hidden || w.isHidden || w._tooShort ? "none" : "block";
  }
}

function getFixedPreviewTop(node, previewWidget) {
  const titleH = globalThis.LiteGraph?.NODE_TITLE_HEIGHT ?? 30;
  const slotH = globalThis.LiteGraph?.NODE_SLOT_HEIGHT ?? 20;
  const widgetH = globalThis.LiteGraph?.NODE_WIDGET_HEIGHT ?? 24;
  const slotStart = Number(node?.constructor?.slot_start_y ?? 0);
  if (isCompactPreview(node)) {
    // Compact mode collapses all sockets onto one row; the preview fills the
    // rest of the node below those dots.
    return Math.max(6, slotStart + slotH + 2);
  }
  const socketRows = Math.max(
    node?.inputs?.length || 0,
    node?.outputs?.length || 0,
    1,
  );
  let bottom = Math.max(titleH, slotStart + socketRows * slotH);
  for (const w of node?.widgets || []) {
    if (!w || w === previewWidget) continue;
    if (w.isHidden || w.hidden) continue;
    const wH = Math.max(
      0,
      w.computeSize?.(node.size?.[0] ?? 300)?.[1] ?? widgetH,
    );
    if (Number.isFinite(w.last_y)) {
      bottom = Math.max(bottom, w.last_y + wH);
    } else {
      bottom += wH + 4;
    }
  }
  return bottom;
}

// V3 previews are positioned every frame from the node's canvas geometry.
// They never rely on widget.draw (which newer frontends can skip/cull) and
// never feed media dimensions back into the node size.
function positionFixedPreviewOverlays(node) {
  const state = PREVIEW_REGISTRY.get(node);
  const widgets = (state?.widgets || []).filter((w) => w?.inputEl);
  if (!widgets.length) return;

  const canvas = app?.canvas;
  const hiddenGraph = !!(node?.graph && canvas?.graph && node.graph !== canvas.graph);
  const hidden =
    !!state.hidden ||
    !!node?.flags?.collapsed ||
    hiddenGraph ||
    isPreviewOffScreen(node, canvas) ||
    !canvas?.canvas ||
    !canvas?.ds;
  if (hidden) {
    for (const w of widgets) w.inputEl.style.display = "none";
    return;
  }

  const ds = canvas.ds;
  const rect = canvas.canvas.getBoundingClientRect();
  const scale = ds.scale;
  const screenX = rect.left + (node.pos[0] + ds.offset[0]) * scale;
  const screenY = rect.top + (node.pos[1] + ds.offset[1]) * scale;
  const nodeW = (node.size?.[0] || 300) * scale;
  const nodeH = (node.size?.[1] || 100) * scale;
  const pad = 4 * scale;
  const gap = 4 * scale;
  const topY = getFixedPreviewTop(node, widgets[0]) * scale + pad;
  const availableW = Math.max(0, nodeW - pad * 2);
  const availableH = Math.max(0, nodeH - topY - pad);
  const eachH = (availableH - gap * (widgets.length - 1)) / widgets.length;
  const origin = canvasOverlayOrigin();
  const compact = isCompactPreview(node);

  widgets.forEach((w, i) => {
    if (availableW <= 0 || eachH < 16 || w.isHidden) {
      w.inputEl.style.display = "none";
      return;
    }
    // The mute state is only initialised when the preview is created (the
    // default from preview_sound). Never re-apply it per frame: the video's
    // own mute control must be able to mute/unmute instantly until the next
    // preview replaces this one.
    const showPills =
      compact && !!w.pillsEl && eachH >= PILL_BAR_HEIGHT + 12;
    if (w.pillsEl) {
      const pillDisplay = showPills ? "flex" : "none";
      if (w.pillsEl.style.display !== pillDisplay) {
        w.pillsEl.style.display = pillDisplay;
      }
    }
    const barH = showPills ? PILL_BAR_HEIGHT : 0;
    if (w.mediaEl) {
      Object.assign(w.mediaEl.style, {
        position: "absolute",
        left: "0px",
        top: `${barH}px`,
        width: "100%",
        height: `${Math.max(0, eachH - barH)}px`,
      });
    }
    Object.assign(w.inputEl.style, {
      display: "block",
      position: "absolute",
      zIndex: 5,
      transformOrigin: "0 0",
      transform: "none",
      maxHeight: "none",
      left: `${screenX - origin.left + pad}px`,
      top: `${screenY - origin.top + topY + i * (eachH + gap)}px`,
      width: `${availableW}px`,
      height: `${Math.max(0, eachH)}px`,
    });
  });
}

function startPreviewCollapseLoop() {
  function tick() {
    for (const node of PREVIEW_NODES) {
      if (isFixedSizeNode(node)) {
        positionFixedPreviewOverlays(node);
      } else {
        applyPreviewVisibility(node);
      }
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
startPreviewCollapseLoop();

function updateWidgetVisibility(widget, hidden, node) {
  if (!widget) return;
  widget.isHidden = hidden;
  if (widget.inputEl) {
    widget.inputEl.hidden = hidden;
    widget.inputEl.style.display =
      hidden || widget._tooShort ? "none" : "block";
  }
  if (hidden && widget.mediaEl?.pause) {
    widget.mediaEl.pause();
  } else if (!hidden && widget.mediaEl?.play && widget.type === "video") {
    widget.mediaEl.play().catch(() => {});
  }
  if (!isFixedSizeNode(node) && node?.setSize && node?.computeSize) {
    node.setSize(node.computeSize(node.size));
  }
  node?.graph?.setDirtyCanvas(true);
}

function chainCallback(target, property, callback) {
  if (!target) return;
  const previous = target[property];
  target[property] = function (...args) {
    const result = previous?.apply(this, args);
    const chained = callback?.apply(this, args);
    return chained ?? result;
  };
}

function forwardPreviewEvents(element) {
  if (!element || !app?.canvas) return;
  const forwarders = [
    ["contextmenu", "_mousedown_callback"],
    ["pointerdown", "_mousedown_callback"],
    ["pointermove", "_mousemove_callback"],
    ["pointerup", "_mouseup_callback"],
    ["mousewheel", "_mousewheel_callback"],
  ];
  forwarders.forEach(([eventName, handlerName]) => {
    element.addEventListener(
      eventName,
      (event) => {
        event.preventDefault();
        event.stopPropagation();
        const handler = app.canvas?.[handlerName];
        handler?.call(app.canvas, event);
      },
      true,
    );
  });
}

function getPreviewState(node) {
  let state = PREVIEW_REGISTRY.get(node);
  if (!state) {
    state = { widgets: [], hidden: false };
    PREVIEW_REGISTRY.set(node, state);
  }
  return state;
}

function offsetDOMWidget(widget, ctx, node, widgetWidth, widgetY, height) {
  const margin = 10; // outer vertical spacing inside the node's widget area
  const padding = 15; // inner horizontal padding inside the node

  // Compose canvas->CSS transform
  const elRect = ctx.canvas.getBoundingClientRect();
  const M = new DOMMatrix()
    .scaleSelf(
      elRect.width / ctx.canvas.width,
      elRect.height / ctx.canvas.height,
    )
    .multiplySelf(ctx.getTransform());

  // Compute top-left and bottom-right corners of the inner content rect in CSS pixels
  const y1 = widgetY + margin;
  const h = Math.max(0, height || 160) - margin; // subtract bottom margin
  const y2 = y1 + Math.max(0, h);

  const p1 = new DOMPoint(padding, y1).matrixTransform(M);
  const p2 = new DOMPoint(
    Math.max(0, widgetWidth - padding),
    y2,
  ).matrixTransform(M);
  const origin = canvasOverlayOrigin();

  Object.assign(widget.inputEl.style, {
    transformOrigin: "0 0",
    transform: "none", // width/height/pos are absolute in CSS pixels already
    left: `${elRect.left + p1.x - origin.left}px`,
    top: `${elRect.top + p1.y - origin.top}px`,
    width: `${Math.max(0, p2.x - p1.x)}px`,
    height: `${Math.max(0, p2.y - p1.y)}px`,
    position: "absolute",
    zIndex: 5,
  });
}

const PILL_STYLE = `
  display: none;
  align-items: center;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(18, 18, 22, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.2);
  color: #f2f2f5;
  font: 600 10px/1.25 sans-serif;
  white-space: nowrap;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
`;

function toPositiveNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function normalizePreviewInfo(params) {
  return {
    width: toPositiveNumber(params?.width),
    height: toPositiveNumber(params?.height),
    frame_rate: toPositiveNumber(params?.frame_rate),
    count: toPositiveNumber(params?.count ?? params?.frame_count),
    preview_sound: !!params?.preview_sound,
  };
}

function formatFpsValue(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return "";
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

function updatePreviewPills(widget) {
  if (!widget?.__resPill || !widget?.__framePill) return;
  const info = widget.info || {};
  let resText = "";
  if (info.width > 0 && info.height > 0) {
    resText = `${Math.round(info.width)}x${Math.round(info.height)}`;
    const fps = formatFpsValue(info.frame_rate);
    if (fps) resText += `@${fps}fps`;
  }
  const framesText = info.count > 0 ? `${Math.round(info.count)} frames` : "";
  widget.__resPill.textContent = resText;
  widget.__resPill.style.display = resText ? "inline-flex" : "none";
  widget.__framePill.textContent = framesText;
  widget.__framePill.style.display = framesText ? "inline-flex" : "none";
}

function createMediaWidget(name, url, format, node, params = {}) {
  const type = (format || "image/webp").split("/")[0];
  const fixedSize = isFixedSizeNode(node);
  const info = normalizePreviewInfo(params);
  const soundSetting = getPreviewSoundSetting(node);
  const previewSound =
    soundSetting === undefined ? !!info.preview_sound : soundSetting;

  const widget = {
    name,
    type,
    value: url,
    inputEl: null,
    aspectRatio: null,
    mediaEl: null,
    isHidden: false,
    fixedSize,
    info,
    previewSound,
    pillsEl: null,
    __resPill: null,
    __framePill: null,
    draw(ctx, node, widgetWidth, widgetY) {
      if (!this.inputEl || this.isHidden) return;
      // Hide while natively collapsed; draw isn't called for collapsed nodes,
      // but this restores visibility once expanded.
      if (node?.flags?.collapsed) {
        this.inputEl.style.display = "none";
        return;
      }
      if (this.fixedSize) {
        // Positioned every frame by the overlay loop against the node's
        // canvas geometry; draw must not interfere so the node never resizes
        // or lets non-main draw passes corrupt the overlay placement.
        return;
      }
      let desiredHeight = 160;
      if (this.aspectRatio && this.aspectRatio > 0) {
        const innerW = Math.max(0, widgetWidth - 30);
        desiredHeight = Math.max(0, innerW / this.aspectRatio) + 10;
      }
      offsetDOMWidget(this, ctx, node, widgetWidth, widgetY, desiredHeight);
    },
    computeSize(width) {
      if (this.isHidden || this.inputEl?.hidden) {
        return [width, 0];
      }
      if (this.fixedSize) {
        // Takes no layout height: the node size is user-controlled, and the
        // preview draws into whatever empty area remains below the widgets.
        return [width, 0];
      }
      if (this.aspectRatio && !this.inputEl?.hidden) {
        const h = (node.size[0] - 30) / this.aspectRatio;
        return [width, h > 0 ? h : 0];
      }
      // Reserve sensible space so the preview is visible before metadata loads
      return [width, 160];
    },
    onRemoved() {
      this.inputEl?.remove();
      this.inputEl = null;
    },
  };

  const isVideo = type === "video";
  const el = document.createElement(isVideo ? "video" : "img");
  el.style.position = "absolute";
  el.style.left = "0px";
  el.style.top = "0px";
  el.style.width = "100%";
  el.style.height = "100%";
  el.style.objectFit = "contain"; // keep aspect and center within the container
  el.draggable = false;

  if (isVideo) {
    el.muted = !previewSound;
    el.defaultMuted = !previewSound;
    el.volume = getSavedPreviewVolume(node);
    // Persist the user's volume across runs/reloads and mute/unmute cycles.
    // Ignore muted events so a muted browser never overwrites the level with 0.
    el.addEventListener("volumechange", () => {
      if (!el.muted) savePreviewVolume(node, el.volume);
    });
    el.autoplay = true;
    el.loop = true;
    el.controls = true;
    if (previewSound) {
      el.addEventListener(
        "canplay",
        () => {
          el.play().catch(() => {});
        },
        { once: true },
      );
    }
    el.addEventListener("loadedmetadata", () => {
      if (fixedSize) {
        if (!widget.info.width && el.videoWidth) widget.info.width = el.videoWidth;
        if (!widget.info.height && el.videoHeight) widget.info.height = el.videoHeight;
        updatePreviewPills(widget);
        return;
      }
      if (el.videoWidth && el.videoHeight) {
        widget.aspectRatio = el.videoWidth / el.videoHeight;
        node.setSize([
          node.size[0],
          node.computeSize([node.size[0], node.size[1]])[1],
        ]);
        node.graph.setDirtyCanvas(true);
      }
    });
  } else {
    el.addEventListener("load", () => {
      if (fixedSize) {
        if (!widget.info.width && el.naturalWidth) widget.info.width = el.naturalWidth;
        if (!widget.info.height && el.naturalHeight) widget.info.height = el.naturalHeight;
        updatePreviewPills(widget);
        return;
      }
      if (el.naturalWidth && el.naturalHeight) {
        widget.aspectRatio = el.naturalWidth / el.naturalHeight;
        node.setSize([
          node.size[0],
          node.computeSize([node.size[0], node.size[1]])[1],
        ]);
        node.graph.setDirtyCanvas(true);
      }
    });
  }

  el.src = url;

  const container = document.createElement("div");
  container.style.display = "block";
  container.style.maxHeight = "100%";
  container.style.position = "absolute";
  container.style.width = "0px";
  container.style.overflow = "hidden"; // keep media within computed node bounds
  if (fixedSize) {
    container.style.background = "#111";
    container.style.borderRadius = "4px";
  }
  container.appendChild(el);
  if (fixedSize) {
    const pillsEl = document.createElement("div");
    pillsEl.style.cssText = `
      display: none;
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: ${PILL_BAR_HEIGHT}px;
      z-index: 2;
      pointer-events: none;
      align-items: center;
      flex-wrap: nowrap;
      overflow: hidden;
      box-sizing: border-box;
      padding: 0 6px;
      gap: 4px;
    `;
    const resPill = document.createElement("span");
    resPill.style.cssText = PILL_STYLE;
    const framePill = document.createElement("span");
    framePill.style.cssText = PILL_STYLE;
    pillsEl.append(resPill, framePill);
    container.appendChild(pillsEl);
    widget.pillsEl = pillsEl;
    widget.__resPill = resPill;
    widget.__framePill = framePill;
    updatePreviewPills(widget);
  }
  forwardPreviewEvents(container);

  widget.inputEl = container;
  widget.mediaEl = el;
  widget.parent = node;
  attachCanvasOverlay(container);

  return widget;
}

const AUNMediaPreview = {
  name: "AUN.media_preview",
  async beforeRegisterNodeDef(nodeType, nodeData) {
    if (!SUPPORTED_NODE_NAMES.has(nodeData.name)) return;

    if (FIXED_SIZE_NODE_NAMES.has(nodeData.name)) {
      const originalOnConfigure = nodeType.prototype.onConfigure;
      nodeType.prototype.onConfigure = function () {
        this.__aunV3FromWorkflow = true;
        return originalOnConfigure?.apply(this, arguments);
      };
    }

    const originalOnExecuted = nodeType.prototype.onExecuted;
    nodeType.prototype.onExecuted = function (message) {
      const r = originalOnExecuted
        ? originalOnExecuted.apply(this, message)
        : undefined;
      const node = this;
      const prefix = PREVIEW_WIDGET_PREFIX;
      const previewState = getPreviewState(node);
      PREVIEW_NODES.add(node);

      if (!node.__aun_preview_collapse_hooked) {
        node.__aun_preview_collapse_hooked = true;
        const origCollapse = node.collapse;
        if (typeof origCollapse === "function") {
          node.collapse = function () {
            const cr = origCollapse.apply(this, arguments);
            applyPreviewVisibility(this);
            return cr;
          };
        }
      }

      if (node.widgets) {
        const pos = node.widgets.findIndex((w) => w.name === `${prefix}_0`);
        if (pos !== -1) {
          for (let i = pos; i < node.widgets.length; i++)
            node.widgets[i].onRemoved?.();
          node.widgets.length = pos;
        }

        previewState.widgets = previewState.widgets.filter((w) => !!w?.inputEl);
        if (previewState.widgets.length && pos === -1) {
          // Widgets were removed outside of this handler; ensure state matches real nodes.
          previewState.widgets.forEach((w) => w.onRemoved?.());
          previewState.widgets = [];
        } else if (pos !== -1) {
          previewState.widgets = [];
        }

        const imgs = message?.images;
        if (Array.isArray(imgs) && imgs.length > 0) {
          imgs.forEach((params, i) => {
            const url = api.apiURL(
              "/view?" + new URLSearchParams(params).toString(),
            );
            const fmt = params.format || "image/webp";
            const widget = createMediaWidget(
              `${prefix}_${i}`,
              url,
              fmt,
              node,
              params,
            );
            updateWidgetVisibility(widget, previewState.hidden, node);
            node.addCustomWidget(widget);
            previewState.widgets.push(widget);
          });
        }
      }

      if (!node.__aun_preview_removed_hooked) {
        node.__aun_preview_removed_hooked = true;
        const originalOnRemoved = node.onRemoved;
        node.onRemoved = function (...args) {
          try {
            if (this.widgets) this.widgets.forEach((w) => w.onRemoved?.());
          } finally {
            PREVIEW_NODES.delete(this);
            PREVIEW_REGISTRY.delete(this);
          }
          return originalOnRemoved?.apply(this, args);
        };
      }

      return r;
    };

    chainCallback(
      nodeType.prototype,
      "getExtraMenuOptions",
      function (_, options) {
        const menu = options ?? [];
        const previewState = PREVIEW_REGISTRY.get(this);
        if (!previewState || !previewState.widgets.length) return menu;

        const hideLabel = `${previewState.hidden ? "Show" : "Hide"} preview`;
        menu.unshift({
          content: hideLabel,
          callback: () => {
            previewState.hidden = !previewState.hidden;
            const node = this;
            previewState.widgets.forEach((w) =>
              updateWidgetVisibility(w, previewState.hidden, node),
            );
            app.graph?.setDirtyCanvas(true, true);
          },
        });
        return menu;
      },
    );
  },

  nodeCreated(node) {
    if (!isFixedSizeNode(node)) return;
    setupV3CompactNode(node);
    requestAnimationFrame(() => {
      try {
        node.properties = node.properties || {};
        if (node.properties.aun_v3_default_size_done) return;
        node.properties.aun_v3_default_size_done = true;
        if (node.__aunV3FromWorkflow) return;
        const width = Math.max(node.size?.[0] ?? 0, 340);
        const cs = typeof node.computeSize === "function" ? node.computeSize() : null;
        const baseH = Math.max(node.size?.[1] ?? 0, cs?.[1] ?? 0);
        const targetH = baseH + 240;
        if (typeof node.setSize === "function") node.setSize([width, targetH]);
        else if (Array.isArray(node.size)) {
          node.size[0] = width;
          node.size[1] = targetH;
        }
        saveModeHeight(node, targetH, false);
        saveModeHeight(node, targetH, true);
        node.setDirtyCanvas?.(true, true);
        app.graph?.setDirtyCanvas?.(true, true);
      } catch (e) {
        // Size is cosmetic; never break node creation over it.
      }
    });
  },

  loadedGraphNode(node) {
    if (!isFixedSizeNode(node)) return;
    setupV3CompactNode(node);
  },
};

app.registerExtension(AUNMediaPreview);
