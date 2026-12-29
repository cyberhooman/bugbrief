// Render a walkthrough from real browser captures. The only overlay inside the
// app frame is the cursor, its click feedback and the drag in progress.
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas'
import { readFile, writeFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { resolve } from 'node:path'
import { studio, release } from './capture.mjs'
const W = 1920,
  H = 1080,
  fps = 30,
  duration = 50.5
const cv = createCanvas(W, H),
  c = cv.getContext('2d')
GlobalFonts.registerFromPath(
  resolve('node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2'),
  'DM',
)
GlobalFonts.registerFromPath(
  resolve('node_modules/@fontsource-variable/newsreader/files/newsreader-latin-standard-normal.woff2'),
  'News',
)
GlobalFonts.registerFromPath(
  resolve('node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2'),
  'Plex',
)
const p = JSON.parse(await readFile(studio + '/positions.json', 'utf8'))
const mark = await loadImage(
  Buffer.from(
    (await readFile('public/mark.svg', 'utf8')).replace('<svg ', '<svg width="340" height="340" '),
  ),
)
const imgs = {}
for (const name of [
  'desk',
  'source',
  'box',
  'answered',
  'both',
  'complete',
  'mask',
  'mask1',
  'mask2',
  'applied',
  'review',
  'verified',
  'report',
  'evidence',
])
  imgs[name] = await loadImage(studio + '/' + name + '.png')
const cream = '#f6f6ee',
  ink = '#113f35',
  coral = '#ff7959',
  mint = '#c5e8c8'
const captions = [
  [0.16, 3.93, 'One tap. Two receipts. Did I just pay twice?'],
  [4.13, 8.48, 'All this screenshot tells me is that I got two emails.'],
  [8.75, 13.81, 'BugBrief turns my message into three steps and a draft report.'],
  [14.02, 17.86, 'I can click any section to check the original wording.'],
  [18.08, 23.47, 'On a Fly.io Sprite, the agent can pull my checklist from Box.'],
  [23.59, 27.31, 'So it asks how many orders I see in my history.'],
  [27.54, 29.48, 'I check. Just one.'],
  [29.67, 34.2, 'The original notes and screenshot stay in my browser.'],
  [34.5, 39.55, 'I review the email mask, then cover the store name, too.'],
  [40.14, 42.18, 'The download includes Markdown,'],
  [42.25, 45.59, 'a printable report, and the masked image.'],
  [45.86, 49.95, 'Two receipts. One order. That’s a bug report I can use.'],
]
const chapters = [
  [0, 'The question'],
  [4.01, 'The evidence'],
  [8.63, 'The draft'],
  [13.97, 'Source check'],
  [18.01, 'Guide settings'],
  [23.51, 'Follow-up'],
  [29.52, 'Privacy review'],
  [39.86, 'The export'],
  [45.77, 'BugBrief AI'],
]
function tc(t) {
  const pad = (n, w = 2) => String(n).padStart(w, '0')
  return '00:00:' + pad(Math.floor(t)) + ',' + pad(Math.round((t % 1) * 1000), 3)
}
await writeFile(
  release + '/BugBrief.srt',
  captions
    .map(([start, end, words], i) => i + 1 + '\n' + tc(start) + ' --> ' + tc(end) + '\n' + words + '\n')
    .join('\n'),
)
const clamp = (n) => Math.max(0, Math.min(1, n))
const ease = (t) => {
  t = clamp(t)
  return t * t * (3 - 2 * t)
}
const percent = (t, a, b) => ease((t - a) / (b - a))
const mix = (a, b, u) => a + (b - a) * u
function rounded(x, y, w, h, r, fill) {
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  if (fill) {
    c.fillStyle = fill
    c.fill()
  }
}
function dot(x, y, r, fill) {
  c.beginPath()
  c.arc(x, y, r, 0, 2 * Math.PI)
  c.fillStyle = fill
  c.fill()
}
function type(txt, x, y, size, weight = 520, color = ink, family = 'DM', align = 'left', spacing = 0) {
  c.font = weight + ' ' + size + 'px ' + family
  c.letterSpacing = spacing + 'px'
  c.textAlign = align
  c.fillStyle = color
  c.fillText(txt, x, y)
}
function stage(t) {
  const grad = c.createLinearGradient(0, 0, W, H)
  grad.addColorStop(0, '#0a332a')
  grad.addColorStop(1, '#153f36')
  c.fillStyle = grad
  c.fillRect(0, 0, W, H)
  c.drawImage(mark, 68, 21, 60, 60)
  type('BugBrief', 135, 67, 40, 750, cream, 'DM', 'left', -1.6)
  rounded(321, 33, 47, 33, 8, '#dff4e3')
  type('AI', 344, 57, 22, 500, ink, 'Plex', 'center')
  const chapter = chapters.findLast(([at]) => at <= t)
  type(chapter[1].toUpperCase(), 1606, 63, 22, 500, mint, 'Plex', 'right', 2)
  dot(1652, 54, 7, coral)
  type('LOCAL DEMO', 1680, 63, 22, 500, cream, 'Plex', 'left', 1.7)
  rounded(64, 105, 1792, 841, 29, cream)
}
function footer(t) {
  const cue = captions.find(([a, b]) => a <= t && t < b)
  if (cue) type(cue[2], 960, 1018, 40, 530, '#ffffff', 'DM', 'center', -0.4)
  rounded(64, 1053, 1792, 5, 2.5, '#44695c')
  rounded(64, 1053, 1792 * clamp(t / 50.12), 5, 2.5, coral)
}
function interpolate(t, frames) {
  let i = frames.findIndex((f) => f[0] > t)
  if (i === 0) return frames[0].slice(1)
  if (i < 0) return frames.at(-1).slice(1)
  const a = frames[i - 1],
    b = frames[i],
    u = percent(t, a[0], b[0])
  return a.slice(1).map((v, j) => mix(v, b[j + 1], u))
}
function receipt(x, y, w, tilt, masked) {
  const h = (w * 426) / 1280
  c.save()
  c.translate(x, y)
  c.rotate(tilt)
  c.shadowColor = '#113f353d'
  c.shadowBlur = 32
  c.shadowOffsetY = 15
  rounded(-w / 2, -h / 2, w, h, 28, '#e6e7ff')
  c.shadowColor = 'transparent'
  c.clip()
  if (masked) c.drawImage(imgs.evidence, -w / 2, -h / 2, w, h)
  else c.drawImage(imgs.desk, ...p.inbox.map((v) => v * 2), -w / 2, -h / 2, w, h)
  c.restore()
}
function cover(t, closing) {
  const dt = closing ? t - 45.77 : t
  c.save()
  c.fillStyle = '#e3efe2'
  c.beginPath()
  c.arc(1595, 555, 546, 0, Math.PI * 2)
  c.fill()
  const lines = closing ? ['Two receipts.', 'One order.'] : ['One tap.', 'Two receipts.']
  for (let i = 0; i < lines.length; i++) {
    const u = percent(dt, 0.07 + i * 0.82, 0.37 + i * 0.82)
    c.globalAlpha = u
    type(lines[i], 156, 415 + i * 139 + 30 * (1 - u), 130, 520, ink, 'News', 'left', -5.2)
  }
  const last = percent(dt, closing ? 1.48 : 1.94, closing ? 1.84 : 2.29)
  c.globalAlpha = last
  type(
    closing ? 'One clear brief.' : 'Paid twice?',
    158,
    697 + 24 * (1 - last),
    108,
    525,
    '#bf4228',
    'News',
    'left',
    -4.2,
  )
  c.globalAlpha = 1
  c.setLineDash([9, 12])
  c.strokeStyle = '#668879'
  c.lineWidth = 3
  c.lineCap = 'round'
  c.beginPath()
  c.moveTo(835, 325)
  c.bezierCurveTo(1040, 290, 938, 156, 900, 248)
  c.bezierCurveTo(868, 319, 1000, 360, 1160, 245)
  c.stroke()
  c.setLineDash([])
  c.save()
  c.translate(1182 + 18 * Math.sin(dt * 1.6), 226 + 8 * Math.sin(dt * 2))
  c.rotate(1.42 + 0.12 * Math.sin(dt * 2))
  c.drawImage(mark, -43, -43, 86, 86)
  c.restore()
  const u = percent(dt, 0, 0.8)
  receipt(1360 + 80 * (1 - u), 532, 850, -0.055 + 0.013 * (1 - u), closing)
  c.restore()
}
const center = (key) => [p[key][0] + 0.5 * p[key][2], p[key][1] + 0.5 * p[key][3]]
const drag = (key, stop) => [p[key][0] + p[key][2] * stop, p[key][1] + p[key][3] * stop]
const clicks = [14.42, 27.99, 29.18, 30.7, 34.23, 39.34, 40.09, 41.92, 43.21]
const pointer = [
  [13, 1210, 555],
  [13.53, 1210, 555],
  [14.42, ...center('steps')],
  [23.5, 538, 742],
  [26.8, 568, 814],
  [27.99, ...center('answer')],
  [28.24, 276, 864],
  [29.18, ...center('once')],
  [29.59, ...center('once')],
  [30.7, ...center('hide')],
  [31.9, 315, 467],
  [32.5, 336, 466],
  [34.23, ...center('check')],
  [34.53, 866, 440],
  [35.29, 985, 444],
  [35.64, 986, 442],
  [36.29, ...drag('rect0', 0)],
  [37.03, ...drag('rect0', 1)],
  [37.49, ...drag('rect1', 0)],
  [38.28, ...drag('rect1', 1)],
  [39.34, ...center('apply')],
  [40.09, ...center('export')],
  [40.33, 1070, 733],
  [41.92, ...center('agree')],
  [42.37, 890, 833],
  [43.21, ...center('download')],
]
function cursor(t, x, y) {
  c.save()
  c.translate(x, y)
  c.fillStyle = ink
  c.strokeStyle = 'white'
  c.lineWidth = 3.6
  c.lineJoin = 'round'
  c.shadowColor = '#142b2755'
  c.shadowBlur = 7
  c.shadowOffsetY = 3
  const pulse = clicks.find((start) => t >= start - 0.12 && t <= start + 0.42)
  if (pulse) {
    const u = clamp((t - pulse + 0.12) / 0.54)
    c.save()
    c.globalAlpha = 0.86 * (1 - u)
    c.lineWidth = 5
    c.strokeStyle = coral
    c.beginPath()
    c.arc(0, 0, 15 + 48 * u, 0, Math.PI * 2)
    c.stroke()
    c.restore()
    const s = 1 - 0.18 * Math.sin(u * Math.PI)
    c.scale(s, s)
  }
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(5.3, 40)
  c.lineTo(15, 30)
  c.lineTo(24, 46)
  c.lineTo(32, 42)
  c.lineTo(23, 26)
  c.lineTo(37, 24)
  c.closePath()
  c.stroke()
  c.fill()
  c.restore()
}
function shot(t, name, keys, point = false) {
  const [x, y, width] = interpolate(t, keys),
    scale = 1792 / width
  const dx = 960 - scale * x,
    dy = 525.5 - scale * y
  const im = imgs[name]
  c.drawImage(im, dx, dy, (im.width * scale) / 2, (im.height * scale) / 2)
  for (const [key, from, to] of [
    ['rect0', 36.29, 37.03],
    ['rect1', 37.49, 38.28],
  ]) {
    if (t >= from && t < to) {
      const [a, b, w, h] = p[key],
        u = percent(t, from, to)
      c.fillStyle = '#172c29'
      c.fillRect(dx + scale * a, dy + scale * b, scale * w * u, scale * h * u)
    }
  }
  if (point) {
    const [a, b] = interpolate(t, pointer)
    cursor(t, dx + a * scale, dy + b * scale)
  }
}
function frame(t) {
  stage(t)
  c.save()
  rounded(64, 105, 1792, 841, 29)
  c.clip()
  if (t < 4.01) cover(t, false)
  else if (t < 8.63) {
    const u = percent(t, 4.01, 8.61)
    receipt(960, 525, 1370 + 110 * u, 0, false)
    for (const [line, a] of [
      [0, 5.95],
      [1, 6.92],
    ]) {
      const z = percent(t, a, a + 0.37),
        w = 1370 + 110 * u
      const x = 960 + ((1030 - 640) * w) / 1280,
        y = 525 + ((223 + 126 * line - 213) * w) / 1280
      if (z) rounded(x, y, (138 * z * w) / 1280, 6, 3, coral)
    }
  } else if (t < 14.42)
    shot(
      t,
      'desk',
      [
        [8.62, 383, 337, 585],
        [10.48, 383, 337, 587],
        [11.78, 716, 445, 1280],
        [12.13, 716, 445, 1280],
        [13.55, 990, 406, 690],
        [14.42, 990, 406, 690],
      ],
      t > 13.05,
    )
  else if (t < 18.01)
    shot(t, 'source', [
      [14.42, 720, 494, 1390],
      [15.32, 720, 494, 1390],
      [16.38, 720, 485, 831],
      [17.9, 720, 485, 811],
    ])
  else if (t < 23.51)
    shot(t, 'box', [
      [18.01, 720, 494, 1348],
      [18.87, 720, 494, 1348],
      [19.9, 720, 402, 837],
      [22.75, 720, 403, 824],
      [23.51, 720, 403, 824],
    ])
  else if (t < 29.52)
    shot(
      t,
      t < 27.99 ? 'desk' : t < 29.18 ? 'answered' : 'both',
      [
        [23.51, 481, 702, 970],
        [24.65, 388, 791, 556],
        [27.3, 388, 791, 551],
        [29.19, 388, 791, 551],
      ],
      t < 29.18,
    )
  else if (t < 34.23)
    shot(
      t,
      t < 30.7 ? 'both' : 'complete',
      [
        [29.52, 733, 614, 1295],
        [30.12, 733, 614, 1295],
        [31.11, 387, 441, 548],
        [32.1, 387, 441, 548],
        [33.25, 387, 555, 554],
        [34.23, 387, 555, 554],
      ],
      true,
    )
  else if (t < 39.34)
    shot(
      t,
      t < 37.03 ? 'mask' : t < 38.28 ? 'mask1' : 'mask2',
      [
        [34.23, 720, 509, 1440],
        [35, 721, 490, 1000],
        [35.55, 721, 490, 1000],
        [36.27, 526, 516, 708],
        [38.29, 526, 516, 708],
        [39.19, 720, 524, 1456],
      ],
      true,
    )
  else if (t < 40.09)
    shot(
      t,
      'applied',
      [
        [39.34, 935, 752, 902],
        [40.09, 970, 757, 852],
      ],
      true,
    )
  else if (t < 43.35)
    shot(
      t,
      t < 41.92 ? 'review' : 'verified',
      [
        [40.09, 720, 492, 1898],
        [40.84, 720, 492, 1898],
        [41.81, 782, 731, 980],
        [43.35, 782, 731, 980],
      ],
      true,
    )
  else if (t < 45.77)
    shot(t, 'report', [
      [43.35, 720, 282, 1084],
      [43.81, 720, 282, 1084],
      [45.05, 720, 958, 1092],
      [45.77, 720, 958, 1092],
    ])
  else cover(t, true)
  c.restore()
  footer(t)
}
if (process.argv.includes('--proof')) {
  for (const t of [2.7, 7.8, 9.5, 13.9, 16.5, 20.8, 27.8, 31.5, 35.3, 37.89, 41.98, 45.4, 49.9]) {
    frame(t)
    await writeFile(studio + '/frame-' + t + '.png', cv.toBuffer('image/png'))
  }
} else {
  const narrator = process.env.BUGBRIEF_VOICEOVER
  const ff = spawn(
    'ffmpeg',
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      '-s',
      W + 'x' + H,
      '-r',
      String(fps),
      '-i',
      'pipe:0',
      ...(narrator ? ['-i', narrator, '-c:a', 'aac', '-b:a', '160k', '-ar', '48000'] : ['-an']),
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '19',
      '-threads',
      '6',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      '-t',
      String(duration),
      '-metadata',
      'title=BugBrief AI | Two receipts, one order',
      release + (narrator ? '/BugBrief-demo.mp4' : '/BugBrief-captioned.mp4'),
    ],
    { stdio: ['pipe', 'ignore', 'inherit'], windowsHide: true },
  )
  const closed = once(ff, 'close')
  let buf
  for (let i = 0; i < Math.round(duration * fps); i++) {
    const t = i / fps
    frame(t)
    buf = cv.data()
    if (!ff.stdin.write(buf)) await once(ff.stdin, 'drain')
    if (i % 300 === 0) console.log('Rendered', i, 'frames')
  }
  ff.stdin.end()
  const [code] = await closed
  if (code) throw new Error('Video encode failed')
  console.log('Demo ready.')
}
