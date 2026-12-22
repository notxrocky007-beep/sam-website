/* Viloa — vanilla JS app.
   Supabase configured ho to permanent data wahan jata hai.
   Config na ho to LOCAL PREVIEW mode: data sirf isi browser (localStorage) me,
   permanent bilkul nahi — UI banner me ye saaf likha hai. */
'use strict';
const CFG = window.SAM_CONFIG || {};
const OWNER_USERNAME = (CFG.OWNER_USERNAME || 'a8viiiiix').toLowerCase();
const OWNER_EMAIL = (CFG.OWNER_EMAIL || 'notxrocky007@gmail.com').toLowerCase();
const INSTAGRAM_URL = CFG.INSTAGRAM_URL || 'https://www.instagram.com/a8viiiiix?jplx=MWZidHNmbzM1NjBzcw==';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
// Bahar ke API se aaya text kabhi HTML entity me hota hai ("Paul &amp; Manuel") —
// screen par asal akshar dikhao, entity nahi.
const decodeEntities = s => { const t=document.createElement('textarea');
  t.innerHTML=String(s ?? ''); return t.value; };
const isOwnerUser = u => !!u && (String(u.username||'').toLowerCase() === OWNER_USERNAME || String(u.email||'').toLowerCase() === OWNER_EMAIL);
function toast(msg){ const t=$('toast'); t.textContent=msg; t.classList.remove('hidden');
  clearTimeout(t._h); t._h=setTimeout(()=>t.classList.add('hidden'),3400); }

/* ---------- Supabase (optional) ---------- */
let sb = null;
const SUPABASE_READY = !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY && window.supabase);
if (SUPABASE_READY) { try { sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY); }
  catch(e){ console.warn('Supabase init fail', e); sb = null; } }

/* ---------- Local preview store ---------- */
const LS_KEY = 'vyro_v1';
function seed(){
  const sam = { id:'owner-sam', username:OWNER_USERNAME, name:'Sam', email:OWNER_EMAIL,
    bio:'https://www.instagram.com/a8viiiiix?jplx=MWZidHNmbzM1NjBzcw==', cover:'', links:[], is_private:false,
    avatar:'', is_owner:true, is_verified:true, is_creator:true, banned:false };
  return { users:[sam], passwords:{}, session:null, follows:[], videos:[], stories:[],
    storyLikes:[], likes:[], comments:[], saves:[], reposts:[], conversations:[],
    messages:[], requests:[], notifications:[], savedAudio:[], selectedAudio:null, storyAudio:null };
}
let DB;
try { DB = JSON.parse(localStorage.getItem(LS_KEY) || localStorage.getItem('sam_social_studio_v1')) || seed(); } catch(e){ DB = seed(); } // purana local data preserve
if (!DB.users.find(u=>u.username===OWNER_USERNAME)) DB.users.unshift(seed().users[0]);
DB.users=DB.users.filter((u,i,a)=>a.findIndex(x=>x.username.toLowerCase()===u.username.toLowerCase())===i);
if(!Array.isArray(DB.savedAudio)) DB.savedAudio=[];
if(!Array.isArray(DB.callHistory)) DB.callHistory=[];
if(!('selectedAudio' in DB)) DB.selectedAudio=null;
if(!('storyAudio' in DB)) DB.storyAudio=null;
DB.users.forEach(u=>{ delete u.skills; if(isOwnerUser(u)){ u.bio=INSTAGRAM_URL; u.links=[]; u.is_owner=true; u.is_verified=true; u.is_creator=true; } });
function save(){ try{ localStorage.setItem(LS_KEY, JSON.stringify(DB)); }
  catch(e){ toast('Storage is full — large files cannot be saved in local preview. Set up Supabase.'); } }
const me = () => DB.users.find(u=>u.id===DB.session) || null;
const userById = id => DB.users.find(u=>u.id===id);
const userByUsername = un => DB.users.find(u=>u.username.toLowerCase()===String(un||'').toLowerCase());
const followingIds = id => DB.follows.filter(f=>f.follower_id===id).map(f=>f.following_id);
const followerIds = id => DB.follows.filter(f=>f.following_id===id).map(f=>f.follower_id);
const isFollowing = (a,b) => DB.follows.some(f=>f.follower_id===a && f.following_id===b);

function badges(u){ // Verified + Creator badge SIRF owner Sam ko
  return isOwnerUser(u) ? ' <span class="verified" title="Verified">✔</span> <span class="creator-chip">Creator</span>' : ''; }
function avatarHTML(u, cls=''){ if(!u) return `<div class="avatar ${cls}">?</div>`;
  return u.avatar ? `<img class="avatar ${cls}" src="${esc(u.avatar)}" alt="@${esc(u.username)}">`
                  : `<div class="avatar ${cls}">${esc((u.name||u.username||'?')[0].toUpperCase())}</div>`; }
function notify(userId, text){ if(!userId || (me() && userId===me().id)) return;
  DB.notifications.unshift({id:uid(), user_id:userId, text, read:false, created_at:Date.now()}); save();
  if(sb) sb.from('notifications').insert({user_id:userId,text}).then(()=>{}); }

