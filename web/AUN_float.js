import { app } from "../../scripts/app.js";
import { getWidget, applyWidgetHiddenState, chainWidgetCallback } from "./widgets.js";
import { showTooltipAtPos, hideTooltip } from "./tooltip.js";

const NODE_CLASS = "AUNFloat";
const SETTINGS = ["min_value", "max_value", "step", "decimals", "set"];
const PROP = "_aunFloatSettingsOpen";

function settingsOpen(node) {
    return !!node?.properties?.[PROP];
}

function capStepWidget(node) {
    const w = getWidget(node, "step");
    if (!w || node.__aunFloatStepCapping) return;
    // Don't reformat mid-typing; the blur handler applies the cap.
    if (w.inputEl && document.activeElement === w.inputEl) return;
    const s = Number(w.value);
    if (!Number.isFinite(s)) return;
    const decimals = Number(getWidget(node, "decimals")?.value);
    const places = Number.isFinite(decimals)
        ? Math.max(0, Math.min(10, Math.trunc(decimals)))
        : 2;
    const increment = Number((10 ** -places).toFixed(places));
    let capped = Number(s.toFixed(places));
    if (!(capped > 0)) capped = increment;

    // Make the step widget's own spinner increment match the cap; otherwise a
    // 0.001 increment keeps snapping back and the arrows appear dead.
    w.options = w.options || {};
    w.options.step = increment;
    try { w.options.step2 = increment; } catch (e) { /* ignore */ }
    w.options.precision = places;
    if (w.inputEl) {
        if ("step" in w.inputEl) w.inputEl.step = String(increment);
        if ("min" in w.inputEl && Number(w.inputEl.min) < increment) w.inputEl.min = String(increment);
    }

    if (capped !== w.value) {
        node.__aunFloatStepCapping = true;
        try {
            w.value = capped;
        } finally {
            node.__aunFloatStepCapping = false;
        }
    }
    // Always reformat the visible value so it shows exactly `places` decimals.
    if (w.inputEl && "value" in w.inputEl && document.activeElement !== w.inputEl) {
        w.inputEl.value = capped.toFixed(places);
    }
}

function widgetInput(w) {
    if (!w) return null;
    const el = w.inputEl;
    if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")) return el;
    if (el?.querySelector) {
        const inner = el.querySelector("input");
        if (inner) return inner;
    }
    if (w.element?.querySelector) {
        const inner = w.element.querySelector("input");
        if (inner) return inner;
    }
    return null;
}

function stepInput(node) {
    return widgetInput(getWidget(node, "step"));
}

// The native numeric spinner may cache its increment at creation. Intercept
// arrow keys so the step widget increments by 10^-decimals.
function bindStepSpin(node) {
    const w = getWidget(node, "step");
    const el = stepInput(node);
    if (!w || !el || el.__aunFloatStepBound) return;
    el.__aunFloatStepBound = true;

    const placesNow = () => {
        const d = Number(getWidget(node, "decimals")?.value);
        return Number.isFinite(d) ? Math.max(0, Math.min(10, Math.trunc(d))) : 2;
    };
    const apply = (delta) => {
        const places = placesNow();
        const inc = Number((10 ** -places).toFixed(places));
        let v = Number(w.value);
        if (!Number.isFinite(v)) v = inc;
        v = Number((v + delta * inc).toFixed(places));
        if (!(v > 0)) v = inc;
        w.value = v;
        try { el.value = v.toFixed(places); } catch (e) { /* ignore */ }
        if (typeof w.callback === "function") w.callback.call(w, v);
    };

    el.addEventListener("keydown", (e) => {
        if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
        e.preventDefault();
        e.stopPropagation();
        apply(e.key === "ArrowUp" ? 1 : -1);
    }, true);

    el.addEventListener("blur", () => {
        capStepWidget(node);
        const places = placesNow();
        const v = Number(w.value);
        if (Number.isFinite(v)) {
            try { el.value = v.toFixed(places); } catch (e) { /* ignore */ }
        }
    });
}

