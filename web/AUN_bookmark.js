import { app } from "../../scripts/app.js";
import {
  getAllGraphs,
  findNodesMatching,
  getRootGraph,
  getVisibleGraph,
  navigateToGraph,
} from "./index.js";

function getBookmarkKey(node) {
  const w = node.widgets?.find?.((w) => w.name === "shortcut_key");
  return (w?.value ?? "").toLowerCase().trim();
}

function findBookmarkCandidatesByKey(key) {
  const norm = (key ?? "").toLowerCase().trim();
  if (!norm) return [];
  const root = getRootGraph();
  if (!root) return [];
  return findNodesMatching(
    root,
    (n) => n.comfyClass === "AUNBookmark" && getBookmarkKey(n) === norm,
  );
}

function resolveBookmarkWinner(candidates) {
  if (!candidates.length) return null;
  if (candidates.length === 1) return candidates[0].node;
  const visible = getVisibleGraph();
  const inVisible = candidates.find((c) => c.graph === visible);
  return (inVisible || candidates[0]).node;
}

// Inactive workflow tabs keep their graphs (and nodes) alive on frontend
// 1.61.5+, so a node's owner graph must be checked against the workflow that
// is actually on screen. Without this, bookmarks from background tabs fire
// and navigate the canvas, which the frontend turns into a tab switch.
function isNodeInActiveWorkflow(node) {
  const root = getRootGraph();
  const graph = node?.graph;
  if (!root || !graph) return false;
  return getAllGraphs(root).includes(graph);
}

function applyBookmarkViewport(canvas, node) {
  if (!canvas || !canvas.ds || !node) return;
  const zoomWidget = node.widgets?.find?.((w) => w.name === "zoom");
  const zoom = parseFloat(zoomWidget?.value || 1);

  // rgthree style: place node at top-left
  // LiteGraph coordinate system: screen_pos = (world_pos * scale) + offset
  // To have world_pos at (16, 40) on screen:
  // 16 = (this.pos[0] * zoom) + offset[0]  => offset[0] = 16 - (this.pos[0] * zoom)

  canvas.ds.scale = zoom;
  canvas.ds.offset[0] = 16 - node.pos[0] * zoom;
  canvas.ds.offset[1] = 40 - node.pos[1] * zoom;

  canvas.setDirty(true, true);
}

function goToBookmark(node) {
  const canvas = app.canvas;
  if (!canvas || !canvas.ds) return;

  // Never let a bookmark jump change which workflow is displayed. `app.rootGraph`
  // is not kept in sync with workflow-tab switches, so compare against the
  // graph the canvas is actually showing (via getRootGraph).
  const root = getRootGraph();
  const ownerRoot = node.graph?.rootGraph ?? null;
  if (!root || !ownerRoot || ownerRoot !== root) return;

  // The bookmark may live inside a subgraph while the canvas shows another
  // graph level. Navigate there first so this.pos is valid.
  const ownerGraph = node.graph || getVisibleGraph() || root;
  if (ownerGraph && canvas.graph !== ownerGraph) {
    navigateToGraph(canvas, root, ownerGraph);
  }

  // Defer one frame: entering a subgraph restores its cached viewport
  // asynchronously, which would overwrite ds otherwise.
  requestAnimationFrame(() => {
    // The user may have switched workflows (or the node may have been
    // removed) before the frame lands.
    if (!isNodeInActiveWorkflow(node)) return;
    applyBookmarkViewport(canvas, node);
  });
}

function onBookmarkKeydown(event) {
  // Don't trigger while typing, and leave browser/OS chords alone.
  const target = event.target;
  if (
    target?.tagName === "INPUT" ||
    target?.tagName === "TEXTAREA" ||
    target?.isContentEditable ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey
  ) {
    return;
  }

  const key = (event.key ?? "").toLowerCase();
  if (!key) return;

  // Candidates are resolved against the active workflow's root graph only,
  // so bookmarks in background tabs never respond.
  const winner = resolveBookmarkWinner(findBookmarkCandidatesByKey(key));
  if (!winner) return;

  goToBookmark(winner);
  event.preventDefault();
  event.stopPropagation();
}

// Single global listener instead of one per bookmark node: nodes in inactive
// workflow tabs stay alive and used to keep their own window listeners.
// Load fingerprint so support can confirm the current handler is running.
window.__AUN_bookmarkHandler = "global-v3";
window.addEventListener("keydown", onBookmarkKeydown);

app.registerExtension({
  name: "AUN.Bookmark",
  async beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData.name !== "AUNBookmark") return;

    const onNodeCreated = nodeType.prototype.onNodeCreated;
    nodeType.prototype.onNodeCreated = function () {
      if (onNodeCreated) onNodeCreated.apply(this, arguments);

      this.title = "🔖";

      // Ensure zoom widget has correct precision
      const zoomWidget = this.widgets.find((w) => w.name === "zoom");
      if (zoomWidget) {
        zoomWidget.options = zoomWidget.options || {};
        zoomWidget.options.precision = 3;
        zoomWidget.options.step = 0.001;
      }
    };
  },
});
