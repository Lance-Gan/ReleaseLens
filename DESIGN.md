# Reading a release

ReleaseLens helps maintainers decide which lines of an install script need attention after a version bump. The smallest unit of work is a filename, its projection into the next tag and the evidence for or against that projection.

## Order of attention

1. The repository and the two tags form one editable expression. Keep the controls close to the result. Loading an example, shared query or local report must never trigger a live request.
2. A missing filename deserves attention first. Counts double as filters. Each connection in the comparison drawing represents a projected name found in the target. A loose end stays loose even when there is a plausible candidate. Multiple projections may share a destination.
3. The file list is a quick index. Each line gives the literal name, a state and a size delta when both sizes exist. Keep the active line in place when comparing nearby files. Preserve the user's search, view and selection while moving through the evidence.
4. The inspector exposes the exact name checked, the changed tokens and the provenance of metadata. Let the reader compare architecture labels and inspect full SHA-256 values. Never offer a candidate as a verified replacement URL. A digest in metadata is an assertion by the source. Download success, authenticity and runtime compatibility remain untested.
5. Changes to inputs, progress, failure and cancellation must never pass old results off as fresh ones. Keep the last completed comparison recoverable with its own labels, filters and selection. Keep secrets and arbitrary remote links out of reports and navigation.

## Visual grammar

- The two endpoints of the mark reappear in the release drawing, list symbols and filename comparisons. A solid connection means the expected filename exists. A stop denotes absence. A plus denotes a new file. A dotted line with a question mark signals a hypothesis. Use a text label for each outcome.
- Use paper and ink for the working surface. Reserve oxide red for missing names, cool green for additions, and neutral lines for matches. Keep active controls and focus distinct from risk. No colored panels of diff lines. Highlight individual changed tokens with signs and text context.
- The main page has no permanent tool rail. Thin rules separate changes in reading direction. Avoid nested boxes. Use shadows only on temporary surfaces. Group related text through alignment and a four-pixel spacing scale. File rows stay compact, while the inspector has room for long technical strings.
- Use IBM Plex Sans with native CJK fallback for directions and IBM Plex Mono for names, counts, labels extracted from names, sizes and digests. Never alter the underlying name to produce syntax styling. Preserve separators, repeated tokens, case and Unicode. Let the user copy complete literals.
- On narrower screens the selected file and its evidence stay together in reading order. Preserve the same actions and meanings at high zoom and in both themes. Keep shortcuts optional and respect reduced motion, high contrast and keyboard focus.

## Checks for changes

Run the [project checks](CONTRIBUTING.md). Inspect both languages and themes, 320 px through wide desktop, keyboard traversal, long filenames, missing metadata, empty filters, an empty target, many-to-one matches and large inventories. Include retry, cancel, changing a query in flight, changing scope with filters, local replay and offline operation. Aesthetic changes must preserve the difference between a computed match, a guess and unavailable evidence.

## References

[Linear's UI redesign](https://linear.app/now/how-we-redesigned-the-linear-ui) informed the handling of navigation density and hierarchy. [GitHub's review workflow](https://docs.github.com/en/pull-requests/how-tos/review-pull-requests/reviewing-proposed-changes-in-a-pull-request) informed file-by-file navigation. The release drawing and filename inspector are specific to ReleaseLens.
