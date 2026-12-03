# AUN Match Replace

`AUNMatchReplace` rewrites a prompt by looking up a value for each item and replacing that item's own token in the text.

It is intentionally generic: an "item" is a reference string, a find token, a list of names, and a replacement value. It is not tied to accents, people, or any other domain.

## Why items are independent

Each item only replaces its own token. Item 1 replacing `accent1` never touches `accent2`, so one node can describe several people (or several unrelated lookups) in the same prompt.

Example:

- Item 1: reference = Dani's `cleaned_filename`, find = `accent1`, names = `Dani, Priya, Aisha`, value = `British`
- Item 2: reference = John's `cleaned_filename`, find = `accent2`, names = `John, Marcus`, value = `American`
- Prompt: `The woman says, in a accent1 accent. The man replies, in a accent2 accent.`
- Result: `The woman says, in a British accent. The man replies, in a American accent.`

If a reference does not match any name in its own list, only that item falls back to `default_value` (default `English`).

## Inputs

| Input | Type | Notes |
| --- | --- | --- |
| `prompt` | STRING (multiline) | Type a prompt or connect one. The rewritten text is returned. |
| `items` | INT (1-10) | Number of active item slots. Connecting a reference to the last visible slot adds the next one automatically. |
| `case_sensitive` | BOOLEAN | Off by default. Applies to both name matching and token replacement. |
| `default_value` | STRING | Used when an item's reference matches none of its names. Default `English`. |
| `referenceN` | STRING (socket) | Reference for item N, typically a loader's `cleaned_filename`. Leave unconnected to skip the item. |
| `findN` | STRING (widget) | Plain-text token to replace, for example `accent1`. |
| `namesN` | STRING (widget) | Comma-separated names for item N. Any whole-word match uses `valueN`. |
| `valueN` | STRING (widget) | Replacement for item N. |
| `set` | STRING | Optional OBVPM constant name for the bundle output. |

## Matching rules

- Both the reference and each name are normalised: `_` and punctuation become spaces, whitespace is collapsed, and the text is lower-cased unless `case_sensitive` is on.
- A name matches only as a whole phrase. `Dani` matches `Dani_01` but not `Daniel`; `Mary Jane` and `O'Brien` work.
- The first matching name in `namesN` wins and is reported as `matched_nameN`.
- An empty names list is treated as no match, so the item uses `default_value`.
- If a batch loader returns a list for `cleaned_filename`, the first non-empty entry is used.

## Token replacement

- Every occurrence of `findN` is replaced.
- Matching is literal and word-boundary aware, so `accent1` does not match inside `accent10`.
- The replacement is inserted literally, so backslashes or other regex characters in `valueN` are safe.
- An empty reference or empty find token skips that item and leaves the prompt untouched.

## Outputs

- `prompt` - the rewritten text.
- `bundle` - `value1`..`value10` and `matched_name1`..`matched_name10`, in that order. The bundle can be exposed as an OBVPM constant with the `set` widget.

## Notes

- Item slots are limited to 10.
- Reducing `items` below a connected reference asks before disconnecting it.
- The node is in the `AUN Nodes/Prompts` category and is excluded from the global Collapse Connections resizer because it manages its own widget visibility.
