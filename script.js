// ── Helpers ──────────────────────────────────────────────────────────────────
function genId() { return Date.now().toString(36) + Math.random().toString(36).slice(2,6); }

function fmtDate(d) {
  return d.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
}

// ── INIT ─────────────────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("create-note-btn").onclick = () => createNote();
  loadNotes();
  initKanban();
  renderCalendar();
  initMusicPlaylist();
});

// ── SECTION SWITCH ───────────────────────────────────────────────────────────
function showSection(id, btn) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
}

// ─────────────────────────────────────────────────────────────────────────────
// NOTES
// ─────────────────────────────────────────────────────────────────────────────
const stickyNotes = () => document.querySelector('.sticky-notes');

function createNote(content = "", createdAt = null) {
  const date = createdAt || fmtDate(new Date());
  const container = document.createElement('div');
  container.className = "note-container";

  const dateEl = document.createElement('div');
  dateEl.className = "note-date";
  dateEl.innerText = date;

  const note = document.createElement('div');
  note.className = "note-content";
  note.contentEditable = true;
  note.innerText = content || "Start typing…";
  note.oninput = saveNotes;
  note.onfocus = () => { if (note.innerText === "Start typing…") note.innerText = ""; };
  note.onblur  = () => { if (!note.innerText.trim()) note.innerText = "Start typing…"; };

  const del = document.createElement('button');
  del.className = "delete-note";
  del.innerText = "✕";
  del.onclick = () => { container.remove(); saveNotes(); };

  container.dataset.createdAt = date;
  container.append(dateEl, note, del);
  stickyNotes().appendChild(container);
  saveNotes();
  if (!content) note.focus();
}

function saveNotes() {
  const data = [...document.querySelectorAll('.note-container')].map(c => ({
    content: c.querySelector('.note-content').innerText,
    createdAt: c.dataset.createdAt,
  }));
  localStorage.setItem("notes_v2", JSON.stringify(data));
}

function loadNotes() {
  (JSON.parse(localStorage.getItem("notes_v2")) || []).forEach(n => createNote(n.content, n.createdAt));
}

// ─────────────────────────────────────────────────────────────────────────────
// KANBAN BOARD
// ─────────────────────────────────────────────────────────────────────────────
function getKanban() { return JSON.parse(localStorage.getItem("kanban_v2")) || []; }
function saveKanban(data) { localStorage.setItem("kanban_v2", JSON.stringify(data)); }

function initKanban() {
  // Drop zone setup
  document.querySelectorAll('.kanban-col').forEach(col => {
    const status = col.dataset.status;
    const taskArea = col.querySelector('.kanban-tasks');
    taskArea.addEventListener('dragover', e => { e.preventDefault(); col.classList.add('drag-over'); });
    taskArea.addEventListener('dragleave', () => col.classList.remove('drag-over'));
    taskArea.addEventListener('drop', e => {
      e.preventDefault();
      col.classList.remove('drag-over');
      const id = e.dataTransfer.getData('taskId');
      const all = getKanban();
      const task = all.find(t => t.id === id);
      if (!task || task.status === status) return;
      task.status = status;
      saveKanban(all);
      loadKanban();
    });
  });
  loadKanban();
}

function loadKanban() {
  const tasks = getKanban();
  ['todo','doing','done'].forEach(s => {
    const area = document.getElementById(`tasks-${s}`);
    area.innerHTML = '';
    tasks.filter(t => t.status === s).forEach(t => renderKanbanCard(t));
    document.getElementById(`count-${s}`).innerText = tasks.filter(t => t.status === s).length;
  });
}

function addKanbanTask(status) {
  const text = prompt("New task:");
  if (!text?.trim()) return;
  const all = getKanban();
  const task = { id: genId(), text: text.trim(), status };
  all.push(task);
  saveKanban(all);
  loadKanban();
}

