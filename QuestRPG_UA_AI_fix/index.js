
const UA_OBJECTS = {
  laptop: "ноутбук",
  computer: "ноутбук",
  keyboard: "клавіатура",
  desk: "стіл",
  table: "стіл",
  bottle: "сміття",
  cup: "сміття",
  can: "сміття",
  plate: "сміття",
  bowl: "сміття",
  phone: "телефон"
};

const BOSSES = [
  {name:'Слизький Володар Безладу',img:'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/showdown/94.gif',desc:'Любить бруд і безлад, але програє тим, хто регулярно прибирає.',armor:0.16,coins:140,color:'#b56dff'},
  {name:'Фіолетовий Бос Пилу',img:'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/showdown/248.gif',desc:'Стає слабшим, коли ви миєте підлогу, витираєте пил і виносите сміття.',armor:0.12,coins:165,color:'#a259ff'},
  {name:'Неоновий Наглядач Хаосу',img:'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/showdown/130.gif',desc:'Живе в хаосі, але не витримує системного прибирання.',armor:0.2,coins:190,color:'#c06cff'},
  {name:'Фіолетова Тінь Лінощів',img:'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/showdown/359.gif',desc:'Чекає, поки ви відкладете справи, але падає від дисципліни.',armor:0.1,coins:210,color:'#d17eff'}
];

const DAILY_POOL = [
  {text:'Помити підлогу', xp:25, minutes:10, gold:120, action:'mop'},
  {text:'Протерти стіл', xp:15, minutes:5, gold:90, action:'wipe'},
  {text:'Винести сміття', xp:20, minutes:7, gold:110, action:'trash'},
  {text:'Протерти полицю', xp:20, minutes:6, gold:95, action:'wipe'},
  {text:'Прибрати кімнату', xp:40, minutes:15, gold:180, action:'clean'},
  {text:'Розібрати шафу', xp:35, minutes:12, gold:160, action:'clean'},
  {text:'Пропилососити коридор', xp:30, minutes:10, gold:130, action:'clean'},
  {text:'Почистити ванну', xp:35, minutes:15, gold:170, action:'clean'}
];

const ACH = [
  {id:'first', name:'Перший порядок', check:s => s.stats.completed >= 1},
  {id:'cleaner', name:'Чистюля дня', check:s => s.stats.dailyDone >= 4},
  {id:'discipline', name:'Дисципліна', check:s => s.stats.completed >= 10},
  {id:'survivor', name:'Виживальник', check:s => s.hp >= 5 && s.stats.completed >= 3},
  {id:'slayer', name:'Переможець боса', check:s => s.stats.bossKills >= 1}
];

const SAVE_KEY = 'quest_rpg_ultra_ai_v1';
let state = createDefaultState();
let model = null;
let stream = null;
let facingMode = 'environment';
let cameraMode = 'create';
let verifyTaskId = null;
let xpBoost = false;
let effectTimeout = null;

function createDefaultState(){
  return {
    level:1,
    xp:0,
    gold:0,
    hp:5,
    maxHp:5,
    medkits:1,
    bandages:2,
    tasks:[],
    boss:createBoss(1),
    daily:buildDailyState(),
    logs:['Система готова. Натисни "Додати AI".'],
    stats:{completed:0,bossKills:0,dailyDone:0}
  };
}
function createBoss(level){
  const base = BOSSES[Math.floor(Math.random()*BOSSES.length)];
  const hp = 210 + level * 60;
  return {...base, lvl:level, hp, maxHp:hp};
}
function buildDailyState(){
  const today = new Date().toISOString().slice(0,10);
  return {
    date: today,
    claimed:false,
    list: shuffle([...DAILY_POOL]).slice(0,4).map((item, idx) => ({
      id: today + '_' + idx,
      ...item,
      startedAt:null,
      rewardTaken:false
    }))
  };
}
function shuffle(arr){
  for(let i=arr.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [arr[i],arr[j]]=[arr[j],arr[i]];
  }
  return arr;
}
function save(){ localStorage.setItem(SAVE_KEY, JSON.stringify(state)); }
function load(){
  try{
    const raw = localStorage.getItem(SAVE_KEY);
    if(raw) state = {...createDefaultState(), ...JSON.parse(raw)};
  }catch(e){}
  refreshDailyIfNeeded();
}
function refreshDailyIfNeeded(){
  const today = new Date().toISOString().slice(0,10);
  if(!state.daily || state.daily.date !== today) state.daily = buildDailyState();
}
function escapeHtml(str){
  return String(str).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}
