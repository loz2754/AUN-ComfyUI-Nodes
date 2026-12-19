import { app } from "../../scripts/app.js";
import { collapsedSlotPos, forceGraphRedraw, syncCollapseVueLabels, withUESuppressed } from "./index.js";

const PK = "collapse_connections";
const SETTING_ID = "AUN.CollapseConnections.Enabled";
const SKIP_SETTING_ID = "AUN.CollapseConnections.SkipClasses";
const USER_HEIGHT_KEY = "__aun_gc_userHeight";
const PINNED_HEIGHT_KEY = "__aun_gc_pinnedHeight";

const SKIP_CLASSES = new Set([
  "AUNInputs", "AUNInputsBasic", "AUNInputsRefine", "AUNInputsRefineBasic",
  "AUNInputsDiffusers", "AUNInputsDiffusersBasic", "AUNInputsDiffusersRefineBasic",
  "AUNInputsHybrid", "AUNInputsWan22Basic", "AUNInputsMiniMaxH3Basic",
  "AUNKSamplerPlusV2", "AUNKSamplerPlusv3", "AUNKSamplerPlusv4", "AUNWan22MoE",
  "AUNSaveImage", "AUNSaveImageV2", "AUNSaveVideoV3",
  "AUNShowAnyMulti", "AUNPassthroughAnyMulti",
  // Own stretch sizing (num_inputs visibility + manual resize sharing) fights
  // the global resizer; single output slot means collapse is a visual no-op.
  "AUNStringListBuilder",
  "AUNScanAndShowWidgets",
  "AUNImageSliderComparer", "AUNAddToPromptMulti",
  // The card mirrors widgets into its own rows (conditional rows + More
  // group); the global hook's height maths would fight it. Its own
  // socket-only Collapse Connections lives in AUN_load_image_pro.js.
  "AUNImageLoaderPro",
  "AUNManualAutoImageSwitch",
  "AUNWildcardAddToPrompt",
  "AUNLoraStackWithTriggers", "AUNLoraStackWithTriggersModelClip", "AUNLoRAsByPromptIndex", "AUNRandomLoraModelOnly", "AUNRandomLoraModelOnlyMulti",
  "AUNMultiGroupUniversal", "AUNMultiUniversal",
  "AUNMultiMuteIndex", "AUNMultiBypassIndex",
  "AUNTextIndexSwitch4", "AUNTextIndexSwitch3", "AUNTextIndexSwitch", "AUNRandomTextIndexSwitch", "AUNRandomTextIndexSwitchV2", "AUNTextIndexSwitch5", "AUNTextIndexSwitch5Diffusers",
  "AUNInputsBasicSwitch",
  "TextSwitch2InputWithTextOutput",
  "AUNCollapseConnectionsController",
  "AUNKeywordFaceIDSettings",
  "AUNKeywordPresetSelector",
  "AUNMatchReplace",
  "AUNPresetManager",
  "AUNApplyPresetToNode",
  // Own Collapse Connections (web/AUN_kandinsky_imagesr.js): its four output
  // slots need the collapsed height computed locally so the extra rows close.
  "AUNKandinskyImageSR",
  // Own preview-mode toggle (AUN_vhs_video_combine_preview.js) — keep the
  // global collapse system from fighting it.
  "VHS_VideoCombine",
]);

let globalDefault = false;
let userSkipClasses = new Set();

function isWidgetLinked(node, slot) {
  return !!(node.widgets?.length && slot.widget);
}

function isSubgraphNode(node) {
  return !!(node.getInnerGraph?.() || node.subgraph || node.inner_graph);
}

function shouldSkip(node) {
  return isSubgraphNode(node) || SKIP_CLASSES.has(node.comfyClass) || userSkipClasses.has(node.comfyClass);
}

export function isConnectionCollapsed(node) {
  return typeof node.properties?.[PK] === "boolean" ? node.properties[PK] : false;
}

