// Swiftalk PRO - fully functional, beautiful UI embedded
const path = require('path');
const fs = require('fs');
const http = require('http');
const express = require('express');
const WebSocket = require('ws');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const cors = require('cors');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server, path: '/ws' });

const PORT = process.env.PORT || 3000;
const UPLOADS = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOADS)) fs.mkdirSync(UPLOADS, { recursive: true });

// In-memory demo stores
let users = []; // {id,pseudo,hash,photoUrl,createdAt}
let rooms = [{ id:'general', type:'room', name:'Général', createdAt:Date.now() }];
let messages = []; // {id,roomId,authorId,authorPseudo,text,attachment,createdAt}

function hash(s){ let h=0; for(let i=0;i<s.length;i++) h=(h*31 + s.charCodeAt(i))>>>0; return h.toString(16); }

app.use(cors());
app.use(express.json({limit:'10mb'}));
app.use('/uploads', express.static(UPLOADS));

// Multer for uploads
const storage = multer.diskStorage({
  destination: (req,file,cb)=>cb(null, UPLOADS),
  filename: (req,file,cb)=> cb(null, Date.now() + '_' + (file.originalname||'file').replace(/[^a-zA-Z0-9_\-\.]/g,'_'))
});
const upload = multer({ storage });

// --- REST API ---
app.post('/api/register', (req,res)=>{
  const { pseudo, password } = req.body||{};
  if (!pseudo || !password) return res.status(400).json({ error:'pseudo + password required' });
  if (users.find(u=>u.pseudo.toLowerCase()===String(pseudo).toLowerCase())) return res.status(409).json({ error:'pseudo already exists' });
  const user = { id: uuidv4(), pseudo, hash: hash(password), createdAt: Date.now(), photoUrl: null };
  users.push(user);
  res.json({ ok:true, user: { id:user.id, pseudo:user.pseudo, photoUrl:user.photoUrl } });
});

app.post('/api/login', (req,res)=>{
  const { pseudo, password } = req.body||{};
  const u = users.find(x=>x.pseudo.toLowerCase()===String(pseudo||'').toLowerCase());
  if (!u || u.hash !== hash(password||'')) return res.status(401).json({ error:'invalid credentials' });
  res.json({ ok:true, user: { id:u.id, pseudo:u.pseudo, photoUrl:u.photoUrl } });
});

app.post('/api/upload', upload.single('file'), (req,res)=>{
  if (!req.file) return res.status(400).json({ error:'no file' });
  res.json({ ok:true, url:`/uploads/${req.file.filename}`, mime:req.file.mimetype });
});

app.post('/api/profilePhoto', upload.single('file'), (req,res)=>{
  if (!req.file) return res.status(400).json({ error:'no file' });
  const { userId } = req.body||{};
  const u = users.find(x=>x.id===userId);
  if (!u) return res.status(404).json({ error:'user not found' });
  u.photoUrl = `/uploads/${req.file.filename}`;
  res.json({ ok:true, url: u.photoUrl });
});

app.get('/api/users/search', (req,res)=>{
  const q = String(req.query.q||'').toLowerCase();
  const found = users.filter(u=>u.pseudo.toLowerCase().includes(q)).map(u=>({ id:u.id, pseudo:u.pseudo, photoUrl:u.photoUrl }));
  res.json({ users: found });
});

