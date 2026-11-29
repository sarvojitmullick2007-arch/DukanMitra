import express from 'express'
import cors from 'cors'
import { env, integrations } from './config.js'
import { voiceRouter } from './routes/voice.js'
import { authRouter } from './routes/auth.js'
import { productsRouter } from './routes/products.js'
import { insightsRouter } from './routes/insights.js'
import { remindersRouter } from './routes/reminders.js'
import { shopRouter } from './routes/shop.js'
import { openaiClientReady } from './services/transcriber.js'
const app=express(); app.use(cors({origin:process.env.FRONTEND_ORIGIN??'http://localhost:5173'}));app.use(express.json({limit:'1mb'}))
app.get('/health',(_req,res)=>res.json({ok:true,integrations,openai:{configured:integrations.openai,clientReady:openaiClientReady()},transcription:integrations.openai&&openaiClientReady()?'ready':'not_configured'}))
app.use('/api/auth',authRouter)
app.use('/api/products',productsRouter)
app.use('/api/insights',insightsRouter)
app.use('/api/reminders',remindersRouter)
app.use('/api/shop',shopRouter)
app.use('/api/voice',voiceRouter)
app.use((error:unknown,_req:express.Request,res:express.Response,_next:express.NextFunction)=>{console.error(error);res.status(500).json({error:error instanceof Error?error.message:'Unexpected server error.'})})
app.listen(env.PORT,()=>console.log(`DukaanMitra API listening on :${env.PORT}`))