function applyCollapseState(node) {
  if (!node || !node.__aun_global_collapse_hooked) return;

  const origGetOutputPos = node.__aun_gc_origGetOutputPos;
  const origGetInputPos = node.__aun_gc_origGetInputPos;
  const origComputeSize = node.__aun_gc_origComputeSize;
  const origDrawFg = node.__aun_gc_origDrawFg;

  if (!globalDefault) {
    // Feature is off – restore original functions so the node behaves as
    // though this extension never touched it.
    node.getOutputPos = origGetOutputPos;
    node.getInputPos = origGetInputPos;
    node.computeSize = origComputeSize;
    node.onDrawForeground = origDrawFg;
    return;
  }

  node.getOutputPos = function (index) {
    return isConnectionCollapsed(this) ? collapsedSlotPos(this, false, origGetOutputPos) : origGetOutputPos(index);
  };

  node.getInputPos = function (index) {
    return isConnectionCollapsed(this) ? collapsedSlotPos(this, true, origGetInputPos) : origGetInputPos(index);
  };

  node.computeSize = function (out) {
    const s = origComputeSize(out);
    if (isConnectionCollapsed(this)) {
      const ni = this.inputs?.filter((i) => !isWidgetLinked(this, i)).length || 0;
      const no = this.outputs?.length || 0;
      const rows = Math.max(ni, no);
      const collapsedH = s[1] - Math.max(0, rows - 1) * LiteGraph.NODE_SLOT_HEIGHT;
      // Only a height the user set by hand is a floor. The pre-collapse
      // height saved for expand-restore already includes every output-slot
      // row, so using it here would keep the freed rows visible as blank space.
      const pinnedH = this.properties?.[PINNED_HEIGHT_KEY];
      s[1] = Math.max(collapsedH, pinnedH || 0);
    }
    return s;
  };

  node.onDrawForeground = function (ctx) {
    if (origDrawFg) origDrawFg.apply(this, arguments);
    const c = isConnectionCollapsed(this);
    for (const slot of [...(this.inputs || []), ...(this.outputs || [])]) {
      if (isWidgetLinked(this, slot)) continue;
      if (!c) {
        if ('__aun_gc_origLabel' in slot) {
          slot.label = slot.__aun_gc_origLabel;
          delete slot.__aun_gc_origLabel;
        }
        if ('__aun_collapse_origLabel' in slot) {
          slot.label = slot.__aun_collapse_origLabel;
          delete slot.__aun_collapse_origLabel;
        }
        if (slot.label === "" || slot.label === " ") {
          delete slot.label;
        }
        continue;
      }
      if (!('__aun_gc_origLabel' in slot)) {
        slot.__aun_gc_origLabel = slot.label;
      }
      // NOTE: falsy "" (not " ") so `label || name` readers (e.g. Use
      // Everywhere broadcast matching) fall back to the real slot name.
      slot.label = "";
    }
  };
}

function applyNodeCollapse(node, goingToCollapse) {
  if (!node) return;
  node.properties = node.properties || {};

  if (goingToCollapse && !isConnectionCollapsed(node)) {
    node.properties[USER_HEIGHT_KEY] = node.size[1];
  }

  node.properties[PK] = goingToCollapse;
  applyCollapseState(node);

  if (goingToCollapse) {
    const h = node.computeSize()[1];
    node.setSize([node.size[0], h]);
  } else {
    // Restore slot labels that were hidden during collapse.
    for (const slot of [...(node.inputs || []), ...(node.outputs || [])]) {
      if (isWidgetLinked(node, slot)) continue;
      if ('__aun_gc_origLabel' in slot) {
        slot.label = slot.__aun_gc_origLabel;
        delete slot.__aun_gc_origLabel;
      }
      if ('__aun_collapse_origLabel' in slot) {
        slot.label = slot.__aun_collapse_origLabel;
        delete slot.__aun_collapse_origLabel;
      }
      if (slot.label === "" || slot.label === " ") {
        delete slot.label;
      }
    }
    const savedH = node.properties[USER_HEIGHT_KEY];
    const pinnedH = node.properties[PINNED_HEIGHT_KEY];
    const expandedH = Math.max(savedH || node.computeSize()[1], pinnedH || 0);
    node.setSize([node.size[0], expandedH]);
    delete node.properties[USER_HEIGHT_KEY];
  }
  node.graph?.setDirtyCanvas(true, true);
}