function syncValueWidget(node) {
    const v = getWidget(node, "value");
    if (!v) return;
    const min = Number(getWidget(node, "min_value")?.value);
    const max = Number(getWidget(node, "max_value")?.value);
    const step = Number(getWidget(node, "step")?.value);
    const decimals = Number(getWidget(node, "decimals")?.value);
    const opts = v.options || (v.options = {});
    node.properties = node.properties || {};

    // The frontend float widget reads step from options.step2 / properties.step
    // (and min/max from properties.min/max) for its spinner and drag increment.
    if (Number.isFinite(min)) {
        opts.min = min;
        node.properties.min = min;
    }
    if (Number.isFinite(max)) {
        opts.max = max;
        node.properties.max = max;
    }
    if (Number.isFinite(step) && step > 0) {
        opts.step = step;
        opts.step2 = step;
        node.properties.step = step;
    }
    if (Number.isFinite(decimals) && decimals >= 0) {
        opts.precision = decimals;
        node.properties.precision = decimals;
    }

    const el = v.inputEl;
    if (el) {
        if (Number.isFinite(min)) el.min = String(min);
        if (Number.isFinite(max)) el.max = String(max);
        if (Number.isFinite(step) && step > 0) el.step = String(step);
    }
}

// Cap the value spinner's displayed decimals (and snap to step) after edits.
function applyValuePrecision(node) {
    const v = getWidget(node, "value");
    if (!v || node.__aunFloatRounding) return;
    if (v.inputEl && document.activeElement === v.inputEl) return;
    const min = Number(getWidget(node, "min_value")?.value);
    const max = Number(getWidget(node, "max_value")?.value);
    const step = Number(getWidget(node, "step")?.value);
    const decimals = Number(getWidget(node, "decimals")?.value);
    let x = Number(v.value);
    if (!Number.isFinite(x)) return;
    if (Number.isFinite(min) && Number.isFinite(max)) {
        const lo = Math.min(min, max);
        const hi = Math.max(min, max);
        x = Math.max(lo, Math.min(hi, x));
    }
    if (Number.isFinite(step) && step > 0) {
        const base = Number.isFinite(min) ? min : 0;
        x = base + Math.round((x - base) / step) * step;
    }
    if (Number.isFinite(decimals) && decimals >= 0) {
        x = Number(x.toFixed(Math.max(0, Math.min(10, Math.trunc(decimals)))));
    }
    if (x !== v.value) {
        node.__aunFloatRounding = true;
        try {
            v.value = x;
            if (v.inputEl && "value" in v.inputEl) v.inputEl.value = String(x);
        } finally {
            node.__aunFloatRounding = false;
        }
    }
}

function resizeToFit(node) {
    if (!node || node.__aunFloatResizing) return;
    try {
        node.__aunFloatResizing = true;
        const w = node.size?.[0] ?? node.computeSize()[0];
        const h = node.computeSize()[1];
        if (typeof node.setSize === "function") node.setSize([w, h]);
        else if (Array.isArray(node.size)) node.size[1] = h;
        node.setDirtyCanvas?.(true, true);
        app.canvas?.setDirty?.(true, true);
    } catch (e) {
        /* ignore */
    } finally {
        node.__aunFloatResizing = false;
    }
}

function applySettings(node, open) {
    if (!node) return;
    node.properties = node.properties || {};
    node.properties[PROP] = !!open;
    capStepWidget(node);
    for (const name of SETTINGS) {
        applyWidgetHiddenState(getWidget(node, name), !open);
    }
    syncValueWidget(node);
    applyValuePrecision(node);
    resizeToFit(node);
    if (open) requestAnimationFrame(() => bindStepSpin(node));
}

function toggleSettings(node) {
    applySettings(node, !settingsOpen(node));
}

function hookSettings(node) {
    for (const name of SETTINGS) {
        const w = getWidget(node, name);
        if (!w) continue;
        chainWidgetCallback(w, () => {
            if (name === "step") capStepWidget(node);
            syncValueWidget(node);
            applyValuePrecision(node);
        });
    }
    const value = getWidget(node, "value");
    if (value) {
        chainWidgetCallback(value, () => applyValuePrecision(node));
        const valueEl = widgetInput(value);
        if (valueEl && !valueEl.__aunFloatValueBlur) {
            valueEl.__aunFloatValueBlur = true;
            valueEl.addEventListener("blur", () => applyValuePrecision(node));
        }
    }
}

function canvasMouseLocalOf(node) {
    const g = app?.canvas?.graph_mouse;
    if (Array.isArray(g) && g.length >= 2 && Array.isArray(node?.pos)) {
        return [g[0] - node.pos[0], g[1] - node.pos[1]];
    }
    return null;
}

function gearTooltipClientPos(node, localX, localY) {
    const ds = app.canvas?.ds;
    const rect = app.canvas?.canvas?.getBoundingClientRect?.();
    if (!ds || !rect) return null;
    const scale = ds.scale || 1;
    const off = ds.offset || [0, 0];
    const ox = Array.isArray(off) ? off[0] : (off.x || 0);
    const oy = Array.isArray(off) ? off[1] : (off.y || 0);
    return [
        rect.left + (node.pos[0] + localX + ox) * scale,
        rect.top + (node.pos[1] + localY + oy) * scale,
    ];
}

