import { createGlobalStyle } from 'styled-components'
import { BREAKPOINT_LANDSCAPE } from 'styles/small-screen-style'

const GlobalStyle = createGlobalStyle`
  *, *::before, *::after {
    box-sizing: border-box;
  }

  /* Whatever the browser scrolls into view (a focused control, a #link)
     clears the sticky app bar: 64px (--app-bar-height, set on body so not
     readable here) plus a little air. Scroll margins add to it. The page's
     own scrollbar is the root element's: it takes its colours from here,
     and the tokens are set on body, so the theme's value is written out. */
  html {
    scroll-padding-top: 72px;
    scrollbar-color: ${({ theme }) => theme.curateBorderStrong} transparent;
  }

  button, input, select, textarea {
    font-family: inherit;
    font-size: inherit;
  }

  body {
    margin: 0;
    font-family: var(--font-sans);
    font-size: 14px;
    line-height: 20px;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
    transition: background-color 0.2s ease, color 0.2s ease;

    /* Type: Urbanist for display, Geist for text and every animated figure,
       Geist Mono for addresses and hashes only (DESIGN.md, Typography). */
    --font-sans: "Geist", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
    --font-mono: "Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    --font-display: "Urbanist", "Geist", -apple-system, BlinkMacSystemFont, sans-serif;
    /* Numbers that animate or align must use a face with tabular figures. */
    --font-figure: "Geist", -apple-system, BlinkMacSystemFont, sans-serif;
    --font-serif: var(--font-display);
    --fs-hero: clamp(44px, 5.2vw + 12px, 84px);
    --lh-hero: 0.98;
    --fs-display: clamp(32px, 2.6vw + 16px, 48px);
    --lh-display: 1.04;
    --fs-heading: 22px;
    --lh-heading: 28px;
    --fs-subheading: 16px;
    --lh-subheading: 22px;
    --fs-body-lg: 15px;
    --lh-body-lg: 22px;
    --fs-body: 14px;
    --lh-body: 20px;
    --fs-small: 13px;
    --lh-small: 18px;
    --fs-data: 13px;
    --lh-data: 18px;
    --fs-label: 12px;
    --lh-label: 16px;
    --fs-micro: 10px;
    --fs-meta: 12px;
    --lh-meta: 16px;
    --fs-title-sm: 20px;
    --lh-title-sm: 26px;
    --fs-title-md: 24px;
    --lh-title-md: 30px;
    --fs-title-lg: 26px;
    --lh-title-lg: 32px;
    --fs-figure: clamp(28px, 1.6vw + 18px, 40px);
    --lh-figure: 1.05;
    --font-label: var(--font-sans);
    --tracking-tight: -0.03em;
    --tracking-display: -0.045em;

    /* Shape and space */
    --radius-xs: 6px;
    --radius-sm: 8px;
    --radius-control: 10px;
    --radius: 12px;
    --radius-well: 14px;
    --radius-lg: 18px;
    --radius-xl: 24px;
    --radius-pill: 999px;
    --horizontal-padding: min(4.6875vw, 56px);
    /* With the frame gone the page runs edge to edge; this keeps the
       content as wide as it was inside the frame at 1440. */
    --page-max-width: 1344px;
    --app-bar-height: 64px;
    --motion: 180ms cubic-bezier(0.2, 0.8, 0.2, 1);
    --ease-out: cubic-bezier(0.16, 1, 0.3, 1);
    --ease-in-out: cubic-bezier(0.65, 0, 0.35, 1);
    --ease-spring: cubic-bezier(0.34, 1.3, 0.64, 1);
    --ease-exit: cubic-bezier(0.4, 0, 1, 1);
    --dur-press: 90ms;
    --dur-hover: 180ms;
    --dur-control: 320ms;
    --dur-panel: 480ms;
    --dur-figure: 900ms;
    --dur-draw: 1400ms;
    --stagger: 70ms;
    --stagger-row: 24ms;

    /* Semantic color roles (from the theme) */
    --color-bg: ${({ theme }) => theme.curateBg};
    --color-surface: ${({ theme }) => theme.componentBackground};
    --color-raised: ${({ theme }) => theme.elevatedBackground};
    --color-text: ${({ theme }) => theme.textPrimary};
    --color-muted: ${({ theme }) => theme.textSecondary};
    --color-faint: ${({ theme }) => theme.textTertiary};
    --color-border: ${({ theme }) => theme.borderColor};
    --color-border-strong: ${({ theme }) => theme.curateBorderStrong};
    --color-primary: ${({ theme }) => theme.primaryColor};
    --color-primary-hover: ${({ theme }) => theme.primaryColorHover};
    --color-primary-fill: ${({ theme }) => theme.primaryFill};
    --color-primary-fill-hover: ${({ theme }) => theme.primaryFillHover};
    --color-on-primary: ${({ theme }) => theme.textOnPrimary};
    --color-primary-soft: ${({ theme }) => theme.curateLiveSoft};
    /* Primary text on a primary-soft fill or a featured tint (4.5:1+ in every theme). */
    --color-primary-on-soft: color-mix(
      in srgb,
      var(--color-primary) 70%,
      var(--color-text)
    );
    --color-indigo: ${({ theme }) => theme.secondaryColor};
    --color-indigo-soft: ${({ theme }) => theme.curateVioletSoft};
    --color-success: ${({ theme }) => theme.successColor};
    --color-success-soft: ${({ theme }) => theme.curateSuccessSoft};
    --color-warning: ${({ theme }) => theme.warningColor};
    --color-warning-soft: ${({ theme }) => theme.curateWarningSoft};
    --color-danger: ${({ theme }) => theme.errorColor};
    --color-danger-soft: ${({ theme }) => theme.curateDangerSoft};
    --shadow-card: ${({ theme }) => theme.cardShadow};
    --shadow-card-hover: ${({ theme }) => theme.curateShadowHover};
    --shadow-overlay: ${({ theme }) => theme.modalShadow};
    --glass: ${({ theme }) => theme.glass};
    --stage: ${({ theme }) => theme.stage};
    /* Categorical data colours, in fixed order (rings and their legends). */
    --viz-1: ${({ theme }) => theme.viz[0]};
    --viz-2: ${({ theme }) => theme.viz[1]};
    --viz-3: ${({ theme }) => theme.viz[2]};
    --viz-4: ${({ theme }) => theme.viz[3]};
    --glass-border: ${({ theme }) => theme.glassBorder};
    --glass-highlight: ${({ theme }) => theme.glassHighlight};

    /* The drawn marks: the Kleros Verified seal, the curators' medals and a
       list's generated avatar (DESIGN.md, Marks). Never a control's colour. */
    --mark-top: ${({ theme }) => theme.markTop};
    --mark-bottom: ${({ theme }) => theme.markBottom};
    --mark-ink: ${({ theme }) => theme.markInk};
    --mark-1: ${({ theme }) => theme.markHues[0]};
    --mark-2: ${({ theme }) => theme.markHues[1]};
    --mark-3: ${({ theme }) => theme.markHues[2]};

    /* The light (DESIGN.md, Light). */
    --edge-1: ${({ theme }) => theme.edge[0]};
    --edge-2: ${({ theme }) => theme.edge[1]};
    --edge-3: ${({ theme }) => theme.edge[2]};
    --cta-top: ${({ theme }) => theme.ctaTop};
    --cta-bottom: ${({ theme }) => theme.ctaBottom};
    --glass-top: ${({ theme }) => theme.glassTop};
    --glass-bottom: ${({ theme }) => theme.glassBottom};
    --glass-ink: ${({ theme }) => theme.glassInk};
    --glow: ${({ theme }) => theme.glow};

    /* Controls (DESIGN.md, Surfaces and controls): recessed tracks with a
       raised thumb, solid popovers. */
    --recess: ${({ theme }) => theme.recess};
    --recess-shadow: ${({ theme }) => theme.recessShadow};
    --thumb: ${({ theme }) => theme.thumb};
    --thumb-shadow: ${({ theme }) => theme.thumbShadow};
    --bead-off: ${({ theme }) => theme.beadOff};
    --popover: ${({ theme }) => theme.popover};
    --hover-fill: ${({ theme }) => theme.hoverFill};
    /* Status roles: one meaning each (DESIGN.md, Colors) */
    --status-registered: var(--color-success);
    --status-registered-soft: var(--color-success-soft);
    --status-window: var(--color-primary);
    --status-window-soft: var(--color-primary-soft);
    --status-contested: var(--color-warning);
    --status-contested-soft: var(--color-warning-soft);
    --status-off: var(--color-danger);
    --status-off-soft: var(--color-danger-soft);
    --status-neutral: var(--color-faint);
    --status-neutral-soft: var(--color-raised);

    /* @kleros/ui-components-library variables, mapped onto the active theme */
    --klerosUIComponentsWhiteBackground: var(--color-surface);
    --klerosUIComponentsLightBackground: var(--color-bg);
    --klerosUIComponentsLightBlue: var(--color-bg);
    --klerosUIComponentsMediumBlue: var(--color-primary-soft);
    --klerosUIComponentsPrimaryBlue: var(--color-primary);
    --klerosUIComponentsSecondaryBlue: var(--color-primary-hover);
    --klerosUIComponentsPrimaryPurple: var(--color-indigo);
    --klerosUIComponentsSecondaryPurple: var(--color-indigo);
    --klerosUIComponentsMediumPurple: var(--color-indigo-soft);
    --klerosUIComponentsPrimaryText: var(--color-text);
    --klerosUIComponentsSecondaryText: var(--color-muted);
    --klerosUIComponentsStroke: var(--color-border);
    --klerosUIComponentsLightGrey: var(--color-raised);
    --klerosUIComponentsSuccess: var(--color-success);
    --klerosUIComponentsSuccessLight: var(--color-success-soft);
    --klerosUIComponentsError: var(--color-danger);
    --klerosUIComponentsErrorLight: var(--color-danger-soft);
    --klerosUIComponentsWarning: var(--color-warning);
    --klerosUIComponentsWarningLight: var(--color-warning-soft);
    --klerosUIComponentsBaseRadius: var(--radius-sm);
    --klerosUIComponentsTransitionSpeed: 150ms;

    color: var(--color-text);
    font-feature-settings: "ss01", "cv11";
    /* The page's colour. The light at its top is drawn in index.html, so
       that the first paint already has it. */
    background-color: var(--stage);

    @media (max-width: ${BREAKPOINT_LANDSCAPE}px) {
      --horizontal-padding: 16px;
    }

    /* react-toastify */
    --toastify-color-light: var(--color-surface);
    --toastify-text-color-light: var(--color-text);
    --toastify-color-dark: var(--color-raised);
    --toastify-text-color-dark: var(--color-text);
    --toastify-color-info: var(--color-primary);
    --toastify-color-success: var(--color-success);
    --toastify-color-warning: var(--color-warning);
    --toastify-color-error: var(--color-danger);
    --toastify-color-progress-light: var(--color-primary);
    --toastify-color-progress-dark: var(--color-primary);
    --toastify-font-family: var(--font-sans);
    --toastify-toast-bd-radius: var(--radius);
  }

  body::after {
    content: none;
  }

  #root {
    position: relative;
    z-index: 1;
  }

  .Toastify__toast-container--top-center {
    top: calc(var(--app-bar-height) + 8px);
  }

  body:not([data-theme="light"]) {
    background-color: ${({ theme }) => theme.stage} !important;
    color: ${({ theme }) => theme.textPrimary} !important;
  }

  body,
  #root {
    min-height: 100vh;
  }

  ::selection {
    color: var(--color-on-primary);
    background: var(--color-primary);
  }

  * {
    scrollbar-width: thin;
    scrollbar-color: var(--color-border-strong) transparent;
  }

  ::-webkit-scrollbar {
    width: 8px;
    height: 8px;
  }

  ::-webkit-scrollbar-track {
    background: transparent;
  }

  /* The fallback serves the page's own scrollbar (the root's, where the
     body's tokens are not defined) in browsers without scrollbar-color. */
  ::-webkit-scrollbar-thumb {
    border-radius: var(--radius-pill);
    background: var(--color-border-strong, ${({ theme }) =>
      theme.curateBorderStrong});
  }

  h1,
  h2,
  h3,
  h4 {
    letter-spacing: 0;
  }

  svg {
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  button {
    color: inherit;
  }

  button,
  [role="button"],
  a,
  input,
  textarea,
  select {
    -webkit-tap-highlight-color: transparent;
  }

  button:focus-visible,
  a:focus-visible,
  input:focus-visible,
  textarea:focus-visible,
  select:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }

  input,
  textarea,
  select {
    color: var(--color-text);
  }

  input::placeholder,
  textarea::placeholder {
    color: var(--color-faint);
  }

  /* iOS Safari zooms the page into any field under 16px when it takes focus,
     and leaves it zoomed. Only iOS matches this query, so the type scale
     everywhere else is untouched. */
  @supports (-webkit-touch-callout: none) {
    input,
    textarea,
    select {
      font-size: 16px !important;
    }
  }

  .Toastify__toast {
    border: 1px solid var(--color-border-strong) !important;
    border-radius: var(--radius) !important;
    background: var(--color-surface) !important;
    box-shadow: var(--shadow-overlay) !important;
  }

  input[type="text"],
  input[type="number"],
  input[type="search"],
  textarea {
    border-color: var(--color-border) !important;
    border-radius: var(--radius) !important;
    background: var(--color-surface) !important;
    color: var(--color-text) !important;
    box-shadow: none !important;
  }

  input[type="text"]:hover,
  input[type="number"]:hover,
  input[type="search"]:hover,
  textarea:hover {
    border-color: var(--color-primary) !important;
  }

  /* Global link styles */
  a {
    color: ${({ theme }) => theme.linkColor};
    transition: color var(--motion);
  }
  a:hover {
    color: ${({ theme }) => theme.primaryColorHover};
  }

  /*
   * Reduced motion: every animation and transition ends at once, and a loop
   * runs once (a 0.01ms loop would flicker for ever). The toast's timer bar
   * is left out: react-toastify closes a toast when that bar's animation
   * ends, so cutting it short removed every toast after a few frames.
   */
  @media (prefers-reduced-motion: reduce) {
    *:not(.Toastify__progress-bar),
    *::before,
    *::after {
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
    }
  }

  /*
   * A lit edge's angle, registered so that it can turn under the pointer.
   */
  @property --edge-angle {
    syntax: '<angle>';
    inherits: false;
    initial-value: 210deg;
  }
`

export default GlobalStyle