function toggleNodeCollapse(node) {
  if (!node) return;
  applyNodeCollapse(node, !isConnectionCollapsed(node));
  syncCollapseVueLabels();
}

// Programmatically collapse/expand a single node's connections. Used by the
// AUNCollapseConnectionsController node; the caller gates on globalDefault.
export function setNodeCollapseConnections(node, collapse) {
  if (!node) return;
  // User skip-list always wins – those nodes must never be touched.
  if (userSkipClasses.has(node.comfyClass)) return;

  const next = !!collapse;
  if (isConnectionCollapsed(node) === next) return;

  if (SKIP_CLASSES.has(node.comfyClass)) {
    // AUN nodes ship their own collapse-connections renderer that reads
    // properties[PK] live. Prefer a per-node hook that mirrors the node's own
    // toggle (each node decides whether/how to resize); never force a size here,
    // or user-set node sizing gets clobbered (e.g. AUNSaveImageV2, AUNShowAnyMulti).
    if (typeof node.__aun_remoteCollapse === "function") {
      node.__aun_remoteCollapse(next);
      syncCollapseVueLabels();
      return;
    }
    node.properties = node.properties || {};
    node.properties[PK] = next;
    node.graph?.setDirtyCanvas(true, true);
    syncCollapseVueLabels();
    return;
  }

  if (!node.__aun_global_collapse_hooked) hookNode(node);
  applyNodeCollapse(node, next);
  syncCollapseVueLabels();
}

// Resolve a controller node's targets against the live graph is handled by the
// AUNCollapseConnectionsController web extension (AUN_collapse_connections_controller.js),
// which resolves targets itself and calls setNodeCollapseConnections per node.

function recordPinnedHeight(node) {
  const height = Number(node.size?.[1]);
  if (!Number.isFinite(height) || height <= 0) return;
  node.properties = node.properties || {};
  node.properties[PINNED_HEIGHT_KEY] = height;
}

// Track a height the user set by dragging the resize corner. Layout and
// computeSize resizes must never become a floor, or collapse can never close
// the output-slot rows it freed.
function installPinnedHeightTracking(node) {
  const origResize = node.onResize;
  node.onResize = function () {
    const result = origResize?.apply(this, arguments);
    if (!globalDefault) return result;
    // The canvas sets resizing_node for the whole corner drag on the classic
    // canvas; that is the reliable "the user sized this" signal.
    if (app?.canvas?.resizing_node === this) {
      recordPinnedHeight(this);
      return result;
    }
    // Classic canvas reports resizing_node (null when not dragging): trust it
    // alone so layout resizes are never mistaken for a hand-size.
    if (app?.canvas && "resizing_node" in app.canvas) return result;
    // Renderers without resizing_node: compare once the resize settles.
    clearTimeout(this.__aun_gc_pinTimer);
    const self = this;
    this.__aun_gc_pinTimer = setTimeout(() => {
      if (!globalDefault) return;
      const h = Number(self.size?.[1]);
      if (!Number.isFinite(h) || h <= 0) return;
      if (typeof self.computeSize === "function") {
        try {
          const floor = Number(self.computeSize()[1]);
          if (Number.isFinite(floor) && Math.abs(h - floor) <= 1) return;
        } catch (err) {}
      }
      recordPinnedHeight(self);
    }, 150);
    return result;
  };
}

