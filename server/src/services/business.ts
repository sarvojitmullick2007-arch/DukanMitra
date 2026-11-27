import { Prisma, TransactionType } from '@prisma/client'
import { prisma } from '../lib/prisma.js'
import type { StructuredCommand } from '../types.js'
import { matchProduct } from './product-matcher.js'
import { toBase } from './units.js'

const decimal=(n:number)=>new Prisma.Decimal(n)
export async function executeCommand(shopId:string, command:StructuredCommand, idempotencyKey:string){
  if(command.intent==='inventory_query' || command.intent==='low_stock_query' || command.intent==='sales_query') return answerQuery(shopId,command)
  if(!['record_sale','record_purchase','add_inventory','remove_inventory'].includes(command.intent)) throw new Error('This command needs clarification before it can be executed.')
  if(command.requiresConfirmation) return {status:'confirmation_required', message:'Please confirm the details before I change your shop records.', command}
  if(!command.quantity || !command.unit) throw new Error('Please include the quantity and unit.')
  const unit=command.unit
  const match=await matchProduct(shopId,command)
  if(!match.product) return {status:'clarification_required', message:match.clarification}
  const product=match.product, qty=toBase(command.quantity,command.unit,product.baseUnit)
  return prisma.$transaction(async tx=>{
    const existing=await tx.transaction.findUnique({where:{idempotencyKey}})
    if(existing) return {status:'already_processed', transactionId:existing.id, message:'This request was already recorded.'}
    const inventory=await tx.inventory.findUniqueOrThrow({where:{productId:product.id}})
    const isSale=command.intent==='record_sale' || command.intent==='remove_inventory'
    if(isSale && inventory.quantityBase.lessThan(qty)) throw new Error(`Insufficient stock: only ${inventory.quantityBase.toString()} ${product.baseUnit.toLowerCase()} available.`)
    const price=isSale ? product.sellingPrice : (command.price===undefined?product.purchaseCost:decimal(command.price))
    if(isSale && !price) throw new Error(`No selling price is set for ${product.name}. Please add a price first.`)
    const amount=price?.mul(qty) ?? null
    const transaction=await tx.transaction.create({data:{shopId,type:isSale?TransactionType.SALE:TransactionType.PURCHASE,idempotencyKey,amount,source:'voice'}})
    await tx.inventory.update({where:{productId:product.id},data:{quantityBase:{increment:isSale?-qty:qty}}})
    if(isSale) await tx.sale.create({data:{transactionId:transaction.id,items:{create:{productId:product.id,quantityBase:decimal(qty),unitPrice:price!,lineTotal:amount!}}}})
    else await tx.purchase.create({data:{transactionId:transaction.id,items:{create:{productId:product.id,quantityBase:decimal(qty),unitCost:price,lineTotal:amount}}}})
    const remaining=inventory.quantityBase.toNumber()+(isSale?-qty:qty)
    const verb=isSale?'Sold':'Added'
    return {status:'executed',transactionId:transaction.id,message:`${verb} ${command.quantity} ${unit.toLowerCase()} of ${product.name}. ${remaining} ${product.baseUnit.toLowerCase()} remain.`,remaining}
  })
}
async function answerQuery(shopId:string, command:StructuredCommand){
  if(command.intent==='low_stock_query'){
    const items=await prisma.product.findMany({where:{shopId},include:{inventory:true}})
    const low=items.filter(p=>p.inventory && p.inventory.quantityBase.lessThanOrEqualTo(p.lowStockThreshold))
    return {status:'answered',data:low.map(p=>({name:p.name,quantity:p.inventory?.quantityBase.toString(),unit:p.baseUnit})),message:low.length?`${low.length} items are low in stock.`:'No items are currently low in stock.'}
  }
  if(command.intent==='sales_query'){
    const date=new Date(); if(command.period==='week')date.setDate(date.getDate()-7); else if(command.period==='month')date.setMonth(date.getMonth()-1); else date.setHours(0,0,0,0)
    const total=await prisma.transaction.aggregate({where:{shopId,type:TransactionType.SALE,createdAt:{gte:date}},_sum:{amount:true}})
    return {status:'answered',data:{revenue:total._sum.amount?.toString()??'0'},message:`Recorded sales for this ${command.period??'period'} are ₹${total._sum.amount?.toString()??'0'}.`}
  }
  const match=await matchProduct(shopId,command); if(!match.product)return {status:'clarification_required',message:match.clarification}
  return {status:'answered',data:{name:match.product.name,quantity:match.product.inventory?.quantityBase.toString(),unit:match.product.baseUnit},message:`${match.product.name}: ${match.product.inventory?.quantityBase.toString()??'0'} ${match.product.baseUnit.toLowerCase()} in stock.`}
}
