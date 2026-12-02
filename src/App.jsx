import React,{useState,useEffect,useCallback} from 'react';
import {LayoutDashboard,ListChecks,CalendarDays,History,BarChart3,Settings as Gear,Plus,Pencil,Trash2} from 'lucide-react';
import {BarChart,Bar,LineChart,Line,XAxis,YAxis,Tooltip,ResponsiveContainer,CartesianGrid} from 'recharts';
const api=window.daylog,pad=n=>String(n).padStart(2,'0'),ymd=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const P=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)},add=(s,n)=>{const d=P(s);d.setDate(d.getDate()+n);return ymd(d)};
const pct=(d,t)=>t?Math.round(100*d/t):null,DAYS=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const ReloadCtx=React.createContext(0);
function Bar1({v}){return <div className="bar"><i style={{width:(v||0)+'%'}}/></div>}
function Modal({task,onClose}){const t0=ymd(new Date());const [f,setF]=useState(task||{title:'',category:'',priority:'',recurrence_type:'none',weekdays:'',start_date:t0,end_date:''});const [err,setErr]=useState('');
const set=(k,v)=>setF(x=>({...x,[k]:v}));const wd=(f.weekdays||'').split(',').filter(Boolean);
const tog=i=>set('weekdays',(wd.includes(String(i))?wd.filter(x=>x!==String(i)):[...wd,String(i)]).sort().join(','));
const save=async e=>{e.preventDefault();try{await api.saveTask({...f,priority:f.priority||null,end_date:f.end_date||null});onClose(true)}catch(x){setErr(x.message.replace(/^.*Error: /,''))}};
return <div className="modal"><form onSubmit={save}><h2>{task?'Edit task':'New task'}</h2>
<input autoFocus placeholder="Task name" value={f.title} onChange={e=>set('title',e.target.value)}/>
<div className="row"><input placeholder="Category (optional)" value={f.category||''} onChange={e=>set('category',e.target.value)}/>
<select value={f.priority||''} onChange={e=>set('priority',e.target.value)}><option value="">No priority</option><option>Low</option><option>Medium</option><option>High</option></select></div>
<div className="row"><select value={f.recurrence_type} onChange={e=>set('recurrence_type',e.target.value)}><option value="none">Once</option><option value="daily">Every day</option><option value="weekly">Every week</option><option value="weekdays">Selected weekdays</option><option value="monthly">Monthly</option><option value="custom">Every N days</option></select>
<label>{f.recurrence_type==='none'?'Date':'Starts'} <input type="date" value={f.start_date} onChange={e=>set('start_date',e.target.value)}/></label></div>
{f.recurrence_type==='weekdays'&&<div className="row">{DAYS.map((d,i)=><label key={d}><input type="checkbox" checked={wd.includes(String(i))} onChange={()=>tog(i)}/> {d}</label>)}</div>}
{f.recurrence_type==='custom'&&<label>Repeat every <input type="number" min="1" style={{width:70}} value={f.weekdays||''} onChange={e=>set('weekdays',e.target.value)}/> days</label>}
{!['none'].includes(f.recurrence_type)&&<label>Ends (optional) <input type="date" value={f.end_date||''} onChange={e=>set('end_date',e.target.value)}/></label>}
{err&&<div className="err">{err}</div>}<div className="row" style={{justifyContent:'flex-end'}}><button type="button" className="btn" onClick={()=>onClose(false)}>Cancel</button><button className="btn pri">Save task</button></div></form></div>}
function DayList({date,onChange}){const [rows,setRows]=useState([]);const [q,setQ]=useState('');const [st,setSt]=useState('all');const [cat,setCat]=useState('');
const load=useCallback(()=>api.day(date).then(setRows),[date]);useEffect(()=>{load()},[load]);
const tog=async(r)=>{await api.toggle({id:r.id,done:r.status!=='completed'});load();onChange&&onChange()};
const cats=[...new Set(rows.map(r=>r.category).filter(Boolean))];
const vis=rows.filter(r=>r.title.toLowerCase().includes(q.toLowerCase())&&(st==='all'||r.status===st)&&(!cat||r.category===cat));
return <div><div className="row" style={{marginBottom:8}}><input placeholder="Search" value={q} onChange={e=>setQ(e.target.value)}/><select value={st} onChange={e=>setSt(e.target.value)}><option value="all">All</option><option value="pending">Pending</option><option value="completed">Completed</option></select>
<select value={cat} onChange={e=>setCat(e.target.value)}><option value="">All categories</option>{cats.map(c=><option key={c}>{c}</option>)}</select></div>
{vis.length===0&&<p className="mut">{rows.length?'No tasks match these filters.':'No tasks on this day.'}</p>}
{vis.map(r=><div key={r.id} className={'task '+(r.status==='completed'?'done':'')}><input type="checkbox" aria-label={r.title} checked={r.status==='completed'} onChange={()=>tog(r)}/><span className="t">{r.title}</span>{r.category&&<span className="tag">{r.category}</span>}{r.priority&&<span className="tag">{r.priority}</span>}{r.source_occurrence_id&&<span className="tag">carried</span>}</div>)}</div>}
function Summary({date,k}){const [r,setR]=useState({total:0,done:0});useEffect(()=>{api.range({from:date,to:date}).then(x=>setR(x[0]||{total:0,done:0}))},[date,k]);
const p=pct(r.done,r.total);return <><div className="stats"><div className="box stat"><b>{r.total}</b>Total</div><div className="box stat"><b>{r.done||0}</b>Completed</div><div className="box stat"><b>{r.total-(r.done||0)}</b>Pending</div><div className="box stat"><b>{p===null?'–':p+'%'}</b>Done</div></div><Bar1 v={p}/></>}
function Notes({date}){const [n,setN]=useState({accomplishment:'',improvement:''});const [saved,setS]=useState(false);useEffect(()=>{api.getNote(date).then(setN);setS(false)},[date]);
return <div className="box"><h2>Daily notes</h2><label>What did I accomplish today?<textarea value={n.accomplishment||''} onChange={e=>setN({...n,accomplishment:e.target.value})}/></label><label>What could I improve tomorrow?<textarea value={n.improvement||''} onChange={e=>setN({...n,improvement:e.target.value})}/></label>
<div className="row" style={{marginTop:8}}><button className="btn" onClick={async()=>{await api.saveNote({...n,date});setS(true)}}>Save notes</button>{saved&&<span className="mut">Saved</span>}</div></div>}
function Dashboard({clock,openNew}){const [now,setNow]=useState(new Date());const [k,setK]=useState(0);const [cl,setCl]=useState([]);
useEffect(()=>{const i=setInterval(()=>setNow(new Date()),1000);return()=>clearInterval(i)},[]);const loadC=()=>api.carryList().then(setCl);useEffect(()=>{loadC()},[k]);
const h=now.getHours(),g=h<12?'Good morning':h<18?'Good afternoon':'Good evening',date=ymd(now);
return <><div className="row between"><div><h1>{g}</h1><div className="mut">{now.toLocaleDateString(undefined,{weekday:'long',year:'numeric',month:'long',day:'numeric'})}</div></div>
<div className="row"><b style={{fontSize:22}}>{now.toLocaleTimeString([],{hour12:clock==='12',hour:'2-digit',minute:'2-digit',second:'2-digit'})}</b><button className="btn pri" onClick={openNew}><Plus size={14}/> Quick add task</button></div></div><br/>
{cl.length>0&&<div className="box alert"><b>Do you want to carry your unfinished tasks forward to tomorrow?</b><div className="mut">{cl.length} unfinished: {cl.slice(0,4).map(c=>c.title).join(', ')}{cl.length>4?'…':''}</div><div className="row" style={{marginTop:8}}>
<button className="btn pri" onClick={async()=>{await api.carry();setK(k+1)}}>Yes, carry forward</button><button className="btn" onClick={async()=>{for(const d of new Set(cl.map(c=>c.scheduled_date)))await api.dismissCarry(d);setK(k+1)}}>No, leave them pending</button></div></div>}
<Summary date={date} k={k}/><div className="box" style={{marginTop:16}}><h2>Today</h2><DayList key={k} date={date} onChange={()=>setK(x=>x+1)}/></div><Notes date={date}/></>}
function Tasks({reload}){const [ts,setTs]=useState([]);const [m,setM]=useState(null);const load=()=>api.tasks().then(setTs);useEffect(()=>{load()},[]);
const desc=t=>({none:'Once on '+t.start_date,daily:'Every day',weekly:'Every week',monthly:'Monthly',custom:`Every ${t.weekdays} days`,weekdays:(t.weekdays||'').split(',').map(i=>DAYS[i]).join(', ')})[t.recurrence_type]||'';
return <><div className="row between"><h1>My Tasks</h1><button className="btn pri" onClick={()=>setM({})}><Plus size={14}/> New task</button></div><div className="box">
{ts.length===0&&<p className="mut">No tasks yet. Add one to get started.</p>}
{ts.map(t=><div className="task" key={t.id}><span className="t">{t.title}<div className="mut">{desc(t)}</div></span>{t.category&&<span className="tag">{t.category}</span>}{t.priority&&<span className="tag">{t.priority}</span>}
<button className="ic" aria-label="Edit" onClick={()=>setM(t)}><Pencil size={15}/></button><button className="ic" aria-label="Delete" onClick={async()=>{if(confirm(`Delete "${t.title}"? Past history is kept.`)){await api.deleteTask(t.id);load()}}}><Trash2 size={15}/></button></div>)}</div>
{m&&<Modal task={m.id?m:null} onClose={s=>{setM(null);if(s)load()}}/>}</>}
function Cal({history}){const [mo,setMo]=useState(()=>{const d=new Date();return new Date(d.getFullYear(),d.getMonth(),1)});const [sel,setSel]=useState(ymd(new Date()));const [data,setData]=useState({});const [k,setK]=useState(0);
const first=ymd(mo),last=ymd(new Date(mo.getFullYear(),mo.getMonth()+1,0));useEffect(()=>{api.range({from:first,to:last}).then(r=>setData(Object.fromEntries(r.map(x=>[x.date,x]))))},[first,k]);
const cells=[...Array(mo.getDay()).fill(null),...Array(P(last).getDate()).fill(0).map((_,i)=>add(first,i))],today=ymd(new Date());
return <><div className="row between"><h1>{history?'History':'Calendar'}</h1><div className="row"><button className="btn" onClick={()=>setMo(new Date(mo.getFullYear(),mo.getMonth()-1,1))}>‹</button><b>{mo.toLocaleDateString(undefined,{month:'long',year:'numeric'})}</b><button className="btn" onClick={()=>setMo(new Date(mo.getFullYear(),mo.getMonth()+1,1))}>›</button></div></div><br/>
<div className="cal">{DAYS.map(d=><div key={d} className="mut">{d}</div>)}{cells.map((c,i)=>{if(!c)return <div key={i}/>;const r=data[c],off=history&&c>today;return <button key={c} disabled={off} className={'cell '+(c===today?'today ':'')+(c===sel?'sel ':'')+(off?'off':'')} onClick={()=>setSel(c)}>{+c.slice(8)}{r&&<small>{r.done||0}/{r.total} · {pct(r.done,r.total)}%</small>}</button>})}</div>
<div className="box" style={{marginTop:16}}><h2>{P(sel).toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'})}</h2><Summary date={sel} k={k}/><br/><DayList date={sel} onChange={()=>setK(k+1)}/></div>{history&&<Notes date={sel}/>}</>}
function Stats(){const [mode,setMode]=useState('week');const [anchor,setA]=useState(ymd(new Date()));const [rows,setRows]=useState([]);
const a=P(anchor);let from,to;if(mode==='week'){const d=new Date(a);d.setDate(d.getDate()-((d.getDay()+6)%7));from=ymd(d);to=add(from,6)}else{from=ymd(new Date(a.getFullYear(),a.getMonth(),1));to=ymd(new Date(a.getFullYear(),a.getMonth()+1,0))}
useEffect(()=>{api.range({from,to}).then(r=>{const m=Object.fromEntries(r.map(x=>[x.date,x])),out=[];for(let s=from;s<=to;s=add(s,1)){const x=m[s]||{total:0,done:0};out.push({date:s,label:mode==='week'?DAYS[P(s).getDay()]:s.slice(8),total:x.total,done:x.done||0,pct:pct(x.done||0,x.total)})}setRows(out)})},[from,to,mode]);
const T=rows.reduce((s,r)=>s+r.total,0),D=rows.reduce((s,r)=>s+r.done,0),act=rows.filter(r=>r.pct!==null),avg=act.length?Math.round(act.reduce((s,r)=>s+r.pct,0)/act.length):null;
const step=n=>setA(mode==='week'?add(anchor,7*n):ymd(new Date(a.getFullYear(),a.getMonth()+n,1)));
return <><div className="row between"><h1>Statistics</h1><div className="row"><select value={mode} onChange={e=>setMode(e.target.value)}><option value="week">Weekly</option><option value="month">Monthly</option></select><button className="btn" onClick={()=>step(-1)}>‹</button><span>{from} – {to}</span><button className="btn" onClick={()=>step(1)}>›</button></div></div><br/>
<div className="stats"><div className="box stat"><b>{T}</b>Total</div><div className="box stat"><b>{D}</b>Completed</div><div className="box stat"><b>{T-D}</b>Pending</div><div className="box stat"><b>{avg===null?'–':avg+'%'}</b>Average completion</div></div>
<div className="box" style={{height:300}}><ResponsiveContainer>{mode==='week'?<BarChart data={rows}><CartesianGrid stroke="var(--bd)" vertical={false}/><XAxis dataKey="label"/><YAxis domain={[0,100]} unit="%"/><Tooltip/><Bar dataKey="pct" name="Completion %" fill="#5E8B6A" radius={[3,3,0,0]}/></BarChart>
:<LineChart data={rows}><CartesianGrid stroke="var(--bd)" vertical={false}/><XAxis dataKey="label"/><YAxis domain={[0,100]} unit="%"/><Tooltip/><Line dataKey="pct" name="Completion %" stroke="#5E8B6A" strokeWidth={2} connectNulls={false}/></LineChart>}</ResponsiveContainer></div>
<p className="mut">Days with no scheduled tasks are left blank and excluded from the average.</p></>}
function Settings({s,setS}){const [msg,setMsg]=useState('');const run=async(f,ok)=>{try{if(await f())setMsg(ok)}catch(e){setMsg(e.message.replace(/^.*Error: /,''))}};
const set=async(key,value)=>{await api.setSetting({key,value});setS({...s,[key]:value})};
return <><h1>Settings</h1><br/><div className="box"><h2>Appearance</h2><div className="row"><select value={s.theme||'light'} onChange={e=>set('theme',e.target.value)}><option value="light">Light mode</option><option value="dark">Dark mode</option></select>
<select value={s.clock||'24'} onChange={e=>set('clock',e.target.value)}><option value="24">24-hour clock</option><option value="12">12-hour clock</option></select></div></div>
<div className="box"><h2>Data</h2><div className="row"><button className="btn" onClick={()=>run(api.exportCsv,'CSV exported.')}>Export to CSV</button><button className="btn" onClick={()=>run(api.backup,'Backup saved.')}>Back up database</button>
<button className="btn" onClick={()=>confirm('Restore replaces all current data. Continue?')&&run(api.restore,'Restored.')}>Restore from backup</button></div>{msg&&<p className="mut">{msg}</p>}</div>
<div className="box"><h2>About</h2><div className="mut">DayLog 1.0.0 – offline daily task tracker. All data stays on this computer.</div></div></>}
export default function App(){const [page,setPage]=useState('dash');const [s,setS]=useState({});const [m,setM]=useState(false);const [k,setK]=useState(0);
useEffect(()=>{api.getSettings().then(setS)},[]);useEffect(()=>{document.documentElement.dataset.theme=s.theme||'light'},[s.theme]);
const nav=[['dash','Dashboard',LayoutDashboard],['tasks','My Tasks',ListChecks],['cal','Calendar',CalendarDays],['hist','History',History],['stats','Statistics',BarChart3]];
const N=([id,l,I])=><button key={id} className={'nav '+(page===id?'on':'')} onClick={()=>setPage(id)}><I size={17}/>{l}</button>;
return <div className="app"><nav className="side"><div className="brand">DayLog</div>{nav.map(N)}<div className="sp"/>{N(['set','Settings',Gear])}</nav>
<main key={page+k}>{page==='dash'&&<Dashboard clock={s.clock} openNew={()=>setM(true)}/>}{page==='tasks'&&<Tasks/>}{page==='cal'&&<Cal/>}{page==='hist'&&<Cal history/>}{page==='stats'&&<Stats/>}{page==='set'&&<Settings s={s} setS={setS}/>}</main>
{m&&<Modal onClose={ok=>{setM(false);ok&&setK(k+1)}}/>}</div>}
