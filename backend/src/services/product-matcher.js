import { prisma } from '../lib/prisma.js'
import { AppError } from './errors.js'

export async function matchProduct(shopId, command) {
  if (!command.product) throw new AppError('Please say the product name.', 'missing_product', 400)
  const candidates = await prisma.product.findMany({ where: { shopId, name: { contains: command.product, mode: 'insensitive' }, ...(command.brand ? { brand: { contains: command.brand, mode: 'insensitive' } } : {}) }, include: { inventory: true }, take: 3 })
  if (candidates.length === 0) throw new AppError(`No product matched “${command.product}”.`, 'product_not_found', 404)
  if (candidates.length > 1) return { product: null, clarification: `Which ${command.product} do you mean: ${candidates.map(p => [p.brand, p.name, p.variant].filter(Boolean).join(' ')).join(' or ')}?` }
  return { product: candidates[0], clarification: null }
}