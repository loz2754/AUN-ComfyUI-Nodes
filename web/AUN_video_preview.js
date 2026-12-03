// Minimal inline media preview for AUN save video nodes.
// This mirrors the ComfyUI-JNodes behavior but is scoped to AUN nodes only.

import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";
import { attachCanvasOverlay, canvasOverlayOrigin } from "./index.js";

const PREVIEW_REGISTRY = new WeakMap();
const SUPPORTED_NODE_NAMES = new Set(["AUNSaveVideo", "AUNSaveVideoV2"]);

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
    w.inputEl.style.display = hidden || w.isHidden ? "none" : "block";
  }
}

function startPreviewCollapseLoop() {
  function tick() {
    for (const node of PREVIEW_NODES) {
      applyPreviewVisibility(node);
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
    widget.inputEl.style.display = hidden ? "none" : "block";
  }
  if (hidden && widget.mediaEl?.pause) {
    widget.mediaEl.pause();
  } else if (!hidden && widget.mediaEl?.play && widget.type === "video") {
    widget.mediaEl.play().catch(() => {});
  }
  if (node?.setSize && node?.computeSize) {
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

function createMediaWidget(name, url, format, node) {
  const type = (format || "image/webp").split("/")[0];

  const widget = {
    name,
    type,
    value: url,
    inputEl: null,
    aspectRatio: null,
    mediaEl: null,
    isHidden: false,
    draw(ctx, node, widgetWidth, widgetY) {
      if (!this.inputEl || this.isHidden) return;
      // Hide while natively collapsed; draw isn't called for collapsed nodes,
      // but this restores visibility once expanded.
      if (node?.flags?.collapsed) {
        this.inputEl.style.display = "none";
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
  el.style.width = "100%";
  el.style.height = "100%";
  el.style.objectFit = "contain"; // keep aspect and center within the container
  el.draggable = false;

  if (isVideo) {
    el.muted = true;
    el.autoplay = true;
    el.loop = true;
    el.controls = true;
    el.addEventListener("loadedmetadata", () => {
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
  container.appendChild(el);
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

    const originalOnExecuted = nodeType.prototype.onExecuted;
    nodeType.prototype.onExecuted = function (message) {
      const r = originalOnExecuted
        ? originalOnExecuted.apply(this, message)
        : undefined;
      const node = this;
      const prefix = "AUN_media_preview_";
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
            const widget = createMediaWidget(`${prefix}_${i}`, url, fmt, node);
            updateWidgetVisibility(widget, previewState.hidden, node);
            node.addCustomWidget(widget);
            previewState.widgets.push(widget);
          });
        }
      }

      const originalOnRemoved = node.onRemoved;
      node.onRemoved = () => {
        if (node.widgets) node.widgets.forEach((w) => w.onRemoved?.());
        PREVIEW_NODES.delete(node);
        PREVIEW_REGISTRY.delete(node);
        return originalOnRemoved?.();
      };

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
};

app.registerExtension(AUNMediaPreview);
