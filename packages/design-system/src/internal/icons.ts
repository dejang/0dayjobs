// Pane icon set: original 16px line icons, 1.5px stroke, round caps and joins.
// Each entry is the inner markup of a 16×16 SVG drawn in currentColor.
export const ICONS = {
  "search": "<circle cx=\"7\" cy=\"7\" r=\"4.25\"/><path d=\"M10.25 10.25 13.5 13.5\"/>",
  "close": "<path d=\"M4 4 12 12M12 4 4 12\"/>",
  "check": "<path d=\"M3.25 8.5 6.5 11.75 12.75 4.5\"/>",
  "chevron-right": "<path d=\"M6 3.5 10.5 8 6 12.5\"/>",
  "chevron-left": "<path d=\"M10 3.5 5.5 8 10 12.5\"/>",
  "chevron-down": "<path d=\"M3.5 6 8 10.5 12.5 6\"/>",
  "plus": "<path d=\"M8 3v10M3 8h10\"/>",
  "minus": "<path d=\"M3.5 8h9\"/>",
  "star": "<path d=\"M8.00 2.40 L9.62 6.18 L13.71 6.55 L10.62 9.25 L11.53 13.25 L8.00 11.15 L4.47 13.25 L5.38 9.25 L2.29 6.55 L6.38 6.18Z\"/>",
  "bookmark": "<path d=\"M4.5 3.25a.75.75 0 0 1 .75-.75h5.5a.75.75 0 0 1 .75.75V13.5L8 11 4.5 13.5Z\"/>",
  "map-pin": "<path d=\"M8 14s4.5-4 4.5-7.5a4.5 4.5 0 0 0-9 0C3.5 10 8 14 8 14Z\"/><circle cx=\"8\" cy=\"6.5\" r=\"1.6\"/>",
  "briefcase": "<rect x=\"2\" y=\"5\" width=\"12\" height=\"8.5\" rx=\"1.75\"/><path d=\"M5.75 5V3.75A1.25 1.25 0 0 1 7 2.5h2a1.25 1.25 0 0 1 1.25 1.25V5M2 8.75h12\"/>",
  "building": "<rect x=\"3.25\" y=\"2.25\" width=\"9.5\" height=\"11.5\" rx=\"1.25\"/><path d=\"M6 5.25h1M9 5.25h1M6 8h1M9 8h1M7 13.75v-2.5h2v2.5\"/>",
  "globe": "<circle cx=\"8\" cy=\"8\" r=\"5.75\"/><ellipse cx=\"8\" cy=\"8\" rx=\"2.5\" ry=\"5.75\"/><path d=\"M2.25 8h11.5\"/>",
  "clock": "<circle cx=\"8\" cy=\"8\" r=\"5.75\"/><path d=\"M8 4.75V8l2.25 1.5\"/>",
  "calendar": "<rect x=\"2.25\" y=\"3.25\" width=\"11.5\" height=\"10.5\" rx=\"1.75\"/><path d=\"M2.25 6.75h11.5M5.25 1.75v3M10.75 1.75v3\"/>",
  "sliders": "<path d=\"M2.5 5h5.25M11.25 5h2.25M2.5 11h2.25M8.25 11h5.25\"/><circle cx=\"9.5\" cy=\"5\" r=\"1.75\"/><circle cx=\"6.5\" cy=\"11\" r=\"1.75\"/>",
  "sidebar": "<rect x=\"1.75\" y=\"2.75\" width=\"12.5\" height=\"10.5\" rx=\"2\"/><path d=\"M6.25 2.75v10.5M3.75 5.5h.75M3.75 7.5h.75\"/>",
  "external": "<path d=\"M9.25 2.75h4v4M13.25 2.75 7.5 8.5M11.75 9.5v2.75a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h2.75\"/>",
  "ellipsis": "<circle cx=\"3.75\" cy=\"8\" r=\".9\" fill=\"currentColor\" stroke=\"none\"/><circle cx=\"8\" cy=\"8\" r=\".9\" fill=\"currentColor\" stroke=\"none\"/><circle cx=\"12.25\" cy=\"8\" r=\".9\" fill=\"currentColor\" stroke=\"none\"/>",
  "bell": "<path d=\"M4.5 6.75a3.5 3.5 0 0 1 7 0v2.75l1.25 2H3.25l1.25-2Z\"/><path d=\"M6.6 13.25a1.6 1.6 0 0 0 2.8 0\"/>",
  "inbox": "<path d=\"M2.25 9 4 3.75a1 1 0 0 1 .95-.75h6.1a1 1 0 0 1 .95.75L13.75 9v3.25a1 1 0 0 1-1 1h-9.5a1 1 0 0 1-1-1Z\"/><path d=\"M2.25 9h3l.75 1.5h4L10.75 9h3\"/>",
  "person": "<circle cx=\"8\" cy=\"5.5\" r=\"2.75\"/><path d=\"M2.75 13.75c.6-2.6 2.6-4 5.25-4s4.65 1.4 5.25 4\"/>",
  "trash": "<path d=\"M2.75 4.25h10.5M6.25 4.25V3a.75.75 0 0 1 .75-.75h2a.75.75 0 0 1 .75.75v1.25M4.25 4.25l.6 8.6a1 1 0 0 0 1 .9h4.3a1 1 0 0 0 1-.9l.6-8.6\"/>",
  "info": "<circle cx=\"8\" cy=\"8\" r=\"5.75\"/><path d=\"M8 7.25v3.75\"/><circle cx=\"8\" cy=\"5\" r=\".8\" fill=\"currentColor\" stroke=\"none\"/>",
  "warning": "<path d=\"M7.13 2.75a1 1 0 0 1 1.74 0l5.15 9a1 1 0 0 1-.87 1.5H2.85a1 1 0 0 1-.87-1.5Z\"/><path d=\"M8 6.25V9\"/><circle cx=\"8\" cy=\"11\" r=\".8\" fill=\"currentColor\" stroke=\"none\"/>",
} as const;

export type IconName = keyof typeof ICONS;
