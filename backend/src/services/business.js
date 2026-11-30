import { Prisma, TransactionType } from '@prisma/client'
import { prisma } from '../lib/prisma.js'
import { matchProduct } from './product-matcher.js'
import { toBase } from './units.js'
import { AppError } from './errors.js'

const decimal = (n) => new Prisma.Decimal(n)

const QUERY_INTENTS = ['inventory_query', 'low_stock_query', 'sales_query', 'purchases_query', 'top_product_query', 'slow_movers_query']
const ACTION_INTENTS = ['record_sale', 'record_purchase', 'add_inventory', 'remove_inventory']

function periodStart(period) {
  const now = new Date()
  if (period === 'week') { const d = new Date(now); d.setDate(d.getDate() - 7); d.setHours(0, 0, 0, 0); return d }
  if (period === 'month') { const d = new Date(now); d.setMonth(d.getMonth() - 1); d.setHours(0, 0, 0, 0); return d }
  if (period === 'yesterday') { const d = new Date(now); d.setDate(d.getDate() - 1); d.setHours(0, 0, 0, 0); return d }
  now.setHours(0, 0, 0, 0); return now
}

export async function executeCommand(shopId, command, idempotencyKey, confirmed = false) {
  if (QUERY_INTENTS.includes(command.intent)) return answerQuery(shopId, command)
  if (command.intent === 'create_reminder') return createReminder(shopId, command)
  if (command.intent === 'undo_transaction') return undoLast(shopId, idempotencyKey)
  if (!ACTION_INTENTS.includes(command.intent)) throw new AppError('This command needs clarification before it can be executed.', 'clarification_required', 400)
  if (command.requiresConfirmation && !confirmed) return { status: 'confirmation_required', message: 'Please confirm the details before I change your shop records.', command }
  if (!command.quantity || !command.unit) throw new AppError('Please include the quantity and unit.', 'missing_quantity', 400)

  const unit = command.unit
  const match = await matchProduct(shopId, command)
  if (!match.product) return { status: 'clarification_required', message: match.clarification }
  const product = match.product
  let qty
  try {
    qty = toBase(command.quantity, command.unit, product.baseUnit)
  } catch {
    throw new AppError(`Cannot convert ${command.unit} to ${product.baseUnit}.`, 'unit_mismatch', 400)
  }

  return prisma.$transaction(async tx => {
    const existing = await tx.transaction.findUnique({ where: { idempotencyKey } })
    if (existing) return { status: 'already_processed', transactionId: existing.id, message: 'This request was already recorded.' }

    const inventory = await tx.inventory.findUniqueOrThrow({ where: { productId: product.id } })
    const isSale = command.intent === 'record_sale' || command.intent === 'remove_inventory'

    if (isSale) {
      const upd = await tx.inventory.updateMany({ where: { productId: product.id, quantityBase: { gte: qty } }, data: { quantityBase: { decrement: qty } } })
      if (upd.count === 0) throw new AppError(`Insufficient stock: only ${inventory.quantityBase.toString()} ${product.baseUnit.toLowerCase()} available.`, 'insufficient_stock', 409)
    } else {
      await tx.inventory.update({ where: { productId: product.id }, data: { quantityBase: { increment: qty } } })
    }

    const price = isSale ? product.sellingPrice : (command.price === undefined ? product.purchaseCost : decimal(command.price))
    if (isSale && !price) throw new AppError(`No selling price is set for ${product.name}. Please add a price first.`, 'missing_price', 409)
    const amount = price?.mul(qty) ?? null

    const transaction = await tx.transaction.create({ data: { shopId, type: isSale ? TransactionType.SALE : TransactionType.PURCHASE, idempotencyKey, amount, source: 'voice' } })
    if (isSale) await tx.sale.create({ data: { transactionId: transaction.id, items: { create: { productId: product.id, quantityBase: decimal(qty), unitPrice: price, lineTotal: amount } } } })
    else await tx.purchase.create({ data: { transactionId: transaction.id, items: { create: { productId: product.id, quantityBase: decimal(qty), unitCost: price, lineTotal: amount } } } })

    const remaining = inventory.quantityBase.toNumber() + (isSale ? -qty : qty)
    const verb = isSale ? 'Sold' : 'Added'
    return { status: 'executed', transactionId: transaction.id, message: `${verb} ${command.quantity} ${unit.toLowerCase()} of ${product.name}. ${remaining} ${product.baseUnit.toLowerCase()} remain.`, remaining }
  })
}

async function createReminder(shopId, command) {
  const text = command.product ? `Follow up on ${command.product}` : 'Shop reminder'
  const dueAt = new Date(Date.now() + 24 * 60 * 60 * 1000)
  const reminder = await prisma.reminder.create({ data: { shopId, text, dueAt } })
  return { status: 'answered', data: { id: reminder.id, text }, message: `Reminder set: ${text}.` }
}

