import { Router } from 'express'
import multer from 'multer'
import OpenAI from 'openai'
import { env, integrations } from '../config.js'
import { prisma } from '../lib/prisma.js'
import { interpretCommand } from '../services/interpreter.js'
import { executeCommand } from '../services/business.js'
import { requireAuth } from '../middleware/auth.js'

export const voiceRouter=Router(); const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:15*1024*1024}})
voiceRouter.get('/status',(_req,res)=>res.json({mode:integrations.database&&integrations.openai?'live':'demo',integrations}))
voiceRouter.post('/transcribe',requireAuth,upload.single('audio'),async(req,res,next)=>{try{
  if(!integrations.openai) return res.status(503).json({error:'Voice transcription is unavailable until OPENAI_API_KEY is configured.'})
  if(!req.file || req.file.size<100) return res.status(400).json({error:'The recording was empty or too short.'})
  const client=new OpenAI({apiKey:env.OPENAI_API_KEY}); const bytes=new Uint8Array(req.file.buffer); const file=new File([bytes],req.file.originalname||'recording.webm',{type:req.file.mimetype})
  const result=await client.audio.transcriptions.create({file,model:'gpt-transcribe' as never})
  const interaction=await prisma.voiceInteraction.create({data:{shopId:req.auth!.shopId,transcript:result.text,status:'TRANSCRIBED'}})
  res.json({interactionId:interaction.id,transcript:result.text})
}catch(error){next(error)}})
voiceRouter.post('/interpret',requireAuth,async(req,res,next)=>{try{
  const text=String(req.body?.text??'').trim(); if(!text)return res.status(400).json({error:'A transcript is required.'})
  const command=await interpretCommand(text); res.json({command})
}catch(error){next(error)}})
voiceRouter.post('/execute',requireAuth,async(req,res,next)=>{try{
  const command=req.body?.command, key=req.header('idempotency-key'); if(!key)return res.status(400).json({error:'An idempotency key is required.'})
  const result=await executeCommand(req.auth!.shopId,command,key);res.json(result)
}catch(error){next(error)}})
