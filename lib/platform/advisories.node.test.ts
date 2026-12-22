import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {after, test} from 'node:test'

// The advisory check of CI (scripts/check-advisories.mjs) and the reasons for its exceptions.
const ROOT = process.cwd()
const dir = mkdtempSync(path.join(tmpdir(), 'advisories-'))
after(() => rmSync(dir, {recursive: true, force: true}))

const ZOD = {
  module_name: 'zod',
  severity: 'high',
  title: 'memory',
  patched_versions: '>=4.6.6',
  github_advisory_id: 'GHSA-mrhx-c7xc-m3w5',
  url: 'https://github.com/advisories/GHSA-mrhx-c7xc-m3w5',
  findings: [{version: '3.25.76', paths: ['.>zod']}],
}

function check(report: object, today = '2026-12-22') {
  const file = path.join(dir, 'report.json')
  writeFileSync(file, JSON.stringify(report))
  return spawnSync(process.execPath, ['scripts/check-advisories.mjs', file, today], {
    cwd: ROOT,
    encoding: 'utf8',
  })
}

test('an exception covers its own advisory and major version until its date', () => {
  const status = (advisory: object, today?: string) =>
    check({advisories: {1: advisory}}, today).status
  assert.equal(status(ZOD), 0)
  assert.equal(status(ZOD, '2027-03-31'), 0)
  assert.equal(status(ZOD, '2027-04-01'), 1)
  assert.equal(status({...ZOD, github_advisory_id: 'GHSA-aaaa-bbbb-cccc'}), 1)
  assert.equal(status({...ZOD, findings: [{version: '4.3.6', paths: []}]}), 1)
  assert.equal(status({...ZOD, module_name: 'other'}), 1)
  assert.equal(status({...ZOD, module_name: 'other', severity: 'critical'}), 1)
  assert.equal(status({...ZOD, module_name: 'other', severity: 'moderate'}), 0)
})

test('a missing report is a failure', () => {
  assert.equal(check({error: {message: 'the registry did not answer'}}).status, 1)
})

test('the reasons for the exceptions still hold', () => {
  const read = (folder: string, extension: RegExp) =>
    readdirSync(path.join(ROOT, folder), {recursive: true, withFileTypes: true})
      .filter((entry) => entry.isFile() && extension.test(entry.name))
      .map((entry) => path.join(entry.parentPath, entry.name))
      .map((file) => ({file, text: readFileSync(file, 'utf8')}))

  for (const folder of ['app', 'components', 'hooks', 'lib']) {
    for (const {file, text} of read(folder, /\.tsx?$/)) {
      assert.doesNotMatch(text, /from ['"]zod['"/]/, file)
    }
  }
  for (const {file, text} of read('node_modules/@walletconnect/utils/dist', /\.js$/)) {
    assert.doesNotMatch(text, /query-string/, file)
  }
})