function log(text){
  state.logs.unshift(new Date().toLocaleTimeString() + ' · ' + text);
  state.logs = state.logs.slice(0,40);
  save();
  renderLogs();
}
function setScanStatus(ok, text){
  const box = document.getElementById('scanStatus');
  box.textContent = text;
  box.className = 'scan-status ' + (ok ? 'ok' : 'bad');
}
function renderPlayer(){
  document.getElementById('level').textContent = 'РІВЕНЬ ' + state.level;
  document.getElementById('xp').textContent = 'ДОСВІД ' + state.xp + ' / ' + (state.level * 100);
  document.getElementById('gold').textContent = 'Монети ' + state.gold;
  document.getElementById('completedCount').textContent = 'Прибирань ' + state.stats.completed;
  document.getElementById('hpStat').textContent = 'Життя ' + state.hp + ' / ' + state.maxHp;
  document.getElementById('hpBig').textContent = state.hp + ' / ' + state.maxHp;
  document.getElementById('medkitCount').textContent = state.medkits;
  document.getElementById('bandageCount').textContent = state.bandages;
}
function renderBoss(){
  const b = state.boss;
  document.getElementById('bossName').textContent = b.name;
  document.getElementById('bossDesc').textContent = b.desc;
  document.getElementById('bossLevel').textContent = 'РІВЕНЬ ' + b.lvl;
  document.getElementById('bossArmor').textContent = 'Захист ' + Math.round(b.armor * 100) + '%';
  document.getElementById('bossCoins').textContent = 'Нагорода ' + b.coins + ' 🪙';
  document.getElementById('bossImg').src = b.img;
  const pct = Math.max(0, (b.hp / b.maxHp) * 100);
  document.getElementById('hpFill').style.width = pct + '%';
  document.getElementById('hpText').textContent = Math.max(0, Math.round(b.hp)) + ' / ' + b.maxHp;
}
function renderLogs(){
  document.getElementById('logList').innerHTML = state.logs.map(x => '<div class="log-item">'+escapeHtml(x)+'</div>').join('');
}
function renderAchievements(){
  document.getElementById('achList').innerHTML = ACH.map(a => {
    const unlocked = a.check(state);
    return '<li class="'+(unlocked?'':'locked')+'">'+a.name+(unlocked?' ✔':'')+'</li>';
  }).join('');
}
function gainXp(amount){
  state.xp += amount;
  while(state.xp >= state.level * 100){
    state.xp -= state.level * 100;
    state.level += 1;
    state.maxHp = Math.min(10, state.maxHp + 1);
    state.hp = state.maxHp;
    log('Новий рівень! Тепер ти рівень ' + state.level + '.');
  }
}
function damageHero(amount, reason){
  state.hp = Math.max(0, state.hp - amount);
  log('Втрачено ' + amount + ' життя: ' + reason);
}
function healHero(amount){
  state.hp = Math.min(state.maxHp, state.hp + amount);
}
function useBandage(){
  if(state.bandages <= 0 || state.hp >= state.maxHp) return;
  state.bandages -= 1;
  healHero(1);
  save();
  update();
}
function useMedkit(){
  if(state.medkits <= 0 || state.hp >= state.maxHp) return;
  state.medkits -= 1;
  healHero(2);
  save();
  update();
}
function applyDamage(base, action){
  const actionBonus = action === 'mop' ? 22 : action === 'trash' ? 18 : action === 'wipe' ? 14 : 10;
  const reduced = Math.max(1, Math.round((base + actionBonus) * (1 - state.boss.armor)));
  state.boss.hp -= reduced;
  if(state.boss.hp <= 0){
    state.stats.bossKills += 1;
    state.gold += state.boss.coins;
    log('Бос переможений! Отримано ' + state.boss.coins + ' монет.');
    state.boss = createBoss(state.level + 1);
  }
}
function playTaskAnimation(action){
  const helper = document.getElementById('miniHelper');
  const label = document.getElementById('miniLabel');
  const tool = document.getElementById('miniTool');
  const effect = document.getElementById('stageEffect');
  const stage = document.getElementById('bossStage');

  helper.className = 'mini-helper active';
  effect.className = 'stage-effect';
  stage.classList.remove('slip');

  const cfg = {
    mop:{cls:'animate-mop', tool:'🪣', label:'Підлогу помито!', effect:'Бос послизнувся!'},
    wipe:{cls:'animate-wipe', tool:'🧽', label:'Поверхню протерто!', effect:'Блискуче прибирання!'},
    trash:{cls:'animate-trash', tool:'🗑️', label:'Сміття винесено!', effect:'Безлад викинуто!'},
    clean:{cls:'animate-clean', tool:'✨', label:'Прибирання виконано!', effect:'Бос слабшає!'}
  }[action] || {cls:'animate-clean', tool:'✨', label:'Завдання виконано!', effect:'Бос отримав шкоду!'};

  helper.classList.add(cfg.cls);
  label.textContent = cfg.label;
  tool.textContent = cfg.tool;
  effect.textContent = cfg.effect;
  effect.classList.remove('hidden');
  if(action === 'mop') stage.classList.add('slip');

  clearTimeout(effectTimeout);
  effectTimeout = setTimeout(() => {
    helper.className = 'mini-helper hidden';
    effect.className = 'stage-effect hidden';
    stage.classList.remove('slip');
  }, 2400);
}
function taskReady(task){
  return task.startedAt && Date.now() >= task.startedAt + task.minutes * 60 * 1000;
}
function msLeft(task){
  if(!task.startedAt) return task.minutes * 60 * 1000;
  return Math.max(0, task.startedAt + task.minutes * 60 * 1000 - Date.now());
}
function formatLeft(ms){
  const total = Math.ceil(ms/1000);
  const m = Math.floor(total/60);
  const s = total % 60;
  return m + ':' + String(s).padStart(2,'0');
}

