import React, {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { ThemeProvider as StyledThemeProvider } from 'styled-components'

/**
 * Three color themes built from one semantic palette each, so every legacy theme key the
 * app reads stays defined and consistent. See DESIGN.md for the roles and rules.
 *
 *  - light:  a cool grey page, white panels, one blue accent
 *  - dark:   a near-black navy page, panels one step lighter, the same accent
 *  - kleros: the production Kleros dApp palette (deep purple surfaces)
 *
 * "system" follows the OS between light and dark.
 */
export type ThemeMode = 'system' | 'light' | 'dark' | 'kleros'
export type ThemeName = 'light' | 'dark' | 'kleros'

export const THEME_STORAGE_KEY = 'kleros-curate-theme'

/**
 * The typeface switch (Urbanist + Geist, Geist, IBM Plex) is gone: the app
 * always sets Urbanist for display and Geist for text. A preference stored by
 * the old switch is removed once, so it can never restyle the page.
 */
const LEGACY_TYPEFACE_STORAGE_KEY = 'curatevision-typeface'
const forgetLegacyTypeface = () => {
  try {
    localStorage.removeItem(LEGACY_TYPEFACE_STORAGE_KEY)
  } catch {
    // Storage can be blocked; nothing reads the key any more.
  }
  if (typeof document !== 'undefined')
    document.body.removeAttribute('data-type')
}

interface Palette {
  name: ThemeName
  background: string
  surface: string
  raised: string
  text: string
  textMuted: string
  textFaint: string
  border: string
  borderStrong: string
  primary: string
  /** Button fill: may be deeper than `primary` so white text clears 4.5:1. */
  primaryFill: string
  /** Button fill on hover: keeps its on-primary label at 4.5:1 or more. */
  primaryFillHover: string
  /** Link and text hover. */
  primaryHover: string
  onPrimary: string
  primarySoft: string
  indigo: string
  indigoSoft: string
  success: string
  successSoft: string
  warning: string
  warningSoft: string
  danger: string
  dangerSoft: string
  /**
   * The card's resting shadow (--shadow-card). It must be one valid
   * <shadow>: it ends comma-separated box-shadow lists (a panel's top
   * highlight, a chosen card's ring), so a theme with no card shadow uses
   * the no-op `0 0 #0000`. `none` is not a shadow in a list and would void
   * the whole declaration, dropping every layer before it as well.
   */
  shadow: string
  shadowHover: string
  overlayShadow: string
  /** Quiet fill of a chip or a tile, its hairline and its top highlight. */
  glass: string
  glassBorder: string
  glassHighlight: string
  /** The page behind every panel. */
  stage: string
  /**
   * Categorical data colours (rings, legends): four distinct hues in a fixed
   * order, none of them a status colour, each 3:1 or more on the surface.
   */
  viz: [string, string, string, string]
  /**
   * The drawn marks (the Kleros Verified seal, the curators' medals, a list's
   * generated avatar): the gem's face, top and bottom, the ink cut into it
   * and the three hues that tint its facets. For marks only, never controls.
   */
  markTop: string
  markBottom: string
  markInk: string
  markHues: [string, string, string]
  /**
   * The light (DESIGN.md, Light): the three hues of a lit edge, the main
   * action's fill (top, bottom), the glass of Connect (top, bottom, label),
   * the glow that pools under both, and the bright head of the light that
   * travels an edge.
   */
  edge: [string, string, string]
  ctaTop: string
  ctaBottom: string
  glassTop: string
  glassBottom: string
  glassInk: string
  glow: string
  /** Recessed track (segmented controls, switches) and its hairline. */
  recess: string
  recessShadow: string
  /** The raised thumb that sits in a recessed track. */
  thumb: string
  thumbShadow: string
  /** A switch's thumb while off. */
  beadOff: string
  /** Popover fill (dropdowns, select menus) and its row hover. */
  popover: string
  hoverFill: string
}

const light: Palette = {
  name: 'light',
  background: '#fafbfe',
  surface: '#ffffff',
  raised: '#f0f3f9',
  text: '#0c1322',
  textMuted: '#4b576b',
  textFaint: '#5f6a7e',
  border: 'rgba(16, 24, 40, 0.09)',
  borderStrong: 'rgba(16, 24, 40, 0.18)',
  primary: '#255ceb',
  primaryFill: '#2a63f0',
  primaryFillHover: '#1f52d6',
  primaryHover: '#1c48bf',
  onPrimary: '#ffffff',
  primarySoft: 'rgba(42, 99, 240, 0.09)',
  indigo: '#5b61d6',
  indigoSoft: 'rgba(91, 97, 214, 0.1)',
  success: '#127d47',
  successSoft: 'rgba(20, 138, 78, 0.1)',
  warning: '#9a5b00',
  warningSoft: 'rgba(154, 91, 0, 0.1)',
  danger: '#c92a2a',
  dangerSoft: 'rgba(201, 42, 42, 0.1)',
  shadow: '0 1px 2px rgba(16, 24, 40, 0.04)',
  shadowHover:
    '0 1px 2px rgba(16, 24, 40, 0.06), 0 8px 24px rgba(16, 24, 40, 0.07)',
  overlayShadow: '0 20px 60px rgba(16, 24, 40, 0.16)',
  glass: '#ffffff',
  glassBorder: 'rgba(16, 24, 40, 0.1)',
  glassHighlight: 'rgba(255, 255, 255, 1)',
  stage: '#f4f6fb',
  viz: ['#2a63f0', '#0a87ad', '#7b4fd6', '#c43c84'],
  markTop: '#ffffff',
  markBottom: '#dde7ff',
  markInk: '#0d1838',
  markHues: ['#2a63f0', '#00a0dc', '#8a4dff'],
  edge: ['#2a63f0', '#00a0dc', '#8a4dff'],
  ctaTop: '#3069f5',
  ctaBottom: '#1f52d6',
  glassTop: '#ffffff',
  glassBottom: '#dde7ff',
  glassInk: '#0d1838',
  glow: 'rgba(42, 99, 240, 0.45)',
  recess: 'rgba(16, 24, 40, 0.05)',
  recessShadow: 'inset 0 0 0 1px rgba(16, 24, 40, 0.04)',
  thumb: '#ffffff',
  thumbShadow:
    '0 0 0 1px rgba(16, 24, 40, 0.08), 0 1px 2px rgba(16, 24, 40, 0.12)',
  beadOff: '#ffffff',
  popover: '#ffffff',
  hoverFill: 'rgba(16, 24, 40, 0.05)',
}

const dark: Palette = {
  name: 'dark',
  background: '#080c15',
  surface: '#0c111c',
  raised: 'rgba(255, 255, 255, 0.05)',
  text: '#f2f5fb',
  textMuted: '#a7b0c4',
  textFaint: '#8a94aa',
  border: 'rgba(255, 255, 255, 0.08)',
  borderStrong: 'rgba(255, 255, 255, 0.17)',
  primary: '#4f86ff',
  primaryFill: '#2b63fb',
  primaryFillHover: '#1f55ec',
  primaryHover: '#85adff',
  onPrimary: '#ffffff',
  primarySoft: 'rgba(79, 134, 255, 0.15)',
  indigo: '#8b93ff',
  indigoSoft: 'rgba(139, 147, 255, 0.14)',
  success: '#3ecf8e',
  successSoft: 'rgba(62, 207, 142, 0.13)',
  warning: '#eeb04f',
  warningSoft: 'rgba(238, 176, 79, 0.13)',
  danger: '#ff7480',
  dangerSoft: 'rgba(255, 116, 128, 0.13)',
  shadow: '0 0 #0000',
  shadowHover: '0 10px 30px rgba(0, 0, 0, 0.3)',
  overlayShadow: '0 24px 70px rgba(0, 0, 0, 0.55)',
  glass: 'rgba(255, 255, 255, 0.03)',
  glassBorder: 'rgba(255, 255, 255, 0.08)',
  glassHighlight: 'rgba(255, 255, 255, 0.03)',
  stage: '#02040b',
  viz: ['#3d7bff', '#1aa3c4', '#a274ff', '#d9558f'],
  markTop: '#15264f',
  markBottom: '#0a1226',
  markInk: '#f4f6fb',
  markHues: ['#7aa7ff', '#45d4ff', '#9b7bff'],
  edge: ['#7aa7ff', '#45d4ff', '#9b7bff'],
  ctaTop: '#2c66ff',
  ctaBottom: '#1a43c8',
  glassTop: '#15264f',
  glassBottom: '#0a1226',
  glassInk: '#f4f6fb',
  glow: 'rgba(61, 123, 255, 0.55)',
  recess: 'rgba(255, 255, 255, 0.045)',
  recessShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.045)',
  thumb: 'rgba(255, 255, 255, 0.11)',
  thumbShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.08)',
  beadOff: '#a7b0c4',
  popover: '#141b29',
  hoverFill: 'rgba(255, 255, 255, 0.06)',
}

