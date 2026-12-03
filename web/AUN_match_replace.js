import { app } from "../../scripts/app.js";
import {
  applyWidgetHiddenState,
  forceRedraw,
  getWidget,
} from "./index.js";

const NODE_CLASS = "AUNMatchReplace";
const MAX_ITEMS = 10;
const REF_PREFIX = "reference";
const ITEM_WIDGETS = ["find", "names", "value"];

const BUNDLE_FIELDS = [];
for (let i = 1; i <= MAX_ITEMS; i++) {
  BUNDLE_FIELDS.push(`value${i}`, `matched_name${i}`);
}

function clampItems(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 1;
  return Math.min(MAX_ITEMS, Math.max(1, Math.floor(number)));
}

function getItemsWidget(node) {
  return getWidget(node, "items");
}

function getVisibleItems(node) {
  return clampItems(getItemsWidget(node)?.value);
}

function referenceIndex(name) {
  const text = String(name ?? "");
  if (!text.startsWith(REF_PREFIX)) return -1;
  const index = parseInt(text.slice(REF_PREFIX.length), 10);
  return Number.isFinite(index) ? index : -1;
}

function hasLinkedReferenceAbove(node, target) {
  return (node.inputs ?? []).some((input) => {
    if (!input || input.link == null) return false;
    const index = referenceIndex(input.name);
    return index > target;
  });
}

function syncReferenceSockets(node, count) {
  if (node.__aun_ref_count === count) return;

  for (let i = (node.inputs?.length ?? 0) - 1; i >= 0; i--) {
    const index = referenceIndex(node.inputs[i]?.name);
    if (index > count) {
      node.removeInput(i);
    }
  }

  for (let i = 1; i <= count; i++) {
    const name = `${REF_PREFIX}${i}`;
    if (!(node.inputs ?? []).some((input) => input?.name === name)) {
      node.addInput(name, "STRING");
    }
  }

  node.__aun_ref_count = count;
}

function resizeNode(node) {
  if (typeof node?.computeSize !== "function") return;
  try {
    const size = node.computeSize();
    if (Array.isArray(node.size) && node.size.length >= 2) {
      node.size[1] = size[1];
    } else {
      node.size = size;
    }
  } catch (err) {
    console.warn("AUNMatchReplace: computeSize failed", err);
  }
}

function updateVisibility(node) {
  const count = getVisibleItems(node);

  for (let i = 1; i <= MAX_ITEMS; i++) {
    const hidden = i > count;
    for (const prefix of ITEM_WIDGETS) {
      applyWidgetHiddenState(getWidget(node, `${prefix}${i}`), hidden);
    }
  }

  syncReferenceSockets(node, count);
  resizeNode(node);
  forceRedraw(node, app);
}

function hookItemsWidget(node) {
  const widget = getItemsWidget(node);
  if (!widget || widget.__aun_hooked) return;

  widget.__aun_hooked = true;
  widget.__aun_last_confirmed = clampItems(widget.value);
  const original = typeof widget.callback === "function" ? widget.callback : null;

  widget.callback = function (value) {
    const target = clampItems(value);
    const current = clampItems(widget.__aun_last_confirmed ?? widget.value);

    if (target < current && hasLinkedReferenceAbove(node, target)) {
      const extra = current > target + 1
        ? ` to reference${current}`
        : "";
      const proceed = window.confirm(
        `Reducing items to ${target} will disconnect reference${target + 1}`
        + `${extra}. Continue?`,
      );
      if (!proceed) {
        widget.value = current;
        node.setDirtyCanvas?.(true, true);
        return;
      }
    }

    widget.__aun_last_confirmed = target;
    if (original) original.call(widget, target);
    updateVisibility(node);
  };
}

function ensureItemsCoverLinks(node) {
  const widget = getItemsWidget(node);
  if (!widget) return;

  let highest = 0;
  for (const input of node.inputs ?? []) {
    if (input?.link == null) continue;
    highest = Math.max(highest, referenceIndex(input.name));
  }

  const current = clampItems(widget.value);
  if (highest > current) {
    const next = Math.min(MAX_ITEMS, highest);
    widget.value = next;
    widget.__aun_last_confirmed = next;
  }
}

function setupNode(node) {
  if (!node || node.comfyClass !== NODE_CLASS) return;
  ensureItemsCoverLinks(node);
  hookItemsWidget(node);
  node.__aun_ref_count = -1;
  updateVisibility(node);
}

function growForConnectedInput(node, inputSlot) {
  if (node.__aun_loading) return;

  const index = referenceIndex(inputSlot?.name);
  if (index < 1) return;

  const widget = getItemsWidget(node);
  if (!widget) return;

  const current = clampItems(widget.value);
  if (index !== current || current >= MAX_ITEMS) return;

  const next = current + 1;
  widget.value = next;
  widget.__aun_last_confirmed = next;
  updateVisibility(node);
}

app.registerExtension({
  name: "AUN.MatchReplace",

  async beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData?.name !== NODE_CLASS) return;

    nodeType.prototype.aunConstantWidget = "set";
    nodeType.prototype.aunBundleNames = function () {
      return BUNDLE_FIELDS.slice();
    };
    nodeType.prototype.obvpmConstantWidget = "set";
    nodeType.prototype.obvpmBundleNames = nodeType.prototype.aunBundleNames;

    const outputIndex = function () {
      const outputs = this.outputs || [];
      const index = outputs.findIndex(
        (out) => String(out?.type ?? "") === "OBVPM_BUNDLE",
      );
      return index >= 0 ? index : (outputs.length ? outputs.length - 1 : 0);
    };
    Object.defineProperty(nodeType.prototype, "aunConstantOutput", {
      configurable: true,
      get: outputIndex,
    });
    Object.defineProperty(nodeType.prototype, "obvpmConstantOutput", {
      configurable: true,
      get: outputIndex,
    });

    const onConfigure = nodeType.prototype.onConfigure;
    nodeType.prototype.onConfigure = function () {
      if (this.comfyClass === NODE_CLASS) this.__aun_loading = true;
      onConfigure?.apply(this, arguments);
      if (this.comfyClass !== NODE_CLASS) return;
      requestAnimationFrame(() => setupNode(this));
    };
  },

  nodeCreated(node) {
    if (node?.comfyClass !== NODE_CLASS) return;
    requestAnimationFrame(() => setupNode(node));
  },

  nodeInputConnected(node, inputSlot) {
    if (node?.comfyClass !== NODE_CLASS) return;
    growForConnectedInput(node, inputSlot);
  },

  loadedGraphNode(node) {
    if (node?.comfyClass !== NODE_CLASS) return;
    requestAnimationFrame(() => {
      setupNode(node);
      setTimeout(() => {
        node.__aun_loading = false;
      }, 0);
    });
  },
});