function renderTasks(){
  const list = document.getElementById('taskList');
  if(!state.tasks.length){
    list.innerHTML = '<li class="empty">Поки що немає завдань. Створи перше через AI-камеру.</li>';
    return;
  }
  list.innerHTML = state.tasks.map(task => {
    const ready = taskReady(task);
    const badge = task.status === 'done'
      ? '<span class="badge done">Виконано</span>'
      : task.status === 'failed'
        ? '<span class="badge fail">Провалено</span>'
        : task.startedAt
          ? (ready ? '<span class="badge">Можна перевіряти</span>' : '<span class="badge warn">Таймер: ' + formatLeft(msLeft(task)) + '</span>')
          : '<span class="badge locked">Не розпочато</span>';

    return `
      <li class="task-card">
        <div class="task-top">
          <div>
            <div class="task-title">${escapeHtml(task.text)}</div>
            <div class="meta">
              <span>Складність: ${escapeHtml(task.label)}</span>
              <span>Час: ${task.minutes} хв</span>
              <span>XP: ${task.xp}</span>
              <span>Монети: ${task.coins}</span>
              ${badge}
            </div>
          </div>
        </div>
        <div class="task-analysis">
          AI: ${escapeHtml(task.aiLabel || 'manual')} (${task.aiConfidence || 0}%) ·
          бруд ${task.dirtyScore || 0}/100 · об'єм ${task.volumeScore || 0}/100<br>
          Підказки: ${(task.tips || []).map(escapeHtml).join(' · ')}
        </div>
        <div class="actions">
          <button onclick="startTask('${task.id}')" ${task.startedAt || task.status === 'done' || task.status === 'failed' ? 'disabled' : ''}>Старт</button>
          <button onclick="verifyTask('${task.id}')" ${(!task.startedAt || !ready || task.status === 'done' || task.status === 'failed') ? 'disabled' : ''}>Перевірити фото</button>
          <button class="danger" onclick="deleteTask('${task.id}')" ${task.status === 'done' ? 'disabled' : ''}>Видалити</button>
        </div>
        <div class="task-photos">
          <div>
            <div class="small-text">Фото до</div>
            ${task.beforeImage ? `<img src="${task.beforeImage}" alt="before">` : `<div class="empty">Немає фото</div>`}
          </div>
          <div>
            <div class="small-text">Фото після</div>
            ${task.afterImage ? `<img src="${task.afterImage}" alt="after">` : `<div class="empty">Після виконання тут буде фото перевірки</div>`}
          </div>
        </div>
      </li>
    `;
  }).join('');
}
function renderDaily(){
  refreshDailyIfNeeded();
  document.getElementById('dailyDate').textContent = state.daily.date;
  const wrap = document.getElementById('dailyList');
  wrap.innerHTML = state.daily.list.map(item => {
    const ready = taskReady(item);
    const badge = item.rewardTaken
      ? '<span class="badge done">Зроблено</span>'
      : item.startedAt
        ? (ready ? '<span class="badge">Можна закрити</span>' : '<span class="badge warn">Таймер: ' + formatLeft(msLeft(item)) + '</span>')
        : '<span class="badge locked">Не почато</span>';
    return `
      <div class="daily-card">
        <div class="daily-title">${escapeHtml(item.text)}</div>
        <div class="meta">
          <span>${item.minutes} хв</span>
          <span>${item.xp} XP</span>
          <span>${item.gold} монет</span>
          ${badge}
        </div>
        <div class="actions">
          <button onclick="startDaily('${item.id}')" ${item.startedAt || item.rewardTaken ? 'disabled' : ''}>Старт</button>
          <button onclick="finishDaily('${item.id}')" ${!item.startedAt || !ready || item.rewardTaken ? 'disabled' : ''}>Готово</button>
        </div>
      </div>
    `;
  }).join('');
  const doneCount = state.daily.list.filter(x => x.rewardTaken).length;
  document.getElementById('dailyProgress').textContent = doneCount + ' / ' + state.daily.list.length;
  const btn = document.getElementById('dailyClaim');
  btn.disabled = doneCount !== state.daily.list.length || state.daily.claimed;
}
function update(){
  renderPlayer();
  renderBoss();
  renderTasks();
  renderDaily();
  renderAchievements();
  renderLogs();
  save();
}

