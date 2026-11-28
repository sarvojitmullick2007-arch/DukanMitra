import { PrismaClient, Unit } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

const products: { name: string; brand: string | null; variant: string | null; baseUnit: Unit; sellingPrice: number; purchaseCost: number; lowStockThreshold: number; quantityBase: number }[] = [
  { name: 'Parle-G', brand: 'Parle', variant: '800g pack', baseUnit: Unit.PACKET, sellingPrice: 72, purchaseCost: 58, lowStockThreshold: 10, quantityBase: 4 },
  { name: 'Maggi Noodles', brand: 'Nestlé', variant: '70g pack', baseUnit: Unit.PACKET, sellingPrice: 14, purchaseCost: 11, lowStockThreshold: 12, quantityBase: 28 },
  { name: 'Amul Taaza Milk', brand: 'Amul', variant: '500ml', baseUnit: Unit.PACKET, sellingPrice: 29, purchaseCost: 25, lowStockThreshold: 12, quantityBase: 6 },
  { name: 'Tata Salt', brand: 'Tata', variant: '1kg', baseUnit: Unit.PACKET, sellingPrice: 30, purchaseCost: 25, lowStockThreshold: 8, quantityBase: 18 },
  { name: 'Aashirvaad Atta', brand: 'ITC', variant: '5kg', baseUnit: Unit.BOX, sellingPrice: 285, purchaseCost: 245, lowStockThreshold: 5, quantityBase: 9 },
  { name: 'Sugar', brand: 'Loose', variant: 'per kilogram', baseUnit: Unit.KILOGRAM, sellingPrice: 48, purchaseCost: 42, lowStockThreshold: 10, quantityBase: 22 },
  { name: 'Fortune Sunflower Oil', brand: 'Fortune', variant: '1 litre', baseUnit: Unit.BOTTLE, sellingPrice: 155, purchaseCost: 141, lowStockThreshold: 8, quantityBase: 14 },
]

async function main() {
  const email = 'demo@dukaanmitra.in'
  const passwordHash = await bcrypt.hash('demo1234', 10)
  const user = await prisma.user.upsert({
    where: { email },
    update: {},
    create: { email, passwordHash, name: 'Arjun Kumar' },
  })
  const existingShop = await prisma.shop.findFirst({ where: { ownerId: user.id } })
  const shop = existingShop ?? await prisma.shop.create({ data: { name: 'Kumar Store', ownerId: user.id } })
  const count = await prisma.product.count({ where: { shopId: shop.id } })
  if (count === 0) {
    for (const p of products) {
      await prisma.product.create({
        data: {
          shopId: shop.id,
          name: p.name,
          brand: p.brand,
          variant: p.variant,
          baseUnit: p.baseUnit,
          sellingPrice: p.sellingPrice,
          purchaseCost: p.purchaseCost,
          lowStockThreshold: p.lowStockThreshold,
          inventory: { create: { quantityBase: p.quantityBase } },
        },
      })
    }
  }
  console.log(`Seeded demo account ${email} / demo1234 with shop "${shop.name}".`)
}

main().catch(e => { console.error(e); process.exit(1) }).finally(() => prisma.$disconnect())