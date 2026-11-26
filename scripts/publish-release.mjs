// Publishes the already-built installer (npm run electron:build) as a GitHub
// Release, which is what every installed Banpick's auto-updater checks.
//
// Usage: node scripts/publish-release.mjs "release notes text"
// Needs the GitHub CLI (gh) logged in with the 'repo' scope.
// Installed apps can only download from a PUBLIC repo (no token is shipped).
import { readFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const notes = process.argv[2] || `Banpick v${version} for Windows.`
const gh = existsSync('C:\\Program Files\\GitHub CLI\\gh.exe') ? 'C:\\Program Files\\GitHub CLI\\gh.exe' : 'gh'

const latest = readFileSync(join(root, 'release', 'latest.yml'), 'utf8')
if (!/^version: (.+)$/m.test(latest) || latest.match(/^version: (.+)$/m)[1].trim() !== version) {
  console.error(`release/latest.yml isn't for ${version}. Run npm run electron:build first.`)
  process.exit(1)
}

const files = [`Banpick-Setup-${version}.exe`, `Banpick-Setup-${version}.exe.blockmap`, 'latest.yml'].map((f) => join(root, 'release', f))
for (const f of files) if (!existsSync(f)) { console.error(`Missing ${f}`); process.exit(1) }

const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root }).toString().trim()
execFileSync(gh, ['release', 'create', `v${version}`, '--target', sha, '--title', `Banpick ${version}`, '--notes', notes, ...files], { cwd: root, stdio: 'inherit' })