function startTask(id){
  const task = state.tasks.find(t => t.id === id);
  if(!task || task.startedAt) return;
  task.startedAt = Date.now();
  log('Таймер запущено: ' + task.text + ' (' + task.minutes + ' хв).');
  save();
  update();
}
function deleteTask(id){
  state.tasks = state.tasks.filter(t => t.id !== id);
  log('Завдання видалено.');
  save();
  update();
}
function startDaily(id){
  const item = state.daily.list.find(x => x.id === id);
  if(!item || item.startedAt || item.rewardTaken) return;
  item.startedAt = Date.now();
  save();
  update();
}
function finishDaily(id){
  const item = state.daily.list.find(x => x.id === id);
  if(!item || item.rewardTaken || !taskReady(item)) return;
  item.rewardTaken = true;
  state.stats.dailyDone += 1;
  state.stats.completed += 1;
  state.gold += item.gold;
  gainXp(item.xp);
  applyDamage(item.xp, item.action);
  playTaskAnimation(item.action);
  log('Щоденне завдання завершено: ' + item.text);
  save();
  update();
}
function claimDaily(){
  const allDone = state.daily.list.every(x => x.rewardTaken);
  if(!allDone || state.daily.claimed) return;
  state.daily.claimed = true;
  state.gold += 600;
  log('Забрано щоденну нагороду +600 монет.');
  save();
  update();
}

