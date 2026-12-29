import { chromium } from 'playwright'
export async function browser() {
  try {
    return await chromium.launch({ headless: true })
  } catch {
    return await chromium.launch({ channel: 'chrome', headless: true })
  }
}
export async function screenshotFixture(p) {
  const png = await p.evaluate(() => {
    const board = document.createElement('canvas')
    board.width = 1200
    board.height = 410
    const ctx = board.getContext('2d')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, 1200, 410)
    ctx.fillStyle = '#163e35'
    ctx.font = 'bold 46px Arial'
    ctx.fillText('Monthly reports', 66, 88)
    ctx.font = '34px Arial'
    ctx.fillText('morgan@example.com', 66, 164)
    ctx.fillStyle = '#fbede7'
    ctx.beginPath()
    ctx.roundRect(60, 232, 1080, 116, 17)
    ctx.fill()
    ctx.fillStyle = '#9f3621'
    ctx.font = 'bold 38px Arial'
    ctx.fillText('Export failed. Try again later.', 94, 305)
    return board.toDataURL().split(',')[1]
  })
  return { name: 'monthly-reports.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') }
}