function hookNode(node) {
  if (!node || node.__aun_global_collapse_hooked) return;
  if (!globalDefault) return;
  if (shouldSkip(node)) return;

  node.properties = node.properties || {};

  node.__aun_gc_origGetOutputPos = node.getOutputPos.bind(node);
  node.__aun_gc_origGetInputPos = node.getInputPos.bind(node);
  node.__aun_gc_origComputeSize = (node.computeSize || (() => node.size)).bind(node);
  node.__aun_gc_origDrawFg = node.onDrawForeground;

  const origDblClick = node.onDblClick;
  node.onDblClick = function (event, pos) {
    origDblClick?.apply(this, arguments);
    if (!globalDefault) return;
    if (shouldSkip(this)) return;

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

    // On UE's own nodes the UE dialog wins (nothing AUN-side to suppress).
    const cc = this.comfyClass || "";
    if (
      cc.startsWith("Anything Everywhere") ||
      cc === "Seed Everywhere" ||
      cc === "Prompts Everywhere"
    )
      return;

    // AUN double-click takes precedence over UE's restrictions dialog.
    withUESuppressed(this, () => toggleNodeCollapse(this));
  };

  const origMenu = node.getExtraMenuOptions;
  node.getExtraMenuOptions = function (canvas, options) {
    try {
      origMenu?.apply(this, [canvas, options]);
    } catch (e) {
      console.warn("[AUN] menu hook failed", e);
    }
    if (!globalDefault) return;
    if (shouldSkip(this)) return;
    const on = isConnectionCollapsed(this);
    options.push({
      content: on ? "Show Connections" : "Collapse Connections",
      callback: () => toggleNodeCollapse(this),
    });
  };

  const origConfigure = node.onConfigure;
  node.onConfigure = function () {
    origConfigure?.apply(this, arguments);
    applyCollapseState(this);
    if (isConnectionCollapsed(this)) {
      const h = this.computeSize()[1];
      this.setSize([this.size[0], h]);
    }
  };

  node.__aun_global_collapse_hooked = true;
  installPinnedHeightTracking(node);
}

function cleanupAllNodes(graph) {
  if (!graph?._nodes) return;
  for (const node of graph._nodes) {
    if (!node.__aun_global_collapse_hooked) continue;
    clearTimeout(node.__aun_gc_pinTimer);
    if (node.properties?.[USER_HEIGHT_KEY] != null) {
      const h = Math.max(
        node.properties[USER_HEIGHT_KEY] || node.computeSize()[1],
        node.properties[PINNED_HEIGHT_KEY] || 0
      );
      node.setSize([node.size[0], h]);
      delete node.properties[USER_HEIGHT_KEY];
    }
    delete node.properties?.[PINNED_HEIGHT_KEY];
    if (node.properties?.[PK]) {
      node.properties[PK] = false;
      applyCollapseState(node);
    }
    // Restore slot labels before restoring original onDrawForeground.
    for (const slot of [...(node.inputs || []), ...(node.outputs || [])]) {
      if (isWidgetLinked(node, slot)) continue;
      if ('__aun_gc_origLabel' in slot) {
        slot.label = slot.__aun_gc_origLabel;
        delete slot.__aun_gc_origLabel;
      }
      if ('__aun_collapse_origLabel' in slot) {
        slot.label = slot.__aun_collapse_origLabel;
        delete slot.__aun_collapse_origLabel;
      }
      if (slot.label === "" || slot.label === " ") {
        delete slot.label;
      }
    }
    // Restore original functions so the node behaves as though this
    // extension never touched it.
    if (node.__aun_gc_origGetOutputPos) node.getOutputPos = node.__aun_gc_origGetOutputPos;
    if (node.__aun_gc_origGetInputPos) node.getInputPos = node.__aun_gc_origGetInputPos;
    if (node.__aun_gc_origComputeSize) node.computeSize = node.__aun_gc_origComputeSize;
    if (node.__aun_gc_origDrawFg != null) node.onDrawForeground = node.__aun_gc_origDrawFg;
  }
  forceGraphRedraw(app);
  syncCollapseVueLabels();
}