async function ensureModel(){
  if(model) return model;
  document.getElementById('cameraInfo').textContent = 'Завантажується AI модель...';
  model = await mobilenet.load({version:2, alpha:1.0});
  log('AI модель завантажена.');
  return model;
}
async function openCamera(mode, taskId = null){
  cameraMode = mode;
  verifyTaskId = taskId;
  document.getElementById('cameraModal').classList.remove('hidden');
  document.getElementById('cameraTitle').textContent = mode === 'create' ? 'AI камера · створення' : 'AI камера · перевірка';
  await startCamera();
  ensureModel().catch(err => {
    document.getElementById('cameraInfo').textContent = 'Помилка моделі: ' + err.message;
  });
}
function closeCamera(){
  stopCamera();
  document.getElementById('cameraModal').classList.add('hidden');
}
async function startCamera(){
  stopCamera();
  try{
    stream = await navigator.mediaDevices.getUserMedia({
      audio:false,
      video:{ facingMode, width:{ideal:1280}, height:{ideal:720} }
    });
    document.getElementById('cameraVideo').srcObject = stream;
    document.getElementById('cameraInfo').textContent = facingMode === 'environment' ? 'Основна камера активна.' : 'Фронтальна камера активна.';
  }catch(err){
    document.getElementById('cameraInfo').textContent = 'Камера недоступна. Запусти сайт через start_QuestRPG.bat';
    log('Камера недоступна: ' + err.message);
  }
}
function stopCamera(){
  if(stream){
    stream.getTracks().forEach(t => t.stop());
    stream = null;
  }
}
async function captureFrame(){
  const video = document.getElementById('cameraVideo');
  const canvas = document.getElementById('captureCanvas');
  const w = video.videoWidth || 1280;
  const h = video.videoHeight || 720;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(video, 0, 0, w, h);
  const image = canvas.toDataURL('image/jpeg', 0.9);
  const metrics = computeImageMetrics(canvas);
  await ensureModel();
  const preds = await model.classify(canvas);
  const best = preds[0] || {className:'unknown', probability:0};
  return {
    image,
    metrics,
    prediction:{
      label:best.className,
      confidence:Math.round((best.probability || 0) * 100)
    }
  };
}
function computeImageMetrics(canvas){
  const ctx = canvas.getContext('2d');
  const {width, height} = canvas;
  const data = ctx.getImageData(0,0,width,height).data;
  let dark = 0, bright = 0, sum = 0, sumSq = 0, edgeSum = 0, satSum = 0;

  const lumAt = (x, y) => {
    const i = (y * width + x) * 4;
    const r = data[i], g = data[i+1], b = data[i+2];
    return 0.2126*r + 0.7152*g + 0.0722*b;
  };

  for(let y=0; y<height; y+=3){
    for(let x=0; x<width; x+=3){
      const i = (y * width + x) * 4;
      const r = data[i], g = data[i+1], b = data[i+2];
      const max = Math.max(r,g,b), min = Math.min(r,g,b);
      const sat = max ? (max-min)/max : 0;
      const lum = 0.2126*r + 0.7152*g + 0.0722*b;
      sum += lum;
      sumSq += lum*lum;
      satSum += sat;
      if(lum < 65) dark++;
      if(lum > 200) bright++;
      if(x < width-3 && y < height-3){
        const dx = Math.abs(lum - lumAt(x+3,y));
        const dy = Math.abs(lum - lumAt(x,y+3));
        edgeSum += dx + dy;
      }
    }
  }

  const samples = Math.ceil(width/3) * Math.ceil(height/3);
  const mean = sum / samples;
  const variance = Math.max(0, sumSq / samples - mean * mean);
  const std = Math.sqrt(variance);

  const darkRatio = dark / samples;
  const brightRatio = bright / samples;
  const edgeDensity = Math.min(1, edgeSum / (samples * 60));
  const saturation = satSum / samples;
  const clutter = Math.min(1, (std / 90) * 0.65 + edgeDensity * 0.35);
  const dirtyScore = Math.max(0, Math.min(100, 18 + darkRatio * 42 + clutter * 28 + (0.25 - Math.min(0.25, brightRatio)) * 40));
  const volumeScore = Math.max(0, Math.min(100, 10 + edgeDensity * 55 + saturation * 18 + std / 2.8));
  return {
    dirtyScore: Math.round(dirtyScore),
    volumeScore: Math.round(volumeScore),
    clutter: +clutter.toFixed(2)
  };
}
function mapLabelToTask(label, note){
  const l = String(label || '').toLowerCase();
  const n = String(note || '').toLowerCase();

  const rules = [
    {keys:['laptop','notebook','computer keyboard','keyboard'], text:'Почистити ноутбук', baseMinutes:5, action:'wipe', objectType:'laptop', tips:['Протри кришку','Почисть клавіатуру','Прибери пил по краях']},
    {keys:['desk','table'], text:'Протерти і прибрати стіл', baseMinutes:7, action:'wipe', objectType:'desk', tips:['Прибери зайве','Витри поверхню','Склади речі на місце']},
    {keys:['bookcase','shelf','wardrobe'], text:'Прибрати полицю', baseMinutes:10, action:'clean', objectType:'shelf', tips:['Зніми зайві речі','Витри пил','Склади все рівно']},
    {keys:['bottle','cup','plate','bowl','can'], text:'Винести сміття', baseMinutes:0.25, action:'trash', objectType:'dishes', tips:['Збери сміття','Винеси пакет','Сфотографуй чисте місце']},
    {keys:['cellular telephone','remote','mouse'], text:'Почистити гаджет і місце навколо', baseMinutes:5, action:'wipe', objectType:'device', tips:['Протри корпус','Прибери пил поруч']}
  ];

  for(const rule of rules){
    if(rule.keys.some(k => l.includes(k))) return rule;
  }

  if(n.includes('ноут')) return {text:'Почистити ноутбук', baseMinutes:5, action:'wipe', objectType:'laptop', tips:['Протри кришку','Почисть клавіатуру']};
  if(n.includes('мусор') || n.includes('сміт') || n.includes('trash')) return {text:'Винести сміття', baseMinutes:0.25, action:'trash', objectType:'dishes', tips:['Збери сміття','Винеси пакет','Сфотографуй чисте місце']};
  if(n.includes('стіл') || n.includes('стол')) return {text:'Протерти і прибрати стіл', baseMinutes:7, action:'wipe', objectType:'desk', tips:['Витри поверхню','Прибери зайве']};
  if(n.includes('полиц')) return {text:'Прибрати полицю', baseMinutes:10, action:'clean', objectType:'shelf', tips:['Зніми пил','Розклади речі']};

  return {text:"Прибрати об'єкт на фото", baseMinutes:10, action:'clean', objectType:'generic', tips:['Прибери зайве','Зроби поверхню чистішою','Після прибирання зроби нове фото']};
}
function getDifficulty(dirty, volume){
  const score = dirty * 0.62 + volume * 0.38;
  if(score < 28) return 'Легко';
  if(score < 52) return 'Середньо';
  if(score < 76) return 'Складно';
  return 'Епічно';
}
function getMinutes(base, dirty, volume){
  if(base === 0.25) return 0.25;

  const score = dirty * 0.5 + volume * 0.5;
  if(score < 30) return 5;
  if(score < 50) return 7;
  if(score < 70) return 10;
  return 15;
}
function getReward(minutes, label){
  let xp = Math.round(minutes * 2.2);
  let coins = minutes * 3;
  if(label === 'Складно'){ xp += 18; coins += 30; }
  if(label === 'Епічно'){ xp += 36; coins += 60; }
  if(xpBoost){ xp = Math.round(xp * 1.5); xpBoost = false; }
  return {xp, coins};
}
function buildHints(scan, mapped){
  const hints = [...mapped.tips];
  if(scan.metrics.dirtyScore > 70) hints.push('Бруду багато — краще прибирати по зонах.');
  if(scan.metrics.volumeScore > 65) hints.push("Об'єм великий — спочатку прибери зайве, потім протирай.");
  if((scan.prediction.label || '').toLowerCase().includes('laptop')) hints.push('Обережно з вологою біля клавіатури.');
  return [...new Set(hints)].slice(0,5);
}
function addManualTask(){
  const note = document.getElementById('taskInput').value.trim();
  if(!note){
    setScanStatus(false, 'Введи хоча б короткий опис завдання.');
    return;
  }
  const task = {
    id: crypto.randomUUID(),
    text: note,
    label:'Середньо',
    xp:30,
    coins:90,
    minutes:15,
    action:'clean',
    objectType:'generic',
    tips:['Розбий задачу на кроки','Після виконання зможеш видалити її вручну'],
    aiLabel:'manual',
    aiConfidence:0,
    dirtyScore:0,
    volumeScore:0,
    beforeImage:'',
    afterImage:'',
    beforeScan:null,
    afterScan:null,
    startedAt:null,
    status:'new'
  };
  state.tasks.unshift(task);
  setScanStatus(true, 'Ручне завдання додано.');
  log('Ручне завдання додано: ' + note);
  document.getElementById('taskInput').value = '';
  save();
  update();
}
async function createTaskFromPhoto(){
  const note = document.getElementById('taskInput').value.trim();
  document.getElementById('cameraInfo').textContent = 'AI аналізує фото...';
  const scan = await captureFrame();
  
const rawLabel = scan.prediction.label || "";
const labelKey = rawLabel.toLowerCase().split(" ")[0];
const uaName = UA_OBJECTS[labelKey] || "об'єкт";
const mapped = mapLabelToTask(labelKey, note);

  const label = getDifficulty(scan.metrics.dirtyScore, scan.metrics.volumeScore);
  const minutes = getMinutes(mapped.baseMinutes, scan.metrics.dirtyScore, scan.metrics.volumeScore);
  const reward = getReward(minutes, label);
  const task = {
    id: crypto.randomUUID(),
    text: mapped.text,
    label,
    xp: reward.xp,
    coins: reward.coins,
    minutes,
    action: mapped.action,
    objectType: mapped.objectType,
    tips: buildHints(scan, mapped),
    aiLabel: scan.prediction.label,
    aiConfidence: scan.prediction.confidence,
    dirtyScore: scan.metrics.dirtyScore,
    volumeScore: scan.metrics.volumeScore,
    beforeImage: scan.image,
    afterImage: '',
    beforeScan: scan,
    afterScan: null,
    startedAt:null,
    status:'new'
  };
  state.tasks.unshift(task);
  setScanStatus(true,
    'AI побачив: ' + scan.prediction.label + ' (' + scan.prediction.confidence + '%), ' +
    'бруд ' + scan.metrics.dirtyScore + '/100, обсяг ' + scan.metrics.volumeScore + '/100, ' +
    'час ' + minutes + ' хв, нагорода ' + reward.xp + ' XP / ' + reward.coins + ' монет.'
  );
  log('AI створив завдання: ' + task.text);
  document.getElementById('taskInput').value = '';
  closeCamera();
  save();
  update();
}
function compareScans(before, after, expectedType){
  const label = String(after.prediction.label || '').toLowerCase();
  const beforeLabel = String((before.prediction && before.prediction.label) || '').toLowerCase();

  const byType =
    (expectedType === 'laptop' && (label.includes('laptop') || label.includes('keyboard') || label.includes('computer'))) ||
    (expectedType === 'desk' && (label.includes('desk') || label.includes('table'))) ||
    (expectedType === 'tech' && (label.includes('keyboard') || label.includes('mouse'))) ||
    (expectedType === 'shelf' && (label.includes('shelf') || label.includes('bookcase') || label.includes('wardrobe'))) ||
    (expectedType === 'dishes' && (label.includes('cup') || label.includes('plate') || label.includes('bowl') || label.includes('bottle'))) ||
    expectedType === 'generic' || expectedType === 'device';

  const sameByBeforeLabel =
    beforeLabel && label && (
      label.includes(beforeLabel.split(',')[0].trim()) ||
      beforeLabel.includes(label.split(',')[0].trim())
    );

  const dirtyImprovement = before.metrics.dirtyScore - after.metrics.dirtyScore;
  const clutterImprovement = ((before.metrics.clutter || 0) - (after.metrics.clutter || 0)) * 18;
  const brightnessBonus = Math.max(0, ((after.metrics.brightRatio || 0) - (before.metrics.brightRatio || 0)) * 20);
  const totalImprovement = dirtyImprovement + clutterImprovement + brightnessBonus;

  // If recognition is weak or weird, still allow success by cleanliness improvement.
  const recognitionWeak = (after.prediction.confidence || 0) < 35;
  const sameObject = byType || sameByBeforeLabel || recognitionWeak;

  // Success if object seems same and visibly cleaner.
  const success = sameObject && totalImprovement >= 5;

  return {
    sameObject,
    totalImprovement: Math.round(totalImprovement),
    success
  };
}
async function finishVerification(){
  const task = state.tasks.find(t => t.id === verifyTaskId);
  if(!task) return;
  document.getElementById('cameraInfo').textContent = 'AI перевіряє фото після прибирання...';
  const scan = await captureFrame();
  const result = compareScans(task.beforeScan, scan, task.objectType);

  task.afterImage = scan.image;
  task.afterScan = scan;

  if(result.success){
    task.status = 'done';
    state.stats.completed += 1;
    state.gold += task.coins;
    gainXp(task.xp);
    applyDamage(task.xp, task.action);
    playTaskAnimation(task.action);
    log('AI підтвердив прибирання: ' + task.text);
    setScanStatus(true, 'Перевірка успішна. AI бачить покращення на ' + result.totalImprovement + ' балів.');
  }else{
    task.status = 'failed';
    const dmg = result.sameObject ? 1 : 2;
    damageHero(dmg, result.sameObject ? 'предмет майже не став чистішим' : 'на фото інший предмет');
    setScanStatus(false, result.sameObject
      ? 'AI не побачив достатнього очищення. Втрачено ' + dmg + ' життя.'
      : 'AI не зміг підтвердити, що це той самий або чистіший предмет. Втрачено ' + dmg + ' життя.');
  }

  verifyTaskId = null;
  closeCamera();
  save();
  update();
}
function verifyTask(id){
  const task = state.tasks.find(t => t.id === id);
  if(!task || !task.startedAt || task.status === 'done' || task.status === 'failed') return;
  if(!taskReady(task)){
    setScanStatus(false, 'Ще рано перевіряти. Дочекайся таймера.');
    return;
  }
  openCamera('verify', id);
}
function buyItem(item){
  const prices = {bandage:40, medkit:90, boost_xp:120};
  const price = prices[item];
  const box = document.getElementById('shopMessage');
  if(state.gold < price){
    box.className = 'scan-status bad';
    box.textContent = 'Недостатньо монет.';
    return;
  }
  state.gold -= price;
  if(item === 'bandage'){
    state.bandages += 1;
    box.textContent = 'Куплено бинт.';
  }else if(item === 'medkit'){
    state.medkits += 1;
    box.textContent = 'Куплено аптечку.';
  }else if(item === 'boost_xp'){
    xpBoost = true;
    box.textContent = 'Буст XP активний для наступного успішного завдання.';
  }else{
    state.gold += price;
    box.className = 'scan-status bad';
    box.textContent = 'Цей предмет недоступний.';
    save();
    update();
    return;
  }
  box.className = 'scan-status ok';
  save();
  update();
}

