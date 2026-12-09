/** Texflare brand theme for the Scalar API reference (indigo accent on neutral surfaces). */
export const TEXFLARE_SCALAR_CSS = `
.light-mode {
  --scalar-color-1: #18181b;
  --scalar-color-2: #52525b;
  --scalar-color-3: #71717a;
  --scalar-color-accent: #4f46e5;
  --scalar-background-1: #ffffff;
  --scalar-background-2: #f5f5f8;
  --scalar-background-3: #e8e8f0;
  --scalar-background-accent: #4f46e514;
  --scalar-border-color: rgba(24, 24, 27, 0.1);
  --scalar-button-1: #4f46e5;
  --scalar-button-1-color: #ffffff;
  --scalar-button-1-hover: #4338ca;
  --scalar-color-green: #059669;
  --scalar-color-red: #e11d48;
  --scalar-color-yellow: #d97706;
  --scalar-color-blue: #2563eb;
  --scalar-color-orange: #ea580c;
  --scalar-color-purple: #7c3aed;
}
.dark-mode {
  --scalar-color-1: #f4f4f8;
  --scalar-color-2: #a1a1b5;
  --scalar-color-3: #71718a;
  --scalar-color-accent: #818cf8;
  --scalar-background-1: #0d0d17;
  --scalar-background-2: #15152a;
  --scalar-background-3: #1f1f3a;
  --scalar-background-accent: #818cf81f;
  --scalar-border-color: rgba(255, 255, 255, 0.09);
  --scalar-button-1: #818cf8;
  --scalar-button-1-color: #0d0d17;
  --scalar-button-1-hover: #a5b4fc;
  --scalar-color-green: #34d399;
  --scalar-color-red: #fb7185;
  --scalar-color-yellow: #fbbf24;
  --scalar-color-blue: #60a5fa;
  --scalar-color-orange: #fb923c;
  --scalar-color-purple: #a78bfa;
}
.light-mode .t-doc__sidebar,
.dark-mode .t-doc__sidebar {
  --scalar-sidebar-background-1: var(--scalar-background-1);
  --scalar-sidebar-item-hover-background: var(--scalar-background-2);
  --scalar-sidebar-item-active-background: var(--scalar-background-accent);
  --scalar-sidebar-border-color: var(--scalar-border-color);
  --scalar-sidebar-color-1: var(--scalar-color-1);
  --scalar-sidebar-color-2: var(--scalar-color-2);
  --scalar-sidebar-color-active: var(--scalar-color-accent);
  --scalar-sidebar-search-background: var(--scalar-background-2);
  --scalar-sidebar-search-border-color: var(--scalar-border-color);
  --scalar-sidebar-search-color: var(--scalar-color-3);
}
:root {
  --scalar-font: Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif;
  --scalar-radius: 8px;
  --scalar-radius-lg: 12px;
}
`;

/** Inline SVG favicon (allowed by the CSP `img-src data:`). */
export const TEXFLARE_FAVICON =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%234f46e5'/%3E%3Cpath d='M9 10h14v3.5h-5.2V23h-3.6v-9.5H9z' fill='white'/%3E%3C/svg%3E";
