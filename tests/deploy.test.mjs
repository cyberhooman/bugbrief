import { deployment } from '../scripts/sprite.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
const publicPlan = { org: 'my-org', sprite: 'bugbrief-test', guide: '234567' }
test('deployment plan checks the grant before service registration and never publishes the URL', () => {
  const commands = deployment(publicPlan, 'example').map((c) => c.join(' '))
  const registration = commands.findIndex((c) => c.includes('services register'))
  assert.ok(registration > 0)
  assert.ok(commands.findIndex((c) => c.includes('check-guide.mjs')) < registration)
  assert.match(commands[registration], /BUGBRIEF_MODE=public/)
  assert.doesNotMatch(commands.join('\n'), /FOLDER_ID|--url-auth|destroy|tokens|create/)
  assert.match(commands[registration + 1], /smoke\.mjs/)
})
test('private mode requires both the folder and the private origin', () => {
  const folder = '7777',
    origin = 'https://private-example.sprites.app'
  for (const invalid of [
    { folder },
    { origin },
    { guide: 'abc' },
    { org: 'bad arg' },
    { folder, origin: 'https://example.org' },
  ])
    assert.throws(() => deployment({ ...publicPlan, ...invalid }, 'example'))
  const commands = deployment({ ...publicPlan, folder, origin }, 'example')
  assert.match(commands.flat().join(' '), /BUGBRIEF_MODE=private/)
})
