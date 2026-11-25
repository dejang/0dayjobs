# Dialog

A modal panel over a scrim for a decision that must be made now: a title, one or two sentences, and a right-aligned row of Buttons.

**Layer:** organism. Built on Base UI Dialog: focus is trapped inside and returned on close, the page behind is inert, Escape and the scrim close it.

**You provide:** `title`, the body as children, `actions`, and either `trigger` (a Pane Button that opens it) or `open` + `onClose`; optionally `defaultOpen`, `icon`, `width`. Use `DialogClose` (a Pane Button) for Cancel.

- Title is the question ("Remove the search “Rust · Remote”?"); the body says what will happen, not "Are you sure?".
- Actions read Cancel first and the default action last, so the default sits at the right edge. A destructive default uses `variant="destructive"`, never `primary`.
- Focus starts on the first control (Cancel), never on the destructive action.
- If it can be undone, don't ask: act, and offer Undo in a toast.
