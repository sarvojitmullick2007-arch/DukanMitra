import express from 'express'
import cors from 'cors'
import { env, integrations } from './config.js'
import { voiceRouter } from './routes/voice.js'
const app=express(); app.use(cors({origin:process.env.FRONTEND_ORIGIN??'http://localhost:5173'}));app.use(express.json({limit:'1mb'}))
app.get('/health',(_req,res)=>res.json({ok:true,integrations}))
app.use('/api/voice',voiceRouter)
app.use((error:unknown,_req:express.Request,res:express.Response,_next:express.NextFunction)=>{console.error(error);res.status(500).json({error:error instanceof Error?error.message:'Unexpected server error.'})})
app.listen(env.PORT,()=>console.log(`DukaanMitra API listening on :${env.PORT}`))