function installTitleButton(node) {
    if (node.__aunFloatCogInstalled) return true;
    if (typeof node.addTitleButton !== "function") return false;
    node.__aunFloatCogInstalled = true;

    const BTN_W = 22;
    const BTN_H = 18;
    const btn = node.addTitleButton({
        name: "AUN_float_settings",
        text: "\u2699",
        fontSize: 14,
        height: BTN_H,
        cornerRadius: 4,
    });

    btn.getWidth = function getWidth() {
        return this.visible ? BTN_W : 0;
    };

    btn.draw = function draw(ctx, x, y) {
        if (!this.visible) return;
        const x0 = x + (this.xOffset || 0);
        const y0 = y + (this.yOffset || 0);
        const h = this.height || BTN_H;
        this._last_area = [x0, y0, BTN_W, h];
        const mouse = canvasMouseLocalOf(node);
        const hovered = !!(
            mouse &&
            mouse[0] >= x0 - 0.5 &&
            mouse[0] <= x0 + BTN_W + 0.5 &&
            mouse[1] >= y0 - 0.5 &&
            mouse[1] <= y0 + h + 0.5
        );

        if (hovered && !node.__aunFloatCogHover) {
            node.__aunFloatCogHover = true;
            const pos = gearTooltipClientPos(node, x0 + BTN_W / 2, y0 + h / 2);
            if (pos) {
                showTooltipAtPos(
                    pos[0],
                    pos[1],
                    '<span class="AUN-tooltip-name">Float settings</span><br>Show or hide min, max, step and decimals.',
                    { delay: 200 }
                );
            }
        } else if (!hovered && node.__aunFloatCogHover) {
            node.__aunFloatCogHover = false;
            hideTooltip();
        }

        ctx.save();
        ctx.beginPath();
        if (typeof ctx.roundRect === "function") {
            ctx.roundRect(x0 + 0.5, y0 + 0.5, BTN_W - 1, h - 1, 4);
        } else {
            ctx.rect(x0 + 0.5, y0 + 0.5, BTN_W - 1, h - 1);
        }
        ctx.fillStyle = hovered ? "rgba(255,255,255,0.28)" : "rgba(255,255,255,0.12)";
        ctx.fill();
        ctx.strokeStyle = hovered ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.3)";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = hovered ? "#ffffff" : "#dbe4ff";
        ctx.font = "14px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("\u2699", x0 + BTN_W / 2, y0 + h / 2 + 0.5);
        ctx.restore();
    };

    btn.isPointInside = function isPointInside(x, y) {
        const a = this._last_area;
        if (!a) return false;
        return x >= a[0] && x <= a[0] + a[2] && y >= a[1] && y <= a[1] + a[3];
    };

    const origClick = node.onTitleButtonClick?.bind(node);
    node.onTitleButtonClick = function onTitleButtonClick(button, canvas) {
        if (button && button.name === "AUN_float_settings") {
            hideTooltip();
            node.__aunFloatCogHover = false;
            toggleSettings(this);
            return;
        }
        if (origClick) origClick(button, canvas);
    };

    return true;
}

function installFallbackButton(node) {
    if (getWidget(node, "float_settings")) return;
    const btn = node.addWidget("button", "float_settings", "\u2699 Settings", () => {
        toggleSettings(node);
    });
    if (btn) btn.serialize = false;
}

app.registerExtension({
    name: "AUNNodes.Float",
    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name !== NODE_CLASS) return;

        const origCreated = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            if (origCreated) origCreated.apply(this, arguments);
            if (!installTitleButton(this)) installFallbackButton(this);
            hookSettings(this);
            applySettings(this, settingsOpen(this));
            requestAnimationFrame(() => applySettings(this, settingsOpen(this)));
        };

        const origRemoved = nodeType.prototype.onRemoved;
        nodeType.prototype.onRemoved = function () {
            this.__aunFloatCogHover = false;
            hideTooltip();
            return origRemoved?.apply(this, arguments);
        };

        const origConfigure = nodeType.prototype.onConfigure;
        nodeType.prototype.onConfigure = function () {
            if (origConfigure) origConfigure.apply(this, arguments);
            requestAnimationFrame(() => applySettings(this, settingsOpen(this)));
        };

        const origMenu = nodeType.prototype.getExtraMenuOptions;
        nodeType.prototype.getExtraMenuOptions = function (canvas, options) {
            if (origMenu) origMenu.apply(this, arguments);
            options.push({
                content: settingsOpen(this) ? "Hide float settings" : "Show float settings",
                callback: () => toggleSettings(this),
            });
        };
    },
});