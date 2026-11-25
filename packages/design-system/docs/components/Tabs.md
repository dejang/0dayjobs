# Tabs

A row of text tabs with a sliding accent underline, switching between sections of the same object, such as a job's description, company and notes.

**Layer:** molecule. Built on Base UI Tabs. Composes Icon.

**You provide:** `tabs` (`{value, label, icon?, count?, disabled?, content?}`), `value`/`onChange` (or `defaultValue`) and an `aria-label` for the list.

- Use Tabs for sections of one thing inside a pane; use SegmentedControl for different views or filters of a list, and the Sidebar for places.
- Two to six tabs, one or two words each, in sentence case. A `count` follows the label in `label-secondary`.
- Give every tab `content` and Tabs renders the panels; leave it out everywhere to render the tab list alone and draw the panel yourself.
- Arrow keys, Home and End move between tabs and select at once. Disabled tabs stay visible so the row doesn't shift.
