#!/usr/bin/env node
// Fails on every high or critical advisory in the production packages, except those accepted below.
// An exception names a package with its major version and the advisories, says why they can do no harm
// here, and ends on a date: after it they count again until someone has looked at them.
// By hand: node scripts/check-advisories.mjs [saved output of `pnpm audit --prod --json`] [date]
import {spawnSync} from 'node:child_process'
import {readFileSync} from 'node:fs'

const ACCEPTED = [
  {
    package: 'zod@3',
    until: '2027-03-31',
    reason:
      'Checking a very long list against a schema can use up the memory. No code here checks data with zod; it comes with AI SDK 4 and thirdweb, which need zod 3. The fix is in zod 4 only.',
    advisories: ['GHSA-mrhx-c7xc-m3w5'],
  },
  {
    package: 'decode-uri-component@0',
    until: '2027-03-31',
    reason:
      'It comes with query-string 7, which WalletConnect lists but never loads. query-string 7 cannot load the fixed release.',
    advisories: ['GHSA-qr28-fpjm-wq7f'],
  },
  {
    package: 'tar@7',
    until: '2027-03-31',
    reason:
      'Only in the Expo tools of mobile/, which the website does not install. Expo CLI unpacks only the project template that Expo publishes, and tar 8 no longer offers the stream it writes to.',
    advisories: [
      'GHSA-25mm-r35j-6hgm',
      'GHSA-343g-5v7x-x325',
      'GHSA-3wwj-8j6r-q339',
      'GHSA-4pf9-5fpx-xmr6',
      'GHSA-5qxq-cgm8-6j7r',
      'GHSA-6wwr-g865-f46r',
      'GHSA-72fp-85cc-g945',
      'GHSA-7c32-79xj-j3jp',
      'GHSA-9239-v992-p74f',
      'GHSA-98v3-7xjr-fg83',
      'GHSA-9hmx-4f52-v64x',
      'GHSA-ffhw-4r4q-5cwv',
      'GHSA-gvrf-jx37-rjv5',
      'GHSA-hqgx-p3r3-2cfg',
      'GHSA-jmj2-9c5q-vw73',
      'GHSA-mhqm-9wj8-w7r4',
      'GHSA-mpg7-vg3p-wc3m',
      'GHSA-qv2w-fc3h-pm27',
      'GHSA-rgjp-p5j7-w36x',
      'GHSA-wpwg-r92p-fjjh',
      'GHSA-xm6h-2993-3ch9',
    ],
  },
  {
    package: 'image-size@1',
    until: '2027-03-31',
    reason: 'Only in the Expo tools of mobile/. Metro cannot call image-size 2.',
    advisories: ['GHSA-5p2g-fcmc-qvqq', 'GHSA-w3rx-r6r6-pgpr'],
  },
  {
    package: 'plist@3',
    until: '2027-03-31',
    reason:
      'Only in the Expo tools of mobile/. The flaw is in the parser for binary property lists, which plist 3 does not have.',
    advisories: ['GHSA-rwwr-mcmf-whxp'],
  },
]

const [file, today = new Date().toISOString().slice(0, 10)] = process.argv.slice(2)
const output = file
  ? readFileSync(file, 'utf8')
  : spawnSync('pnpm', ['audit', '--prod', '--json'], {encoding: 'utf8', maxBuffer: 2 ** 28}).stdout
const {advisories, error} = JSON.parse(output)
if (!advisories) throw new Error(`pnpm audit gave no report: ${error?.message}`)

const reported = Object.values(advisories)
  .filter(({severity}) => ['high', 'critical'].includes(severity))
  .flatMap((advisory) =>
    [...new Set(advisory.findings.map(({version}) => version))].map((version) => ({
      ...advisory,
      version,
      key: `${advisory.module_name}@${version.split('.')[0]}`,
    })),
  )
const accepts = (entry, found) =>
  entry.package === found.key && entry.advisories.includes(found.github_advisory_id)
const accepted = ACCEPTED.filter(({until}) => today <= until)
const open = reported.filter((found) => !accepted.some((entry) => accepts(entry, found)))

for (const entry of accepted) {
  const count = reported.filter((found) => accepts(entry, found)).length
  console.log(
    `Accepted until ${entry.until}: ${entry.package} (${count} reported). ${entry.reason}`,
  )
}
for (const {severity, module_name, version, patched_versions, title, url} of open) {
  console.error(
    `${severity}: ${module_name} ${version}: ${title} (fixed in ${patched_versions}) ${url}`,
  )
}
console.log(`${open.length} high or critical advisories to fix.`)
process.exitCode = open.length ? 1 : 0