function bindEvents(){
  document.getElementById('addAiBtn').addEventListener('click', () => openCamera('create'));
  document.getElementById('addManualBtn').addEventListener('click', addManualTask);
  document.getElementById('dailyClaim').addEventListener('click', claimDaily);
  document.getElementById('useBandageBtn').addEventListener('click', useBandage);
  document.getElementById('useMedkitBtn').addEventListener('click', useMedkit);
  document.getElementById('closeCameraBtn').addEventListener('click', closeCamera);
  document.getElementById('switchCameraBtn').addEventListener('click', async () => {
    facingMode = facingMode === 'environment' ? 'user' : 'environment';
    await startCamera();
  });
  document.getElementById('captureBtn').addEventListener('click', async () => {
    try{
      if(cameraMode === 'create') await createTaskFromPhoto();
      else await finishVerification();
    }catch(err){
      document.getElementById('cameraInfo').textContent = 'Помилка AI: ' + err.message;
      log('Помилка AI: ' + err.message);
    }
  });
  document.querySelectorAll('[data-buy]').forEach(btn => btn.addEventListener('click', () => buyItem(btn.dataset.buy)));
}

window.startTask = startTask;
window.verifyTask = verifyTask;
window.deleteTask = deleteTask;
window.startDaily = startDaily;
window.finishDaily = finishDaily;

load();
bindEvents();
update();
setInterval(update, 1000);
