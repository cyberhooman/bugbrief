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
  duration = 59.5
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
  'history',
  'switch',
  'branch',
  'revise',
  'matched',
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
if (p.live) {
  imgs.rule1 = await loadImage(release + '/Box-v1.png')
  imgs.rule2 = await loadImage(release + '/Box-v2.png')
}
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
  [23.55, 25.46, 'Three similar cases. Two different outcomes.'],
  [25.59, 29.31, 'So it asks how many orders I see in my history.'],
  [29.49, 31.9, 'If both orders match, check for a duplicate order.'],
  [32.04, 33.98, 'I check. Just one.'],
  [34.04, 36.0, 'And the receipts show the same order number.'],
  [36.1, 38.5, 'A lead for the email team. Payment is still unverified.'],
  [38.67, 43.2, 'The original notes and screenshot stay in my browser.'],
  [43.5, 48.55, 'I review the email mask, then cover the store name, too.'],
  [49.14, 51.18, 'The download includes Markdown,'],
  [51.25, 54.59, 'a printable report, and the masked image.'],
  [54.86, 58.95, 'Two receipts. One order. That’s a bug report I can use.'],
]
const chapters = [
  [0, 'The question'],
  [4.01, 'The evidence'],
  [8.63, 'The draft'],
  [13.97, 'Source check'],
  [18.01, p.live ? 'Sprite + Box' : 'Guide settings'],
  ...(p.live ? [[20.18, 'Same app build']] : []),
  [p.live ? 23.55 : 21.58, 'Example history'],
  [25.52, 'Order history'],
  [27.92, 'What if there were two?'],
  [31.95, 'My checkout'],
  [38.52, 'Privacy review'],
  [48.86, 'The export'],
  [54.77, 'BugBrief AI'],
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
  type(p.live ? 'ON SPRITE' : 'LOCAL DEMO', 1680, 63, 22, 500, cream, 'Plex', 'left', 1.7)
  rounded(64, 105, 1792, 841, 29, cream)
}
function footer(t) {
  const cue = captions.find(([a, b]) => a <= t && t < b)
  if (cue) type(cue[2], 960, 1018, 40, 530, '#ffffff', 'DM', 'center', -0.4)
  rounded(64, 1053, 1792, 5, 2.5, '#44695c')
  rounded(64, 1053, 1792 * clamp(t / 59.12), 5, 2.5, coral)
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
  const dt = closing ? t - 54.77 : t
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
const clicks = [14.42, 27.92, 29.45, 31.42, 32.97, 35.18, 36.0, 39.7, 43.23, 48.34, 49.09, 50.92, 52.21]
const pointer = [
  [13, 1210, 555],
  [13.53, 1210, 555],
  [14.42, ...center('steps')],
  [25.52, 604, 380],
  [27.92, ...center('two')],
  [28.0, 510, 825],
  [29.45, ...center('match')],
  [29.56, 877, 401],
  [30.55, 953, 411],
  [31.42, ...center('second')],
  [31.52, 606, 532],
  [32.97, ...center('first')],
  [33.06, 553, 830],
  [34.38, 456, 826],
  [35.18, ...center('same')],
  [35.47, 289, 845],
  [36.0, ...center('once')],
  [38.59, ...center('once')],
  [39.7, ...center('hide')],
  [40.9, 315, 467],
  [41.5, 336, 466],
  [43.23, ...center('check')],
  [43.53, 866, 440],
  [44.29, 985, 444],
  [44.64, 986, 442],
  [45.29, ...drag('rect0', 0)],
  [46.03, ...drag('rect0', 1)],
  [46.49, ...drag('rect1', 0)],
  [47.28, ...drag('rect1', 1)],
  [48.34, ...center('apply')],
  [49.09, ...center('export')],
  [49.33, 1070, 733],
  [50.92, ...center('agree')],
  [51.37, 890, 833],
  [52.21, ...center('download')],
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
    ['rect0', 45.29, 46.03],
    ['rect1', 46.49, 47.28],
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
function comparison(t) {
  const u = percent(t, 20.18, 20.58)
  type('One Box edit changes the follow-up', 960, 236, 75, 525, ink, 'News', 'center', -2.4)
  for (const [n, y, title] of [
    [1, 286, 'Order number'],
    [2, 594, 'Delivery time'],
  ]) {
    c.save()
    const reveal = n === 1 ? u : percent(t, 20.48, 20.88)
    c.globalAlpha = reveal
    c.translate(0, 15 * (1 - reveal))
    rounded(194, y + 63, 160, 44, 10, n === 1 ? ink : coral)
    type('BOX  V' + n, 274, y + 94, 23, 500, n === 1 ? cream : ink, 'Plex', 'center', 1.5)
    type(title, 194, y + 170, 46, 660, ink, 'DM', 'left', -1.5)
    const img = imgs['rule' + n]
    c.drawImage(img, 627, y, 1080, (1080 * img.height) / img.width)
    c.restore()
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
  else if (p.live && t < 20.18)
    shot(t, 'box', [
      [18.01, 720, 370, 980],
      [18.55, 720, 335, 815],
      [20.18, 720, 328, 789],
    ])
  else if (p.live && t < 23.55) comparison(t)
  else if (t < 21.58)
    shot(t, 'box', [
      [18.01, 720, 494, 1460],
      [18.65, 720, 494, 1460],
      [19.83, 720, 383, 878],
      [21.58, 720, 383, 875],
    ])
  else if (t < 27.92)
    shot(
      t,
      'history',
      [
        [21.58, 720, 483, 1560],
        [22.04, 720, 483, 1560],
        [23.23, 949, 423, 792],
        [25.23, 949, 423, 789],
        [26.5, 489, 460, 699],
        [27.92, 489, 460, 689],
      ],
      t > 25.54,
    )
  else if (t < 29.45)
    shot(
      t,
      'switch',
      [
        [27.92, 387, 803, 618],
        [29.45, 387, 803, 590],
      ],
      true,
    )
  else if (t < 31.42)
    shot(
      t,
      'branch',
      [
        [29.45, 990, 330, 725],
        [31.42, 990, 330, 700],
      ],
      true,
    )
  else if (t < 32.97)
    shot(
      t,
      'revise',
      [
        [31.42, 506, 482, 857],
        [32.97, 502, 527, 734],
      ],
      true,
    )
  else if (t < 36.08)
    shot(
      t,
      t < 35.18 ? 'answered' : t < 36 ? 'matched' : 'both',
      [
        [32.97, 387, 803, 612],
        [36.08, 387, 803, 580],
      ],
      true,
    )
  else if (t < 38.52)
    shot(t, 'both', [
      [36.08, 990, 330, 725],
      [38.52, 990, 330, 687],
    ])
  else if (t < 43.23)
    shot(
      t,
      t < 39.7 ? 'both' : 'complete',
      [
        [38.52, 733, 614, 1295],
        [39.12, 733, 614, 1295],
        [40.11, 387, 441, 548],
        [41.1, 387, 441, 548],
        [42.25, 387, 555, 554],
        [43.23, 387, 555, 554],
      ],
      true,
    )
  else if (t < 48.34)
    shot(
      t,
      t < 46.03 ? 'mask' : t < 47.28 ? 'mask1' : 'mask2',
      [
        [43.23, 720, 509, 1440],
        [44, 721, 490, 1000],
        [44.55, 721, 490, 1000],
        [45.27, 526, 516, 708],
        [47.29, 526, 516, 708],
        [48.19, 720, 524, 1456],
      ],
      true,
    )
  else if (t < 49.09)
    shot(
      t,
      'applied',
      [
        [48.34, 935, 752, 902],
        [49.09, 970, 757, 852],
      ],
      true,
    )
  else if (t < 52.35)
    shot(
      t,
      t < 50.92 ? 'review' : 'verified',
      [
        [49.09, 720, 492, 1898],
        [49.84, 720, 492, 1898],
        [50.81, 806, 748, 973],
        [52.35, 806, 748, 973],
      ],
      true,
    )
  else if (t < 54.77)
    shot(t, 'report', [
      [52.35, 720, 282, 1084],
      [52.81, 720, 282, 1084],
      [54.05, 720, 1157, 1092],
      [54.77, 720, 1157, 1092],
    ])
  else cover(t, true)
  c.restore()
  footer(t)
}
if (process.argv.includes('--proof')) {
  for (const t of [
    2.7, 7.8, 9.5, 13.9, 16.5, 20.8, 22.5, 24.5, 27.7, 28.7, 30.5, 32.5, 34.5, 36.9, 40.5, 44.3, 46.89,
    50.98, 54.4, 58.9,
  ]) {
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
