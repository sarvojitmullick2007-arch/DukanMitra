/** Backend boundary for production voice flows. No OpenAI key is ever present here. */
const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000'
export async function getVoiceStatus(){
  const response=await fetch(`${API_URL}/api/voice/status`)
  if(!response.ok) throw new Error('Voice service is unavailable.')
  return response.json() as Promise<{mode:'live'|'demo';integrations:{database:boolean;openai:boolean}}>
}
export async function uploadRecording(audio:Blob, token:string){
  const form=new FormData();form.append('audio',audio,'recording.webm')
  const response=await fetch(`${API_URL}/api/voice/transcribe`,{method:'POST',headers:{Authorization:`Bearer ${token}`},body:form})
  if(!response.ok) throw new Error((await response.json()).error??'Transcription failed.')
  return response.json() as Promise<{interactionId:string;transcript:string}>
}
