import {useMemo, useState} from 'react';
import {AlertTriangle, CheckCircle2, ChevronRight, ExternalLink, Lock, MapPin, Plus, RotateCcw, Search, Sparkles, Trash2, Zap} from 'lucide-react';
import './planning.css';

// Stage B: mock data only. The real API replaces MOCK_CANDIDATES / MOCK_VOTES in stage C.
const STAGES=['candidates','voting','lodging','draft'] as const;
type Stage=typeof STAGES[number];
type Level='must'|'want'|'ok'|'no';
type Candidate={id:string;category:string;name:string;area:string;summary:string;source_url:string;origin:'ai'|'member';verified:boolean;fits:string;conflicts:string;status:'active'|'removed'};
const LEVELS:Level[]=['must','want','ok','no'];
const SCORE:Record<Level,number>={must:3,want:2,ok:1,no:-2};
const CATEGORIES=['restaurant','attraction','activity','other'];

const text:any={
 zh:{eyebrow:'靈感與規劃',title:'行程討論',desc:'先把想去的地方或連結丟進來，大家一起篩選、評分、選住宿與排草案；定案後再轉入「確認行程」。',demo:'提醒：此頁整合了「靈感收件匣（已接後端儲存）」與「4 步驟規劃流程（步驟 2–4 目前為介面示範）」。',
  steps:{candidates:'靈感與候選',voting:'家人評分',lodging:'決定住宿',draft:'草案／修正'},
  cats:{restaurant:'餐廳',attraction:'景點',activity:'活動',other:'其他'},
  levels:{must:'必去',want:'想去',ok:'都可',no:'不想去'},
  search:'AI 搜尋候選',searching:'搜尋中…',source:'來源',verified:'已查證',unverified:'待查證',fits:'適合',conflicts:'注意',remove:'移除',restore:'還原',removed:'已移除',
  addTitle:'自己新增一筆',name:'名稱',area:'區域',url:'參考連結',optional:'選填',add:'新增',byMember:'成員新增',
  lockList:'鎖定清單，進入評分',toLodging:'進入住宿建議',ownerOnly:'只有旅程發起人可以進入下一步',
  progress:'我的進度',score:'合計',split:'分歧：有人必去、有人不想去',notRated:'尚未評分',sortScore:'依總分',sortMine:'我還沒評的優先',
  later:'這一步會在下一段開發。',lodgingHint:'AI 會依大家評分高的地點，建議住宿區域、各住幾晚與交通理由；訂好後在這裡填入地點與日期。',draftHint:'AI 依住宿與地理位置排出逐日草案（三餐、景點、交通方式與時間、注意事項），大家逐日留言後反覆修正，最後由建立者定稿。',
  mockSearch:'示範：接上 AI 後會在這裡搜尋',empty:'這個分類還沒有候選'},
 en:{eyebrow:'PLAN & IDEAS',title:'Plan & Ideas',desc:'Drop in ideas and links, then filter, rate, pick lodging, and draft before confirming the final itinerary.',demo:'Note: Ideas added here are saved to the trip; steps 2–4 are currently an interactive UI preview.',
  steps:{candidates:'Ideas & Options',voting:'Rate',lodging:'Lodging',draft:'Draft & revise'},
  cats:{restaurant:'Food',attraction:'Sights',activity:'Activities',other:'Other'},
  levels:{must:'Must',want:'Want',ok:'Either',no:'Skip'},
  search:'Search with AI',searching:'Searching…',source:'Source',verified:'Verified',unverified:'Unverified',fits:'Fits',conflicts:'Watch out',remove:'Remove',restore:'Restore',removed:'Removed',
  addTitle:'Add one yourself',name:'Name',area:'Area',url:'Link',optional:'optional',add:'Add',byMember:'Added by member',
  lockList:'Lock list and start rating',toLodging:'Continue to lodging',ownerOnly:'Only the trip creator can move to the next step',
  progress:'My progress',score:'Total',split:'Split: someone must go, someone wants to skip',notRated:'Not rated yet',sortScore:'By total',sortMine:'My unrated first',
  later:'This step comes in the next phase.',lodgingHint:'AI suggests where to stay, how many nights, and why, based on top-rated places. Enter the booked place and dates here.',draftHint:'AI drafts each day (meals, sights, transport and time, notes); everyone comments per day and AI revises until the creator finalizes.',
  mockSearch:'Demo: AI search runs here once connected',empty:'No options in this category yet'}
};