// --- Embedded UI (HTML + CSS + JS) ---
const ui = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Swiftalk</title>
<style>
:root{
  --bg:#0c1024; --panel:#101635; --panel-2:#0b1130; --ink:#e9efff; --ink-dim:#9fb0dc; --border:rgba(255,255,255,.08);
  --accent:#5aa0ff; --accent-2:#3b82f6; --bubble:#182042; --bubble-me:#0d382a; --pill:#1d2a57; --ok:#2ed573;
  --shadow:0 12px 30px rgba(0,0,0,.35);
}
:root[data-theme="light"]{
  --bg:#f7f9ff; --panel:#ffffff; --panel-2:#f4f7ff; --ink:#0b1030; --ink-dim:#536084; --border:rgba(0,0,0,.08);
  --accent:#235dff; --accent-2:#335cff; --bubble:#eef3ff; --bubble-me:#e9fff3; --pill:#e8edff; --ok:#0aa25a;
}
*{box-sizing:border-box} html,body{height:100%}
body{margin:0;background:radial-gradient(1200px 600px at 0% 0%, rgba(58,95,255,.08), transparent), var(--bg);color:var(--ink);font:15px/1.45 -apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica,Arial,sans-serif}
#app{display:flex;height:100vh}
/* Sidebar */
.sidebar{width:390px;min-width:300px;max-width:460px;background:linear-gradient(180deg,var(--panel),var(--panel-2));border-right:1px solid var(--border);display:flex;flex-direction:column}
.sb-head{display:flex;align-items:center;gap:12px;padding:16px;border-bottom:1px solid var(--border);position:sticky;top:0;background:inherit;z-index:1}
.brand{font-weight:900;letter-spacing:.4px}
.sb-actions{margin-left:auto;display:flex;gap:8px}
.iconbtn{border:1px solid var(--border);background:var(--pill);color:var(--ink);border-radius:14px;padding:10px 12px;cursor:pointer;transition:transform .12s}
.iconbtn:active{transform:scale(.96)}
.auth{padding:12px;border-bottom:1px solid var(--border);display:grid;gap:8px}
.auth input{padding:12px;border-radius:12px;border:1px solid var(--border);background:transparent;color:var(--ink)}
.auth .row{display:flex;gap:8px}
.auth .row button{flex:1}
.search{padding:12px}
.search input{width:100%;padding:12px;border:1px solid var(--border);border-radius:14px;background:transparent;color:var(--ink)}
.section{padding:10px 16px;color:var(--ink-dim);font-size:12px;text-transform:uppercase;letter-spacing:.8px}
.list{list-style:none;margin:0;padding:0;overflow:auto}
.item{display:flex;gap:12px;align-items:center;padding:14px 16px;border-top:1px solid var(--border);cursor:pointer}
.item.active{background:rgba(90,160,255,.08)}
.avatar{width:44px;height:44px;border-radius:14px;overflow:hidden;background:var(--pill);display:grid;place-items:center;font-weight:800;color:#dfe8ff}
.avatar img{width:100%;height:100%;object-fit:cover}
.meta{display:flex;flex-direction:column;min-width:0}
.name{font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.desc{color:var(--ink-dim);font-size:12px}
.badge{margin-left:auto;background:var(--accent-2);color:#fff;border-radius:999px;padding:2px 8px;font-size:12px;font-weight:900;display:none}
.item.unread .badge{display:inline-block}

/* Chat */
.chat{flex:1;display:flex;flex-direction:column;background:radial-gradient(900px 400px at 100% 0%, rgba(35,93,255,.08), transparent)}
.chat-head{display:flex;align-items:center;gap:14px;justify-content:space-between;padding:14px 18px;border-bottom:1px solid var(--border);background:linear-gradient(180deg,var(--panel),var(--panel-2));position:sticky;top:0;z-index:1}
.chat-head .title{display:flex;align-items:center;gap:12px;font-weight:900}
.chat-head .title .avatar{width:34px;height:34px;border-radius:50%}
.me{color:var(--ink-dim);font-size:12px}

.messages{flex:1;overflow:auto;padding:18px;display:flex;flex-direction:column;gap:10px;scroll-behavior:smooth}
.msg{max-width:72%;padding:12px 14px;border-radius:18px;background:var(--bubble);box-shadow:0 1px 0 rgba(0,0,0,.25);animation:pop .15s ease-out}
@keyframes pop{from{transform:translateY(4px);opacity:.6}to{transform:translateY(0);opacity:1}}
.msg.me{background:var(--bubble-me);align-self:flex-end}
.msg .author{font-weight:800;margin-bottom:4px;color:var(--ink-dim)}
.msg .time{color:var(--ink-dim);font-size:12px;margin-top:6px}
.msg .media{margin-top:6px;border-radius:12px;overflow:hidden;border:1px solid var(--border);background:#000}
.msg img{max-width:100%;display:block;height:auto}
.msg video,.msg audio{width:100%;display:block;outline:none}
.divider{display:flex;align-items:center;gap:8px;color:var(--ink-dim);font-size:12px;margin:8px 0}
.divider::before,.divider::after{content:'';flex:1;height:1px;background:var(--border)}

/* Composer */
.composer{display:flex;align-items:center;gap:10px;padding:12px;border-top:1px solid var(--border);background:linear-gradient(180deg,var(--panel),var(--panel-2));position:sticky;bottom:0}
.hidden{display:none}
.dropHint{position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:rgba(80,120,255,.1);border:2px dashed var(--accent);border-radius:16px;color:var(--ink-dim);font-weight:800;pointer-events:none}
.composer-wrap{position:relative;flex:1}
#textInput{width:100%;padding:12px 14px;border-radius:20px;border:1px solid var(--border);background:transparent;color:var(--ink)}
button{cursor:pointer}
.primary{background:linear-gradient(180deg,var(--accent),var(--accent-2));color:white;border:none;border-radius:12px;padding:10px 14px;font-weight:900}
.ghost{background:var(--pill);border:1px solid var(--border);border-radius:12px;padding:10px 12px}

/* Slide-in menu & Settings */
.menu{position:fixed;top:0;right:-360px;width:340px;height:100vh;background:linear-gradient(180deg,var(--panel),var(--panel-2));border-left:1px solid var(--border);box-shadow:var(--shadow);transition:right .2s ease;z-index:10;display:flex;flex-direction:column}
.menu.open{right:0}
.menu header{padding:16px 18px;border-bottom:1px solid var(--border);font-weight:900}
.menu .group{padding:12px 16px;border-bottom:1px solid var(--border)}
.menu .group button{display:block;width:100%;text-align:left;background:transparent;border:none;color:var(--ink);padding:10px 8px;border-radius:10px;cursor:pointer}
.menu .group button.danger{color:#ff6b6b}

.modal{position:fixed;inset:0;background:rgba(0,0,0,.45);display:none;align-items:center;justify-content:center;z-index:20}
.modal.open{display:flex}
.card{width:min(520px,92vw);background:linear-gradient(180deg,var(--panel),var(--panel-2));border:1px solid var(--border);border-radius:18px;box-shadow:var(--shadow);overflow:hidden}
.card header{display:flex;justify-content:space-between;align-items:center;padding:16px 18px;border-bottom:1px solid var(--border);font-weight:900}
.card .content{padding:16px;display:grid;gap:12px}
.card label{font-size:12px;color:var(--ink-dim)}
.card input, .card select{padding:10px 12px;border:1px solid var(--border);border-radius:12px;background:transparent;color:var(--ink)}

@media (max-width: 900px){
  .sidebar{width:92px;min-width:92px}
  .auth,.search,.section{display:none}
  .item .meta{display:none}
  .item{justify-content:center}
}
</style>
</head>
<body>
<div id="app">
  <aside class="sidebar">
    <div class="sb-head">
      <div class="brand">Swiftalk</div>
      <div class="sb-actions">
        <button class="iconbtn" id="menuBtn" title="Menu">☰</button>
        <button class="iconbtn" id="newDmBtn" title="Nouveau DM">💬</button>
        <button class="iconbtn" id="newRoomBtn" title="Nouveau salon">＋</button>
        <button class="iconbtn" id="themeBtn" title="Thème clair/sombre">🌓</button>
      </div>
    </div>

    <div class="auth" id="authBox">
      <input id="pseudo" placeholder="Pseudo">
      <input id="password" type="password" placeholder="Mot de passe">
      <div class="row">
        <button class="ghost" id="registerBtn">Créer un compte</button>
        <button class="primary" id="loginBtn">Connexion</button>
      </div>
    </div>

    <div class="search">
      <input id="searchInput" placeholder="Rechercher un salon ou un pseudo…">
    </div>

    <div class="section">Messages privés</div>
    <ul class="list" id="dmList"></ul>
    <div class="section">Salons</div>
    <ul class="list" id="roomList"></ul>
  </aside>

  <main class="chat">
    <header class="chat-head">
      <div class="title">
        <div class="avatar" style="border-radius:50%"><img id="chatAvatar" alt=""></div>
        <span id="chatTitle">—</span>
      </div>
      <div class="me" id="meLine">Non connecté</div>
      <div class="me" id="typingHint"></div>
    </header>

    <section class="messages" id="messages"></section>

    <footer class="composer">
      <div class="composer-wrap">
        <div class="dropHint" id="dropHint">Déposez vos fichiers ici</div>
        <input id="filePicker" class="hidden" type="file" accept="image/*,video/*,audio/*" multiple>
        <input id="cameraPicker" class="hidden" type="file" accept="image/*,video/*" capture="environment">
        <button class="ghost" id="attachBtn" title="Joindre (photos/vidéos/audio)">📎</button>
        <button class="ghost" id="cameraBtn" title="Prendre une photo/vidéo">📷</button>
        <button class="ghost" id="micBtn" title="Vocal">🎤</button>
        <input id="textInput" placeholder="Message…">
      </div>
      <button class="primary" id="sendBtn">Envoyer</button>
    </footer>
  </main>
</div>

<!-- Slide-in Menu -->
<aside class="menu" id="sideMenu">
  <header>Menu</header>
  <div class="group">
    <button id="openSettingsBtn">Réglages</button>
    <button id="menuCreateDm">Nouveau DM</button>
    <button id="menuCreateRoom">Nouveau salon</button>
  </div>
  <div class="group">
    <button class="danger" id="logoutBtn">Se déconnecter</button>
  </div>
</aside>

<!-- Settings Modal -->
<div class="modal" id="settingsModal">
  <div class="card">
    <header>
      <span>Réglages</span>
      <button class="iconbtn" id="closeSettings">✕</button>
    </header>
    <div class="content">
      <div>
        <label for="displayPseudo">Pseudo affiché (alias)</label>
        <input id="displayPseudo" placeholder="Votre pseudo">
      </div>
      <div>
        <label for="themeSelect">Thème</label>
        <select id="themeSelect">
          <option value="dark">Sombre</option>
          <option value="light">Clair</option>
        </select>
      </div>
      <div>
        <label for="densitySelect">Densité</label>
        <select id="densitySelect">
          <option value="cozy">Confort</option>
          <option value="compact">Compact</option>
        </select>
      </div>
      <div>
        <label>Photo de profil</label>
        <input id="photoPicker" type="file" accept="image/*" />
        <button class="ghost" id="savePhoto">Mettre à jour</button>
      </div>
      <div>
        <button class="primary" id="saveSettings">Enregistrer</button>
      </div>
    </div>
  </div>
</div>

<script>
// ---- API ----
const API = {
  async register(pseudo, password){
    const r = await fetch('/api/register', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({pseudo,password})});
    return r.json();
  },
  async login(pseudo, password){
    const r = await fetch('/api/login', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({pseudo,password})});
    return r.json();
  },
  async searchUsers(q){
    const r = await fetch('/api/users/search?q='+encodeURIComponent(q)); return r.json();
  },
  async upload(file){
    const fd = new FormData(); fd.append('file', file);
    const r = await fetch('/api/upload', { method:'POST', body: fd });
    return r.json();
  },
  async uploadPhoto(userId, file){
    const fd = new FormData(); fd.append('file', file); fd.append('userId', userId);
    const r = await fetch('/api/profilePhoto', { method:'POST', body: fd });
    return r.json();
  }
};

// ---- State ----
let state = {
  user: null,
  ws: null,
  threads: [], // rooms + DMs
  current: null,
  unread: {}, // threadId -> count
  lastSeen: JSON.parse(localStorage.getItem('swiftalk.lastSeen')||'{}'),
  theme: localStorage.getItem('swiftalk.theme') || 'dark',
  density: localStorage.getItem('swiftalk.density') || 'cozy',
  alias: localStorage.getItem('swiftalk.alias') || ''
};

if (state.theme === 'light') document.documentElement.setAttribute('data-theme','light');
if (state.density === 'compact') document.body.classList.add('compact');

// ---- UI refs ----
const dmList = document.getElementById('dmList');
const roomList = document.getElementById('roomList');
const chatTitle = document.getElementById('chatTitle');
const chatAvatar = document.getElementById('chatAvatar');
const messagesEl = document.getElementById('messages');
const typingHint = document.getElementById('typingHint');
const meLine = document.getElementById('meLine');
const textInput = document.getElementById('textInput');
const sendBtn = document.getElementById('sendBtn');
const filePicker = document.getElementById('filePicker');
const cameraPicker = document.getElementById('cameraPicker');
const attachBtn = document.getElementById('attachBtn');
const cameraBtn = document.getElementById('cameraBtn');
const micBtn = document.getElementById('micBtn');
const searchInput = document.getElementById('searchInput');
const pseudoInput = document.getElementById('pseudo');
const passwordInput = document.getElementById('password');
const loginBtn = document.getElementById('loginBtn');
const registerBtn = document.getElementById('registerBtn');
const authBox = document.getElementById('authBox');
const newDmBtn = document.getElementById('newDmBtn');
const newRoomBtn = document.getElementById('newRoomBtn');
const themeBtn = document.getElementById('themeBtn');
const menuBtn = document.getElementById('menuBtn');
const sideMenu = document.getElementById('sideMenu');
const openSettingsBtn = document.getElementById('openSettingsBtn');
const settingsModal = document.getElementById('settingsModal');
const closeSettings = document.getElementById('closeSettings');
const logoutBtn = document.getElementById('logoutBtn');
const menuCreateDm = document.getElementById('menuCreateDm');
const menuCreateRoom = document.getElementById('menuCreateRoom');
const displayPseudo = document.getElementById('displayPseudo');
const themeSelect = document.getElementById('themeSelect');
const densitySelect = document.getElementById('densitySelect');
const saveSettings = document.getElementById('saveSettings');
const photoPicker = document.getElementById('photoPicker');
const savePhoto = document.getElementById('savePhoto');
const dropHint = document.getElementById('dropHint');

function timeStr(ts){ const d=new Date(ts); return d.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}) }
function escapeHTML(s){ return s.replace(/[&<>\"']/g, m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',\"'\":'&#039;'}[m])) }

function dmKey(a,b){ const [x,y]=[String(a).toLowerCase(), String(b).toLowerCase()].sort(); return 'dm:'+x+'__'+y; }
function threadLabel(t){
  if (t.type==='dm'){ const me=state.user?.pseudo; const other = t.members?.find(p=>p!==me)||'—'; return other; }
  return t.name||'Salon';
}
function renderThreadList(listEl, threads){
  listEl.innerHTML='';
  threads.forEach(t=>{
    const li = document.createElement('li');
    li.className = 'item'+(state.current===t.id?' active':'');
    if ((state.unread[t.id]||0)>0) li.classList.add('unread');
    const badge = (state.unread[t.id]||0)>0 ? state.unread[t.id] : '';
    const avatarHtml = (t.photoUrl) ? \`<img src="\${t.photoUrl}" alt="">\` : (threadLabel(t)[0]||'#').toUpperCase();
    li.innerHTML = \`<div class="avatar">\${avatarHtml}</div><div class="meta"><div class="name">\${escapeHTML(threadLabel(t))}</div><div class="desc">\${t.type.toUpperCase()}</div></div><div class="badge">\${badge}</div>\`;
    li.onclick = ()=> joinThread(t.id);
    listEl.appendChild(li);
  });
}
function renderThreads(){
  const dms = state.threads.filter(t=>t.type==='dm').sort((a,b)=>threadLabel(a).localeCompare(threadLabel(b)));
  const rms = state.threads.filter(t=>t.type==='room').sort((a,b)=>(a.name||'').localeCompare(b.name||''));
  renderThreadList(dmList, dms);
  renderThreadList(roomList, rms);
}
function insertNewDividerIfNeeded(threadId, arr){
  const last = state.lastSeen[threadId]||0;
  let inserted=false;
  arr.forEach(m=>{
    if (!inserted && m.createdAt>last){
      const d=document.createElement('div'); d.className='divider'; d.textContent='Nouveaux messages'; messagesEl.appendChild(d); inserted=true;
    }
    renderMessage(m);
  });
}
function renderMessage(m){
  const me = state.user && m.authorId===state.user.id;
  const div = document.createElement('div');
  div.className = 'msg'+(me?' me':'');
  const who = (m.authorId===state.user?.id && state.alias) ? state.alias : m.authorPseudo;
  const text = m.text ? \`<div class="text">\${escapeHTML(m.text)}</div>\` : '';
  const media = m.attachment ? renderAttachment(m.attachment) : '';
  div.innerHTML = \`<div class="author">\${who}</div>\${text}\${media}<div class="time">\${timeStr(m.createdAt)}</div>\`;
  messagesEl.appendChild(div);
  if (isAtBottom()) messagesEl.scrollTop = messagesEl.scrollHeight;
  else showJumpToBottom();
}
function renderAttachment(att){
  if (!att) return '';
  const mime = att.mime||'';
  if (mime.startsWith('image/')) return \`<div class="media"><img src="\${att.url}"></div>\`;
  if (mime.startsWith('video/')) return \`<div class="media"><video controls src="\${att.url}"></video></div>\`;
  if (mime.startsWith('audio/')) return \`<div class="media"><audio controls src="\${att.url}"></audio></div>\`;
  return \`<div class="media"><a href="\${att.url}" target="_blank" rel="noopener">Fichier</a></div>\`;
}

// Bottom helpers
let jumpBtn;
function isAtBottom(){ return messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight < 20; }
function showJumpToBottom(){
  if (jumpBtn) return;
  jumpBtn = document.createElement('button');
  jumpBtn.textContent = 'Nouveaux ↓';
  jumpBtn.style.position='absolute'; jumpBtn.style.right='16px'; jumpBtn.style.bottom='76px';
  jumpBtn.className='primary'; jumpBtn.style.boxShadow='var(--shadow)';
  jumpBtn.onclick = ()=>{ messagesEl.scrollTop = messagesEl.scrollHeight; hideJumpToBottom(); };
  document.body.appendChild(jumpBtn);
}
function hideJumpToBottom(){ if (jumpBtn){ jumpBtn.remove(); jumpBtn=null; } }
messagesEl?.addEventListener('scroll', ()=>{ if (isAtBottom()) hideJumpToBottom(); });

// WebSocket
function connectWS(){
  state.ws = new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws');
  state.ws.onopen = ()=> state.ws.send(JSON.stringify({ type:'AUTH', token: state.user.id, pseudo: state.user.pseudo }));
  state.ws.onmessage = (e)=>{
    const msg = JSON.parse(e.data);
    if (msg.type==='AUTH_OK'){
      state.threads = msg.threads||[];
      renderThreads();
      meLine.textContent = '@'+state.user.pseudo;
      if (!state.current && state.threads[0]) joinThread(state.threads[0].id);
    }
    if (msg.type==='THREADS'){ state.threads = msg.threads||[]; renderThreads(); }
    if (msg.type==='JOIN_OK'){
      const lab = (msg.thread.type==='dm'?'DM • ':'')+threadLabel(msg.thread);
      chatTitle.textContent = lab;
      chatAvatar.src = msg.thread.photoUrl || '';
      messagesEl.innerHTML='';
      insertNewDividerIfNeeded(msg.thread.id, msg.history||[]);
      markSeen(msg.thread.id);
      setTimeout(()=> messagesEl.scrollTop = messagesEl.scrollHeight, 0);
    }
    if (msg.type==='MESSAGE'){
      if (state.current !== msg.message.roomId){
        state.unread[msg.message.roomId]=(state.unread[msg.message.roomId]||0)+1;
        renderThreads();
      } else {
        renderMessage(msg.message); markSeen(msg.message.roomId);
      }
    }
    if (msg.type==='TYPING'){ typingHint.textContent = msg.pseudo+' écrit…'; clearTimeout(window.__t); window.__t=setTimeout(()=>typingHint.textContent='',1200) }
  };
  state.ws.onclose = ()=> setTimeout(connectWS,1500);
}
async function joinThread(id){
  state.current=id; state.unread[id]=0; renderThreads();
  state.ws?.send(JSON.stringify({ type:'JOIN', threadId:id }));
}
function markSeen(threadId){
  state.lastSeen[threadId] = Date.now();
  localStorage.setItem('swiftalk.lastSeen', JSON.stringify(state.lastSeen));
}

// Send actions
sendBtn.onclick = async ()=> sendCurrent();
textInput.addEventListener('keydown', (e)=>{ if (e.key==='Enter' && !e.shiftKey){ e.preventDefault(); sendCurrent(); } });
async function sendCurrent(){
  const text = textInput.value.trim();
  let attachment=null;
  if (filePicker.files.length){
    const file = filePicker.files[0];
    const up=await API.upload(file); if (up.ok) attachment={url:up.url, mime:up.mime};
    filePicker.value='';
  }
  if (cameraPicker.files.length){
    const file=cameraPicker.files[0];
    const up=await API.upload(file); if (up.ok) attachment={url:up.url, mime:up.mime};
    cameraPicker.value='';
  }
  if (!text && !attachment) return;
  state.ws?.send(JSON.stringify({ type:'MESSAGE', threadId: state.current, text, attachment }));
  textInput.value='';
  messagesEl.scrollTop = messagesEl.scrollHeight;
}
textInput.addEventListener('input', ()=> state.ws?.send(JSON.stringify({ type:'TYPING', threadId: state.current })));

attachBtn.onclick = ()=> filePicker.click();
cameraBtn.onclick = ()=> cameraPicker.click();

// Drag & Drop
const composerWrap = document.querySelector('.composer-wrap');
['dragenter','dragover'].forEach(evn=> composerWrap.addEventListener(evn, (e)=>{ e.preventDefault(); dropHint.style.display='flex'; }));
['dragleave','drop'].forEach(evn=> composerWrap.addEventListener(evn, (e)=>{ e.preventDefault(); dropHint.style.display='none'; }));
composerWrap.addEventListener('drop', async (e)=>{
  const file = e.dataTransfer.files?.[0]; if (!file) return;
  const up=await API.upload(file);
  if (up.ok) state.ws?.send(JSON.stringify({ type:'MESSAGE', threadId: state.current, text:'', attachment:{ url:up.url, mime:up.mime } }));
});

// Voice
let recording=false, mediaRecorder=null, chunks=[];
micBtn.onclick = async ()=>{
  try{
    if (!recording){
      const stream = await navigator.mediaDevices.getUserMedia({ audio:true });
      mediaRecorder = new MediaRecorder(stream);
      chunks = [];
      mediaRecorder.ondataavailable = e=>{ if (e.data.size) chunks.push(e.data) };
      mediaRecorder.onstop = async ()=>{
        const blob = new Blob(chunks, { type:'audio/webm' });
        const file = new File([blob], 'vocal.webm', { type:'audio/webm' });
        const up = await API.upload(file);
        if (up.ok) state.ws?.send(JSON.stringify({ type:'MESSAGE', threadId: state.current, text:'', attachment:{ url: up.url, mime: up.mime } }));
      };
      mediaRecorder.start(); recording=true; micBtn.textContent='⏺️…';
    } else {
      mediaRecorder.stop(); recording=false; micBtn.textContent='🎤';
    }
  }catch(e){ alert('Micro non accessible: '+e.message); }
};

// Search
searchInput.addEventListener('input', async ()=>{
  const q = searchInput.value.trim();
  if (!q){ renderThreads(); return; }
  const r = await API.searchUsers(q);
  const userHits = (r.users||[]).map(u=>({ id: dmKey(state.user?.pseudo, u.pseudo), type:'dm', name:'DM', members:[state.user?.pseudo, u.pseudo], photoUrl:u.photoUrl }));
  const roomsHits = state.threads.filter(t=>t.type==='room' && (t.name||'').toLowerCase().includes(q.toLowerCase()));
  dmList.innerHTML=''; roomList.innerHTML='';
  renderThreadList(dmList, userHits);
  renderThreadList(roomList, roomsHits);
});

// Auth
loginBtn.onclick = async ()=>{
  const pseudo = pseudoInput.value.trim();
  const password = passwordInput.value;
  if (!pseudo || !password) return alert('Pseudo + mot de passe');
  const r = await API.login(pseudo,password);
  if (r.ok){ state.user=r.user; authBox.style.display='none'; displayPseudo.value = state.alias || state.user.pseudo; connectWS(); } else alert(r.error||'Erreur');
};
registerBtn.onclick = async ()=>{
  const pseudo = pseudoInput.value.trim();
  const password = passwordInput.value;
  if (!pseudo || !password) return alert('Pseudo + mot de passe');
  const r = await API.register(pseudo,password);
  if (r.ok) alert('Compte créé ! Connectez-vous.'); else alert(r.error||'Erreur');
};

// Create DM/Room
newDmBtn.onclick = ()=> openDMCreate();
menuCreateDm.onclick = ()=> openDMCreate();
function openDMCreate(){
  const other = prompt('DM avec quel pseudo ?'); if (!other) return;
  state.ws?.send(JSON.stringify({ type:'ENSURE_DM', other }));
}
newRoomBtn.onclick = ()=> openRoomCreate();
menuCreateRoom.onclick = ()=> openRoomCreate();
function openRoomCreate(){
  const name = prompt('Nom du salon ?'); if (!name) return;
  state.ws?.send(JSON.stringify({ type:'CREATE_ROOM', name }));
}

// Menu & Settings
menuBtn.onclick = ()=> sideMenu.classList.toggle('open');
openSettingsBtn.onclick = ()=>{ sideMenu.classList.remove('open'); settingsModal.classList.add('open'); themeSelect.value = (document.documentElement.getAttribute('data-theme')==='light')?'light':'dark'; densitySelect.value = document.body.classList.contains('compact')?'compact':'cozy'; };
closeSettings.onclick = ()=> settingsModal.classList.remove('open');
saveSettings.onclick = ()=>{
  const alias = displayPseudo.value.trim();
  state.alias = alias; localStorage.setItem('swiftalk.alias', alias);
  const theme = themeSelect.value;
  if (theme==='light'){ document.documentElement.setAttribute('data-theme','light'); state.theme='light'; } else { document.documentElement.removeAttribute('data-theme'); state.theme='dark'; }
  localStorage.setItem('swiftalk.theme', state.theme);
  const density = densitySelect.value;
  if (density==='compact'){ document.body.classList.add('compact'); } else { document.body.classList.remove('compact'); }
  state.density=density; localStorage.setItem('swiftalk.density', density);
  settingsModal.classList.remove('open');
};
savePhoto.onclick = async ()=>{
  if (!photoPicker.files[0] || !state.user) return;
  const up = await API.uploadPhoto(state.user.id, photoPicker.files[0]);
  if (up.ok){ alert('Photo mise à jour !'); } else alert(up.error||'Erreur');
};

logoutBtn.onclick = ()=>{ localStorage.removeItem('swiftalk.lastSeen'); location.reload(); };
themeBtn.onclick = ()=>{
  const cur = document.documentElement.getAttribute('data-theme');
  if (cur==='light'){ document.documentElement.removeAttribute('data-theme'); state.theme='dark'; }
  else { document.documentElement.setAttribute('data-theme','light'); state.theme='light'; }
  localStorage.setItem('swiftalk.theme', state.theme);
};
</script>
</body>
</html>`;

app.get('/', (req,res)=> res.send(ui));

// ---- WebSocket layer ----
const clients = new Map(); // ws -> { userId, pseudo, threadId }
function send(ws,obj){ try{ ws.send(JSON.stringify(obj)) }catch{} }
function broadcastToThread(threadId, payload){
  for (const [sock,st] of clients.entries()){
    if (st.threadId===threadId && sock.readyState===1) send(sock,payload);
  }
}
function dmKey(a,b){ const [x,y]=[String(a).toLowerCase(), String(b).toLowerCase()].sort(); return 'dm:'+x+'__'+y; }
function ensureDmThread(a,b){
  const key = dmKey(a,b);
  let t = rooms.find(r=>r.id===key);
  if (!t){ t={ id:key, type:'dm', name:'DM', members:[a,b], createdAt:Date.now() }; rooms.push(t); }
  return t;
}

wss.on('connection', (ws)=>{
  clients.set(ws, { userId:null, pseudo:null, threadId:null });

  ws.on('message', (raw)=>{
    let msg; try{ msg=JSON.parse(raw) }catch{ return }
    const st = clients.get(ws);

    if (msg.type==='AUTH'){
      const u = users.find(x=>x.id===msg.token && x.pseudo===msg.pseudo);
      if (!u) return send(ws, { type:'AUTH_NOK' });
      st.userId=u.id; st.pseudo=u.pseudo; clients.set(ws,st);
      const threads = [
        ...rooms.filter(r=>r.type==='room'),
        ...rooms.filter(r=>r.type==='dm' && r.members && r.members.includes(st.pseudo))
      ];
      return send(ws, { type:'AUTH_OK', threads });
    }

    if (!st.userId) return send(ws,{type:'ERROR', error:'unauthenticated'});

    if (msg.type==='ENSURE_DM'){
      const other = String(msg.other||'').trim();
      const u = users.find(x=>x.pseudo.toLowerCase()===other.toLowerCase());
      if (!u) return send(ws,{type:'ERROR', error:'user not found'});
      ensureDmThread(st.pseudo, u.pseudo);
      const threads = [
        ...rooms.filter(r=>r.type==='room'),
        ...rooms.filter(r=>r.type==='dm' && r.members && r.members.includes(st.pseudo))
      ];
      return send(ws,{type:'THREADS', threads});
    }

    if (msg.type==='CREATE_ROOM'){
      const name = String(msg.name||'').trim();
      if (!name) return;
      const room = { id: uuidv4(), type:'room', name, createdAt: Date.now() };
      rooms.push(room);
      const threads = [
        ...rooms.filter(r=>r.type==='room'),
        ...rooms.filter(r=>r.type==='dm' && r.members && r.members.includes(st.pseudo))
      ];
      return send(ws,{type:'THREADS', threads});
    }

    if (msg.type==='JOIN'){
      const t = rooms.find(r=>r.id===msg.threadId);
      if (!t) return send(ws,{type:'ERROR', error:'thread not found'});
      st.threadId=t.id; clients.set(ws,st);
      const history = messages.filter(m=>m.roomId===t.id).slice(-200);
      // attach avatar if DM partner has photo
      let threadObj = { ...t };
      if (t.type==='dm'){
        const otherPseudo = t.members.find(p=>p!==st.pseudo);
        const otherUser = users.find(u=>u.pseudo===otherPseudo);
        threadObj.photoUrl = otherUser?.photoUrl || null;
      }
      return send(ws,{type:'JOIN_OK', thread: threadObj, history});
    }

    if (msg.type==='TYPING' && st.threadId){
      return broadcastToThread(st.threadId, { type:'TYPING', pseudo: st.pseudo });
    }

    if (msg.type==='MESSAGE' && st.threadId){
      const { text, attachment } = msg;
      if ((!text || !String(text).trim()) && !attachment) return;
      const m = { id: uuidv4(), roomId: st.threadId, authorId: st.userId, authorPseudo: st.pseudo, text: String(text||'').trim(), attachment: attachment||null, createdAt: Date.now() };
      messages.push(m); if (messages.length>20000) messages = messages.slice(-16000);
      return broadcastToThread(st.threadId, { type:'MESSAGE', message: m });
    }
  });

  ws.on('close', ()=> clients.delete(ws));
});

server.listen(PORT, ()=> console.log('Swiftalk PRO running on http://localhost:'+PORT));
