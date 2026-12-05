import { app } from "../../scripts/app.js";
import {
  applyWidgetHiddenState,
  chainWidgetCallback,
  collapsedSlotPos,
  getWidget,
  syncCollapseVueLabels,
  withUESuppressed,
} from "./index.js";

const NODE_CLASS = "AUNKandinskyImageSR";
const QUANTIZED = "quantized";
const ADVANCED = "advanced";
const OVERRIDE = "transformer_override";
const COMPILE_WIDGETS = ["compile_vae_decoder", "compile_vae_encoder", "compile_dit"];

// This node runs its own Collapse Connections (it is in the global extension's
// SKIP_CLASSES). The global resizer keeps a stored pre-collapse height as a
// floor, which leaves the three extra output-slot rows visible on a node with
// four outputs. Computing the collapsed height from the slot rows here frees
// them, while the global drawSlots swap still blanks the labels.
const COLLAPSE_KEY = "collapse_connections";

function applyState(node, resize) {
  applyWidgetHiddenState(getWidget(node, OVERRIDE), !getWidget(node, QUANTIZED)?.value);

  const advanced = !!getWidget(node, ADVANCED)?.value;
  for (const name of COMPILE_WIDGETS) {
    applyWidgetHiddenState(getWidget(node, name), !advanced);
  }

  if (resize && typeof node.computeSize === "function") {
    const width = node.size?.[0] ?? node.computeSize()[0];
    const height = node.computeSize()[1];
    if (typeof node.setSize === "function") node.setSize([width, height]);
    else if (Array.isArray(node.size)) node.size[1] = height;
  }
  node.setDirtyCanvas?.(true, true);
  app.canvas?.setDirty?.(true, true);
}

function isCollapsed(node) {
  return !!node.properties?.[COLLAPSE_KEY];
}

function resizeToContent(node) {
  if (typeof node.computeSize !== "function" || typeof node.setSize !== "function") return;
  node.setSize([node.size?.[0] ?? 240, node.computeSize()[1]]);
  node.graph?.setDirtyCanvas?.(true, true);
  app.canvas?.setDirty?.(true, true);
  syncCollapseVueLabels();
}

function setCollapsed(node, next) {
  node.properties = node.properties || {};
  const target = !!next;
  if (isCollapsed(node) === target) return;
  node.properties[COLLAPSE_KEY] = target;
  if (!target) restoreSlotLabels(node);
  resizeToContent(node);
}

function restoreSlotLabels(node) {
  for (const slot of [...(node.inputs || []), ...(node.outputs || [])]) {
    if (node.widgets?.length && slot.widget) continue;
    if ("__aun_collapse_origLabel" in slot) {
      slot.label = slot.__aun_collapse_origLabel;
      delete slot.__aun_collapse_origLabel;
    }
    if (slot.label === "" || slot.label === " ") delete slot.label;
  }
}

function setupCollapse(node) {
  if (node.__aunKandinskyCollapseHooked) return;
  node.__aunKandinskyCollapseHooked = true;
  node.properties = node.properties || {};

  if (typeof node.getOutputPos === "function") {
    const origGetOutputPos = node.getOutputPos.bind(node);
    node.getOutputPos = function (index) {
      return isCollapsed(this)
        ? collapsedSlotPos(this, false, origGetOutputPos)
        : origGetOutputPos(index);
    };
  }

  if (typeof node.getInputPos === "function") {
    const origGetInputPos = node.getInputPos.bind(node);
    node.getInputPos = function (index) {
      return isCollapsed(this)
        ? collapsedSlotPos(this, true, origGetInputPos)
        : origGetInputPos(index);
    };
  }

  const origComputeSize = (node.computeSize || (() => node.size)).bind(node);
  node.computeSize = function (out) {
    const result = origComputeSize(out) || [this.size?.[0] ?? 240, this.size?.[1] ?? 200];
    const size = [result[0], result[1]];
    if (isCollapsed(this)) {
      const inputs = this.inputs?.filter((slot) => !(this.widgets?.length && slot.widget)).length || 0;
      const outputs = this.outputs?.length || 0;
      const rows = Math.max(inputs, outputs);
      size[1] -= Math.max(0, rows - 1) * (globalThis.LiteGraph?.NODE_SLOT_HEIGHT ?? 20);
    }
    return size;
  };

  // Blank the slot labels while collapsed. The global extension skips this
  // node, so its draw-time swap never runs and the converged outputs would
  // otherwise draw all four labels on top of one another.
  const origDrawFg = node.onDrawForeground;
  node.onDrawForeground = function (ctx) {
    if (origDrawFg) origDrawFg.apply(this, arguments);
    const collapsed = isCollapsed(this);
    const slots = [...(this.inputs || []), ...(this.outputs || [])];
    for (const slot of slots) {
      if (this.widgets?.length && slot.widget) continue;
      if (!collapsed) {
        if ("__aun_collapse_origLabel" in slot) {
          slot.label = slot.__aun_collapse_origLabel;
          delete slot.__aun_collapse_origLabel;
        }
        if (slot.label === "" || slot.label === " ") delete slot.label;
        continue;
      }
      if (!("__aun_collapse_origLabel" in slot)) {
        slot.__aun_collapse_origLabel = slot.label;
      }
      // Falsy "" (not " ") so `label || name` readers fall back to the name.
      slot.label = "";
    }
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
    withUESuppressed(this, () => setCollapsed(this, !isCollapsed(this)));
  };

  const origMenu = node.getExtraMenuOptions;
  node.getExtraMenuOptions = function (canvas, options) {
    try {
      origMenu?.apply(this, [canvas, options]);
    } catch (error) {
      console.warn("[AUN] menu hook failed", error);
    }
    const on = isCollapsed(this);
    options.push({
      content: on ? "Show Connections" : "Collapse Connections",
      callback: () => setCollapsed(this, !on),
    });
  };

  // AUNCollapseConnectionsController remote control.
  node.__aun_remoteCollapse = (next) => setCollapsed(node, next);
}

function setupNode(node) {
  setupCollapse(node);

  for (const name of [QUANTIZED, ADVANCED]) {
    const toggle = getWidget(node, name);
    if (!toggle) continue;
    if (!toggle.__aunKandinskyHook) {
      toggle.__aunKandinskyHook = true;
      chainWidgetCallback(toggle, () => applyState(node, true));
    }
  }

  applyState(node, false);

  if (isCollapsed(node)) resizeToContent(node);
}

app.registerExtension({
  name: "AUNNodes.KandinskyImageSR",

  beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData?.name !== NODE_CLASS) return;

    const onConfigure = nodeType.prototype.onConfigure;
    nodeType.prototype.onConfigure = function () {
      onConfigure?.apply(this, arguments);
      if (this.comfyClass !== NODE_CLASS) return;
      requestAnimationFrame(() => setupNode(this));
    };
  },

  nodeCreated(node) {
    if (node?.comfyClass !== NODE_CLASS) return;
    requestAnimationFrame(() => setupNode(node));
  },

  loadedGraphNode(node) {
    if (node?.comfyClass !== NODE_CLASS) return;
    requestAnimationFrame(() => setupNode(node));
  },
});
