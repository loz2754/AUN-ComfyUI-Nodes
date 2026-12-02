/**
 * Shared utilities entry point for AUN web extensions.
 * Import from here instead of duplicating helpers in every file.
 */

export { NODE_MODE, PROP, MAX_SLOTS, MAX_INPUTS, MIN_INPUTS } from "./constants.js";
export { getAllGraphs, findNodeById, findNodeByIdentifier, getGraphNodes, getInnerGraphsOfNode, getChildGraphsOfGraph, walkAllNodes, findNodesMatching, getRootGraph, getVisibleGraph, findSubgraphPathToGraph, navigateToGraph } from "./graph-traversal.js";
export { EventBus, initEventBus } from "./event-bus.js";
export {
  getWidget,
  getWidgetByNames,
  ensureHiddenAware,
  applyWidgetHiddenState,
  chainWidgetCallback,
  setWidgetValue,
} from "./widgets.js";
export {
  clamp,
  clampFloat,
  parsePositiveInt,
  isCompact,
  setCompact,
  isNodeCollapsed,
  collapsedSlotPos,
  repairOversizedNode,
  fitNodeSize,
  forceRedraw,
  forceGraphRedraw,
  matchesTarget,
  parseNodeIds,
  injectStyles,
  syncCollapseVueLabels,
  withUESuppressed,
} from "./utils.js";
export {
  computeGroupSignature,
  registerGroupNodeType,
  startGroupWatcher,
  getNodeBounds,
  isNodeInsideGroups,
  buildBoundsMap,
  findGroupsByTitles,
  applyModeToNodesInGroups,
} from "./group-state.js";
export {
  BUNDLE_TYPE,
  ConstantRefusal,
  allGraphs,
  applyGeneratedTitle,
  bundleOutputSlot,
  eachGraphLink,
  fieldsOf,
  findSetter,
  graphChain,
  isBundleProducer,
  isGeneratedTitle,
  isKjSet,
  isNodeType,
  isOff,
  linkOf,
  linesOf,
  nodesOf,
  outputIsWired,
  pathToGraph,
  registerPromptPass,
  registerPromptPrePass,
  resolveConstantSource,
  resolveThroughBypass,
  rootGraph,
  setNameOf,
  sourceOf,
  titleOf,
  visibleConstantNames,
  walkGraphNodes,
  walkPromptNodes,
  wiredOutputNames,
} from "./aun_bundle_constants.js";
export {
  CANVAS_OVERLAY_LAYER_ID,
  ensureCanvasOverlayLayer,
  attachCanvasOverlay,
  detachCanvasOverlay,
  canvasOverlayOrigin,
} from "./canvas_overlay.js";
