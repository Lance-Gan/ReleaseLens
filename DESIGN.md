# Reading a release

A maintainer edits a version in a download URL. Which exact filenames will stop resolving in the next release? ReleaseLens puts that question on the working surface. The main objects are two published inventories, a projection for each original name and the evidence available for the selected file.

## Work from the files

The rail holds the repository or asset URL, the explicit network action and report tools. Editable release tags sit above their own columns. Their counts describe the full published inventories. Only show a total size when every asset has a valid measurement. The ReleaseLens menu keeps saved inputs, history, batch checks and report import available without a permanent navigation area.

A file name in column A belongs to the original release. A file name in column B must exist in the target release. Keep the two sets independent. For example, the bat snapshot contains eight Debian packages on each side. Three projected names are absent and three names are new. Putting unrelated files on the same horizontal line cannot establish a match.

| Mark | Meaning | Interaction |
| --- | --- | --- |
| A solid path | The projected name exists | Inspect either endpoint or the path |
| A cross at the end of a short path | The expected filename is absent | Compare the literal projection with the published names |
| A plus at the beginning of a short path | The target has a new filename | Inspect the published file |
| A dotted path with a question mark | A possible replacement for the selected file | Visit the candidate, then return to the original |
| Several paths to one endpoint | Multiple originals project to one name | Count the published target once |

Status counts are the full comparison and double as filters. There is one review entry per original, plus the new names. The two ordinal sequences label positions in the current inventories. Keep positions stable while folding groups. Grouping follows the chosen file property. Explicit sorting temporarily removes the groups. The wrapping list and the inline inspector on narrow screens must give the same answers.

## Geometry and interaction

- `layout.js` computes positions in CSS pixels, including group headings. Keep the source and target ordinals, the visible endpoints and the solid connections in this model. A candidate never becomes an edge in the comparison data.
- `plane.js` places the corresponding file controls at those positions. Retain the focused control when scrolling through a large comparison. Include paths that cross the viewport even when both endpoints are outside it.
- `map.js` draws a viewport-sized SVG over the same coordinates. Keep the dotted candidate overlay separate. When filtering removes a candidate, the inspector can still open it and return to the prior filter.
- `table.js` owns review state. A change of layout, row spacing or inspector width must preserve the selected file, checked rows and viewed state. Changing filters starts a fresh selection. The inspector divider supports dragging, arrow keys, Home and double-click to reset.
- `commands.js` searches only the active inventory and available commands. Keep file queries out of URLs, history and network requests. A top-level command must be available even when single-key shortcuts are disabled.
- In a batch, keep the editor and the parsed queue together. Text line numbers must include comments and empty lines. A JSON array has no such mapping. Do not invent a line reference. Preserve completed results after cancellation.

## Trust and legibility

The inspector compares original, projected and candidate names with literal token emphasis. Display complete names in the inspector and copy the original strings. If a column runs short of space, keep the distinguishing filename suffix. Preserve case, separators, repeated tokens and Unicode. Use IBM Plex Mono for technical literals and Plex Sans with a native CJK fallback for instructions.

Paper and ink establish a continuous surface. Oxide marks an absent name, green marks an addition, and amber identifies the candidate path. Use symbols and text to convey the same meanings without color. Reserve shadows for temporary menus and dialogs. Avoid ornamental charts. Size rules use a common scale and expose their byte counts. A missing measurement stays unknown.

Keep the last completed comparison recoverable during an edit, retry or cancellation. Show its original tags and withhold share and export actions until the query is restored or a new check finishes. Opening an example, a shared query or a JSON report must never trigger a live request. The SHA-256 dialog performs its comparison locally. A matching digest alone cannot establish the source's trustworthiness. A name match establishes neither download success nor compatibility.

## Verification

Run the [project checks](CONTRIBUTING.md). In both languages and themes, inspect 320 px through wide desktop, keyboard traversal, zoom, forced colors, long names, missing metadata, empty filters, an empty target, many-to-one projections and large inventories. Include retry, cancellation, editing during a request, scope changes with filters, JSON replay and offline operation. The browser suite measures real SVG and button centres after scrolling, changing density and resizing the inspector. Test speech output separately on assistive devices.

## References

[Ableton Live's Arrangement View](https://www.ableton.com/en/live-manual/12/arrangement-view/) informed the use of a shared coordinate system. [DaVinci Resolve's editing tools](https://www.blackmagicdesign.com/products/davinciresolve/edit) inspired a selection-linked inspector. [Raycast's Action Panel](https://manual.raycast.com/action-panel) informed contextual keyboard access. [GitHub's file review workflow](https://docs.github.com/en/pull-requests/how-tos/review-pull-requests/reviewing-proposed-changes-in-a-pull-request) informed the separation of review progress and technical verdicts. The paired release inventories, path geometry and name inspection model are specific to ReleaseLens.
