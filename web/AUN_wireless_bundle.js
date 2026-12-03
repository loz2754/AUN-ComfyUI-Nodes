/**
 * AUN Wireless Bundle — browser side.
 *
 * Packs named values into one bundle. A field is either wired into one of
 * the node's `in_N` inputs, or picked from another node's output in the
 * Sources… dialog and injected into a free `in_N` slot when the prompt is
 * built — so the canvas has no wire for it.
 *
 * The server only ever sees ordinary linked inputs:
 *
 *  - `names` (hidden widget): the field names, in bundle order;
 *  - `plan` (hidden widget): the slot feeding each name, or null when the
 *    field is switched off;
 *  - `in_N`: the values themselves.
 *
 * That one slot pool serves both kinds. Wired fields use the low slots
 * (kept contiguous, one spare socket always waiting), wireless fields use
 * the top slots, and the plan maps names to slots so reordering never has
 * to move a wire.
 *
 * Sources are limited to this graph: a node inside a subgraph cannot reach
 * an output from its parent without a subgraph input.
 */

import { app } from "../../scripts/app.js";
import {
  applyWidgetHiddenState,
  chainWidgetCallback,
  fitNodeSize,
  forceRedraw,
  getWidget,
} from "./index.js";
import {
  BUNDLE_TYPE,
  ConstantRefusal,
  applyGeneratedTitle,
  eachGraphLink,
  isNodeType,
  pathToGraph,
  registerPromptPass,
  resolveThroughBypass,
  sourceOf,
  titleOf,
  walkPromptNodes,
} from "./aun_bundle_constants.js";
import {
  createDialog,
  dialogButton,
  dragGrip,
  emptyHint,
  enableDragReorder,
  sectionLabel,
} from "./aun_dialog_shared.js";
import { addSplitBundleFor } from "./AUN_split_bundle.js";

const NODE_TYPE = "AUNWirelessBundle";
const FIELDS_PROP = "aun_bundle_fields";
const COLLAPSED_PROP = "aun_wb_collapsed"; // source nodes folded in the dialog
const TITLE_PROP = "aun_bundle_title";   // the title to put back
const NAMES_WIDGET = "names";
const PLAN_WIDGET = "plan";
const SET_WIDGET = "set";
const BUTTON_WIDGET = "__aun_sources_button";
const DIALOG_CLASS = "AUN-wireless-bundle-dialog";
const MAX_FIELDS = 64;                   // mirrors AUNWirelessBundle.MAX_FIELDS
const INPUT_RE = /^in_(\d+)$/;

let NODE_DISPLAY = "Wireless Bundle";

// ── The saved field list ──────────────────────────────────────────────

/** The field rows, cleaned up: one object per field. */
function rawFields(node) {
  const saved = node?.properties?.[FIELDS_PROP];
  if (!Array.isArray(saved)) return [];
  const rows = [];
  for (const row of saved) {
    if (!row || typeof row !== "object") continue;
    rows.push({
      kind: row.kind === "wired" ? "wired" : "wireless",
      name: String(row.name ?? "").trim() || "field",
      enabled: row.enabled !== false,
      socket: Number.isInteger(row.socket) ? row.socket : null,
      sourceId: Number.isFinite(Number(row.sourceId))
        ? Number(row.sourceId) : null,
      sourceTitle: String(row.sourceTitle ?? ""),
      outputName: String(row.outputName ?? ""),
      outputIndex: Number.isInteger(row.outputIndex) ? row.outputIndex : 0,
    });
  }
  return rows;
}

function saveFields(node, rows) {
  (node.properties ??= {})[FIELDS_PROP] = rows.map((row) => ({
    kind: row.kind,
    name: row.name,
    enabled: row.enabled !== false,
    socket: row.kind === "wired" ? row.socket : undefined,
    sourceId: row.kind === "wireless" ? row.sourceId : undefined,
    sourceTitle: row.kind === "wireless" ? row.sourceTitle : undefined,
    outputName: row.kind === "wireless" ? row.outputName : undefined,
    outputIndex: row.kind === "wireless" ? row.outputIndex : undefined,
  }));
}

/** `base`, or `base_2`, `base_3`… — bundle names must be unique. */
function uniqueName(rows, base) {
  const clean = String(base ?? "").trim() || "field";
  const taken = new Set(rows.map((row) => row.name));
  if (!taken.has(clean)) return clean;
  let n = 2;
  while (taken.has(`${clean}_${n}`)) n += 1;
  return `${clean}_${n}`;
}

/** Force every name to be non-empty and unique. */
function normalizeNames(rows) {
  const seen = new Set();
  for (const row of rows) {
    const base = String(row.name ?? "").trim() || "field";
    let name = base;
    let n = 2;
    while (seen.has(name)) {
      name = `${base}_${n}`;
      n += 1;
    }
    seen.add(name);
    row.name = name;
  }
}