// Read-only accessor for other extensions (e.g. the controller node overlay).
export function isGlobalCollapseEnabled() {
  return globalDefault;
}

// Returns true when a node can be programmatically collapsed via
// setNodeCollapseConnections (e.g. by the All Graph button or the controller's
// target slots). Non-SKIP_CLASSES nodes are always eligible (handled by the
// global collapse system). SKIP_CLASSES nodes are only eligible when they ship
// their own __aun_remoteCollapse hook.
export function canRemoteCollapse(node) {
  if (!shouldSkip(node)) return true;
  return typeof node.__aun_remoteCollapse === "function";
}

// ── Draw-time label swap ─────────────────────────────────────────────────
// Collapse stores "" (falsy) so `label || name` readers (e.g. Use Everywhere
// broadcast matching) fall back to the real slot name. The canvas renderer,
// however, renders the slot name for falsy labels — piling every name onto
// the single converged anchor. Swap "" -> " " for the duration of the draw
// call only, so the display stays blank while stored data stays UE-friendly.
// Queue-time UE analysis never runs mid-draw (single-threaded JS), so it
// always observes "". Only exact-"" slots on collapsed nodes are touched;
// compact-mode " " labels and untouched slots are never affected.
const DRAW_SWAP_FLAG = "__aun_gc_drawSwapped";

function swapLabelsForDraw(node) {
  if (!node?.properties?.[PK]) return;
  if (isSubgraphNode(node)) return;
  for (const slot of [...(node.inputs || []), ...(node.outputs || [])]) {
    if (!slot || slot.label !== "") continue;
    if (isWidgetLinked(node, slot)) continue;
    slot.label = " ";
    slot[DRAW_SWAP_FLAG] = true;
    try {
      globalThis.__aunGcSwapCount = (globalThis.__aunGcSwapCount || 0) + 1;
    } catch (err) {}
  }
}

function restoreLabelsAfterDraw(node) {
  if (!node) return;
  for (const slot of [...(node.inputs || []), ...(node.outputs || [])]) {
    if (!slot || !slot[DRAW_SWAP_FLAG]) continue;
    delete slot[DRAW_SWAP_FLAG];
    if (slot.label === " ") slot.label = "";
  }
}

function wrapDrawNodeOnce() {
  if (typeof LGraphCanvas === "undefined") return;
  if (LGraphCanvas.prototype.__aun_gc_drawWrapped) return;
  const origDrawNode = LGraphCanvas.prototype.drawNode;
  if (typeof origDrawNode !== "function") return;
  LGraphCanvas.prototype.drawNode = function (node, ctx) {
    swapLabelsForDraw(node);
    try {
      return origDrawNode.apply(this, arguments);
    } finally {
      restoreLabelsAfterDraw(node);
    }
  };
  LGraphCanvas.prototype.__aun_gc_drawWrapped = true;
}

// ── Draw-time label swap, level 2: drawSlots ────────────────────────────
// The drawNode-level swap above is NOT sufficient on its own: the core
// drawNode body calls node.onDrawForeground() BEFORE node.drawSlots(), and
// AUN's per-frame foreground blanking resets labels to "" there — erasing
// the swap one step ahead of the text pass. Wrapping drawSlots (which runs
// after the foreground hook and owns the only slot-text pass) closes the
// gap. Render-only: queue-time readers such as Use Everywhere never call
// drawSlots, so they always observe "".
function wrapDrawSlotsOnce() {
  try {
    const nodes = app?.graph?._nodes || [];
    const sample = nodes.find((n) => n && typeof n.drawSlots === "function");
    if (!sample) return false;
    // Find the prototype that owns drawSlots so subclasses are covered too.
    let proto = Object.getPrototypeOf(sample);
    while (
      proto &&
      !Object.prototype.hasOwnProperty.call(proto, "drawSlots")
    ) {
      proto = Object.getPrototypeOf(proto);
    }
    if (!proto) proto = Object.getPrototypeOf(sample);
    if (!proto || proto.__aun_gc_slotsWrapped) return true;
    const origDrawSlots = proto.drawSlots;
    if (typeof origDrawSlots !== "function") return false;
    proto.drawSlots = function (ctx, opts) {
      swapLabelsForDraw(this);
      try {
        return origDrawSlots.apply(this, arguments);
      } finally {
        restoreLabelsAfterDraw(this);
      }
    };
    proto.__aun_gc_slotsWrapped = true;
    return true;
  } catch (err) {
    return false;
  }
}

