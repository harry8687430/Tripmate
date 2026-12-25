import React, {useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {CalendarDays, Check, ChevronRight, Eye, FileText, Globe2, HeartHandshake, Lightbulb, Lock, LogOut, Moon, Pencil, Plus, Send, Settings, Sparkles, Sun, Trash2, Unlock, Upload, Users, Wallet} from 'lucide-react';
import './styles.css';
import './profile.css';
import './questionnaire.css';
import People, {PersonalProfileFields, buildConstraintRows, customConstraintValues, initialConstraintValues, readConstraintMeta} from './People';
import Planning from './Planning';
import Days from './Days';

const api = async (path:string, options:RequestInit={}) => { const r = await fetch('/api'+path, {credentials:'include', headers: {'Content-Type':'application/json', ...(options.headers||{})}, ...options}); if(!r.ok) throw new Error(await r.text()); return r.json(); };
type TripData = {trip:any; members:any[]; preferences:any[]; ideas:any[]; days:any[]; documents:any[]; budgets:any[]};
const text = {
  zh: {brand:'旅伴', tag:'把大家的想法，整理成真的走得完的旅行。', overview:'旅程總覽', people:'家人偏好', planning:'行程討論', days:'確認行程', files:'文件整理', budget:'費用試算', create:'建立旅程', join:'加入旅程', save:'儲存', generate:'請 AI 整理', add:'新增', invite:'邀請碼', no:'目前還沒有資料', theme:'外觀', language:'語言', light:'淺色', dark:'深色', system:'跟隨系統', googleMockLogin:'登入並開始規劃', logout:'登出', myTrips:'我的旅程', switchTrip:'切換旅程'},
  en: {brand:'Tripmate', tag:'Turn everyone’s ideas into a trip you can actually enjoy.', overview:'Overview', people:'Preferences', planning:'Plan & Ideas', days:'Itinerary', files:'Documents', budget:'Budget check', create:'Create trip', join:'Join trip', save:'Save', generate:'Ask AI to organize', add:'Add', invite:'Invite code', no:'Nothing here yet', theme:'Theme', language:'Language', light:'Light', dark:'Dark', system:'System', googleMockLogin:'Sign in & start planning', logout:'Sign out', myTrips:'My trips', switchTrip:'Switch trip'}
};

function App(){
 const [lang,setLang]=useState<'zh'|'en'>((localStorage.lang as 'zh'|'en')||'zh'); const t=text[lang];
 const [theme,setTheme]=useState(localStorage.theme||'light');
 const [auth,setAuth]=useState<{checked:boolean;authenticated:boolean;user:any}>({checked:false,authenticated:false,user:null});
 const [myTrips,setMyTrips]=useState<any[]>([]);
 const [trip,setTrip]=useState<TripData|null>(null);
 const [memberId,setMemberId]=useState(localStorage.memberId||'');
 const [view,setView]=useState('overview'); const [busy,setBusy]=useState(false); const [aiResult,setAiResult]=useState(''); const [notice,setNotice]=useState('');
 const [showProfile,setShowProfile]=useState(false);
 useEffect(()=>{localStorage.lang=lang; document.documentElement.lang=lang==='zh'?'zh-Hant':'en';},[lang]);
 useEffect(()=>{localStorage.theme=theme; document.documentElement.dataset.theme=theme;},[theme]);
 const flash=(s:string)=>{setNotice(s); setTimeout(()=>setNotice(''),2600)};
 const loadTrips=async()=>{try{const r=await api('/trips');setMyTrips(r.trips||[]);}catch{setMyTrips([]);}};
 const refresh=async(id=localStorage.tripId)=>{if(!id)return; const d=await api(`/trips/${id}`); setTrip(d); setAiResult(d.latest_ai_run?.result||'');};
 const checkAuth=async()=>{try{const a=await api('/auth/me');setAuth({checked:true,authenticated:!!a.authenticated,user:a.user});if(a.authenticated){await loadTrips();if(localStorage.tripId){refresh(localStorage.tripId).catch(()=>{localStorage.removeItem('tripId');localStorage.removeItem('memberId');});}}}catch{setAuth({checked:true,authenticated:false,user:null});}};
 useEffect(()=>{checkAuth();},[]);
 const mockLogin=async(preset='owner',name='')=>{setBusy(true);try{const r=await api('/auth/mock-login',{method:'POST',body:JSON.stringify({preset,name})});setAuth({checked:true,authenticated:true,user:r.user});await loadTrips();flash(`已登入：${r.user.name}`);}catch{flash('登入失敗，請稍後再試');}finally{setBusy(false);}};
 const logout=async()=>{await api('/auth/logout',{method:'POST'}).catch(()=>{});localStorage.removeItem('tripId');localStorage.removeItem('memberId');setTrip(null);setMyTrips([]);setMemberId('');setAuth({checked:true,authenticated:false,user:null});};
 if(!auth.checked) return <div className="welcome"><div className="welcome-panel"><p className="muted">載入中…</p></div></div>;
 if(!auth.authenticated) return <LoginScreen t={t} lang={lang} setLang={setLang} busy={busy} onMockLogin={mockLogin}/>;
 if(auth.user?.onboarding_status==='pending') return <OnboardingScreen user={auth.user} onDone={(u:any)=>{setAuth({...auth,user:u});flash('已準備好開始規劃旅程');}} flash={flash}/>;
 if(!trip) return <>{showProfile&&<ProfileModal user={auth.user} onUpdated={(u:any)=>{setAuth({...auth,user:u});flash('個人資訊與通例已更新');}} onClose={()=>setShowProfile(false)} flash={flash}/>}<Welcome t={t} lang={lang} setLang={setLang} user={auth.user} myTrips={myTrips} onOpenProfile={()=>setShowProfile(true)} onSelectTrip={(tr:any)=>{localStorage.tripId=tr.id;localStorage.memberId=tr.member_id;setMemberId(tr.member_id);refresh(tr.id);}} onCreated={(x:any)=>{localStorage.tripId=x.trip_id;localStorage.memberId=x.member_id;setMemberId(x.member_id);loadTrips();refresh(x.trip_id)}} onLogout={logout} flash={flash}/></>;
 const currentMember=trip.members.find(m=>m.id===memberId)||trip.members.find(m=>m.user_id===auth.user?.id);
 const activeMemberId=currentMember?.id||memberId;
 const nav=[['overview',HeartHandshake,t.overview],['people',Users,t.people],['planning',Sparkles,t.planning],['days',CalendarDays,t.days],['files',FileText,t.files],['budget',Wallet,t.budget]] as any[];
 return <div className="app">{showProfile&&<ProfileModal user={auth.user} onUpdated={(u:any)=>{setAuth({...auth,user:u});flash('個人資訊與通例已更新');}} onClose={()=>setShowProfile(false)} flash={flash}/>}<header className="topbar"><div className="brand"><div className="brandmark">旅</div><div><strong>{t.brand}</strong><span>{trip.trip.destination}</span></div></div><div className="top-actions"><button className="icon-btn" title={t.language} onClick={()=>setLang(lang==='zh'?'en':'zh')}><Globe2 size={18}/><small>{lang==='zh'?'EN':'中'}</small></button><button className="icon-btn" title={t.theme} onClick={()=>setTheme(theme==='dark'?'light':'dark')}>{theme==='dark'?<Moon size={18}/>:<Sun size={18}/>}<small>{theme==='dark'?t.dark:t.light}</small></button><button className="avatar" title="編輯個人資訊與旅遊通例" onClick={()=>setShowProfile(true)}>{currentMember?.name?.slice(0,1)||auth.user?.name?.slice(0,1)||'我'}</button><button className="icon-btn" title={t.logout} onClick={logout}><LogOut size={17}/><small>{t.logout}</small></button></div></header>
 <div className="layout"><aside className="sidebar"><div className="trip-card"><div className="trip-icon">✦</div><div><strong>{trip.trip.name}</strong><span>{trip.trip.start_date||'日期待定'} {trip.trip.end_date&&`→ ${trip.trip.end_date}`}</span></div></div><nav>{nav.map(([id,Icon,label])=><button className={view===id?'active':''} onClick={()=>setView(id)} key={id}><Icon size={18}/>{label}{id==='planning'&&trip.ideas.length?<b>{trip.ideas.length}</b>:null}</button>)}</nav><div className="sidebar-bottom"><button onClick={()=>{navigator.clipboard?.writeText(trip.trip.invite_code);flash(`${t.invite} ${trip.trip.invite_code}`)}}><Users size={17}/>{t.invite}<code>{trip.trip.invite_code}</code></button><button onClick={()=>{localStorage.removeItem('tripId');localStorage.removeItem('memberId');setTrip(null);loadTrips();}}><Settings size={17}/>{t.switchTrip}</button></div></aside><main className="content">{notice&&<div className="toast"><Check size={16}/>{notice}</div>}{view==='overview'&&<Overview trip={trip} t={t} setView={setView} aiResult={aiResult} setAiResult={setAiResult} refresh={refresh} flash={flash} busy={busy} generate={async()=>{setBusy(true);try{const r=await api(`/trips/${trip.trip.id}/ai/plan`,{method:'POST'});setAiResult(r.result);if(r.provider==='unavailable'){flash('目前無法連線到 AI 服務，暫時無法自動整理');}else if(r.provider==='guide'){flash('先新增幾個想去的地方再來整理');}else{flash('找到可以成行的方案！');}}catch{flash('目前無法連線到 AI 服務，暫時無法自動整理');}finally{setBusy(false)}}}/>} {view==='people'&&<People trip={trip} t={t} memberId={activeMemberId} refresh={refresh} flash={flash}/>} {view==='planning'&&<Planning trip={trip} memberId={activeMemberId} lang={lang} refresh={refresh} flash={flash}/>} {view==='days'&&<Days trip={trip} t={t} refresh={refresh} flash={flash}/>} {view==='files'&&<Files trip={trip} t={t} memberId={activeMemberId} isOwner={currentMember?.role==='owner'} refresh={refresh} flash={flash}/>} {view==='budget'&&<Budget trip={trip} t={t} refresh={refresh} flash={flash}/>}</main></div></div>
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

function OnboardingScreen({user,onDone,flash}:any){
  const [fillNow,setFillNow]=useState(false);
  const [values,setValues]=useState<any>({});
  const [custom,setCustom]=useState<any>({});
  const [wMin,setWMin]=useState(3000);
  const [wMax,setWMax]=useState(12000);
  const [wOcc,setWOcc]=useState(20000);
  const [saving,setSaving]=useState(false);
  const skip=async()=>{setSaving(true);try{const r=await api('/me/onboarding-skip',{method:'POST'});onDone(r.user);}catch{flash('操作失敗');}finally{setSaving(false);}};
  const saveProfile=async()=>{setSaving(true);try{const r=await api('/me/profile',{method:'PUT',body:JSON.stringify({constraints:buildConstraintRows(values,custom),walking_min:wMin,walking_max:wMax,walking_occasional_max:wOcc})});onDone(r.user);}catch{flash('儲存失敗');}finally{setSaving(false);}};
  return <div className="welcome"><div className={fillNow?'welcome-panel wide':'welcome-panel'}>
    <div className="brand large"><div className="brandmark">旅</div><div><strong>旅伴</strong><span>Hi, {user?.name}</span></div></div>
    <h1>先設定你平常的旅遊偏好嗎？</h1>
    <p className="muted">設定一次「個人通例」後，未來每次建立或加入旅程都會自動帶入（例如飲食禁忌、每天步行量、住宿交通習慣），到時只需微調即可。</p>
    {!fillNow?<div className="onboarding-actions">
      <button className="primary full" disabled={saving} onClick={()=>setFillNow(true)}><HeartHandshake size={18}/>現在填寫個人通例</button>
      <button className="secondary full" disabled={saving} onClick={skip}>先不填寫，直接進入旅程</button>
      <small className="muted">之後隨時可點擊右上角頭像編輯個人資訊與通例。</small>
    </div>:<>
      <PersonalProfileFields values={values} setValues={setValues} custom={custom} setCustom={setCustom} wMin={wMin} setWMin={setWMin} wMax={wMax} setWMax={setWMax} wOcc={wOcc} setWOcc={setWOcc}/>
      <div className="onboarding-actions row">
        <button className="secondary" disabled={saving} onClick={skip}>先略過</button>
        <button className="primary" disabled={saving} onClick={saveProfile}><Check size={17}/>儲存個人通例並開始</button>
      </div>
    </>}
  </div></div>;
}

function ProfileModal({user,onUpdated,onClose,flash}:any){
  const [name,setName]=useState(user?.name||'');
  const [values,setValues]=useState<any>({});
  const [custom,setCustom]=useState<any>({});
  const [wMin,setWMin]=useState(3000);
  const [wMax,setWMax]=useState(12000);
  const [wOcc,setWOcc]=useState(20000);
  const [loaded,setLoaded]=useState(false);
  const [saving,setSaving]=useState(false);
  useEffect(()=>{
    api('/me/profile').then((d:any)=>{
      const rows=d.constraints||[];
      const meta=readConstraintMeta(rows);
      setValues(initialConstraintValues(rows));
      setCustom(customConstraintValues(rows));
      if(meta.walking_min!=null)setWMin(meta.walking_min);
      if(meta.walking_max!=null)setWMax(meta.walking_max);
      if(meta.walking_occasional_max!=null)setWOcc(meta.walking_occasional_max);
      setLoaded(true);
    }).catch(()=>setLoaded(true));
  },[]);
  const save=async()=>{
    setSaving(true);
    try{
      if(name.trim()&&name.trim()!==user?.name){
        await api('/me',{method:'PATCH',body:JSON.stringify({name:name.trim()})});
      }
      const r=await api('/me/profile',{method:'PUT',body:JSON.stringify({constraints:buildConstraintRows(values,custom),walking_min:wMin,walking_max:wMax,walking_occasional_max:wOcc})});
      onUpdated(r.user);
      onClose();
    }catch{flash('儲存個人通例失敗');}finally{setSaving(false);}
  };
  return <div className="modal-backdrop"><div className="modal-card modal-wide">
    <div className="modal-head"><div><h3>個人資訊與旅遊通例</h3><p className="muted">這裡的設定會自動帶入你之後建立或加入的每一趟旅程。</p></div><button className="icon-btn" onClick={onClose}>✕</button></div>
    <label>我的顯示名稱<input value={name} onChange={e=>setName(e.target.value)} placeholder="讓家人認得你"/></label>
    {loaded?<PersonalProfileFields values={values} setValues={setValues} custom={custom} setCustom={setCustom} wMin={wMin} setWMin={setWMin} wMax={wMax} setWMax={setWMax} wOcc={wOcc} setWOcc={setWOcc}/>:<p className="muted">載入個人通例中…</p>}
    <div className="modal-actions"><button className="secondary" onClick={onClose}>取消</button><button className="primary" disabled={saving} onClick={save}><Check size={16}/>儲存個人資訊與通例</button></div>
  </div></div>;
}

function Welcome({t,lang,setLang,user,myTrips,onOpenProfile,onSelectTrip,onCreated,onLogout,flash}:any){
  const hasDefaultTrip=myTrips?.some((tr:any)=>tr.name==='廣島家族旅行');
  const [mode,setMode]=useState('create');
  const [name,setName]=useState(hasDefaultTrip?'':'廣島家族旅行');
  const [person,setPerson]=useState(user?.name||'');
  const [code,setCode]=useState('');
  const [destination,setDestination]=useState(hasDefaultTrip?'':'廣島 Hiroshima');
  const [startDate,setStartDate]=useState('');
  const [endDate,setEndDate]=useState('');
  const [dateConfirmed,setDateConfirmed]=useState(false);
  useEffect(()=>{
    if(myTrips?.some((tr:any)=>tr.name==='廣島家族旅行')){
      setName(prev=>prev==='廣島家族旅行'?'':prev);
      setDestination(prev=>prev==='廣島 Hiroshima'?'':prev);
    }
  },[myTrips]);
  const submit=async()=>{try{const r=mode==='create'?await api('/trips',{method:'POST',body:JSON.stringify({name,destination,start_date:startDate,end_date:endDate,date_status:dateConfirmed?'confirmed':'pending',member_name:person})}):await api('/join',{method:'POST',body:JSON.stringify({invite_code:code,member_name:person})});onCreated(r)}catch(e){flash('請檢查資料或邀請碼')}};
  return <div className="welcome"><div className="welcome-panel"><div className="welcome-top-row"><div className="brand large"><div className="brandmark">旅</div><div><strong>{t.brand}</strong><span>{user?.name}</span></div></div><button className="avatar" title="編輯個人資訊與旅遊通例" onClick={onOpenProfile}>{user?.name?.slice(0,1)||'我'}</button></div><h1>{t.tag}</h1>{myTrips?.length>0&&<div className="my-trips-box"><div className="eyebrow">{t.myTrips}</div>{myTrips.map((tr:any)=><button key={tr.id} className="trip-pick-btn" onClick={()=>onSelectTrip(tr)}><div><strong>{tr.name}</strong><small>{tr.destination} · {tr.role==='owner'?'發起人':'家人'}</small></div><ChevronRight size={17}/></button>)}</div>}<div className="mode-tabs"><button className={mode==='create'?'selected':''} onClick={()=>setMode('create')}>{t.create}</button><button className={mode==='join'?'selected':''} onClick={()=>setMode('join')}>{t.join}</button></div>{mode==='create'?<><label>旅程名稱<input value={name} onChange={e=>setName(e.target.value)} placeholder="例如：廣島家族旅行"/></label><label>目的地<input value={destination} onChange={e=>setDestination(e.target.value)} placeholder="例如：廣島 Hiroshima"/></label><div className="date-row"><label>旅程開始日<input type="date" value={startDate} onChange={e=>setStartDate(e.target.value)}/></label><label>旅程結束日<input type="date" value={endDate} onChange={e=>setEndDate(e.target.value)}/></label></div>{startDate&&endDate&&<label className="sync-toggle"><input type="checkbox" checked={dateConfirmed} onChange={e=>setDateConfirmed(e.target.checked)}/><span>已確定出遊日期（成員不需再填寫日期行事曆）</span></label>}</>:<label>{t.invite}<input value={code} onChange={e=>setCode(e.target.value)} placeholder="例如 ABC123"/></label>}<label>在旅程中的稱呼<input value={person} onChange={e=>setPerson(e.target.value)} placeholder="讓家人知道是誰"/></label><button className="primary full" onClick={submit}><HeartHandshake size={18}/>{mode==='create'?t.create:t.join}<ChevronRight size={18}/></button><div className="welcome-foot"><button className="text-btn" onClick={()=>setLang(lang==='zh'?'en':'zh')}><Globe2 size={15}/> {lang==='zh'?'English':'繁體中文'}</button><button className="text-btn" onClick={onOpenProfile}>個人通例</button><button className="text-btn" onClick={onLogout}><LogOut size={15}/> {t.logout}</button></div></div></div>;
}

function Header({eyebrow,title,desc,action}:any){return <div className="page-header"><div>{eyebrow&&<div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{desc&&<p>{desc}</p>}</div>{action}</div>}
function Stat({label,value,icon:Icon}:any){return <div className="stat"><Icon size={18}/><span>{label}<strong>{value}</strong></span></div>}
const AI_QUEUE_LINES=[
  '正在翻閱大家的願望清單…',
  '正在避開過敏與絕對禁忌…',
  '正在計算長輩走得動的步數…',
  '正在進行（電）腦內風暴…',
  '正在規劃全家行軍路線…',
  '正在偵查排隊地雷區…',
  '正在拆除行程未爆彈…',
  '正在計算沿途糖分與熱量…',
  '正在幫荷包君做心理建設…',
  '正在尋找大家都點頭的折衷方案…',
  '正在確認洗手間與休息點密度…',
];

function Overview({trip,t,setView,aiResult,setAiResult,refresh,flash,busy,generate}:any){
  const pendingStay=trip.members.filter((m:any)=>m.participation_status==='stay_requested').length;
  const dateLabel=trip.trip.date_status==='confirmed'?'已確定日期':'日期討論中';
  const [queueIdx,setQueueIdx]=useState(0);
  const [editingAi,setEditingAi]=useState(false);
  const [aiDraft,setAiDraft]=useState(aiResult||'');
  useEffect(()=>{setAiDraft(aiResult||'');},[aiResult]);
  useEffect(()=>{
    if(!busy){setQueueIdx(0);return;}
    const timer=setInterval(()=>setQueueIdx(i=>(i+1)%AI_QUEUE_LINES.length),1800);
    return ()=>clearInterval(timer);
  },[busy]);
  const saveAiEdit=async()=>{
    await api(`/trips/${trip.trip.id}/ai/latest`,{method:'PUT',body:JSON.stringify({result:aiDraft})});
    setAiResult(aiDraft);
    setEditingAi(false);
    await refresh();
    flash('已儲存微調後的整理內容');
  };
  return <>
    <Header eyebrow="旅程總覽" title={trip.trip.name} desc={`${trip.trip.destination} · ${trip.trip.start_date||'日期待定'}${trip.trip.end_date?` 至 ${trip.trip.end_date}`:''}（${dateLabel}）`} action={<button className="primary" onClick={generate} disabled={busy}><Sparkles size={17}/>{busy?'整理中…':t.generate}</button>}/>
    <div className="stats"><Stat label="成員" value={trip.members.length} icon={Users}/><Stat label="想法" value={trip.ideas.length} icon={Lightbulb}/><Stat label="行程日" value={trip.days.length} icon={CalendarDays}/><Stat label="預算項目" value={trip.budgets.length} icon={Wallet}/></div>
    {pendingStay>0&&<div className="best-dates-box" style={{marginBottom:14}}><strong>有 {pendingStay} 位成員因時間無法配合，申請續留群組</strong><button className="text-btn" onClick={()=>setView('people')}>前往審核</button></div>}
    <div className="grid-two">
      <section className="panel hero-panel"><div className="panel-title"><div><span className="section-kicker">共識工作區</span><h2>先把每個人的想法放進來</h2></div><HeartHandshake size={23}/></div><p>不用一次決定完整行程。先填偏好、貼上看到的景點，再讓 AI 幫忙整理相同點與需要討論的地方。</p><div className="quick-actions"><button onClick={()=>setView('people')}><Users size={18}/><span>填寫家人偏好<small>步行量、預算、日期</small></span><ChevronRight size={17}/></button><button onClick={()=>setView('planning')}><Lightbulb size={18}/><span>加入旅遊想法與討論<small>貼上連結、評分或排草案</small></span><ChevronRight size={17}/></button></div></section>
      <section className="panel ai-panel">
        <div className="panel-title">
          <div><span className="section-kicker">行程小幫手</span><h2>最新整理</h2></div>
          <div className="file-actions">
            {aiResult&&!busy&&!editingAi&&<button type="button" className="secondary" onClick={()=>{setAiDraft(aiResult);setEditingAi(true);}}><Pencil size={14}/>微調／刪減</button>}
            <Sparkles size={22}/>
          </div>
        </div>
        {busy?<div className="ai-queue-box">
          <div className="ai-spinner-ring"/>
          <strong>{AI_QUEUE_LINES[queueIdx]}</strong>
          <div className="ai-indeterminate-bar"><span/></div>
          <small className="muted">AI 正在整理全員條件，完成後會為您找到最適合的方案</small>
        </div>:editingAi?<div className="ai-edit-box">
          <textarea className="ai-textarea" rows={11} value={aiDraft} onChange={e=>setAiDraft(e.target.value)} placeholder="可直接修改內容，或刪除已經協調好的待討論事項…"/>
          <div className="modal-actions">
            <button type="button" className="secondary" onClick={()=>setEditingAi(false)}>取消</button>
            <button type="button" className="primary" onClick={saveAiEdit}><Check size={16}/>儲存微調</button>
          </div>
        </div>:aiResult?<div className="ai-result">{aiResult}</div>:<div className="empty"><Sparkles size={25}/><p>收集一些偏好與想法後，AI 會在這裡整理共識、衝突與行程草案。</p><button className="secondary" onClick={generate}><Sparkles size={16}/>開始整理</button></div>}
      </section>
    </div>
    <section className="panel next-panel"><div><span className="section-kicker">下一步</span><h2>讓這趟旅行逐漸成形</h2></div><div className="progress"><span style={{width:`${Math.min(100,20+trip.members.length*10+trip.ideas.length*8)}%`}}/></div><p>{trip.ideas.length?`已收集 ${trip.ideas.length} 個想法，繼續邀請家人補上偏好。`:'先邀請家人加入，讓每個人的聲音都有位置。'}</p></section>
  </>;
}

function Files({trip,t,memberId,isOwner,refresh,flash}:any){
  const [pendingDoc,setPendingDoc]=useState<{id:string;filename:string}|null>(null);
  const [choice,setChoice]=useState<'trip_shared'|'private'>('trip_shared');
  const [bkCat,setBkCat]=useState<'all'|'flight'|'lodging'|'ticket'>('all');
  const [showAddBk,setShowAddBk]=useState(false);
  const [editingBkId,setEditingBkId]=useState<string|null>(null);
  const [bk,setBk]=useState({category:'flight',title:'',booking_date:'',end_date:'',booking_time:'',location:'',party_size:'',reference_code:'',notes:''});
  const [editingDocId,setEditingDocId]=useState<string|null>(null);
  const [docSummaryDraft,setDocSummaryDraft]=useState('');
  const hasAnalyzing=trip.documents.some((d:any)=>String(d.summary||'').startsWith('正在由 AI 背景'));
  useEffect(()=>{
    if(!hasAnalyzing)return;
    const timer=setTimeout(()=>refresh(),3000);
    return ()=>clearTimeout(timer);
  },[hasAnalyzing,trip.documents]);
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
  const reanalyze=async(d:any)=>{
    await api(`/trips/${trip.trip.id}/documents/${d.id}/analyze`,{method:'POST'});
    await refresh();
    flash('已開始 AI 背景分析，稍後自動更新結果');
  };
  const saveBooking=async()=>{
    if(!bk.title.trim())return;
    if(editingBkId){
      await api(`/trips/${trip.trip.id}/bookings/${editingBkId}`,{method:'PUT',body:JSON.stringify(bk)});
      flash('已更新並校正預訂紀錄');
    }else{
      await api(`/trips/${trip.trip.id}/bookings`,{method:'POST',body:JSON.stringify(bk)});
      flash('已新增預訂紀錄');
    }
    setBk({category:'flight',title:'',booking_date:'',end_date:'',booking_time:'',location:'',party_size:'',reference_code:'',notes:''});
    setEditingBkId(null);
    setShowAddBk(false);
    await refresh();
  };
  const startEditBooking=(b:any)=>{
    setEditingBkId(b.id);
    setBk({category:b.category||'flight',title:b.title||'',booking_date:b.booking_date||'',end_date:b.end_date||'',booking_time:b.booking_time||'',location:b.location||'',party_size:b.party_size||'',reference_code:b.reference_code||'',notes:b.notes||''});
    setShowAddBk(true);
  };
  const saveDocSummary=async(docId:string)=>{
    await api(`/trips/${trip.trip.id}/documents/${docId}`,{method:'PATCH',body:JSON.stringify({summary:docSummaryDraft})});
    setEditingDocId(null);
    await refresh();
    flash('已更新文件摘要');
  };
  const removeBooking=async(id:string)=>{
    await api(`/trips/${trip.trip.id}/bookings/${id}`,{method:'DELETE'});
    await refresh();
    flash('已刪除預訂紀錄');
  };
  const bookingsList=(trip.bookings||[]).filter((b:any)=>bkCat==='all'||b.category===bkCat);
  const bkLabel:any={flight:'班機',lodging:'住宿',ticket:'門票／票券',other:'其他預訂'};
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
  <section className="panel bookings-summary-panel" style={{marginBottom:16}}>
    <div className="panel-title">
      <div><span className="section-kicker">BOOKING SUMMARY</span><h2>已預訂班機／住宿／票券總覽</h2><p className="muted">上傳訂單確認信後會自動整理日期、時間、地點、人數與訂單編號，也可手動補登。</p></div>
      <button type="button" className="secondary" onClick={()=>{setEditingBkId(null);setBk({category:'flight',title:'',booking_date:'',end_date:'',booking_time:'',location:'',party_size:'',reference_code:'',notes:''});setShowAddBk(!showAddBk);}}><Plus size={15}/>手動補登</button>
    </div>
    <div className="questionnaire-tabs" style={{marginBottom:12}}>
      {[['all','全部'],['flight','班機'],['lodging','住宿'],['ticket','門票／票券']].map(([k,lbl])=>(
        <button key={k} type="button" className={bkCat===k?'active':''} onClick={()=>setBkCat(k as any)}>
          {lbl} ({k==='all'?(trip.bookings||[]).length:(trip.bookings||[]).filter((x:any)=>x.category===k).length})
        </button>
      ))}
    </div>
    {showAddBk&&<div className="booking-add-box">
      <div className="date-row">
        <label>類型<select value={bk.category} onChange={e=>setBk({...bk,category:e.target.value})}><option value="flight">班機</option><option value="lodging">住宿</option><option value="ticket">門票／票券</option><option value="other">其他</option></select></label>
        <label>項目名稱<input value={bk.title} onChange={e=>setBk({...bk,title:e.target.value})} placeholder="例如：華航 CI112 去程／格蘭比亞飯店"/></label>
        <label>人數<input value={bk.party_size} onChange={e=>setBk({...bk,party_size:e.target.value})} placeholder="例如：4人"/></label>
      </div>
      <div className="date-row">
        <label>日期<input type="date" value={bk.booking_date} onChange={e=>setBk({...bk,booking_date:e.target.value})}/></label>
        <label>結束／退房日<input type="date" value={bk.end_date} onChange={e=>setBk({...bk,end_date:e.target.value})}/></label>
        <label>時間<input value={bk.booking_time} onChange={e=>setBk({...bk,booking_time:e.target.value})} placeholder="例如：08:15–11:35"/></label>
      </div>
      <div className="date-row">
        <label>地點／航廈／地址<input value={bk.location} onChange={e=>setBk({...bk,location:e.target.value})} placeholder="例如：桃園 T2 → 廣島機場"/></label>
        <label>訂單編號<input value={bk.reference_code} onChange={e=>setBk({...bk,reference_code:e.target.value})} placeholder="選填"/></label>
        <label>重要備註<input value={bk.notes} onChange={e=>setBk({...bk,notes:e.target.value})} placeholder="選填"/></label>
      </div>
      <div className="modal-actions"><button type="button" className="secondary" onClick={()=>{setShowAddBk(false);setEditingBkId(null);}}>取消</button><button type="button" className="primary" onClick={saveBooking}><Check size={15}/>{editingBkId?'儲存校正':'儲存預訂'}</button></div>
    </div>}
    {bookingsList.length?<div className="bookings-grid">
      {bookingsList.map((b:any)=><article className="booking-card" key={b.id}>
        <div className="booking-card-head">
          <span className="booking-cat-pill">{bkLabel[b.category]||'預訂'}</span>
          <strong>{b.title}</strong>
          <div className="file-actions">
            <button type="button" className="icon-btn" title="編輯校正" onClick={()=>startEditBooking(b)}><Pencil size={14}/></button>
            <button type="button" className="icon-btn" title="刪除" onClick={()=>removeBooking(b.id)}><Trash2 size={14}/></button>
          </div>
        </div>
        <div className="booking-kv">
          <div><small>日期</small><span>{b.booking_date||'未填'}{b.end_date?` → ${b.end_date}`:''}</span></div>
          <div><small>時間</small><span>{b.booking_time||'未填'}</span></div>
          <div><small>人數</small><span>{b.party_size||'未填'}</span></div>
          <div><small>地點</small><span>{b.location||'未填'}</span></div>
          <div><small>訂單編號</small><span>{b.reference_code||'—'}</span></div>
          {b.notes&&<div><small>備註</small><span>{b.notes}</span></div>}
        </div>
        <div className="booking-foot">
          <small className={b.created_by==='AI 自動整理'?'ai-check-tag':'manual-tag'}>{b.created_by==='AI 自動整理'?'AI 自動整理（請核對，點右上角鉛筆可校正）':b.created_by||'手動登錄'}</small>
        </div>
      </article>)}
    </div>:<p className="muted" style={{margin:0}}>尚無已整理的班機／住宿／票券資訊；上傳確認信 PDF 後會自動整理到此區。</p>}
  </section>
  <section className="panel file-panel"><div className="file-head"><FileText size={20}/><div><h2>旅程文件</h2><p>支援 PDF、JPG、PNG、WebP；可隨時切換僅自己可見或共享給家人。</p></div></div>
  {trip.documents.length?trip.documents.map((d:any)=>{const canManage=d.uploader_id===memberId||isOwner; const shared=d.visibility==='trip_shared'; const isEditingDoc=editingDocId===d.id; return <div className="file-row" key={d.id}><div className="file-icon"><FileText size={18}/></div><div className="file-meta"><strong>{d.filename}</strong>{isEditingDoc?<div className="doc-edit-inline"><input value={docSummaryDraft} onChange={e=>setDocSummaryDraft(e.target.value)} placeholder="輸入校正後的文件重點摘要"/><button type="button" className="primary" onClick={()=>saveDocSummary(d.id)}>儲存</button><button type="button" className="secondary" onClick={()=>setEditingDocId(null)}>取消</button></div>:<span>{d.summary}</span>}<small className={shared?'vis-badge shared':'vis-badge private'}>{shared?<><Unlock size={12}/> 共享給家人</>:<><Lock size={12}/> 僅自己與發起人可見</>}</small></div><div className="file-actions"><a className="icon-btn" title="檢視／下載" href={`/api/trips/${trip.trip.id}/documents/${d.id}/download`} target="_blank" rel="noreferrer"><Eye size={17}/></a>{canManage&&<button className="icon-btn" title="編輯校正摘要" onClick={()=>{setEditingDocId(d.id);setDocSummaryDraft(d.summary||'');}}><Pencil size={15}/></button>}<button className="icon-btn" title="重新 AI 分析（辨識訂單與更新行程／費用）" onClick={()=>reanalyze(d)}><Sparkles size={15}/></button>{canManage&&<button className="icon-btn" title={shared?'目前為共享給家人（點擊改為僅自己可見）':'目前為僅自己可見（點擊共享給家人）'} onClick={()=>toggleVisibility(d)}>{shared?<Unlock size={16}/>:<Lock size={16}/>}</button>}{canManage&&<button className="icon-btn" title="刪除" onClick={()=>removeDoc(d)}><Trash2 size={16}/></button>}</div></div>}):<div className="empty large-empty"><Upload size={28}/><p>上傳確認信、訂房紀錄或重要文件，需要時可選擇共享給家人。</p><label className="secondary upload">上傳第一份文件<input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={upload} hidden/></label></div>}</section></>;
}

function Budget({trip,t,refresh,flash}:any){
  const activeMembers=trip.members.filter((m:any)=>m.participation_status!=='declined');
  const [splitCount,setSplitCount]=useState<number>(Math.max(1,activeMembers.length));
  const [label,setLabel]=useState('');
  const [amount,setAmount]=useState('');
  const baseCurrency=trip.trip.currency||'TWD';
  const [currency,setCurrency]=useState(baseCurrency);
  const add=async()=>{if(!label||!amount)return;await api(`/trips/${trip.trip.id}/budgets`,{method:'POST',body:JSON.stringify({label,amount:Number(amount),currency})});setLabel('');setAmount('');await refresh();flash('費用項目已加入')};
  const primaryItems=trip.budgets.filter((b:any)=>(b.currency||baseCurrency)===baseCurrency);
  const otherItems=trip.budgets.filter((b:any)=>(b.currency||baseCurrency)!==baseCurrency);
  const total=primaryItems.reduce((s:number,b:any)=>s+Number(b.amount),0);
  const perPerson=Math.round(total/Math.max(1,splitCount));
  const symbol=baseCurrency==='TWD'?'NT$':baseCurrency==='JPY'?'¥':baseCurrency+' ';
  const memberBudgets=activeMembers.map((m:any)=>{
    const rows=trip.constraints?.filter((x:any)=>x.scope==='trip'&&x.member_id===m.id&&x.category==='metadata')||[];
    const meta=readConstraintMeta(rows);
    const max=Number(meta.budget_max)||0;
    return {id:m.id,name:m.name,max,over:max>0&&perPerson>max,diff:max>0?perPerson-max:0};
  }).filter((x:any)=>x.max>0);
  return <>
    <Header eyebrow="費用試算與超支提醒" title={t.budget} desc={`基準幣別：${baseCurrency}。加總共同費用並除以參與人數，即時對照每位家人的預算上限。`}/>
    <div className="budget-layout">
      <section className="panel total-panel">
        <span>預估共同總額（{baseCurrency}）</span>
        <strong>{symbol}{total.toLocaleString()}</strong>
        <div className="split-control">
          <span>分攤人數（自動帶入 {activeMembers.length} 人）</span>
          <div className="split-stepper">
            <button type="button" className="secondary" onClick={()=>setSplitCount(Math.max(1,splitCount-1))}>-</button>
            <input type="number" min="1" max="50" value={splitCount} onChange={e=>setSplitCount(Math.max(1,Number(e.target.value)||1))}/>
            <button type="button" className="secondary" onClick={()=>setSplitCount(splitCount+1)}>+</button>
          </div>
        </div>
        <div className="per-person-box"><span>每人平均預估</span><strong>{symbol}{perPerson.toLocaleString()}</strong></div>
        {otherItems.length>0&&<small>另有 {otherItems.length} 筆外幣項目（暫不跨幣別換算，未來支援匯率時將自動折算為 {baseCurrency}）。</small>}
      </section>
      <section className="panel form-panel">
        <div className="panel-title"><h2>新增費用項目</h2><Wallet size={20}/></div>
        <label>項目<input value={label} onChange={e=>setLabel(e.target.value)} placeholder="例如：機票、住宿、交通、餐費"/></label>
        <div className="date-row">
          <label>金額<input type="number" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="預估總金額"/></label>
          <label>幣別<select value={currency} onChange={e=>setCurrency(e.target.value)}><option value="TWD">TWD</option><option value="JPY">JPY</option><option value="USD">USD</option><option value="EUR">EUR</option></select></label>
        </div>
        <button className="primary full" onClick={add}><Plus size={16}/>加入試算</button>
      </section>
      <section className="panel budget-list">
        <div className="panel-title"><h3>超支提醒（對照家人預算上限）</h3></div>
        {memberBudgets.length?memberBudgets.map((mb:any)=>(
          <div className={mb.over?'overspend-row over':'overspend-row ok'} key={mb.id}>
            <span>{mb.name}（上限 {symbol}{mb.max.toLocaleString()}）</span>
            <strong>{mb.over?`超出 ${symbol}${mb.diff.toLocaleString()}`:'預算內'}</strong>
          </div>
        )):<p className="muted">尚未有成員在「家人偏好」填寫每人預算上限。</p>}
        <hr style={{opacity:.15,margin:'12px 0'}}/>
        {trip.budgets.length?trip.budgets.map((b:any)=><div className="budget-row" key={b.id}><span>{b.label}</span><strong>{b.currency} {Number(b.amount).toLocaleString()}</strong></div>):<div className="empty"><Wallet size={25}/><p>先記下機票、住宿或交通的大概費用，試算每人分攤與是否超支。</p></div>}
      </section>
    </div>
  </>;
}

createRoot(document.getElementById('root')!).render(<App/>);
