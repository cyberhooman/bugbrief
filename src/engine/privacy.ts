// All offsets refer to UTF-16 in the original note, including line breaks.
export interface Finding {
  start: number
  end: number
  kind: string
}
const rules: [string, RegExp][] = [
  ['private', /\[\[[\s\S]+?\]\]/gu],
  [
    'credential',
    /\b(?:authorization|api[ _-]?key|access[ _-]?token|refresh[ _-]?token|secret|password|passcode|session[ _-]?id|cookie|token)\s*[:=]\s*(?:(?:basic|bearer)\s+)?(?:"[^"\n]+"|'[^'\n]+'|[^\s,;]+)/gi,
  ],
  ['credential', /\bbearer\s+[a-z0-9._~+/=-]{5,}/gi],
  ['credential', /\b(?:sk[-_](?:live[-_]|test[-_])?|gh[pousr]_|github_pat_|xox[baprs]-|AKIA)[\w-]{8,}/g],
  ['credential', /\beyJ[\w-]{6,}\.[\w-]{6,}\.[\w-]{5,}/g],
  ['link', /\bhttps?:\/\/[^\s<>"]*[?@#][^\s<>"]*/giu],
  ['email', /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/giu],
  ['address', /\b(?:\d{1,3}\.){3}\d{1,3}\b/g],
  ['card', /(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)/g],
  [
    'phone',
    /(?<![\w.])(?:\+\d{1,3}[-. ]?)?(?:\(\d{2,4}\)|\d{2,4})[-. ]?\d{3,4}[-. ]?\d{3,4}(?!\w|\.\d)/g,
  ],
  [
    'reference',
    /\b(?:customer|account|ticket|order|invoice|user)\s*(?:id|number|no\.?)?\s*[#:=]\s*[\w-]*\d[\w-]*/gi,
  ],
  ['handle', /(?<![\w])@[\w-]{2,}\b/g],
]
export function detect(text: string): Finding[] {
  const candidates: Finding[] = []
  for (const [kind, pattern] of rules) {
    for (const match of text.matchAll(pattern)) {
      const start = match.index
      if (
        kind === 'address' &&
        (match[0].split('.').some((o) => Number(o) > 255) ||
          /\b(?:Chrome|Firefox|Edge|Safari|Chromium|version|v|build)\s*$/i.test(
            text.slice(Math.max(0, start - 30), start),
          ))
      )
        continue
      if (
        kind === 'phone' &&
        (match[0].replace(/\D/g, '').length < 9 || /^\d{4}[-.]\d{2}[-.]\d{2}$/.test(match[0]))
      )
        continue
      candidates.push({ start, end: start + match[0].length, kind })
    }
  }
  const clean: Finding[] = []
  for (const span of candidates.sort((a, b) => a.start - b.start || b.end - a.end)) {
    const prev = clean.at(-1)
    if (prev && span.start < prev.end) prev.end = Math.max(span.end, prev.end)
    else clean.push({ ...span })
  }
  return clean
}
export function mask(text: string, found = detect(text)) {
  let position = 0,
    output = ''
  for (const hit of found) {
    output += text.slice(position, hit.start) + '[' + hit.kind + ' hidden]'
    position = hit.end
  }
  return output + text.slice(position)
}
// Map offsets after masking back to the original document without retaining matched values.
export function maskWithOffsets(text: string, spans = detect(text)) {
  const safe = mask(text, spans)
  const map = new Uint32Array(safe.length + 1)
  let src = 0,
    dst = 0
  for (const span of spans) {
    while (src < span.start) map[dst++] = src++
    const length = ('[' + span.kind + ' hidden]').length
    map.fill(span.start, dst, dst + length)
    dst += length
    src = span.end
  }
  while (src <= text.length) map[dst++] = src++
  return { safe, map }
}
export function hideSelection(text: string, start: number, end: number) {
  const selected = text
    .slice(start, end)
    .split('\n')
    .map((line) => (line.trim() ? '[private hidden]' : line))
    .join('\n')
  return text.slice(0, start) + selected + text.slice(end)
}
