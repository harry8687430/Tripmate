import React, {useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {CalendarDays, Check, ChevronRight, Eye, FileText, Globe2, HeartHandshake, Lightbulb, Lock, LogOut, Moon, Plus, Send, Settings, Sparkles, Sun, Trash2, Unlock, Upload, Users, Wallet} from 'lucide-react';
import './styles.css';
import './profile.css';
import './questionnaire.css';
import People from './People';
import Planning from './Planning';

const api = async (path:string, options:RequestInit={}) => { const r = await fetch('/api'+path, {credentials:'include', headers: {'Content-Type':'application/json', ...(options.headers||{})}, ...options}); if(!r.ok) throw new Error(await r.text()); return r.json(); };
type TripData = {trip:any; members:any[]; preferences:any[]; ideas:any[]; days:any[]; documents:any[]; budgets:any[]};
const text = {
  zh: {brand:'旅伴', tag:'把大家的想法，整理成真的走得完的旅行。', overview:'旅程總覽', people:'家人偏好', planning:'一起規劃', ideas:'靈感收集', days:'確認行程', files:'文件整理', budget:'簡易預算', create:'建立旅程', join:'加入旅程', save:'儲存', generate:'請 AI 整理', add:'新增', invite:'邀請碼', no:'目前還沒有資料', theme:'外觀', language:'語言', light:'淺色', dark:'深色', system:'跟隨系統', googleMockLogin:'登入並開始規劃', logout:'登出', myTrips:'我的旅程', switchTrip:'切換旅程'},
  en: {brand:'Tripmate', tag:'Turn everyone’s ideas into a trip you can actually enjoy.', overview:'Overview', people:'Preferences', planning:'Plan together', ideas:'Ideas', days:'Itinerary', files:'Documents', budget:'Budget', create:'Create trip', join:'Join trip', save:'Save', generate:'Ask AI to organize', add:'Add', invite:'Invite code', no:'Nothing here yet', theme:'Theme', language:'Language', light:'Light', dark:'Dark', system:'System', googleMockLogin:'Sign in & start planning', logout:'Sign out', myTrips:'My trips', switchTrip:'Switch trip'}
};

function App(){
 const [lang,setLang]=useState<'zh'|'en'>((localStorage.lang as 'zh'|'en')||'zh'); const t=text[lang];
 const [theme,setTheme]=useState(localStorage.theme||'light');
 const [auth,setAuth]=useState<{checked:boolean;authenticated:boolean;user:any}>({checked:false,authenticated:false,user:null});
 const [myTrips,setMyTrips]=useState<any[]>([]);
 const [trip,setTrip]=useState<TripData|null>(null);
 const [memberId,setMemberId]=useState(localStorage.memberId||'');
 const [view,setView]=useState('overview'); const [busy,setBusy]=useState(false); const [aiResult,setAiResult]=useState(''); const [notice,setNotice]=useState('');
 useEffect(()=>{localStorage.lang=lang; document.documentElement.lang=lang==='zh'?'zh-Hant':'en';},[lang]);
 useEffect(()=>{localStorage.theme=theme; document.documentElement.dataset.theme=theme;},[theme]);
 const flash=(s:string)=>{setNotice(s); setTimeout(()=>setNotice(''),2600)};
 const loadTrips=async()=>{try{const r=await api('/trips');setMyTrips(r.trips||[]);}catch{setMyTrips([]);}};
 const refresh=async(id=localStorage.tripId)=>{if(!id)return; const d=await api(`/trips/${id}`); setTrip(d);};
 const checkAuth=async()=>{try{const a=await api('/auth/me');setAuth({checked:true,authenticated:!!a.authenticated,user:a.user});if(a.authenticated){await loadTrips();if(localStorage.tripId){refresh(localStorage.tripId).catch(()=>{localStorage.removeItem('tripId');localStorage.removeItem('memberId');});}}}catch{setAuth({checked:true,authenticated:false,user:null});}};
 useEffect(()=>{checkAuth();},[]);
 const mockLogin=async(preset='owner',name='')=>{setBusy(true);try{const r=await api('/auth/mock-login',{method:'POST',body:JSON.stringify({preset,name})});setAuth({checked:true,authenticated:true,user:r.user});await loadTrips();flash(`已登入：${r.user.name}`);}catch{flash('登入失敗，請稍後再試');}finally{setBusy(false);}};
 const logout=async()=>{await api('/auth/logout',{method:'POST'}).catch(()=>{});localStorage.removeItem('tripId');localStorage.removeItem('memberId');setTrip(null);setMyTrips([]);setMemberId('');setAuth({checked:true,authenticated:false,user:null});};
 if(!auth.checked) return <div className="welcome"><div className="welcome-panel"><p className="muted">載入中…</p></div></div>;
 if(!auth.authenticated) return <LoginScreen t={t} lang={lang} setLang={setLang} busy={busy} onMockLogin={mockLogin}/>;
 if(!trip) return <Welcome t={t} lang={lang} setLang={setLang} user={auth.user} myTrips={myTrips} onSelectTrip={(tr:any)=>{localStorage.tripId=tr.id;localStorage.memberId=tr.member_id;setMemberId(tr.member_id);refresh(tr.id);}} onCreated={(x:any)=>{localStorage.tripId=x.trip_id;localStorage.memberId=x.member_id;setMemberId(x.member_id);loadTrips();refresh(x.trip_id)}} onLogout={logout} flash={flash}/>;
 const currentMember=trip.members.find(m=>m.id===memberId)||trip.members.find(m=>m.user_id===auth.user?.id);
 const activeMemberId=currentMember?.id||memberId;
 const nav=[['overview',HeartHandshake,t.overview],['people',Users,t.people],['planning',Sparkles,t.planning],['ideas',Lightbulb,t.ideas],['days',CalendarDays,t.days],['files',FileText,t.files],['budget',Wallet,t.budget]] as any[];
 return <div className="app"><header className="topbar"><div className="brand"><div className="brandmark">旅</div><div><strong>{t.brand}</strong><span>{trip.trip.destination}</span></div></div><div className="top-actions"><button className="icon-btn" title={t.language} onClick={()=>setLang(lang==='zh'?'en':'zh')}><Globe2 size={18}/><small>{lang==='zh'?'EN':'中'}</small></button><button className="icon-btn" title={t.theme} onClick={()=>setTheme(theme==='dark'?'light':'dark')}>{theme==='dark'?<Moon size={18}/>:<Sun size={18}/>}<small>{theme==='dark'?t.dark:t.light}</small></button><button className="avatar" title={auth.user?.email||''}>{currentMember?.name?.slice(0,1)||auth.user?.name?.slice(0,1)||'我'}</button><button className="icon-btn" title={t.logout} onClick={logout}><LogOut size={17}/><small>{t.logout}</small></button></div></header>
 <div className="layout"><aside className="sidebar"><div className="trip-card"><div className="trip-icon">✦</div><div><strong>{trip.trip.name}</strong><span>{trip.trip.start_date||'日期待定'} {trip.trip.end_date&&`→ ${trip.trip.end_date}`}</span></div></div><nav>{nav.map(([id,Icon,label])=><button className={view===id?'active':''} onClick={()=>setView(id)} key={id}><Icon size={18}/>{label}{id==='ideas'&&trip.ideas.length?<b>{trip.ideas.length}</b>:null}</button>)}</nav><div className="sidebar-bottom"><button onClick={()=>{navigator.clipboard?.writeText(trip.trip.invite_code);flash(`${t.invite} ${trip.trip.invite_code}`)}}><Users size={17}/>{t.invite}<code>{trip.trip.invite_code}</code></button><button onClick={()=>{localStorage.removeItem('tripId');localStorage.removeItem('memberId');setTrip(null);loadTrips();}}><Settings size={17}/>{t.switchTrip}</button></div></aside><main className="content">{notice&&<div className="toast"><Check size={16}/>{notice}</div>}{view==='overview'&&<Overview trip={trip} t={t} setView={setView} aiResult={aiResult} busy={busy} generate={async()=>{setBusy(true);try{const r=await api(`/trips/${trip.trip.id}/ai/plan`,{method:'POST'});setAiResult(r.result);if(r.provider==='unavailable'){flash('目前無法連線到 AI 服務，暫時無法自動整理');}else if(r.provider==='guide'){flash('先新增幾個想去的地方再來整理');}else{flash('已完成行程整理');}}catch{flash('目前無法連線到 AI 服務，暫時無法自動整理');}finally{setBusy(false)}}}/>} {view==='people'&&<People trip={trip} t={t} memberId={activeMemberId} refresh={refresh} flash={flash}/>} {view==='planning'&&<Planning trip={trip} memberId={activeMemberId} lang={lang} flash={flash}/>} {view==='ideas'&&<Ideas trip={trip} t={t} memberId={activeMemberId} refresh={refresh} flash={flash}/>} {view==='days'&&<Days trip={trip} t={t} refresh={refresh} flash={flash}/>} {view==='files'&&<Files trip={trip} t={t} memberId={activeMemberId} isOwner={currentMember?.role==='owner'} refresh={refresh} flash={flash}/>} {view==='budget'&&<Budget trip={trip} t={t} refresh={refresh} flash={flash}/>}</main></div></div>
}

function LoginScreen({t,lang,setLang,busy,onMockLogin}:any){
  const [preset,setPreset]=useState('owner');
  return <div className="welcome"><div className="welcome-panel">
    <div className="brand large"><div className="brandmark">旅</div><div><strong>{t.brand}</strong><span>{t.brand==='Tripmate'?'Family Trip Planner':'家庭旅遊規劃'}</span></div></div>
    <h1>{t.tag}</h1>
    <p className="muted">請選擇要使用的家人身分，點擊下方按鈕即可開始規劃旅程。</p>
    <div className="persona-row">
      {[['owner','爸爸（發起人）'],['member','媽媽（家人）'],['guest','小華（家人）']].map(([k,label])=>(
        <button key={k} type="button" className={preset===k?'choice selected':'choice'} onClick={()=>setPreset(k)}>{preset===k&&<Check size={14}/>}{label}</button>
      ))}
    </div>
    <button className="primary full google-btn" disabled={busy} onClick={()=>onMockLogin(preset)}>
      <span>{busy?'登入中…':t.googleMockLogin}</span>
      <ChevronRight size={18}/>
    </button>
    <div className="welcome-foot">
      <button className="text-btn" onClick={()=>setLang(lang==='zh'?'en':'zh')}><Globe2 size={15}/> {lang==='zh'?'English':'繁體中文'}</button>
    </div>
  </div></div>;
}

function Welcome({t,lang,setLang,user,myTrips,onSelectTrip,onCreated,onLogout,flash}:any){
  const hasDefaultTrip=myTrips?.some((tr:any)=>tr.name==='廣島家族旅行');
  const [mode,setMode]=useState('create');
  const [name,setName]=useState(hasDefaultTrip?'':'廣島家族旅行');
  const [person,setPerson]=useState(user?.name||'');
  const [code,setCode]=useState('');
  const [destination,setDestination]=useState(hasDefaultTrip?'':'廣島 Hiroshima');
  const [startDate,setStartDate]=useState('');
  const [endDate,setEndDate]=useState('');
  useEffect(()=>{
    if(myTrips?.some((tr:any)=>tr.name==='廣島家族旅行')){
      setName(prev=>prev==='廣島家族旅行'?'':prev);
      setDestination(prev=>prev==='廣島 Hiroshima'?'':prev);
    }
  },[myTrips]);
  const submit=async()=>{try{const r=mode==='create'?await api('/trips',{method:'POST',body:JSON.stringify({name,destination,start_date:startDate,end_date:endDate,member_name:person})}):await api('/join',{method:'POST',body:JSON.stringify({invite_code:code,member_name:person})});onCreated(r)}catch(e){flash('請檢查資料或邀請碼')}};
  return <div className="welcome"><div className="welcome-panel"><div className="brand large"><div className="brandmark">旅</div><div><strong>{t.brand}</strong><span>{user?.name}</span></div></div><h1>{t.tag}</h1>{myTrips?.length>0&&<div className="my-trips-box"><div className="eyebrow">{t.myTrips}</div>{myTrips.map((tr:any)=><button key={tr.id} className="trip-pick-btn" onClick={()=>onSelectTrip(tr)}><div><strong>{tr.name}</strong><small>{tr.destination} · {tr.role==='owner'?'發起人':'家人'}</small></div><ChevronRight size={17}/></button>)}</div>}<div className="mode-tabs"><button className={mode==='create'?'selected':''} onClick={()=>setMode('create')}>{t.create}</button><button className={mode==='join'?'selected':''} onClick={()=>setMode('join')}>{t.join}</button></div>{mode==='create'?<><label>旅程名稱<input value={name} onChange={e=>setName(e.target.value)} placeholder="例如：廣島家族旅行"/></label><label>目的地<input value={destination} onChange={e=>setDestination(e.target.value)} placeholder="例如：廣島 Hiroshima"/></label><div className="date-row"><label>旅程開始日<input type="date" value={startDate} onChange={e=>setStartDate(e.target.value)}/></label><label>旅程結束日<input type="date" value={endDate} onChange={e=>setEndDate(e.target.value)}/></label></div></>:<label>{t.invite}<input value={code} onChange={e=>setCode(e.target.value)} placeholder="例如 ABC123"/></label>}<label>在旅程中的稱呼<input value={person} onChange={e=>setPerson(e.target.value)} placeholder="讓家人知道是誰"/></label><button className="primary full" onClick={submit}><HeartHandshake size={18}/>{mode==='create'?t.create:t.join}<ChevronRight size={18}/></button><div className="welcome-foot"><button className="text-btn" onClick={()=>setLang(lang==='zh'?'en':'zh')}><Globe2 size={15}/> {lang==='zh'?'English':'繁體中文'}</button><button className="text-btn" onClick={onLogout}><LogOut size={15}/> {t.logout}</button></div></div></div>;
}

function Header({eyebrow,title,desc,action}:any){return <div className="page-header"><div>{eyebrow&&<div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{desc&&<p>{desc}</p>}</div>{action}</div>}
function Stat({label,value,icon:Icon}:any){return <div className="stat"><Icon size={18}/><span>{label}<strong>{value}</strong></span></div>}
function Overview({trip,t,setView,aiResult,busy,generate}:any){return <><Header eyebrow="旅程總覽" title={trip.trip.name} desc={`${trip.trip.destination} · ${trip.trip.start_date||'日期待定'}${trip.trip.end_date?` 至 ${trip.trip.end_date}`:''}`} action={<button className="primary" onClick={generate} disabled={busy}><Sparkles size={17}/>{busy?'整理中…':t.generate}</button>}/><div className="stats"><Stat label="成員" value={trip.members.length} icon={Users}/><Stat label="想法" value={trip.ideas.length} icon={Lightbulb}/><Stat label="行程日" value={trip.days.length} icon={CalendarDays}/><Stat label="預算項目" value={trip.budgets.length} icon={Wallet}/></div><div className="grid-two"><section className="panel hero-panel"><div className="panel-title"><div><span className="section-kicker">共識工作區</span><h2>先把每個人的想法放進來</h2></div><HeartHandshake size={23}/></div><p>不用一次決定完整行程。先填偏好、貼上看到的景點，再讓 AI 幫忙整理相同點與需要討論的地方。</p><div className="quick-actions"><button onClick={()=>setView('people')}><Users size={18}/><span>填寫家人偏好<small>步行量、預算、日期</small></span><ChevronRight size={17}/></button><button onClick={()=>setView('ideas')}><Lightbulb size={18}/><span>加入旅遊想法<small>貼上連結或一句話</small></span><ChevronRight size={17}/></button></div></section><section className="panel ai-panel"><div className="panel-title"><div><span className="section-kicker">行程小幫手</span><h2>最新整理</h2></div><Sparkles size={22}/></div>{aiResult?<div className="ai-result">{aiResult}</div>:<div className="empty"><Sparkles size={25}/><p>收集一些偏好與想法後，AI 會在這裡整理共識、衝突與行程草案。</p><button className="secondary" onClick={generate}><Sparkles size={16}/>開始整理</button></div>}</section></div><section className="panel next-panel"><div><span className="section-kicker">下一步</span><h2>讓這趟旅行逐漸成形</h2></div><div className="progress"><span style={{width:`${Math.min(100,20+trip.members.length*10+trip.ideas.length*8)}%`}}/></div><p>{trip.ideas.length?`已收集 ${trip.ideas.length} 個想法，繼續邀請家人補上偏好。`:'先邀請家人加入，讓每個人的聲音都有位置。'}</p></section></>}

function Ideas({trip,t,memberId,refresh,flash}:any){
  const [title,setTitle]=useState('');const [url,setUrl]=useState('');const [notes,setNotes]=useState('');
  const add=async()=>{if(!title)return;await api(`/trips/${trip.trip.id}/ideas`,{method:'POST',body:JSON.stringify({member_id:memberId,title,url,notes})});setTitle('');setUrl('');setNotes('');await refresh();flash('想法已加入')};
  return <><Header eyebrow="共同靈感箱" title={t.ideas} desc="看到什麼都可以先丟進來，晚點再一起決定。"/><div className="idea-layout"><section className="panel form-panel"><div className="panel-title"><h2>加入一個想法</h2><Lightbulb size={20}/></div><label>想去／想做什麼<input value={title} onChange={e=>setTitle(e.target.value)} placeholder="例如：宮島看夕陽、住車站附近"/></label><label>參考連結 <span className="optional">選填</span><input value={url} onChange={e=>setUrl(e.target.value)} placeholder="貼上 Google Maps、住宿或文章連結"/></label><label>補充一下<textarea value={notes} onChange={e=>setNotes(e.target.value)} placeholder="為什麼想去？有什麼需要注意？"/></label><button className="primary full" onClick={add}><Send size={16}/>加入共同清單</button></section><section className="idea-list">{trip.ideas.length?trip.ideas.map((i:any)=><article className="idea-item" key={i.id}><div className="idea-dot"><Lightbulb size={16}/></div><div><h3>{i.title}</h3><p>{i.notes||'還沒有補充說明。'}</p>{i.url&&<a href={i.url} target="_blank">開啟參考連結 <ChevronRight size={14}/></a>}<small>{trip.members.find((m:any)=>m.id===i.member_id)?.name||'家人'} · 待討論</small></div><button className="vote"><HeartHandshake size={16}/></button></article>):<div className="empty large-empty"><Lightbulb size={28}/><p>把想去的餐廳或景點連結丟進來，之後再一起討論。</p></div>}</section></div></>;
}

function Days({trip,t,refresh,flash}:any){
  const [date,setDate]=useState('');const [title,setTitle]=useState('');const [items,setItems]=useState('');
  const add=async()=>{if(!date||!title)return;await api(`/trips/${trip.trip.id}/days`,{method:'POST',body:JSON.stringify({day_date:date,title,items:items.split('\n').filter(Boolean)})});setDate('');setTitle('');setItems('');await refresh();flash('行程日已加入')};
  return <><Header eyebrow="已確認行程" title={t.days} desc="確認過的內容放在這裡，旅途中可以直接打開查看。"/><div className="days-layout"><section className="panel form-panel"><div className="panel-title"><h2>新增一天</h2><CalendarDays size={20}/></div><label>日期<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label><label>標題<input value={title} onChange={e=>setTitle(e.target.value)} placeholder="例如：宮島與海邊散步"/></label><label>安排內容 <span className="optional">每行一個項目</span><textarea value={items} onChange={e=>setItems(e.target.value)} placeholder={"搭船到宮島\n嚴島神社\n午餐：牡蠣料理"}/></label><button className="primary full" onClick={add}><Check size={16}/>加入行程</button></section><section className="timeline">{trip.days.length?trip.days.map((d:any)=><article className="day-card" key={d.id}><div className="day-date"><strong>{d.day_date.slice(5).replace('-',' / ')}</strong><span>{d.day_date.slice(0,4)}</span></div><div><h2>{d.title}</h2>{d.items.map((x:string)=><div className="day-item" key={x}><Check size={15}/>{x}</div>)}</div></article>):<div className="empty large-empty"><CalendarDays size={28}/><p>把已經確定的每日行程加進來，旅途中就能隨時打開查看。</p></div>}</section></div></>;
}

function Files({trip,t,memberId,isOwner,refresh,flash}:any){
  const [pendingDoc,setPendingDoc]=useState<{id:string;filename:string}|null>(null);
  const [choice,setChoice]=useState<'trip_shared'|'private'>('trip_shared');
  const upload=async(e:any)=>{
    const file=e.target.files?.[0];
    e.target.value='';
    if(!file)return;
    const form=new FormData();
    form.append('file',file);
    const res=await fetch(`/api/trips/${trip.trip.id}/documents`,{method:'POST',body:form,credentials:'include'});
    if(!res.ok){
      flash('上傳失敗：僅支援 PDF / JPG / PNG / WebP（15MB 內）');
      return;
    }
    const data=await res.json();
    setChoice('trip_shared');
    setPendingDoc({id:data.document_id,filename:file.name});
    await refresh();
  };
  const confirmVisibility=async()=>{
    if(!pendingDoc)return;
    await api(`/trips/${trip.trip.id}/documents/${pendingDoc.id}`,{method:'PATCH',body:JSON.stringify({visibility:choice})});
    setPendingDoc(null);
    await refresh();
    flash(choice==='trip_shared'?'已共享給同旅程家人':'已設為僅自己與發起人可見');
  };
  const toggleVisibility=async(d:any)=>{
    const next=d.visibility==='trip_shared'?'private':'trip_shared';
    await api(`/trips/${trip.trip.id}/documents/${d.id}`,{method:'PATCH',body:JSON.stringify({visibility:next})});
    await refresh();
    flash(next==='trip_shared'?'已切換為共享給家人':'已切換為僅自己與發起人可見');
  };
  const removeDoc=async(d:any)=>{
    await api(`/trips/${trip.trip.id}/documents/${d.id}`,{method:'DELETE'});
    await refresh();
    flash('文件已刪除');
  };
  return <><Header eyebrow="旅程文件夾" title={t.files} desc="把確認信與重要文件集中在旅程裡；上傳後預設僅自己可見，可選擇是否共享給家人。" action={<label className="primary upload"><Upload size={17}/>{t.add}<input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={upload} hidden/></label>}/>
  {pendingDoc&&<div className="modal-backdrop"><div className="modal-card">
    <h3>確認文件共享權限</h3>
    <p className="muted">檔案「{pendingDoc.filename}」已安全上傳（目前僅自己可見）。要讓同一個旅程內的家人都看得到這份文件嗎？</p>
    <div className="vis-options">
      <label className={choice==='trip_shared'?'vis-opt selected':'vis-opt'}><input type="radio" name="vis" checked={choice==='trip_shared'} onChange={()=>setChoice('trip_shared')}/><div><strong>共享給家人</strong><small>同旅程的所有成員皆可檢視與下載</small></div></label>
      <label className={choice==='private'?'vis-opt selected':'vis-opt'}><input type="radio" name="vis" checked={choice==='private'} onChange={()=>setChoice('private')}/><div><strong>僅自己與發起人可見</strong><small>適合護照影本、個人證件或刷卡明細</small></div></label>
    </div>
    <div className="modal-actions"><button className="primary" onClick={confirmVisibility}><Check size={16}/>確認設定</button></div>
  </div></div>}
  <section className="panel file-panel"><div className="file-head"><FileText size={20}/><div><h2>旅程文件</h2><p>支援 PDF、JPG、PNG、WebP；可隨時切換僅自己可見或共享給家人。</p></div></div>
  {trip.documents.length?trip.documents.map((d:any)=>{const canManage=d.uploader_id===memberId||isOwner; const shared=d.visibility==='trip_shared'; return <div className="file-row" key={d.id}><div className="file-icon"><FileText size={18}/></div><div className="file-meta"><strong>{d.filename}</strong><span>{d.summary}</span><small className={shared?'vis-badge shared':'vis-badge private'}>{shared?<><Unlock size={12}/> 共享給家人</>:<><Lock size={12}/> 僅自己與發起人可見</>}</small></div><div className="file-actions"><a className="icon-btn" title="檢視／下載" href={`/api/trips/${trip.trip.id}/documents/${d.id}/download`} target="_blank" rel="noreferrer"><Eye size={17}/></a>{canManage&&<button className="icon-btn" title={shared?'設為僅自己可見':'共享給家人'} onClick={()=>toggleVisibility(d)}>{shared?<Lock size={16}/>:<Unlock size={16}/>}</button>}{canManage&&<button className="icon-btn" title="刪除" onClick={()=>removeDoc(d)}><Trash2 size={16}/></button>}</div></div>}):<div className="empty large-empty"><Upload size={28}/><p>上傳確認信、訂房紀錄或重要文件，需要時可選擇共享給家人。</p><label className="secondary upload">上傳第一份文件<input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={upload} hidden/></label></div>}</section></>;
}

function Budget({trip,t,refresh,flash}:any){
  const [label,setLabel]=useState('');const [amount,setAmount]=useState('');
  const add=async()=>{if(!label||!amount)return;await api(`/trips/${trip.trip.id}/budgets`,{method:'POST',body:JSON.stringify({label,amount:Number(amount),currency:trip.trip.currency})});setLabel('');setAmount('');await refresh();flash('預算已加入')};
  const total=trip.budgets.reduce((s:number,b:any)=>s+Number(b.amount),0);
  return <><Header eyebrow="預算估計" title={t.budget} desc="先掌握大方向，實際花費可以之後再補。"/><div className="budget-layout"><section className="panel total-panel"><span>目前預估總額</span><strong>{trip.trip.currency==='TWD'?'NT$':'¥'} {total.toLocaleString()}</strong><small>尚未包含未填寫的項目</small></section><section className="panel form-panel"><div className="panel-title"><h2>新增預算項目</h2><Wallet size={20}/></div><label>項目<input value={label} onChange={e=>setLabel(e.target.value)} placeholder="例如：住宿、交通、餐費"/></label><label>金額<input type="number" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="預估金額"/></label><button className="primary full" onClick={add}><Plus size={16}/>加入預算</button></section><section className="panel budget-list">{trip.budgets.length?trip.budgets.map((b:any)=><div className="budget-row" key={b.id}><span>{b.label}</span><strong>{b.currency} {Number(b.amount).toLocaleString()}</strong></div>):<div className="empty large-empty"><Wallet size={28}/><p>先記下機票、住宿或交通的大概預算，之後再慢慢補齊。</p></div>}</section></div></>;
}

createRoot(document.getElementById('root')!).render(<App/>);