// Values from @kleros/ui-components-library theme.css (dark set), see DESIGN.md.
const kleros: Palette = {
  name: 'kleros',
  background: '#10022a',
  surface: '#1a073d',
  raised: 'rgba(255, 255, 255, 0.05)',
  text: '#eaf4ff',
  textMuted: '#b9c6e0',
  textFaint: '#9c95c8',
  border: 'rgba(255, 255, 255, 0.1)',
  borderStrong: 'rgba(255, 255, 255, 0.2)',
  primary: '#6cc5ff',
  primaryFill: '#6cc5ff',
  primaryFillHover: '#a5dbff',
  primaryHover: '#a5dbff',
  onPrimary: '#14002f',
  primarySoft: 'rgba(108, 197, 255, 0.16)',
  indigo: '#b45fff',
  indigoSoft: 'rgba(180, 95, 255, 0.16)',
  success: '#65dc7f',
  successSoft: 'rgba(101, 220, 127, 0.14)',
  warning: '#ffc46b',
  warningSoft: 'rgba(255, 196, 107, 0.14)',
  danger: '#ff5a78',
  dangerSoft: 'rgba(255, 90, 120, 0.14)',
  shadow: '0 0 #0000',
  shadowHover: '0 12px 40px rgba(0, 0, 0, 0.4)',
  overlayShadow: '0 24px 80px rgba(0, 0, 0, 0.6)',
  glass: 'rgba(255, 255, 255, 0.035)',
  glassBorder: 'rgba(255, 255, 255, 0.1)',
  glassHighlight: 'rgba(255, 255, 255, 0.04)',
  stage: '#0d0121',
  viz: ['#3d7bff', '#1aa3c4', '#a274ff', '#d9558f'],
  markTop: '#2c1266',
  markBottom: '#150437',
  markInk: '#eaf4ff',
  markHues: ['#c084ff', '#27cdfe', '#6cc5ff'],
  edge: ['#c084ff', '#27cdfe', '#6cc5ff'],
  ctaTop: '#8fd5ff',
  ctaBottom: '#5ab4f2',
  glassTop: '#2c1266',
  glassBottom: '#150437',
  glassInk: '#eaf4ff',
  glow: 'rgba(180, 95, 255, 0.5)',
  recess: 'rgba(255, 255, 255, 0.05)',
  recessShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.05)',
  thumb: 'rgba(255, 255, 255, 0.13)',
  thumbShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.1)',
  beadOff: '#b3acd6',
  popover: '#220c4b',
  hoverFill: 'rgba(255, 255, 255, 0.08)',
}

