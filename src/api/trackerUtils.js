/**
 * Extracts numeric fit score from any candidate job representation,
 * supporting numbers, strings ("100", "100%"), nested match.score, etc.
 *
 * @param {object} job
 * @param {object} [catalogueMatch]
 * @returns {number}
 */
export function getJobFitScore(job, catalogueMatch) {
  const sources = [
    catalogueMatch?.fit,
    catalogueMatch?.match?.score,
    catalogueMatch?.score,
    catalogueMatch?.fitScore,
    job?.fit,
    job?.match?.score,
    job?.score,
    job?.fitScore,
    job?.matchScore,
    job?.match?.fit,
  ];

  for (const val of sources) {
    if (typeof val === 'number' && !Number.isNaN(val) && val >= 0) {
      return val;
    }
    if (typeof val === 'string' && val.trim() !== '') {
      const cleaned = val.replace('%', '').trim();
      const num = Number(cleaned);
      if (!Number.isNaN(num) && num >= 0) {
        return num;
      }
    }
  }
  return 0;
}
