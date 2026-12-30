import { toMarkdown, fields, labels, type Report } from './agent.ts'
import { mask } from './privacy.ts'

export function cleanReport(report: Report) {
  const clean = Object.fromEntries(fields.map((key) => [key, mask(report[key].trim())])) as Report
  if (report.investigation?.trim()) clean.investigation = mask(report.investigation.trim())
  return clean
}
export function stem(report: Report) {
  const title = mask(report.title)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 60)
    .replace(/^-|-$/g, '')
  return 'bugbrief' + (title ? '-' + title : '')
}
const esc = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
export function portableHTML(input: Report, image: boolean) {
  const report = cleanReport(input)
  const parts = fields
    .slice(1)
    .filter((k) => report[k])
    .map((k) => {
      const html =
        k === 'steps'
          ? '<ol>' +
            report.steps
              .split('\n')
              .filter(Boolean)
              .map((line) => '<li>' + esc(line) + '</li>')
              .join('') +
            '</ol>'
          : '<p>' + esc(report[k]) + '</p>'
      return '<section><h2>' + labels[k] + '</h2>' + html + '</section>'
    })
  if (report.investigation)
    parts.push('<section><h2>Investigation</h2><p>' + esc(report.investigation) + '</p></section>')
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline';img-src 'self' file:">
<title>${esc(report.title || 'Bug report')}</title><style>
*{box-sizing:border-box}body{font:17px/1.55 system-ui,sans-serif;color:#1d3430;margin:0;background:#f3f4ee}
main{margin:36px auto;max-width:780px;padding:clamp(24px,6vw,68px);background:white;border-radius:20px;overflow-wrap:anywhere}
header{font-weight:750;border-bottom:2px solid #183e35;padding-bottom:15px}
header b{color:#c64527;margin-right:8px}small{float:right;font:12px monospace;letter-spacing:1px;padding-top:8px}
h1{font:normal 2.4em/1.12 Georgia,serif;margin:1em 0}h2{font:600 12px monospace;letter-spacing:1.4px;color:#42655b;text-transform:uppercase}
p,ol{margin:8px 0 0;white-space:pre-wrap}ol{padding-left:1.4em}li+li{margin-top:6px}section{padding:14px 0;border-top:1px solid #e4e8e1;break-inside:avoid}
img{max-width:100%;max-height:78vh;border-radius:8px;border:1px solid #e4e8e1}
@media print{body,main{margin:0;padding:0;background:white}h1{font-size:24pt}img{max-height:65vh}}
</style></head><body><main><header><b>●</b>BugBrief <small>BUG REPORT</small></header>
<h1>${esc(report.title || 'Untitled bug report')}</h1>${parts.join('')}
${image ? '<section><h2>Screenshot</h2><img alt="Reviewed screenshot" src="evidence.png"></section>' : ''}
</main></body></html>`
}
export async function archive(report: Report, png?: string) {
  const { strToU8, zipSync } = await import('fflate')
  const content: Record<string, Uint8Array> = {
    'report.md': strToU8(toMarkdown(cleanReport(report), !!png)),
    'report.html': strToU8(portableHTML(report, !!png)),
  }
  if (png)
    content['evidence.png'] = Uint8Array.from(atob(png.slice(png.indexOf(',') + 1)), (c) =>
      c.charCodeAt(0),
    )
  const bytes = zipSync(content, { level: 0 })
  return new Blob([new Uint8Array(bytes)], { type: 'application/zip' })
}
export function download(blob: Blob, filename: string) {
  const a = document.createElement('a'),
    url = URL.createObjectURL(blob)
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const temp = document.createElement('textarea')
    temp.value = text
    temp.readOnly = true
    temp.style.cssText = 'position:fixed;opacity:0;top:0;left:0;'
    ;(document.querySelector('dialog[open]') || document.body).appendChild(temp)
    temp.select()
    try {
      if (!document.execCommand('copy'))
        throw new Error('Clipboard unavailable. Download the Markdown file instead.')
    } finally {
      temp.remove()
    }
  }
}
