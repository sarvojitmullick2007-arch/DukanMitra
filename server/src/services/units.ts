import { Unit } from '@prisma/client'
const mass: Partial<Record<Unit, number>> = { GRAM: 1, KILOGRAM: 1000 }
const liquid: Partial<Record<Unit, number>> = { MILLILITRE: 1, LITRE: 1000 }
export function toBase(quantity:number, unit:Unit, base:Unit){
  if(unit===base) return quantity
  const source=mass[unit] ?? liquid[unit], target=mass[base] ?? liquid[base]
  if(!source || !target || Boolean(mass[unit]) !== Boolean(mass[base])) throw new Error(`Cannot convert ${unit} to ${base}`)
  return quantity*source/target
}