function renderKanbanCard(task) {
  const area = document.getElementById(`tasks-${task.status}`);
  const card = document.createElement('div');
  card.className = 'kanban-card';
  card.draggable = true;
  card.dataset.taskId = task.id;

  const txt = document.createElement('span');
  txt.className = 'kanban-card-text';
  txt.innerText = task.text;

  const del = document.createElement('button');
  del.className = 'kanban-card-del';
  del.innerText = '✕';
  del.onclick = (e) => {
    e.stopPropagation();
    saveKanban(getKanban().filter(t => t.id !== task.id));
    loadKanban();
  };

  card.append(txt, del);
  card.addEventListener('dragstart', e => {
    e.dataTransfer.setData('taskId', task.id);
    setTimeout(() => card.classList.add('dragging'), 0);
  });
  card.addEventListener('dragend', () => card.classList.remove('dragging'));

  area.appendChild(card);
}

// ─────────────────────────────────────────────────────────────────────────────
// CALENDAR  (multi-day spanning, Notion-style)
// ─────────────────────────────────────────────────────────────────────────────
let currentDate = new Date();
let draggedCalTask = null;

const CAL_COLORS = ["#7c3aed","#10b981","#f59e0b","#ef4444","#8b5cf6","#06b6d4","#ec4899"];

function getCalData() { return JSON.parse(localStorage.getItem("cal_v2")) || []; }
function saveCalData(d) { localStorage.setItem("cal_v2", JSON.stringify(d)); }