/** Expands a palette into the full set of keys the app's styled components read. */
const buildTheme = (p: Palette) => ({
  name: p.name,
  componentBackground: p.surface,
  elevatedBackground: p.raised,
  textPrimary: p.text,
  textSecondary: p.textMuted,
  textTertiary: p.textFaint,
  textOnPrimary: p.onPrimary,
  primaryColor: p.primary,
  primaryColorHover: p.primaryHover,
  secondaryColor: p.indigo,
  borderColor: p.border,
  shadowColor:
    p.name === 'light' ? 'rgba(16, 24, 40, 0.08)' : 'rgba(0, 0, 0, 0.5)',
  successColor: p.success,
  errorColor: p.danger,
  warningColor: p.warning,
  linkColor: p.primary,
  primaryFill: p.primaryFill,
  primaryFillHover: p.primaryFillHover,
  focusShadowColor: p.primarySoft,
  cardShadow: p.shadow,
  dropdownHoverBg: p.raised,
  modalShadow: p.overlayShadow,
  skeletonHighlight: p.surface,
  seerBorderColor: p.border,
  seerLinkColor: p.primary,
  seerTextPrimary: p.text,
  seerTextSecondary: p.textMuted,
  seerBackgroundAlt: p.raised,
  seerShadow: p.shadow,
  curateBg: p.background,
  curateBorderStrong: p.borderStrong,
  curateLiveSoft: p.primarySoft,
  curateVioletSoft: p.indigoSoft,
  curateSuccessSoft: p.successSoft,
  curateWarningSoft: p.warningSoft,
  curateDangerSoft: p.dangerSoft,
  curateShadowHover: p.shadowHover,
  glass: p.glass,
  glassBorder: p.glassBorder,
  glassHighlight: p.glassHighlight,
  stage: p.stage,
  viz: p.viz,
  markTop: p.markTop,
  markBottom: p.markBottom,
  markInk: p.markInk,
  markHues: p.markHues,
  edge: p.edge,
  ctaTop: p.ctaTop,
  ctaBottom: p.ctaBottom,
  glassTop: p.glassTop,
  glassBottom: p.glassBottom,
  glassInk: p.glassInk,
  glow: p.glow,
  recess: p.recess,
  recessShadow: p.recessShadow,
  thumb: p.thumb,
  thumbShadow: p.thumbShadow,
  beadOff: p.beadOff,
  popover: p.popover,
  hoverFill: p.hoverFill,
})

