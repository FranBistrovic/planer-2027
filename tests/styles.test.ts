import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.(tsx?|css)$/.test(f) && !f.endsWith('tokens.css'))

describe('zajednički stil', () => {
  it('boje i zamućenje postoje samo u tokens.css', () => {
    expect(files.length).toBeGreaterThan(10)
    for (const file of files) {
      const source = readFileSync(join('src', file), 'utf8')
      expect(source, file).not.toMatch(/#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(|backdrop-filter|backdrop-blur/i)
    }
  })

  it('tamna tema je ista prema uređaju i za ručni izbor', () => {
    const css = readFileSync('src/styles/tokens.css', 'utf8')
    const block = (selector: string) => css.split(`${selector} {`)[1].split('}')[0].replace(/\s+/g, ' ').trim()
    const dark = block(':root[data-theme="dark"]')
    expect(dark).toContain('--ink:')
    expect(block(':root:not([data-theme="light"])')).toBe(dark)
  })
})
