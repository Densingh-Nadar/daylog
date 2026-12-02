const {app,BrowserWindow,ipcMain,dialog}=require('electron');
const path=require('path'),fs=require('fs');const Database=require('better-sqlite3');
let db,win;
const pad=n=>String(n).padStart(2,'0'),ymd=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const parse=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const addDays=(s,n)=>{const d=parse(s);d.setDate(d.getDate()+n);return ymd(d)};
const isDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(parse(s));
const today=()=>ymd(new Date());
function open(){db=new Database(path.join(app.getPath('userData'),'daylog.db'));db.pragma('journal_mode=WAL');db.pragma('foreign_keys=ON');
db.exec(`CREATE TABLE IF NOT EXISTS tasks(id INTEGER PRIMARY KEY,title TEXT NOT NULL,description TEXT,category TEXT,priority TEXT CHECK(priority IN('Low','Medium','High')),created_at TEXT DEFAULT CURRENT_TIMESTAMP,is_active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS recurrence_rules(id INTEGER PRIMARY KEY,task_id INTEGER NOT NULL UNIQUE REFERENCES tasks(id),recurrence_type TEXT NOT NULL,weekdays TEXT,start_date TEXT NOT NULL,end_date TEXT);
CREATE TABLE IF NOT EXISTS task_occurrences(id INTEGER PRIMARY KEY,task_id INTEGER NOT NULL REFERENCES tasks(id),scheduled_date TEXT NOT NULL,task_title_snapshot TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN('pending','completed')),completed_at TEXT,source_occurrence_id INTEGER REFERENCES task_occurrences(id),created_at TEXT DEFAULT CURRENT_TIMESTAMP,UNIQUE(task_id,scheduled_date));
CREATE INDEX IF NOT EXISTS idx_occ_date ON task_occurrences(scheduled_date);
CREATE TABLE IF NOT EXISTS daily_notes(id INTEGER PRIMARY KEY,date TEXT NOT NULL UNIQUE,accomplishment TEXT,improvement TEXT,updated_at TEXT);
CREATE TABLE IF NOT EXISTS app_settings(key TEXT PRIMARY KEY,value TEXT);`)}
function matches(r,s){if(s<r.start_date||(r.end_date&&s>r.end_date))return false;const d=parse(s),st=parse(r.start_date);
switch(r.recurrence_type){case'none':return s===r.start_date;case'daily':return true;case'weekly':return d.getDay()===st.getDay();
case'weekdays':return(r.weekdays||'').split(',').includes(String(d.getDay()));case'monthly':return d.getDate()===st.getDate();
case'custom':return Math.round((d-st)/864e5)%Math.max(1,parseInt(r.weekdays)||1)===0}return false}
function generate(from,to){const cap=addDays(today(),60);if(to>cap)to=cap;
const rules=db.prepare('SELECT r.*,t.title FROM recurrence_rules r JOIN tasks t ON t.id=r.task_id WHERE t.is_active=1').all();
const ins=db.prepare('INSERT OR IGNORE INTO task_occurrences(task_id,scheduled_date,task_title_snapshot) VALUES(?,?,?)');
db.transaction(()=>{for(const r of rules)for(let s=from;s<=to;s=addDays(s,1))if(matches(r,s))ins.run(r.task_id,s,r.title)})()}
const clean=t=>{const title=String(t.title||'').trim();if(!title||title.length>200)throw new Error('Task name is required (max 200 characters).');
const type=['none','daily','weekly','weekdays','monthly','custom'].includes(t.recurrence_type)?t.recurrence_type:'none';
if(!isDate(t.start_date))throw new Error('Invalid start date.');if(t.end_date&&!isDate(t.end_date))throw new Error('Invalid end date.');
if(type==='weekdays'&&!/^[0-6](,[0-6])*$/.test(t.weekdays||''))throw new Error('Pick at least one weekday.');
if(type==='custom'&&!(parseInt(t.weekdays)>0))throw new Error('Custom interval must be 1 or more days.');
return{id:t.id,title,category:String(t.category||'').trim().slice(0,50)||null,priority:['Low','Medium','High'].includes(t.priority)?t.priority:null,type,weekdays:['weekdays','custom'].includes(type)?String(t.weekdays):null,start:t.start_date,end:t.end_date||null}};
const h={
day(d){if(!isDate(d))throw new Error('Invalid date');generate(d,d);return db.prepare('SELECT o.id,o.task_id,o.scheduled_date,o.task_title_snapshot title,o.status,o.source_occurrence_id,t.category,t.priority FROM task_occurrences o JOIN tasks t ON t.id=o.task_id WHERE scheduled_date=? ORDER BY o.id').all(d)},
range({from,to}){if(!isDate(from)||!isDate(to))throw new Error('Invalid range');generate(from,to);
return db.prepare("SELECT scheduled_date date,COUNT(*) total,SUM(status='completed') done FROM task_occurrences WHERE scheduled_date BETWEEN ? AND ? GROUP BY scheduled_date").all(from,to)},
tasks(){return db.prepare('SELECT t.*,r.recurrence_type,r.weekdays,r.start_date,r.end_date FROM tasks t LEFT JOIN recurrence_rules r ON r.task_id=t.id WHERE t.is_active=1 ORDER BY t.id DESC').all()},
saveTask(t){const c=clean(t);return db.transaction(()=>{let id=c.id;
if(id){db.prepare('UPDATE tasks SET title=?,category=?,priority=? WHERE id=?').run(c.title,c.category,c.priority,id);
db.prepare("DELETE FROM task_occurrences WHERE task_id=? AND scheduled_date>? AND status='pending' AND source_occurrence_id IS NULL").run(id,today())}
else id=db.prepare('INSERT INTO tasks(title,category,priority) VALUES(?,?,?)').run(c.title,c.category,c.priority).lastInsertRowid;
db.prepare('INSERT INTO recurrence_rules(task_id,recurrence_type,weekdays,start_date,end_date) VALUES(?,?,?,?,?) ON CONFLICT(task_id) DO UPDATE SET recurrence_type=excluded.recurrence_type,weekdays=excluded.weekdays,start_date=excluded.start_date,end_date=excluded.end_date').run(id,c.type,c.weekdays,c.start,c.end);
return id})()},
deleteTask(id){db.transaction(()=>{db.prepare("DELETE FROM task_occurrences WHERE task_id=? AND scheduled_date>? AND status='pending'").run(id,today());db.prepare('UPDATE tasks SET is_active=0 WHERE id=?').run(id)})()},
toggle({id,done}){db.prepare("UPDATE task_occurrences SET status=?,completed_at=? WHERE id=?").run(done?'completed':'pending',done?new Date().toISOString():null,id)},
carryList(){const t=today(),late=new Date().getHours()>=21?1:0;generate(addDays(t,-7),t);
const dis=new Set(db.prepare("SELECT key FROM app_settings WHERE key LIKE 'carry_done_%'").all().map(r=>r.key));
return db.prepare("SELECT o.id,o.scheduled_date,o.task_title_snapshot title FROM task_occurrences o WHERE o.status='pending' AND (o.scheduled_date<? OR (?=1 AND o.scheduled_date=?)) AND o.scheduled_date>=? AND NOT EXISTS(SELECT 1 FROM task_occurrences c WHERE c.source_occurrence_id=o.id)").all(t,late,t,addDays(t,-7)).filter(r=>!dis.has('carry_done_'+r.scheduled_date))},
carry(){const t=today(),target=new Date().getHours()>=21?addDays(t,1):t;const list=h.carryList();
db.transaction(()=>{const ins=db.prepare('INSERT OR IGNORE INTO task_occurrences(task_id,scheduled_date,task_title_snapshot,source_occurrence_id) SELECT task_id,?,task_title_snapshot,id FROM task_occurrences WHERE id=?');
for(const o of list){ins.run(target,o.id);h.dismissCarry(o.scheduled_date)}})()},
dismissCarry(d){db.prepare("INSERT OR REPLACE INTO app_settings VALUES(?,?)").run('carry_done_'+d,'1')},
getNote(d){return db.prepare('SELECT * FROM daily_notes WHERE date=?').get(d)||{date:d,accomplishment:'',improvement:''}},
saveNote(n){if(!isDate(n.date))throw new Error('Invalid date');db.prepare('INSERT INTO daily_notes(date,accomplishment,improvement,updated_at) VALUES(?,?,?,?) ON CONFLICT(date) DO UPDATE SET accomplishment=excluded.accomplishment,improvement=excluded.improvement,updated_at=excluded.updated_at').run(n.date,String(n.accomplishment||''),String(n.improvement||''),new Date().toISOString())},
getSettings(){return Object.fromEntries(db.prepare("SELECT key,value FROM app_settings WHERE key NOT LIKE 'carry_done_%'").all().map(r=>[r.key,r.value]))},
setSetting({key,value}){if(!['theme','clock'].includes(key))throw new Error('Unknown setting');db.prepare('INSERT OR REPLACE INTO app_settings VALUES(?,?)').run(key,String(value))},
async exportCsv(){const r=await dialog.showSaveDialog(win,{defaultPath:'daylog-export.csv',filters:[{name:'CSV',extensions:['csv']}]});if(r.canceled)return false;
const q=s=>'"'+String(s??'').replace(/"/g,'""')+'"';const rows=db.prepare('SELECT o.scheduled_date,o.task_title_snapshot,o.status,o.completed_at,t.category,t.priority FROM task_occurrences o JOIN tasks t ON t.id=o.task_id ORDER BY o.scheduled_date').all();
fs.writeFileSync(r.filePath,'\uFEFFdate,task,status,completed_at,category,priority\n'+rows.map(x=>Object.values(x).map(q).join(',')).join('\n'));return true},
async backup(){const r=await dialog.showSaveDialog(win,{defaultPath:`daylog-backup-${today()}.db`,filters:[{name:'DayLog backup',extensions:['db']}]});if(r.canceled)return false;await db.backup(r.filePath);return true},
async restore(){const r=await dialog.showOpenDialog(win,{filters:[{name:'DayLog backup',extensions:['db']}],properties:['openFile']});if(r.canceled)return false;
const src=r.filePaths[0];try{const t=new Database(src,{readonly:true});t.prepare('SELECT 1 FROM task_occurrences LIMIT 1').get();t.close()}catch{throw new Error('That file is not a valid DayLog backup.')}
const p=path.join(app.getPath('userData'),'daylog.db');db.close();fs.copyFileSync(p,p+'.before-restore');fs.copyFileSync(src,p);open();win.reload();return true}};
for(const k of Object.keys(h))ipcMain.handle('db:'+k,async(_,a)=>{try{return await h[k](a)}catch(e){throw new Error(e.message)}});
app.whenReady().then(()=>{open();win=new BrowserWindow({width:1180,height:780,minWidth:860,minHeight:560,backgroundColor:'#FAFAF8',autoHideMenuBar:true,webPreferences:{preload:path.join(__dirname,'preload.js'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
process.env.DEV?win.loadURL('http://localhost:5173'):win.loadFile(path.join(__dirname,'../dist/index.html'))});
app.on('window-all-closed',()=>{db&&db.close();app.quit()});
