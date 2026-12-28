import { CHOICES } from '../../app/src/operations/config';

export const ADMIN_SCRIPT =
  'const CHOICES=' +
  JSON.stringify(CHOICES) +
  ';\n' +
  String.raw`
const $ = id => document.getElementById(id);
let key = '', config, templates = [], profile, profileCode, active = 'launches', chatTimer;
const request = async (path, data, method = data === undefined ? 'GET' : 'PUT') => {
  const response = await fetch('/api/admin/' + path, {
    method,
    headers: {Authorization: 'Bearer ' + key, ...(data === undefined ? {} : {'Content-Type':'application/json'})},
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  if (!response.ok) {
    const message = {400:'Перевірте значення полів.',401:'Ключ адміністратора недійсний.',409:'Дані вже змінено. Оновіть їх і спробуйте ще раз.',503:'Цей розділ зараз недоступний.'}[response.status];
    throw Error(message ?? ('Помилка сервера ' + response.status));
  }
  return response.json();
};
function status(text, error = false) {
  $('message').textContent = text;
  $('message').toggleAttribute('data-error', error);
}
async function action(run, saved = '') {
  try { status('Завантаження…'); await run(); status(saved); } catch (error) { status(error.message, true); }
}
const num = value => Number(value ?? 0).toLocaleString('uk');
const iso = timestamp => new Date(timestamp).toISOString().slice(0,10);
$('to').value = $('quest-date').value = iso(Date.now());
$('from').value = iso(Date.now() - 6 * 86400000);
function row(list) {
  const tr = document.createElement('tr');
  for (const value of list) {
    const td = tr.insertCell();
    if (value instanceof Node) td.append(value); else td.textContent = value;
  }
  return tr;
}
async function report() {
  const result = await request('report?from=' + $('from').value + '&to=' + $('to').value);
  const peak = Math.max(1, ...result.periods.map(p => (p.counters['page:drive'] ?? 0) + (p.counters['page:fly'] ?? 0)));
  $('report').replaceChildren(...result.periods.map(({name, counters:c}) => {
    const bar = document.createElement('progress');
    bar.max = peak;
    bar.value = (c['page:drive'] ?? 0) + (c['page:fly'] ?? 0);
    bar.setAttribute('aria-label', num(bar.value) + ' запусків');
    return row([name,...['page:start','page:drive','page:fly','page:build','loaded'].map(k => num(c[k])),bar]);
  }));
  if (!result.periods.length) $('report').append(row(['За цей період немає даних']));
}
async function chat() {
  const messages = await request('chat');
  if (!key || active !== 'chat') return;
  $('messages').replaceChildren(...messages.slice().reverse().map(m => row([
    new Date(m.at ?? m.ts).toLocaleString('uk'), m.source === 'tg' ? 'Telegram' : 'Гра', m.nick, m.text,
  ])));
}
function tab(name) {
  clearInterval(chatTimer);
  active = name;
  for (const button of document.querySelectorAll('[data-tab]')) {
    button.setAttribute('aria-selected', String(button.dataset.tab === name));
    $(button.dataset.tab).hidden = button.dataset.tab !== name;
  }
  if (name === 'chat') {
    void action(chat);
    chatTimer = setInterval(() => void chat().catch(error => status(error.message,true)), 15000);
  }
}
for (const button of document.querySelectorAll('[data-tab]')) button.onclick = () => tab(button.dataset.tab);
$('login').onsubmit = e => {
  e.preventDefault();
  void action(async () => {
    key = $('key').value;
    try {
      [config, templates] = await Promise.all([request('config'), request('templates')]);
      await report();
    } catch (error) { key = ''; throw error; }
    $('key').value = '';
    $('login').hidden = true; $('panel').hidden = false; $('logout').hidden = false;
    $('quest-template').replaceChildren(new Option('Без завдання',''), ...templates.map(q=>new Option(q.day+' · '+q.name,q.day)));
    renderConfig(); tab('launches');
  });
};
$('logout').onclick = () => {
  clearInterval(chatTimer);
  key = ''; config = undefined; profile = undefined; profileCode = undefined;
  for (const id of ['quest-list','cinema-list','report','messages','device-fields']) $(id).replaceChildren();
  $('device-load').reset(); $('device-edit').hidden = true;
  $('login').hidden = false; $('panel').hidden = true; $('logout').hidden = true;
  $('key').focus(); status('');
};
$('report-form').onsubmit = e => {e.preventDefault(); void action(report)};
$('chat-refresh').onclick = () => void action(chat);

const titles = {quality:'Якість',time:'Час доби',weather:'Погода',season:'Сезон',camera:'Камера',physics:'Фізика',minimap:'Мінімапа'};
const values = {null:'Автоматично',true:'Увімкнено',false:'Вимкнено',low:'Низька',medium:'Середня',high:'Висока',day:'День',dusk:'Вечір',night:'Ніч',auto:'Авто',clear:'Ясно',rain:'Опади',fog:'Туман',random:'Мінлива',summer:'Літо',winter:'Зима',first:'Від першої особи',third:'Ззаду',orbit:'Орбіта',real:'Реалістична',arcade:'Аркадна'};
$('device-load').onsubmit = e => {
  e.preventDefault();
  void action(async () => {
    const code = $('device').value;
    const next = await request('devices', {code}, 'POST');
    profile = next; profileCode = code;
    $('device-fields').replaceChildren(...Object.entries(CHOICES).map(([name, choices]) => {
      const label = document.createElement('label'), select = document.createElement('select');
      label.textContent = titles[name];
      select.name = name;
      select.append(new Option('Налаштування гравця',''), ...choices.map(value => new Option(values[value] ?? String(value), JSON.stringify(value))));
      select.value = Object.hasOwn(profile.value,name) ? JSON.stringify(profile.value[name]) : '';
      label.append(select);
      return label;
    }));
    $('device-edit').hidden = false;
  });
};
$('device-edit').onsubmit = e => {
  e.preventDefault();
  void action(async () => {
    if (!profile || $('device').value !== profileCode) throw Error('Спочатку відкрийте цей код пристрою.');
    const value = Object.fromEntries([...new FormData(e.target)].filter(([,v]) => v !== '').map(([k,v]) => [k,JSON.parse(v)]));
    profile = await request('devices', {code:profileCode,revision:profile.revision,value});
  }, 'Налаштування збережено.');
};
async function saveConfig(edit) {
  const value = structuredClone(config.value);
  edit(value);
  try {config = await request('config', {revision:config.revision,value});}
  catch (error) {config = await request('config'); renderConfig(); throw error;}
  renderConfig();
}
function renderConfig() {
  $('quest-list').replaceChildren(...Object.entries(config.value.quests).sort().map(([date,day]) => {
    const li = document.createElement('li');
    li.textContent = date + ' · ' + (templates.find(q=>q.day===day)?.name ?? 'Без завдання');
    return li;
  }));
  $('cinema-list').replaceChildren(...config.value.cinema.map(show => {
    const li = document.createElement('li'), button = document.createElement('button');
    li.textContent = new Date(show.from).toLocaleString('uk') + ' — ' + new Date(show.to).toLocaleString('uk') + ' · ' + show.title + ' · ' + show.channel + ' ';
    button.textContent = 'Вилучити показ';
    button.onclick = () => void action(() => saveConfig(value => { value.cinema = value.cinema.filter(s => s.from !== show.from); }));
    li.append(button);
    return li;
  }));
  const selected = config.value.quests[$('quest-date').value];
  $('quest-template').value = selected ?? '';
  preview();
}
function preview() {
  const value = templates.find(q => q.day === $('quest-template').value);
  $('quest-preview').textContent = value ? value.task + ' · Винагорода ' + value.reward + ' ₴' : '';
}
$('quest-date').onchange = renderConfig;
$('quest-template').onchange = preview;
$('quest-form').onsubmit = e => {
  e.preventDefault();
  void action(() => saveConfig(value => {value.quests[$('quest-date').value] = $('quest-template').value || null;}), 'Квест збережено.');
};
$('quest-reset').onclick = () => void action(() => saveConfig(value => {delete value.quests[$('quest-date').value];}), 'Відновлено стандартний календар.');
$('cinema-form').onsubmit = e => {
  e.preventDefault();
  void action(async () => {
    await saveConfig(value => value.cinema.push({
      from:new Date($('show-from').value).toISOString(),to:new Date($('show-to').value).toISOString(),
      videoId:$('video-id').value,title:$('video-title').value,note:$('video-note').value,channel:$('video-channel').value,
    }));
    e.target.reset();
  }, 'Показ додано.');
};
`;