const MOCK_CANDIDATES:Candidate[]=[
 {id:'c1',category:'restaurant',name:'示範餐廳：車站旁廣島燒',area:'廣島站周邊',summary:'在地鐵板料理，座位多，可帶小孩。',source_url:'https://example.com/okonomiyaki',origin:'ai',verified:true,fits:'有無蛋選項；離車站近少走路',conflicts:'晚餐時段常需排隊 30 分鐘',status:'active'},
 {id:'c2',category:'restaurant',name:'示範餐廳：宮島牡蠣小屋',area:'宮島',summary:'烤牡蠣與穴子飯。',source_url:'',origin:'ai',verified:false,fits:'海鮮愛好者',conflicts:'有成員標記「貝類：完全不能吃」，需另點其他餐',status:'active'},
 {id:'c3',category:'attraction',name:'示範景點：嚴島神社',area:'宮島',summary:'海上鳥居，退潮可走近。',source_url:'https://example.com/itsukushima',origin:'ai',verified:true,fits:'歷史文化、攝影',conflicts:'需搭船約 10 分鐘',status:'active'},
 {id:'c4',category:'attraction',name:'示範景點：縮景園',area:'廣島市區',summary:'平坦的日式庭園。',source_url:'https://example.com/shukkeien',origin:'ai',verified:true,fits:'少走路、安靜',conflicts:'',status:'active'},
 {id:'c5',category:'activity',name:'示範活動：彌山纜車',area:'宮島',summary:'纜車上山看瀨戶內海。',source_url:'https://example.com/ropeway',origin:'ai',verified:true,fits:'展望、自然',conflicts:'有成員「高處／展望台：盡量避免」',status:'active'},
 {id:'c6',category:'other',name:'阿嬤想去的和菓子店',area:'',summary:'',source_url:'',origin:'member',verified:false,fits:'',conflicts:'',status:'active'}
];
// Seed a couple of other members' votes so totals and split warnings are visible in the demo.
function seedVotes(members:any[],me:string){const others=members.filter(m=>m.id!==me).map(m=>m.id);const v:Record<string,Record<string,Level>>={};const pattern:Level[][]=[['must','no'],['want','want'],['must','ok'],['ok','want'],['no','must'],['want','ok']];MOCK_CANDIDATES.forEach((c,i)=>{v[c.id]={};others.slice(0,2).forEach((id,j)=>{v[c.id][id]=pattern[i][j]})});return v}

export default function Planning({trip,memberId,lang,refresh,flash}:any){
 const p=text[lang]||text.zh;
 const members=trip.members||[];
 const isOwner=members.find((m:any)=>m.id===memberId)?.role==='owner';
 const [stage,setStage]=useState<Stage>('candidates');
 const [step,setStep]=useState<Stage>('candidates');
 const savedIdeas:Candidate[]=(trip.ideas||[]).map((i:any)=>({
  id:'idea-'+i.id,category:'other',name:i.title,area:'',summary:i.notes||'',source_url:i.url||'',
  origin:'member',verified:false,fits:'',conflicts:'',status:'active'
 }));
 const [candidates,setCandidates]=useState<Candidate[]>(MOCK_CANDIDATES);
 const allCandidates=useMemo(()=>[...savedIdeas,...candidates],[trip.ideas,candidates]);
 const [votes,setVotes]=useState(()=>seedVotes(members,memberId));
 const advance=(next:Stage)=>{setStage(next);setStep(next)};
 const reached=STAGES.indexOf(stage);
 return <>
  <div className="page-header"><div><div className="eyebrow">{p.eyebrow}</div><h1>{p.title}</h1><p>{p.desc}</p></div></div>
  <div className="plan-demo">{p.demo}</div>
  <div className="plan-steps">{STAGES.map((s,i)=><button key={s} disabled={i>reached} className={(step===s?'active ':'')+(i<reached?'done':'')} onClick={()=>setStep(s)}><b>{i<reached?<CheckCircle2 size={15}/>:i+1}</b>{p.steps[s]}{i>reached&&<Lock size={13}/>}</button>)}</div>
  {step==='candidates'&&<CandidateStep p={p} trip={trip} refresh={refresh} candidates={allCandidates} setCandidates={setCandidates} isOwner={isOwner} locked={reached>0} memberId={memberId} flash={flash} next={()=>advance('voting')}/>}
  {step==='voting'&&<VotingStep p={p} candidates={allCandidates.filter(c=>c.status==='active')} members={members} memberId={memberId} votes={votes} setVotes={setVotes} isOwner={isOwner} locked={reached>1} next={()=>advance('lodging')}/>}
  {step==='lodging'&&<LaterStep p={p} hint={p.lodgingHint}/>}
  {step==='draft'&&<LaterStep p={p} hint={p.draftHint}/>}
 </>;
}