/** A title safe to use as part of a field name: one line, no stray spaces. */
function titleFragment(sourceNode) {
  const title = String(titleOf(sourceNode) ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return title || `node_${sourceNode?.id ?? 0}`;
}

/**
 * The default name for a new field: the output's own name when it is free,
 * otherwise qualified by the source node (`KSampler.image`) so two nodes
 * that both output `image` stay distinguishable.
 */
function fieldNameFor(rows, base, sourceNode = null) {
  const taken = new Set(rows.map((row) => row.name));
  const plain = String(base ?? "").trim() || "field";
  if (!taken.has(plain)) return plain;
  // A reroute has no name of its own worth qualifying with.
  if (!sourceNode || String(sourceNode.type ?? "") === "Reroute") {
    return uniqueName(rows, plain);
  }
  const qualified = `${titleFragment(sourceNode)}.${plain}`;
  if (!taken.has(qualified)) return qualified;
  let n = 2;
  while (taken.has(`${qualified}_${n}`)) n += 1;
  return `${qualified}_${n}`;
}

// ── Sockets ───────────────────────────────────────────────────────────

function wiredInputs(node) {
  return (node?.inputs ?? [])
    .map((input, index) => ({
      input,
      index,
      n: Number(INPUT_RE.exec(String(input?.name ?? ""))?.[1] ?? 0),
    }))
    .filter((entry) => entry.n > 0)
    .sort((a, b) => a.n - b.n);
}

function renameSockets(node) {
  wiredInputs(node).forEach((entry, index) => {
    const wanted = `in_${index + 1}`;
    if (entry.input.name !== wanted) entry.input.name = wanted;
  });
}

function ensureSockets(node, count) {
  let sockets = wiredInputs(node);
  while (sockets.length < count) {
    try {
      node.addInput(`in_${sockets.length + 1}`, "*");
    } catch (err) {
      break;
    }
    const next = wiredInputs(node);
    if (next.length <= sockets.length) break;
    sockets = next;
  }
}

/**
 * Make the wired rows match the sockets: a row exists exactly while its
 * socket carries a link, one empty spare socket is kept at the end, and
 * socket numbers are contiguous so the prompt keys stay predictable.
 *
 * Called after any connection change and when a dialog is opened or
 * committed. `socket` is kept on the row itself, so reordering rows never
 * changes which value a field gets.
 */
function reconcileWired(node) {
  if (!node || node.__aunWbSyncing) return rawFields(node);
  node.__aunWbSyncing = true;
  try {
    let rows = rawFields(node);
    let sockets = wiredInputs(node);

    // Drop empty sockets (all but one spare), highest first so the lower
    // indices stay valid. removeInput() shifts the links after it.
    for (let i = sockets.length - 1; i >= 0; i--) {
      const entry = sockets[i];
      if (entry.input.link != null) continue;
      if (i === sockets.length - 1) continue;      // the spare
      const socketNo = i + 1;
      try {
        node.removeInput(entry.index);
      } catch (err) {
        node.inputs?.splice?.(entry.index, 1);
      }
      sockets.splice(i, 1);
      for (const row of rows) {
        if (row.kind === "wired" && row.socket != null && row.socket > socketNo) {
          row.socket -= 1;
        }
      }
    }

    sockets = wiredInputs(node);
    const linked = new Set();
    sockets.forEach((entry, index) => {
      if (entry.input.link != null) linked.add(index + 1);
    });

    // A row whose wire is gone leaves; a new wire appends a row.
    rows = rows.filter((row) => row.kind !== "wired" || linked.has(row.socket));

    const covered = new Set(
      rows.filter((row) => row.kind === "wired").map((row) => row.socket),
    );
    for (const socketNo of [...linked].sort((a, b) => a - b)) {
      if (covered.has(socketNo)) continue;
      const entry = sockets[socketNo - 1];
      const source = sourceOf(node, entry.input);
      const output = source?.node?.outputs?.[source.slot];
      rows.push({
        kind: "wired",
        socket: socketNo,
        name: fieldNameFor(rows, output?.name || `value_${socketNo}`, source?.node),
        enabled: true,
        sourceId: null,
        sourceTitle: "",
        outputName: "",
        outputIndex: 0,
      });
    }

    ensureSockets(node, linked.size + 1);
    renameSockets(node);

    // Label the wired sockets with their field names; the socket name
    // itself must stay `in_N` because that is the prompt key.
    const inputs = wiredInputs(node);
    for (const row of rows) {
      if (row.kind !== "wired") continue;
      const input = inputs[row.socket - 1]?.input;
      if (input) input.label = row.name;
    }
    const spare = inputs[linked.size]?.input;
    if (spare && spare.link == null) spare.label = "wire…";

    saveFields(node, rows);
    return rows;
  } finally {
    node.__aunWbSyncing = false;
  }
}

// ── Sources ───────────────────────────────────────────────────────────

function outputIndexFor(source, row) {
  const outs = source?.outputs ?? [];
  const byName = outs.findIndex(
    (out) => String(out?.name ?? "") === row.outputName,
  );
  if (byName >= 0) return byName;
  if (row.outputIndex >= 0 && row.outputIndex < outs.length) {
    return row.outputIndex;
  }
  return -1;
}

/** The node a wireless row points at: id first, then a unique title. */
function findSourceNode(node, row) {
  const graph = node?.graph;
  const direct = graph?.getNodeById?.(row.sourceId);
  if (direct) return direct;

  const title = String(row.sourceTitle ?? "");
  if (!title) return null;
  const matches = (graph?._nodes ?? []).filter(
    (other) => other !== node && titleOf(other) === title,
  );
  if (matches.length === 1) return matches[0];
  const narrowed = matches.filter(
    (other) => outputIndexFor(other, row) >= 0,
  );
  return narrowed.length === 1 ? narrowed[0] : null;
}

/** The node + slot that really supplies a wireless row, or null. */
function resolveRowSource(node, row) {
  const source = findSourceNode(node, row);
  if (!source) return null;
  let slot = outputIndexFor(source, row);
  if (slot < 0) return null;

  try {
    if (source.isVirtualNode) {
      const virtual = source.resolveVirtualOutput?.(slot);
      if (!virtual?.node) return null;
      return { node: virtual.node, slot: virtual.slot ?? 0 };
    }
  } catch (err) {
    return null;
  }
  return { node: source, slot };
}

/** One short line for the dialog: who feeds this row. */
function sourceLabel(node, row) {
  if (row.kind === "wired") {
    const input = wiredInputs(node)[row.socket - 1]?.input;
    const source = input ? sourceOf(node, input) : null;
    if (!source) return "wired (empty)";
    const output = source.node?.outputs?.[source.slot];
    return `wired · ${titleOf(source.node)} · ${output?.name ?? `out ${source.slot + 1}`}`;
  }
  const source = resolveRowSource(node, row);
  if (!source) return "missing source";
  const output = source.node?.outputs?.[source.slot];
  return `${titleOf(source.node)} · ${output?.name ?? `out ${source.slot + 1}`}`;
}

// ── Cycle checks ──────────────────────────────────────────────────────
//
// A wireless field is an implied dependency, so it can close a loop the
// canvas never shows: pick a node that this bundle feeds and the prompt
// would depend on itself. Wires make this visible while editing; `get`
// readers and other wireless bundles only show it in the prompt.

/** Nodes this node's outputs feed, in this graph. */
function downstreamNodes(start) {
  const graph = start?.graph ?? app.graph;
  const found = [];
  eachGraphLink(graph, (link) => {
    if (!link || link.origin_id !== start?.id) return;
    const next = graph?.getNodeById?.(link.target_id);
    if (next) found.push(next);
  });
  return found;
}

/** Whether `target` is reachable downstream of `start` through wires. */
function dependsOn(start, target, seen = new Set()) {
  if (!start || !target) return false;
  if (start === target) return true;
  if (seen.has(start)) return false;
  seen.add(start);
  return downstreamNodes(start).some((next) => dependsOn(next, target, seen));
}

/** Split Bundles / Unbundles reading this bundle by its `set` name. */
function readersOf(node) {
  const name = setName(node);
  if (!name) return [];
  const readers = [];
  for (const other of node.graph?._nodes ?? []) {
    if (!other || other === node) continue;
    const type = String(other.comfyClass ?? other.type ?? "");
    if (type !== "AUNSplitBundle" && type !== "Unbundle (obvpm)") continue;
    const raw = getWidget(other, "get")?.value;
    const on = raw === true || raw === 1 || raw === "true";
    const used = String(getWidget(other, "constant")?.value ?? "").trim();
    if (on && used === name) readers.push(other);
  }
  return readers;
}

/**
 * Would collecting `sourceNode` close a loop? True when the bundle feeds
 * it directly, or when a reader of this bundle (wired or by name) does.
 */
function sourceWouldLoop(node, sourceNode) {
  if (!sourceNode) return false;
  if (dependsOn(node, sourceNode)) return true;
  return readersOf(node).some((reader) => dependsOn(reader, sourceNode));
}

// ── Adding fields ─────────────────────────────────────────────────────

/** Add one output as a wireless row. */
function addWirelessRow(rows, item) {
  rows.push({
    kind: "wireless",
    name: fieldNameFor(rows, item.name, item.node),
    enabled: true,
    socket: null,
    sourceId: item.node.id,
    sourceTitle: item.title ?? titleOf(item.node),
    outputName: item.name,
    outputIndex: item.index,
  });
}

/**
 * Add several outputs at once, skipping what cannot be added.
 * Returns how many landed, and why the rest did not.
 */
function addItems(rows, bundleNode, items, { wouldLoop = null } = {}) {
  const counts = { added: 0, full: 0, loop: 0, duplicate: 0 };
  const existing = new Set();
  for (const row of rows) {
    if (row.kind === "wireless" && row.sourceId != null) {
      existing.add(`${row.sourceId}:${row.outputIndex}`);
    }
  }

  const loops = new Map();
  for (const item of items) {
    const key = `${item.node?.id}:${item.index}`;
    if (existing.has(key)) {
      counts.duplicate += 1;
      continue;
    }
    if (rows.length >= MAX_FIELDS) {
      counts.full += 1;
      continue;
    }
    let looped;
    if (loops.has(item.node)) {
      looped = loops.get(item.node);
    } else {
      looped = wouldLoop
        ? wouldLoop(item.node)
        : sourceWouldLoop(bundleNode, item.node);
      loops.set(item.node, looped);
    }
    if (looped) {
      counts.loop += 1;
      continue;
    }
    addWirelessRow(rows, item);
    existing.add(key);
    counts.added += 1;
  }
  return counts;
}

/** One line describing what a bulk add did. */
function addSummary(counts) {
  const bits = [];
  if (counts.added) bits.push(`added ${counts.added}`);
  if (counts.duplicate) bits.push(`${counts.duplicate} already added`);
  if (counts.loop) bits.push(`${counts.loop} fed by this bundle`);
  if (counts.full) bits.push(`${counts.full} past the ${MAX_FIELDS}-field limit`);
  return bits.join(" · ");
}

/** A short notification; the canvas toast when available. */
function notifyBundle(text) {
  try {
    const toast = app?.extensionManager?.toast;
    if (toast?.add) {
      toast.add({
        severity: "info", summary: "Wireless Bundle", detail: text, life: 4000,
      });
      return;
    }
  } catch (err) {
    /* fall back to the console */
  }
  console.info(`[AUN] Wireless Bundle: ${text}`);
}

/** Every Wireless Bundle in this node's graph. */
function bundlesInGraph(node) {
  const graph = node?.graph ?? app.graph;
  return (graph?._nodes ?? []).filter((other) => isNodeType(other, NODE_TYPE));
}

function bundleMenuLabel(bundleNode) {
  const name = setName(bundleNode);
  const title = titleOf(bundleNode);
  return name ? `${title} (${name})` : title;
}

/** Right-click path: add every output of `sourceNode` to `bundleNode`. */
function addAllOutputs(bundleNode, sourceNode) {
  const rows = reconcileWired(bundleNode);
  const items = (sourceNode?.outputs ?? []).map((slot, index) => ({
    node: sourceNode,
    index,
    name: String(slot?.name ?? "") || `out ${index + 1}`,
    type: String(slot?.type ?? "*"),
    title: titleOf(sourceNode),
  }));
  const counts = addItems(rows, bundleNode, items);
  normalizeNames(rows);
  saveFields(bundleNode, rows);
  syncAll(bundleNode);
  forceRedraw(bundleNode, app);
  notifyBundle(
    `'${titleOf(sourceNode)}': ${addSummary(counts)}`,
  );
}

/** Right-click item on every node that can feed a Wireless Bundle. */
function installAddOutputsMenu(nodeType) {
  const proto = nodeType?.prototype;
  if (!proto || proto.__aunWbAddOutputsMenu) return;
  proto.__aunWbAddOutputsMenu = true;

  const base = proto.getExtraMenuOptions;
  proto.getExtraMenuOptions = function (canvas, options) {
    let result;
    try {
      result = base?.apply(this, arguments);
    } catch (err) {
      console.warn("[AUN] Wireless Bundle menu hook failed", err);
    }
    if (!Array.isArray(options)) return result;
    if (isNodeType(this, NODE_TYPE) || !(this.outputs ?? []).length) {
      return result;
    }
    const bundles = bundlesInGraph(this);
    if (!bundles.length) return result;

    if (bundles.length === 1) {
      options.push({
        content: "AUN: add outputs to Wireless Bundle",
        callback: () => addAllOutputs(bundles[0], this),
      });
    } else {
      for (const bundle of bundles.slice(0, 8)) {
        options.push({
          content: `AUN: add outputs to ${bundleMenuLabel(bundle)}`,
          callback: () => addAllOutputs(bundle, this),
        });
      }
    }
    return result;
  };
}

/** Prompt inputs that point at another node. */
function promptDeps(entry) {
  const deps = [];
  for (const value of Object.values(entry?.inputs ?? {})) {
    if (Array.isArray(value) && value.length === 2
        && typeof value[0] === "string") {
      deps.push(String(value[0]));
    }
  }
  return deps;
}

/** The node ids in one dependency cycle of the prompt, or null. */
function findPromptCycle(output) {
  const state = new Map();
  const stack = [];
  const visit = (id) => {
    const seen = state.get(id);
    if (seen === 2) return null;
    if (seen === 1) {
      const at = stack.indexOf(id);
      return stack.slice(at < 0 ? 0 : at);
    }
    state.set(id, 1);
    stack.push(id);
    for (const dep of promptDeps(output[id])) {
      if (!output[dep]) continue;
      const cycle = visit(dep);
      if (cycle) return cycle;
    }
    stack.pop();
    state.set(id, 2);
    return null;
  };
  for (const id of Object.keys(output ?? {})) {
    if (state.get(id) === 2) continue;
    const cycle = visit(id);
    if (cycle) return cycle;
  }
  return null;
}

// ── Names / plan channel to the server ────────────────────────────────

/**
 * The slot each field reads. Wired fields keep the slot their wire is in;
 * wireless fields take the top block, so the two can never collide.
 */
function planSlots(rows) {
  const wireless = rows.filter((row) => row.kind === "wireless").length;
  const wired = rows.filter((row) => row.kind === "wired").length;
  const firstWireless = Math.max(MAX_FIELDS - wireless + 1, wired + 1);
  let nextWireless = firstWireless;

  return rows.map((row) => {
    if (!row.enabled) return null;
    if (row.kind === "wired") return row.socket ?? null;
    return nextWireless++;
  });
}

function writeListWidget(node, name, value) {
  const widget = getWidget(node, name);
  if (!widget || widget.value === value) return;
  widget.value = value;
  const element = widget.element ?? widget.inputEl;
  if (element && "value" in element) element.value = value;
}

// ── Title ─────────────────────────────────────────────────────────────

function setName(node) {
  return String(getWidget(node, SET_WIDGET)?.value ?? "").trim();
}

function applyTitle(node) {
  applyGeneratedTitle(node, {
    prop: TITLE_PROP,
    prefix: "Set",
    name: setName(node),
    display: NODE_DISPLAY,
  });
}

// ── The node's button and sync ────────────────────────────────────────

function updateButtonLabel(node, count = null) {
  const button = getWidget(node, BUTTON_WIDGET);
  if (!button) return;
  const total = count == null ? rawFields(node).length : count;
  const label = total ? `Sources… (${total})` : "Sources…";
  if (button.label === label && button.value === label) return;
  button.label = label;
  button.value = label;
  node.setDirtyCanvas?.(true, true);
}

function installSourcesUi(node) {
  if (getWidget(node, BUTTON_WIDGET)) {
    updateButtonLabel(node);
    return;
  }
  if (node.__aunWbNoButton) return;
  try {
    const button = node.addWidget(
      "button", BUTTON_WIDGET, "Sources…",
      () => openSourcesDialog(node),
    );
    if (button) {
      button.serialize = false;
      button.options ??= {};
    }
  } catch (err) {
    node.__aunWbNoButton = true;
    console.warn(
      "[AUN] Wireless Bundle: could not add the sources button:", err,
    );
  }
  updateButtonLabel(node);
}

function hideListWidgets(node) {
  applyWidgetHiddenState(getWidget(node, NAMES_WIDGET), true);
  applyWidgetHiddenState(getWidget(node, PLAN_WIDGET), true);
}

/** Reconcile the rows with the canvas, then push names/plan to the widgets. */
function syncAll(node) {
  if (!node) return;
  const rows = reconcileWired(node);
  writeListWidget(node, NAMES_WIDGET, rows.map((row) => row.name).join("\n"));
  writeListWidget(node, PLAN_WIDGET, JSON.stringify(planSlots(rows)));
  updateButtonLabel(node, rows.length);
  applyTitle(node);

  // Sockets grow and shrink with the wired fields; keep the height in
  // step. Width is only grown here — a fresh node takes its exact width
  // once, in nodeCreated.
  const sockets = wiredInputs(node).length;
  const previous = node.__aunWbSockets;
  node.__aunWbSockets = sockets;
  if (previous != null && sockets !== previous) {
    requestAnimationFrame(() => {
      if (node.__aunWbReady) fitNodeSize(node);
    });
  }

  node.setDirtyCanvas?.(true, true);
}

// ── Sources dialog ────────────────────────────────────────────────────

/** Every output of every node in this graph (this node excluded). */
function availableOutputs(node) {
  const items = [];
  for (const other of node?.graph?._nodes ?? []) {
    if (!other || other === node) continue;
    (other.outputs ?? []).forEach((slot, index) => {
      items.push({
        node: other,
        index,
        name: String(slot?.name ?? "") || `out ${index + 1}`,
        type: String(slot?.type ?? "*"),
        title: titleOf(other),
      });
    });
  }
  return items.sort((a, b) => a.title.localeCompare(b.title)
    || a.index - b.index);
}

function openSourcesDialog(node) {
  const rows = reconcileWired(node).map((row) => ({ ...row }));
  const outputs = availableOutputs(node);
  const loopCache = new Map();
  const savedCollapsed = node?.properties?.[COLLAPSED_PROP];
  const collapsed = new Set(
    Array.isArray(savedCollapsed) ? savedCollapsed.map((id) => String(id)) : [],
  );
  const selected = new Set();
  let addedNow = new Set();

  const saveCollapsed = () => {
    (node.properties ??= {})[COLLAPSED_PROP] = [...collapsed];
  };

  const wouldLoop = (sourceNode) => {
    if (!sourceNode) return false;
    if (!loopCache.has(sourceNode)) {
      loopCache.set(sourceNode, sourceWouldLoop(node, sourceNode));
    }
    return loopCache.get(sourceNode);
  };

  const { overlay, panel, foot, close } = createDialog(
    DIALOG_CLASS, "Wireless Bundle — fields", { width: 640 },
  );

  const inputStyle = (margin) => [
    margin, "padding:6px 8px", "border-radius:5px",
    "border:1px solid #444", "background:#2a2a2a", "color:#eee",
    "font:inherit", "outline:none",
  ].join(";");

  const smallButton = (label, title, onClick) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.title = title;
    button.style.cssText = [
      "padding:3px 9px", "border-radius:4px", "border:1px solid #555",
      "background:#333", "color:#eee", "font:inherit", "font-size:12px",
      "cursor:pointer", "white-space:nowrap",
    ].join(";");
    button.addEventListener("click", onClick);
    return button;
  };

  const setEnabled = (button, enabled) => {
    button.disabled = !enabled;
    button.style.opacity = enabled ? "" : ".45";
    button.style.cursor = enabled ? "pointer" : "default";
    return button;
  };

  const list = document.createElement("div");
  list.style.cssText = [
    "overflow:auto", "max-height:30vh", "min-height:54px", "padding:2px 0 6px",
  ].join(";");

  const count = document.createElement("div");
  count.style.cssText = "padding:0 14px 6px;color:#999;font-size:12px";

  const fieldFilter = document.createElement("input");
  fieldFilter.type = "text";
  fieldFilter.placeholder = "Filter fields…";
  fieldFilter.style.cssText = inputStyle("margin:0 14px 6px");

  const bulkBar = document.createElement("div");
  bulkBar.style.cssText = [
    "display:flex", "flex-wrap:wrap", "gap:6px", "padding:0 14px 8px",
  ].join(";");

  const filter = document.createElement("input");
  filter.type = "text";
  filter.placeholder = "Filter nodes and outputs…";
  filter.style.cssText = inputStyle("margin:4px 14px 6px");

  const selBar = document.createElement("div");
  selBar.style.cssText = [
    "display:flex", "flex-wrap:wrap", "align-items:center", "gap:6px",
    "padding:0 14px 6px",
  ].join(";");

  const available = document.createElement("div");
  available.style.cssText = [
    "overflow:auto", "max-height:28vh", "min-height:70px", "padding:2px 0 8px",
  ].join(";");

  const note = document.createElement("div");
  note.style.cssText = [
    "padding:0 14px 8px", "color:#e88", "font-size:12px", "display:none",
  ].join(";");
  const showNote = (text) => {
    note.textContent = text;
    note.style.display = text ? "block" : "none";
  };

  const removed = new Set();          // wired rows whose wire must go
  let redraw = () => {};

  const keyOf = (item) => `${item.node?.id}:${item.index}`;
  const addedSet = () => {
    const keys = new Set();
    for (const row of rows) {
      if (row.kind === "wireless" && row.sourceId != null) {
        keys.add(`${row.sourceId}:${row.outputIndex}`);
      }
    }
    return keys;
  };

  const moveTo = (from, to) => {
    if (from === to || from < 0 || to < 0) return;
    if (from >= rows.length || to >= rows.length) return;
    const [row] = rows.splice(from, 1);
    rows.splice(to, 0, row);
    redraw();
  };
  enableDragReorder(list, moveTo);

  const removeRows = (gone) => {
    let count = 0;
    for (const row of gone) {
      if (row.kind === "wired") removed.add(row);
      const at = rows.indexOf(row);
      if (at < 0) continue;
      rows.splice(at, 1);
      count += 1;
    }
    if (count) showNote(`Removed ${count} field${count === 1 ? "" : "s"}.`);
    redraw();
  };

  const removeRow = (row) => removeRows([row]);

  const addMany = (items) => {
    const counts = addItems(rows, node, items, { wouldLoop });
    for (const item of items) selected.delete(keyOf(item));
    showNote(addSummary(counts));
    redraw();
  };

  const addRow = (item) => {
    const counts = addItems(rows, node, [item], { wouldLoop });
    selected.delete(keyOf(item));
    if (counts.loop) {
      showNote(
        `'${item.title}' is fed by this bundle — adding it would make a loop.`,
      );
    } else if (counts.full) {
      showNote(`At most ${MAX_FIELDS} fields are allowed.`);
    } else if (counts.duplicate) {
      showNote(`${item.name} is already in the bundle.`);
    } else {
      showNote("");
    }
    redraw();
  };

  const fieldRow = (row, index) => {
    const wrap = document.createElement("div");
    wrap.draggable = true;
    wrap.dataset.dragIndex = String(index);
    wrap.style.cssText = [
      "display:flex", "align-items:center", "gap:8px",
      "padding:4px 14px", "cursor:grab",
      row.enabled ? "" : "opacity:.55",
    ].join(";");

    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = row.enabled;
    box.title = "Include this field in the bundle.";
    box.addEventListener("change", () => {
      row.enabled = box.checked;
      redraw();
    });

    const name = document.createElement("input");
    name.type = "text";
    name.value = row.name;
    name.style.cssText = [
      "width:120px", "padding:3px 6px", "border-radius:4px",
      "border:1px solid #444", "background:#2a2a2a", "color:#eee",
      "font:inherit", "outline:none",
    ].join(";");
    const paintName = () => {
      const clash = rows.some(
        (other) => other !== row && String(other.name) === String(row.name),
      );
      name.style.borderColor = clash ? "#a55" : "#444";
      name.title = clash
        ? "Another field already uses this name."
        : "Bundle field name.";
    };
    name.addEventListener("input", () => { row.name = name.value; paintName(); });
    name.addEventListener("change", () => {
      row.name = String(name.value ?? "").trim() || "field";
      redraw();
    });
    paintName();

    const where = document.createElement("span");
    where.textContent = sourceLabel(node, row);
    where.style.cssText = [
      "flex:1", "min-width:0", "overflow-wrap:anywhere", "color:#999",
      row.kind === "wired" ? "font-style:italic" : "",
      row.kind === "wireless" && !resolveRowSource(node, row)
        ? "color:#e88" : "",
    ].join(";");

    const tag = document.createElement("span");
    tag.textContent = row.kind === "wired" ? "wire" : "no wire";
    tag.style.cssText = "color:#777;font-size:12px";

    const getter = smallButton("Get", setName(node)
      ? "Create a Split Bundle reading this field."
      : "Give this bundle a set name first.", () => openFieldGetter(row));
    setEnabled(getter, !!setName(node));

    wrap.append(
      dragGrip(), box, name, where, tag, getter,
      dialogButton("✕", () => removeRow(row)),
    );
    return wrap;
  };

  const outputRow = (item) => {
    const key = keyOf(item);
    const added = addedNow.has(key);
    const loops = wouldLoop(item.node);
    const full = rows.length >= MAX_FIELDS;
    const usable = !added && !loops && !full;

    const row = document.createElement("div");
    row.style.cssText = [
      "display:flex", "align-items:center", "gap:8px",
      "padding:3px 14px 3px 34px",
      added ? "opacity:.5" : (usable ? "" : "opacity:.4"),
    ].join(";");

    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = added || selected.has(key);
    box.disabled = !usable;
    box.style.cssText = "margin:0";
    box.title = "Tick to include this output in the next bulk add.";
    box.addEventListener("change", () => {
      if (box.checked) selected.add(key);
      else selected.delete(key);
      redraw();
    });

    const text = document.createElement("span");
    text.style.cssText = "flex:1;min-width:0;overflow-wrap:anywhere";
    if (usable) text.style.cursor = "pointer";
    text.title = usable ? "Click to tick this output." : "";
    const outputName = document.createElement("span");
    outputName.textContent = item.name;
    const outputType = document.createElement("span");
    outputType.textContent = ` (${item.type})`;
    outputType.style.cssText = "color:#999";
    text.append(outputName, outputType);
    text.addEventListener("click", () => {
      if (!usable) return;
      if (selected.has(key)) selected.delete(key);
      else selected.add(key);
      redraw();
    });

    const tag = document.createElement("span");
    tag.style.cssText = "color:#888;font-size:12px;white-space:nowrap";
    tag.textContent = added ? "added"
      : (loops ? "fed by this bundle" : (full ? "limit reached" : ""));

    const addOne = smallButton("+", "Add this output now.",
      () => addRow(item));
    setEnabled(addOne, usable);

    row.append(box, text);
    if (tag.textContent) row.append(tag);
    row.append(addOne);
    return row;
  };

  const groupHeader = (group) => {
    const key = String(group.node.id);
    const head = document.createElement("div");
    head.style.cssText = [
      "display:flex", "align-items:center", "gap:8px",
      "padding:5px 14px", "background:#2c2c2c",
      "border-top:1px solid #3a3a3a",
    ].join(";");

    const arrow = document.createElement("button");
    arrow.type = "button";
    arrow.textContent = collapsed.has(key) ? "▸" : "▾";
    arrow.title = "Show or hide this node's outputs.";
    arrow.style.cssText = [
      "border:0", "background:transparent", "color:#bbb",
      "font:inherit", "font-size:13px", "cursor:pointer", "padding:0 2px",
    ].join(";");
    arrow.addEventListener("click", () => {
      if (collapsed.has(key)) collapsed.delete(key);
      else collapsed.add(key);
      saveCollapsed();
      redraw();
    });

    const title = document.createElement("span");
    title.textContent = group.title;
    title.style.cssText = "font-weight:600;flex:1;min-width:0;overflow-wrap:anywhere";

    const added = group.items.filter((item) => addedNow.has(keyOf(item))).length;
    const info = document.createElement("span");
    info.textContent = `${group.items.length} output`
      + `${group.items.length === 1 ? "" : "s"}`
      + (added ? ` · ${added} added` : "");
    info.style.cssText = "color:#888;font-size:12px;white-space:nowrap";

    const loops = wouldLoop(group.node);
    const addAll = smallButton("Add all", loops
      ? "This node is fed by the bundle, so its outputs cannot be added."
      : "Add every output of this node.", () => addMany(group.items));
    setEnabled(
      addAll,
      !loops && added < group.items.length && rows.length < MAX_FIELDS,
    );

    head.append(arrow, title, info, addAll);
    return head;
  };

  const renderBulkBar = () => {
    bulkBar.replaceChildren();
    const on = rows.filter((row) => row.enabled).length;
    const off = rows.length - on;
    const missing = rows.filter(
      (row) => row.kind === "wireless" && !resolveRowSource(node, row),
    ).length;

    const allOn = smallButton("All on", "Include every field.",
      () => { rows.forEach((row) => { row.enabled = true; }); showNote(""); redraw(); });
    setEnabled(allOn, rows.length > 0 && off > 0);

    const allOff = smallButton("All off", "Exclude every field.",
      () => { rows.forEach((row) => { row.enabled = false; }); showNote(""); redraw(); });
    setEnabled(allOff, on > 0);

    const removeOff = smallButton(`Remove off (${off})`,
      "Delete every field that is switched off.",
      () => removeRows(rows.filter((row) => !row.enabled)));
    setEnabled(removeOff, off > 0);

    const removeMissing = smallButton(`Remove missing (${missing})`,
      "Delete every field whose source no longer exists.",
      () => removeRows(rows.filter(
        (row) => row.kind === "wireless" && !resolveRowSource(node, row),
      )));
    setEnabled(removeMissing, missing > 0);

    bulkBar.append(allOn, allOff, removeOff, removeMissing);
  };

  const renderSelBar = (visible) => {
    selBar.replaceChildren();
    const addSelected = smallButton(`Add selected (${selected.size})`,
      "Add the ticked outputs as wireless fields.",
      () => {
        if (!selected.size) return;
        addMany(outputs.filter((item) => selected.has(keyOf(item))));
      });
    setEnabled(addSelected, selected.size > 0);

    const selectShown = smallButton("Select all shown",
      "Tick every addable output the filter is showing.",
      () => {
        for (const item of visible) {
          if (!addedNow.has(keyOf(item)) && !wouldLoop(item.node)) {
            selected.add(keyOf(item));
          }
        }
        redraw();
      });
    setEnabled(selectShown, visible.length > 0);

    const clear = smallButton("Clear", "Untick every output.",
      () => { selected.clear(); redraw(); });
    setEnabled(clear, selected.size > 0);

    const nodeIds = [...new Set(visible.map((item) => String(item.node.id)))];
    const collapseAll = smallButton("Collapse all",
      "Fold every source node the filter is showing.", () => {
        for (const id of nodeIds) collapsed.add(id);
        saveCollapsed();
        redraw();
      });
    setEnabled(collapseAll, nodeIds.some((id) => !collapsed.has(id)));

    const expandAll = smallButton("Expand all",
      "Unfold every source node the filter is showing.", () => {
        for (const id of nodeIds) collapsed.delete(id);
        saveCollapsed();
        redraw();
      });
    setEnabled(expandAll, nodeIds.some((id) => collapsed.has(id)));

    selBar.append(addSelected, selectShown, clear, collapseAll, expandAll);
  };

  const renderAvailable = () => {
    const query = filter.value.trim().toLowerCase();
    const items = outputs.filter((item) => !query
      || `${item.title} ${item.name} ${item.type}`.toLowerCase()
        .includes(query));
    const scroll = available.scrollTop;

    available.replaceChildren();
    renderSelBar(items);

    if (!items.length) {
      available.append(emptyHint(
        outputs.length
          ? "No output matches the filter."
          : "No other nodes with outputs in this graph.",
      ));
    } else {
      const groups = new Map();
      for (const item of items) {
        const key = String(item.node.id);
        if (!groups.has(key)) {
          groups.set(key, { node: item.node, title: item.title, items: [] });
        }
        groups.get(key).items.push(item);
      }
      for (const group of groups.values()) {
        available.append(groupHeader(group));
        if (collapsed.has(String(group.node.id))) continue;
        for (const item of group.items) available.append(outputRow(item));
      }
    }
    available.scrollTop = scroll;
  };

  redraw = () => {
    addedNow = addedSet();
    const on = rows.filter((row) => row.enabled).length;
    count.textContent = `${on} of ${rows.length} field`
      + `${rows.length === 1 ? "" : "s"} on`
      + (rows.length >= MAX_FIELDS
        ? ` · at most ${MAX_FIELDS} fields` : "");

    const query = fieldFilter.value.trim().toLowerCase();
    const scroll = list.scrollTop;
    list.replaceChildren();
    if (!rows.length) {
      list.append(emptyHint(
        "Nothing added yet — wire an output into the node, or pick one "
        + "from the list below.",
      ));
    } else {
      rows.forEach((row, index) => {
        const wrap = fieldRow(row, index);
        const text = `${row.name} ${sourceLabel(node, row)}`.toLowerCase();
        if (query && !text.includes(query)) wrap.style.display = "none";
        list.append(wrap);
      });
    }
    list.scrollTop = scroll;

    renderBulkBar();
    renderAvailable();
  };

  filter.addEventListener("input", redraw);
  fieldFilter.addEventListener("input", redraw);

  const commit = () => {
    const looping = rows.find((row) => {
      if (row.kind !== "wireless" || row.enabled === false) return false;
      const src = resolveRowSource(node, row);
      return !!src && sourceWouldLoop(node, src.node);
    });
    if (looping) {
      showNote(
        `'${looping.name}' is fed by this bundle — that would make a loop.`,
      );
      return false;
    }
    // Disconnecting leaves the socket empty; syncAll() then trims it and
    // renumbers the rest.
    for (const row of removed) {
      const index = wiredInputs(node).findIndex(
        (entry, i) => i === (row.socket ?? 0) - 1,
      );
      if (index < 0) continue;
      try {
        node.disconnectInput?.(index);
      } catch (err) {
        /* already gone */
      }
    }
    normalizeNames(rows);
    saveFields(node, rows);
    syncAll(node);
    forceRedraw(node, app);
    return true;
  };

  const openFieldGetter = (row) => {
    if (!setName(node)) return;
    if (!commit()) return;
    const hidden = rows
      .filter((other) => other !== row)
      .map((other) => other.name);
    close();
    addSplitBundleFor(node, { hidden });
  };

  const cancel = dialogButton("Cancel", close);
  cancel.style.marginLeft = "auto";
  const ok = dialogButton("OK", () => {
    if (!commit()) return;
    close();
  }, { accent: true });

  foot.append(cancel, ok);
  panel.append(
    sectionLabel("Fields — drag to reorder, tick to include"),
    fieldFilter,
    bulkBar,
    list,
    count,
    sectionLabel("Add a node output (no wire)"),
    filter,
    selBar,
    available,
    note,
    foot,
  );
  document.body.append(overlay);
  redraw();
  filter.focus();
}