/* ---------- File validation (crash-proof) ---------- */
function validateFile(file, kind){
  if(!file) return 'Choose a file from your gallery first.';
  const maxMB = kind==='video' ? 100 : 15;
  if(file.size > maxMB*1024*1024) return `File is too large (${(file.size/1048576).toFixed(1)} MB). Max ${maxMB} MB allowed.`;
  if(kind==='video' && !/^video\/(mp4|webm|quicktime)$/.test(file.type)) return 'Only MP4 / WebM / MOV videos are supported.';
  if(kind==='image' && !file.type.startsWith('image/')) return 'Only photos (JPG/PNG/WebP) are supported.';
  if(kind==='media' && !/^(image|video)\//.test(file.type)) return 'You can only send a photo or video.';
  return null;
}
const rawDataURL = f => new Promise((res,rej)=>{ const r=new FileReader();
  r.onload=()=>res(r.result); r.onerror=()=>rej(new Error('Could not read the file')); r.readAsDataURL(f); });
// Upload se pehle image compression: badi photo max 1600px, JPEG 0.82 (GIF/SVG chhod kar)
const fileToDataURL = async f => {
  if(!f || !/^image\/(jpeg|png|webp)$/.test(f.type) || f.size < 300*1024) return rawDataURL(f);
  try{
    const bmp = await createImageBitmap(f);
    const scale = Math.min(1, 1600/Math.max(bmp.width,bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width*scale); c.height = Math.round(bmp.height*scale);
    c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
    const out = c.toDataURL('image/jpeg',0.82);
    const orig = await rawDataURL(f);
    return out.length < orig.length ? out : orig;
  }catch(e){ return rawDataURL(f); }
};

/* ================= AUTH ================= */
const AuthUI = { mode:'login',
  tab(m){ this.mode=m;
    $('nameField').classList.toggle('hidden',m!=='signup');
    $('emailField').classList.toggle('hidden',m!=='signup');
    $('authSubmit').textContent = m==='signup' ? 'Create account' : 'Log in';
    $('authSwitchText').textContent = m==='signup' ? 'Already have an account?' : 'No account?';
    $('authSwitchBtn').textContent = m==='signup' ? 'Log in' : 'Create account';
    $('authError').classList.add('hidden'); },
  toggle(){ this.tab(this.mode==='login' ? 'signup' : 'login'); } };
function authErr(m){ const e=$('authError'); e.textContent=m; e.classList.remove('hidden'); }
const USERNAME_RE = /^[a-zA-Z0-9_.]{3,30}$/;
// Username-only login ke liye synthetic email (Supabase approach, README dekho)
const syntheticEmail = un => `${un.toLowerCase()}@users.sam-social.local`;

const Auth = {
  async google(){
    try{
      if(!sb){ authErr('Google login needs Supabase setup (config.js + README steps). Use username login for now.'); return; }
      const { error } = await sb.auth.signInWithOAuth({ provider:'google',
        options:{ redirectTo: location.origin + location.pathname } });
      if(error) authErr('Google login failed: ' + error.message);
    }catch(e){ authErr('Google login problem: ' + e.message); } },
  async submit(ev){ ev.preventDefault();
    try{
      const username = $('authUsername').value.trim();
      const password = $('authPassword').value;
      const email = ($('authEmail').value || '').trim().toLowerCase();
      const name = $('authName').value.trim();
      const loginIdIsEmail = username.includes('@');
      if(password.length < 6) return authErr('Password must be at least 6 characters.'), false;
      if(AuthUI.mode==='signup'){
        if(!USERNAME_RE.test(username)) return authErr('Username must be 3-30 characters: letters, numbers, dot or underscore only.'), false;
        if(!sb && username.toLowerCase()!==OWNER_USERNAME && userByUsername(username)) return authErr('That username is taken. Choose another one.'), false;
        if(sb){
          const { data, error } = await sb.auth.signUp({
            email: email || syntheticEmail(username), password,
            options:{ data:{ username:username.toLowerCase(), name:name||username } } });
          if(error) return authErr('Sign up failed: ' + error.message), false;
          if(data.user) await sb.from('profiles').upsert({ id:data.user.id,
            username:username.toLowerCase(), name:name||username, email:email||null,
            is_owner:isOwnerUser({username,email}), is_verified:isOwnerUser({username,email}),
            is_creator:isOwnerUser({username,email}) });
          toast('Account created! Now log in.'); AuthUI.tab('login'); return false;
        }
        const u = { id:uid(), username:username.toLowerCase(), name:name||username, email,
          bio:'', avatar:'', banned:false,
          is_owner:isOwnerUser({username,email}), is_verified:isOwnerUser({username,email}),
          is_creator:isOwnerUser({username,email}) };
        DB.users.push(u); DB.passwords[u.id]=password; DB.session=u.id; save();
        toast('Welcome, @'+u.username+'! (Local preview mode)'); App.enter(); return false;
      }
      // LOGIN (username ya email + password)
      if(sb){
        const loginEmail = loginIdIsEmail ? username.toLowerCase() : syntheticEmail(username);
        const { data, error } = await sb.auth.signInWithPassword({ email:loginEmail, password });
        if(error) return authErr('Login failed: ' + error.message), false;
        await App.loadSupabaseProfile(data.user); App.enter(); return false;
      }
      const u = loginIdIsEmail ? DB.users.find(x=>(x.email||'').toLowerCase()===username.toLowerCase())
                               : userByUsername(username);
      if(!u) return authErr('Account not found. Sign up first.'), false;
      if(u.banned) return authErr('This account has been banned by the owner.'), false;
      if(DB.passwords[u.id] && DB.passwords[u.id]!==password) return authErr('Incorrect password.'), false;
      if(!DB.passwords[u.id]) DB.passwords[u.id]=password; // owner ka pehla local login
      DB.session=u.id; save(); toast('Welcome back, @'+u.username+'!'); App.enter(); return false;
    }catch(e){ authErr('Something went wrong: '+e.message); return false; } },
  async logout(){ try{ if(sb) await sb.auth.signOut(); }catch(e){}
    DB.session=null; save(); location.reload(); }
};

/* ================= APP SHELL ================= */
const App = {
  view:'home', profileUserId:null,
  go(view, mine){ if(view==='create') view='videos'; this.view=view;
    // Bottom Profile tab (mine=true) hamesha APNI profile khole — dusre ki
    // profile dekhne ke baad bhi wahi atka na rahe.
    if(view==='account' && mine && me()){ this.profileUserId=me().id; Profile.tab='Posts'; }
    ['home','reels','videos','chat','search','notifications','lyra','account','settings','dashboard','more','music']
      .forEach(v=>$('view-'+v).classList.toggle('hidden', v!==view));
    document.querySelectorAll('[data-nav]').forEach(b=>
      b.classList.toggle('active', b.dataset.nav===view));
    if(view==='home'){ Stories.render(); Feed.render(); }
    if(view==='reels') Reels.render();
    if(view==='videos') Videos.render();
    if(view==='chat') Chat.renderList();
    if(view==='account') Profile.render(this.profileUserId || (me()&&me().id));
    if(view==='notifications') Notifications.render();
    if(view==='lyra') Lyra.greet();
    if(view==='settings') Owner.render();
    if(view==='dashboard') Dashboard.render();
    if(view==='more') More.render();
    if(view==='search') Explore.render();
    if(view==='music') Music.render();
    if(view==='videos') Music.renderSelected();
    window.scrollTo(0,0); },
  enter(){ $('authView').classList.add('hidden'); $('appView').classList.remove('hidden');
    const sp=$('splash'); if(sp) sp.classList.add('hide');
    this.profileUserId = me() ? me().id : null; this.updateBadge(); this.go('home');
    if(window.Calls) Calls.initSignaling(); },
  updateBadge(){ const n = me() ? DB.notifications.filter(x=>x.user_id===me().id && !x.read).length : 0;
    $('notifBadge').textContent=n; $('notifBadge').classList.toggle('hidden',!n); },
  async loadSupabaseProfile(authUser){ // Supabase profile ko local state me mirror karo
    try{ const { data } = await sb.from('profiles').select('*').eq('id',authUser.id).single();
      if(data){ let u=userById(data.id);
        if(!u){ u={...data}; delete u.skills; DB.users.push(u); } else Object.assign(u,data);
        DB.session=data.id; save(); }
      const [pr,fo,cm]=await Promise.all([
        sb.from('profiles').select('*').limit(100),
        sb.from('follows').select('*'),
        sb.from('conversation_members').select('*').eq('user_id',authUser.id)]);
      (pr.data||[]).forEach(p=>{ if(!DB.users.find(u=>u.id===p.id)) DB.users.push(p); });
      if(fo.data) DB.follows=fo.data;
      try{ const nt=await sb.from('notes').select('*'); if(nt.data) DB.notes=nt.data; }catch(e){}
      try{ const nf=await sb.from('notifications').select('*').eq('user_id',authUser.id).order('created_at',{ascending:false});
        if(nf.data){ // Server list se local list REPLACE mat karo — jo notification
          // server par nahi gayi (RLS) wo reload par gayab ho jati thi. Merge karo.
          const server=nf.data.map(n=>({...n,created_at:new Date(n.created_at).getTime()}));
          const local=(DB.notifications||[]).filter(n=>n.user_id===authUser.id
            && !server.some(s=>s.id===n.id || (s.text===n.text && Math.abs(s.created_at-n.created_at)<120000)));
          DB.notifications=[...server,...local].sort((a,b)=>b.created_at-a.created_at); } }catch(e){}
      const convIds=(cm.data||[]).map(x=>x.conversation_id);
      if(convIds.length){
        const [cv,allm,ms]=await Promise.all([
          sb.from('conversations').select('*').in('id',convIds),
          sb.from('conversation_members').select('*').in('conversation_id',convIds),
          sb.from('messages').select('*').in('conversation_id',convIds).order('created_at')]);
        DB.conversations=(cv.data||[]).map(c=>({...c,
          member_ids:(allm.data||[]).filter(x=>x.conversation_id===c.id).map(x=>x.user_id)}));
        DB.messages=(ms.data||[]).map(m=>({...m,created_at:new Date(m.created_at).getTime()}));
      }
      save(); if(me()){ Stories.render(); Feed.render(); Chat.renderList(); }
    }catch(e){ console.warn(e); } }
};

/* ================= STORIES ================= */
const Stories = { list:[], idx:0,
  render(){ const row=$('storiesRow'); const m=me();
    const active = DB.stories.filter(s=>Date.now()-s.created_at < 24*3600*1000);
    let html = `<button class="story story-add" onclick="document.getElementById('storyFile').click()">
      <div class="story-ring">${m&&m.avatar?`<img src="${esc(m.avatar)}" alt="">`:'<div class="avatar-fallback">+</div>'}</div><span>Your story</span></button>`;
    const byUser={}; active.forEach(s=>{(byUser[s.user_id]=byUser[s.user_id]||[]).push(s);});
    Object.keys(byUser).forEach(uidx=>{ const u=userById(uidx); if(!u) return;
      html += `<button class="story" onclick="Stories.open('${uidx}')">
        <div class="story-ring">${u.avatar?`<img src="${esc(u.avatar)}" alt="">`:`<div class="avatar-fallback">${esc((u.name||'?')[0])}</div>`}</div>
        <span>@${esc(u.username)}</span></button>`; });
    row.innerHTML=html; },
  pending:null, pendingUrl:'',
  /* Pic/video chunte hi composer khulta hai — wahi par Music Hub ka
     copyright-free gaana laga sakte ho, phir story publish hoti hai. */
  async add(file){ try{ const err=validateFile(file,'media'); if(err) return toast(err);
      this.pending=file; this.pendingUrl=await fileToDataURL(file);
      this.renderComposer();
    }catch(e){ toast('Story failed to load: '+e.message); } },
  renderComposer(){ if(!this.pending) return;
    const isVideo=this.pending.type.startsWith('video');
    $('storyComposerMedia').innerHTML = isVideo
      ? `<video src="${esc(this.pendingUrl)}" controls playsinline></video>`
      : `<img src="${esc(this.pendingUrl)}" alt="Story preview">`;
    const t=DB.storyAudio;
    $('storyComposerSong').innerHTML = t
      ? `<div class="song-sticker">🎵 <strong>${esc(t.title)}</strong> — ${esc(t.artist)}
           <span class="muted small">${esc(t.license||'')}</span></div>
         <div class="editor-tools">
           <button class="btn btn-small btn-ghost" onclick="Stories.pickSong()">Change song</button>
           <button class="btn btn-small btn-ghost" onclick="Stories.removeSong()">Remove song</button>
         </div>`
      : `<button class="btn btn-gold btn-small" onclick="Stories.pickSong()">🎵 Add song (Music Hub)</button>
         <p class="muted small">Only copyright-free / licensed songs, with credit.</p>`;
    $('storyComposer').classList.remove('hidden'); },
  pickSong(){ $('storyComposer').classList.add('hidden');
    toast('🎵 Choose a song, then tap "Story" — it will be added to your story.');
    App.go('music'); },
  removeSong(){ DB.storyAudio=null; save(); this.renderComposer(); },
  cancelComposer(){ this.pending=null; this.pendingUrl='';
    $('storyComposer').classList.add('hidden'); $('storyComposerMedia').innerHTML=''; },
  async publish(){ const file=this.pending; if(!file) return;
    try{ let url = this.pendingUrl;
      const t=DB.storyAudio||null;
      const music = t ? { title:t.title, artist:t.artist, audio_url:t.audio_url,
        source:t.source||'', license:t.license||'', credit:t.credit||'',
        source_url:t.source_url||'' } : null;
      if(sb && me()){ const path=`${me().id}/${Date.now()}-${file.name}`;
        const { error } = await sb.storage.from('stories').upload(path,file);
        if(!error) url = sb.storage.from('stories').getPublicUrl(path).data.publicUrl;
        await sb.from('stories').insert({ user_id:me().id, media_url:url,
          media_type:file.type.startsWith('video')?'video':'image',
          music_title:music?music.title:null, music_artist:music?music.artist:null,
          music_audio_url:music?music.audio_url:null, music_source:music?music.source:null,
          music_license:music?music.license:null, music_credit:music?music.credit:null,
          music_source_url:music?music.source_url:null }); }
      DB.stories.unshift({id:uid(), user_id:me().id, media_url:url,
        media_type:file.type.startsWith('video')?'video':'image', music,
        created_at:Date.now()});
      DB.storyAudio=null; save(); this.cancelComposer(); this.render();
      toast(music ? '🎵 Story shared with song! Visible for 24 hours.'
                  : 'Story shared! Visible for 24 hours.');
    }catch(e){ toast('Story upload failed: '+e.message); } },
  open(userId){ this.list=DB.stories.filter(s=>s.user_id===userId); this.idx=0;
    if(!this.list.length) return; $('storyViewer').classList.remove('hidden'); this.show(); },
  show(){ const s=this.list[this.idx]; if(!s) return this.close();
    const u=userById(s.user_id);
    $('storyOwner').innerHTML='@'+esc(u?u.username:'')+badges(u);
    $('storyMedia').innerHTML = s.media_type==='video'
      ? `<video src="${esc(s.media_url)}" autoplay controls playsinline${s.music?' muted':''}></video>`
      : `<img src="${esc(s.media_url)}" alt="Story">`;
    this.playMusic(s);
    const liked = me() && DB.storyLikes.some(l=>l.story_id===s.id && l.user_id===me().id);
    const count = DB.storyLikes.filter(l=>l.story_id===s.id).length;
    $('storyLikeBtn').textContent = (liked?'❤️ Liked':'🤍 Like') + (count?` (${count})`:'');
    const db=$('storyDeleteBtn'); if(db) db.classList.toggle('hidden', !(me()&&s.user_id===me().id)); },
  async deleteMine(){ const s=this.list[this.idx]; if(!s||!me()||s.user_id!==me().id) return;
    if(!confirm('Delete this story?')) return;
    DB.stories=DB.stories.filter(x=>x.id!==s.id);
    if(sb) try{ await sb.from('stories').delete().eq('id',s.id); }catch(e){}
    save(); this.list=this.list.filter(x=>x.id!==s.id); this.render();
    toast('Story deleted.');
    this.list.length ? this.show() : this.close(); },
  async like(){ const s=this.list[this.idx]; if(!s||!me()) return;
    const i=DB.storyLikes.findIndex(l=>l.story_id===s.id && l.user_id===me().id);
    if(i>=0){ DB.storyLikes.splice(i,1); if(sb) sb.from('story_likes').delete().eq('story_id',s.id).eq('user_id',me().id).then(()=>{}); }
    else { DB.storyLikes.push({story_id:s.id,user_id:me().id});
      if(sb) sb.from('story_likes').insert({story_id:s.id,user_id:me().id}).then(()=>{});
      notify(s.user_id,'@'+me().username+' liked your story ❤️'); }
    save(); this.show(); },
  /* Story ka gaana: sticker + play. Browser autoplay rok de to
     "Gaana chalao" button dikhta hai, tap par bajta hai. */
  playMusic(s){ const p=$('storyAudioPlayer'), box=$('storySong'), btn=$('storyMuteBtn');
    if(!p||!box) return;
    p.pause(); p.removeAttribute('src'); p.load();
    if(!s.music || !s.music.audio_url){ box.innerHTML=''; if(btn) btn.classList.add('hidden'); return; }
    box.innerHTML=`<div class="song-sticker">🎵 <strong>${esc(s.music.title)}</strong> — ${esc(s.music.artist)}
      <span class="muted small">${esc(s.music.license||'')}</span>
      <button id="storyPlayBtn" class="btn btn-small btn-gold hidden" onclick="Stories.tapPlay()">▶ Play song</button></div>`;
    if(btn){ btn.classList.remove('hidden'); btn.textContent=p.muted?'🔇 Unmute':'🔊 Mute'; }
    p.src=s.music.audio_url; p.loop=true;
    p.play().catch(()=>{ const b=$('storyPlayBtn'); if(b) b.classList.remove('hidden'); }); },
  tapPlay(){ const p=$('storyAudioPlayer'); if(!p) return;
    p.play().then(()=>{ const b=$('storyPlayBtn'); if(b) b.classList.add('hidden'); })
      .catch(()=>toast('Song could not play — check your connection.')); },
  toggleMute(){ const p=$('storyAudioPlayer'), btn=$('storyMuteBtn'); if(!p) return;
    p.muted=!p.muted; if(btn) btn.textContent=p.muted?'🔇 Unmute':'🔊 Mute';
    if(!p.muted && p.paused) this.tapPlay(); },
  stopMusic(){ const p=$('storyAudioPlayer');
    if(p){ p.pause(); p.removeAttribute('src'); p.load(); }
    const box=$('storySong'); if(box) box.innerHTML='';
    const btn=$('storyMuteBtn'); if(btn) btn.classList.add('hidden'); },
  next(){ this.idx++; this.idx>=this.list.length ? this.close() : this.show(); },
  prev(){ this.idx=Math.max(0,this.idx-1); this.show(); },
  close(){ this.stopMusic();
    $('storyViewer').classList.add('hidden'); $('storyMedia').innerHTML=''; }
};

/* ================= FEED / REELS / ACTIONS ================= */
function actionBar(v){
  const m=me(); const has=(arr)=>m&&arr.some(x=>x.video_id===v.id&&x.user_id===m.id);
  const cnt=(arr)=>arr.filter(x=>x.video_id===v.id).length;
  return `<div class="post-actions">
    <button class="action-btn ${has(DB.likes)?'on':''}" aria-label="Like" onclick="Actions.toggle('likes','${v.id}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 20.5C7 16.5 3.5 13.3 3.5 9.6 3.5 7 5.4 5 7.8 5c1.7 0 3.2.9 4.2 2.3C13 5.9 14.5 5 16.2 5c2.4 0 4.3 2 4.3 4.6 0 3.7-3.5 6.9-8.5 10.9z"/></svg><span>${cnt(DB.likes)}</span></button>
    <button class="action-btn" aria-label="Comment" onclick="Comments.open('${v.id}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M21 12a8 8 0 0 1-8 8c-1.2 0-2.4-.3-3.4-.7L4 20l.8-3.4A8 8 0 1 1 21 12z"/></svg><span>${DB.comments.filter(c=>c.video_id===v.id).length}</span></button>
    <button class="action-btn" aria-label="Share" onclick="Actions.share('${v.id}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M21 3 10.5 13.5"/><path d="M21 3 14 21l-3.5-7.5L3 10z"/></svg></button>
    <button class="action-btn ${has(DB.reposts)?'on':''}" aria-label="Repost" onclick="Actions.toggle('reposts','${v.id}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M17 3l3 3-3 3"/><path d="M20 6H8a4 4 0 0 0-4 4v1"/><path d="M7 21l-3-3 3-3"/><path d="M4 18h12a4 4 0 0 0 4-4v-1"/></svg><span>${cnt(DB.reposts)}</span></button>
    <span class="spacer"></span>
    <button class="action-btn ${has(DB.saves)?'on':''}" aria-label="Save" onclick="Actions.toggle('saves','${v.id}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 3h12v18l-6-4.5L6 21z"/></svg></button>
  </div>`; }
const Actions = {
  async toggle(kind, videoId){ if(!me()) return toast('Log in first.');
    const arr=DB[kind]; const i=arr.findIndex(x=>x.video_id===videoId&&x.user_id===me().id);
    const v=DB.videos.find(x=>x.id===videoId);
    if(i>=0){ arr.splice(i,1); if(sb) sb.from(kind).delete().eq('video_id',videoId).eq('user_id',me().id).then(()=>{}); }
    else { arr.push({video_id:videoId,user_id:me().id});
      if(sb) sb.from(kind).insert({video_id:videoId,user_id:me().id}).then(()=>{});
      if(v) notify(v.user_id,'@'+me().username+' '+({likes:'liked your post ❤️',saves:'saved your post 🔖',reposts:'reposted your post 🔁'}[kind]||'interacted with your post')); }
    save(); Feed.render(); Reels.render(true); Videos.render(); },
  pin(videoId){ const v=DB.videos.find(x=>x.id===videoId); if(!v||!me()) return;
    if(v.user_id!==me().id&&!isOwnerUser(me())) return toast('You can only pin your own posts.');
    v.pinned=!v.pinned; save(); Feed.render(); Profile.render(App.profileUserId);
    toast(v.pinned?'Post pinned 📌':'Post unpinned.'); },
  report(videoId){ const reason=prompt('Why are you reporting this? (spam / inappropriate content / other):');
    if(!reason) return; (DB.reports=DB.reports||[]).push({id:uid(),video_id:videoId,by:me()?me().id:null,reason,created_at:Date.now()});
    save(); if(sb) sb.from('reports').insert({target_type:'video',target_id:videoId,reporter_id:me()?me().id:null,reason}).then(()=>{});
    toast('Report sent to the owner. Thank you 🙏'); },
  doubleTap(el,videoId){ const h=document.createElement('div'); h.className='heart-pop'; h.textContent='❤️';
    el.appendChild(h); setTimeout(()=>h.remove(),650);
    if(me()&&!DB.likes.some(x=>x.video_id===videoId&&x.user_id===me().id)) this.toggle('likes',videoId); },
  async share(videoId){ const v=DB.videos.find(x=>x.id===videoId);
    const url=location.origin+location.pathname+'#video/'+videoId;
    try{ if(navigator.share) await navigator.share({title:v?v.title:'Viloa',url});
      else { await navigator.clipboard.writeText(url); toast('Link copied — share it anywhere!'); } }
    catch(e){ /* user ne cancel kiya */ } }
};
const Feed = { tab:'foryou', limit:10,
  setTab(t){ this.tab=t; this.limit=10; this.render(); },
  more(){ this.limit+=10; this.render(); },
  render(){ const el=$('feedList'); Suggested.render();
    let list=[...DB.videos].reverse();
    if(this.tab==='following'&&me()) list=list.filter(v=>isFollowing(me().id,v.user_id)||v.user_id===me().id);
    list.sort((a,b)=>(b.pinned?1:0)-(a.pinned?1:0));
    if(!list.length){ el.innerHTML=`<div class="empty">📭 ${this.tab==='following'?'Your following feed is empty — follow some creators!':'No posts yet. Share your first post from the Create tab!'}</div>`; return; }
    const page=list.slice(0,this.limit);
    el.innerHTML=page.map(v=>{ const u=userById(v.user_id);
      return `<article class="post-card">
        <div class="post-head"><button class="avatar" style="border:none;background:none;padding:0" onclick="Profile.open('${v.user_id}')">${avatarHTML(u)}</button>
          <div><strong>${esc(u?u.username:'unknown')}</strong>${badges(u)}</div></div>
        <div style="position:relative" ondblclick="Actions.doubleTap(this,'${v.id}')">
        ${v.media_type==='photo'||v.media_type==='carousel'
          ? `<div class="carousel">${(v.images||[v.url]).map(src=>`<img loading="lazy" src="${esc(src)}" alt="post">`).join('')}</div>`
          : `<video class="post-media" src="${esc(v.url)}" ${v.thumbnail?`poster="${esc(v.thumbnail)}"`:''} controls playsinline preload="metadata"></video>`}
        </div>
        ${actionBar(v)}
        <p class="post-caption"><strong>${esc(u?u.username:'')}</strong> ${esc(v.title||'')}</p></article>`; }).join('')
      + (list.length>this.limit?`<button class="btn btn-ghost" onclick="Feed.more()">Load more</button>`:''); } };
const Reels = { soundOn:false, observer:null,
  toggleSound(from){ const reel=from.closest('.reel'); const v=reel&&reel.querySelector('video'); if(!v) return;
    this.soundOn=v.muted; document.querySelectorAll('.reel video').forEach(x=>{ x.muted=!this.soundOn; x.volume=1; });
    document.querySelectorAll('.reel-sound').forEach(b=>b.textContent=this.soundOn?'🔊':'🔇');
    if(v.paused) v.play().catch(()=>{}); },
  render(keep){ const el=$('reelsList'); const top=keep?el.scrollTop:0;
    if(!DB.videos.length){ el.innerHTML=`<div class="empty" style="height:100%;display:grid;place-items:center">
      🎞️ No reels yet — upload from the Create tab and it will play here full-screen.</div>`; return; }
    el.innerHTML=[...DB.videos].reverse().map(v=>{ const u=userById(v.user_id); const m=me();
      const liked=m&&DB.likes.some(x=>x.video_id===v.id&&x.user_id===m.id);
      const saved=m&&DB.saves.some(x=>x.video_id===v.id&&x.user_id===m.id);
      const reposted=m&&DB.reposts.some(x=>x.video_id===v.id&&x.user_id===m.id);
      const cnt=a=>a.filter(x=>x.video_id===v.id).length;
      return `<div class="reel"><video src="${esc(v.url)}" playsinline ${Reels.soundOn?'':'muted'} preload="metadata" onclick="Reels.toggleSound(this)"></video>
        <button class="reel-sound" aria-label="Sound on/off" onclick="Reels.toggleSound(this)">${Reels.soundOn?'🔊':'🔇'}</button>
        <div class="reel-info"><strong>@${esc(u?u.username:'')}</strong>${badges(u)}
          ${me()&&u&&me().id!==u.id?`<button class="action-btn" onclick="Follow.toggle('${u.id}');Reels.render(true)">${isFollowing(me().id,u.id)?'Following':'Follow'}</button>`:''}
          <p>${esc(v.title||'')}</p></div>
        <div class="reel-actions">
          <div><button class="${liked?'on':''}" onclick="Actions.toggle('likes','${v.id}')">❤️</button><small>${cnt(DB.likes)}</small></div>
          <div><button onclick="Comments.open('${v.id}')">💬</button><small>${DB.comments.filter(c=>c.video_id===v.id).length}</small></div>
          <div><button onclick="Actions.share('${v.id}')">↗</button><small>Share</small></div>
          <div><button class="${reposted?'on':''}" onclick="Actions.toggle('reposts','${v.id}')">🔁</button><small>${cnt(DB.reposts)}</small></div>
          <div><button class="${saved?'on':''}" onclick="Actions.toggle('saves','${v.id}')">🔖</button><small>${cnt(DB.saves)}</small></div>
        </div></div>`; }).join('');
    el.scrollTop=top;
    /* Sirf screen par dikh rahi reel chale — warna sab reel ek saath bajengi
       aur sound on karte hi awaazein overlap ho jayengi. */
    if(this.observer) this.observer.disconnect();
    if('IntersectionObserver' in window){
      this.observer=new IntersectionObserver(entries=>{
        entries.forEach(en=>{ const v=en.target;
          if(en.intersectionRatio>=0.6){ document.querySelectorAll('.reel video').forEach(x=>{ if(x!==v) x.pause(); });
            v.muted=!Reels.soundOn; v.play().catch(()=>{}); }
          else v.pause(); });
      },{root:el,threshold:[0,0.6,1]});
      el.querySelectorAll('.reel video').forEach(v=>this.observer.observe(v));
    } } };
const Comments = { videoId:null, parentId:null,
  replyTo(id){ this.parentId=id; $('commentInput').placeholder='Write a reply…'; $('commentInput').focus(); },
  open(id){ this.videoId=id; $('commentsDrawer').classList.remove('hidden'); this.render(); },
  close(){ $('commentsDrawer').classList.add('hidden'); },
  render(){ const list=DB.comments.filter(c=>c.video_id===this.videoId);
    $('commentsList').innerHTML = list.length ? list.map(c=>{ const u=userById(c.user_id);
      return `<div class="comment">${avatarHTML(u)}<div><strong>@${esc(u?u.username:'')}</strong>${badges(u)}
        <p>${c.parent_id?'<span class="muted small">↳ reply</span> ':''}${esc(c.body)}</p>
        <button class="action-btn" onclick="Comments.replyTo('${c.id}')">Reply</button></div></div>`; }).join('')
      : `<p class="muted center">No comments yet — be the first to comment!</p>`; },
  async add(){ const body=$('commentInput').value.trim(); if(!body||!me()) return;
    DB.comments.push({id:uid(),video_id:this.videoId,user_id:me().id,body,parent_id:this.parentId,created_at:Date.now()}); this.parentId=null; $('commentInput').placeholder='Add a comment…';
    if(sb) sb.from('comments').insert({video_id:this.videoId,user_id:me().id,body}).then(()=>{});
    const v=DB.videos.find(x=>x.id===this.videoId);
    if(v) notify(v.user_id,'@'+me().username+' commented: "'+body.slice(0,60)+'"');
    $('commentInput').value=''; save(); this.render(); Feed.render(); } };

/* ================= VIDEOS UPLOAD ================= */
const Videos = {
  async upload(){ try{
      if(!me()) return toast('Log in first.');
      const file=$('videoFile').files[0]; const title=$('videoTitle').value.trim();
      const err=validateFile(file,'video'); if(err) return toast(err);
      const ttl=title||'Reel';
      const wrap=$('uploadProgressWrap'), bar=$('uploadProgress'), status=$('uploadStatus');
      wrap.classList.remove('hidden'); bar.style.width='8%';
      let url;
      if(sb){ // Real upload: Supabase Storage bucket "videos"
        status.textContent='Uploading to Supabase…'; bar.style.width='35%';
        const path=`${me().id}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,'_')}`;
        const { error } = await sb.storage.from('videos').upload(path,file,{upsert:false});
        if(error) throw new Error('Upload failed: '+error.message+' (is the "videos" bucket created? See README)');
        url=sb.storage.from('videos').getPublicUrl(path).data.publicUrl; bar.style.width='85%';
        const { data, error:ie } = await sb.from('videos').insert({user_id:me().id,title:ttl,url}).select().single(); if(ie) throw new Error('Post save failed: '+ie.message);
        DB.videos.push({id:(data&&data.id)||uid(),user_id:me().id,title:ttl,url,audio:DB.selectedAudio||null,created_at:Date.now()});
      } else { // Local preview: progress simulation + browser storage (permanent nahi)
        status.textContent='Saving in local preview (not permanent)…';
        for(const p of [25,50,75,92]){ bar.style.width=p+'%'; await new Promise(r=>setTimeout(r,180)); }
        url=await fileToDataURL(file);
        let thumb=''; const tf=$('videoThumb')&&$('videoThumb').files[0];
        if(tf&&!validateFile(tf,'image')) thumb=await fileToDataURL(tf);
        DB.videos.push({id:uid(),user_id:me().id,title,url,thumbnail:thumb,media_type:'video',audio:DB.selectedAudio||null,created_at:Date.now()});
      }
      bar.style.width='100%'; status.textContent='Done! Your video is live 🎉';
      $('videoFile').value=''; $('videoTitle').value=''; save(); this.render();
      setTimeout(()=>{wrap.classList.add('hidden');bar.style.width='0';},900);
    }catch(e){ $('uploadStatus').textContent=''; toast(e.message); } },
  render(){ const el=$('videosGrid');
    if(!DB.videos.length){ el.innerHTML=`<div class="empty">🎬 No videos yet. Upload your first one above!</div>`; return; }
    el.innerHTML=[...DB.videos].reverse().map(v=>{ const u=userById(v.user_id);
      return `<div class="video-card"><video class="video-thumb" src="${esc(v.url)}" preload="metadata" muted playsinline></video>
        <div style="flex:1;min-width:0"><strong>${esc(v.title)}</strong>
        <p class="muted small">@${esc(u?u.username:'')} • ❤️ ${DB.likes.filter(x=>x.video_id===v.id).length} • 💬 ${DB.comments.filter(c=>c.video_id===v.id).length}</p>
        ${v.audio?`<p class="muted small">🎵 ${esc(v.audio.title)} — ${esc(v.audio.artist)} (${esc(v.audio.license)})</p>`:''}
        ${actionBar(v)}</div></div>`; }).join(''); }
};

/* ================= PROFILE ================= */
const Profile = {
  open(userId){ if(App.profileUserId!==userId) this.tab='Posts';
    App.profileUserId=userId; App.go('account'); },
  profileURL(u){ return location.origin+location.pathname+'#@'+u.username; },
  render(userId){ const u=userById(userId)||me(); const box=$('profileBox'); if(!u){box.innerHTML='';return;}
    const m=me(); const isMe=m&&m.id===u.id; const owner=isOwnerUser(u);
    const myVideos=DB.videos.filter(v=>v.user_id===u.id);
    const following=m&&isFollowing(m.id,u.id);
    box.innerHTML=`<div class="insta-profile">
      <div class="insta-top"><strong>@${esc(u.username)}${badges(u)}</strong>
        <span>${isMe?`<button class="icon-btn" onclick="App.go('settings')" aria-label="Settings">☰</button>`:''}</span></div>
      <div class="insta-head">
        <label class="insta-dp">${avatarHTML(u,'big')}
          ${isMe?`<input type="file" accept="image/*" class="hidden" onchange="Profile.changeDP(this.files[0])"><span class="dp-plus">+</span>`:''}</label>
        <div class="insta-stats">
          <div><b>${myVideos.length}</b><span>posts</span></div>
          <button onclick="FollowList.showFor('${u.id}','followers')"><b>${followerIds(u.id).length}</b><span>followers</span></button>
          <button onclick="FollowList.showFor('${u.id}','following')"><b>${followingIds(u.id).length}</b><span>following</span></button>
        </div>
      </div>
      <div class="insta-bio"><strong>${esc(u.name||u.username)}</strong>${u.banned?' • 🚫 Banned':''}
      ${owner?`<br><a href="${INSTAGRAM_URL}" target="_blank" rel="noopener">${INSTAGRAM_URL}</a>`
              :`<br>${esc(u.bio||'')}${(u.links||[]).map(l=>`<br><a href="${esc(l)}" target="_blank" rel="noopener">${esc(l)}</a>`).join('')}`}
      </div>
      <button class="btn btn-ghost btn-small" onclick="Music.open('profile')">🎵 Add song</button><div class="insta-actions">
        ${isMe?`<button class="btn btn-ghost btn-small" onclick="Profile.editBio()">Edit profile</button>
                <button class="btn btn-ghost btn-small" onclick="Profile.share('${u.id}')">Share profile</button>`
              :`<button class="btn ${following?'btn-ghost':'btn-gold'} btn-small" onclick="Follow.toggle('${u.id}')">${following?'Following':'Follow'}</button>
                <button class="btn btn-ghost btn-small" onclick="Chat.startWith('${u.id}')">Message</button>`}
      </div>
      <div class="insta-highlights">
        ${isMe?`<button class="story" onclick="document.getElementById('storyFile').click()"><div class="story-ring"><div class="avatar-fallback">+</div></div><span>New</span></button>`:''}
      </div></div>
      <div class="tabs" style="margin-top:1rem">${['Posts','Reels','Tagged'].map((t,i)=>
        `<button class="tab ${Profile.tab===t?'active':''}" onclick="Profile.setTab('${t}')">${t}</button>`).join('')}</div>
      <div class="grid">${Profile.tabList(u,myVideos).length?Profile.tabList(u,myVideos).map(v=>v.media_type==='photo'||v.media_type==='carousel'?`<img loading="lazy" src="${esc((v.images||[v.url])[0])}" style="width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:10px" alt="">`:`<video src="${esc(v.url)}" preload="metadata" muted playsinline title="${esc(v.title)}" onclick="App.go('reels')" style="cursor:pointer"></video>`).join(''):''}
      ${Profile.tabList(u,myVideos).length?'':`<div class="empty" style="grid-column:1/-1">Nothing here yet.</div>`}</div>`; },
  tab:'Posts',
  setTab(t){ this.tab=t; this.render(App.profileUserId); },
  tabList(u,myVideos){ const m=me();
    if(this.tab==='Reels') return myVideos.filter(v=>!v.media_type||v.media_type==='video');
    if(this.tab==='Tagged') return DB.videos.filter(v=>(v.title||'').toLowerCase().includes('@'+u.username.toLowerCase()));
    if(this.tab==='Saved') return (m&&m.id===u.id)?DB.videos.filter(v=>DB.saves.some(x=>x.video_id===v.id&&x.user_id===u.id)):[];
    if(this.tab==='Pinned') return myVideos.filter(v=>v.pinned);
    if(this.tab==='Highlights') return DB.stories.filter(st=>st.user_id===u.id&&st.highlight)
      .map(st=>({id:st.id,url:st.media_url,media_type:st.media_type==='video'?'video':'photo',images:[st.media_url],title:'Highlight'}));
    return myVideos; },
  async changeCover(file){ try{ const err=validateFile(file,'image'); if(err) return toast(err);
      me().cover=await fileToDataURL(file); save(); this.render(me().id); toast('Cover updated!');
    }catch(e){ toast('Cover update failed: '+e.message); } },
  togglePrivate(){ me().is_private=!me().is_private; save();
    if(sb) sb.from('profiles').update({is_private:me().is_private}).eq('id',me().id).then(()=>{});
    this.render(me().id); toast(me().is_private?'Account is now private 🔒':'Account is now public 🌐'); },
  async changeDP(file){ try{ const err=validateFile(file,'image'); if(err) return toast(err);
      let url=await fileToDataURL(file);
      if(sb&&me()){ const path=`${me().id}/dp-${Date.now()}`;
        const {error}=await sb.storage.from('avatars').upload(path,file,{upsert:true});
        if(!error){ url=sb.storage.from('avatars').getPublicUrl(path).data.publicUrl;
          await sb.from('profiles').update({avatar:url}).eq('id',me().id); } }
      me().avatar=url; save(); this.render(me().id); toast('Profile picture updated!');
    }catch(e){ toast('Profile picture upload failed: '+e.message); } },
  // Edit profile: asal modal form (prompt() kai browser/PWA me khulta hi nahi tha,
  // isliye button dead lagta tha).
  editBio(){ this.openEditProfile(); },
  openEditProfile(){ const m=me(); if(!m) return toast('Log in first.');
    const owner=isOwnerUser(m);
    $('editName').value=m.name||''; $('editUsername').value=m.username||'';
    $('editBio').value=owner?INSTAGRAM_URL:(m.bio||'');
    $('editBio').disabled=owner;
    $('editBioNote').classList.toggle('hidden',!owner);
    $('editLink').value=owner?'':((m.links||[])[0]||'');
    $('editLink').disabled=owner;
    $('editProfileModal').classList.remove('hidden'); },
  closeEditProfile(){ $('editProfileModal').classList.add('hidden'); },
  async saveEditProfile(){ const m=me(); if(!m) return;
    const owner=isOwnerUser(m);
    const name=$('editName').value.trim().slice(0,60)||m.name;
    const un=$('editUsername').value.trim().toLowerCase()||m.username;
    if(!/^[a-z0-9_.]{3,30}$/.test(un)){ toast('Username: 3-30 letters, numbers, dot or underscore.'); return; }
    if(DB.users.some(u=>u.id!==m.id&&u.username.toLowerCase()===un)){ toast('That username is taken.'); return; }
    const bio=owner?INSTAGRAM_URL:$('editBio').value.trim().slice(0,160);
    const link=$('editLink').value.trim().slice(0,200);
    const links=owner?[]:(link?[link]:[]);
    // Server pehle confirm kare, tabhi local badlo — warna profile me
    // change dikhta tha par data (Supabase) me username purana reh jata tha.
    if(sb){
      if(un!==m.username){
        const {data:dup,error:dupErr}=await sb.from('profiles')
          .select('id').eq('username',un).neq('id',m.id).maybeSingle();
        if(dupErr){ toast('Username check nahi hua: '+dupErr.message); return; }
        if(dup){ toast('That username is taken.'); return; } }
      const {data:rows,error}=await sb.from('profiles')
        .update({username:un,name,bio,links}).eq('id',m.id).select('id,username');
      if(error){ toast('Profile data me save nahi hua: '+error.message); return; }
      if(!rows||!rows.length||rows[0].username!==un){
        toast('Profile data me save nahi hua — server ne koi row update nahi ki. Dobara login karke try karo.'); return; } }
    m.username=un; m.name=name; m.bio=bio; m.links=links;
    save(); this.closeEditProfile(); this.render(m.id);
    toast('Profile updated!'); },
  async share(userId){ const u=userById(userId); const url=this.profileURL(u);
    try{ if(navigator.share) await navigator.share({title:'@'+u.username+' — Viloa',url});
      else{ await navigator.clipboard.writeText(url); toast('Profile link copied!'); } }catch(e){} },
  // QR: pehle page par loaded library, na chale to dusre free CDN se
  // qrcode-generator load karke khud canvas par modules banao.
  // Ek CDN fail ho to bhi asal scan hone wala QR banta hai.
  _qrLibPromise:null,
  loadQRLib(){ if(window.QRCode&&QRCode.toCanvas) return Promise.resolve('node');
    if(typeof window.qrcode==='function') return Promise.resolve('gen');
    if(this._qrLibPromise) return this._qrLibPromise;
    const cdns=[
      'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js',
      'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js',
      'https://unpkg.com/qrcode-generator@1.4.4/qrcode.min.js',
      'https://cdn.jsdelivr.net/npm/qrcode@1.5.3/build/qrcode.min.js'];
    this._qrLibPromise=(async()=>{ for(const src of cdns){
      try{ await new Promise((res,rej)=>{ const s=document.createElement('script');
          s.src=src; s.onload=res; s.onerror=rej; document.head.appendChild(s); });
        if(window.QRCode&&QRCode.toCanvas) return 'node';
        if(typeof window.qrcode==='function') return 'gen';
      }catch(e){/* agla CDN try karo */} }
      this._qrLibPromise=null; return null; })();
    return this._qrLibPromise; },
  drawQRModules(canvas,url){ const qr=window.qrcode(0,'M');
    qr.addData(url); qr.make();
    const n=qr.getModuleCount(), size=canvas.width, quiet=2;
    const cell=Math.floor(size/(n+quiet*2)), off=Math.floor((size-cell*n)/2);
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#fff'; ctx.fillRect(0,0,size,size); ctx.fillStyle='#111';
    for(let r=0;r<n;r++) for(let c=0;c<n;c++)
      if(qr.isDark(r,c)) ctx.fillRect(off+c*cell,off+r*cell,cell,cell); },
  async showQR(userId){ const u=userById(userId); if(!u) return;
    const url=this.profileURL(u); this._qrUsername=u.username;
    $('qrTitle').textContent='@'+u.username+"'s QR"; $('qrUrl').textContent=url;
    $('qrModal').classList.remove('hidden');
    const canvas=$('qrCanvas');
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#fff'; ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle='#111'; ctx.font='13px sans-serif'; ctx.textAlign='center';
    ctx.fillText('Creating QR…',canvas.width/2,canvas.height/2);
    try{ const lib=await this.loadQRLib();
      if(lib==='node') await QRCode.toCanvas(canvas,url,{width:240,margin:2});
      else if(lib==='gen') this.drawQRModules(canvas,url);
      else throw new Error('no lib');
    }catch(e){ ctx.fillStyle='#fff'; ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.fillStyle='#111'; ctx.font='bold 15px sans-serif'; ctx.textAlign='center';
      ctx.fillText('@'+u.username,120,105); ctx.font='11px sans-serif';
      ctx.fillText('QR could not be created — check your',120,130);
      ctx.fillText('connection and reopen, or share the link below.',120,148); } },
  closeQR(){ $('qrModal').classList.add('hidden'); },
  downloadQR(){ try{ const a=document.createElement('a');
      a.download='viloa-'+(this._qrUsername||'profile')+'-qr.png';
      a.href=$('qrCanvas').toDataURL('image/png');
      document.body.appendChild(a); a.click(); a.remove();
      toast('QR downloaded!');
    }catch(e){ toast('QR download failed — take a screenshot or share the link.'); } }
};
const Follow = { async toggle(userId){ if(!me()) return toast('Log in first.');
    if(me().id===userId) return;
    const i=DB.follows.findIndex(f=>f.follower_id===me().id&&f.following_id===userId);
    if(i>=0){ DB.follows.splice(i,1);
      if(sb) sb.from('follows').delete().eq('follower_id',me().id).eq('following_id',userId).then(()=>{}); }
    else{ DB.follows.push({follower_id:me().id,following_id:userId});
      if(sb) sb.from('follows').insert({follower_id:me().id,following_id:userId}).then(()=>{});
      notify(userId,'@'+me().username+' started following you 🎉'); }
    save(); Profile.render(userId); Search.run($('searchInput').value||''); } };

const FollowList = { show(kind){ this.showFor(me()&&me().id,kind); },
  showFor(userId,kind){ if(!userId) return;
    const ids = kind==='followers' ? followerIds(userId) : followingIds(userId);
    $('followListTitle').textContent = kind==='followers' ? 'Followers' : 'Following';
    $('followListBody').innerHTML = ids.length ? ids.map(id=>{ const u=userById(id);
      return u?`<div class="user-row">${avatarHTML(u)}<div class="grow"><strong>@${esc(u.username)}</strong>${badges(u)}<br>
        <span class="muted small">${esc(u.name||'')}</span></div>
        <button class="btn btn-ghost btn-small" onclick="FollowList.close();Profile.open('${u.id}')">Profile</button></div>`:''; }).join('')
      : `<div class="empty">No ${kind==='followers'?'followers':'following'} yet.</div>`;
    $('followListModal').classList.remove('hidden'); },
  close(){ $('followListModal').classList.add('hidden'); } };

/* ================= SEARCH ================= */
const Search = { async run(q){ q=String(q||'').trim().toLowerCase().replace(/^@/,'');
    const el=$('searchResults');
    if(!q){ el.innerHTML=`<p class="muted">Start typing a username…</p>`; return; }
    if(sb){ try{ const { data } = await sb.from('profiles').select('*')
        .or(`username.ilike.%${q}%,name.ilike.%${q}%`).limit(30);
      (data||[]).forEach(p=>{ if(!DB.users.find(u=>u.id===p.id)) DB.users.push(p); });
      save(); }catch(e){} }
    let hits=DB.users.filter(u=>u.username.toLowerCase().includes(q)||(u.name||'').toLowerCase().includes(q));
    if(me()&&me().username.toLowerCase()==='rudra') hits=hits.filter(u=>u.username.toLowerCase()!=='izza');
    // Exact match sabse upar, phir startsWith, phir baaki
    hits.sort((a,b)=>{ const rank=u=>u.username.toLowerCase()===q?0:u.username.toLowerCase().startsWith(q)?1:2;
      return rank(a)-rank(b)||a.username.localeCompare(b.username); });
    el.innerHTML=hits.length?hits.map(u=>`<div class="user-row">${avatarHTML(u)}
      <div class="grow"><strong>@${esc(u.username)}</strong>${badges(u)}<br>
      <span class="muted small">${esc(u.name||'')} • ${followerIds(u.id).length} followers</span></div>
      <button class="btn btn-ghost btn-small" onclick="Profile.open('${u.id}')">Profile</button>
      ${me()&&me().id!==u.id?`<button class="btn btn-gold btn-small" onclick="Follow.toggle('${u.id}')">${isFollowing(me().id,u.id)?'Following':'Follow'}</button>`:''}
      </div>`).join('')
      :`<div class="empty">😕 No user found for "@${esc(q)}".</div>`; } };


/* ---------- Notes (24h, mutual followers only) ---------- */
const NOTE_TTL_MS = 24*3600*1000;
function noteCreatedMs(n){ if(!n) return 0;
  if(typeof n.created_at==='number') return n.created_at;
  const t=n.created_at?new Date(n.created_at).getTime():0; return isNaN(t)?0:t; }
function noteExpired(n){ if(!n) return true;
  if(n.expires_at){ const e=typeof n.expires_at==='number'?n.expires_at:new Date(n.expires_at).getTime();
    if(!isNaN(e)&&e) return Date.now()>=e; }
  const c=noteCreatedMs(n); return c ? (Date.now()-c>=NOTE_TTL_MS) : false; }
function noteTextOf(n){ const b=(n&&(n.text||n.body))||'';
  return b.split('||SONG||')[0].split('||S||')[0]; }
// notes.body limit 120 chars hai, isliye song compact encode hota hai:
// text||S||["title","artist","j<jamendoTrackId>" ya chhota url,start]
// Purana ||SONG||{...} format bhi padha jata hai.
function encodeNoteBody(text,song,start){
  let t=(text||'').slice(0,60);
  if(!song) return t.slice(0,120);
  let code=song.audio_url||'';
  const m=String(code).match(/trackid=(\d+)/)||String(code).match(/jamendo\.com\/track\/(\d+)/);
  if(m) code='j'+m[1];
  let title=(song.title||'Song').slice(0,28), artist=(song.artist||'').slice(0,18);
  const build=()=>t+'||S||'+JSON.stringify([title,artist,code,start||0]);
  let body=build();
  if(body.length>120&&code.length>40){ code=''; body=build(); } // lamba url chhodo, text/title bachaao
  while(body.length>120&&artist.length>0){ artist=artist.slice(0,-1); body=build(); }
  while(body.length>120&&title.length>8){ title=title.slice(0,-1); body=build(); }
  while(body.length>120&&t.length>0){ t=t.slice(0,-1); body=build(); }
  if(body.length>120){ code=''; body=build(); }
  return body.slice(0,120);
}
function noteSongOf(n){ if(!n) return null;
  if(n.song&&n.song.title) return n.song;
  if(n.song_title) return {title:n.song_title,artist:n.song_artist||'',
    audio_url:n.song_audio_url||'',start:n.song_start||0};
  const b=n.body||'';
  if(b.includes('||S||')){ try{ const a=JSON.parse(b.split('||S||')[1]);
    const code=a[2]||'';
    const url=/^j\d+$/.test(code)
      ? 'https://prod-1.storage.jamendo.com/?trackid='+code.slice(1)+'&format=mp32'
      : code;
    return {title:a[0]||'Song',artist:a[1]||'',audio_url:url,start:a[3]||0};
  }catch(e){} }
  if(b.includes('||SONG||')){ try{ return JSON.parse(b.split('||SONG||')[1]); }catch(e){} }
  return null; }
function activeNotes(){ let changed=false;
  DB.notes=(DB.notes||[]).filter(n=>{ if(noteExpired(n)){ changed=true; return false; } return true; });
  // Legacy notes without a timestamp get stamped once, so they expire 24h from now.
  DB.notes.forEach(n=>{ if(!noteCreatedMs(n)&&!n.expires_at){ n.created_at=Date.now(); changed=true; } });
  if(changed) save();
  return DB.notes; }
function myActiveNote(){ return me()?activeNotes().find(n=>n.user_id===me().id)||null:null; }

/* ================= CHAT ================= */
const Chat = { activeId:null,
  convTitle(c){ if(c.is_group) return c.name||'Group';
    const other=c.member_ids.find(id=>id!==me().id); const u=userById(other);
    return u?'@'+u.username:'Chat'; },
  myConvs(){ return DB.conversations.filter(c=>c.member_ids.includes(me().id)); },
  renderNotes(){ const row=$('notesRow'); if(!row||!me()) return;
    const notes=activeNotes(); const mine=notes.find(n=>n.user_id===me().id);
    // Others' notes: mutual followers only (I follow them AND they follow me).
    const others=notes.filter(n=>n.user_id!==me().id
      && isFollowing(me().id,n.user_id) && isFollowing(n.user_id,me().id));
    const label=n=>{ const s=noteSongOf(n); const t=noteTextOf(n);
      return (s?('🎵 '+s.title+(s.artist?'\n'+s.artist:'')):'')+(t?((s?'\n':'')+t):''); };
    row.innerHTML=`<button class="note-item" onclick="Chat.setNote()">
      <span class="note-bubble">${esc(mine?label(mine):'Share a thought...')}</span>
      ${avatarHTML(me(),'big')}<span>Your note</span></button>`
      +others.map(n=>{ const u=userById(n.user_id); return u?`<button class="note-item" onclick="Chat.startWith('${u.id}')">
        <span class="note-bubble">${esc(label(n))}</span>${avatarHTML(u,'big')}<span>@${esc(u.username)}</span></button>`:''; }).join(''); },
  setNote(){ if(!me()) return toast('Log in first.');
    const mine=myActiveNote();
    if(mine) this.openNoteSheet(mine); else this.openNoteEditor(); },
  renderList(){ if(!me()) return; this.renderNotes();
    const cu=$('chatUsername'); if(cu) cu.textContent=me().username;
    // Message requests (jo follow nahi karte, unke message yahan)
    const reqs=DB.requests.filter(r=>r.to_id===me().id&&r.status==='pending');
    $('chatRequests').innerHTML=reqs.map(r=>{ const u=userById(r.from_id);
      return `<div class="request-card"><strong>📩 Message request</strong>
        <p class="muted small">@${esc(u?u.username:'')} wants to message you (you don't follow them).</p>
        <p>"${esc(r.preview||'')}"</p>
        <button class="btn btn-gold btn-small" onclick="Chat.acceptRequest('${r.id}')">Accept</button><button class="btn btn-ghost btn-small" onclick="Chat.declineRequest('${r.id}')">Block</button>
        <button class="btn btn-ghost btn-small" onclick="Chat.declineRequest('${r.id}')">Decline</button></div>`; }).join('');
    const convs=this.myConvs();
    const q=($('chatSearch')?.value||'').toLowerCase();
    const shown=q?convs.filter(c=>this.convTitle(c).toLowerCase().includes(q)):convs;
    $('chatList').innerHTML=shown.length?shown.map(c=>{
      const last=[...DB.messages].reverse().find(m=>m.conversation_id===c.id);
      const other=c.is_group?null:userById(c.member_ids.find(id=>id!==me().id));
      const unread=last&&last.sender_id!==me().id&&!last.read;
      const active=other&&other.last_seen&&(Date.now()-new Date(other.last_seen).getTime()<5*60*1000);
      return `<button class="chat-item ${unread?'unread':''}" onclick="Chat.openThread('${c.id}')">
        <span class="chat-ava">${c.is_group?'<div class="avatar">👥</div>':avatarHTML(other)}${active?'<span class="green-dot"></span>':''}</span>
        <div class="grow"><strong>${esc(other?(other.name||other.username):this.convTitle(c))}</strong>
        <p>${last?esc(last.body||'📎 Media'):'Send a message'}${last?' · '+timeAgo(last.created_at):''}${other&&other.last_seen&&!active?' · Active '+timeAgo(other.last_seen)+' ago':''}</p></div>${unread?'<span class="unread-dot"></span>':''}</button>`; }).join('')
      :`<div class="empty">💬 No chats yet. Search for a user and send a message!</div>`;
    if(window.Calls) Calls.renderHistory();
    if(this.activeId) this.renderThread(); },
  startWith(userId){ if(!me()) return toast('Log in first.');
    let c=DB.conversations.find(x=>!x.is_group&&x.member_ids.includes(me().id)&&x.member_ids.includes(userId));
    if(!c){ c={id:uid(),is_group:false,name:'',member_ids:[me().id,userId]}; DB.conversations.push(c); save(); }
    App.go('chat'); this.openThread(c.id); },
  openThread(id){ this.activeId=id; $('chatThread').classList.remove('hidden');
    const c=DB.conversations.find(x=>x.id===id);
    $('threadTitle').textContent=c?this.convTitle(c):''; this.renderThread(); },
  closeThread(){ this.activeId=null; $('chatThread').classList.add('hidden'); this.renderList(); },
  renderThread(){ const msgs=DB.messages.filter(m=>String(m.conversation_id)===String(this.activeId))
    .sort((a,b)=>(typeof a.created_at==='number'?a.created_at:new Date(a.created_at).getTime())
      -(typeof b.created_at==='number'?b.created_at:new Date(b.created_at).getTime()));
    $('threadMessages').innerHTML=msgs.length?msgs.map(m=>{ const mine=m.sender_id===me().id;
      const u=userById(m.sender_id); let inner='';
      if(m.media_url){ const seen=m.seen_by||[]; const myViews=seen.filter(id=>id===me().id).length;
        if(!mine&&m.view_limit>0&&myViews>=m.view_limit) inner=`<em class="muted">👁️ Media expired (view limit reached)</em>`;
        else inner=(m.media_type==='video'?`<video src="${esc(m.media_url)}" controls playsinline></video>`
          :m.media_type==='audio'?`<span class="voice-note"><button class="voice-play" onclick="Chat.playVoice(this,'${esc(m.media_url)}')">▶</button><span class="wave">${'|'.repeat(28)}</span><span class="voice-time"></span></span>`
                                           :`<img src="${esc(m.media_url)}" alt="photo">`)
          +(m.view_limit>0?`<small>👁️ View ${m.view_limit===1?'once':'twice'}${mine?'':' — counts when opened'}</small>`:'');
        if(!mine&&m.view_limit>0&&myViews<m.view_limit){ m.seen_by=[...seen,me().id]; save(); } }
      if(m.body) inner+=`<div>${esc(m.body)}</div>`;
      return `<div class="msg ${mine?'me':''}" oncontextmenu="event.preventDefault();this.classList.add('show-actions')" ontouchstart="this._t=setTimeout(()=>this.classList.add('show-actions'),500)" ontouchend="clearTimeout(this._t)" onclick="this.classList.toggle('show-actions')">${mine?'':`<small>@${esc(u?u.username:'')}</small>`}${inner}
        ${m.reaction?`<div>${esc(m.reaction)}</div>`:''}
        <div class="msg-actions">
          <button onclick="Chat.reactMsg('${m.id}')">❤️ React</button>
          <button onclick="Chat.replyMsg('${m.id}')">↩ Reply</button>
          <button onclick="Chat.forwardMsg('${m.id}')">↪ Forward</button>
          <button onclick="Chat.copyMsg('${m.id}')">📋 Copy</button>
          <button onclick="Chat.pinMsg('${m.id}')">📌 Pin</button>
          ${mine?`<button onclick="Chat.editMsg('${m.id}')">✏️ Edit</button><button onclick="Chat.deleteMsg('${m.id}')">🗑 Unsend</button>`:''}
          <button onclick="Chat.reportMsg('${m.id}')">🚩</button>
        </div><small>${mine?(m.read?'✓✓ Read':'✓ Sent'):''}</small></div>`; }).join('')
      :`<p class="muted center">Send the first message</p>`;
    const calls=(DB.callHistory||[]).filter(h=>h.conversation_id===this.activeId);
    if(calls.length) $('threadMessages').innerHTML+=calls.slice().reverse().map(h=>
      `<div class="call-line">${h.kind==='video'?'🎥':'📞'} ${h.direction==='missed'?'Missed call':h.direction==='incoming'?'Incoming call':'Outgoing call'}${h.duration_sec?' • '+Calls.fmtDur(h.duration_sec):''} • ${new Date(h.at).toLocaleString('en-IN')}</div>`).join('');
    const pinned=msgs.filter(m=>m.pinned);
    const pb=$('pinnedBox'); if(pb) pb.innerHTML=pinned.length?`<div class="request-card">📌 ${esc(pinned[pinned.length-1].body||'Pinned media')}</div>`:'';
    const er=$('emojiRow'); if(er) er.innerHTML=['😀','😂','❤️','🔥','👍','😮','😢','🎉'].map(e=>
      `<button class="action-btn" onclick="Chat.sendEmoji('${e}')">${e}</button>`).join('');
    const sr=$('smartReplies'); if(sr) sr.innerHTML=['👍 Okay','😂 Haha','Talk tomorrow','Send it'].map(t=>
      `<button class="action-btn" onclick="Chat.quick('${t}')">${t}</button>`).join('');
    const box=$('threadMessages'); box.scrollTop=box.scrollHeight;
    const head=$('threadTitle'); if(head&&this.activeId){ const c=DB.conversations.find(x=>x.id===this.activeId);
      const other=c&&!c.is_group?userById(c.member_ids.find(id=>id!==me().id)):null;
      head.innerHTML=other?`${esc(other.name||other.username)}<br><span class="muted small">${esc(other.username)}</span>`
        :esc(c?this.convTitle(c):'');
      const ta=$('threadAvatar'); if(ta) ta.innerHTML=other?avatarHTML(other):''; } },
  // Follow nahi kiya to message request me jayega
  gateCheck(conv){ if(conv.is_group) return true;
    const other=conv.member_ids.find(id=>id!==me().id);
    if(isFollowing(me().id,other)||isFollowing(other,me().id)) return true;
    const already=DB.requests.some(r=>r.from_id===me().id&&r.to_id===other&&r.status==='accepted');
    return already; },
  async deliver(conv, payload){
    if(!this.gateCheck(conv)){ const other=conv.member_ids.find(id=>id!==me().id);
      DB.requests.push({id:uid(),from_id:me().id,to_id:other,status:'pending',
        preview:payload.body||'📎 Sent media',payload,conversation_id:conv.id});
      save(); toast("You don't follow them — sent as a message request. It will be delivered if accepted.");
      notify(other,'@'+me().username+' sent you a message request 📩'); return; }
    const msg={id:uid(),conversation_id:conv.id,sender_id:me().id,seen_by:[],created_at:Date.now(),...payload};
    DB.messages.push(msg); save(); this.renderThread();
    if(sb){ try{
      if(!/^[0-9a-f-]{36}$/i.test(conv.id)){
        const {data:nc}=await sb.from('conversations').insert({is_group:!!conv.is_group,name:conv.name||''}).select().single();
        if(nc){ const old=conv.id; conv.id=nc.id; this.activeId=nc.id;
          DB.messages.forEach(m=>{ if(m.conversation_id===old) m.conversation_id=nc.id; });
          await sb.from('conversation_members').insert(conv.member_ids.map(id=>({conversation_id:nc.id,user_id:id})));
          save(); } }
      await sb.from('messages').insert({conversation_id:conv.id,sender_id:me().id,
        body:payload.body||null,media_url:payload.media_url||null,
        media_type:payload.media_type||null,view_limit:payload.view_limit||0});
    }catch(e){ toast('Message could not reach the server. Try again.'); } }
    conv.member_ids.filter(id=>id!==me().id).forEach(id=>
      notify(id,'@'+me().username+' sent you a message 💬'));
    this.renderThread(); },
  sendText(){ const body=$('chatInput').value.trim(); if(!body||!this.activeId) return;
    if(/(https?:\/\/\S+.*){3,}|free money|otp bhejo|password bhejo/i.test(body))
      return toast('✦ Lyra blocked that as spam.');
    const conv=DB.conversations.find(c=>c.id===this.activeId);
    $('chatInput').value=''; this.deliver(conv,{body,view_limit:0}); },
  async sendMedia(file, dataUrl){ const conv=DB.conversations.find(c=>c.id===this.activeId);
    if(!conv) return; const view_limit=parseInt($('viewLimit').value||'0',10);
    let url=dataUrl;
    if(sb&&file){ const path=`${me().id}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,'_')}`;
      const {error}=await sb.storage.from('chat-media').upload(path,file);
      if(!error) url=sb.storage.from('chat-media').getPublicUrl(path).data.publicUrl; }
    this.deliver(conv,{body:'',media_url:url,
      media_type:file&&file.type.startsWith('video')?'video':'image',view_limit}); },
  acceptRequest(id){ const r=DB.requests.find(x=>x.id===id); if(!r) return;
    r.status='accepted';
    let conv=DB.conversations.find(c=>c.id===r.conversation_id);
    if(!conv){ conv={id:uid(),is_group:false,name:'',member_ids:[r.from_id,r.to_id]}; DB.conversations.push(conv); }
    DB.messages.push({id:uid(),conversation_id:conv.id,sender_id:r.from_id,seen_by:[],created_at:Date.now(),...r.payload});
    save(); this.renderList(); toast('Request accepted ✅'); },
  declineRequest(id){ const r=DB.requests.find(x=>x.id===id); if(r) r.status='declined';
    save(); this.renderList(); toast('Request declined.'); },
  openGroupModal(){ $('groupModal').classList.remove('hidden');
    // Khud ko list se hatao — id ke saath username bhi, taaki duplicate
    // @a8viiiiix account (alag id, wahi username) bhi selectable na aaye.
    $('groupMembers').innerHTML=DB.users.filter(u=>me()&&u.id!==me().id
      && String(u.username||'').toLowerCase()!==String(me().username||'').toLowerCase()).map(u=>
      `<label class="user-row" style="cursor:pointer"><input type="checkbox" class="group-member" value="${u.id}" style="width:auto">
       <span class="grow">@${esc(u.username)}${badges(u)}</span></label>`).join('')
      ||'<p class="muted">You need some users first to create a group.</p>'; },
  closeGroupModal(){ $('groupModal').classList.add('hidden'); },
  createGroup(){ const name=$('groupName').value.trim();
    const members=[...document.querySelectorAll('.group-member:checked')].map(x=>x.value);
    if(!name) return toast('Enter a group name.');
    if(members.length<2) return toast('Choose at least 2 members.');
    const c={id:uid(),is_group:true,name,member_ids:[me().id,...members]};
    DB.conversations.push(c); save(); this.closeGroupModal(); this.renderList(); this.openThread(c.id);
    toast('Group "'+name+'" created 👥'); }
};

/* ================= PIC EDITOR (canvas) ================= */
const Editor = { img:null, filterVal:'none', rotation:0, pendingFile:null,
  open(file){ this.pendingFile=file; const url=URL.createObjectURL(file);
    const img=new Image(); img.onload=()=>{ this.img=img; this.filterVal='none'; this.rotation=0;
      $('editorModal').classList.remove('hidden'); this.draw(); };
    img.onerror=()=>toast('Photo could not be opened. Try another one.'); img.src=url; },
  draw(){ const c=$('editorCanvas'); if(!this.img) return;
    const max=720, scale=Math.min(1,max/Math.max(this.img.width,this.img.height));
    c.width=this.img.width*scale; c.height=this.img.height*scale;
    const ctx=c.getContext('2d'); ctx.filter=this.filterVal;
    ctx.save(); ctx.translate(c.width/2,c.height/2); ctx.rotate(this.rotation*Math.PI/180);
    ctx.drawImage(this.img,-c.width/2,-c.height/2,c.width,c.height); ctx.restore(); },
  filter(f){ this.filterVal=f; this.draw(); },
  rotate(){ this.rotation=(this.rotation+90)%360; this.draw(); },
  cropSquare(){ const c=$('editorCanvas'); const s=Math.min(c.width,c.height);
    const tmp=document.createElement('canvas'); tmp.width=tmp.height=s;
    tmp.getContext('2d').drawImage(c,(c.width-s)/2,(c.height-s)/2,s,s,0,0,s,s);
    const img=new Image(); img.onload=()=>{this.img=img;this.rotation=0;this.draw();};
    img.src=tmp.toDataURL('image/png'); toast('Square crop applied ✂️'); },
  addText(){ const t=$('editorText').value.trim(); if(!t) return;
    const c=$('editorCanvas'), ctx=c.getContext('2d');
    ctx.filter='none'; ctx.font=`900 ${Math.max(22,c.width/12)}px sans-serif`;
    ctx.textAlign='center'; ctx.lineWidth=6; ctx.strokeStyle='rgba(0,0,0,.75)';
    ctx.strokeText(t,c.width/2,c.height-28); ctx.fillStyle='#e8c476';
    ctx.fillText(t,c.width/2,c.height-28); $('editorText').value=''; },
  async send(){ try{ const dataUrl=$('editorCanvas').toDataURL('image/jpeg',0.9);
      this.close(); await Chat.sendMedia(this.pendingFile,dataUrl);
    }catch(e){ toast('Could not send photo: '+e.message); } },
  close(){ $('editorModal').classList.add('hidden'); }
};

/* ================= NOTIFICATIONS ================= */
const Notifications = { render(){ const list=me()?DB.notifications.filter(n=>n.user_id===me().id):[];
    $('notifList').innerHTML=list.length?list.map(n=>
      `<div class="notif ${n.read?'':'unread'}">${esc(n.text)}<br>
       <span class="muted small">${new Date(n.created_at).toLocaleString('en-IN')}</span></div>`).join('')
      :`<div class="empty">🔔<br><strong>No notifications yet</strong><br><span class="muted small">When people follow you, like or comment on your posts, you'll see it here.</span></div>`;
    // Dekhne par sirf read mark hota hai, delete/hide nahi — list waisi ki waisi rehti hai.
    const unread=list.filter(n=>!n.read);
    list.forEach(n=>n.read=true); save(); App.updateBadge();
    if(sb) unread.filter(n=>/^[0-9a-f-]{36}$/i.test(n.id)).forEach(n=>
      sb.from('notifications').update({read:true}).eq('id',n.id).then(()=>{})); } };

/* ================= ALIZA — SUPPORT AI =================
   Do mode:
   1) AI_ENDPOINT config ho to asal AI backend se jawab (POST {message} -> {reply}).
   2) Endpoint na ho to built-in SUPPORT KNOWLEDGE BASE se step-by-step guide.
      Ye knowledge base hai, AI ka fake claim nahi — UI me saaf label hai. */
const LYRA_KB = {
  account: { title:'👤 Account help', keys:['account','login','signup','sign up','password','username','google','register','bhool'],
    body:`Account banane / login ke steps:
1) Pehli screen par "Sign Up" tab dabao.
2) Naam, unique username (3-30 characters, sirf letters/numbers/dot/underscore) aur 6+ characters ka password bharo. Email optional hai.
3) "Create account" dabao — phir usi username + password se Log in.
4) Email diya tha to username ki jagah email likh kar bhi login ho jayega.
5) Google login tabhi chalega jab owner ne Supabase me Google OAuth setup kiya ho.

Problem ho to:
• "Username pehle se liya hai" — dusra username choose karo, har username unique hota hai.
• Password galat — caps-lock check karo; password reset ke liye owner ko mail karo: notxrocky007@gmail.com
• Owner Sam ka account: username a8viiiiix (verified + Creator badge sirf unhi ko milta hai).` },
  video: { title:'🎬 Video upload help', keys:['video','upload','reel','post','gallery','mp4'],
    body:`Video upload ke steps:
1) Neeche wale menu se "Create" tab kholo.
2) "Choose file" se gallery se video select karo (URL nahi chalega, file hi lagegi).
3) Title likho, phir "Upload" dabao. Progress bar dikhega.
4) Upload ke baad video Home feed, Reels aur tumhare profile grid — teeno jagah dikhegi.

Problem ho to:
• Sirf MP4 / WebM / MOV format chalega, max 100 MB.
• File bahut badi hai to pehle compress karo ya chhoti clip banao.
• Upar "Local Preview Mode" banner dikh raha hai to video sirf isi browser me rahegi — permanent ke liye owner ko Supabase setup karna hoga (README).
• Net slow ho to upload beech me band mat karo, progress 100% hone do.` },
  follow: { title:'➕ Follow help', keys:['follow','follower','following','unfollow'],
    body:`Follow karne ke steps:
1) Upar 🔍 search me username likho — exact match sabse upar aayega.
2) User ke saamne "Follow" button dabao, ya profile khol kar "Follow" dabao.
3) Follow hone par button "Following ✓" ho jayega. Dobara dabane se unfollow.
4) Followers/Following count profile par dikhta hai.

Fayda: jise tum follow karte ho use direct message jata hai; bina follow kiye message request me jata hai.` },
  request: { title:'📩 Message request help', keys:['message request','request','chat','message','dm','group','view once','photo bhejna','pic'],
    body:`Message / request ke steps:
1) Kisi ki profile par "💬 Message" dabao, ya Chat tab se purani chat kholo.
2) Agar tumne use follow nahi kiya (aur usne bhi tumhe nahi), to pehla message seedha nahi jayega — "message request" me jayega.
3) Dusra user Chat tab me request dekh kar Accept karega, tab message pahunchega. Decline kare to nahi jayega.
4) Photo/video bhejne ke liye 📎 dabao, gallery se choose karo. Photo pehle edit screen par khulegi — filter, square crop, rotate, text laga sakte ho, phir "Send edited photo".
5) "View once / View twice" select karke bhejo to media utni baar dekhne ke baad expire ho jayega.
6) Group ke liye Chat tab me "+ Create group", naam likho, kam se kam 2 members choose karo.` },
  story: { title:'⭕ Story help', keys:['story','stories','status'],
    body:`Story lagane ke steps:
1) Home tab par sabse pehle wale "+" circle (Add story) ko dabao.
2) Gallery se photo ya video choose karo — preview khulega.
3) Gaana lagana ho to "🎵 Add song" dabao, Music Hub se copyright-free gaana chuno aur "Story" dabao. Gaane ka naam + artist sticker story par dikhega. Ya pehle Music Hub se gaana chun kar bhi story laga sakte ho.
4) "Add story" dabao. Story 24 ghante tak dikhegi, phir apne aap hat jayegi.
5) Kisi ki story dekhne ke liye uske circle par tap karo; gaana apne aap bajega (na baje to "▶ Play song" dabao), 🔊 Mute button se band kar sakte ho. 🤍 Like se story like, "Next →" se agli story.

Problem ho to: photo max 15 MB, video max 100 MB rakho.` },
  settings: { title:'⚙️ Settings help', keys:['settings','logout','dp','bio','profile','qr','share','contact','support','email'],
    body:`Profile / Settings ke steps:
• DP badalna: Account tab → profile picture → gallery se photo.
• Bio edit: Account tab → "Bio edit".
• Profile share: "↗ Share" se link copy/share hoga; "▦ QR Code" se tumhara apna QR banta hai, download bhi kar sakte ho. Har account ka QR alag hota hai.
• Logout: upar ⚙️ Settings → "Log out".
• Koi badi problem ho to owner ko mail karo: notxrocky007@gmail.com
• Settings me mode bhi dikhta hai — "Local Preview" matlab data sirf isi browser me hai; "Supabase connected" matlab permanent hai.` },
  caption: { title:'✍️ Caption / Hashtag help', keys:['caption','hashtag','tags','title likh'],
    body:`Caption help:
1) Neeche "Caption + Hashtag Generator" me apne video ka topic likho, e.g. "travel vlog".
2) "Generate caption" dabao — caption + hashtags ready milenge, copy karke post me laga do.
3) Ye generator browser me hi chalta hai (local tool), iske liye AI setup nahi chahiye.
Tip: topic 2-4 shabdon me saaf likho, hashtags utne hi sahi banenge.` }
};
const Lyra = {
  greeted:false,
  status(){ const el=$('lyraStatus'); if(!el) return;
    el.textContent = CFG.AI_ENDPOINT
      ? '✅ Lyra AI backend is connected. Describe your problem and I will guide you.'
      : 'ℹ️ AI backend is not set up yet (the owner needs to add AI_ENDPOINT in config.js — see README). Until then I help from the built-in support guide — a knowledge base, not fake AI.'; },
  greet(){ this.status(); if(this.greeted) return; this.greeted=true;
    this.push('Namaste! Main Lyra hu, Viloa ki support assistant. 🙏\n'+
      'Account, video upload, follow, message request, story, settings ya caption — jis cheez me dikkat ho, upar wala button dabao ya apni problem likh do. Main step-by-step guide kar dungi.',false); },
  push(text, mine){ const box=$('lyraMessages');
    const img=text.match(/https:\/\/image\.pollinations\.ai\/\S+/);
    box.innerHTML+=`<div class="msg ${mine?'me':''}">${mine?'':`<small>✦ Lyra</small>`}${esc(text.replace(img?img[0]:'',''))}${img?`<img src="${img[0]}" style="max-width:100%;border-radius:14px;margin-top:.5rem" alt="Lyra image">`:''}</div>`;
    box.scrollTop=box.scrollHeight; },
  topic(key){ this.greet(); const t=LYRA_KB[key]; if(!t) return;
    this.push(t.title,false); this.push(t.body,false);
    if(key==='caption') $('captionTopic').focus(); },
  match(q){ q=' '+q.toLowerCase()+' '; let best=null, bestScore=0;
    for(const [key,t] of Object.entries(LYRA_KB)){
      let score=0; t.keys.forEach(k=>{ if(q.includes(k)) score+=k.length; });
      if(score>bestScore){ bestScore=score; best=key; } }
    return bestScore?best:null; },
  async send(){ const q=$('lyraInput').value.trim(); if(!q) return;
    this.greet(); $('lyraInput').value=''; this.push(q,true);
    if(CFG.AI_ENDPOINT){ // Asal AI backend
      try{ this.push('Soch rahi hu…',false);
        const headers={'Content-Type':'application/json','apikey':CFG.SUPABASE_ANON_KEY,
          'Authorization':'Bearer '+(CFG.AI_API_KEY||CFG.SUPABASE_ANON_KEY)};
        const r=await fetch(CFG.AI_ENDPOINT,{method:'POST',headers,
          body:JSON.stringify({message:q, context:'Viloa support. Hinglish me step-by-step jawab do. Owner Sam @a8viiiiix, contact notxrocky007@gmail.com.'})});
        if(!r.ok) throw new Error('Server ne '+r.status+' diya');
        const data=await r.json();
        $('lyraMessages').lastElementChild.remove();
        this.push(data.reply||data.text||'Jawab nahi mila, phir try karo.',false);
      }catch(e){ const k=this.match(q);
        if(k) this.push(LYRA_KB[k].body,false); else this.push(this.general(q),false); }
      return; }
    // Built-in support knowledge base (AI claim nahi)
    const k=this.match(q);
    if(k){ this.push(LYRA_KB[k].title+' — ye raha step-by-step guide:',false);
      this.push(LYRA_KB[k].body,false); }
    else this.push(this.general(q),false); },
  general(q){ const s=q.toLowerCase();
    if(/^(hi|hello|hey|namaste|hii+)\b/.test(s)) return 'Hello! ✦';
    if(s.includes('kaise ho')||s.includes('kaisa hai')) return 'Main badhiya hu 😊';
    if(/password|number|email|address|personal|private|otp/.test(s)&&/(sam|owner|a8viiiiix|uska|unka|kisi)/.test(s))
      return 'Sorry, kisi ki personal details main nahi de sakti — privacy ke liye. 🙏';
    if(s.includes('naam')||s.includes('kon ho')||s.includes('kaun ho')) return 'Mera naam Lyra hai, Viloa ki AI assistant. Har cheez me help karungi — sawal, caption, script, ideas, ya app ki dikkat.';
    if(s.includes('thank')||s.includes('shukriya')||s.includes('dhanyavad')) return 'Welcome bhai 😊 Aur kuch chahiye to bas likh do.';
    if(s.includes('joke')||s.includes('hasao')) return 'Ek chhota sa joke — WiFi ne phone se kaha: "Tum bina mere adhoore ho", phone bola: "Aur tum bina password ke khule ho!" 😄';
    const math=s.match(/([\d.]+)\s*([+\-*/x])\s*([\d.]+)/);
    if(math){ const a=+math[1],b=+math[3],op=math[2];
      const r=op==='+'?a+b:op==='-'?a-b:op==='/'?(b?a/b:'∞'):a*b;
      return `${a} ${op} ${b} = ${r}`; }
    if(s.includes('code')||s.includes('website')) return 'Code bana dungi. Batao kya chahiye — website, button, form, ya kuch aur? Example: "login page ka HTML code do" likho.';
    if(s.includes('html')) return 'Ye raha simple HTML page:\n<!DOCTYPE html>\n<html><head><title>Meri Site</title></head>\n<body><h1>Hello!</h1></body></html>\nAur bada chahiye to batao kya-kya ho usme.';
    if(s.includes('idea')) return 'Reel idea: pehle 1 second me bada hook likho, phir 3 step dikhao, end me "follow kar lo" bolo. Topic batao, poori script bana dungi.';
    if(s.includes('image')||s.includes('photo bana')||s.includes('tasveer')){
      const prompt=q.replace(/image|photo|tasveer|bana|banao|generate|kar|karo|do/gi,'').trim()||'beautiful nature';
      return 'Ye rahi tumhari image 🎨\nhttps://image.pollinations.ai/prompt/'+encodeURIComponent(prompt)+'?width=1024&height=1024'; }
    if(s.includes('caption')) return 'Caption ke liye topic likho, main caption + hashtag bana dungi.';
    if(s.includes('viloa')||s.includes('vyro')) return 'Viloa tumhari apni social website hai — reels, stories, messages, music, calling, sab ek jagah. Koi dikkat ho to batao, step-by-step bata dungi.';
    if(s.includes('reel')) return 'Reel ke liye: Create tab se video upload karo, Music page se gaana chuno, caption me hook pehle line me likho. Topic batao, script bana dungi.';
    if(s.includes('story')) return 'Story lagane ke liye Home par apni DP par + dabao, pic/video chuno, chaaho to gaana lagao, phir "Add story" dabao.';
    if(s.includes('message')||s.includes('chat')) return 'Message karne ke liye upar right corner wale ➤ icon par tap karo, dost ka naam chuno aur likho. Follow nahi kiya to message Request me jayega.';
    if(s.includes('follow')) return 'Follow karne ke liye Explore me username search karo, profile kholo aur Follow dabao.';
    if(s.includes('call')) return 'Call karne ke liye dost ki chat kholo, upar 📞 audio ya 🎥 video icon dabao.';
    if(s.includes('song')||s.includes('gaana')||s.includes('music')) return 'Gaane ke liye Explore se Music page kholo, search karo, Reel ya Story me lagao. Sirf licensed gaane milte hain.';
    if(s.includes('sam')) return 'Sam Viloa ke creator hain, unka account @a8viiiiix hai, verified badge ke saath.';
    if(s.includes('time')||s.includes('samay')) return 'Abhi time hai '+new Date().toLocaleTimeString('en-IN');
    if(s.includes('date')||s.includes('aaj')) return 'Aaj ki date hai '+new Date().toLocaleDateString('en-IN');
    return `"${q}" — samajh gayi. Is par main ye kahungi: thoda aur detail batao to main sahi jawab dungi. Viloa ki dikkat ho to step-by-step guide kar dungi, caption/script/idea chahiye to topic likh do. ✦`; },
  mode(m){ this.greet();
    const hints={Brain:'Brain mode — koi bhi sawal puchho, samjha kar jawab dungi.',
      Code:'Code mode — batao kya banana hai, code likh dungi.',
      Voice:'Voice mode — 🎙 dabao aur bol kar puchho, 🔊 se jawab suno.',
      Research:'Research mode — topic batao, main jaankari ikatthi karke dungi. (Live web search ke liye AI API lagega.)',
      Creative:'Creative mode — caption, reel script ya content idea, topic batao.',
      Vision:'Vision mode — photo samajhne ke liye AI API lagega, jodte hi ye chalega.',
      Agent:'Agent mode — kaam batao, main step-by-step plan bana dungi.'};
    this.push('✦ LYRA '+m+' mode on. '+hints[m],false);
    if(m==='Voice') this.voiceIn(); $('lyraInput').focus(); },
  voiceOn:false,
  voiceChat(){ if(this.voiceOn){ this.voiceOn=false; speechSynthesis.cancel();
      $('lyraVoiceBtn').textContent='🎙 Start voice chat'; return; }
    this.voiceOn=true; $('lyraVoiceBtn').textContent='⏹ Stop voice chat';
    this.greet(); this.listen(); },
  listen(){ if(!this.voiceOn) return;
    const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!SR){ toast('Voice is not supported in this browser.'); this.voiceOn=false; return; }
    const orb=$('lyraOrb'); if(orb) orb.classList.add('listening');
    const r=new SR(); r.lang='hi-IN'; r.interimResults=false;
    r.onresult=async e=>{ if(orb) orb.classList.remove('listening');
      const q=e.results[0][0].transcript; $('lyraInput').value=q;
      await this.send(); this.speakLast(true); };
    r.onerror=()=>{ if(orb) orb.classList.remove('listening');
      if(this.voiceOn) setTimeout(()=>this.listen(),800); };
    r.onend=()=>{ if(orb) orb.classList.remove('listening'); };
    try{ r.start(); }catch(e){} },
  voiceIn(){ const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!SR) return toast('Voice typing is not supported in this browser.');
    const r=new SR(); r.lang='hi-IN';
    r.onresult=e=>{ $('lyraInput').value=e.results[0][0].transcript; this.send(); };
    r.onerror=()=>toast('Could not hear you. Try again.');
    r.start(); toast('🎙 Speak now…'); },
  speakLast(loop){ const msgs=$('lyraMessages').querySelectorAll('.msg:not(.me)');
    const last=msgs[msgs.length-1]; if(!last||!window.speechSynthesis) return;
    const u=new SpeechSynthesisUtterance(last.textContent.replace('✦ Lyra — Support',''));
    u.lang='hi-IN'; u.rate=0.95; u.pitch=1.05;
    const vs=speechSynthesis.getVoices();
    const hv=vs.find(v=>v.lang.startsWith('hi')&&/female|zira|kalpana|swara/i.test(v.name))||vs.find(v=>v.lang.startsWith('hi'));
    if(hv) u.voice=hv;
    if(loop&&this.voiceOn) u.onend=()=>this.listen();
    speechSynthesis.cancel(); speechSynthesis.speak(u); },
  caption(){ const topic=($('captionTopic').value||'').trim()||'new video';
    const words=topic.toLowerCase().replace(/[^a-z0-9\s]/g,'').split(/\s+/).filter(Boolean);
    const tags=[...new Set([...words.map(w=>'#'+w),'#SamSocialStudio','#a8viiiiix','#reels','#viral','#trending'])].join(' ');
    $('captionOut').textContent=
      `${topic} 🔥\nWatch till the end — the best part is last!\nFollow @a8viiiiix for new videos every day.\n\n${tags}`; }
};

