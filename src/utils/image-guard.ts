const IPFS_GATEWAY =
  process.env.REACT_APP_IPFS_GATEWAY || 'https://cdn.kleros.link'

export const IMAGE_LIMITS = {
  maxSide: 8192,
  maxPixels: 50_000_000,
  maxBytes: 20_000_000,
  // Some decoders do per-frame work that grows faster than linearly, so frames are capped on their own too.
  maxFrames: 1000,
  headBytes: 65_536,
}

export type ImageLimits = typeof IMAGE_LIMITS

export interface ImageInfo {
  format: 'png' | 'jpeg' | 'gif' | 'webp' | 'svg'
  width: number
  height: number
  frames: number
}

const GATEWAY_ORIGIN = new URL(IPFS_GATEWAY).origin
// A CIDv0, or a CIDv1 in any common multibase (base32, base36, base58btc, base16, either case). Letters and digits
// only: the gateway resolves the CID itself, and the segment check in toGatewayUrl keeps the path under it.
const CID = /^(Qm[1-9A-HJ-NP-Za-km-z]{44}|[bBfFkKzZ][0-9A-Za-z]{40,})$/

/** Returns `<gateway>/ipfs/<cid>[/path]` for IPFS references, or null for anything else. */
export const toGatewayUrl = (value: unknown): string | null => {
  if (typeof value !== 'string' || value.length === 0) return null
  let path = value.trim()
  if (path.startsWith('ipfs://')) path = `/ipfs/${path.slice(7)}`
  else if (path.startsWith('ipfs/')) path = `/${path}`
  else if (/^https:\/\//i.test(path))
    try {
      path = new URL(path).pathname
    } catch {
      return null
    }
  // A query or fragment never names another file on the gateway (`?filename=` only names the download).
  path = path.replace(/[?#].*$/, '')
  // The legacy double prefix that older NFT collections use.
  if (path.startsWith('/ipfs/ipfs/')) path = path.slice(5)
  // An encoded slash or backslash could be decoded by a server into a different path.
  if (/%(?:2f|5c)/i.test(path)) return null
  const match = /^\/ipfs\/([^/?#]+)(\/[^?#]*)?$/.exec(path)
  if (!match || !CID.test(match[1])) return null
  const url = new URL(path, GATEWAY_ORIGIN)
  const segments = url.pathname.split('/')
  return url.origin === GATEWAY_ORIGIN &&
    segments[1] === 'ipfs' &&
    segments[2] === match[1]
    ? url.href
    : null
}

const u32 = (b: Uint8Array, i: number) =>
  ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0
const u16le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8)
const u32le = (b: Uint8Array, i: number) =>
  (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0
const u24le = (b: Uint8Array, i: number) =>
  b[i] | (b[i + 1] << 8) | (b[i + 2] << 16)
const ascii = (b: Uint8Array, i: number, n: number) =>
  String.fromCodePoint(...[...b.subarray(i, i + n)])
/** Compares four bytes with an ASCII tag without allocating, since chunk walks can run over megabytes. */
const isTag = (b: Uint8Array, i: number, tag: string) =>
  b[i] === tag.codePointAt(0) &&
  b[i + 1] === tag.codePointAt(1) &&
  b[i + 2] === tag.codePointAt(2) &&
  b[i + 3] === tag.codePointAt(3)

const png = (b: Uint8Array): ImageInfo | null => {
  if (b.length < 24 || u32(b, 0) !== 0x89504e47 || ascii(b, 12, 4) !== 'IHDR')
    return null
  let frames = 0
  for (let i = 8; i + 8 <= b.length; ) {
    // Decoders skip an invalid acTL (bad length, zero frames or bad CRC) and use the next one, so a PNG must have
    // at most one acTL, and it must be well formed.
    if (isTag(b, i + 4, 'acTL')) {
      if (frames || i + 12 > b.length || u32(b, i) !== 8 || u32(b, i + 8) === 0)
        return null
      frames = u32(b, i + 8)
    }
    if (isTag(b, i + 4, 'IDAT')) break
    i += 12 + u32(b, i)
  }
  frames = Math.max(1, frames)
  return { format: 'png', width: u32(b, 16), height: u32(b, 20), frames }
}

const isJpegFrameHeader = (m: number) =>
  m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc

const MALFORMED = -1
// Another walk already went through this byte, so the rest of this walk would repeat it.
const MERGED = -2

/**
 * Walks JPEG markers the way libjpeg does, from `start` (just past an SOI): bytes up to the next 0xFF that starts a
 * marker are skipped (stray bytes, 0xFF fill, 0xFF00), SOI, TEM and RSTn stand alone, and EOI ends the walk. `visit`
 * returns false to stop. Returns the index just past EOI (or the length, if the bytes end first), the index of the
 * marker `visit` stopped at, or MALFORMED for a segment length below 2 or a reserved marker, which decoders reject.
 * With `seen`, every byte the walk reads is marked, and it returns MERGED on a byte already marked. The size reader and
 * the structure check both use it, so they always see the same segments.
 */
const walkJpeg = (
  b: Uint8Array,
  visit: (marker: number, at: number) => boolean,
  start = 2,
  seen?: Uint8Array,
): number => {
  for (let i = start; i + 1 < b.length; ) {
    if (seen) {
      if (seen[i]) return MERGED
      seen[i] = 1
    }
    if (b[i] !== 0xff || b[i + 1] === 0x00 || b[i + 1] === 0xff) {
      i++
      continue
    }
    const m = b[i + 1]
    if (m === 0xd9) return i + 2
    if (!visit(m, i)) return i
    // Reserved markers: inside a restart interval, decoders resync past them without reading a length.
    if (m >= 0x02 && m <= 0xbf) return MALFORMED
    if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) {
      i += 2
      continue
    }
    // The bytes end inside the segment's length.
    if (i + 3 >= b.length) return b.length
    const length = (b[i + 2] << 8) | b[i + 3]
    if (length < 2) return MALFORMED
    i += 2 + length
  }
  return b.length
}

const jpeg = (b: Uint8Array): ImageInfo | null => {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null
  let info: ImageInfo | null = null
  const end = walkJpeg(b, (m, i) => {
    if (!isJpegFrameHeader(m)) return true
    if (i + 9 <= b.length)
      info = {
        format: 'jpeg',
        height: (b[i + 5] << 8) | b[i + 6],
        width: (b[i + 7] << 8) | b[i + 8],
        frames: 1,
      }
    return false
  })
  return end >= 0 ? info : null
}

// Counts image descriptors by walking GIF blocks; a byte scan miscounts because 0x2C occurs inside LZW data.
const gif = (b: Uint8Array): ImageInfo | null => {
  if (b.length < 13 || !ascii(b, 0, 6).startsWith('GIF8')) return null
  const skipSubBlocks = (start: number) => {
    let i = start
    while (i < b.length && b[i] !== 0) i += b[i] + 1
    return i + 1
  }
  let i = 13 + (b[10] & 0x80 ? 3 << ((b[10] & 7) + 1) : 0)
  let frames = 0
  let width = u16le(b, 6)
  let height = u16le(b, 8)
  while (i < b.length) {
    const block = b[i]
    if (block === 0x2c) {
      if (i + 10 > b.length) break
      frames++
      // Decoders grow the canvas to fit a frame larger than the logical screen.
      width = Math.max(width, u16le(b, i + 1) + u16le(b, i + 5))
      height = Math.max(height, u16le(b, i + 3) + u16le(b, i + 7))
      const packed = b[i + 9]
      i = skipSubBlocks(i + 11 + (packed & 0x80 ? 3 << ((packed & 7) + 1) : 0))
    } else if (block === 0x21) {
      // Decoders read a graphic control extension as 4 bytes whatever its length byte says.
      if (b[i + 1] === 0xf9 && b[i + 2] !== 4) return null
      // Some decoders read a looping application block's data as at least 3 bytes, so only the standard shape passes.
      if (
        b[i + 1] === 0xff &&
        (b[i + 2] !== 11 ||
          (i + 14 < b.length && b[i + 14] !== 3 && b[i + 14] !== 0))
      )
        return null
      i = skipSubBlocks(i + 2)
    } else break
  }
  return { format: 'gif', width, height, frames: Math.max(1, frames) }
}

const webp = (b: Uint8Array): ImageInfo | null => {
  if (b.length < 30 || ascii(b, 0, 4) !== 'RIFF' || ascii(b, 8, 4) !== 'WEBP')
    return null
  const kind = ascii(b, 12, 4)
  if (kind === 'VP8X') {
    const frames = b[20] & 0x02 ? countWebpFrames(b) : 1
    return {
      format: 'webp',
      width: u24le(b, 24) + 1,
      height: u24le(b, 27) + 1,
      frames,
    }
  }
  if (kind === 'VP8L') {
    const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24)
    return {
      format: 'webp',
      width: (bits & 0x3fff) + 1,
      height: ((bits >>> 14) & 0x3fff) + 1,
      frames: 1,
    }
  }
  if (kind === 'VP8 ')
    return {
      format: 'webp',
      width: u16le(b, 26) & 0x3fff,
      height: u16le(b, 28) & 0x3fff,
      frames: 1,
    }
  return null
}

// Animated WebP stores one ANMF chunk per frame.
/**
 * libwebp reads an ANMF only up to its image sub-chunk and parses what follows as more top-level chunks. So a frame
 * must be an optional ALPH then one VP8 or VP8L sub-chunk that ends exactly at the ANMF's declared end, leaving no room
 * for hidden frames.
 */
const isPlainWebpFrame = (
  b: Uint8Array,
  start: number,
  end: number,
): boolean => {
  let j = start
  if (j + 8 <= end && isTag(b, j, 'ALPH')) {
    const size = u32le(b, j + 4)
    j += 8 + size + (size & 1)
  }
  if (j + 8 > end || !(isTag(b, j, 'VP8 ') || isTag(b, j, 'VP8L'))) return false
  const size = u32le(b, j + 4)
  const imageEnd = j + 8 + size
  return imageEnd === end || imageEnd + (size & 1) === end
}

/** `complete` is false for the head check, which may cut the last frame; the full body must have no cut frame. */
const countWebpFrames = (b: Uint8Array, complete = false): number => {
  let frames = 0
  for (let i = 12; i + 8 <= b.length; ) {
    const size = u32le(b, i + 4)
    if (isTag(b, i, 'ANMF')) {
      frames++
      const cut = i + 8 + size > b.length
      if (cut ? complete : !isPlainWebpFrame(b, i + 8 + 16, i + 8 + size))
        return Infinity
    }
    i += 8 + size + (size & 1)
  }
  return Math.max(1, frames)
}

const svg = (b: Uint8Array): ImageInfo | null => {
  const text = new TextDecoder()
    .decode(b.subarray(0, 512))
    .trimStart()
    .toLowerCase()
  return text.startsWith('<svg') ||
    (text.startsWith('<?xml') && text.includes('<svg'))
    ? { format: 'svg', width: 0, height: 0, frames: 1 }
    : null
}

/** Reads format and declared size from the first bytes of an image file. */
export const readImageSize = (bytes: Uint8Array): ImageInfo | null =>
  png(bytes) ?? jpeg(bytes) ?? gif(bytes) ?? webp(bytes) ?? svg(bytes)

export const isAllowedSize = (
  info: ImageInfo | null,
  limits: ImageLimits = IMAGE_LIMITS,
): boolean => {
  if (!info) return false
  // SVG is refused: no header check can bound what it draws or embeds.
  if (info.format === 'svg') return false
  const { width, height, frames } = info
  return (
    width > 0 &&
    height > 0 &&
    width <= limits.maxSide &&
    height <= limits.maxSide &&
    frames <= limits.maxFrames &&
    width * height * frames <= limits.maxPixels
  )
}

const concat = (chunks: Uint8Array[], total: number) => {
  const out = new Uint8Array(total)
  let offset = 0
  for (const c of chunks) {
    out.set(c, offset)
    offset += c.length
  }
  return out
}

const isGatewayUrl = (url: string) => toGatewayUrl(url) === url
const isJpegStart = (b: Uint8Array) => b[0] === 0xff && b[1] === 0xd8

/** Head check: the info, false to reject, or null when undecided (a JPEG's size can sit after large metadata). */
const checkHead = (
  head: Uint8Array,
  limits: ImageLimits,
): ImageInfo | null | false => {
  const info = readImageSize(head)
  if (!info) return isJpegStart(head) ? null : false
  return isAllowedSize(info, limits) ? info : false
}

type Body = { bytes: Uint8Array; headInfo: ImageInfo | null }

const readCapped = async (
  reader: ReadableStreamDefaultReader<Uint8Array>,
  limits: ImageLimits,
): Promise<Body | null> => {
  const chunks: Uint8Array[] = []
  let total = 0
  let headInfo: ImageInfo | null = null
  let headDone = false
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return { bytes: concat(chunks, total), headInfo }
    chunks.push(value)
    total += value.length
    if (!headDone && total >= limits.headBytes) {
      headDone = true
      const head = checkHead(
        concat(chunks, total).subarray(0, limits.headBytes),
        limits,
      )
      if (head === false) return null
      headInfo = head
    }
    if (total > limits.maxBytes) return null
  }
}

const MAX_JPEG_SCANS = 32

/**
 * Where the image whose SOI ends at `start` ends (just past its EOI), or MALFORMED unless it has exactly one frame
 * header and at most MAX_JPEG_SCANS scans. Decoders differ on which of several frame headers they use, and each
 * progressive scan is another full pass over the image.
 */
const plainJpegEnd = (b: Uint8Array, start = 2): number => {
  let frames = 0
  let scans = 0
  const end = walkJpeg(
    b,
    (m) => {
      if (isJpegFrameHeader(m)) frames++
      if (m === 0xda) scans++
      return frames <= 1 && scans <= MAX_JPEG_SCANS
    },
    start,
  )
  return end >= 0 && frames === 1 && scans <= MAX_JPEG_SCANS ? end : MALFORMED
}

/** A frame header libjpeg accepts is 8 bytes plus 3 per component, for 1 to 4 components. */
const frameAt = (b: Uint8Array, i: number): ImageInfo | null => {
  if (i + 10 > b.length) return null
  const length = (b[i + 2] << 8) | b[i + 3]
  const components = b[i + 9]
  if (components < 1 || components > 4 || length !== 8 + 3 * components)
    return null
  return {
    format: 'jpeg',
    height: (b[i + 5] << 8) | b[i + 6],
    width: (b[i + 7] << 8) | b[i + 8],
    frames: 1,
  }
}

/**
 * The image a decoder would read from `b` (which starts at an SOI): its first frame header, where that header is, and
 * whether the image keeps to the first image's structure rules. No frame when libjpeg would refuse to decode it.
 */
const storedJpeg = (b: Uint8Array) => {
  let frame: ImageInfo | null = null
  let at = -1
  let frames = 0
  let scans = 0
  const end = walkJpeg(b, (m, i) => {
    if (isJpegFrameHeader(m) && ++frames === 1) {
      frame = frameAt(b, i)
      at = i
      if (!frame) return false
    }
    if (m === 0xda) scans++
    return frames <= 1 && scans <= MAX_JPEG_SCANS
  })
  const plain = end >= 0 && frames === 1 && scans <= MAX_JPEG_SCANS
  return { frame: frame as ImageInfo | null, at, plain }
}

// Cameras store a gain map or a second view; more than this is not a photo.
const MAX_STORED_JPEGS = 4
// A camera writes one MPF segment.
const MAX_MPF_SEGMENTS = 4

// An APP2 segment whose data starts with the signature "MPF\0".
const isMpfSegment = (b: Uint8Array, i: number) =>
  b[i] === 0xff &&
  b[i + 1] === 0xe2 &&
  b[i + 4] === 0x4d &&
  b[i + 5] === 0x50 &&
  b[i + 6] === 0x46 &&
  b[i + 7] === 0

/**
 * The [data offset, size] of every image but the first in the MPF segment at `i` (CIPA DC-007: a TIFF header after
 * "MPF\0", an index IFD whose 0xB001 tag gives the number of images and whose 0xB002 tag points to 16-byte entries).
 * Offsets count from that TIFF header. Read loosely: anything that does not fit gives no entries.
 */
const mpfEntries = (b: Uint8Array, i: number): Array<[number, number]> => {
  const h = i + 8
  if (h + 8 > b.length) return []
  const little = b[h] === 0x49 && b[h + 1] === 0x49
  const u16 = (k: number) =>
    little ? b[k] | (b[k + 1] << 8) : (b[k] << 8) | b[k + 1]
  const u32x = (k: number) => (little ? u32le(b, k) : u32(b, k))
  const ifd = h + u32x(h + 4)
  if (ifd + 2 > b.length) return []
  let images = 0
  let entries = -1
  for (let n = 0, count = u16(ifd); n < count; n++) {
    const e = ifd + 2 + 12 * n
    if (e + 12 > b.length) return []
    const tag = u16(e)
    if (tag === 0xb001) images = u32x(e + 8)
    if (tag === 0xb002) entries = h + u32x(e + 8)
  }
  const found: Array<[number, number]> = []
  for (let n = 1; n < images && entries >= 0; n++) {
    const e = entries + 16 * n
    if (e + 12 > b.length) break
    found.push([u32x(e + 8), u32x(e + 4)])
    if (found.length > MAX_STORED_JPEGS) break
  }
  return found
}

/**
 * Where Skia's segment scan of the whole file stops: just past the EOI it ends on, or -1 when it stops on an error or
 * never reaches an EOI. A port of SkJpegSegmentScanner (src/codec/SkJpegSegmentScan.cpp), whose segment list Chrome
 * uses to place gain maps. It is stricter than libjpeg: the byte after SOI must start a marker, and fill bytes may not
 * be followed by 0x00.
 */
const skiaScanEnd = (b: Uint8Array): number => {
  if (b.length < 2 || b[0] !== 0xff || b[1] !== 0xd8) return -1
  // second0: a marker's 0xFF is due; second1: its code; data: entropy-coded or other bytes, scanned for 0xFF;
  // sentinel: just after an 0xFF there; fill: after 0xFF 0xFF.
  let state: 'second0' | 'second1' | 'data' | 'sentinel' | 'fill' = 'second0'
  for (let i = 2; i < b.length; ) {
    const byte = b[i]
    if (state === 'data') {
      i = b.indexOf(0xff, i)
      if (i < 0) return -1
      i++
      state = 'sentinel'
      continue
    }
    if (state === 'second0') {
      if (byte !== 0xff) return -1
      state = 'second1'
      i++
      continue
    }
    if (state === 'second1' && (byte === 0xff || byte === 0)) return -1
    if (state === 'sentinel' && byte === 0) {
      state = 'data'
      i++
      continue
    }
    if ((state === 'sentinel' || state === 'fill') && byte === 0xff) {
      state = 'fill'
      i++
      continue
    }
    if (state === 'fill' && byte === 0) return -1
    // A marker code.
    if (byte === 0xd9) return i + 1
    if (byte === 0xd8) {
      state = 'second0'
      i++
    } else if (byte === 0x01 || (byte >= 0xd0 && byte <= 0xd7)) {
      state = 'data'
      i++
    } else {
      if (i + 2 >= b.length) return -1
      const length = (b[i + 1] << 8) | b[i + 2]
      if (length < 2) return -1
      state = 'data'
      i += 1 + length
    }
  }
  return -1
}

/** Positions of the APP2 "MPF\0" segments before `end`. */
const mpfSegments = (b: Uint8Array, end: number): number[] => {
  const found: number[] = []
  for (
    let i = b.indexOf(0xff, 2);
    i >= 0 && i < end;
    i = b.indexOf(0xff, i + 1)
  )
    if (isMpfSegment(b, i)) found.push(i)
  return found
}

/**
 * Where browsers that apply gain maps read the other images, as Skia does: an MPF entry's image is the `size` bytes at
 * its offset plus the position of the MPF segment's TIFF header, wherever that lands, inside the first image's
 * metadata too, or at the start of the file for an offset of 0. Skia pairs libjpeg's MPF segment with its own scan's
 * by order, so every table is placed against every MPF segment found. Null when a file has more MPF segments or entries
 * than a camera writes.
 */
const mpfTargets = (
  b: Uint8Array,
  segments: number[],
): Array<[number, number]> | null => {
  if (segments.length > MAX_MPF_SEGMENTS) return null
  const entries = segments.flatMap((i) => mpfEntries(b, i))
  const targets = new Map<string, [number, number]>()
  for (const i of segments)
    for (const [offset, size] of entries) {
      const start = offset === 0 ? 0 : i + 8 + offset
      targets.set(`${start}:${size}`, [start, size])
    }
  return targets.size > MAX_STORED_JPEGS ? null : [...targets.values()]
}

/**
 * Whether the other images stored in a JPEG fit the limits and `pixelsLeft`: an Ultra HDR gain map or other MPF image,
 * which Chrome decodes whenever an image has one. Each MPF target is read as libjpeg would read its slice, so one that
 * runs into the first image's data counts as a second decode of it. Any other JPEG stored after the first image's EOI
 * counts too (the XMP container's gain map sits there), found by walking each SOI there as libjpeg would, up to its
 * frame header; one counts when that header has the length libjpeg requires, which random bytes almost never have.
 * Those walks share `seen`, so together they read each byte once. JPEGs inside the first image's metadata segments
 * that MPF does not point to, such as an EXIF thumbnail, are not decoded by browsers and are left alone.
 */
const storedJpegsFit = (
  b: Uint8Array,
  end: number,
  limits: ImageLimits,
  pixelsLeft: number,
): boolean => {
  const counted = new Set<number>()
  let left = pixelsLeft
  const fits = (stored: ReturnType<typeof storedJpeg>, at: number) => {
    if (!stored.frame || counted.has(at)) return true
    counted.add(at)
    left -= stored.frame.width * stored.frame.height
    return (
      counted.size <= MAX_STORED_JPEGS &&
      stored.plain &&
      isAllowedSize(stored.frame, limits) &&
      left >= 0
    )
  }
  const segments = mpfSegments(b, end)
  // With MPF, Chrome looks for a gain map. If Skia's own scan does not end at the first image's EOI, the XMP
  // container's gain map offset counts from the start of the file and can land anywhere, so such a file is refused.
  if (segments.length > 0 && skiaScanEnd(b) !== end) return false
  const targets = mpfTargets(b, segments)
  if (!targets) return false
  for (const [start, size] of targets) {
    if (size < 4 || start + size > b.length) continue
    const image = b.subarray(start, start + size)
    if (image[0] !== 0xff || image[1] !== 0xd8) continue
    const stored = storedJpeg(image)
    if (!fits(stored, start + stored.at)) return false
  }
  let seen: Uint8Array | undefined
  for (let s = b.indexOf(0xff, end); s >= 0; s = b.indexOf(0xff, s + 1)) {
    if (b[s + 1] !== 0xd8) continue
    seen ??= new Uint8Array(b.length)
    let frameAtIndex = -1
    walkJpeg(
      b,
      (m, i) => {
        if (m === 0xd8) return false
        if (isJpegFrameHeader(m) && frameAt(b, i)) frameAtIndex = i
        return !isJpegFrameHeader(m)
      },
      s + 2,
      seen,
    )
    if (frameAtIndex < 0 || counted.has(frameAtIndex)) continue
    const stored = storedJpeg(b.subarray(s))
    if (!fits(stored, s + stored.at)) return false
  }
  return true
}

const checkBody = (
  { bytes, headInfo }: Body,
  limits: ImageLimits,
): ImageInfo | null => {
  const info = readImageSize(bytes)
  if (!info || (headInfo && info.format !== headInfo.format)) return null
  if (info.format === 'webp' && countWebpFrames(bytes, true) === Infinity)
    return null
  if (!isAllowedSize(info, limits) || bytes.length > limits.maxBytes)
    return null
  if (info.format !== 'jpeg') return info
  const end = plainJpegEnd(bytes)
  if (end < 0) return null
  // Every image stored in the file shares the pixel budget with the first.
  const left = limits.maxPixels - info.width * info.height
  return storedJpegsFit(bytes, end, limits, left) ? info : null
}

/**
 * The image a file holds if it passes the same checks as a fetched image, else null. For a file the user picks, so
 * they learn before uploading that it would not be previewed.
 */
export const checkImageBytes = (
  bytes: Uint8Array,
  limits: ImageLimits = IMAGE_LIMITS,
): ImageInfo | null => checkBody({ bytes, headInfo: null }, limits)

const FETCH_TIMEOUT_MS = 30_000
const MAX_CONCURRENT_CHECKS = 4

/**
 * Slots cap the checks in flight, since each can hold up to maxBytes. Gateway files and other hosts queue apart, so a
 * host that someone else chose cannot hold up gateway images. A check keeps its slot until it ends: the gateway speaks
 * HTTP/1.1, where browsers open at most 6 connections per host, so starting more fetches than that while some stall
 * would only move the wait into the browser's queue, where their timeouts run.
 */
type Pool = { running: number; waiting: (() => void)[] }
const gatewayPool: Pool = { running: 0, waiting: [] }
const otherPool: Pool = { running: 0, waiting: [] }

/** Resolves false if aborted while waiting. */
const acquireSlot = (pool: Pool, signal: AbortSignal) =>
  new Promise<boolean>((resolve) => {
    if (signal.aborted) return resolve(false)
    if (pool.running < MAX_CONCURRENT_CHECKS) {
      pool.running++
      return resolve(true)
    }
    const start = () => {
      signal.removeEventListener('abort', cancel)
      pool.running++
      resolve(true)
    }
    const cancel = () => {
      const index = pool.waiting.indexOf(start)
      if (index >= 0) pool.waiting.splice(index, 1)
      resolve(false)
    }
    pool.waiting.push(start)
    signal.addEventListener('abort', cancel, { once: true })
  })
const releaseSlot = (pool: Pool) => {
  pool.running--
  pool.waiting.shift()?.()
}

/**
 * Returns an `<img src>` for an https raster image within the limits, or null. One plain GET, since Range is not
 * CORS-safelisted on every host. A gateway URL is returned as is: its content is fixed by the CID. Other hosts get a
 * blob: copy of the checked bytes. A check gets 30 s from when it gets its slot.
 */
export const loadCheckedImage = async (
  url: string | null,
  {
    limits = IMAGE_LIMITS,
    signal,
  }: { limits?: ImageLimits; signal?: AbortSignal } = {},
): Promise<string | null> => {
  if (typeof url !== 'string' || !/^https:\/\//i.test(url)) return null
  if (signal?.aborted) return null
  const gateway = isGatewayUrl(url)
  const pool = gateway ? gatewayPool : otherPool
  const controller = new AbortController()
  const abort = () => controller.abort()
  signal?.addEventListener('abort', abort, { once: true })
  let holding = false
  let deadline: ReturnType<typeof setTimeout> | undefined
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null
  try {
    holding = await acquireSlot(pool, controller.signal)
    if (!holding) return null
    deadline = setTimeout(abort, FETCH_TIMEOUT_MS)
    const response = await fetch(url, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
    })
    if (!response.ok || !response.body) {
      response.body?.cancel().catch(() => {})
      return null
    }
    reader = response.body.getReader()
    const body = await readCapped(reader, limits)
    if (!body) return null
    reader = null
    const info = checkBody(body, limits)
    if (!info) return null
    return gateway
      ? url
      : URL.createObjectURL(
          // concat() allocates a plain ArrayBuffer; this TypeScript's Blob types need that stated.
          new Blob([body.bytes as Uint8Array<ArrayBuffer>], {
            type: `image/${info.format}`,
          }),
        )
  } catch {
    return null
  } finally {
    if (deadline !== undefined) clearTimeout(deadline)
    if (holding) releaseSlot(pool)
    signal?.removeEventListener('abort', abort)
    reader?.cancel().catch(() => {})
  }
}

const DATA_IMAGE = /^data:image\/(png|jpe?g|gif|webp);base64,([a-z0-9+/=\s]+)$/i

const decodeBase64 = (base64: string): Uint8Array => {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.codePointAt(i) ?? 0
  return bytes
}

/** Returns a base64 `data:image/...` URI whose decoded bytes pass the checks, else null. */
export const checkDataImage = (
  value: unknown,
  limits: ImageLimits = IMAGE_LIMITS,
): string | null => {
  if (typeof value !== 'string' || value.length > limits.maxBytes * 1.4)
    return null
  const match = DATA_IMAGE.exec(value.trim())
  if (!match) return null
  let bytes: Uint8Array
  try {
    bytes = decodeBase64(match[2].replace(/\s/g, ''))
  } catch {
    return null
  }
  return checkBody({ bytes, headInfo: null }, limits) ? match[0] : null
}
