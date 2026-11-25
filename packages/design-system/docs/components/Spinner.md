# Spinner

An indeterminate activity indicator: twelve spokes fading in turn.

**Layer:** atom.

**You provide:** optionally `size` (`sm` 12 · `md` 16 · `lg` 24) and `label` (announced; default "Loading").

- Show it only after ~300 ms of waiting, next to what is loading, with a few words when space allows ("Fetching listings…").
- For a whole pane, center a `lg` spinner; never block the window with a scrim.
- It inherits `label-secondary`; don't color it.
