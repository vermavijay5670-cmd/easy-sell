// "Original price" (MRP) shown struck through next to the selling price, e.g.  ₹1,994  ~~₹4,999~~  60% off.
// It is for display only: the shop always charges the selling price (the database never reads the original price).

// the original price when it is really higher than the selling price, otherwise null
export const validMrp = (price, mrp) => {
  const p = Number(price), m = Number(mrp)
  return m > p && p > 0 ? m : null
}

// whole-number percentage saved, 0 when there is no (visible) discount
export const discountPercent = (price, mrp) => {
  const m = validMrp(price, mrp)
  return m ? Math.round(((m - Number(price)) / m) * 100) : 0
}
