const mass = { GRAM: 1, KILOGRAM: 1000 }
const liquid = { MILLILITRE: 1, LITRE: 1000 }
export function toBase(quantity, unit, base) {
  if (unit === base) return quantity
  const source = mass[unit] ?? liquid[unit], target = mass[base] ?? liquid[base]
  if (!source || !target || Boolean(mass[unit]) !== Boolean(mass[base])) throw new Error(`Cannot convert ${unit} to ${base}`)
  return quantity * source / target
}