// ── Prompt pass: wireless sources -> ordinary links ───────────────────

function injectBundle(output, root) {
  const injected = [];

  walkPromptNodes(output, root, NODE_TYPE, (node, entry, execId) => {
    const rows = rawFields(node);
    const plan = planSlots(rows);

    entry.inputs[NAMES_WIDGET] = rows.map((row) => row.name).join("\n");
    entry.inputs[PLAN_WIDGET] = JSON.stringify(plan);

    // Wired fields keep their graph link, but ComfyUI resolves a bypassed
    // source by the input's declared type. Bundle sockets are declared "*",
    // so it cannot choose the right bypassed input. Resolve each wire here
    // by the output's real type and write the resulting link.
    const prefix = execId.split(":").slice(0, -1);
    for (const input of node.inputs ?? []) {
      if (input?.link == null || !INPUT_RE.test(String(input.name ?? ""))) {
        continue;
      }
      const source = sourceOf(node, input);
      const resolved = source
        ? resolveThroughBypass(source.node, source.slot) : null;
      if (!resolved) {
        delete entry.inputs[input.name];
        continue;
      }
      if (resolved.node.graph !== node.graph) continue;  // leave the wire as built
      const id = [...prefix, String(resolved.node.id)].join(":");
      if (!output[id]) {
        delete entry.inputs[input.name];
        continue;
      }
      entry.inputs[input.name] = [id, resolved.slot];
    }

    rows.forEach((row, index) => {
      if (row.kind !== "wireless" || !row.enabled) return;
      const slot = plan[index];
      if (slot == null) return;

      // A bypassed source passes its matching input through, exactly like
      // a normal wire, so follow the chain to the node still active.
      const source = resolveRowSource(node, row);
      const resolved = source
        ? resolveThroughBypass(source.node, source.slot) : null;
      if (!resolved) return;

      const path = pathToGraph(resolved.node.graph, node.graph);
      if (!path) return;
      const id = [...path, String(resolved.node.id)].join(":");
      if (!output[id]) return;
      entry.inputs[`in_${slot}`] = [id, resolved.slot];
      injected.push({
        entryId: execId,
        field: row.name,
        sourceId: id,
        sourceTitle: titleOf(resolved.node),
      });
    });
  });

  if (!injected.length) return;

  // Wireless links are invisible on the canvas, so a loop can only be
  // seen here. Refuse with the field and source named, rather than let
  // ComfyUI report a bare dependency cycle.
  const cycle = findPromptCycle(output);
  if (!cycle) return;
  const inCycle = new Set(cycle);
  const bad = injected.find(
    (edge) => inCycle.has(edge.entryId) && inCycle.has(edge.sourceId),
  );
  if (!bad) return;        // a cycle that exists without a wireless link

  throw new ConstantRefusal(
    `Wireless Bundle: the field '${bad.field}' reads '${bad.sourceTitle}', `
    + "which depends on this bundle — that would make a loop. Remove that "
    + "source, or the wire/name that closes the loop.",
  );
}