async function undoLast(shopId, idempotencyKey) {
  const last = await prisma.transaction.findFirst({
    where: { shopId, type: { not: TransactionType.REVERSAL } },
    orderBy: { createdAt: 'desc' },
    include: { sale: { include: { items: true } }, purchase: { include: { items: true } }, adjustment: true },
  })
  if (!last) return { status: 'answered', message: 'There is no transaction to undo.' }
  const already = await prisma.transaction.findUnique({ where: { reversalOfId: last.id } })
  if (already) return { status: 'answered', message: 'The last transaction has already been undone.' }

  return prisma.$transaction(async tx => {
    const key = `undo-${idempotencyKey}`
    const dup = await tx.transaction.findUnique({ where: { idempotencyKey: key } })
    if (dup) return { status: 'already_processed', transactionId: dup.id, message: 'This undo was already recorded.' }

    if (last.sale) for (const it of last.sale.items) await tx.inventory.update({ where: { productId: it.productId }, data: { quantityBase: { increment: it.quantityBase } } })
    if (last.purchase) for (const it of last.purchase.items) {
      const upd = await tx.inventory.updateMany({ where: { productId: it.productId, quantityBase: { gte: it.quantityBase } }, data: { quantityBase: { decrement: it.quantityBase } } })
      if (upd.count === 0) throw new AppError('Cannot undo purchase: stock is lower than the purchased quantity.', 'insufficient_stock', 409)
    }
    if (last.adjustment) await tx.inventory.update({ where: { productId: last.adjustment.productId }, data: { quantityBase: { increment: last.adjustment.quantityDeltaBase.mul(-1) } } })

    const reversal = await tx.transaction.create({ data: { shopId, type: TransactionType.REVERSAL, idempotencyKey: key, source: 'voice', reversalOfId: last.id, note: `Undo of ${last.id}` } })
    return { status: 'executed', transactionId: reversal.id, message: 'The last transaction has been undone. Your records now reflect the reversal.' }
  })
}

async function answerQuery(shopId, command) {
  if (command.intent === 'low_stock_query') {
    const items = await prisma.product.findMany({ where: { shopId }, include: { inventory: true } })
    const low = items.filter(p => p.inventory && p.inventory.quantityBase.lessThanOrEqualTo(p.lowStockThreshold))
    return { status: 'answered', data: low.map(p => ({ name: p.name, quantity: p.inventory?.quantityBase.toString(), unit: p.baseUnit })), message: low.length ? `${low.length} items are low in stock: ${low.map(p => p.name).join(', ')}.` : 'No items are currently low in stock.' }
  }
  if (command.intent === 'sales_query' || command.intent === 'purchases_query') {
    const since = periodStart(command.period)
    const type = command.intent === 'purchases_query' ? TransactionType.PURCHASE : TransactionType.SALE
    const total = await prisma.transaction.aggregate({ where: { shopId, type, createdAt: { gte: since } }, _sum: { amount: true } })
    const label = command.intent === 'purchases_query' ? 'purchases' : 'sales'
    const period = command.period ?? 'today'
    return { status: 'answered', data: { revenue: total._sum.amount?.toString() ?? '0' }, message: `Recorded ${label} for ${period === 'yesterday' ? 'yesterday' : `this ${period}`} are ₹${total._sum.amount?.toString() ?? '0'}.` }
  }
  if (command.intent === 'top_product_query') {
    const since = periodStart(command.period)
    const items = await prisma.saleItem.findMany({ where: { sale: { transaction: { shopId, type: TransactionType.SALE, createdAt: { gte: since } } } }, include: { product: true } })
    const tally = new Map()
    for (const it of items) { const e = tally.get(it.productId) ?? { name: it.product.name, qty: 0 }; e.qty += it.quantityBase.toNumber(); tally.set(it.productId, e) }
    const top = [...tally.values()].sort((a, b) => b.qty - a.qty)[0]
    return { status: 'answered', data: top ?? null, message: top ? `${top.name} is the top-selling product with ${Number(top.qty.toFixed(2))} sold.` : 'No sales recorded in this period yet.' }
  }
  if (command.intent === 'slow_movers_query') {
    const since = periodStart(command.period)
    const sold = await prisma.saleItem.findMany({ where: { sale: { transaction: { shopId, type: TransactionType.SALE, createdAt: { gte: since } } } }, select: { productId: true } })
    const soldIds = new Set(sold.map(s => s.productId))
    const all = await prisma.product.findMany({ where: { shopId } })
    const slow = all.filter(p => !soldIds.has(p.id))
    return { status: 'answered', data: slow.map(p => p.name), message: slow.length ? `These products had no sales in this period: ${slow.map(p => p.name).join(', ')}.` : 'All products had sales in this period.' }
  }
  const match = await matchProduct(shopId, command)
  if (!match.product) return { status: 'clarification_required', message: match.clarification }
  return { status: 'answered', data: { name: match.product.name, quantity: match.product.inventory?.quantityBase.toString(), unit: match.product.baseUnit }, message: `${match.product.name}: ${match.product.inventory?.quantityBase.toString() ?? '0'} ${match.product.baseUnit.toLowerCase()} in stock.` }
}