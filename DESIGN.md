---
version: alpha
name: Kleros Curate
description: Design system for the Kleros Curate front end. v3 (24 Dec 2026) keeps v2's depth, type and drawings, and takes out what stood between a reader and the data.
colors:
  primary: '#4F86FF'
  primary-fill: '#2B63FB'
  primary-hover: '#85ADFF'
  primary-fill-hover: '#1F55EC'
  on-primary: '#FFFFFF'
  stage: '#04070E'
  background: '#080C15'
  surface: '#0C111C'
  surface-raised: 'rgba(255,255,255,0.05)'
  text: '#F2F5FB'
  text-muted: '#A7B0C4'
  text-faint: '#8A94AA'
  border: 'rgba(255,255,255,0.08)'
  border-strong: 'rgba(255,255,255,0.17)'
  popover: '#141B29'
  success: '#3ECF8E'
  warning: '#EEB04F'
  danger: '#FF7480'
typography:
  title:
    fontFamily: 'Urbanist'
    fontSize: 64px
    fontWeight: 500
    lineHeight: 66px
  display:
    fontFamily: 'Urbanist'
    fontSize: 48px
    fontWeight: 500
    lineHeight: 50px
  heading:
    fontFamily: 'Urbanist'
    fontSize: 22px
    fontWeight: 500
    lineHeight: 28px
  figure:
    fontFamily: 'Geist'
    fontSize: 40px
    fontWeight: 500
    lineHeight: 42px
  body:
    fontFamily: 'Geist'
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
  label:
    fontFamily: 'Geist'
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
  data:
    fontFamily: 'Geist'
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
rounded:
  sm: 8px
  button: 10px
  md: 12px
  well: 14px
  lg: 18px
  pill: 999px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  2xl: 32px
  3xl: 48px
  4xl: 80px
components:
  button-primary:
    backgroundColor: '{colors.primary-fill}'
    textColor: '{colors.on-primary}'
    rounded: '{rounded.pill}'
    typography: '{typography.body}'
    height: 44px
  button-secondary:
    backgroundColor: 'transparent'
    borderColor: '{colors.border-strong}'
    textColor: '{colors.text}'
    rounded: '{rounded.pill}'
    typography: '{typography.body}'
    height: 44px
  select-menu:
    backgroundColor: '{colors.popover}'
    rounded: '{rounded.well}'
    typography: '{typography.data}'
  panel:
    backgroundColor: '{colors.surface}'
    rounded: '{rounded.lg}'
    padding: 24px
---

# Overview

Kleros Curate keeps on-chain lists that anyone can add to with a deposit, anyone can challenge
during a challenge period, and Kleros jurors settle when there is a dispute.

People come here for the data: what an entry says, whether it is right, how long is left to
challenge it and what that would win. v3 is built around that. It keeps what v2 did well (the
near-black stage under a drifting light, the lit edges, large Urbanist titles, the money beside the
headline, the drawings that explain a deposit) and removes what stood in the way: light on things
that say nothing, gauges, tracked capitals, pills around plain facts.

## Who it is for, measured

Read from the indexer for the year to 24 Dec 2026 (12,050 requests on Gnosis). The order of the pages
follows from these numbers; measure again before changing it.

- **A list is worth what reads it.** Explorers and wallets show three of the lists; about six of 183 had
  a request in the year. So a list, the home page and the landing page say who reads them
  (`config/list-readers.ts`). Each reader has a public source, linked from its name: the reader's own
  pages where they say it, else the Kleros documentation. None is added from memory.
- **Few people submit.** 37 addresses in the year, 11 in the last 30 days, five of them behind 96% of the
  requests. So the first button is "Submit an entry", it asks what somebody wants to list rather than
  which registry, and a list says what its curators were paid last month.
- **What gets challenged is new.** Half of all challenges come within 3.3 hours of the request and 78%
  within a day, of an 84 hour period. So open requests are ordered newest first everywhere. Closing
  soonest, the old order, led with what everybody had already looked at; it stays as a choice.
- **New submitters err four times as often**: 4.2% of their requests are lost in court, against 1.1% for
  those with 20 requests or more. So Review marks them.
- **The lists that are read are about addresses.** All three name contracts. So the address page answers
  what the lists say about an address before it says what the address did.

Principles, in order:

1. **True data, labelled.** Every figure comes from the indexers or the chain, and every drawing says
   what it measures and over what period. A figure that is not whole is left out or marked as a
   lower bound, never shown low. Figures on one page describe the same scope.
2. **The entry first.** A row opens with the entry's own name and logo, then what it is about, then
   its list. An address somebody has to verify is shown whole.
3. **Money and time are legible.** Deposits show total and breakdown before anything is signed;
   deadlines read both ways (relative, absolute UTC on hover). An amount someone is about to sign
   for is exact: every digit, trailing zeros trimmed (3000 gwei reads 0.000003 xDAI, never 0).
4. **Few words.** One sentence under a title at most; explainers open on request.
5. **Alive, and calm.** Light and motion say what is live and where to look (see Light), and nothing
   else moves. Motion that explains a change (a sliding tab, a figure that updates) is over in a
   third of a second; a drawing that draws itself in does it once. What replaces a skeleton is there
   at once. Reduced motion turns it all off.
6. **Equal choices look equal.** Nothing is pre-highlighted among options of equal standing; every
   control says what it does.

Five rules hold on every page, and make the pages look like one product:

1. **Sentence case everywhere.** The one word in capitals is the name beside the logo.
2. **An outline or a pill means you can press it.** A fact is plain text beside its mark.
3. **One separator**, " · ", with equal space on both sides. A wrapped line never starts with it.
4. **Real logos.** Networks are round (`components/network-logo.tsx`), lists and entries square. While
   one loads its tile is empty; the generic gem is only for a list that has no logo, or whose logo
   has not come after 1.2 seconds.
5. **One order for a fact line**: network, address, list. In a table with a column of its own for the
   address, the network's logo stands before it.

Three themes: **Dark** (the default on a dark system), **Light** and **Kleros** (the production Kleros
purple). **System** follows the OS between Light and Dark. `?cv-theme=light|dark|kleros` previews a
theme without saving it. In the theme menu the Kleros theme is marked by a wireframe icosahedron
(`IcosahedronIcon` in `components/layout/theme-menu.tsx`); only System carries a hint ("Matches your
device"), as the others are named by their label and icon (`THEME_MODES` in
`contexts/theme-context.tsx`).

# Stage and app bar

- **Full bleed.** The page is the stage colour edge to edge: no frame, no side borders. Nothing on a
  page paints a background or a grid of its own.
- **The sky.** Two pools and a slanted band of light in the theme's own hues (`#sky`) lie behind the
  top of the page and are gone before the content gets dense. They are drawn in the `<style>` of
  `index.html`, so the first paint already has them, and repeated in `public/landing/landing.css`:
  change both together. They drift a hand's width in 40 to 56 seconds, by `transform` alone. On the
  dark themes a fine black grain, faded out at its foot, keeps the fall of the light from showing as
  bands. `text-faint` keeps 4.5:1 on the brightest point, at four moments of the drift, in all three
  themes and on a phone, where the light is dimmed (measured).
- **App bar.** Full-width and sticky. Transparent at rest; once the page scrolls it takes a
  translucent stage fill with a backdrop blur and a hairline. Content keeps `--page-max-width`
  (1344px) and `--horizontal-padding` (min(4.69vw, 56px); 16px on phones).
- **The name beside the logo.** The mark is the brand and is drawn as it is. "CURATE" beside it is
  drawn too (`assets/images/curate-wordmark.svg`): Curate's own capitals, spaced like the KLEROS
  wordmark's, a third of the mark's height, on its middle, 12px from it. It is never typed in the
  text face, which turns the name into one more menu word. The landing page draws the same.
