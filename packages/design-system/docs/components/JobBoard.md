# Job board

A page: the SplitView template filled with real content, showing how every layer composes into a screen.

**Layer:** page. Not a component and not in the bundle: it is the reference for how the pieces fit.

- Sidebar (organism) with a SearchField (molecule) in its header and a plain Button (atom) in its footer.
- The list pane: Toolbar (organism) with a MenuButton, then ListItems (molecules) holding Avatars and Badges (atoms); the first is selected in accent.
- The detail pane: Toolbar with Save, Apply (the one `primary`) and an ellipsis MenuButton; then an `lg` Avatar, the `large-title`, Badges, and Tabs (molecule) whose Description panel holds `title-2` sections set in `body`.
- Content follows the job record: title, company, location, workplace type, department and posted date.