function NextButton({p,isOwner,label,onClick}:any){return <div className="plan-next">{isOwner?<button className="primary" onClick={onClick}>{label}<ChevronRight size={17}/></button>:<span className="muted">{p.ownerOnly}</span>}</div>}

function CandidateStep({p,trip,refresh,candidates,setCandidates,isOwner,locked,memberId,flash,next}:any){
 const [cat,setCat]=useState('other');const [name,setName]=useState('');const [area,setArea]=useState('');const [url,setUrl]=useState('');
 const inCat=candidates.filter((c:Candidate)=>c.category===cat);const active=inCat.filter((c:Candidate)=>c.status==='active');const removed=inCat.filter((c:Candidate)=>c.status==='removed');
 const setStatus=(id:string,status:string)=>setCandidates((prev:Candidate[])=>prev.map((c:Candidate)=>c.id===id?{...c,status}:c));
 const add=async()=>{
  const n=name.trim();if(!n)return;
  try{
   const r=await fetch(`/api/trips/${trip.trip.id}/ideas`,{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({member_id:memberId,title:n,url:url.trim(),notes:area.trim()})});
   if(r.ok&&refresh){await refresh();flash('想法已加入行程討論');}
  }catch{
   setCandidates((prev:Candidate[])=>[...prev,{id:'m'+Date.now(),category:cat,name:n,area:area.trim(),summary:'',source_url:url.trim(),origin:'member',verified:false,fits:'',conflicts:'',status:'active'}]);
  }
  setName('');setArea('');setUrl('');
 };
 return <>
  <div className="plan-toolbar"><div className="questionnaire-tabs">{CATEGORIES.map(c=><button key={c} type="button" className={cat===c?'active':''} onClick={()=>setCat(c)}>{p.cats[c]}<small>{candidates.filter((x:Candidate)=>x.category===c&&x.status==='active').length}</small></button>)}</div>{isOwner&&!locked&&<button className="secondary" onClick={()=>flash(p.mockSearch)}><Sparkles size={16}/>{p.search}</button>}</div>
  <section className="plan-list">{active.length?active.map((c:Candidate)=><article className="plan-card" key={c.id}>
   <div className="plan-card-head"><h3>{c.name}</h3>{c.verified?<span className="badge ok"><CheckCircle2 size={13}/>{p.verified}</span>:<span className="badge warn"><Search size={13}/>{p.unverified}</span>}</div>
   <div className="plan-meta">{c.area&&<span><MapPin size={13}/>{c.area}</span>}{c.source_url&&<a href={c.source_url} target="_blank" rel="noreferrer"><ExternalLink size={13}/>{p.source}</a>}{c.origin==='member'&&<span>{p.byMember}</span>}</div>
   {c.summary&&<p>{c.summary}</p>}
   {c.fits&&<p className="plan-fits">{p.fits}：{c.fits}</p>}
   {c.conflicts&&<p className="plan-conflict"><AlertTriangle size={13}/>{c.conflicts}</p>}
   {!locked&&<button className="text-btn" onClick={()=>setStatus(c.id,'removed')}><Trash2 size={14}/>{p.remove}</button>}
  </article>):<div className="empty"><p>{p.empty}</p></div>}
  {removed.length>0&&<details className="plan-removed"><summary>{p.removed}（{removed.length}）</summary>{removed.map((c:Candidate)=><div key={c.id}><span>{c.name}</span>{!locked&&<button className="text-btn" onClick={()=>setStatus(c.id,'active')}><RotateCcw size={14}/>{p.restore}</button>}</div>)}</details>}
  </section>
  {!locked&&<section className="panel plan-add"><h3>{p.addTitle}（{p.cats[cat]}）</h3><div className="plan-add-row"><input value={name} onChange={e=>setName(e.target.value)} placeholder={p.name}/><input value={area} onChange={e=>setArea(e.target.value)} placeholder={`${p.area}（${p.optional}）`}/><input value={url} onChange={e=>setUrl(e.target.value)} placeholder={`${p.url}（${p.optional}）`}/><button className="secondary" onClick={add}><Plus size={16}/>{p.add}</button></div></section>}
  {!locked&&<NextButton p={p} isOwner={isOwner} label={p.lockList} onClick={next}/>}
 </>;
}