/* ================= OWNER PANEL ================= */
const Owner = { render(){
    $('settingsMode').textContent = sb
      ? 'Mode: Supabase connected — data is permanent.'
      : 'Mode: Local Preview — data stays in this browser only, not permanent. See README for Supabase setup.';
    const box=$('ownerPanel'); const m=me();
    if(!isOwnerUser(m)){ box.innerHTML=''; return; } // Sirf owner Sam ko
    box.innerHTML=`<div class="upload-card"><h3>👑 Owner Control Panel</h3>
      <p class="muted small">Users: ${DB.users.length} • Videos: ${DB.videos.length} • Stories: ${DB.stories.length} • Messages: ${DB.messages.length}</p>
      <table class="owner-table"><tr><th>User</th><th>Status</th><th>Action</th></tr>
      ${DB.users.map(u=>`<tr><td>@${esc(u.username)}${badges(u)}</td>
        <td>${u.banned?'🚫 Banned':'✅ Active'}</td>
        <td>${isOwnerUser(u)?'<span class="muted small">Owner</span>':
          `<button class="btn btn-small ${u.banned?'btn-gold':'btn-danger'}" onclick="Owner.toggleBan('${u.id}')">${u.banned?'Unban':'Ban'}</button>`}</td></tr>`).join('')}
      </table>
      <h4>Manage videos</h4>
      ${DB.videos.length?DB.videos.map(v=>`<div class="row-between"><span>${esc(v.title)} <span class="muted small">@${esc((userById(v.user_id)||{}).username||'')}</span></span>
        <button class="btn btn-small btn-danger" onclick="Owner.deleteVideo('${v.id}')">Delete</button></div>`).join('')
        :'<p class="muted small">No videos.</p>'}
      <h4>Manage stories</h4>
      ${DB.stories.length?DB.stories.map(s=>`<div class="row-between"><span>Story <span class="muted small">@${esc((userById(s.user_id)||{}).username||'')}</span></span>
        <button class="btn btn-small btn-danger" onclick="Owner.deleteStory('${s.id}')">Delete</button></div>`).join('')
        :'<p class="muted small">No stories.</p>'}
      </div>`; },
  async toggleBan(id){ const u=userById(id); if(!u||isOwnerUser(u)) return;
    u.banned=!u.banned; save();
    if(sb) sb.from('profiles').update({banned:u.banned}).eq('id',id).then(()=>{});
    toast('@'+u.username+(u.banned?' banned 🚫':' unbanned ✅')); this.render(); },
  async deleteVideo(id){ DB.videos=DB.videos.filter(v=>v.id!==id); save();
    if(sb) sb.from('videos').delete().eq('id',id).then(()=>{});
    toast('Video deleted.'); this.render(); },
  async deleteStory(id){ DB.stories=DB.stories.filter(s=>s.id!==id); save();
    if(sb) sb.from('stories').delete().eq('id',id).then(()=>{});
    toast('Story deleted.'); this.render(); }
};