function dateKey(y, m, d) {
  return `${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
}
function keyToDays(k) { return Math.floor(new Date(k+"T00:00:00").getTime()/86400000); }
function addDays(k, n) {
  const d = new Date(k+"T00:00:00"); d.setDate(d.getDate()+n);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function renderCalendar() {
  const grid  = document.getElementById("calendar-grid");
  const title = document.getElementById("month-year");
  const tasks = getCalData();
  grid.innerHTML = "";

  const year  = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const today = new Date();
  title.innerText = currentDate.toLocaleString("default",{month:"long"}) + " " + year;

  const firstDay    = new Date(year,month,1).getDay();
  const daysInMonth = new Date(year,month+1,0).getDate();

  const cells = [];
  for (let i=0;i<firstDay;i++) cells.push(null);
  for (let d=1;d<=daysInMonth;d++) cells.push({day:d, key:dateKey(year,month,d)});
  while (cells.length%7) cells.push(null);

  for (let w=0; w<cells.length; w+=7) {
    const week = cells.slice(w, w+7);
    const valid = week.filter(Boolean);
    if (!valid.length) continue;

    const weekEl = document.createElement('div');
    weekEl.className = 'cal-week';

    // Day number row
    const dayRow = document.createElement('div');
    dayRow.className = 'cal-week-days';

    week.forEach(cell => {
      const dc = document.createElement('div');
      dc.className = cell ? 'day' : 'day day-empty';
      if (cell) {
        dc.dataset.dateKey = cell.key;
        const isToday = cell.day===today.getDate() && month===today.getMonth() && year===today.getFullYear();
        if (isToday) dc.classList.add('today');

        const num = document.createElement('div');
        num.className = 'day-number';
        num.innerText = cell.day;
        dc.appendChild(num);

        const addBtn = document.createElement('button');
        addBtn.className = 'day-add-btn';
        addBtn.innerText = '+';
        addBtn.onclick = (e) => { e.stopPropagation(); openCalModal(cell.key); };
        dc.appendChild(addBtn);

        dc.addEventListener('dragover', e => { e.preventDefault(); dc.classList.add('drag-over'); });
        dc.addEventListener('dragleave', () => dc.classList.remove('drag-over'));
        dc.addEventListener('drop', e => {
          e.preventDefault(); dc.classList.remove('drag-over');
          if (!draggedCalTask) return;
          const all = getCalData();
          const t = all.find(x => x.id===draggedCalTask.id);
          if (!t) return;
          t.startKey = cell.key;
          t.endKey   = addDays(cell.key, draggedCalTask.dur);
          saveCalData(all); renderCalendar();
        });
      }
      dayRow.appendChild(dc);
    });
    weekEl.appendChild(dayRow);

    // Events layer
    const wStart = valid[0].key;
    const wEnd   = valid[valid.length-1].key;
    const overlap = tasks.filter(t => t.endKey>=wStart && t.startKey<=wEnd);
    overlap.sort((a,b)=>a.startKey.localeCompare(b.startKey));

    // Assign rows (greedy)
    const rowEnds = [];
    const assigned = [];
    overlap.forEach(task => {
      let cs = week.findIndex(c=>c&&c.key===task.startKey);
      let ce = week.findIndex(c=>c&&c.key===task.endKey);
      if (cs===-1) cs = week.findIndex(c=>c); // starts before week
      if (ce===-1) { for(let i=6;i>=0;i--) { if(week[i]){ce=i;break;} } } // ends after week
      if (cs>ce || cs===-1 || ce===-1) return;

      let row = rowEnds.findIndex(re=>re<cs);
      if (row===-1) { row=rowEnds.length; rowEnds.push(-1); }
      rowEnds[row] = ce;
      assigned.push({task,cs,ce,row});
    });

    const maxRow = assigned.reduce((m,a)=>Math.max(m,a.row),-1);
    const layerEl = document.createElement('div');
    layerEl.className = 'cal-events-layer';

    for (let r=0; r<=maxRow; r++) {
      const rowEl = document.createElement('div');
      rowEl.className = 'cal-event-row';

      assigned.filter(a=>a.row===r).forEach(({task,cs,ce}) => {
        const bar = document.createElement('div');
        bar.className = 'event-bar';
        bar.style.background = task.color;
        bar.style.gridColumn  = `${cs+1}/${ce+2}`;
        bar.draggable = true;
        bar.title = task.title;

        const lbl = document.createElement('span');
        lbl.className = 'event-bar-label';
        lbl.innerText = task.title;
        bar.appendChild(lbl);

        const delBtn = document.createElement('button');
        delBtn.className = 'event-bar-del';
        delBtn.innerText = '×';
        delBtn.onclick = (e) => {
          e.stopPropagation();
          saveCalData(getCalData().filter(t=>t.id!==task.id));
          renderCalendar();
        };
        bar.appendChild(delBtn);

        bar.addEventListener('dragstart', e => {
          draggedCalTask = { id:task.id, dur: keyToDays(task.endKey)-keyToDays(task.startKey) };
          setTimeout(()=>bar.classList.add('dragging'),0);
          e.dataTransfer.effectAllowed = 'move';
        });
        bar.addEventListener('dragend', ()=>{ draggedCalTask=null; bar.classList.remove('dragging'); });

        rowEl.appendChild(bar);
      });
      layerEl.appendChild(rowEl);
    }
    weekEl.appendChild(layerEl);
    grid.appendChild(weekEl);
  }
}

function openCalModal(defaultKey) {
  document.getElementById("task-modal")?.remove();

  const overlay = document.createElement('div');
  overlay.id = "task-modal";
  overlay.className = 'modal-overlay';
  overlay.onclick = e => { if(e.target===overlay) overlay.remove(); };

  const modal = document.createElement('div');
  modal.className = 'modal';

  const h3 = document.createElement('h3');
  h3.innerText = 'New Event';
  modal.appendChild(h3);

  const input = document.createElement('input');
  input.type='text'; input.placeholder='Event name…'; input.className='modal-input';
  modal.appendChild(input);

  // Date range
  const dateRow = document.createElement('div');
  dateRow.className = 'modal-date-row';

  const startLbl = document.createElement('label');
  startLbl.innerText = 'Start date';
  const startIn = document.createElement('input');
  startIn.type='date'; startIn.value=defaultKey;
  startLbl.appendChild(startIn);

  const endLbl = document.createElement('label');
  endLbl.innerText = 'End date';
  const endIn = document.createElement('input');
  endIn.type='date'; endIn.value=defaultKey;
  endLbl.appendChild(endIn);

  dateRow.append(startLbl, endLbl);
  modal.appendChild(dateRow);

  // Color picker
  const colorRow = document.createElement('div');
  colorRow.className = 'color-row';
  let selectedColor = CAL_COLORS[0];
  CAL_COLORS.forEach(c => {
    const dot = document.createElement('button');
    dot.className='color-dot'+(c===selectedColor?' selected':'');
    dot.style.background=c;
    dot.onclick=()=>{ colorRow.querySelectorAll('.color-dot').forEach(d=>d.classList.remove('selected')); dot.classList.add('selected'); selectedColor=c; };
    colorRow.appendChild(dot);
  });
  modal.appendChild(colorRow);

  const saveBtn = document.createElement('button');
  saveBtn.className='modal-save'; saveBtn.innerText='Add Event';
  saveBtn.onclick=()=>{
    const title=input.value.trim();
    if(!title) return;
    const sk=startIn.value, ek=endIn.value;
    if(!sk||!ek||ek<sk) return;
    const all=getCalData();
    all.push({id:genId(),title,color:selectedColor,startKey:sk,endKey:ek});
    saveCalData(all); overlay.remove(); renderCalendar();
  };
  input.addEventListener('keydown',e=>{ if(e.key==='Enter') saveBtn.click(); if(e.key==='Escape') overlay.remove(); });

  modal.appendChild(saveBtn);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
  setTimeout(()=>input.focus(),50);
}

function prevMonth() { currentDate.setMonth(currentDate.getMonth()-1); renderCalendar(); }
function nextMonth() { currentDate.setMonth(currentDate.getMonth()+1); renderCalendar(); }

// ─────────────────────────────────────────────────────────────────────────────
// MUSIC PLAYLIST
// ─────────────────────────────────────────────────────────────────────────────
const PLAYLIST = [
  { id:"jfKfPfyJRdk", name:"Lo-fi Hip Hop Radio",       ch:"Lofi Girl" },
  { id:"5qap5aO4i9A", name:"Lofi Hip Hop Mix",           ch:"ChilledCow" },
  { id:"DWcJFNfaw9c", name:"Deep Focus — 4 Hours",       ch:"Greenred" },
  { id:"n61ULEU7CO0", name:"Synthwave Radio",             ch:"Nightwave" },
  { id:"MVPTGNGiI-4", name:"Chillhop Essentials",        ch:"Chillhop Music" },
  { id:"7NOSDKb0HlU", name:"Night Drive Lofi",           ch:"Lofi Dreams" },
  { id:"lTRiuFIWV54", name:"Study Beats — Jazz Hop",     ch:"College Music" },
];

let currentTrackIdx = 0;

function initMusicPlaylist() {
  const list = document.getElementById('music-playlist');
  const titleEl = document.createElement('div');
  titleEl.className = 'playlist-title';
  titleEl.innerText = 'Stations';
  list.appendChild(titleEl);

  PLAYLIST.forEach((track, idx) => {
    const item = document.createElement('div');
    item.className = 'playlist-item' + (idx===0?' active':'');
    item.dataset.idx = idx;

    const thumb = document.createElement('div');
    thumb.className = 'playlist-thumb';
    thumb.innerText = '🎵';

    const info = document.createElement('div');
    info.className = 'playlist-info';
    info.innerHTML = `<div class="playlist-name">${track.name}</div><div class="playlist-ch">${track.ch}</div>`;

    item.append(thumb, info);
    item.onclick = () => switchTrack(idx);
    list.appendChild(item);
  });
}

function switchTrack(idx) {
  currentTrackIdx = idx;
  const track = PLAYLIST[idx];
  document.getElementById('music-iframe').src = `https://www.youtube.com/embed/${track.id}?autoplay=1`;
  document.getElementById('music-track-name').innerText = track.name;
  document.getElementById('music-track-sub').innerText  = track.ch;
  document.querySelectorAll('.playlist-item').forEach((el,i)=>{
    el.classList.toggle('active', i===idx);
  });
}