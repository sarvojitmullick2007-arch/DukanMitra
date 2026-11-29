import { prisma } from '../lib/prisma.js'
import type { StructuredCommand } from '../types.js'

export async function matchProduct(shopId:string, command:StructuredCommand){
  if(!command.product) throw new Error('Please say the product name.')
  const candidates=await prisma.product.findMany({ where:{ shopId, name:{contains:command.product,mode:'insensitive'}, ...(command.brand?{brand:{contains:command.brand,mode:'insensitive'}}:{}) }, include:{inventory:true}, take:3 })
  if(candidates.length===0) throw new Error(`No product matched “${command.product}”.`)
  if(candidates.length>1) return { product:null, clarification:`Which ${command.product} do you mean: ${candidates.map(p=>[p.brand,p.name,p.variant].filter(Boolean).join(' ')).join(' or ')}?` }
  return {product:candidates[0], clarification:null}
}
