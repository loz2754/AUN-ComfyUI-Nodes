# AUN Match Replace

`AUNMatchReplace` rewrites a prompt by looking up a value for each item and replacing that item's own token in the text.

It is intentionally generic: an "item" is a reference string, a find token, a list of names, and a replacement value. It is not tied to accents, people, or any other domain.

## Items and token groups

Each item points at one token. Item 1 replacing `accent1` never touches `accent2`, so one node can describe several people (or several unrelated lookups) in the same prompt.

Example:

- Item 1: reference = Dani's `cleaned_filename`, find = `accent1`, names = `Dani, Priya, Aisha`, value = `British`
- Item 2: reference = the man's `cleaned_filename`, find = `accent2`, names = `John, Marcus`, value = `American`
- Prompt: `The woman says, in a accent1 accent. The man replies, in a accent2 accent.`
- Result: `The woman says, in a British accent. The man replies, in a American accent.`

### Items that share a token

Items with the same `find` token form a group, so one slot can handle a reference that turns out to be any of several people:

- Item 2: reference = man's `cleaned_filename`, find = `accent2`, names = `John, Marcus`, value = `American`
- Item 3: reference = the same man's `cleaned_filename`, find = `accent2`, names = `Adam`, value = `Australian`
- Item 4: reference = the same man's `cleaned_filename`, find = `accent2`, names = `Noah`, value = `Kiwi`

The first item in the group (top to bottom) whose names match wins:

| Man is | `accent2` becomes |
| --- | --- |
| John | American |
| Adam | Australian |
| Noah | Kiwi |
| anyone else | `default_value` (`English`) |

`default_value` applies once per token, and only when no item in that group matches. Items with different tokens stay independent.

If every item in a group has an empty reference, the token is left untouched.

## Inputs

| Input | Type | Notes |
| --- | --- | --- |
| `prompt` | STRING (multiline) | Type a prompt or connect one. The rewritten text is returned. |
| `items` | INT (1-10) | Number of active item slots. Connecting a reference to the last visible slot adds the next one automatically. |
| `case_sensitive` | BOOLEAN | Off by default. Applies to both name matching and token replacement. |
| `default_value` | STRING | Used for a find token when none of the items using that token matches. Default `English`. |
| `referenceN` | STRING (socket) | Reference for item N, typically a loader's `cleaned_filename`. Leave unconnected to skip the item. |
| `findN` | STRING (widget) | Plain-text token to replace, for example `accent1`. |
| `namesN` | STRING (widget) | Comma-separated names for item N. Any whole-word match uses `valueN`. |
| `valueN` | STRING (widget) | Replacement for item N. |
| `set` | STRING | Optional OBVPM constant name for the bundle output. |

## Matching rules

- Both the reference and each name are normalised: `_` and punctuation become spaces, whitespace is collapsed, and the text is lower-cased unless `case_sensitive` is on.
- A name matches only as a whole phrase. `Dani` matches `Dani_01` but not `Daniel`; `Mary Jane` and `O'Brien` work.
- The first matching name in `namesN` wins within that item. Across items sharing a `find` token, the first matching item (top to bottom) wins.
- An empty names list is treated as no match. If no item in the token's group matches, the token uses `default_value`.
- If a batch loader returns a list for `cleaned_filename`, the first non-empty entry is used.

## Token replacement

- Every occurrence of the token is replaced.
- A token shared by several items is replaced once, with the value chosen for the group.
- Matching is literal and word-boundary aware, so `accent1` does not match inside `accent10`.
- The replacement is inserted literally, so backslashes or other regex characters in `valueN` are safe.
- An empty find token skips that item. A group whose items all have an empty reference leaves the token untouched.

## Outputs

- `prompt` - the rewritten text.
- `bundle` - `value1`..`value10` and `matched_name1`..`matched_name10`, in that order. The bundle can be exposed as an OBVPM constant with the `set` widget.
- `matched_nameN` reports item N's own name match (empty when its own names did not match).
- `valueN` reports the value used for item N's token. Items sharing a token therefore report the same value, which is the winning item's value or `default_value`.

## Notes

- Item slots are limited to 10.
- Reducing `items` below a connected reference asks before disconnecting it.
- The node is in the `AUN Nodes/Prompts` category and is excluded from the global Collapse Connections resizer because it manages its own widget visibility.