// ── Extension ─────────────────────────────────────────────────────────

app.registerExtension({
  name: "AUNNodes.WirelessBundle",

  setup() {
    registerPromptPass("Wireless Bundle", (output, root) => {
      injectBundle(output, root);
    });
  },

  async beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData.name !== NODE_TYPE) {
      // Every node can feed a bundle from its right-click menu.
      installAddOutputsMenu(nodeType);
      return;
    }
    NODE_DISPLAY = nodeData.display_name || NODE_DISPLAY;
    const proto = nodeType.prototype;

    // Bundle constant hooks: AUN-native first, OBVPM aliases for its
    // Unbundle/KJ Get readers.
    proto.aunConstantWidget = SET_WIDGET;
    proto.obvpmConstantWidget = SET_WIDGET;
    const bundleSlot = {
      configurable: true,
      get() {
        const outs = this.outputs ?? [];
        const index = outs.findIndex(
          (out) => String(out?.type ?? "") === BUNDLE_TYPE,
        );
        return index >= 0 ? index : 0;
      },
    };
    Object.defineProperty(proto, "aunConstantOutput", bundleSlot);
    Object.defineProperty(proto, "obvpmConstantOutput", bundleSlot);

    // Consumers ask a packing node for its field names.
    proto.aunBundleNames = function () {
      return rawFields(this).map((row) => row.name);
    };
    proto.obvpmBundleNames = proto.aunBundleNames;

    // Tracing asks where each field really comes from. Same entry shape as
    // Merge Bundles' plan, so the shared tracer can draw either producer.
    // A bypassed source resolves to the node that still supplies the value.
    proto.aunBundleFieldEntries = function () {
      return rawFields(this).map((row) => {
        let hit = null;
        if (row.kind === "wired") {
          const input = wiredInputs(this)[row.socket - 1]?.input;
          hit = input ? sourceOf(this, input) : null;
        } else {
          hit = resolveRowSource(this, row);
        }
        const source = hit
          ? resolveThroughBypass(hit.node, hit.slot) : null;
        return {
          final: [row.name],
          source,
          constant: null,
          input: row.kind === "wired" ? `in_${row.socket}` : "no wire",
          skipped: !!hit && !source,
          disabled: row.enabled === false,
          wireless: row.kind !== "wired",
          error: hit
            ? undefined
            : (row.kind === "wired"
              ? "nothing is wired into this slot"
              : "source is missing"),
        };
      });
    };

    // A programmatic set-name change (paste, load) may not reach the
    // widget callback; this does.
    const baseWidgetChanged = proto.onWidgetChanged;
    proto.onWidgetChanged = function (name) {
      const result = baseWidgetChanged?.apply(this, arguments);
      if (name === SET_WIDGET) applyTitle(this);
      return result;
    };

    const baseConnections = proto.onConnectionsChange;
    proto.onConnectionsChange = function () {
      const result = baseConnections?.apply(this, arguments);
      if (this.__aunWbReady) {
        requestAnimationFrame(() => {
          if (this.__aunWbReady) syncAll(this);
        });
      }
      return result;
    };

    const baseConfigure = proto.onConfigure;
    proto.onConfigure = function (info) {
      // A configured node is a loaded/duplicated one: keep its saved size.
      this.__aunWbConfigured = true;
      const saved = info?.size;
      const savedSize = saved
        && Number.isFinite(saved[0]) && Number.isFinite(saved[1])
        ? [saved[0], saved[1]] : null;
      const result = baseConfigure?.apply(this, arguments);
      requestAnimationFrame(() => {
        if (!this.__aunWbReady) return;
        hideListWidgets(this);
        installSourcesUi(this);
        syncAll(this);
        if (savedSize) {
          // Building the node from the declared input pool expands it before
          // the saved inputs are restored, and the expanded height can end
          // up in the save too. This node has no variable-height content
          // besides its sockets, so the height always follows the real
          // pins; only a width the user chose is kept (and grown if the
          // content needs it).
          let content = null;
          try {
            content = this.computeSize?.() ?? null;
          } catch (err) {
            content = null;
          }
          const width = Math.max(savedSize[0], content?.[0] ?? 0);
          try {
            this.setSize?.([width, content?.[1] ?? savedSize[1]]);
          } catch (err) {
            /* ignore */
          }
        }
      });
      return result;
    };
  },

  nodeCreated(node) {
    if (!isNodeType(node, NODE_TYPE)) return;
    node.__aunWbReady = true;
    node.__aunWbSync = () => syncAll(node);

    hideListWidgets(node);
    installSourcesUi(node);
    chainWidgetCallback(getWidget(node, SET_WIDGET), () => applyTitle(node));
    applyTitle(node);

    // Trim the declared input pool right away, before a loaded workflow's
    // configure can size the node for all of them.
    syncAll(node);

    // nodeCreated can run before the node is in its graph; reconcile one
    // frame later, after a loaded workflow's inputs are back in place.
    requestAnimationFrame(() => {
      if (!node.__aunWbReady) return;
      hideListWidgets(node);
      installSourcesUi(node);
      applyTitle(node);
      syncAll(node);
      if (!node.__aunWbConfigured) fitNodeSize(node, { fitWidth: true });
    });
  },
});

