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
        if (file === 'supabase-migration-reopen.sql' && fn === 'adjust_stock_on_status') continue // newer, and option-aware (checked below)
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

  it('the re-open migration keeps the option-aware stock logic, never blocks on stock, and matches the options migration', () => {
    const fnOf = (file) => {
      const sql = read(file)
      const at = sql.indexOf('CREATE OR REPLACE FUNCTION public.adjust_stock_on_status')
      return sql.slice(at, sql.indexOf('END $$;', at) + 7)
    }
    const reopen = fnOf('supabase-migration-reopen.sql')
    expect(reopen).toContain("e->>'bundle'")          // options and bundles use more than one unit
    expect(reopen).toContain('GREATEST(stock')        // stock stops at 0 instead of refusing
    expect(reopen).not.toMatch(/RAISE EXCEPTION/)     // so the admin can always change an order
    expect(fnOf('supabase-migration-variants.sql')).toBe(reopen) // re-running either file gives the same result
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
