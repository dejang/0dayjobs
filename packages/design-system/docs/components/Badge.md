# Badge

One or two words of status or category in a soft pill, optionally led by a 12px icon.

**Layer:** atom. Composes Icon.

**You provide:** the text as children, and optionally `tone` and `icon`.

- Tones mean something: `neutral` for facts ("Remote", "Full-time"), `accent` for new, `success` for done ("Applied"), `warning` for time-sensitive ("Closing soon"), `danger` for ended or failed ("Closed").
- Status always carries a word, and ideally an icon too: never rely on the tint alone.
- Two or three badges at most per row. Sentence case, no punctuation.
- Inside a selected ListItem badges switch to an outline in `on-accent` automatically.
