// How many entries of a long list are rendered. The list starts with one batch and grows by a batch
// whenever the reader reaches its end.

export const RENDER_BATCH_SIZE = 200

/** The limit after the list changed: at least one batch, at most the whole list. */
export function renderLimitFor({ current, total, batchSize = RENDER_BATCH_SIZE }) {
  return Math.min(Math.max(current, batchSize), Math.max(total, 0))
}

export function nextRenderLimit(current, total, batchSize = RENDER_BATCH_SIZE) {
  return Math.min(current + batchSize, Math.max(total, 0))
}
