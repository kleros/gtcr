import React, { useEffect, useState } from 'react'
import styled, { keyframes } from 'styled-components'
import { toGatewayUrl } from 'utils/image-guard'
import { useCheckedImage } from 'hooks/use-checked-image'
import {
  ImageNotPreviewedLabel,
  isKnownImage,
} from 'components/image-not-previewed'
import { mediaUrl } from './view'
import {
  inkPlate,
  NO_PLATE,
  sampleInk,
  type Ink,
} from 'components/curate/logo-ink'

/*
 * A list's or an entry's picture. The image fades into its tile once it has
 * loaded. The fallback is for a list with none, or none that loads; a slow
 * gateway shows it too, after a moment, rather than an empty tile. Several sources can be given (an entry's own image, then its list's
 * logo): when one fails the next is tried, and the fallback stays only when
 * none loads.
 *
 * The fallback is the Kleros icosahedron (the theme menu's projection) cut
 * as a gem and lit from an angle picked from the address, in one of the
 * theme's three edge hues, so lists without a logo still differ from their
 * neighbours. It stands for "a Curate list with no logo of its own"; the
 * row next to it names the list.
 *
 * Logos are drawn whole. A logo whose ink is lost on the tile (black strokes
 * on a transparent ground in a dark theme, white ones in the light theme)
 * gets a contrasting plate: the image is sampled once on a small canvas.
 * The gateway answers with CORS headers, so the sample is allowed; a host
 * that does not is loaded again without CORS and keeps the plain tile.
 *
 * The image is an <img>, never a CSS url(): logo URIs come from metadata
 * that any list creator controls.
 */

/* ---------- The gem ---------- */

// Icosahedron down a three-fold axis, in a 24 unit box: the hexagon
// outline, the front face, and the nine edges joining them.
const HEX = [
  [12, 2.5],
  [20.2, 7.25],
  [20.2, 16.75],
  [12, 21.5],
  [3.8, 16.75],
  [3.8, 7.25],
] as const
const FRONT = [
  [12, 7],
  [16.4, 14.6],
  [7.6, 14.6],
] as const

type Point = readonly [number, number]

// The ten faces in view: the front one, the three that share an edge with
// it, and the six that reach the outline.
const FACETS: Point[][] = [
  [FRONT[0], FRONT[1], FRONT[2]],
  [FRONT[0], FRONT[1], HEX[1]],
  [FRONT[1], FRONT[2], HEX[3]],
  [FRONT[2], FRONT[0], HEX[5]],
  [FRONT[0], HEX[0], HEX[1]],
  [FRONT[0], HEX[5], HEX[0]],
  [FRONT[1], HEX[1], HEX[2]],
  [FRONT[1], HEX[2], HEX[3]],
  [FRONT[2], HEX[3], HEX[4]],
  [FRONT[2], HEX[4], HEX[5]],
]

const pathOf = (points: readonly Point[]) =>
  `M${points.map((point) => point.join(' ')).join('L')}Z`

const FACET_PATHS = FACETS.map(pathOf)
const OUTLINE = pathOf(HEX)
const WIRE = [
  pathOf(FRONT),
  ...[
    [0, 0],
    [0, 1],
    [0, 5],
    [1, 1],
    [1, 2],
    [1, 3],
    [2, 3],
    [2, 4],
    [2, 5],
  ].map(
    ([front, corner]) => `M${FRONT[front].join(' ')}L${HEX[corner].join(' ')}`,
  ),
].join('')

/** Each face's direction from the centre (unit vector), null for the front. */
const FACET_DIRECTIONS = FACETS.map((points) => {
  const x = points.reduce((sum, [px]) => sum + px, 0) / 3 - 12
  const y = points.reduce((sum, [, py]) => sum + py, 0) / 3 - 12
  const length = Math.hypot(x, y)
  return length < 1 ? null : ([x / length, y / length] as const)
})

const HUES = ['--mark-1', '--mark-2', '--mark-3'] as const

/** A small stable number from an address or id (FNV-1a). */
const hash = (seed: string): number => {
  let value = 0x811c9dc5
  for (let index = 0; index < seed.length; index += 1) {
    value ^= seed.charCodeAt(index)
    value = Math.imul(value, 0x01000193)
  }
  return value >>> 0
}

/** The gem's hue and light angle (degrees, 0 at twelve o'clock) for a seed. */
const gemOf = (seed: string) => {
  const value = hash(seed.toLowerCase())
  return {
    hue: HUES[value % HUES.length],
    angle: (value >>> 4) % 360,
  }
}

