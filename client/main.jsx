import React,{useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import './style.css'

const socials=[['linkedin','LinkedIn','https://linkedin.com/in/username'],['instagram','Instagram','https://instagram.com/username'],['portfolio','Portfolio','https://yourwebsite.com']]

function Form({state}){
 const [preview,setPreview]=useState(''),[message,setMessage]=useState('')
 useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview)},[preview])
 async function submit(event){
  event.preventDefault()
  const {picture,...details}=Object.fromEntries(new FormData(event.currentTarget))
  setMessage('Saving…')
  try{
   const response=await fetch('/api/profiles',{method:'POST',headers:{'Content-Type':picture.type,'X-Profile':encodeURIComponent(JSON.stringify(details))},body:picture})
   setMessage(response.ok?'done':response.status===400?'Check your name, designation, photo format and links.':response.status===503?'Database unavailable. Please try again shortly.':'Unable to save. Please try again.')
  }catch{setMessage('Connection lost. Please try again.')}
 }
 async function choosePhoto(event){
  const input=event.currentTarget,file=input.files[0]
  setPreview('');setMessage('')
  if(!file)return
  try{
   if(file.size>10485760)throw Error()
   const image=await createImageBitmap(file);image.close()
   if(input.files[0]===file)setPreview(URL.createObjectURL(file))
  }catch{input.value='';setMessage('Choose a valid image up to 10 MB.')}
 }
 if(message==='done')return <section className="success"><span className="check">✓</span><p className="eyebrow">Submission complete</p><h2>{state.demo?'Preview saved':'Profile submitted'}</h2><p>{state.demo?'This entry lasts until the server restarts.':'Thank you for sharing your team details.'}</p></section>
 return <form className="profile-form" onSubmit={submit}><div className="form-heading"><div><p className="eyebrow">Team directory / Profile details</p><h2>Your information</h2></div><span>* Required fields</span></div><div className="form-body">
  <div className="identity"><label className="photo">{preview?<img src={preview} alt="Your photo preview"/>:<span className="photo-placeholder">PHOTO</span>}<strong>{preview?'Change photo':'Upload photo'}</strong><small>JPG, PNG or WebP · Max 10 MB</small><input aria-label="Professional photo" type="file" name="picture" required accept="image/jpeg,image/png,image/webp" onChange={choosePhoto}/></label><div className="identity-fields"><label>Full name <span className="asterisk">*</span><input required maxLength={100} pattern=".*\S.*" name="name" placeholder="Enter your full name" autoComplete="name"/></label><label>Designation <span className="asterisk">*</span><input required maxLength={100} pattern=".*\S.*" name="designation" placeholder="e.g. Robotics Instructor" autoComplete="organization-title"/></label></div></div>
  <div className="section-heading"><div><p className="eyebrow">Online presence</p><h3>Social links</h3></div><span>Optional</span></div><div className="socials">{socials.map(([key,label,placeholder])=><label key={key}>{label}<input name={key} maxLength={400} type="url" pattern="https?://.+" placeholder={placeholder} inputMode="url"/></label>)}</div><div className="message" role="alert">{message}</div>
 </div><footer><p>Submissions are visible to the developer only.</p><button disabled={!preview||message==='Saving…'||!state.available}>Submit profile <span aria-hidden="true">→</span></button></footer></form>
}

function Profile({row,headers}){
 const [image,setImage]=useState('')
 useEffect(()=>{let url,alive=true;fetch('/api/admin/photo/'+row._id,{headers}).then(response=>{if(!response.ok)throw Error();return response.blob()}).then(blob=>{if(alive){url=URL.createObjectURL(blob);setImage(url)}}).catch(()=>{if(alive)setImage('error')});return()=>{alive=false;if(url)URL.revokeObjectURL(url)}},[row._id])
 return <section className="profile-card">{image==='error'?'Photo unavailable. Sign in again.':image&&<><img src={image} alt={row.name}/><a className="download-button" download={row.name+'.'+row.type} href={image}>Download photo</a></>}<h2>{row.name}</h2><p>{row.designation}</p><small>{new Date(row.createdAt).toLocaleString()}</small>{socials.map(([key])=>row[key]&&<div key={key}>{key} · <a href={row[key]} target="_blank" rel="noreferrer">{row[key]}</a></div>)}</section>
}

function Admin(){
 const [session,setSession]=useState(null),[message,setMessage]=useState('')
 async function login(event){
  event.preventDefault()
  try{
   const response=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({userId:event.currentTarget.userId.value,password:event.currentTarget.password.value})})
   if(!response.ok)return setMessage('Sign-in failed. Check your user ID and password or try again later.')
   const headers={Authorization:'Bearer '+(await response.json()).token}
   const profiles=await fetch('/api/admin/profiles',{headers})
   if(!profiles.ok)throw Error()
   setSession({headers,rows:await profiles.json()});setMessage('')
  }catch{setMessage('Unable to load profiles.')}
 }
 useEffect(()=>{if(session){const timeout=setTimeout(()=>setSession(null),3600000);return()=>clearTimeout(timeout)}},[session])
 return session?<div className="admin"><div className="admin-heading"><h2>Participant details ({session.rows.length})</h2><button className="secondary" onClick={()=>{fetch('/api/admin/session',{method:'DELETE',headers:session.headers});setSession(null)}}>Sign out</button></div>{session.rows.length===0&&<p>No submissions yet.</p>}{session.rows.map(row=><Profile key={row._id} row={row} headers={session.headers}/>)}</div>:<form className="login" onSubmit={login}><p className="eyebrow">Restricted access</p><h2>Admin sign-in</h2><label>User ID<input required name="userId" type="text" autoComplete="username"/></label><label>Password<input required name="password" type="password" autoComplete="current-password"/></label><p role="alert">{message}</p><button>Sign in</button></form>
}

function PublicApp(){
 const [state,setState]=useState(null)
 useEffect(()=>{fetch('/api/status').then(response=>{if(!response.ok)throw Error();return response.json()}).then(setState).catch(()=>setState({available:false,offline:true}))},[])
 return <><header><div className="header-inner"><a href="/" className="brand">AlboTech<span>Innovations</span></a><span className="header-label">Team directory</span></div></header><div className="banner"><div className="banner-inner"><p className="eyebrow">People &amp; expertise</p><h1>Build the team directory.</h1><p>Add your details so colleagues can put a face to your work and find you online.</p></div></div><main>{state?.available===false&&<aside role="status">{state.offline?'Server unavailable. Check that the application is running.':'MongoDB unavailable. Please try again shortly.'}</aside>}{state?.demo&&<aside role="status">Local preview · Entries are stored until the server restarts.</aside>}<Form state={state||{available:false}}/></main><div className="page-end">AlboTech Innovations <span>© {new Date().getFullYear()}</span></div></>
}
function App(){
 if(location.pathname==='/admin' || location.pathname==='/admin/')return <><header><div className="header-inner"><div className="brand">AlboTech<span>Innovations</span></div><span className="header-label">Admin portal</span></div></header><main className="admin-main"><Admin/></main></>
 return <PublicApp/>
}
createRoot(document.querySelector('#root')).render(<App/>)
