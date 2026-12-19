import { app } from "../../scripts/app.js";
import { registerPromptPass } from "./aun_bundle_constants.js";

/*
 * Compatibility shim for OBVPM / KJ bundle readers. The bundle conventions
 * it corrects come from OBVPM (https://github.com/chanon/comfyui-obvpm) by
 * chanon — AUN's bundle nodes would not exist without that work.
 */

const AUN_INPUT_CLASSES = new Set([
    "AUNInputs", "AUNInputsBasic", "AUNInputsBasicSwitch", "AUNInputsRefine", "AUNInputsRefineBasic",
    "AUNInputsDiffusers", "AUNInputsDiffusersBasic", "AUNInputsDiffusersRefineBasic",
    "AUNInputsHybrid", "AUNInputsWan22Basic", "AUNInputsMiniMaxH3Basic",
    "AUNImageSingleBatch3", "AUNImageLoadResize", "AUNImageResize", "AUNImgLoader", "AUNManualAutoImageSwitch", "AUNKSamplerPlusv3", "AUNPromptCycler", "AUNMultiPromptCycler", "AUNWildcardAddToPrompt",
    "AUNTextIndexSwitch", "AUNTextIndexSwitch3", "AUNTextIndexSwitch4", "AUNTextIndexSwitch5", "AUNTextIndexSwitch5Diffusers",
    "AUNRandomTextIndexSwitch", "AUNRandomTextIndexSwitchV2", "AUNAnyIndexSwitch", "AUNCheckpointLoaderWithClipSkip",
    "AUNLoraLoaderModelOnlyFromString", "AUNLoraStackWithTriggers", "AUNLoraStackWithTriggersModelClip",
    "AUNLoRAsByPromptIndex", "KSamplerInputs", "AUNSaveImageV2",
    "AUNKSamplerPlusV2", "AUNKSamplerPlusv4", "AUNEmptyLatent", "AUNWan22MoE",
    "AUNPathFilename", "AUNPathFilenameV2", "AUNPathFilenameVideo", "AUNPathFilenameVideoV2",
    "AUNPathFilenameVideoResolved", "AUNFilenameResolverPreviewV2", "MainFolderManualName",
    "AUNSaveImage", "AUNSaveVideo", "AUNSaveVideoV2", "AUNSaveVideoV3", "AUNH3BatchSplit", "AUNH3SplitVideoBatch",
    "AUNFloat", "AUNKandinskyImageSR",
]);

function resolveExecNode(root, execId) {
    const parts = String(execId).split(":");
    let graph = root;
    let node = null;
    for (let i = 0; i < parts.length; i++) {
        const n = graph?.getNodeById ? graph.getNodeById(Number(parts[i])) : null;
        if (!n) return null;
        if (i === parts.length - 1) { node = n; break; }
        if (n.subgraph) graph = n.subgraph; else return null;
    }
    return node;
}

function isAunSetter(node) {
    if (!node) return false;
    const cls = node.type ?? node.comfyClass;
    return AUN_INPUT_CLASSES.has(cls);
}

function slotForSetter(node) {
    try {
        const v = node?.aunConstantOutput ?? node?.obvpmConstantOutput;
        if (typeof v === "number") return v;
    } catch (e) {}
    const outs = node?.outputs || [];
    const idx = outs.findIndex((o) => String(o?.type ?? "") === "OBVPM_BUNDLE");
    return idx >= 0 ? idx : (outs.length ? outs.length - 1 : 0);
}

function fixPromptSlots(root, prompt) {
    if (!prompt || typeof prompt !== "object") return;
    for (const entry of Object.values(prompt)) {
        const inVal = entry?.inputs?.in;
        if (!Array.isArray(inVal) || inVal.length !== 2) continue;
        const [sid, slot] = inVal;
        if (slot !== 0) continue;
        const setterNode = resolveExecNode(root, sid);
        if (!isAunSetter(setterNode)) continue;
        const correct = slotForSetter(setterNode);
        if (correct !== 0) inVal[1] = correct;
    }
}

/** Correct OBVPM/KJ getters that assume bundle slot 0 on AUN setters. */
function installPromptPass() {
    if (installPromptPass.done) return;
    installPromptPass.done = true;
    registerPromptPass("Bundle slot fix", (output, root) => {
        fixPromptSlots(root, output);
    }, { repeat: true });
}

function patchKJ() {
    const GetNode = globalThis.LiteGraph?.registered_node_types?.["GetNode"];
    if (!GetNode || GetNode.prototype.__AUN_BUNDLE_SLOT_FIX) return;
    GetNode.prototype.__AUN_BUNDLE_SLOT_FIX = true;
    const base = GetNode.prototype.resolveVirtualOutput;
    GetNode.prototype.resolveVirtualOutput = function (slot) {
        try {
            const hit = (typeof this.findSetter === "function") ? this.findSetter(this.graph) : null;
            if (hit && isAunSetter(hit)) {
                return { node: hit, slot: slotForSetter(hit) };
            }
        } catch (e) {}
        return base?.apply(this, arguments);
    };
}

app.registerExtension({
    name: "AUN.bundleSlotFix",
    setup() {
        installPromptPass();
        patchKJ();
    },
    beforeRegisterNodeDef() {
        installPromptPass();
    },
});

