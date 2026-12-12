const { execFileSync } = require('node:child_process')
const { mkdtempSync, rmSync, writeFileSync } = require('node:fs')
const { tmpdir } = require('node:os')
const path = require('node:path')

const dir = mkdtempSync(path.join(tmpdir(), 'blog-test-'))
writeFileSync(path.join(dir, 'test.db'), '')
process.env.DATABASE_URL = `file:${path.join(dir, 'test.db')}`
process.env.ACCESS_TOKEN_SECRET = 'test-access-secret'
process.env.REFRESH_TOKEN_SECRET = 'test-refresh-secret'
process.env.NODE_ENV = 'test'
try {
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], { stdio: 'inherit' })
  execFileSync('npx', ['jest', '--runInBand'], { stdio: 'inherit' })
} finally {
  rmSync(dir, { recursive: true, force: true })
}
