import { app } from "../../scripts/app.js";

app.registerExtension({
    name: "AUN.KandinskyImageSR.OBVPMConstant",
    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name !== "AUNKandinskyImageSR") return;
        nodeType.prototype.obvpmConstantWidget = "set";
        if (!Object.prototype.hasOwnProperty.call(nodeType.prototype, "obvpmConstantOutput")) {
            Object.defineProperty(nodeType.prototype, "obvpmConstantOutput", {
                configurable: true,
                get() {
                    const outs = this.outputs || [];
                    const idx = outs.findIndex((o) => String(o?.type ?? "") === "OBVPM_BUNDLE");
                    return idx >= 0 ? idx : (outs.length ? outs.length - 1 : 0);
                },
            });
        }
        nodeType.prototype.obvpmBundleNames = function () {
            // Sockets an Unbundle exposes. The bundle itself also carries attention,
            // transformer_override, factor, upscale_factors and scale_factor for
            // consumers that read the whole bundle.
            return ["image", "model_name", "label"];
        };
    },
});