const Gem = ({ seed, size }: { seed: string; size: number }) => {
  const { hue, angle } = gemOf(seed)
  const radians = (angle * Math.PI) / 180
  const light = [Math.sin(radians), -Math.cos(radians)] as const
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      {FACET_PATHS.map((d, index) => {
        const direction = FACET_DIRECTIONS[index]
        // Faces turned to the light are bright, the far side stays dark.
        const facing = direction
          ? (direction[0] * light[0] + direction[1] * light[1] + 1) / 2
          : 0.5
        return (
          <path
            key={d}
            d={d}
            fill={`var(${hue})`}
            fillOpacity={0.06 + 0.84 * facing ** 1.8}
          />
        )
      })}
      <path
        d={WIRE}
        stroke="var(--color-text)"
        strokeOpacity="0.24"
        strokeWidth="0.6"
        strokeLinejoin="round"
      />
      <path
        d={OUTLINE}
        stroke={`color-mix(in srgb, var(${hue}) 72%, var(--color-text))`}
        strokeWidth="1"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/* ---------- Tile ---------- */

const late = keyframes`
  from { opacity: 0; }
`

const Tile = styled.span<{ $size: number; $radius: number }>`
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: ${({ $size }) => $size}px;
  height: ${({ $size }) => $size}px;
  overflow: hidden;
  border: 1px solid var(--glass-border);
  border-radius: ${({ $radius }) => $radius}px;
  background-color: var(--color-raised);
  box-shadow: inset 0 1px 0 var(--glass-highlight);
  transition: background-color 220ms cubic-bezier(0.2, 0.8, 0.2, 1);

  /* The plate, when the logo's ink is lost on the tile (logo-ink). */
  ${inkPlate}

  > svg {
    transition: opacity 180ms cubic-bezier(0.2, 0.8, 0.2, 1);
  }

  &[data-waiting] > svg {
    animation: ${late} 240ms ease 1200ms both;
  }

  &[data-loaded] > svg {
    opacity: 0;
  }

  img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
    padding: ${({ $size }) => Math.max(2, Math.round($size * 0.1))}px;
    opacity: 0;
    transition: opacity 220ms cubic-bezier(0.2, 0.8, 0.2, 1);
  }

  img[data-loaded='true'] {
    opacity: 1;
  }

  @media (prefers-reduced-motion: reduce) {
    &,
    > svg,
    img {
      transition: none;
    }
  }
`

type Attempt = {
  /** The sources this attempt belongs to; new sources start over. */
  key: string
  index: number
  /** Loaded with CORS, so the image can be sampled. */
  cors: boolean
  status: 'loading' | 'loaded'
  ink: Ink
}

const start = (key: string): Attempt => ({
  key,
  index: 0,
  cors: true,
  status: 'loading',
  ink: NO_PLATE,
})

export const Avatar = ({
  uri,
  seed,
  size = 44,
  radius,
  style,
  className,
}: {
  /**
   * Image URIs as stored (IPFS path, ipfs://, bare CID or https), tried in
   * order: an entry's image, then its list's logo.
   */
  uri?: string | null | Array<string | null | undefined>
  /** Address that picks the gem's hue and light. */
  seed: string
  size?: number
  radius?: number
  style?: React.CSSProperties
  className?: string
}) => {
  const sources = [
    ...new Set(
      (Array.isArray(uri) ? uri : [uri])
        .map((value) => toGatewayUrl(mediaUrl(value)))
        .filter((value): value is string => !!value),
    ),
  ]
  const key = sources.join('\n')
  const [stored, setAttempt] = useState<Attempt>(() => start(key))
  const attempt = stored.key === key ? stored : start(key)
  const src = sources[attempt.index]
  const image = useCheckedImage(src ?? null)
  const checked = image.status === 'ready' ? image.src : undefined
  const loaded = !!checked && attempt.status === 'loaded'
  // A picture is on its way. The gem says "no logo", so it comes only when
  // the picture is slow, and does not flash in front of every logo there is.
  const waiting = !!src && !loaded
  // Every source was refused or failed to decode, and at least one was given.
  const notPreviewed =
    !src && (Array.isArray(uri) ? uri : [uri]).some(isKnownImage)
  const { hue, angle } = gemOf(seed)
  const radians = (angle * Math.PI) / 180

  const onError = () =>
    setAttempt(
      attempt.cors
        ? // A host without CORS headers: load it again without CORS.
          { ...attempt, cors: false, status: 'loading' }
        : { ...attempt, index: attempt.index + 1, cors: true },
    )

  // A source the check refuses is passed over like one that fails to load.
  const refused = !!src && image.status === 'failed'
  useEffect(() => {
    if (refused)
      setAttempt({ ...attempt, index: attempt.index + 1, cors: true })
  }, [refused, attempt])

  const onLoad = (event: React.SyntheticEvent<HTMLImageElement>) =>
    setAttempt({
      ...attempt,
      status: 'loaded',
      ink: attempt.cors ? sampleInk(event.currentTarget) : NO_PLATE,
    })

  return (
    <Tile
      ref={image.ref}
      aria-hidden={!notPreviewed || undefined}
      className={className}
      $size={size}
      $radius={radius ?? (size >= 40 ? 12 : size >= 30 ? 9 : 7)}
      data-loaded={loaded || undefined}
      data-waiting={waiting || undefined}
      data-ink-dark={(loaded && attempt.ink.dark) || undefined}
      data-ink-light={(loaded && attempt.ink.light) || undefined}
      style={{
        // The tile is tinted on the side the gem's light comes from; a
        // loaded image sits on the plain tile (or its plate).
        backgroundImage:
          loaded || waiting || notPreviewed
            ? 'none'
            : `radial-gradient(110% 110% at ${Math.round(
                50 + 50 * Math.sin(radians),
              )}% ${Math.round(
                50 - 50 * Math.cos(radians),
              )}%, color-mix(in srgb, var(${hue}) 28%, transparent), transparent 64%)`,
        ...style,
      }}
    >
      {notPreviewed ? (
        <ImageNotPreviewedLabel side={size} />
      ) : (
        <Gem seed={seed} size={Math.round(size * 0.7)} />
      )}
      {checked && (
        <img
          key={`${checked}|${attempt.cors}`}
          src={checked}
          alt=""
          crossOrigin={attempt.cors ? 'anonymous' : undefined}
          data-loaded={loaded}
          onLoad={onLoad}
          onError={onError}
        />
      )}
    </Tile>
  )
}
