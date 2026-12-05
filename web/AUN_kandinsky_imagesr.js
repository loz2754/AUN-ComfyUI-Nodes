import { app } from "../../scripts/app.js";
import {
  applyWidgetHiddenState,
  chainWidgetCallback,
  getWidget,
} from "./index.js";

const NODE_CLASS = "AUNKandinskyImageSR";
const QUANTIZED = "quantized";
const ADVANCED = "advanced";
const OVERRIDE = "transformer_override";
const COMPILE_WIDGETS = ["compile_vae_decoder", "compile_vae_encoder", "compile_dit"];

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

function setupNode(node) {
  for (const name of [QUANTIZED, ADVANCED]) {
    const toggle = getWidget(node, name);
    if (!toggle) continue;
    if (!toggle.__aunKandinskyHook) {
      toggle.__aunKandinskyHook = true;
      chainWidgetCallback(toggle, () => applyState(node, true));
    }
  }

  applyState(node, false);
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
