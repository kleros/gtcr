import { IMAGE_LIMITS, checkImageBytes } from './image-guard'

export const NOT_PREVIEWED_PICK = `Curate would not preview this image. Use one of at most ${IMAGE_LIMITS.maxSide.toLocaleString('en-US')} px per side and ${IMAGE_LIMITS.maxPixels / 1_000_000} megapixels, all frames counted.`

/**
 * Runs the check every viewer runs before showing an image on a file the user picked, so they learn before uploading
 * and paying that it would show as "Image not previewed" everywhere. Returns '' when it would be shown, else what to
 * tell the user.
 */
export const pickedImageProblem = async (file: Blob): Promise<string> => {
  let bytes: Uint8Array
  try {
    bytes = new Uint8Array(await file.arrayBuffer())
  } catch {
    return 'This image could not be read.'
  }
  return checkImageBytes(bytes) ? '' : NOT_PREVIEWED_PICK
}