/* ================= VILOA EXTRAS ================= */
const Theme={ toggle(){ const cur=document.documentElement.dataset.theme==='light'?'dark':'light';
  document.documentElement.dataset.theme=cur;
  try{localStorage.setItem('vyro_theme',cur)}catch(e){}
  toast(cur==='light'?'Light mode on ☀️':'Dark mode on 🌙'); } };
const Suggested={ render(){ const el=$('suggestedBox'); if(!el||!me()) return;
  const sug=DB.users.filter(u=>u.id!==me().id&&u.username.toLowerCase()!==me().username.toLowerCase()&&!isFollowing(me().id,u.id)).slice(0,5);
  const tags={}; DB.videos.forEach(v=>((v.title||'').match(/#\w+/g)||[]).forEach(t=>tags[t]=(tags[t]||0)+1));
  const trending=Object.entries(tags).sort((a,b)=>b[1]-a[1]).slice(0,6);
  el.innerHTML=(sug.length?`<div class="upload-card"><h3>Suggested creators</h3>${sug.map(u=>
    `<div class="user-row">${avatarHTML(u)}<div class="grow"><strong>@${esc(u.username)}</strong>${badges(u)}</div>
     <button class="btn btn-gold btn-small" onclick="Follow.toggle('${u.id}');Feed.render()">Follow</button></div>`).join('')}</div>`:'')
    +(trending.length?`<p class="muted small">🔥 Trending: ${trending.map(([t,c])=>esc(t)+' ('+c+')').join(' • ')}</p>`:''); } };
const Explore={ render(){ const el=$('exploreBox'); if(!el) return;
  el.innerHTML='<div class="skeleton"></div>';
  setTimeout(()=>{ const top=[...DB.videos].sort((a,b)=>
      DB.likes.filter(x=>x.video_id===b.id).length-DB.likes.filter(x=>x.video_id===a.id).length).slice(0,9);
    el.innerHTML=top.length?`<h3>Trending on Viloa</h3><div class="grid">${top.map(v=>
      v.media_type==='photo'||v.media_type==='carousel'
      ?`<img loading="lazy" src="${esc((v.images||[v.url])[0])}" style="width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:10px" alt="">`
      :`<video src="${esc(v.url)}" preload="metadata" muted playsinline></video>`).join('')}</div>`
      :`<div class="empty">Explore is empty — share the first post from the Create tab!</div>`; },350); } };
const Posts={ async createPhoto(){ try{ if(!me()) return toast('Log in first.');
    const files=[...$('photoFiles').files]; if(!files.length) return toast('Choose a photo from your gallery.');
    if(files.length>10) return toast('Max 10 photos in a carousel.');
    for(const f of files){ const e=validateFile(f,'image'); if(e) return toast(e); }
    const images=[]; for(const f of files) images.push(await fileToDataURL(f));
    const title=$('videoTitle').value.trim()||'Photo post';
    let pid=uid();
    if(sb){ const r=await sb.from('videos').insert({user_id:me().id,title,url:images[0]}).select().single();
      if(r.error) throw new Error('Post save failed: '+r.error.message); if(r.data) pid=r.data.id; }
    DB.videos.push({id:pid,user_id:me().id,title,url:images[0],images,
      media_type:images.length>1?'carousel':'photo',created_at:Date.now()});
    save(); $('photoFiles').value=''; Videos.render(); toast(images.length>1?'Carousel posted!':'Photo posted!');
  }catch(e){ toast('Post failed: '+e.message); } } };
const VideoEditor={ // Web par asal possible preview-level editing; export ke liye backend/ffmpeg chahiye
  trim(){ const v=document.querySelector('#view-videos video, .reel video');
    const a=prompt('Trim start (second):','0'), b=prompt('Trim end (second):','15');
    if(a===null||b===null) return;
    toast(`Trim set: ${a}s → ${b}s. Final export needs backend processing (ffmpeg) — see README.`); },
  speed(){ const sp=prompt('Enter speed: 0.5 / 1 / 1.5 / 2','1.5'); if(!sp) return;
    document.querySelectorAll('video').forEach(v=>v.playbackRate=parseFloat(sp)||1);
    toast('Preview speed set to '+sp+'x ⏩'); },
  text(){ toast('Text overlay: text works in the photo editor. Burning text into video needs backend ffmpeg processing (README).'); } };
/* Stories extras */
Stories.react=function(emoji){ const s=this.list[this.idx]; if(!s||!me()) return;
  notify(s.user_id,'@'+me().username+' reacted '+emoji+' to your story'); toast('Reaction sent '+emoji); };
Stories.reply=function(){ const t=$('storyReply').value.trim(); const s=this.list[this.idx];
  if(!t||!s) return; notify(s.user_id,'@'+me().username+' replied to your story: "'+t.slice(0,80)+'"');
  $('storyReply').value=''; toast('Story reply sent 💬'); };
Stories.poll=function(){ const s=this.list[this.idx]; if(!s) return;
  const ans=confirm('Poll: tap OK for Yes, Cancel for No');
  (DB.pollVotes=DB.pollVotes||[]).push({story_id:s.id,user_id:me().id,answer:ans?'yes':'no'}); save();
  notify(s.user_id,'@'+me().username+' voted in your poll 📊'); toast('Vote recorded 📊'); };
Stories.question=function(){ const s=this.list[this.idx]; if(!s) return;
  const a=prompt('Write your answer:'); if(!a) return;
  notify(s.user_id,'@'+me().username+' answered your question: "'+a.slice(0,80)+'"'); toast('Answer sent ❓'); };
/* Chat extras */
Chat.reactMsg=function(id){ const m=DB.messages.find(x=>x.id===id); if(m){m.reaction='❤️';save();this.renderThread();} };
Chat.replyMsg=function(id){ const m=DB.messages.find(x=>x.id===id);
  $('chatInput').value='↩ "'+(m.body||'media').slice(0,40)+'" — '; $('chatInput').focus(); };
Chat.forwardMsg=function(id){ const m=DB.messages.find(x=>x.id===id); if(!m) return;
  const target=prompt('Forward to which username?'); if(!target) return;
  const u=userByUsername(target.replace('@','')); if(!u) return toast('User not found.');
  let c=DB.conversations.find(x=>!x.is_group&&x.member_ids.includes(me().id)&&x.member_ids.includes(u.id));
  if(!c){c={id:uid(),is_group:false,name:'',member_ids:[me().id,u.id]};DB.conversations.push(c);}
  DB.messages.push({id:uid(),conversation_id:c.id,sender_id:me().id,body:m.body||'',media_url:m.media_url||null,media_type:m.media_type||null,view_limit:0,seen_by:[],created_at:Date.now()});
  save(); toast('Forwarded to @'+u.username+' ↪'); };
Chat.playVoice=function(btn,url){ if(this._va&&!this._va.paused){ this._va.pause(); btn.textContent='▶'; return; }
  this._va=new Audio(url); this._va.play(); btn.textContent='⏸';
  this._va.onended=()=>btn.textContent='▶'; };
Chat.deleteMsg=async function(id){ DB.messages=DB.messages.filter(x=>String(x.id)!==String(id)); save(); this.renderThread();
  if(sb) try{ await sb.from('messages').delete().eq('id',id); }catch(e){}
  toast('Message unsent.'); };
Chat.reportMsg=function(id){ (DB.reports=DB.reports||[]).push({id:uid(),message_id:id,by:me().id,reason:'chat report',created_at:Date.now()});
  save(); toast('Report sent to the owner 🚩'); };
Chat.searchMsgs=function(q){ return DB.messages.filter(m=>(m.body||'').toLowerCase().includes(String(q).toLowerCase())); };
Chat.copyMsg=function(id){ const m=DB.messages.find(x=>x.id===id);
  if(m&&navigator.clipboard) navigator.clipboard.writeText(m.body||''); toast('Copied 📋'); };
Chat.editMsg=function(id){ const m=DB.messages.find(x=>x.id===id); if(!m) return;
  const t=prompt('Edit message:',m.body||''); if(t===null) return;
  m.body=t; save(); this.renderThread();
  if(sb) sb.from('messages').update({body:t}).eq('id',id).then(()=>{}); };
Chat.pinMsg=function(id){ const m=DB.messages.find(x=>x.id===id); if(!m) return;
  m.pinned=!m.pinned; save(); this.renderThread(); toast(m.pinned?'Message pinned 📌':'Message unpinned.'); };
Chat.sendEmoji=function(e){ const conv=DB.conversations.find(c=>c.id===this.activeId);
  if(conv) this.deliver(conv,{body:e,view_limit:0}); };
Chat.quick=function(t){ const conv=DB.conversations.find(c=>c.id===this.activeId);
  if(conv) this.deliver(conv,{body:t,view_limit:0}); };
Chat.voiceNote=async function(){ const conv=DB.conversations.find(c=>c.id===this.activeId); if(!conv) return;
  try{ const stream=await navigator.mediaDevices.getUserMedia({audio:true});
    const rec=new MediaRecorder(stream); const chunks=[];
    rec.ondataavailable=e=>chunks.push(e.data);
    rec.onstop=async()=>{ stream.getTracks().forEach(t=>t.stop());
      const blob=new Blob(chunks,{type:'audio/webm'});
      const url=await new Promise(r=>{ const fr=new FileReader(); fr.onload=()=>r(fr.result); fr.readAsDataURL(blob); });
      this.deliver(conv,{body:'🎙 Voice message',media_url:url,media_type:'audio',view_limit:0}); };
    rec.start(); toast('🎙 Recording… sending in 5 seconds.');
    setTimeout(()=>rec.state!=='inactive'&&rec.stop(),5000);
  }catch(e){ toast('Microphone permission denied.'); } };
/* Lyra creative tools — endpoint ho to AI, warna labeled local templates */
Lyra.creative=async function(kind){ this.greet();
  const topic=prompt({ideas:'What topic do you want content ideas for?',script:'What is the reel about?',
    subtitles:'Which language do you want subtitles in?',translation:'What should I translate? Enter the text:'}[kind]||'Enter a topic:');
  if(!topic) return; this.push(topic,true);
  if(CFG.AI_ENDPOINT){ $('lyraInput').value=kind+': '+topic; return this.send(); }
  const local={
    ideas:`💡 "${topic}" par 5 ideas (local template — AI backend setup ke baad personalised ideas milenge):\n1) 3 galtiyan jo sab karte hain\n2) Pehle vs ab transformation\n3) 30-second quick tutorial\n4) Myth vs sach\n5) Apna real experience/result dikhao`,
    script:`🎬 Reel script template — "${topic}":\n0-2s Hook: "Ruko! ${topic} me ye galti mat karna"\n2-15s Problem + step-by-step solution dikhao\n15-25s Result/proof\n25-30s CTA: "Follow karo @a8viiiiix, roz naye videos"`,
    subtitles:`💬 Subtitles: asal auto-captions ke liye speech-to-text backend (Whisper jaisi service) lagega — AI_ENDPOINT setup karo (README). Tab tak caption manually likh kar video title me lagao; generator neeche hai.`,
    translation:`🌐 Translation ke liye AI backend setup zaroori hai (config.js AI_ENDPOINT, README steps). Bina setup ke main galat translation nahi dungi.`};
  this.push(local[kind]||'',false); };
/* Creator dashboard */
const Dashboard={ render(){ const m=me(); if(!m) return;
  const mine=DB.videos.filter(v=>v.user_id===m.id);
  const likes=DB.likes.filter(l=>mine.some(v=>v.id===l.video_id)).length;
  const comments=DB.comments.filter(c=>mine.some(v=>v.id===c.video_id)).length;
  const saves=DB.saves.filter(x=>mine.some(v=>v.id===x.video_id)).length;
  $('dashboardBox').innerHTML=`<div class="stats">
    <div><b>${mine.length}</b><span>Posts</span></div>
    <div><b>${followerIds(m.id).length}</b><span>Followers</span></div>
    <div><b>${likes}</b><span>Likes</span></div>
    <div><b>${comments}</b><span>Comments</span></div>
    <div><b>${saves}</b><span>Saves</span></div></div>`;
  const c=$('dashChart'); if(!c) return; const ctx=c.getContext('2d');
  const data=[mine.length,followerIds(m.id).length,likes,comments,saves];
  const labels=['Posts','Followers','Likes','Comments','Saves'];
  const max=Math.max(...data,1); ctx.clearRect(0,0,c.width,c.height);
  data.forEach((v,i)=>{ const h=(v/max)*170, x=40+i*95;
    const g=ctx.createLinearGradient(0,200-h,0,200); g.addColorStop(0,'#22d3ee'); g.addColorStop(1,'#8b5cf6');
    ctx.fillStyle=g; ctx.fillRect(x,200-h,56,h);
    ctx.fillStyle='#a7a3b8'; ctx.font='13px sans-serif'; ctx.textAlign='center';
    ctx.fillText(labels[i],x+28,222); ctx.fillText(String(v),x+28,190-h); }); } };
/* External-dependency features — UI entry + saaf dependency, fake working claim nahi */
const More={ render(){ $('moreBox').innerHTML=[
  ['🎙️ Live','Live streaming needs a streaming service (Mux / Cloudflare Stream / LiveKit). Setup steps are in the README. Without it, live cannot start — we will not show a fake live.'],
  ['📞 Voice / Video Calling','LiveKit Cloud is connected (free Build plan: 5,000 participant-min/month, hard cap — no surprise bill). Open a chat and tap 📞/🎥. Account + token setup is in the README; without setup the call button shows a clear message, never a fake call.'],
  ['👥 Communities / Broadcast / Notes','The data schema for communities, broadcast channels, polls and notes is ready (supabase/schema.sql). They will work fully after Supabase setup; local preview only has the entry.'],
  ['🔐 Facebook Login','Facebook login needs a Meta app + Facebook provider setup in Supabase (exact steps in README). Google + username/password are already ready.']
 ].map(([t,d])=>`<div class="upload-card dep-card"><h3>${t}</h3><p class="muted">${d}</p>
   <button class="btn btn-ghost btn-small" onclick="toast('This feature works after external setup — exact steps are in the README.')">How to set up?</button></div>`).join('')
  + `<div class="upload-card"><h3>🎵 Music Hub</h3>
     <p class="muted">Jamendo, Openverse, Internet Archive, Pixabay and Free Music Archive — only licensed/CC songs, with license and credit.</p>
     <button class="btn btn-gold btn-small" onclick="App.go('music')">Open Music Hub</button></div>`; } };

/* ================= MUSIC HUB =================
   Sirf licensed / Creative Commons sources. Copyright wala gaana embed nahi hota.
   - Jamendo: free API (non-commercial), client_id config.js me; sirf CC BY / CC BY-SA tracks.
   - Openverse: bina key chalega (limit ke saath); sirf CC0/PDM/CC BY/CC BY-SA.
   - Internet Archive: free API; sirf CC0/CC BY/CC BY-SA licenseurl wale items.
   - Pixabay / Free Music Archive: audio API nahi hai — owner track download karke
     apne storage par host kare aur config.js list me add kare.
   NC (non-commercial) aur ND (no-derivatives) tracks har source par filter hote hain. */
const Music = {
  source:'all', tracks:[], loading:false, query:'',
  sources:[['all','For you'],['jamendo','Trending'],['saved','Saved'],['archive','Original audio']],
  chips:['happy','travel','lofi','workout','romantic','motivational','party','calm'],
  licenseOk(url){ const u=String(url||'').toLowerCase();
    return /creativecommons\.org\/(licenses\/(by|by-sa)\/|publicdomain\/)/.test(u); },
  licenseName(url){ const u=String(url||'').toLowerCase();
    if(u.includes('publicdomain/zero')) return 'CC0';
    if(u.includes('publicdomain/mark')) return 'Public Domain';
    const m=u.match(/licenses\/(by-sa|by)\/([\d.]+)/);
    return m ? ('CC '+m[1].toUpperCase()+' '+m[2]) : 'CC'; },
  credit(t){ return `🎵 "${t.title}" by ${t.artist} (${t.license}) — ${t.source_url}`; },
  async fetchJSON(url){ const r=await fetch(url);
    if(!r.ok) throw new Error('HTTP '+r.status); return r.json(); },
  async fromJamendo(q){
    const id=(CFG.JAMENDO_CLIENT_ID||'').trim();
    if(!id) return {setup:'Jamendo setup pending: create a free account + app at devportal.jamendo.com and put the client_id in config.js as JAMENDO_CLIENT_ID.'};
    const p=new URLSearchParams({client_id:id,format:'json',limit:'100',audioformat:'mp32',
      imagesize:'200',order:q?'relevance':'popularity_month'});
    if(q) p.set('search',q);
    const d=await this.fetchJSON('https://api.jamendo.com/v3.0/tracks/?'+p);
    if(d.headers && d.headers.status==='failed') throw new Error(d.headers.error_message||'Jamendo error');
    return {tracks:(d.results||[]).filter(t=>this.licenseOk(t.license_ccurl)).map(t=>({
      id:'jamendo:'+t.id, source:'Jamendo', title:t.name||'Untitled', artist:t.artist_name||'Unknown',
      audio_url:t.audio, image:t.image||'', duration:t.duration||0,
      license:this.licenseName(t.license_ccurl), license_url:t.license_ccurl,
      source_url:t.shareurl||('https://www.jamendo.com/track/'+t.id)}))}; },
  async fromOpenverse(q){
    const p=new URLSearchParams({license_type:'commercial',category:'music',page_size:'20'});
    p.set('q',q||'music');
    const headers={}; const cid=(CFG.OPENVERSE_CLIENT_ID||'').trim();
    if(cid) headers['Authorization']='Bearer '+cid;
    const r=await fetch('https://api.openverse.org/v1/audio/?'+p,{headers});
    if(r.status===429) throw new Error('Openverse free limit reached (200/day without a key). Try tomorrow or register a client.');
    if(!r.ok) throw new Error('Openverse HTTP '+r.status);
    const d=await r.json();
    return {tracks:(d.results||[])
      .filter(t=>['cc0','pdm','by','by-sa'].includes(String(t.license||'').toLowerCase()) && t.url)
      .map(t=>({id:'openverse:'+t.id, source:'Openverse', title:t.title||'Untitled',
        artist:t.creator||'Unknown', audio_url:t.url, image:'',
        duration:t.duration?Math.round(t.duration/1000):0,
        license:('CC '+String(t.license).toUpperCase()+' '+(t.license_version||'')).trim(),
        license_url:t.license_url||'', source_url:t.foreign_landing_url||'',
        attribution:t.attribution||''}))}; },
  async fromArchive(q){
    const words=String(q||'music').replace(/[+\-!(){}[\]^"~*?:\\\/]/g,' ').trim()||'music';
    const query=`(${words}) AND mediatype:audio AND licenseurl:*creativecommons*`;
    const p=new URLSearchParams({q:query,rows:'8',output:'json'});
    ['identifier','title','creator','licenseurl'].forEach(f=>p.append('fl[]',f));
    const d=await this.fetchJSON('https://archive.org/advancedsearch.php?'+p);
    const docs=((d.response||{}).docs||[]).filter(x=>this.licenseOk(x.licenseurl));
    const out=[];
    for(const doc of docs.slice(0,6)){
      try{ const meta=await this.fetchJSON('https://archive.org/metadata/'+encodeURIComponent(doc.identifier));
        const files=(meta.files||[]).filter(f=>/\.mp3$/i.test(f.name||'') && !f.private);
        if(!files.length) continue;
        const f=files[0];
        out.push({id:'archive:'+doc.identifier+'/'+f.name, source:'Internet Archive',
          title:f.title||doc.title||f.name, artist:Array.isArray(doc.creator)?doc.creator[0]:(doc.creator||'Unknown'),
          audio_url:'https://archive.org/download/'+encodeURIComponent(doc.identifier)+'/'+encodeURIComponent(f.name),
          image:'', duration:0, license:this.licenseName(doc.licenseurl), license_url:doc.licenseurl,
          source_url:'https://archive.org/details/'+doc.identifier});
      }catch(e){/* ek item fail ho to baki chalein */}
    }
    return {tracks:out}; },
  fromManual(list,sourceName,setupMsg,q){
    const items=Array.isArray(list)?list:[];
    if(!items.length) return {setup:setupMsg};
    const needle=String(q||'').toLowerCase();
    return {tracks:items
      .filter(t=>t && t.url && (!needle || (t.title+' '+t.artist).toLowerCase().includes(needle)))
      .map((t,i)=>({id:sourceName.toLowerCase()+':'+i+':'+t.title, source:sourceName,
        title:t.title||'Untitled', artist:t.artist||'Unknown', audio_url:t.url, image:t.image||'',
        duration:t.duration||0, license:t.license||'Licensed', license_url:t.license_url||'',
        source_url:t.source_url||''}))}; },
  async load(){
    if(this.loading) return; this.loading=true;
    const status=$('musicStatus'), list=$('musicList');
    status.textContent=''; list.innerHTML='<div class="skeleton"></div>';
    const q=this.query;
    const jobs={
      jamendo:()=>this.fromJamendo(q), openverse:()=>this.fromOpenverse(q),
      archive:()=>this.fromArchive(q),
      pixabay:()=>Promise.resolve(this.fromManual(CFG.PIXABAY_TRACKS,'Pixabay',
        'Pixabay has no audio API. Download a track from pixabay.com/music, host it on your storage, then add it to PIXABAY_TRACKS in config.js.',q)),
      fma:()=>Promise.resolve(this.fromManual(CFG.FMA_TRACKS,'Free Music Archive',
        'Free Music Archive has no API. Download a CC BY/CC0 track, host it on your storage, then add it to FMA_TRACKS in config.js with credit.',q))
    };
    const wanted=this.source==='all' ? ['jamendo'] : [this.source];
    let tracks=[], anyFail=false;
    if(this.source==='saved'){
      tracks=DB.savedAudio.filter(s=>!me()||s.user_id===me().id).map(s=>s.track);
    } else {
      const results=await Promise.allSettled(wanted.map(k=>jobs[k]()));
      results.forEach(r=>{ // setup/dev warnings user ko kabhi mat dikhao —
        // source fail ho to bas chup-chaap baaki sources ke gaane dikhao.
        if(r.status==='fulfilled') tracks=tracks.concat(r.value.tracks||[]);
        else anyFail=true; });
    }
    // duplicate hatao + HTML entity saaf karo ("Paul &amp; Manuel" -> "Paul & Manuel")
    const seen=new Set(); this.tracks=tracks.filter(t=>t.audio_url && !seen.has(t.id) && seen.add(t.id));
    this.tracks.forEach(t=>{ t.title=decodeEntities(t.title); t.artist=decodeEntities(t.artist); });
    this.loading=false;
    status.textContent=(!this.tracks.length && anyFail && this.source!=='saved')
      ? 'Songs could not load right now — check your connection and try again in a bit.' : '';
    this.renderList();
  },
  render(){
    $('musicSourceTabs').innerHTML=this.sources.map(([k,label])=>
      `<button class="tab ${this.source===k?'active':''}" onclick="Music.setSource('${k}')">${label}</button>`).join('');
    $('musicChips').innerHTML=this.chips.map(c=>
      `<button class="action-btn" onclick="Music.chip('${c}')">${c}</button>`).join('');
    if(!this.tracks.length && !this.loading) this.load(); else this.renderList();
  },
  setSource(k){ this.source=k; this.tracks=[]; this.render(); this.load(); },
  chip(c){ $('musicSearch').value=c; this.query=c; this.load(); },
  search(){ this.query=$('musicSearch').value.trim(); this.load(); },
  fmtDur(s){ if(!s) return ''; const m=Math.floor(s/60), r=Math.floor(s%60);
    return m+':'+String(r).padStart(2,'0'); },
  isSaved(t){ return DB.savedAudio.some(s=>s.track.id===t.id && (!me()||s.user_id===me().id)); },
  renderList(){
    const el=$('musicList'); if(!el) return;
    if(!this.tracks.length){
      el.innerHTML=`<div class="empty">🎵 ${this.source==='saved'
        ? 'No saved audio yet. Tap Save on a song.'
        : 'No licensed song found for this search. Try another word or source.'}</div>`;
      return; }
    el.innerHTML=this.tracks.map((t,i)=>`<div class="song-row" onclick="Music.preview(${i})">
      ${t.image?`<img class="song-thumb" src="${esc(t.image)}" alt="" loading="lazy">`:'<div class="song-thumb song-note">🎵</div>'}
      <div class="grow"><strong>${esc(t.title)}</strong>
        <p>${esc(t.artist)}${t.duration?' • '+this.fmtDur(t.duration):''}</p>
</div>
      <button class="song-save" onclick="event.stopPropagation();Music.toggleSave(${i})" aria-label="Save">${this.isSaved(t)?'🔖':'♡'}</button>
      </div>`).join('');
  },
  nowPlaying:-1,
  preview(i){ const t=this.tracks[i]; if(!t) return; this.nowPlaying=i;
    const p=$('musicPlayer'); p.src=t.audio_url; p.classList.remove('hidden');
    p.onended=()=>this.next();
    p.play().catch(()=>toast('Preview could not play — network or format problem.'));
    const mp=$('miniPlayer'); if(mp){ mp.classList.remove('hidden');
      $('miniTitle').textContent='🎵 '+t.title+' — '+t.artist; $('miniPlay').textContent='⏸'; }
    toast('▶ '+t.title+' — '+t.artist); },
  togglePlay(){ const p=$('musicPlayer'); if(!p||!p.src) return;
    if(p.paused){ p.play(); $('miniPlay').textContent='⏸'; }
    else { p.pause(); $('miniPlay').textContent='▶'; } },
  next(){ if(this.tracks.length) this.preview((this.nowPlaying+1)%this.tracks.length); },
  prev(){ if(this.tracks.length) this.preview((this.nowPlaying-1+this.tracks.length)%this.tracks.length); },
  shuffle(){ if(this.tracks.length) this.preview(Math.floor(Math.random()*this.tracks.length)); },
  toggleSave(i){ const t=this.tracks[i]; if(!t||!me()) return toast('Log in first.');
    const idx=DB.savedAudio.findIndex(s=>s.track.id===t.id && s.user_id===me().id);
    if(idx>=0){ DB.savedAudio.splice(idx,1); toast('Removed from saved.'); }
    else { DB.savedAudio.unshift({user_id:me().id,track:t,saved_at:Date.now()}); toast('Audio saved 🔖'); }
    save(); if(this.source==='saved') this.load(); else this.renderList(); },
  useInReel(i){ const t=this.tracks[i]; if(!t) return;
    DB.selectedAudio={...t, credit:this.credit(t)}; save();
    toast('🎵 Selected for your reel: '+t.title+' — credit will go in the caption.');
    App.go('videos'); },
  useInStory(i){ const t=this.tracks[i]; if(!t) return;
    DB.storyAudio={...t, credit:this.credit(t)}; save();
    const p=$('musicPlayer'); if(p) p.pause();
    if(Stories.pending){ App.go('home'); Stories.renderComposer();
      toast('🎵 Song added to your story — now tap "Your story".'); }
    else { App.go('home');
      toast('🎵 Song selected: '+t.title+' — now choose a photo/video for your story.');
      document.getElementById('storyFile').click(); } },
  clearSelected(){ DB.selectedAudio=null; save(); this.renderSelected(); },
  renderSelected(){ const box=$('selectedAudioBox'); if(!box) return;
    const t=DB.selectedAudio;
    box.innerHTML=t?`<div class="upload-card"><strong>🎵 Reel audio:</strong> ${esc(t.title)} — ${esc(t.artist)}
      <p class="muted small">${esc(t.license)} • Keep this credit in your caption: ${esc(t.credit||this.credit(t))}</p>
      <button class="btn btn-small btn-ghost" onclick="Music.clearSelected()">Remove</button></div>`:''; }
};

/* ================= CALLING (LiveKit Cloud) =================
   Asal WebRTC call LiveKit room se hoti hai. Token Supabase Edge Function
   deta hai (secret server par hi rehta hai). Incoming ringing Supabase
   Realtime broadcast se aati hai. Config na ho to setup message — fake
   call kabhi nahi dikhta. */
const Calls = {
  room:null, kind:'video', convId:null, peerLabel:'', startedAt:0, timer:null,
  muted:false, camOn:true, incoming:null, signalChannel:null, ringTimeout:null,
  configured(){ return !!((CFG.LIVEKIT_URL||'').trim() && (CFG.LIVEKIT_TOKEN_ENDPOINT||'').trim()
    && window.LivekitClient); },
  setupMsg(){ return 'Calling setup is pending: create a free LiveKit Cloud project, '
    + 'deploy the Supabase Edge Function (livekit-token), then add '
    + 'LIVEKIT_URL + LIVEKIT_TOKEN_ENDPOINT in config.js. Exact steps are in the README.'; },
  roomName(convId){ return 'vyro-' + String(convId).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,48); },
  fmtDur(sec){ sec=Math.max(0,Math.round(sec||0));
    return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0'); },
  logHistory(entry){ DB.callHistory.unshift({id:uid(), at:Date.now(), ...entry});
    DB.callHistory=DB.callHistory.slice(0,100); save(); this.renderHistory(); },
  renderHistory(){ const el=$('callHistory'); if(!el) return;
    const mine=DB.callHistory.filter(h=>!me()||h.user_id===me().id);
    el.innerHTML=mine.length?mine.slice(0,20).map(h=>`<div class="user-row">
      <div class="avatar">${h.kind==='video'?'🎥':'📞'}</div>
      <div class="grow"><strong>${esc(h.peer||'Call')}</strong>
      <p class="muted small">${h.direction==='incoming'?'Incoming':h.direction==='missed'?'Missed':'Outgoing'}
      • ${h.kind==='video'?'Video':'Audio'} • ${esc(h.status||'')}
      ${h.duration_sec?'• '+this.fmtDur(h.duration_sec):''}
      • ${new Date(h.at).toLocaleString('en-IN')}</p></div></div>`).join('')
      :`<div class="empty">📞 No calls yet. Open a chat and tap 📞 or 🎥.</div>`; },
  /* ---- Signaling (incoming ringing) ---- */
  initSignaling(){ if(!sb||!me()||this.signalChannel) return;
    try{ const ch=sb.channel('vyro-call-'+me().username.toLowerCase());
      ch.on('broadcast',{event:'call'},({payload})=>this.onSignal(payload));
      ch.subscribe(); this.signalChannel=ch;
    }catch(e){ console.warn('Call signaling init fail',e); } },
  async sendSignal(toUsername,payload){ if(!sb||!toUsername) return;
    try{ const ch=sb.channel('vyro-call-'+String(toUsername).toLowerCase());
      await new Promise(res=>{ ch.subscribe(s=>{ if(s==='SUBSCRIBED') res(); });
        setTimeout(res,2500); });
      await ch.send({type:'broadcast',event:'call',payload});
      sb.removeChannel(ch);
    }catch(e){ console.warn('Call signal fail',e); } },
  onSignal(p){ if(!p||!me()) return;
    if(p.type==='invite' && p.to===me().username){
      if(this.room){ this.sendSignal(p.fromUsername,{type:'busy',to:p.fromUsername}); return; }
      this.incoming=p;
      $('incomingTitle').textContent='@'+p.fromUsername;
      $('incomingSub').textContent='Incoming '+(p.kind==='video'?'🎥 video':'📞 audio')+' call…';
      $('incomingAvatar').textContent=(p.fromUsername||'?')[0].toUpperCase();
      $('incomingCall').classList.remove('hidden');
      try{ this._ring=new Audio('https://cdn.pixabay.com/audio/2022/03/10/audio_2c8a73497c.mp3');
        this._ring.loop=true; this._ring.play().catch(()=>{}); }catch(e){}
      clearTimeout(this.ringTimeout);
      this.ringTimeout=setTimeout(()=>{ if(this.incoming===p){
        this.logHistory({user_id:me().id,peer:'@'+p.fromUsername,kind:p.kind,
          direction:'missed',status:'Missed',duration_sec:0});
        this.incoming=null; $('incomingCall').classList.add('hidden'); } },45000);
    }
    if(p.type==='cancel' && this.incoming && p.fromUsername===this.incoming.fromUsername){
      clearTimeout(this.ringTimeout);
      this.logHistory({user_id:me().id,peer:'@'+p.fromUsername,kind:this.incoming.kind,
        direction:'missed',status:'Missed',duration_sec:0});
      this.incoming=null; $('incomingCall').classList.add('hidden');
      toast('Call cancelled.'); }
    if((p.type==='decline'||p.type==='busy') && this.room && !this.startedAt){
      toast(p.type==='busy'?'The other user is on another call.':'Call declined.');
      this.end(p.type==='busy'?'Busy':'Declined'); }
  },
  /* ---- Call start / accept / decline ---- */
  async start(kind){ if(!me()) return toast('Log in first.');
    const conv=DB.conversations.find(c=>c.id===Chat.activeId);
    if(!conv) return toast('Open a chat first, then call.');
    if(!this.configured()){ toast(this.setupMsg()); return; }
    if(this.room) return toast('A call is already in progress.');
    this.kind=kind; this.convId=conv.id; this.peerLabel=Chat.convTitle(conv);
    // Dusre ko ringing bhejo (group me sab members ko)
    const others=conv.member_ids.filter(id=>id!==me().id)
      .map(id=>userById(id)).filter(Boolean);
    others.forEach(u=>this.sendSignal(u.username,{type:'invite',to:u.username,
      fromUsername:me().username,kind,convId:conv.id,
      room:this.roomName(conv.id),group:!!conv.is_group}));
    await this.join(this.roomName(conv.id),kind,'outgoing'); },
  async acceptIncoming(){ const p=this.incoming; if(!p) return;
    clearTimeout(this.ringTimeout); this.incoming=null;
    $('incomingCall').classList.add('hidden');
    if(!this.configured()){ toast(this.setupMsg()); return; }
    this.kind=p.kind; this.convId=p.convId; this.peerLabel='@'+p.fromUsername;
    await this.join(p.room,p.kind,'incoming'); },
  declineIncoming(){ const p=this.incoming; if(!p) return;
    clearTimeout(this.ringTimeout); this.incoming=null;
    $('incomingCall').classList.add('hidden');
    this.sendSignal(p.fromUsername,{type:'decline',to:p.fromUsername,fromUsername:me().username});
    this.logHistory({user_id:me().id,peer:'@'+p.fromUsername,kind:p.kind,
      direction:'incoming',status:'Declined',duration_sec:0});
    toast('Call declined.'); },
  async fetchToken(room){ const headers={'Content-Type':'application/json'};
    if(CFG.SUPABASE_ANON_KEY) headers['apikey']=CFG.SUPABASE_ANON_KEY;
    try{ if(sb){ const {data}=await sb.auth.getSession();
      if(data.session) headers['Authorization']='Bearer '+data.session.access_token; } }catch(e){}
    const r=await fetch(CFG.LIVEKIT_TOKEN_ENDPOINT,{method:'POST',headers,
      body:JSON.stringify({room,identity:me().username,name:me().name||me().username})});
    if(!r.ok) throw new Error('Token server HTTP '+r.status);
    const d=await r.json(); if(!d.token) throw new Error('Token not received');
    return d.token; },
  async join(roomName,kind,direction){
    const LK=window.LivekitClient;
    this.direction=direction; this.startedAt=0; this.muted=false; this.camOn=(kind==='video');
    $('callTitle').textContent=(kind==='video'?'🎥 ':'📞 ')+this.peerLabel;
    $('callStatus').textContent='Connecting…';
    $('remoteGrid').innerHTML=''; $('localPreview').innerHTML='';
    $('callWait').classList.remove('hidden');
    $('callScreen').classList.remove('hidden'); this.syncButtons();
    try{
      const token=await this.fetchToken(roomName);
      const room=new LK.Room({adaptiveStream:true,dynacast:true});
      this.room=room;
      room.on(LK.RoomEvent.TrackSubscribed,(track,pub,participant)=>{
        const el=track.attach();
        el.dataset.participant=participant.identity;
        if(track.kind==='video'){ el.className='remote-video'; $('remoteGrid').appendChild(el); }
        else { el.className='remote-audio'; $('remoteGrid').appendChild(el); }
        $('callWait').classList.add('hidden'); this.markConnected(); this.updateStatus(); });
      room.on(LK.RoomEvent.TrackUnsubscribed,(track)=>{ track.detach().forEach(el=>el.remove()); });
      room.on(LK.RoomEvent.ParticipantConnected,()=>{ this.markConnected(); this.updateStatus(); });
      room.on(LK.RoomEvent.ParticipantDisconnected,(participant)=>{
        document.querySelectorAll('[data-participant="'+CSS.escape(participant.identity)+'"]')
          .forEach(el=>el.remove()); this.updateStatus(); });
      room.on(LK.RoomEvent.Disconnected,()=>{ if(this.room) this.finish('ended'); });
      await room.connect(CFG.LIVEKIT_URL,token);
      await room.localParticipant.setMicrophoneEnabled(true);
      if(kind==='video'){
        const pub=await room.localParticipant.setCameraEnabled(true);
        if(pub&&pub.track){ const el=pub.track.attach(); el.muted=true;
          el.className='local-video'; $('localPreview').appendChild(el); } }
      this.updateStatus();
      // 45 sec me koi na aaye to outgoing call band + history
      if(direction==='outgoing') setTimeout(()=>{
        if(this.room===room && !this.startedAt){ toast('No one joined — call ended.');
          this.end('No answer'); } },45000);
    }catch(e){ console.error(e);
      toast('Call could not connect: '+e.message+' (check LiveKit/token setup)');
      this.finish('Failed'); } },
  markConnected(){ if(!this.startedAt){ this.startedAt=Date.now();
      this.timer=setInterval(()=>this.updateStatus(),1000); } },
  updateStatus(){ if(!this.room) return;
    const n=this.room.numParticipants||(1+this.room.remoteParticipants.size);
    $('callStatus').textContent=this.startedAt
      ? this.fmtDur((Date.now()-this.startedAt)/1000)+' • '+n+' people on the call'
      : 'Ringing… waiting for them to join'; },
  syncButtons(){ $('muteBtn').textContent=this.muted?'🔇':'🎙️';
    $('muteBtn').classList.toggle('off',this.muted);
    $('camBtn').textContent=this.camOn?'🎥':'🚫';
    $('camBtn').classList.toggle('off',!this.camOn); },
  async toggleMute(){ if(!this.room) return;
    try{ this.muted=!this.muted;
      await this.room.localParticipant.setMicrophoneEnabled(!this.muted);
      this.syncButtons(); toast(this.muted?'Muted 🔇':'Mic on 🎙️');
    }catch(e){ toast('Could not change mic: '+e.message); } },
  async toggleCamera(){ if(!this.room) return;
    try{ this.camOn=!this.camOn;
      const pub=await this.room.localParticipant.setCameraEnabled(this.camOn);
      $('localPreview').innerHTML='';
      if(this.camOn&&pub&&pub.track){ const el=pub.track.attach(); el.muted=true;
        el.className='local-video'; $('localPreview').appendChild(el); }
      this.syncButtons(); toast(this.camOn?'Camera on 🎥':'Camera off');
    }catch(e){ toast('Could not change camera: '+e.message); } },
  end(status){ // caller cancel kare to dusre ki ringing bhi band ho
    if(this.direction==='outgoing' && !this.startedAt && this.convId){
      const conv=DB.conversations.find(c=>c.id===this.convId);
      if(conv) conv.member_ids.filter(id=>id!==me().id).map(id=>userById(id)).filter(Boolean)
        .forEach(u=>this.sendSignal(u.username,{type:'cancel',to:u.username,fromUsername:me().username})); }
    this.finish(status||'ended'); },
  finish(status){ const wasRoom=this.room; this.room=null;
    clearInterval(this.timer); this.timer=null;
    if(wasRoom){ try{ wasRoom.disconnect(); }catch(e){} }
    $('callScreen').classList.add('hidden');
    $('remoteGrid').innerHTML=''; $('localPreview').innerHTML='';
    if(me()&&this.peerLabel) this.logHistory({user_id:me().id,peer:this.peerLabel,
      kind:this.kind,direction:this.direction||'outgoing',
      status:status==='ended'?'Completed':status,
      duration_sec:this.startedAt?(Date.now()-this.startedAt)/1000:0});
    this.startedAt=0; this.peerLabel=''; this.convId=null; }
};
window.Calls=Calls;

/* ================= INIT ================= */
(function init(){
  try{
    if(!sb) $('setupBanner').classList.remove('hidden');
    $('storyFile').addEventListener('change',e=>{ if(e.target.files[0]) Stories.add(e.target.files[0]); e.target.value=''; });
    $('chatMedia').addEventListener('change',async e=>{ const f=e.target.files[0]; e.target.value='';
      if(!f) return; const err=validateFile(f,'media'); if(err) return toast(err);
      if(f.type.startsWith('image/')) Editor.open(f); // pic pehle edit, phir bhejo
      else Chat.sendMedia(f, await fileToDataURL(f)); });
    // Session check tak splash rehta hai, login form flash nahi hota.
    const showAuth=()=>{ const sp=$('splash'); if(sp) sp.classList.add('hide');
      $('authView').classList.remove('hidden'); };
    // Profile deep-link: #@username
    const hash=decodeURIComponent(location.hash||'');
    if(hash.startsWith('#@') && me()){ const u=userByUsername(hash.slice(2));
      if(u){ App.enter(); Profile.open(u.id); return; } }
    if(sb){ sb.auth.getSession().then(async ({data})=>{
        if(data.session){ await App.loadSupabaseProfile(data.session.user); App.enter(); }
        else showAuth(); }).catch(()=>showAuth()); }
    else if(me()) App.enter();
    else showAuth();
  }catch(e){ console.error(e);
    const sp=$('splash'); if(sp) sp.classList.add('hide');
    if($('appView').classList.contains('hidden')) $('authView').classList.remove('hidden');
    toast('App failed to load: '+e.message); }
})();
history.pushState({vyro:1},'');
window.addEventListener('popstate',()=>{ history.pushState({vyro:1},'');
  if(typeof Nav!=='undefined') Nav.go('home'); });
setInterval(async()=>{ try{ if(sb&&me()) await sb.from('profiles').update({last_seen:new Date().toISOString()}).eq('id',me().id); }catch(e){} },30000);
Stories.archive=function(){ const mine=DB.stories.filter(s=>s.user_id===me().id); toast(mine.length?mine.length+' archived stories':'No archived stories'); };

Chat.showRequests=function(){ const el=document.getElementById('chatRequests'); if(el){el.style.display='block';el.scrollIntoView();} ; };
Music.open=function(){ App.go('music'); };
Chat.showRequests=function(){ let d=document.getElementById('reqPage'); if(!d){d=document.createElement('div');d.id='reqPage';d.style.cssText='position:fixed;inset:0;background:#000;color:#fff;z-index:99;padding:20px';document.body.appendChild(d);} d.innerHTML='<button onclick="document.getElementById(\'reqPage\').remove()">←</button><h2>Message requests</h2><p>Spam</p><p>Requests older than 30 days aren\'t shown. See all</p>'; };

Chat._reqAge=function(t){ if(!t) return ''; const d=Date.now()-new Date(t).getTime(); const days=Math.floor(d/864e5); if(days>=1) return ' · '+days+'d'; const h=Math.floor(d/36e5); return h>=1?' · '+h+'h':' · now'; };
Chat.showRequests=function(){
  let d=document.getElementById('reqPage'); if(d) d.remove();
  d=document.createElement('div'); d.id='reqPage'; document.body.appendChild(d);
  const reqs=(DB.requests||[]).filter(r=>me()&&String(r.to_id)===String(me().id)&&r.status==='pending');
  const fresh=reqs.filter(r=>!r.created_at||Date.now()-new Date(r.created_at).getTime()<30*864e5);
  const old=reqs.filter(r=>r.created_at&&Date.now()-new Date(r.created_at).getTime()>=30*864e5);
  const row=r=>{ const u=userById(r.from_id); if(!u) return '';
    return `<button class="req-row" onclick="Chat.openRequest('${r.id}')">${avatarHTML(u)}
      <span class="grow"><strong>${esc(u.name||u.username)}</strong>
      <span>Sent a message${Chat._reqAge(r.created_at)}</span></span></button>`; };
  d.innerHTML=`<div class="req-top"><button onclick="document.getElementById('reqPage').remove()">←</button>
    <h2>Message requests</h2></div>
    <p class="req-note">Open a request to see more info about who's messaging you. They won't know you've seen it until you accept. <b>Decide who can message you</b></p>
    ${fresh.map(row).join('')}
    <button class="req-row req-spam" onclick="Chat.showSpam()"><span class="avatar">⛔</span>
      <span class="grow"><strong>Spam</strong></span><span>›</span></button>
    <p class="req-old">Requests older than 30 days aren't shown. <b onclick="Chat.showOldRequests()" style="cursor:pointer">See all</b></p>
    ${old.length?`<div id="reqOld" style="display:none">${old.map(row).join('')}</div>`:''}
    <button class="req-deleteall" onclick="Chat.deleteAllRequests()">Delete all</button>`;
};
Chat.showOldRequests=function(){ const el=document.getElementById('reqOld'); if(el) el.style.display='block'; };
Chat.reqEdit=function(){ toast('Edit: tap a request to Block, Delete or Accept it.'); };
Chat.showSpam=function(){ toast('Spam requests will appear here.'); };
Chat.deleteAllRequests=function(){ if(!confirm('Delete all message requests?')) return;
  (DB.requests||[]).forEach(r=>{ if(me()&&String(r.to_id)===String(me().id)&&r.status==='pending') r.status='declined'; });
  save(); Chat.showRequests(); if(Chat.renderList) Chat.renderList(); };
Chat.openRequest=function(id){ const r=(DB.requests||[]).find(x=>String(x.id)===String(id)); if(!r) return;
  const u=userById(r.from_id); if(!u) return;
  const followers=(DB.follows||[]).filter(f=>String(f.following_id)===String(u.id)).length;
  const posts=(DB.videos||[]).filter(v=>String(v.user_id)===String(u.id)).length;
  const active=u.last_seen?(Date.now()-new Date(u.last_seen).getTime()<5*6e4?'Active now':'Active '+Chat._reqAge(u.last_seen).replace(' · ','')+' ago'):'';
  let d=document.getElementById('reqPage'); if(!d){ Chat.showRequests(); d=document.getElementById('reqPage'); }
  d.innerHTML=`<div class="req-top"><button onclick="Chat.showRequests()">←</button>
    <h2>${esc(u.username)}</h2></div>
    ${active?`<p class="req-note">${esc(active)}</p>`:''}
    <div class="req-detail-head">${avatarHTML(u)}<h3>${esc(u.name||u.username)}</h3>
    <p class="muted">${esc(u.username)} · Viloa</p>
    <p class="muted"><b style="color:#fff">${followers}</b> followers · <b style="color:#fff">${posts}</b> posts</p>
    <p class="muted">You don't follow each other on Viloa</p></div>
    <div class="req-actions">
      <button onclick="document.getElementById('reqPage').remove();Profile.render('${u.id}');App.go('profile')">View profile</button>
      <button onclick="Follow.toggle('${u.id}');this.textContent='Following'">Follow</button></div>
    ${r.preview?`<div class="req-msg">${esc(r.preview)}</div>`:''}
    <p class="req-note" style="text-align:center">Accept message request from ${esc(u.name||u.username)}?</p>
    <div class="req-actions">
      <button class="req-block" onclick="Chat.blockRequest('${r.id}')">Block</button>
      <button onclick="Chat.declineRequest('${r.id}');Chat.showRequests()">Delete</button>
      <button class="req-accept" onclick="Chat.acceptRequest('${r.id}');document.getElementById('reqPage').remove()">Accept</button></div>`;
};
Chat.blockRequest=function(id){ const r=(DB.requests||[]).find(x=>String(x.id)===String(id)); if(!r) return;
  DB.blocks=DB.blocks||[]; if(!DB.blocks.some(b=>String(b.blocked_id)===String(r.from_id)))
    DB.blocks.push({blocker_id:me().id,blocked_id:r.from_id,created_at:Date.now()});
  r.status='declined'; save();
  if(sb) sb.from('blocks').insert({blocker_id:me().id,blocked_id:r.from_id}).then(()=>{},()=>{});
  toast('Blocked.'); Chat.showRequests(); if(Chat.renderList) Chat.renderList(); };
Chat.showSpam=function(){
  let d=document.getElementById('reqPage'); if(!d){Chat.showRequests();d=document.getElementById('reqPage');}
  const spam=(DB.requests||[]).filter(r=>me()&&String(r.to_id)===String(me().id)&&r.status==='spam');
  const row=r=>{const u=userById(r.from_id); if(!u)return '';
    return `<button class="req-row" onclick="Chat.openRequest('${r.id}')">${avatarHTML(u)}
    <span class="grow"><strong>${esc(u.username)}</strong><span>New message${Chat._reqAge(r.created_at)}</span></span></button>`;};
  d.innerHTML=`<div class="req-top"><button onclick="Chat.showRequests()">←</button><h2>Spam</h2>
    </div>
    <p class="req-note" style="text-align:left;padding:8px 16px 16px;color:#a8a8a8">Requests containing messages that may be offensive or unwanted are moved to this folder.</p>
    ${spam.map(row).join('')}
    <p class="req-old">Spam requests older than 30 days aren't shown. <b>See all</b></p>
    <button class="req-deleteall" onclick="Chat.deleteAllSpam()">Delete all</button>`;
};
Chat.deleteAllSpam=function(){ if(!confirm('Delete all spam requests?'))return;
  (DB.requests||[]).forEach(r=>{if(me()&&String(r.to_id)===String(me().id)&&r.status==='spam')r.status='declined';});
  save(); Chat.showSpam(); };
// Instagram official embeds (owner wahi rehta hai)
window.INSTA_EMBEDS=[];
(function(){ const orig=Reels.render.bind(Reels);
  Reels.render=function(keep){ orig(keep); const el=document.getElementById('reelsList'); if(!el) return;
    if(el.querySelector('.insta-embed')) return;
    const html=window.INSTA_EMBEDS.map(c=>`<div class="reel insta-embed"><iframe src="https://www.instagram.com/reel/${c}/embed/" style="width:100%;height:100%;border:0" loading="lazy" allowfullscreen></iframe></div>`).join('');
    if(el.querySelector('.empty')) el.innerHTML=html; else el.insertAdjacentHTML('beforeend',html);
  }; })();
// Share sheet insta style
Actions.share=function(videoId){ const url=location.origin+location.pathname+'#video/'+videoId;
  let el=document.getElementById('shareSheet'); if(el) el.remove();
  el=document.createElement('div'); el.id='shareSheet';
  const users=DB.users.filter(u=>me()&&u.id!==me().id).slice(0,9);
  el.innerHTML=`<div class="sheet"><div class="sheet-handle"></div>
    <input class="sheet-search" placeholder="🔍 Search">
    <div class="sheet-grid">${users.map(u=>`<button onclick="toast('Sent')">${avatarHTML(u)}<small>${esc(u.name||u.username)}</small></button>`).join('')}</div>
    <div class="sheet-row">
      <a href="https://wa.me/?text=${encodeURIComponent(url)}" target="_blank">🟢<small>WhatsApp</small></a>
      <button onclick="App.go('lyra')">✦<small>Lyra AI</small></button>
      <button onclick="toast('Added to story')">＋<small>Add to story</small></button>
      <button onclick="navigator.clipboard.writeText('${url}');toast('Link copied')">🔗<small>Copy link</small></button>
      <button onclick="navigator.share&&navigator.share({url:'${url}'})">↗<small>Share</small></button>
    </div></div>`;
  el.onclick=e=>{ if(e.target===el) el.remove(); };
  document.body.appendChild(el); };
Stories.addText=function(){ const t=prompt('Enter text'); if(t) document.getElementById('storyTextOverlay').textContent=t; };
Stories.filter=function(f){ const m=document.querySelector('#storyComposerMedia img,#storyComposerMedia video'); if(m) m.style.filter=f; };
// Spotify embed (official player)
window.SpotifyEmbed=function(trackId){ return `<iframe src="https://open.spotify.com/embed/track/${trackId}" width="100%" height="80" frameborder="0" allow="encrypted-media" loading="lazy"></iframe>`; };
// Smooth: lazy images
new MutationObserver(()=>{document.querySelectorAll('img:not([loading])').forEach(i=>i.loading='lazy');}).observe(document.body,{childList:true,subtree:true});
// Keep reels empty state filled
setInterval(()=>{ const el=document.getElementById('reelsList'); if(el&&!el.children.length) el.innerHTML='<div class="empty" style="color:#fff;padding:40px;text-align:center">No reels yet</div>'; },1000);
document.addEventListener('visibilitychange',()=>{ if(document.hidden) document.querySelectorAll('audio,video').forEach(m=>m.pause()); });
window.addEventListener('pagehide',()=>document.querySelectorAll('audio,video').forEach(m=>m.pause()));
// Notification ring
if('Notification' in window && Notification.permission==='default') Notification.requestPermission();
window.notifyRing=function(title){ try{ const a=new Audio('https://cdn.pixabay.com/audio/2022/03/10/audio_2c8a7a5c6e.mp3'); a.play(); }catch(e){}
  if('Notification' in window && Notification.permission==='granted') new Notification('Viloa',{body:title}); };
document.addEventListener('click',e=>{ if(e.target.closest('#threadTitle,#threadAvatar')){ const c=DB.conversations.find(x=>x.id===Chat.activeId); if(c&&!c.is_group){ const other=c.member_ids.find(id=>id!==me().id); if(other) Profile.open(other); } } });
// Stop song when leaving story/note screens via bottom nav
document.addEventListener('click',e=>{ if(e.target.closest('.bottom-nav,nav')) document.querySelectorAll('audio').forEach(a=>a.pause()); });

/* ================= NOTES — Instagram-style flow =================
   Tap note -> editor (write text and/or add a song) -> Share publishes.
   Choosing a song never publishes by itself; it returns to the editor with
   the song in the bubble and any typed text preserved. Notes expire after
   24 hours and are shown only to mutual followers (see Chat.renderNotes). */
window._noteDraft = window._noteDraft || { text:'', song:null, start:0 };
Chat.openNoteEditor=function(){
  const old=document.getElementById('noteEditor'); if(old) old.remove();
  const d=window._noteDraft;
  const el=document.createElement('div'); el.id='noteEditor';
  el.innerHTML=`<div class="note-ed"><button class="note-x" onclick="Chat.closeNoteEditor()">✕</button>
  <div class="note-bubble-ed">${d.song?`<div style="margin-bottom:8px">🎵 <strong>${esc(d.song.title)}</strong><br><small>${esc(d.song.artist||'')}</small>
    <button onclick="Chat.removeDraftSong()" aria-label="Remove song" style="background:none;border:0;color:#fff;cursor:pointer">✕</button></div>`:''}
  <textarea id="noteText" maxlength="60" placeholder="Share a thought...">${esc(d.text||'')}</textarea></div>
  <div class="note-dp">${avatarHTML(me(),'big')}</div>
  <div class="note-btns"><button onclick="Chat.pickNoteSong()" aria-label="Add song">🎵</button><button onclick="Chat.noteLocation()">📍</button><button onclick="Chat.noteGif()">GIF</button></div>
  <div class="note-foot"><span onclick="Chat.noteAudience()" style="cursor:pointer">👥 <span id="noteAudience">Share with friends</span> ›</span><button class="note-share" onclick="Chat.saveNote()">Share</button></div></div>`;
  document.body.appendChild(el);
  const ta=document.getElementById('noteText'); if(ta) ta.focus();
};
Chat.closeNoteEditor=function(){ const el=document.getElementById('noteEditor'); if(el) el.remove(); };
Chat.removeDraftSong=function(){ const ta=document.getElementById('noteText');
  if(ta) window._noteDraft.text=ta.value;
  window._noteDraft.song=null; window._noteDraft.start=0; Chat.openNoteEditor(); };
Chat.pickNoteSong=function(){ const ta=document.getElementById('noteText');
  if(ta) window._noteDraft.text=ta.value;   // preserve typed text across the music trip
  Chat.closeNoteEditor(); App.go('music'); toast('Choose a song for your note'); };
// Choosing a song only fills the draft and returns to the editor — no publish.
Music.useInNote=function(i){ const t=this.tracks[i]; if(!t) return;
  const start=(window._trimTrackId===t.id && typeof window._trimStart==='number') ? window._trimStart : 0;
  window._noteDraft.song={title:t.title,artist:t.artist||'',audio_url:t.audio_url||'',
    duration:t.duration||0,source:t.source||'',license:t.license||''};
  window._noteDraft.start=start;
  const bar=document.getElementById('songBar'); if(bar) bar.remove();
  const p=document.getElementById('musicPlayer'); if(p) p.pause();
  App.go('chat'); Chat.openNoteEditor(); };
Chat.saveNote=async function(){
  const ta=document.getElementById('noteText');
  const text=(ta?ta.value:window._noteDraft.text||'').trim().slice(0,60);
  const song=window._noteDraft.song||null;
  if(!text && !song) return toast('Write a note or add a song first.');
  const now=Date.now();
  const note={ id:uid(), user_id:me().id, text,
    song_title:song?song.title:null, song_artist:song?song.artist:null,
    song_audio_url:song?song.audio_url:null, song_start:song?(window._noteDraft.start||0):0,
    created_at:now, expires_at:now+NOTE_TTL_MS };
  DB.notes=(DB.notes||[]).filter(n=>n.user_id!==me().id);
  DB.notes.push(note); save(); Chat.renderNotes();
  const noteStart=window._noteDraft.start||0;
  window._noteDraft={text:'',song:null,start:0};
  Chat.closeNoteEditor(); toast('Note shared');
  if(sb){ try{ await sb.from('notes').delete().eq('user_id',me().id);
    const body=encodeNoteBody(text,song,noteStart);
    const full={user_id:me().id,body,expires_at:new Date(note.expires_at).toISOString(),
      song_title:note.song_title,song_artist:note.song_artist,
      song_audio_url:note.song_audio_url,song_start:note.song_start};
    const r=await sb.from('notes').insert(full);
    if(r.error) await sb.from('notes').insert({user_id:me().id,body,
      expires_at:new Date(note.expires_at).toISOString()});
  }catch(e){} }
};
Chat.deleteNote=async function(){
  DB.notes=(DB.notes||[]).filter(n=>n.user_id!==me().id);
  save(); Chat.renderNotes(); Chat.closeNoteSheet(); toast('Note deleted');
  if(sb) try{ await sb.from('notes').delete().eq('user_id',me().id); }catch(e){}
};
Chat.closeNoteSheet=function(){ const el=document.getElementById('noteSheet');
  if(el){ const a=el.querySelector('audio'); if(a){ a.pause(); a.removeAttribute('src'); } el.remove(); } };
// Tapping your own published note: sheet with note + song clip, new note, delete.
Chat.openNoteSheet=function(note){
  Chat.closeNoteSheet();
  const song=noteSongOf(note); const text=noteTextOf(note);
  const start=song?(song.start||note.song_start||0):0;
  const el=document.createElement('div'); el.id='noteSheet';
  el.innerHTML=`<div class="sheet"><div class="sheet-handle"></div><div class="center">${avatarHTML(me(),'big')}
  ${text?`<p>${esc(text)}</p>`:''}
  ${song?`<p>🎵 <strong>${esc(song.title)}</strong>${song.artist?`<br><small>${esc(song.artist)}</small>`:''}</p>
    ${song.audio_url?`<button class="btn btn-ghost" id="noteSongPlay" onclick="Chat.toggleNoteSong()">▶ Play song</button>
    <audio id="noteSongAudio" preload="none" src="${esc(song.audio_url)}" data-start="${start}"></audio>`:''}`:''}
  <p class="muted">Shared with friends · Expires in 24 hours</p>
  <button class="btn btn-gold" onclick="Chat.closeNoteSheet();window._noteDraft={text:'',song:null,start:0};Chat.openNoteEditor()">Leave a new note</button>
  <p><a href="#" style="color:#ff5c5c" onclick="event.preventDefault();Chat.deleteNote()">Delete note</a></p></div></div>`;
  el.onclick=e=>{ if(e.target===el) Chat.closeNoteSheet(); };
  document.body.appendChild(el);
};
Chat.toggleNoteSong=function(){ const a=document.getElementById('noteSongAudio');
  const btn=document.getElementById('noteSongPlay'); if(!a) return;
  if(!a.paused){ a.pause(); if(btn) btn.textContent='▶ Play song'; return; }
  const start=parseFloat(a.dataset.start||'0')||0;
  const begin=()=>{ try{ a.currentTime=start; }catch(e){}
    a.play().then(()=>{ if(btn) btn.textContent='⏸ Pause song'; })
      .catch(()=>toast('Song could not play — check your connection.')); };
  if(a.readyState>=1) begin();
  else { a.addEventListener('loadedmetadata',begin,{once:true}); a.load(); }
  a.ontimeupdate=()=>{ if(a.currentTime>=start+30){ a.pause();
    if(btn) btn.textContent='▶ Play song'; } };
  a.onended=()=>{ if(btn) btn.textContent='▶ Play song'; };
};

/* Song select bar with 30s trim: slider picks the start point, preview
   plays from there and stops after 30 seconds; ✓ adds it to the note draft. */
const _musicPreview=Music.preview.bind(Music);
Music.preview=function(i){ _musicPreview(i); const t=this.tracks[i]; if(!t) return;
  window._trimTrackId=t.id; window._trimStart=0;
  clearTimeout(window._trimTimer);
  let bar=document.getElementById('songBar'); if(bar) bar.remove();
  bar=document.createElement('div'); bar.id='songBar';
  bar.innerHTML=`<div style="width:100%">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px">
      <span>🎵 ${esc(t.title)}<br><small>${esc(t.artist||'')}</small></span>
      <span><button onclick="Music.toggleTrim()" aria-label="Trim 30 seconds">✂</button>
      <button onclick="Music.useInNote(${i})" aria-label="Add to note">✓</button>
      <button onclick="Music.closeSongBar()" aria-label="Close">✕</button></span>
    </div>
    <div id="trimRow" style="display:none;margin-top:10px">
      <input type="range" id="trimSlider" min="0" max="120" step="1" value="0"
        style="width:100%" oninput="Music.onTrim(this.value)" aria-label="Choose 30 second part">
      <div style="display:flex;justify-content:space-between;font-size:12px">
        <span id="trimLabel">0:00 – 0:30</span><span>30s clip</span></div>
    </div></div>`;
  document.body.appendChild(bar);
  const p=document.getElementById('musicPlayer');
  const setMax=()=>{ const dur=(p&&isFinite(p.duration)&&p.duration)?p.duration:(t.duration||0);
    const slider=document.getElementById('trimSlider');
    if(slider&&dur>30) slider.max=Math.max(0,Math.floor(dur-30)); };
  if(p){ if(p.readyState>=1) setMax();
    p.addEventListener('loadedmetadata',setMax,{once:true}); }
  setMax();
};
Music.fmtClip=function(s){ s=Math.max(0,Math.round(s||0));
  return Math.floor(s/60)+':'+String(s%60).padStart(2,'0'); };
Music.toggleTrim=function(){ const row=document.getElementById('trimRow'); if(!row) return;
  const show=row.style.display==='none';
  row.style.display=show?'block':'none';
  if(show) Music.onTrim(window._trimStart||0); };
Music.onTrim=function(v){ const start=Math.max(0,parseFloat(v)||0);
  window._trimStart=start;
  const label=document.getElementById('trimLabel');
  if(label) label.textContent=Music.fmtClip(start)+' – '+Music.fmtClip(start+30);
  const p=document.getElementById('musicPlayer'); if(!p) return;
  clearTimeout(window._trimTimer);
  const begin=()=>{ try{ p.currentTime=start; }catch(e){}
    p.play().catch(()=>{});
    window._trimTimer=setTimeout(()=>{ p.pause(); },30000); };
  if(p.readyState>=1) begin();
  else { p.addEventListener('loadedmetadata',begin,{once:true}); p.load(); }
};
Music.closeSongBar=function(){ clearTimeout(window._trimTimer);
  const bar=document.getElementById('songBar'); if(bar) bar.remove();
  const p=document.getElementById('musicPlayer'); if(p) p.pause(); };
// Note editor buttons — all working
Chat.noteLocation=function(){ const v=prompt('Location:',''); if(!v) return;
  const t=document.getElementById('noteText'); if(t) t.value=('📍 '+v+' '+t.value).slice(0,60); };
Chat.noteGif=function(){ const v=prompt('GIF search / emoji:','😂'); if(!v) return;
  const t=document.getElementById('noteText'); if(t) t.value=(v+' '+t.value).slice(0,60); };
Chat.noteAudience=function(){ const el=document.getElementById('noteAudience'); if(!el) return;
  el.textContent=el.textContent.includes('friends')?'Share with close friends':'Share with friends';
  window._noteAudience=el.textContent; };
// Bottom nav me apni DP dikhe, sabko profile DP visible
setInterval(()=>{ const el=document.getElementById('navAvatar');
  if(el&&typeof me==='function'&&me()&&!el.querySelector('img')) el.innerHTML=avatarHTML(me()); },5000);
// Broken old reel hidden (file missing on server)
setInterval(()=>{ if(window.DB&&DB.videos){ const n=DB.videos.length;
  DB.videos=DB.videos.filter(v=>v.id!=='80b204ff-6a93-4ecb-9697-02bdac38a255');
  if(DB.videos.length!==n&&typeof save==='function') save(); } },10000);
window.timeAgo=function(t){ if(!t) return ''; const s=(Date.now()-new Date(t).getTime())/1000;
  if(s<60) return 'now'; if(s<3600) return Math.floor(s/60)+'m';
  if(s<86400) return Math.floor(s/3600)+'h'; if(s<604800) return Math.floor(s/86400)+'d';
  return Math.floor(s/604800)+'w'; };
// + se direct gallery, photo chuni to photo post me jaye
document.addEventListener('change',e=>{ if(e.target.id==='videoFile'&&e.target.files[0]&&e.target.files[0].type.startsWith('image/')){
  const dt=new DataTransfer(); dt.items.add(e.target.files[0]);
  document.getElementById('photoFiles').files=dt.files; e.target.value='';
  toast('Photo selected — Post photo dabao'); } });
