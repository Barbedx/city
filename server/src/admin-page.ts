export const ADMIN_PAGE = `<!doctype html>
<html lang="uk"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Адмінка · Місто-герой</title>
<style>
:root{color-scheme:dark;font:16px system-ui;color:#f1f5ef;background:#111914;--panel:#1b281f;--line:#33483a;--muted:#b4c3b6;--accent:#d8ed91}
*{box-sizing:border-box} body{margin:0} main{max-width:1120px;margin:auto;padding:26px clamp(15px,4vw,44px)}
header{display:flex;justify-content:space-between;align-items:center;gap:16px;border-bottom:1px solid var(--line);padding-bottom:16px}
header p,small{color:var(--muted)} h1,h2,p{margin:0 0 12px} h1{font-size:clamp(24px,4vw,38px)}
section,form.card{background:var(--panel);border:1px solid var(--line);border-radius:15px;padding:20px;margin-block:16px}
nav,form,.actions{display:flex;flex-wrap:wrap;align-items:end;gap:12px} nav{margin-top:18px}
label{display:grid;gap:6px;color:var(--muted);min-width:125px} input,select,button{font:inherit;border-radius:8px;border:1px solid var(--line);padding:8px 11px}
input,select,button{background:#111914;color:inherit} button{cursor:pointer} button.primary,button[aria-selected=true]{background:var(--accent);color:#172016}
button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid #dc9f66;outline-offset:3px}
#message{min-height:1.6em;color:var(--accent);margin-block:12px} #message[data-error]{color:#ffc5a5}
[hidden]{display:none!important}.wide{flex:1 1 230px}.wide input{width:100%}
.scroll{overflow:auto}table{border-collapse:collapse;width:100%;margin-top:12px;text-align:left}th,td{padding:9px;border-bottom:1px solid var(--line)}td{overflow-wrap:anywhere} progress{max-width:100%;accent-color:var(--accent)} li{margin-block:10px}
</style>
<main>
<header><div><p>Місто-герой</p><h1>Адміністрування</h1></div><button id="logout" hidden>Вийти</button></header>
<form id="login" class="card"><label class="wide">Ключ адміністратора<input id="key" type="password" autocomplete="off" required></label><button class="primary">Увійти</button></form>
<p id="message" role="status"></p>
<div id="panel" hidden>
<nav role="tablist" aria-label="Розділи адмінки">
<button type="button" role="tab" data-tab="launches">Запуски</button><button type="button" role="tab" data-tab="players">Налаштування гравців</button><button type="button" role="tab" data-tab="quests">Квести дня</button><button type="button" role="tab" data-tab="cinema">Кінотеатр</button><button type="button" role="tab" data-tab="chat">Чат</button>
</nav>
<section id="launches" role="tabpanel">
<h2>Запуски гри</h2><p>Денні підсумки UTC. Відкриття сторінки та готовність гри рахуються окремо.</p>
<form id="report-form"><label>Від<input type="date" id="from" required></label><label>До<input type="date" id="to" required></label><button class="primary">Оновити</button></form>
<div class="scroll"><table><thead><tr><th>Період</th><th>Старт</th><th>Гра</th><th>Політ</th><th>Редактор</th><th>Готові ігрові сесії</th><th>Запуски гри</th></tr></thead><tbody id="report"></tbody></table></div>
</section>
<section id="players" role="tabpanel" hidden>
<h2>Налаштування пристрою</h2><p>Гравець може створити код у меню гри. Зміни підхопляться при наступному запуску.</p>
<form id="device-load"><label class="wide">Код пристрою<input id="device" pattern="[a-f0-9]{32}" required autocomplete="off"></label><button>Відкрити</button></form>
<form id="device-edit" hidden><div id="device-fields" class="actions"></div><button class="primary">Зберегти</button></form>
</section>
<section id="quests" role="tabpanel" hidden>
<h2>Квести дня</h2><p>Призначення за календарною датою гравця.</p>
<form id="quest-form"><label>Дата<input type="date" id="quest-date" required></label><label class="wide">Завдання<select id="quest-template"></select></label><button class="primary">Застосувати</button><button type="button" id="quest-reset">Повернути календар</button></form>
<p id="quest-preview"></p><ul id="quest-list"></ul>
</section>
<section id="cinema" role="tabpanel" hidden>
<h2>Програма кінотеатру</h2><p>Час вводиться в часовому поясі браузера. Поза розкладом діє стандартний показ.</p>
<form id="cinema-form">
<label>Початок<input type="datetime-local" id="show-from" required></label>
<label>Кінець<input type="datetime-local" id="show-to" required></label>
<label>YouTube ID<input id="video-id" pattern="[A-Za-z0-9_\\-]{11}" required></label>
<label>Назва<input id="video-title" maxlength="100" required></label>
<label>Опис<input id="video-note" maxlength="160" required></label>
<label>Канал правовласника<input id="video-channel" maxlength="100" required></label>
<label><span><input type="checkbox" required> Показ дозволений правовласником</span></label>
<button class="primary">Додати показ</button>
</form><ul id="cinema-list"></ul>
</section>
<section id="chat" role="tabpanel" hidden>
<h2>Загальний чат</h2><p>Останні 50 повідомлень із гри та Telegram.</p><button id="chat-refresh">Оновити</button>
<div class="scroll"><table><thead><tr><th>Час</th><th>Джерело</th><th>Нік</th><th>Повідомлення</th></tr></thead><tbody id="messages"></tbody></table></div>
</section>
</div>
</main><script type="module" src="/admin.js"></script></html>`;
