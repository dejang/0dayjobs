# Toast

A notification in the window's top-right corner: an icon or avatar, a title, one line of detail, an optional action, and a close button on hover.

**Layer:** organism. Built on Base UI Toast: announced to screen readers, swipe to dismiss, timers pause while hovered or focused, F6 jumps to the toasts. Composes Icon.

**You provide:** nothing to mount if you use PaneProvider (it mounts the Toaster; otherwise mount `<Toaster />` once). Then call `toast({title, message?, tone?, icon?, leading?, action?, duration?, id?})` from anywhere; it returns an id for `toast.dismiss(id)`.

- Use it for the outcome of something the person did or started ("Application sent", "Search saved"), and for background events worth knowing ("12 new matches"). Never for errors in what they are typing: those go beside the field.
- Title says what happened in a few words; the message adds one line of context. One action at most, a verb ("View", "Undo", "Retry"); choosing it dismisses the toast.
- Toasts leave after 5 seconds. Use `duration: 0` only for something that needs a decision.
- `danger` toasts are announced at once; the rest are polite. Tone also sets the icon, so status never relies on color alone.
- The newest shows on top, three at a time; reuse an `id` to update one in place (progress, then done).