export const lightTheme = buildTheme(light)
export const darkTheme = buildTheme(dark)
export const klerosTheme = buildTheme(kleros)

export type Theme = typeof lightTheme

const THEMES: Record<ThemeName, Theme> = {
  light: lightTheme,
  dark: darkTheme,
  kleros: klerosTheme,
}

// Only System needs a hint: the others are named by their label and icon.
export const THEME_MODES: { value: ThemeMode; label: string; hint?: string }[] =
  [
    { value: 'system', label: 'System', hint: 'Matches your device' },
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
    { value: 'kleros', label: 'Kleros' },
  ]

const isThemeMode = (value: unknown): value is ThemeMode =>
  value === 'system' ||
  value === 'light' ||
  value === 'dark' ||
  value === 'kleros'

const systemPrefersDark = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-color-scheme: dark)').matches

const resolveMode = (mode: ThemeMode, prefersDark: boolean): ThemeName =>
  mode === 'system' ? (prefersDark ? 'dark' : 'light') : mode

/**
 * Default mode for visitors who never picked one: follow the operating system
 * (DESIGN.md). Must match DEFAULT_MODE in index.html, which applies the saved
 * mode before React mounts.
 */
export const DEFAULT_THEME_MODE: ThemeMode = 'system'

/** ?cv-theme=light|dark|kleros previews a theme for one visit without saving it. */
const forcedMode = (): ThemeMode | null => {
  if (typeof window === 'undefined') return null
  const value = new URLSearchParams(window.location.search).get('cv-theme')
  return value === 'light' || value === 'dark' || value === 'kleros'
    ? value
    : null
}

const readSavedMode = (): ThemeMode => {
  const forced = forcedMode()
  if (forced) return forced
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY)
    if (isThemeMode(saved)) return saved
  } catch {
    // Storage can be blocked; fall through to the default.
  }
  return DEFAULT_THEME_MODE
}

interface ThemeContextValue {
  /** True for dark and kleros; kept for components written against the old toggle. */
  isDarkMode: boolean
  /** Switches between light and dark; kept for the old toggle button. */
  toggleTheme: () => void
  theme: Theme
  mode: ThemeMode
  setMode: (mode: ThemeMode) => void
  resolved: ThemeName
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined)

const ThemeProvider = ({ children }: { children: React.ReactNode }) => {
  const [mode, setModeState] = useState<ThemeMode>(readSavedMode)
  const [prefersDark, setPrefersDark] = useState<boolean>(systemPrefersDark)

  useEffect(forgetLegacyTypeface, [])

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (event: MediaQueryListEvent) =>
      setPrefersDark(event.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  const resolved = resolveMode(mode, prefersDark)
  const theme = THEMES[resolved]
  const isDarkMode = resolved !== 'light'

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next)
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next)
    } catch {
      // Storage can be blocked; the choice then lasts for the session.
    }
  }, [])

  const toggleTheme = useCallback(() => {
    setMode(resolved === 'light' ? 'dark' : 'light')
  }, [resolved, setMode])

  useEffect(() => {
    document.body.setAttribute('data-theme', resolved)
    document.body.style.backgroundColor = theme.stage
    document.body.style.colorScheme = isDarkMode ? 'dark' : 'light'
    // The page's own scrollbar belongs to the root element: it takes the
    // scheme from <html>, not from <body>.
    document.documentElement.style.colorScheme = isDarkMode ? 'dark' : 'light'
    // Mobile browsers tint their bars with this: keep it the page's colour.
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme.stage)
    // Shared @kleros/ui-components-library components (e.g. FileViewer) read
    // their CSS variables from `:root.dark`, so keep that class in sync.
    document.documentElement.classList.toggle('dark', isDarkMode)
  }, [resolved, isDarkMode, theme.stage])

  const value = useMemo(
    () => ({
      isDarkMode,
      toggleTheme,
      theme,
      mode,
      setMode,
      resolved,
    }),
    [isDarkMode, toggleTheme, theme, mode, setMode, resolved],
  )

  return (
    <ThemeContext.Provider value={value}>
      <StyledThemeProvider theme={theme}>{children}</StyledThemeProvider>
    </ThemeContext.Provider>
  )
}

export { ThemeContext, ThemeProvider }
