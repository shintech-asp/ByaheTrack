/** Minimal CSV reader: commas, optional double quotes, blank lines skipped, optional header row. */
export function parseCsv(text: string): { line: number; cells: string[] }[] {
  const out: { line: number; cells: string[] }[] = []
  text.split(/\r?\n/).forEach((raw, i) => {
    if (!raw.trim()) return
    const cells: string[] = []
    let cur = ''
    let quoted = false
    for (const ch of raw) {
      if (ch === '"') quoted = !quoted
      else if (ch === ',' && !quoted) {
        cells.push(cur.trim())
        cur = ''
      } else cur += ch
    }
    cells.push(cur.trim())
    out.push({ line: i + 1, cells })
  })
  return out
}