app.registerExtension({
  name: "AUN.GlobalCollapseConnections",
  nodeCreated: (node) => hookNode(node),
  loadedGraphNode: (node) => hookNode(node),
  afterConfigureGraph() {
    // Catch persisted collapsed states (and undo/paste) on every graph load.
    syncCollapseVueLabels();
  },
  async setup() {
    wrapDrawNodeOnce();
    wrapDrawSlotsOnce();
    try {
      const slotsWrapped = (() => {
        try {
          const nodes = app?.graph?._nodes || [];
          for (const n of nodes) {
            let p = n && Object.getPrototypeOf(n);
            while (p) {
              if (p.__aun_gc_slotsWrapped) return true;
              p = Object.getPrototypeOf(p);
            }
          }
        } catch (err) {}
        return false;
      })();
      console.info(
        "[AUN] GlobalCollapseConnections loaded; canvas draw-swap " +
          (typeof LGraphCanvas !== "undefined" &&
          LGraphCanvas.prototype.__aun_gc_drawWrapped
            ? "active"
            : "unavailable") +
          "; slots-swap " +
          (slotsWrapped ? "active" : "pending")
      );
    } catch (err) {}
    // Safety net for state changes that bypass the toggle paths above
    // (undo/redo, paste, controller edge cases). Sync is a no-op unless
    // the collapsed set actually changed. Also retries the drawSlots wrap
    // in case no nodes existed when setup ran.
    setInterval(() => {
      syncCollapseVueLabels();
      wrapDrawSlotsOnce();
    }, 1000);
    const skipSetting = app.ui.settings.addSetting({
      id: SKIP_SETTING_ID,
      name: "Collapse connections: extra node classes to skip",
      tooltip:
        "Comma-separated node class names to exclude from collapse connections (e.g. MyCustomNode, AnotherNode).",
      type: (name, setter, value) => {
        const el = document.createElement("textarea");
        el.value = value || "";
        el.rows = 4;
        el.style.width = "100%";
        el.placeholder = "e.g. MyCustomNode, AnotherNode";
        el.addEventListener("change", () => setter(el.value));
        return el;
      },
      defaultValue: "",
      onChange: (value) => {
        userSkipClasses = new Set(
          (value || "").split(",").map((s) => s.trim()).filter(Boolean)
        );
      },
    });
    userSkipClasses = new Set(
      (skipSetting.value || "").split(",").map((s) => s.trim()).filter(Boolean)
    );

    app.ui.settings.addSetting({
      id: SETTING_ID,
      name: "⚠ EXPERIMENTAL — Global collapse connections (compact socket lines)",
      tooltip:
        "EXPERIMENTAL: May cause issues with core ComfyUI nodes or other custom node packs. " +
        "Enables double-click or right-click to collapse socket lines on non-AUN nodes. " +
        "AUN nodes with their own Collapse Connections or Compact Mode are unaffected. " +
        "If you experience unexpected behaviour, disable this setting immediately.",
      type: "boolean",
      defaultValue: false,
      onChange: (value) => {
        globalDefault = !!value;
        if (globalDefault) {
          // Feature just enabled – hook every existing node that hasn't been
          // hooked yet so nodes created while the setting was off get covered.
          if (app.graph?._nodes) {
            for (const node of app.graph._nodes) {
              hookNode(node);
              applyCollapseState(node);
            }
          }
        } else {
          cleanupAllNodes(app.graph);
        }
      },
    });
  },
});
