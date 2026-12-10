import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(__dirname, '../..')
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8')
const sqlFiles = fs.readdirSync(root).filter(f => /^supabase-.*\.sql$/.test(f))

describe('database files', () => {
  // The options migration defines the final, option-aware versions of these functions. Any other file that
  // defines them must only do so on a database without options, otherwise running that file again would
  // silently bring back the old version (wrong prices and wrong stock for options and bundles).
  const guarded = ['prepare_order', 'adjust_stock_on_status']

  it('no older file can replace the option-aware order and stock functions', () => {
    const problems = []
    for (const file of sqlFiles) {
      if (file === 'supabase-migration-variants.sql') continue
      const sql = read(file)
      for (const fn of guarded) {
        let from = 0
        for (;;) {
          const at = sql.indexOf(`CREATE OR REPLACE FUNCTION public.${fn}`, from)
          if (at < 0) break
          from = at + 1
          const before = sql.slice(Math.max(0, at - 700), at)
          const ok = /column_name = 'variants'/.test(before) && /EXECUTE \$fn\$/.test(before)
          if (!ok) problems.push(`${file}: ${fn}`)
        }
      }
    }
    expect(problems).toEqual([])
  })

  it('the options migration really defines both functions', () => {
    const sql = read('supabase-migration-variants.sql')
    for (const fn of guarded) expect(sql).toContain(`CREATE OR REPLACE FUNCTION public.${fn}`)
  })
})

describe('files that must not come back', () => {
  // a static robots.txt would hide the server route that adds the sitemap and the private-page rules
  it('has no static robots.txt', () => expect(fs.existsSync(path.join(root, 'public/robots.txt'))).toBe(false))
  it('has no unused search page', () => {
    expect(fs.existsSync(path.join(root, 'src/pages/Search.jsx'))).toBe(false)
    expect(fs.existsSync(path.join(root, 'src/lib/searchProducts.js'))).toBe(false)
  })
  it('serves robots.txt and the sitemap from the server routes', () => {
    const v = JSON.parse(read('vercel.json'))
    const to = Object.fromEntries(v.rewrites.map(r => [r.source, r.destination]))
    expect(to['/robots.txt']).toBe('/api/robots')
    expect(to['/sitemap.xml']).toBe('/api/sitemap')
  })
})
