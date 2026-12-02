# AUNFloat — AUN Float

A simple `FLOAT` value node with optional bounds, step and decimal-place settings.

## Inputs

- `value` (FLOAT): the value to output.
- `min_value` (FLOAT): lower bound (settings, hidden by default).
- `max_value` (FLOAT): upper bound (settings, hidden by default).
- `step` (FLOAT): increment used by the value spinner (settings, hidden by default).
- `decimals` (INT 0–10): decimal places in the output (settings, hidden by default).

## Output

- `float` (FLOAT): the value clamped to `min_value`/`max_value` and rounded to `decimals`.

## Settings visibility

Only `value` is shown by default. Click the **⚙** cog at the right end of the title bar to reveal
the settings widgets, or right-click → **Show float settings**. Hovering the cog shows its own
tooltip (independent of the node tooltip). The open/closed state is stored in the node's
`properties._aunFloatSettingsOpen`, so it survives save/reload.