function VotingStep({p,candidates,members,memberId,votes,setVotes,isOwner,locked,next}:any){
 const [sort,setSort]=useState('score');
 const stats=useMemo(()=>Object.fromEntries(candidates.map((c:Candidate)=>{const v:Record<string,Level>=votes[c.id]||{};const counts:any={must:0,want:0,ok:0,no:0};Object.values(v).forEach(l=>counts[l]++);const score=Object.values(v).reduce((s,l)=>s+SCORE[l],0);return [c.id,{counts,score,split:counts.must>0&&counts.no>0,missing:members.filter((m:any)=>!v[m.id]).map((m:any)=>m.name)}]})),[candidates,votes,members]);
 const mine=candidates.filter((c:Candidate)=>votes[c.id]?.[memberId]).length;
 const rows=[...candidates].sort((a:Candidate,b:Candidate)=>sort==='mine'?(votes[a.id]?.[memberId]?1:0)-(votes[b.id]?.[memberId]?1:0)||stats[b.id].score-stats[a.id].score:stats[b.id].score-stats[a.id].score);
 const vote=(id:string,level:Level)=>setVotes({...votes,[id]:{...(votes[id]||{}),[memberId]:level}});
 return <>
  <div className="plan-toolbar"><strong>{p.progress} {mine}/{candidates.length}</strong><select value={sort} onChange={e=>setSort(e.target.value)}><option value="score">{p.sortScore}</option><option value="mine">{p.sortMine}</option></select></div>
  <section className="plan-list">{rows.map((c:Candidate)=>{const s=stats[c.id];const my=votes[c.id]?.[memberId];return <article className="plan-card" key={c.id}>
   <div className="plan-card-head"><h3>{c.name}</h3><span className="plan-cat">{p.cats[c.category]}</span></div>
   <div className="vote-row">{LEVELS.map(l=><button key={l} disabled={locked} className={`vote-btn ${l}${my===l?' selected':''}`} onClick={()=>vote(c.id,l)}>{p.levels[l]}</button>)}</div>
   <div className="plan-meta"><span>{p.score} {s.score}</span>{LEVELS.map(l=><span key={l}>{p.levels[l]} {s.counts[l]}</span>)}</div>
   {s.split&&<p className="plan-conflict"><Zap size={13}/>{p.split}</p>}
   {s.missing.length>0&&<p className="muted small">{p.notRated}：{s.missing.join('、')}</p>}
  </article>})}</section>
  {!locked&&<NextButton p={p} isOwner={isOwner} label={p.toLodging} onClick={next}/>}
 </>;
}

function LaterStep({p,hint}:any){return <section className="panel plan-later"><Lock size={22}/><div><h3>{p.later}</h3><p>{hint}</p></div></section>}
