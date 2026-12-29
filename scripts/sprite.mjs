import { spawnSync } from 'node:child_process'
import { parseArgs } from 'node:util'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export function deployment({ org, sprite, guide, folder, origin }, release) {
  const slug = /^[a-z0-9][a-z0-9-]{0,62}$/
  const number = /^[1-9]\d{0,24}$/
  if (!org || !sprite || !slug.test(org) || !slug.test(sprite) || !number.test(guide))
    throw new Error(
      'Use --org ORG --sprite NAME --guide FILE_ID. Use an existing dedicated Sprites 2 instance.',
    )
  if (
    !!origin !== !!folder ||
    (folder && (!number.test(folder) || !/^https:\/\/[a-z0-9.-]+\.sprites\.app$/.test(origin)))
  )
    throw new Error(
      'For a private archive, specify both --folder FOLDER_ID and --origin https://NAME.sprites.app',
    )
  const mode = folder ? 'private' : 'public'
  const zip = '/tmp/bugbrief-' + release + '.zip'
  const dir = '/home/sprite/bugbrief-' + release
  const flags = ['-o', org, '-s', sprite]
  const run = (...args) => ['sprites', 'exec', ...flags, '--', ...args]
  const env = ['--env', 'BUGBRIEF_MODE=' + mode, '--env', 'BOX_GUIDE_FILE_ID=' + guide]
  if (folder)
    env.push('--env', 'BOX_ARCHIVE_FOLDER_ID=' + folder, '--env', 'BUGBRIEF_PRIVATE_ORIGIN=' + origin)
  return [
    ['sprites', 'info', '-o', org, sprite],
    run('node', '--version'),
    run('python3', '--version'),
    ['sprites', 'file', 'push', ...flags, './release/BugBrief-app.zip', zip],
    run('python3', '-m', 'zipfile', '-e', zip, dir),
    run('node', dir + '/scripts/check-guide.mjs', guide),
    [
      'sprites',
      'services',
      'register',
      ...flags,
      'http',
      '--cwd',
      dir,
      '--port',
      '8080',
      ...env,
      '--',
      'node',
      'server/index.mjs',
    ],
    run('node', dir + '/scripts/smoke.mjs', 'http://127.0.0.1:8080', mode),
    ['sprites', 'info', '-o', org, sprite],
  ]
}
function main() {
  const string = { type: 'string' }
  const { values } = parseArgs({
    options: {
      org: string,
      sprite: string,
      guide: string,
      folder: string,
      origin: string,
      apply: { type: 'boolean', default: false },
    },
  })
  const args = deployment(values, values.apply ? randomUUID().slice(0, 12) : 'preview')
  if (!values.apply) {
    console.log(
      'Preview only. No commands will run. Applying replaces the http service on the selected Sprite.',
    )
    for (const cmd of args) console.log('fly ' + cmd.join(' '))
    return
  }
  if (!existsSync('release/BugBrief-app.zip')) throw new Error('Run npm run bundle first.')
  const cli = process.env.BUGBRIEF_FLY_CLI || 'fly'
  for (const cmd of args) {
    const result = spawnSync(cli, cmd, { stdio: 'inherit', windowsHide: true, shell: false })
    if (result.error)
      throw new Error('Could not run flyctl. Install fly, or set BUGBRIEF_FLY_CLI to its full path.')
    if (result.status !== 0)
      throw new Error('Stopped on fly sprites ' + cmd[1] + '. Review the CLI output before continuing.')
  }
  console.log('Staged. URL visibility was not changed.')
}
if (import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main()
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
