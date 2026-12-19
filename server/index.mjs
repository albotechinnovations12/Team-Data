import express from 'express'
import helmet from 'helmet'
import {rateLimit} from 'express-rate-limit'
import {MongoClient,ObjectId} from 'mongodb'
import {randomBytes,timingSafeEqual,createHash,createHmac} from 'node:crypto'
import {fileURLToPath} from 'node:url'

const {MONGODB_URI,ADMIN_USER_ID,ADMIN_PASSWORD,JWT_SECRET,PORT=3100}=process.env
const production=process.argv.includes('--production') || process.env.NODE_ENV==='production'
const demo=!MONGODB_URI
if(production && demo)throw Error('Configure MongoDB')
if(!ADMIN_USER_ID || !ADMIN_PASSWORD || ADMIN_PASSWORD.length<16 || !JWT_SECRET || Buffer.byteLength(JWT_SECRET)<32)
  throw Error('Configure ADMIN_USER_ID, a password of at least 16 characters, and JWT_SECRET of at least 32 bytes')
const mongo=demo?null:new MongoClient(MONGODB_URI,{serverSelectionTimeoutMS:production?30000:5000})
const db=mongo?.db().collection('teamProfiles')
async function checkDatabase(){
  if(!mongo)return true
  try{
    await mongo.db().command({ping:1})
    return true
  }catch(error){
    console.error('MongoDB unavailable:',error.code || error.name)
    return false
  }
}
const connected=await checkDatabase()
if(production && !connected)throw Error('Cannot start without MongoDB')
const rows=[], revokedTokens=new Map()
const app=express()
app.use(helmet({contentSecurityPolicy:{directives:{imgSrc:["'self'",'data:','blob:']}}}))
app.use('/api',(_,res,next)=>{res.set('Cache-Control','no-store');next()})
app.get('/api/status',async (_,res)=>res.json({demo,available:await checkDatabase()}))
const limit=max=>rateLimit({windowMs:900000,max})
const hash=s=>createHash('sha256').update(s).digest()
const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url')
const sign=value=>createHmac('sha256',JWT_SECRET).update(value).digest('base64url')
function issueToken(){
  const now=Math.floor(Date.now()/1000)
  const unsigned=encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:ADMIN_USER_ID,iat:now,exp:now+3600,jti:randomBytes(16).toString('base64url')})
  return unsigned+'.'+sign(unsigned)
}
function verifyToken(token){
  if(typeof token!=='string' || token.length>2048)return null
  const parts=token.split('.')
  if(parts.length!==3)return null
  const [header,payload,signature]=parts
  const expected=sign(header+'.'+payload)
  if(signature.length!==expected.length || !timingSafeEqual(Buffer.from(signature),Buffer.from(expected)))return null
  try{
    const meta=JSON.parse(Buffer.from(header,'base64url').toString())
    const claims=JSON.parse(Buffer.from(payload,'base64url').toString())
    if(meta.alg!=='HS256' || meta.typ!=='JWT' || claims.sub!==ADMIN_USER_ID ||
       !Number.isInteger(claims.exp) || claims.exp<=Math.floor(Date.now()/1000) ||
       typeof claims.jti!=='string' || revokedTokens.has(claims.jti))return null
    return claims
  }catch{return null}
}
app.post('/api/login',limit(10),express.json({limit:'2kb'}),(req,res)=>{
  const userId=typeof req.body?.userId==='string'?req.body.userId:''
  const password=typeof req.body?.password==='string'?req.body.password:''
  if(!timingSafeEqual(hash(userId),hash(ADMIN_USER_ID)) || !timingSafeEqual(hash(password),hash(ADMIN_PASSWORD)))
    return res.sendStatus(401)
  res.json({token:issueToken()})
})
app.use('/api/admin',(req,res,next)=>{
  const match=/^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.exec(req.get('Authorization')||'')
  const claims=verifyToken(match?.[1])
  if(!claims)return res.sendStatus(401)
  req.claims=claims
  next()
})
app.delete('/api/admin/session',(req,res)=>{
  const now=Math.floor(Date.now()/1000)
  for(const [jti,exp] of revokedTokens)if(exp<=now)revokedTokens.delete(jti)
  revokedTokens.set(req.claims.jti,req.claims.exp)
  res.sendStatus(204)
})
// Admit requests before reading any large bodies. Waiting clients get TCP backpressure.
let active=0
const waiting=new Set()
function schedule(req,res,next){
  if(Number(req.get('content-length'))>10485760)return res.sendStatus(413)
  if(!req.is(['image/jpeg','image/png','image/webp']))return res.sendStatus(415)
  if(waiting.size>=60)return res.set('Retry-After','15').sendStatus(503)
  function start(){
    waiting.delete(start)
    clearTimeout(timer)
    active++
    let finished=false
    function release(){
      if(finished)return
      finished=true
      active--
      waiting.values().next().value?.()
    }
    res.once('finish',release)
    res.once('close',release)
    next()
  }
  let timer
  if(active<4)return start()
  waiting.add(start)
  timer=setTimeout(()=>{
    waiting.delete(start)
    res.set('Retry-After','15').sendStatus(503)
  },90000)
  res.once('close',()=>{clearTimeout(timer);waiting.delete(start)})
}
app.post('/api/profiles',limit(120),schedule,express.raw({type:'image/*',limit:'10mb',inflate:false}),async(req,res)=>{
  let input
  try{input=JSON.parse(decodeURIComponent(req.get('X-Profile')))}catch{return res.sendStatus(400)}
  const photo=req.body
  if(!Buffer.isBuffer(photo))return res.sendStatus(400)
  const type=photo.subarray(0,3).toString('hex')==='ffd8ff'?'jpeg':
    photo.subarray(0,8).toString('hex')==='89504e470d0a1a0a'?'png':
    photo.toString('latin1',0,4)==='RIFF' && photo.toString('latin1',8,12)==='WEBP'?'webp':null
  if(!type || !req.is('image/'+type))return res.sendStatus(400)
  const record={_id:new ObjectId(),createdAt:new Date(),type,photo}
  for(const key of ['name','designation','linkedin','instagram','portfolio']){
    const value=input?.[key]??''
    if(typeof value!=='string')return res.sendStatus(400)
    const v=value.trim()
    if(['name','designation'].includes(key)){
      if(!v || v.length>100)return res.sendStatus(400)
    }else if(v && (v.length>400 || !/^https?:\/\//i.test(v) || !URL.canParse(v)))return res.sendStatus(400)
    record[key]=v
  }
  if(db)await db.insertOne(record)
  else {if(rows.length>=60 || rows.reduce((size,r)=>size+r.photo.length,photo.length)>128*1024*1024)return res.sendStatus(503);rows.unshift(record)}
  res.sendStatus(201)
})
app.get('/api/admin/profiles',async(_,res)=>{
  res.json(db?await db.find({},{projection:{photo:0}}).sort({_id:-1}).toArray():rows.map(({photo,...info})=>info))
})
app.get('/api/admin/photo/:id',async(req,res)=>{
  const id=req.params.id
  if(!ObjectId.isValid(id))return res.sendStatus(404)
  const row=db?await db.findOne({_id:new ObjectId(id)}):rows.find(r=>String(r._id)===id)
  if(!row)return res.sendStatus(404)
  res.type('image/'+row.type).send(db?Buffer.from(row.photo.value()):row.photo)
})
const dir=fileURLToPath(new URL('../client/dist/',import.meta.url))
app.use(express.static(dir))
app.get('/admin',(_,res)=>res.sendFile(dir+'index.html'))
app.use((err,req,res,next)=>{
  if(res.headersSent)return next(err)
  if(req.aborted)return
  const code=err.status || (err.name?.startsWith('Mongo')?503:500)
  console.error('Request failed',code,err.name)
  res.sendStatus(code)
})
export default app
if(process.env.EMBED_TEAM_API!=='1' || production)app.listen(PORT,production?'0.0.0.0':'127.0.0.1',()=>console.log('Port',PORT,demo?'Temporary preview':connected?'MongoDB connected':'MongoDB unavailable - refresh after restoring access'))