- **Four sections**: Dashboard, Review, Browse, Launch. `aria-current="page"` marks where the reader is.
  38px magnifier stands in the bar beside the logo, so search stays one tap away. One dialog and
  one shortcut serve both; closed after the bar crossed 900px, the dialog gives focus to the
  magnifier shown then. Under the field, in this order: lists whose
  name holds the term (matched in the browser from the dashboard load, the busiest first); entries
  on every list, grouped by list with the list's network chip; last, under "Address", the
  page of a pasted address, which says what the lists say about it and what it did. A list is drawn with its logo, as
  the board's list chips draw it (square), and its entries start under its name. A Standard
  list shows four, then
  "N more on this list" opening that list's own `?q=` search; a Stake list shows every entry read,
  since its own search covers only the page on screen. A text-named entry shows the network of its
  rich address, and two shown lists that share a name show their short addresses. Entries are
  asked from 3 characters, 500ms after typing stops: one Envio request (identifying fields
  `key0`-`key4` on the mainnets, and Sepolia from a Sepolia page, 50 rows) plus one Stake subgraph
  request per chain. Arrow keys move through the results, Enter opens one; a screen reader hears
  the count, not every row. Enter in the field opens the first list (at once: names match as the
  term is typed), else the first entry (never its list's row), else the profile, and the profile
  only when every read answered; that row carries the hover fill while the field has focus. An
  Enter pressed before the results are in searches at once and opens that row when they land;
  typing, the arrow keys or leaving the field drop it, and an Enter that ends an input method's
  composition only commits it. So a pasted address opens its entry, not its empty profile. It
  works the same on every list: nothing in it knows a particular list.
- Nothing on a page paints its own full-bleed background or grid.
- **Footer.** The app bar carries no guide link: the footer's does, and it reads "Guide & Skills",
  since the guide also holds the skill for agent builders (an explainer may link it in context).

# Colors

| Role                              | Light                                   | Dark                                    | Kleros                            |
| --------------------------------- | --------------------------------------- | --------------------------------------- | --------------------------------- |
| stage (page)                      | `#F4F6FB`                               | `#04070E`                               | `#0D0121`                         |
| background                        | `#FAFBFE`                               | `#080C15`                               | `#10022A`                         |
| surface (panel)                   | `#FFFFFF`                               | `#0C111C`                               | `#1A073D`                         |
| text                              | `#0C1322`                               | `#F2F5FB`                               | `#EAF4FF`                         |
| text-muted                        | `#4B576B`                               | `#A7B0C4`                               | `#B9C6E0`                         |
| text-faint                        | `#5F6A7E`                               | `#8A94AA`                               | `#9C95C8`                         |
| primary (links, focus, selection) | `#255CEB`                               | `#4F86FF`                               | `#6CC5FF`                         |
| primary-fill (the primary button) | `#2A63F0`                               | `#2B63FB`                               | `#6CC5FF`                         |
| primary-fill-hover                | `#1F52D6`                               | `#1F55EC`                               | `#A5DBFF`                         |
| on-primary                        | `#FFFFFF`                               | `#FFFFFF`                               | `#14002F`                         |
| success / warning / danger        | `#127D47` / `#9A5B00` / `#C92A2A`       | `#3ECF8E` / `#EEB04F` / `#FF7480`       | `#65DC7F` / `#FFC46B` / `#FF5A78` |
| viz 1–4 (chart categories)        | `#2A63F0` `#0A87AD` `#7B4FD6` `#C43C84` | `#3D7BFF` `#1AA3C4` `#A274FF` `#D9558F` | as Dark                           |
| popover (menus, solid)            | `#FFFFFF`                               | `#141B29`                               | `#220C4B`                         |

The palettes live in `contexts/theme-context.tsx`; the stage is also in `index.html`,
`public/manifest.json`, `public/404.html` and `public/landing/landing.css`. The mark tokens
(`markTop`, `markBottom`, `markInk`, `markHues`) colour the drawn marks (the Kleros Verified seal, the
medals, a list's generated avatar) and never a control.

**One accent.** Action, links and selection are blue. Status colours are status and nothing else:
blue open to challenge, amber contested, green registered, red off the list, grey neutral, always a
dot with a word beside it.

**The viz set keys chart series, and nothing else.** A drawing with one series takes `viz-1` or
`viz-2`; `viz-3` and `viz-4` exist for a chart with three or four real categories. Money is a
quantity, not a state, so where it needs a hue of its own it takes `viz-2`. The set passes the
categorical checks (lightness band, chroma, CVD and normal separation, 3:1 on the surface) in each
theme.

Every text pair clears WCAG 2.2 AA (4.5:1), measured, on the surfaces and on the sky.

# Typography

- **Urbanist** (the Kleros brand face) for page titles and section titles. Weight 500, tight
  tracking (-0.03 to -0.045em).
- **Geist** for everything people read and operate, and for every figure (`--font-figure`, tabular;
  Urbanist has none).
- **Geist Mono** only for addresses, hashes and IDs (`<Data $mono>`, `<Mono>`). Counts, amounts, ranks
  and status words are Geist with tabular figures.
- Nothing to read is under 12px (a chart's axis and a key's cap are 11px). Labels are sentence case, 12px, in `text-muted` or `text-faint`; no
  tracked capitals.
- index.html loads Urbanist, Geist and Geist Mono and nothing else. The pairing is fixed: there is no
  typeface switch, and a preference the old one stored is deleted on load.

# Light

The page is dark and quiet so that light can say something. It says one of three things, and is on
nothing else:

- **Look here.** The main action is the accent with a lit edge and a glow under it (`primaryButton`);
  under the pointer the light runs once round the edge. Connect wears the same edge on glass
  (`glassButton`), so it is found at once and never outshines the page's own action. The panel the
  page is about has a lit rim (`<Surface $featured>`), one per page: the figures on the home page, the
  entry, what you send, a list's preview, a profile's record, the guide's lifecycle.
- **You are here.** A lamp, a short line in the three edge hues, lies under the chosen segment, the
  page's tab and the current view (`lamp`, `raisedThumb`).
- **This is running.** A status dot has a halo while its period runs (open to challenge, in court) and
  none once settled. "Live", the newest point of the home page's chart and the dot of a case in
  court pulse, slowly, and only while it is true. The chart's line glows. A time bar has a bright end
  at now (`window-meter.tsx`). A case in court is lit amber, its status.

The edge hues are `--edge-1` to `--edge-3`, from the theme. No light on text, on icons, on rows, or
round a panel that is not the page's main one.

# Surfaces and controls

- **Panels** are `surface` with an 18px radius and a hairline. What matters most is placed first and
  set largest; the page's main panel has the lit rim (see Light). Panels never sit in panels; space
  and hairlines separate what is inside.
- `--shadow-card` (the theme's `shadow`) is always one valid `<shadow>`: it ends comma-separated
  box-shadow lists. A theme with no card shadow sets the no-op `0 0 #0000`, never `none`, which
  would void the whole list.
- **Rows** are one big link with the field links lifted above it, so nothing nests. A hovered row
  fills with `hoverFill`. Entries of one kind are rows, not cards: a table on a wide screen, one row
  per entry on a phone. Cards stay a choice on lists read by looking.
- A figure never parts from its unit across a line break, nor a sum of two coins from itself ("4.5
  sDAI + 7.2 xDAI"): composed sentences join them with non-breaking spaces.

## Controls

The helpers live in `src/components/ui/kit-styles.ts` (`primaryButton`, `quietButton`, `recessTrack`,
`raisedThumb`, `popover`) and every control composes them.

| Control                                                  | Rest                                                    | Hover / focus                                            | Notes                                                                                                  |
| -------------------------------------------------------- | ------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| **Primary** button                                       | The accent (`cta-top` to `cta-bottom`), lit edge, glow  | The light runs round the edge, the glow opens            | One per view: the thing to do next                                                                     |
| **Secondary**                                            | Transparent, 1px `border-strong` hairline, `text` label | Fills `raised`, hairline brightens to text 30%           |                                                                                                        |
| Danger                                                   | `danger-soft` tint, `danger` label and hairline         | Deeper tint                                              | Only what cannot be undone. Never a solid red fill                                                     |
| Disabled                                                 | `raised` fill, `muted` label                            |                                                          | The label stays legible: it often names the blocker                                                    |
| **Segmented**                                            | `recess` track; labels Geist 13/500 `muted`             | The chosen option sits on a raised `thumb`, label `text` | The thumb slides, leading edge first. Radio group: arrows, Home, End                                   |
| **Tabs with counts** (`components/curate/view-tabs.tsx`) | Text and a faint count, the current one underlined      |                                                          | Links: a view is an address of its own. On a phone the row scrolls sideways and fades where it goes on |
| **Chips** (`components/curate/list-chips.tsx`)           | Logo, name, count in a hairline pill                    | Pressed: the accent's soft fill                          | Filter by list                                                                                         |
| **Switch**                                               | `recess` track, a quiet bead                            | On: the accent, bead `on-primary`                        |                                                                                                        |
| **SelectMenu**                                           | Hairline pill reading "Label Value ⌄"                   | Fills `raised`                                           | See below                                                                                              |

**SelectMenu** (`components/curate/primitives.tsx`) is the one dropdown for picking a value. It
replaces native `<select>` and menus of radio items. The trigger is a combobox button that keeps
focus; the panel is a solid listbox portalled to `<body>`, placed under the trigger (above when there
is no room) and kept there on scroll. A highlight slides to the hovered or keyboard-active row; the
chosen row has a `primary` check. Options take an icon, a hint line, a tag and a divider. Keys:
ArrowDown / ArrowUp / Home / End / Enter / Space open it; the arrows, Home, End, PageUp and PageDown
move; Enter or Space pick; Escape closes the menu alone (never a dialog around it); Tab closes;
typing jumps to the matching option. With `checkedValues` it takes several choices (a list's
networks): each row ends in a checkbox, a pick toggles one and the menu stays open, and the listbox
is `aria-multiselectable`.

The app bar's chain chip is a SelectMenu on every page but the dashboard, which always shows every
mainnet. Its "All chains" option carries the Ethereum and Gnosis marks together (`ChainStack`).

Focus everywhere is a 2px `primary` outline, 2px out (inset inside clipping tracks). Tab follows what
is drawn: where a narrow layout puts controls on other lines than the markup's order, the markup
follows the narrow order, never CSS `order` alone.

## Loading, empty and failed

- A page that is loading shows its own shape (`components/curate/page-skeletons.tsx`), and the content
  takes its place without an entrance.
- A read that failed says so and offers "Try again". It never looks like an empty result, and an
  empty result says where to look instead.
- `pages/dashboard/load-state.tsx` says "Live" only of a load it has, recent and read without error;
  when a chain did not answer it names the chain.
- A chain is read through several nodes in turn, a public one always the last (`config/rpc.ts`), so one
  that is down or refuses does not blank a page.

## Addresses

- **A person is never a contract, and a contract is never a person.** A person's address (a
  submitter, a challenger, a juror, a list's governor) is a `CuratorAddress`
  (`components/curate/chrome-address.tsx`): Geist Mono, cut 6…4 where it is one fact among several, it opens that address's Curate
  profile, with no arrow, and a copy button beside it that keeps its 24px at rest so hover never
  shifts the row. Standard and Stake draw it the same way (`AddressLink` re-exports it). A contract
  (a list, an arbitrator) opens the chain's explorer with its ↗ and a copy button: `ChromeAddress`,
  or `ExplorerAddressLink` on an entry page. A contract's Curate profile would be empty.
- A list's own address in its header opens the list on the explorer. Its ↗ shows at rest, because
  alone in the identity row it has to read as a link; hover and keyboard focus brighten the address
  to `text` and the arrow to `primary`. The footer carries no separate "Contract" link.
- An explorer link says where it goes to a screen reader: hidden text around the visible address
  ("List contract 0x66260c…4c59f2 on the explorer (opens in a new tab)"), so the accessible name
  still contains what is seen. A copy-on-click identifier (an entry's item ID) is named by its
  visible short value first, then the action ("0x0100cc…2b6263, copy item ID"); the full value is
  the title, and the copy report is a live region beside the control, never inside its name.
- In a Parameters drawer the Governor is a person (`CuratorAddress`) and the Arbitrator a contract
  (an explorer link with ↗), both cut 6…4. A contract link followed by more facts
  (" · xDai Curation · 5 jurors") breaks only at the dots: each fact is its own inline box.
- Courts are named by name ("xDai Curation (Hidden Voting) · 3 jurors"), read from the chain's
  Kleros Display indexer and only for the chain's Kleros arbitrator; the number ("Court 19") shows
  only while the name loads or if it cannot be read. In a sentence, `courtPhrase` builds it: "the
  Kleros xDai Curation court (Hidden Voting)".
- **An address somebody has to check is whole.** An entry's own address is shown in full on its page, in
  Review and on a profile, with a copy button and its explorer: a shortened address hides exactly the
  part that address poisoning forges. Rows and tables may cut it (6…4), with the whole one in the
  hover text, and show it whole where the column has room.
- A profile reaches the explorer through one plain link per chain the address acted on, the network's
  logo and the explorer's name ("Blockscout ↗").

## Drop zones and upload rows

- A file held over a drop zone gives it the accent's 1px edge and a touch of the accent inside, or the
  danger edge when the drag cannot be taken. The border stays 1px in every state, so nothing shifts
  under the pointer. A box that is not a well shows an opaque veil carrying only the message ("Drop to
  attach", or the blocker in the gate's own words, "Connect wallet to upload the logo").
- Upload rows (both factories, the governor's MetaEvidence field) name their action group with
  `data-upload-actions`, never `:last-child` (the hidden file input comes after it); on phones that
  group takes a line of its own. A gate is said once: when its own control (Connect wallet, Sign
  in, Switch to …) is in the row, no gate line is drawn under it (the words stay as a visually
  hidden status, so a gate that moves on is announced), and a refused drag says the same words.

## Dialogs that edit a list

- A dialog never grows past the window: a column capped at the window's height (`100dvh` less the
  layer's gutters), hung from a fixed top so switching sections only moves its bottom edge. The
  head stays pinned (the title, a "?" with what the dialog does, the close button, what stops a
  save with its fix, such as "Switch to Gnosis", and the sections); only the body scrolls. On phones
  it is a bottom sheet of fixed height (92dvh). The section control keeps its own width.
- The governor's dialog (`pages/address/governance.tsx`) has four sections in a small
  SegmentedControl: Court, Deposits (Stake Curate: Stake), Timing & appeals, Advanced. A closed
  section is hidden, never unmounted, so typed values and a change in review survive a look
  elsewhere; a newly opened one starts at the top of the body.
- What a parameter means sits behind a "?" beside its label (the shared Tooltip; under the label on
  a touch screen), in the factories' own words. Only what cannot be undone stays in view under a
  field (the governor transfer), with the figures that confirm what will be signed ("3 days 12
  hours (302,400 s)", "Stored as 10,000 basis points") and money ("Fee per juror").
- A control that cannot be pressed stays focusable with `aria-disabled` and says why in the shared
  Tooltip, never in a native `title`.
- A save that leaves the arbitrator, the court and the jurors alone sends them back exactly as the
  chain holds them (`arbitrationExtraData` in `governance-params.ts`), so a policy-only change
  never rewrites a list's arbitration settings, whatever its arbitrator's extra data looks like.
  A MetaEvidence file left alone goes back as the very string the list holds (an old `ipfs://`
  form or a stray space included), so it is never read again and never blocks a court change.
- **Nothing leaves without its review** (#376). Each field has one button, "Review change": it
  runs the checks and the simulation, then opens the review under the field
  (`governance-review.tsx`), the only place the change is sent from: each value before and after,
  as people read it and as stored ("0.5 xDAI → 1 xDAI", then the wei), what the change does to
  what is under way as the contracts read it (`paramEffect`, `arbitrationEffect`: a deposit taken
  when a request is made touches only new ones; the challenge period, the challenge deposits and
  the appeal stakes reach those already open; a Stake court or policy reaches listed entries after
  the list's cooldown), and the mode's own actions: Sign in wallet, Propose to the Safe, or
  Download Safe file and Copy calldata, beside Back. The second click of a double-click, or a click
  in the first 400 ms, never confirms. A change proposed to a Safe is not proposed again until a
  value changes. The court field's change sends its untouched values back with it, and a review
  stays open as long as the governor likes: the chain is read again once they choose, and if the
  settings changed meanwhile nothing leaves (no signature, file or copy) and the form starts again
  from the live settings. Copy calldata keeps the click's permission through that read (a
  `ClipboardItem` given the text as a promise: Safari drops a plain copy after a network read).
- **A new governor is read before its review** (`governor-target.ts`): a Safe is named with its
  threshold ("2 of its 4 owners"); a list (anything with its own governor and arbitrator) is
  refused, since it never sends a call; any other contract, and an address it could not read, is
  allowed with a warning. "Not a Safe" takes the contract's own no (its views revert or return
  nothing): views the network dropped, or a multicall that failed as a whole, say it could not be
  checked. No code at all says a Safe must exist on that chain itself (two Gnosis
  lists name the Ethereum Kleros Governor, which has none there). The transfer's confirm is the
  danger button, "Sign the transfer".
- **The policy** is the Policy (PDF) row of the court field, the factories' `UploadField`
  showing the live policy. A new PDF is written into the files the MetaEvidence fields hold (the
  live ones, or files of the governor's own, such as one with a column added: never dropped for
  the live ones), each copied with only its `fileURI` replaced (never rebuilt from the factory's
  template), uploaded once and read back, then put in the fields; Remove (offered only for a new
  PDF) puts back what the fields held before it. Whatever files are sent, a new one keeps its live
  file's columns (a column may be added after the last, as Kleros Tokens added "Website"), the
  registration and clearing files name one policy, and a new policy must be an IPFS path that
  opens from the gateway.
- **Another arbitrator.** Courts and fees are Kleros Court's, so a list on another arbitrator (9 of
  20 Gnosis Stake lists, 7 Standard ones) gets a note naming it instead of the court picker, and
  its extra data goes back as it is; on Standard the arbitrator field takes only Kleros Court
  here. The profile's rows say "Arbitrator 0x… (not Kleros Court)".
- **Update list parameters.** A list's governor, once their wallet is connected, sees this
  secondary block button (layers icon) under the list's main action, on both list kinds and
  whatever chain the wallet is on (`components/curate/list-governance.tsx`). Whether the wallet
  governs is checked against the governor the page reads through the list's own chain. It opens
  the profile's dialog, which offers the switch to the list's chain before anything is signed.
  When the governor is a contract (a Safe, most Kleros lists), any connected wallet sees the button:
  the dialog simulates each change as the governor and hands it over as a Safe Transaction Builder
  file or as calldata, for the Safe's owners to sign there (`utils/safe-transaction.ts`). The file
  names the function and each value, so the Builder shows them rather than hex; it keeps the
  calldata only for a call whose values the Builder could not encode back to exactly it. A Safe
  connected as the wallet proposes the change, and the dialog says to confirm it in the Safe.
  Nothing is drawn while the governor or the list data the dialog reads with is loading, so it
  never appears and then vanishes; everyone else sees nothing, and it goes as soon as a read names
  another governor. The profile's governed rows use the same label.

# Motion and drawings

- `components/curate/motion/reveal.ts` is the one entrance: 6px and 320ms, 25ms between items.
  Skeletons are replaced without it.
- `AnimatedNumber` moves a figure from its old value to its new one when it changes.
- `ActivityWave` is the dashboard's chart: one series as a lit line over an area above a baseline, challenges below it
  on their own labelled scale, a tooltip on hover and focus. The bucket still running is dashed.
  Curves are monotone cubic, so they never overshoot the data. The profile draws counts as columns
  (`pages/address/chart.tsx`): an address acts now and then, and a line between two acts would say
  something happened in between.
- **`LaneBar` is the one bar** (`components/curate/lane-bar.tsx`): solid runs with round caps in a
  flat hue, 4px apart. It draws once, left to right; reduced motion and print show the final state;
  forced colours draw it in `CanvasText`. It is used for the launch page's lane, the jury's tally and
  each side's appeal funding. A run can be `dashed`: what comes only if someone acts, such as the part
  of an appeal fee still to raise.
- **The launch drawing** (`pages/launch-list/deposit-fate.tsx`) is the base lifecycle's lanes
  without its steps, durations or axis break. Lane 1, Open to challenge, is a `LaneBar` with its
  leading cap: a Standard bar stops part-way across (0.38 of the lane, not a measurement), a Stake
  bar runs the full width. Lane 2, the money, is a 2px `muted` hairline from a 7px dot to a 9px
  `registered` node, set under the bar's end cap and named under it by the
  event that releases the money ("Registered" / "Withdrawn"); the coin follows the lane's name in
  its head row ("Deposit locked · in xDAI", "Stake locked · in any ERC-20"). On Standard, lane 1
  goes on as the base's did: at its far end a dashed capsule the bar's thickness
  (`status-window-soft` fill, 1.25px dashed `status-window` outline), labelled "Removal request",
  for the window a removal request opens, only if someone makes one; it fades in after the bar has
  drawn. Lane 2 runs 130ms behind the bar at the bar's speed, so the node lands as its line reaches
  it. The drawing is one image to assistive technology: its aria-label says it is ordered by event,
  not to scale, and names the lanes, the removal band and the coin.
- **Time left is seen before it is read.** While a challenge period runs, an entry's status dot is a
  small ring that empties with it (`components/curate/entry-status.tsx`), so the rows about to close
  stand out in a long table. On the entry's own page the clock is a figure over a bar with both dates
  (`components/curate/window-meter.tsx`). Every time bar draws what is left, coloured, and empties
  toward its end on the right, the periods of a court case included.
- **The jury tally** (`components/curate/dispute-jury.tsx`) is a `LaneBar` and leads its round.
  The submitter's run in `viz-1` and the challenger's in `viz-2` each start from their own end. A
  refusal (or any other choice) is a neutral run beside the leading side's run, and the seats with
  no revealed vote keep their share as empty lane towards the trailing side, so a side at 0 never
  has ink at its end; with no side leading, the neutral run sits in the middle with the empty seats
  on either side. What lies between the sides is captioned under the middle of that stretch, kept
  inside the bar ("1 not cast", "2 still to reveal", "1 refused to rule", "Tied"), never centred
  across the whole bar. Both sides' counts stand at the bar's ends, even at 0, the leading side's
  in `text`; no rule above it. A juror whose vote is public is a filled 8px dot in their side's
  hue; a vote not public yet (committed or not cast) is a hollow 8px ring in `faint`, like the empty
  seat in the bar, never a side's hue or a status colour (`status-window` is the same blue as
  `viz-1`). The jury's pill says "The jury · 3 seats" ("2 of 3 seats drawn" only while the court
  is still drawing); a lone round has no head of its own, and a round among several reads "Round 3
  · 15 seats".
- **Where the page quotes the court, it uses the court's words.** A juror's vote, the tally's
  ends and the case panel's or court record's Ruling read as Kleros Court shows them to jurors:
  the `rulingOptions.titles` of the MetaEvidence file the request or challenge was raised under
  ("Yes, Add It" / "No, Don't Add It"), looked up by choice number, never by the yes or no in a
  title (some removal files list "No, Remove It" first). A refusal stays "Refused to rule"; a file
  with no usable titles keeps the side ("For the challenger"), as does the page until the file is
  read, and so does an outcome the list decided rather than the court (a side that funded an
  appeal alone). When long titles cannot share the tally's line, the challenger's end wraps to the
  right. Where the page tells the
  parties' story (the hero's status, the history, appeal funding), it names the side.
- **The dispute period band** is each step's name and dates, with no explaining sentence: the
  current step adds only its figures ("2 of 3 committed"), an appeal that cannot be made says
  "Cannot be appealed", and a final ruling reads "Final". It stacks at 900px and below, so a step's
  date is never split.

# Naming

## List, not registry

The app says "list" for what the contracts and other tools call a registry or TCR: in every
heading, label, button, empty state, document title and meta description. The guide's glossary is
the one place the other word appears, to say it means the same thing. Code keeps its names
(`registry`, the indexer's `Registry` entity), and so does the agent skill, which
works on the contracts. A list the indexer has no title for is "List 0x12ab…cdef" (Stake: "Stake
list 0x12ab…cdef").

## Verified and Community

A list's standing has two names. The words come from `components/curate/verified-badge.tsx` and
nowhere else; the rule lives in `components/curate/verified-rule.ts` (no React, so the landing page
uses it too; the hooks are in `registry-shared-verified.ts`), and every page applies it the same
way (dashboard, Browse, registry pages, the profile, the landing page).

- **Kleros Verified**: the chain's Kleros list of lists, or a list on it. The list of lists is the
  chain's Standard one (`VERIFIED_LIST_OF_LISTS_ADDRESSES` in `config/list-of-lists.ts`, where new
  lists are submitted). A list is on it while its entry is Registered, or Registered with a removal
  request still open (it stays until that request is executed); the entry's "Address" field alone
  says which list it is (`listOfListsEntryAddress`), never another field or the file name. The
  old Classic lists of lists grant nothing (`RETIRED_LIST_OF_LISTS_ADDRESSES`,
  `replacedListOfLists`): like every Classic list they show the retired page, which points to the
  current one. A Kleros Verified list carries the approval **seal**, the Kleros icosahedron cut
  as a gem in the edge hues with a check on its front face. Its explanation names what the list
  of lists' policy rejects (offensive, malformed and obviously insecure lists) and claims no more:
  the seal is not a security review.
- **Community**: every list that is not Kleros Verified. Every Curate list, Verified
  or not, is launched by anyone and kept by its own submitters and challengers; that registration
  is the only difference. A plain name, never a warning (no amber, no shield, no "unverified").
- "Discovery", "unverified" and "not verified" are not used. Old `?trust=unverified` links open
  Community. A list whose chain has not answered yet is neither: it shows no mark and counts in
  neither figure.
- A list's own page shows the pill or the Community chip (`TrustTag`, explained on hover and
  focus), and nothing while the standing is unknown. Rows, cards and tables put a 16px seal after
  a verified list's name, small feeds and rails 12 to 14px, with no tooltip; Community rows carry
  no mark. On a list of lists, the entries it vouches for carry the seal too. Browse picks
  Kleros Verified (the default), Community or All with its tabs, the choice's meaning in one line
  under them.
- Kleros Verified is shown as a count with its lists, each leading to its list (the dashboard's
  tiles, newest to earn the badge first with the month of its earliest registration on its chain's
  list of lists, the lists of lists themselves last as "List of lists"; Browse's logos with their
  names on hover and focus; the landing page's, most open requests first), never as a share of
  every list: most lists are Community lists and always will be.

# Data rules

- "In court" counts disputes open right now (queried directly); "Open requests" counts unresolved
  requests. Per-list status counters drift on some deployments and are not trusted for these.
- Counts that come from the indexer's counters say "open requests" (Browse, a list's tab): some of
  them may be past their challenge period and waiting to be carried out.
- A list's entries are newest first, or oldest first, and nothing else reorders a page: pending ones
  used to be pulled to the top of each page, which broke the order from one page to the next. The
  "Open requests" tab shows all of them.
- "Open to challenge" lists unresolved requests nobody has challenged whose challenge window is
  still open: submission time plus the list's `challengePeriodDuration`, read from its contract (the
  indexer has no challenge period). When the windows cannot be read, no window is claimed.
- One 30-day window for every "30 days" figure: the chart's 30 UTC days (today so far included,
  drawn dashed). Active curators and their requests and challenges use the same start. Requests
  count on the day they were made; challenges on the day they were made (Standard `challengeTime`;
  Stake: the challenge), whenever the request was made. The landing page reads the same load.
- Disputes, rulings and bounties won are all time, never windowed: the rulings ledger pages through
  every resolved dispute, and a figure reads "n+" if it stops at its page cap. A bounty is what a
  challenger the court ruled for takes on top of their own deposit back: the requester's base
  deposit (Standard) or the entry's stake (Stake Curate). Amounts stay per coin, never
  added across coins.
- **Dollars lead a coin figure where a price can be read, and are never a total.** Amounts stay
  per coin in every unit, dollars included: nothing on the site adds across coins, because a total
  would merge a one-hour feed with a 24-hour one into a number whose age it could not state. Where
  a Chainlink feed on the coin's own chain answers, the dollars are the figure, at the figure's own
  size and marked `≈` (smaller, muted; "about" for a screen reader), and the exact coin amount sits
  under them at body size, muted (owner: "put the dollars first, smaller the crypto"). When no
  current price can be read (no feed, an answer past its heartbeat, a testnet), nothing
  dollar-shaped is drawn, no "$—", no error line, no placeholder: the coin amount is the figure. The
  money figures wait at most 1.5s for the first price read, as skeletons, so the lead never swaps
  from coin to dollars under the reader; a later answer fades in. The feed and the age of its
  answer are in the tooltip the figure already carries. Per coin, only the
  collateral behind the requests open to challenge carries dollars (its exact coin amounts in the
  figure's tooltip); the bounties, what has passed through
  Curate and that same collateral, in the hero and in the queue's head, are totals across coins (below). Never a
  figure somebody is about to sign for (an entry page, a launch or stake deposit, a board or ruling
  row): there the coin amount is the obligation. A token that never answered a symbol is unitised by
  its shortened contract in Geist Mono, never left bare. The prices are read on chain in their own
  query, never inside the saved load, which is repainted up to a day later.
- **Totals across coins: what has passed through Curate, and the bounties** (owner: "remove the reference to crypto at all in the landing", "calculate always at today's
  price", "add the appeals costs and challenge deposits … it passed from our contracts but not
  permanent", "smashed also somewhere in the dashboard"). `pages/dashboard/transit.ts` adds every
  amount paid in to a list, all time: both sides of every round of every request (Standard and
  Classic: the requester's and the challenger's deposits, then appeal funding), and on Stake lists
  the stakes, challenge stakes and appeal funding (the court fee a Stake challenger sends is not
  indexed). It is valued at today's on-chain prices, the same feeds as the figures above, in its
  own query; the per-coin totals are kept an hour (`keptRead` in saved-load.ts) and priced again on
  every read. A token with no decimals, or with no way to a price (no feed of its own, and not a
  vault whose share price `prices.ts` reads, which today is sDAI alone), is left out, since Stake
  lists take any ERC-20. The chain's own coin, or a token with a way to a price, that has no
  current price fails the read, and nothing is drawn: leaving it out would show part of the total
  as the whole. On the landing, a money figure that cannot be read falls back to the snapshot's
  alone. The history behind the chart's 6M to 3Y and Top curators reaches back three years and is
  kept 30 minutes. That sum is shown as "Passed through Curate" in the dashboard's hero and on
  the landing page. The bounties won are the other total, on both pages. The dashboard's hero adds a
  third under them: the collateral up for grabs now, drawn only when it is whole (every chain
  answered, every window placed, every coin priced; see The money beside it). Every other money figure keeps the
  per-coin rule above.
- The all-time ledger pages the **retired Classic lists'** resolved disputes too (2020-2022): they
  are the protocol's history, so they count in the bounties (counts and amounts) and in the entries
  ever curated, where the disputed requests count them too (owner: "when counting
  the bounties and historically the all time verified items… only for this"). They are never a
  row, a card or a link — a Classic list has no page in this app — so the query reads no list
  address for them and the feed filters them out (`scopedRulings`). The share of disputes that went
  to the challenger, and the dispute count it states, are the Standard and Stake rulings only, the
  same count as the Disputes panel's, so "show more" can always reach it. A
  share is claimed only on at least 30 rulings. Two figures stay
  Standard and Stake only: a curator's own bounties won, which has to match their profile page,
  and the Kleros Verified count, whose tiles are links.
  Classic's share is read live from the same indexer (it still holds `Registry` and `Request`):
  retiring the interface de-indexed nothing, so no snapshot or hardcoded number is involved.
- A count is never the length of a capped list: it comes from its own query, and reads "n+" when
  that query hits its cap.
- "Entries" is every entry a list holds, the figure its registry page shows (Standard: settled entries
  plus those with an open request). Two scopes, and the page says which: the dashboard's large figure
  counts the Standard and Stake lists it can show, beside a count of those same lists; the share of
  entries ever disputed is of every entry ever curated, the retired Classic lists' included. A Classic entry total that came back a
  full page is a lower bound, so the share built on it is left out rather than drawn short.
- Stake Curate has no requests; its listed count is never shown as "open requests". Its status
  counters drift (some go negative): the total is their raw sum and "listed" is submitted +
  disputed; the registry page counts its entries directly when it can.
- **"All chains" means Ethereum and Gnosis**, on the dashboard and on Browse alike (no `chain`
  parameter). Sepolia is a test network: listed apart in the chain menu under a hairline with a
  "testnet" tag, picked on its own, never part of "All chains". The word "Mainnets" is not used.
- List creation time is the factory's `NewGTCR` block time (cached), not the first request.
- **Juror justifications** come from Kleros Court's public store (kleros/court-functions
  `get-justifications`, the read court.kleros.io makes; `REACT_APP_COURT_FUNCTIONS_URL`, default
  `https://kleros-api.netlify.app`). They are read only for disputes Kleros arbitrates and shown
  only once the chain shows that juror's vote revealed, as a quote under the juror's row, clamped
  to three lines with "Read all" only when the clamp hides text. A failed read shows nothing.
- **Juror on Curate** (the profile badge) counts the seats (Kleros Display draws, one per vote
  slot) in disputes whose arbitrable is a Curate list: Standard, Stake and the retired Classic
  lists, the same population as the dashboard's dispute ledger, never a court filter; the tooltip
  says Classic is included. Votes come from the court contract (`getVote`, the `voted` flag only,
  never the choice). A seat in the latest round of a dispute still collecting votes is "still
  voting", never missed. It is a record, not a goal: the seats, the disputes drawn in and the votes,
  as figures, with no target. Its line names the role ("Drawn in 181 disputes"), so it is never read
  as the profile's own Disputes figure (disputes the address was a party to), and its tooltip is
  one sentence ("Seats and votes as a Kleros juror in Curate disputes, Classic lists included."). A
  chain that did not answer makes the figure "n+" and is named; nothing read at all is
  "unavailable", never 0.
- **The share card** (`public/og-image.png`, 1200×630, the og:image and twitter:image of
  `index.html` and `landing/index.html`) is a headless-Chrome screenshot of
  `scripts/og-image.html` (the command is in its header): the dashboard's title as it rests
  ("Verify anything, / or earn by keeping lists clean.", "anything" and "earn" in the accent; since
  22 Nov 2026, before that "Obtain your verification, …") and its lede, on the dark stage under its
  sky, with the logo and the name, no grid or dot pattern. When the title changes, the card is rendered
  again and both `og:image:alt` strings change with it, as do the landing page's `<title>` and
  `og:title`. The landing page carries the same title.
- **The landing page** carries the dashboard's title, and no word or mark of a
  coin or a chain: no ETH, xDAI or sDAI, no Ethereum or Gnosis, no "on-chain", no chain logos on the
  Kleros Verified tiles, and no chart. Its title runs through the dashboard's words the same way
  (`landing.js`, as `RotatingWord`), with the same sentence for screen readers. Its bar carries the
  app bar's logo and name, only the mark at 600px and under. Beside the copy, one card with two figures in dollars,
  all time, at today's prices (`src/landing/money.ts`), in the dashboard's order:
  **Passed through Curate** (deposits, challenges and appeals, as above),
  then **Bounties won**, by challengers (every winning ruling that carried an amount, the Classic
  lists included), each with its count under it ("33,667 requests", "696 bounties") and one line
  on the prices; compact with three significant figures ("$2.73M"), the exact dollars in the
  title. The Activity band below keeps its four figures over 30 days,
  spread across the band's width. `public/landing/data.js` is a full read of
  `window.CURATE_LANDING_LIVE`, taken only from a load where every chain answered; while it shows,
  the money figures say "to" its day and "at prices of" it.

# Pages

## Dashboard

- **The title** names both ways in, one clause to a line: "Verify tokens, / or earn by keeping lists
  clean." The first line's word runs once through tokens, contracts, domains, addresses, markets and
  documents and rests on "anything" (`components/curate/rotating-word.tsx`); it never loops, waits
  while the tab is hidden, and stays on "tokens" under reduced motion. Screen readers hear one
  sentence. The accent marks that word and "earn". The hero is left-aligned (a centred first line slid
  sideways at each word).
- **Under it, the ways in**: a search over every list (`HeroSearch`, which opens the app's own search
  dialog), then Submit an entry, Review open entries and Browse lists. The first two are how one takes
  part, and the ones a phone keeps. Launching a list is rare and stays in the app bar.
- **Submit an entry** opens a choice (`components/curate/submit-chooser.tsx`), "What do you want to
  list?": the Kleros Verified lists used in the last 180 days, the busiest first, each with what it
  holds and who reads it. A list of lists is not among them.
- **Who reads the lists** (`components/curate/readers-strip.tsx`): one row of logos in the page's ink
  between the hero and the panel, each linked to its source. A logo is drawn only while
  `config/list-readers.ts` names its product; the landing page draws the same row.
- **The order below**: what the lists hold, the lists, then the open requests and the court. A visitor
  wants to know which lists there are before what is being argued about on them.
- **The money beside it** (`HeroFigures`, `pages/dashboard/figures.tsx`): Passed through Curate, Bounties
  won, Up for grabs now, under each other with hairlines between. The words stand on the left and the
  sum at the right end, as in the rows of "Top curators" in the panel below, whose two edges the
  column shares. Each has one line that says what it means; its label carries the rest as a tooltip,
  and a small question mark after it says so, never a dotted line: that cut the label from the line
  below. The label is in the text ink, the line under it muted. Between 561 and 1000px they stand in
  one row, each sum under its words. The line over the title says "Live" and how old the load is. "Up for grabs now" leads to Review and shows whenever something is open and every coin has a
  price; it no longer waits for a fixed amount.
- **What the lists hold** (`HoldFigures`): the entries as the page's largest figure, then lists, open
  requests and cases in court, each a link to what it counts, over the chart. Its range switch,
  `30D · 6M · 1Y · 3Y`, sets the chart and the top curators beside it. It opens on 6M: 30D per day; 6M and
  1Y per week; 3Y per month. The history is read in pages in the indexer's background lane, each page
  asked twice before the read fails as a whole: a chart is never drawn with a hole.
- **How rarely an entry is disputed and how often challengers win** are sentences under the figures they
  belong to. They were two gauges in a section of their own. A share is stated only on at least 30
  rulings.
- **Open to challenge and In court** (`pages/dashboard/board.tsx`) are two panels of equal height. The
  queue shows the newest requests, every row led by the entry's own name and logo, with its bounty and
  its age (the ring beside it is the time left), and chips to narrow it by list; "Review all" opens the
  rest. Requests of one submitter that share a name on one list, the same contract on several networks,
  are one row that says "2 entries" and opens them in Review. Its head says what the open entries are
  worth, to the dollar ("≈$10,734 up for grabs", the exact coins in the tooltip), and with a list
  picked it is that list's; the hero's short figure is the same sum. On a phone it has its own line. A row that waits for its name keeps its height.
  With nothing open the queue is not drawn and the court takes the width.
- **Your case.** With a wallet connected, the cases it is a side of come first in the court panel and
  say so.
- **PNK rewards** (`pages/dashboard/rewards.ts`) are one line under the queue: the PNK paid and to how
  many curators, linked to rewards.kleros.io. A month's file never changes, so the months that existed
  at build time ship with the app (`config/curate-rewards-snapshot.json`); a visit reads the index and
  only the months published since. Compact PNK, never dollars.
- **Lists** (`pages/dashboard/lists-table.tsx`): the most active, or the ones Kleros verified, newest
  first, as one table with two tabs. Under a list's name stands who reads it, where somebody does.

## Review

Every request that can still be challenged, on every list, one after another
(`pages/review`, route `/review`).

- **Queue left, entry right.** The queue scrolls on its own; the entry is whole: its name, the time left,
  what a challenge costs and wins, every field as it was submitted, what a machine could check, and the
  policy. Nobody has to open a page and go back for each of a few hundred entries. At 1000px and below
  the queue is the page and an entry takes its place; Back returns to where the reader was.
- **Newest first**, with each entry's age; "Closing soonest" is beside it, with the time left.
- **"New submitter"** marks a request whose address has sent fewer than 20 on Standard lists. It is a
  place to look, never a verdict, and it stays away while the count is not known.
- **Everything shown is in the address** (list, order, search, entry), so a link opens the same thing.
- **Two answers.** "Looks right" marks the entry as seen and goes to the next. The mark is the reader's
  own: it stays in this browser (`pages/review/checked.ts`), and the page says so. "Challenge" opens the
  entry's page on its challenge dialog: money is only ever sent from there.
- **Keys**: J and K move, and there is one key per action (`pages/review/shortcuts.tsx`). They never
  answer in a field, under a dialog or with a modifier held, and they can be turned off (WCAG 2.1.4).
- The chain and the indexer are asked about an entry only once the reader has stopped on it.

## Browse

- One table of lists, not cards: name with its chain and purpose under it, entries, what is open, and how
  long ago somebody last used it, which tells a live list from an abandoned one of the same name. A
  heading sorts by its column.
- Tabs with counts choose Kleros Verified (the default), Community or All; the counts follow the search,
  so a name that is only on a Community list shows where it is.
- Beside the table (`pages/browse/rail.tsx`): how a list gets the Kleros Verified seal, and the latest
  requests on every list. Below 1100px both follow the table.

## Entry page

- **One layout for both kinds** (`components/curate/item-hero.tsx`), two independent columns. Left,
  everything there is to judge, in reading order: the name (up to 42px), one line of status and facts,
  every field with the picture beside them, then what a machine could check. Right, everything there is
  to do: the one clock, the action with its amount, the policy. At 1000px and below both dissolve into
  one order: name, clock, policy, picture, fields, checks, action.
- **Why it was challenged** (`components/curate/challenge-reason.tsx`). While an entry is in court, the
  opening words of the evidence filed by the challenge's own transaction stand beside the clock, as plain
  text, with a button to the whole of it. A challenge filed without words shows nothing.
- **The address is whole**, with copy and explorer. It is what a reader verifies.
- **What could be checked** (`components/curate/entry-checks.tsx`, `utils/contract-facts.ts`): is there a
  contract at the address, does the token answer with the same name, symbol and decimals, is the address
  already on a Kleros list, how did the submitter's earlier requests end. Read live from the network's
  public endpoint; a check that could not run says so and never looks like one that passed. It never
  says whether the entry belongs on the list: the policy decides that, and a person reads it.
- **Pictures.** One is drawn once, beside the fields, in a plate of its own proportions (a logo square, a
  screenshot wide). Two or more: the first as the plate, the others small under it, each opening full
  size. None: nothing is drawn or reserved.
- **A party's notice in an appeal** (`standard-item-details/party-notice.ts`; the Scout review's
  option D, where Fortunato found "Your call" vague): while the appeal period is open and the
  connected wallet is the requester or the challenger, one notice (the page's dot-and-text
  notice) sits under the status line and says to that party what the action card's prompt says to
  everyone: the same states, read by the same `appealFunding` (the loser's half, the winner's turn,
  a refusal to rule), the same clocks and the same words, with the reader's side named, as the
  parties' story always is ("You, the challenger, have 6h 12m to fund an appeal with Contribute
  fees, or the ruling stands."). A refusal reads "Jurors refused to rule". Where something is
  the reader's to do, it names the button that does it rather than adding a second one; contested
  tone then, neutral while the reader only waits. It is gone for everyone else and once both
  sides are funded.
- **Appeal funding is a band of the live case panel** (`components/curate/appeal-funding-band.tsx`,
  both kinds; the appeal funding review's option B, greenlit 2026-12-03), between the periods and
  the jury, while an appeal can be funded. Its head is the faint "Appeal
  funding" label and one sentence: "A new round starts only if both sides are fully funded. If only
  one is, it wins; if neither is, the ruling stands." Then the two sides, the requester's (submitter's)
  left and the challenger's right as the tally reads, side by side above 900px and stacked at 900px
  and below like the period band. Each side is named (the parties' story), with a "winning" or
  "losing" chip under a decisive ruling, its share as a 26px figure (rounded down, 100% only once
  the contract counts it funded, "<1%" for a sliver), a `LaneBar` in its own hue (`viz-1`, `viz-2`)
  with the fee raised solid and the rest dashed, one muted line ("64.8 of 151.2 xDAI raised · funds by
  26 Nov 2026, 14:30 UTC · 5h 5m left", or "Fully funded · 151.2 xDAI"), and, while it can still
  be funded, what its backers can win and a small secondary "Fund the challenger" button. The
  losing side's deadline is the half of the period (the contracts' integer division), the other
  side's the end; with no decisive ruling both run to the end. A side's button opens the funding
  dialog on exactly that party, taken as the reader's pick: the dialog never asks again nor moves
  to the other side by itself. The hero's own button still opens it with no side: it asks while
  both sides can fund and goes to the one that still can. The band starts below the fold at
  1440x900, so the hero's button stays the first thing to do. Stake's dialog draws the same bar for
  the side it funds.
- **The action stays in reach.** A bar carries the status and the one action
  (`components/curate/item-standard-action-bar.tsx`): on phones and wherever the hero stacks, a
  bottom bar with the action full width; wider, a slim bar floating 16px above the bottom edge, at
  most 680px, the status left and the action at its natural width right. While a challenge is open
  it also says what one pays ("Earn 30 xDAI"): the button says what one takes. It shows only while the
  card's own action (its button, or the case panel's action group, marked `data-entry-action`) is
  not at least half on screen, counting what sits under the sticky app bar as off screen; it stays
  away while the evidence composer is on screen when its action is "Add evidence", and, wide,
  until the reader has reached the hero's end, so it never floats over the hero's fields. At the
  end of the page it rides 12px above the footer at every width (a 64px reserve at the page's end
  gives the taller bottom bar its room), so the action is in reach even at the very end of a short
  page. Until the card has mounted it stays away. With no action, the wide bar is not drawn.
- **Only a bounty is drawn large** (owner: "that huge only when it is earn"). Any other action
  (remove, resubmit, execute, fund an appeal) is its sentence and its button, which carries the
  amount; on Stake the amount sits in one muted line. A settled entry's date is a plain 24px
  figure, not a display size.
- **The challenge lead.** While an entry can be challenged, the card leads with one line, "Earn
  30 xDAI": the verb left of the amount at the same size (Urbanist), the amount in Geist with
  tabular figures, the coin small and muted, the line stepping down (40/36/30px) as the amount
  grows (`components/curate/item-bounty-figure.tsx`, both kinds). Under it about 150 characters
  (175 for Stake's two coins), two sentences: "Found something that breaks the policy? Challenge it
  and win the bounty. A {cost} deposit keeps challenges serious; if jurors agree, you get
  {total}." Stake's total is what `PermanentGTCR.rule()` pays, per coin and never summed. A
  native-coin amount below 0.00001 (what five decimals show as 0) is left out of the button, the
  phone bar and the sentence; the dialog that signs states it exactly. A removal request's sentence opens from the defender's side. Jurors are
  named only where the arbitrator is Kleros; otherwise the copy says "the arbitrator".
- **The history spans the page.** A rail sits beside it only while it holds a panel (Stake's
  withdrawal; the appeal funding is a band of the case panel); an empty rail takes no room. On Stake, the court record and the
  rail's first panel end level when their resting heights are within 64px; further apart (the jury
  open) each keeps its own height.
- **Evidence text** (`components/curate/evidence-text.tsx`, both histories): text that can pass six
  lines on a phone (over 240 characters or 6 lines) opens at six lines, with "Read all" only when
  the clamp hides something (measured); shorter text is never clamped, so nothing in it is clipped.
  A description with Markdown in it renders as CommonMark (`evidence-markdown.tsx`, a 36 KB chunk
  loaded only then, as a background load: a tab on an older release keeps the page and shows the
  text plain): no tables, raw HTML reads as the text it is, and indented code, setext headings and
  link definitions are off, as plain evidence trips them. Headings are bold lines, every line break
  shows, a bare URL stays whole whatever `*` or `_` its address holds (one that opens nothing, plain
  http, too: it reads as written), links keep the plain text's
  rules (https and ipfs:// only, through the external-link warning), a link whose words are not its
  address is followed by its host (isolated, so a right-to-left override cannot reverse it), and an
  image is a link, never loaded. Text past 5,000 characters, 200 lines, 200 of `*` `_` `` ` `` `[`,
  100 quote or list markers, 8 of them opening one line, or 32 columns of indentation stays plain:
  such shapes freeze or crash the parser (one line of `- - - …` ran 90 s), and real evidence peaks
  at 4,459 characters, 59 lines, 30 signs, 16 markers and 14 columns.
- **The evidence form takes Markdown** (the entry page's composer; the evidence, challenge and
  removal dialogs). Its placeholder ends "Markdown works." and "Preview" (beside "Attach a file"
  in the composer, beside the label in a dialog; a toggle, tinted while on) shows the description
  through the history's own component, clamp and limits included: a sent piece cannot be changed.
  The field stays mounted while hidden (its undo history, its height); emptying it, or a send
  refused for the text, goes back to writing, with the caret in the text.
- **Badges are retired** (2026-11-26). A Standard list no longer comes with a badges list: the
  wizard has no Badges step, and the factory deploys the list alone, its connected list the zero
  address (two uploads and one contract fewer). The 125 badges lists made before (96 Standard,
  29 Classic) never took a badge, and since the redesign no page showed one. A badges list's page
  reads as a list of lists with no submit button, its note saying badges are retired (until the
  list's metadata says which kind it is, the button's place is held with nothing to press), and
  its empty list invites no submission; the list
  page links no badges list; governance still offers `changeConnectedTCR`, a contract setting, and
  says nothing in Curate reads it.
- **Dialogs that send something** (challenge, removal, evidence, appeal funding). Escape, the
  scrim and the close button close them, but once a justification or evidence is typed they ask
  first ("Close this? Your justification will be lost."); a piece that was sent closes the dialog
  without asking. A dialog stays busy until its transaction's outcome is known, a late receipt
  included (followed for up to 15 minutes, `utils/wrap-with-toast.ts`), so nothing can be sent
  twice; a transaction the wallet cancelled or replaced with another one never reads as confirmed.
- **Files open in the app** (`components/attachment-display`): the policy or a proof under its own name,
  fitted to the width of the screen, with its versions. The page under it is hidden, not unmounted, so
  search, filters and place are there on return.

## Launch page

- A launch card reads top to bottom: family and name, one "For …" eyebrow, the 28px verdict on the
  money, the two-lane drawing, two check-glyph lines, then a foot that holds the radio pill on both
  cards at all times. Choosing only adds the primary button beside the pill (on phones, on a line
  of its own), so on desktop choosing shifts nothing. Each element says the fate once: the verdict
  states it, the drawing names the events, the lines explain them. No figures and no minimums.

## Submit page and list wizards

- **Laid out like a checkout.** Left, what is being asked: the rule that decides whether the deposit
  comes back, with the policy beside it, then one field per column, its help above it. Right, kept in
  view, what it comes to: the entry as the list will read it (`pages/submit-item/entry-preview.tsx`), the
  deposit as a bar split into its two parts, the challenge period drawn in days, and the button.
- **The title names the list** ("Submit a token to Kleros Tokens"), with the way back to it above.
- **The form reads the contract** (`pages/submit-item/contract-note.tsx`): a network with no contract at
  that address says so while it can still be put right, and a token's own name, symbol and decimals are
  offered, never filled in unasked. A pasted explorer link becomes its address and network.
- **The button is not disabled for a missing field.** It goes to the first one and says what is missing. It
  is disabled only while something is running.
- **The submit page keeps a draft** (`pages/submit-item/draft.ts`): what was typed stays in the
  tab (per list, and per the values the form starts from, so a resubmission's prefill is never
  replaced) through a reload, another chain picked in the app bar or a trip elsewhere in the app,
  until the entry is sent, Cancel is confirmed or the form is cleared. Text only: a picked file is
  never kept. A form that reopens from a draft says so in one muted line under its label
  ("Restored the tag you started.", adding "; choose its files again" when a file was not kept),
  with a quiet "Clear form" text action styled as the factory review's Edit.
- A wizard's action bar moves one step per click, never two on a double click: the next step's
  button can sit under the pointer (on phones the bar sticks to the bottom of the screen).
- **Atlas takes 5 uploads a minute per wallet.** Deploying a list again uploads only the files that
  changed since the last attempt (`utils/upload-once.ts`), so a deploy cancelled in the wallet goes
  through when sent again at once. An upload refused over the limit says "Uploads are limited to 5
  a minute per wallet. Wait a minute, then try again." (`isUploadLimit`), never Atlas's own
  "ThrottlerException".

## Lists

- **The header is short** (`components/curate/registry-header.tsx`): what the list is, two or three facts in
  a line ("Challengers won 72% · 185 of 258", the challenge period), the one thing to do with its exact
  deposit, and the policy. Most people come for the entries, and they start on the first screen.
- **Why an entry here matters** is one line under the description (`components/curate/list-use.tsx`): who
  reads the list, each name linked to its source, and the PNK its curators were paid in the last month
  Kleros published, linked to rewards.kleros.io. A list nobody is known to read says nothing.
- **The counts are the tabs** (`components/curate/view-tabs.tsx`, `components/curate/list-views.ts`): every
  entry, open to challenge, in court, registered, off the list, each with its number and each opening
  what it counts. They set the same status filters in the URL as before, so an old link still opens. A
  rate is stated from ten rulings on (`utils/percent.ts`).
- **The table** (`components/curate/entry-list.tsx`) opens with the entry's name and logo, then its status
  with the time left, then the list's own columns, each given the room its values need
  (`components/curate/entry-columns.ts`): an address whole where it fits, a commit hash by its ends, a
  chain id by the network's name. On a phone an entry is one row. Table or cards is the reader's
  choice.
- **One toolbar** (`components/curate/registry-toolbar.tsx`): the search, which says how many entries match,
  the networks, Export CSV, the order, the layout and the sensitive-content switch. Where the row has no
  room for the last two they wait in Display. Sensitive entries show by default; the reader's choice is
  kept.
- **Export CSV** (the Scout review's export; `registry-export.ts`) sits in the toolbar next to the
  filters it follows (Fortunato, 14 Dec: out of the list header, where it went unseen): after the
  Network menu, a 38px hairline pill as it is (the quiet SelectMenu trigger,
  the secondary button's look), a muted download glyph before "Export CSV". It writes
  every entry the toolbar's filters and search match, on every page: the same statuses, networks,
  previously-disputed choice, sort and search. A long Standard list's search runs on the indexer,
  as the page's does, and the file holds every match (the page shows the first 100); a search the
  page runs in the browser runs over every entry read. The columns are the list's own fields in
  its order, then Status (Standard: the filter words, singular, "Challenged submission"; Stake:
  Listed, Disputed, Off the list), the time the list sorts by in UTC, named as the entry page
  names it ("Last request" on Standard, "Submitted or reincluded" on Stake), Entry ID and Entry
  page; images and files as gateway links. An entry the indexer kept no fields for is read from
  its own file, as the page reads it (4 of Kleros Tokens' 7,346). A value starting with =, +, -,
  @, a tab or a line break gets a leading apostrophe, so a spreadsheet never runs it. Standard
  lists are read from Envio in pages of 1,000, six to a request, in the background lane, the first
  request sized from the filters' count (Kleros Tokens, 7,346 entries, is two requests); Stake
  lists from their subgraph a page at a time. A page that fails is asked once more; a walk that
  still fails writes no file and says so. The app's toast says "Exporting {list}…", then
  "Exported 7,346 entries." with the file's name under it (`kleros-tokens-2026-12-12.csv`, the
  local day). While it runs the pill reads "Exporting…" and is busy, not disabled, so keyboard
  focus stays on it; both labels share one cell, so its width never changes and nothing beside it
  moves. It is there from the first paint, not added when the list arrives, but until the list's
  name and columns are in it is muted and a press does nothing, so no file goes out unnamed (on
  Stake, a first failed read of the columns frees it: the page's own labels stand in, as on
  screen). One logic for every list.
- **Network** is a menu on any list whose first identifying column is a rich address
  (`registry-shared-network.ts`), Standard and Stake alike: the networks the app can name, several at
  once, kept in the URL as `?network=eip155:8453,eip155:137`. It is a prefix match on the entry's `key0`
  added to the query the page already sends, so it costs no request. The counters cannot split by
  network, so while it is on the count reads as a floor ("40 of 40+").
- Pagination's jump field is a page pill (pill radius, surface fill, inner hairline), as wide as
  the last page's chip and at least 32px, right of the last ellipsis.

## Address page

`/address/:address` is one page for a contract and for a curator.

- **"On the lists" comes first** (`pages/address/listed.tsx`): every entry on a Standard list that names
  the address, by list, with its network and its status. The list with the fewest entries leads: a name
  tag says what a contract is, and the hundred sites that use it follow. Five per list, then "Show all".
- **An address on no list** gets the way onto one: "Submit it to a list" opens the choice of lists that
  take a contract, with the address filled in. Its network is filled in only when every entry agrees on
  one; a guess could cost a deposit.
- "Not on Curate yet" is said only once every read answered, the lists' included.
- An address that acted on Curate has its record below, as follows.

## Curator profile

- **One panel says who this is** (`pages/address/head.tsx`, `pages/address/record.tsx`): the address whole,
  what it is on Curate and since when, then a column for each thing it can do (submissions, challenges,
  removals, jury seats) with how many, what came of them as a bar to scale with every outcome named, and
  the badge it earned. A count opens the actions behind it.
- **When it was active** is a column chart. The range opens on the shortest one that holds the whole
  history, and is kept in `?range=` when another is picked.
- **Every action, not the latest 120.** The page reads the whole history, so a figure, its tab and the rows
  under it always agree. A row leads with the entry, then the address it is about, its list, what came
  of it and when. The lists the address works on stand as chips where there is room, else in a menu.
  Search, filters, page and range are all in the URL.
- 20 actions to a page, 10 on a phone.
- **Medals** (`components/curate/curator-medal.tsx`): each badge is a small faceted medal in the language of
  the Kleros Verified seal, with its own outline and glyph: Librarian a hexagon and books (submissions),
  Sheriff a shield and a star (challenges), Maintainer an octagon and a broom (removal requests), Juror on
  Curate a round milled seal and the scales. Earned, it carries its level; unearned, it is recessed and
  quiet.
- **Levels** (`pages/address/levels.ts`; ten since the owner's note before launch that
  some curators had reached the top of five): ten per badge, earned from level 1. The owner fixed
  level 2 for two of them (Librarian at 5 submissions, Sheriff at 2 challenges); levels 3 to 5
  come from the indexers' own counts (Standard lists on Ethereum and Gnosis, the court index's
  seats in Curate disputes, read 2026-11-19), so a level is about as hard on every badge: of those
  who did the thing once, about half or more reach level 2, a quarter to two fifths level 3, one in
  six level 4, one in twelve to twenty level 5. Levels 6 to 10 ask for 2, 5, 10, 20 and 50 times
  level 5, so every badge keeps those proportions and each level asks about twice the one before.
  Read again on 2026-11-24, one in twenty to fifty reach level 6, and the busiest address on each
  badge stands at level 6 to 8, where five levels had left 35 badges at the top. The profile reads
  up to 30,000 Standard requests per chain, so the Librarian's 25,000 can be counted on one chain,
  and up to 10,000 drawn seats. "All chains" counts the mainnets only (Sepolia shows its own
  counts when picked). A badge's bar runs from its level's threshold to the next.

  | Level                         | 1   | 2   | 3   | 4   | 5   | 6     | 7     | 8     | 9      | 10     |
  | ----------------------------- | --- | --- | --- | --- | --- | ----- | ----- | ----- | ------ | ------ |
  | Librarian (submissions)       | 1   | 5   | 25  | 100 | 500 | 1,000 | 2,500 | 5,000 | 10,000 | 25,000 |
  | Sheriff (challenges)          | 1   | 2   | 5   | 20  | 50  | 100   | 250   | 500   | 1,000  | 2,500  |
  | Maintainer (removal requests) | 1   | 2   | 10  | 25  | 100 | 200   | 500   | 1,000 | 2,000  | 5,000  |
  | Juror on Curate (seats)       | 1   | 5   | 10  | 25  | 100 | 200   | 500   | 1,000 | 2,000  | 5,000  |

- **Quiet addresses.** An address with no action in scope gets no row of zeros and no boxed empty
  state, only its identity and one muted line. The line says there is no submission,
  removal or challenge in scope and names what could not be read. The eyebrow and the document
  title name the address's roles across all chains ("Curator · Juror", "Governor"), or "Address"
  with none, and wait as a skeleton until the profile, the governance scan and the jury read have
  settled, so nothing shows and then relayouts.
- **Governed lists** are rows with the governor's controls. Entries is the list's whole total, the same as
  the list header and Browse; the facts sit in fixed columns so they align down the list.

## Guide

- **Two readers.** The guide teaches people how Curate works and hands builders the skill for
  their agents (the footer's link reads "Guide & Skills"). The skill is offered in the hero as one
  row, "For AI agents", whose one action, "Get the skill", jumps to its section; the prompt is copied
  where it is shown.
- **A section is headed by its name in the side menu**, with one line under it. No numbers, no eyebrows.
- **"Agents and skills" is the second section**, right after the lifecycle whose rules it follows.
  Cross-references go by name (`SeeLinks`), so the sections can move freely.
- **The skill is served from `public/skills/kleros-curate/`.** Its references redirect to
  kleros/kleros-skills (`public/_redirects`), except a copy kept here where upstream is wrong for
  this app: `verify-your-list.md`, whose Gnosis row upstream still names the list of lists Kleros
  replaced on 17 Nov 2026. `src/pages/guide/agent-files.test.ts` holds every agent file to the
  app's list-of-lists config; drop the copy once upstream names the current list.

## Landing page

`landing/index.html` and `public/landing/`: a static page under the app's own sky, palette and type. Its
title, figures and rules for data are under Data rules. Labels are sentence case, sections are headed by
what they are about, and the lists it names show their real logos. Under the hero it says who reads the
lists, as the dashboard does (a unit test holds the two to the same logos and sources).

# Do's and Don'ts

- Do lead with the entry, a number or a drawing; do label every drawing with its measure and period.
- Do show deposits as a total and say when they come back. The breakdown belongs where the money is
  committed: the submit page's panel and the dialog that signs.
- Do show a whole address wherever somebody has to verify one.
- Do say when a read failed, and offer to try again.
- Do say who reads a list, with a source somebody can open. Don't name a product without one.
- Do order what waits for a decision by what changed last; offer the deadline as a choice.
- Don't stack panels inside panels; separate with space and hairlines.
- Don't put an outline around something that cannot be pressed.
- Don't light what says nothing (see Light): no glowing text, no halo on a settled status, no second
  lit panel.
- Don't use gauges, grids as backgrounds, emoji, exclamation marks, hype
  words, thin editorial type, decorative charts, or icon-in-a-coloured-square tiles.
- Don't draw a generic icon where a real logo exists.
