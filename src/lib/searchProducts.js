// Finds products for a typed search. Every word typed must appear somewhere in the product's name,
// description, unit, badge or category (English or Hindi); matches in the name come first.
const norm = (s) => String(s ?? '').toLowerCase()

export function searchProducts(products, query, categories = []) {
  const words = norm(query).split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const catName = new Map(categories.map(c => [c.id, norm(c.name)]))
  return products
    .map(p => {
      const name = `${norm(p.name)} ${norm(p.name_hi)}`
      const rest = `${norm(p.description)} ${norm(p.description_hi)} ${norm(p.unit)} ${norm(p.badge)} ${norm(p.category)} ${catName.get(p.category) || ''}`
      if (!words.every(w => name.includes(w) || rest.includes(w))) return null
      return { p, score: words.filter(w => name.includes(w)).length }
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .map(x => x.p)
}
