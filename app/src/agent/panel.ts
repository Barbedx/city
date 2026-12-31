import type { Session } from '../app/session';
import type { BellDebug } from '../debug/bell-debug';
import { treeSwatch } from '../build/palette';
import type { Inventory } from '../build/inventory';
import { isTextField, pushEscapeLayer } from '../ui/escape';
import { mountHud, unmountHud } from '../ui/hud-regions';
import { context, pick, screenshot, trackPin, type Pin } from './context';
import './panel.css';

export function installAgent(s: Session, debug: BellDebug) {
  const toggle = document.createElement('button');
  toggle.textContent = '✦ Агент · Alt+A';
  toggle.className = 'city-agent-toggle';
  mountHud(toggle, 'top-right');
  const panel = document.createElement('aside');
  panel.className = 'city-agent';
  panel.hidden = true;
  panel.innerHTML = `<header>✦ Агент міста<button title="Закрити (Esc)">×</button></header>
  <div><select aria-label="Агент"><option value="claude">Claude Code</option><option value="mcp">MCP · зовнішній</option></select><small></small></div>
  <button class="pin"></button>
  <section aria-live="polite"></section>
  <article hidden><strong></strong><div><button class="apply">Застосувати</button><button class="reject">Відхилити</button></div></article>
  <label><input type="checkbox"> Дозволити знімок сцени</label>
  <form><textarea rows="2" maxlength="4000" aria-label="Повідомлення" placeholder="Запитайте про це місце…"></textarea><button>Надіслати</button></form>`;
  const marker = document.createElement('div');
  marker.className = 'city-agent-marker';
  marker.hidden = true;
  document.body.append(panel, marker);
  const mode = panel.querySelector('select')!,
    status = panel.querySelector('small')!,
    shot = panel.querySelector('input')!,
    input = panel.querySelector('textarea')!,
    log = panel.querySelector('section')!,
    proposal = panel.querySelector('article')!,
    form = panel.querySelector('form')!;
  const button = (name: string) => panel.querySelector<HTMLButtonElement>(name)!;
  const pinButton = button('.pin'),
    submit = button('form button');
  let ws: WebSocket | undefined, release: (() => void) | undefined;
  let pin: Pin | null = null,
    inventory: Inventory | undefined;
  let latest = '',
    busy = false,
    answer: HTMLElement | undefined;
  const history: string[] = [];
  const stopTracking = trackPin(s, marker, () => (panel.hidden ? null : pin));
  function line(text: string, own = false) {
    const el = document.createElement('p');
    el.textContent = text;
    if (own) el.className = 'own';
    log.append(el);
    if (log.childElementCount > 40) log.firstElementChild?.remove();
    log.scrollTop = log.scrollHeight;
    return el;
  }
  function refresh() {
    const ready = ws?.readyState === WebSocket.OPEN;
    status.textContent = busy
      ? 'Відповідає…'
      : ready
        ? '● Міст активний'
        : ws
          ? 'З’єднання…'
          : 'Немає зв’язку';
    pinButton.disabled = busy;
    submit.disabled = busy || !ready;
    submit.textContent = mode.value === 'mcp' ? 'Залишити для MCP' : 'Надіслати';
    pinButton.textContent = pin
      ? `◎ ${pin.x.toFixed(1)} · ${pin.z.toFixed(1)} м  ·  Змінити`
      : '◎ Вибрати точку на мапі';
  }
  const state = () => context(s, debug, pin, inventory);
  function highlight() {
    if (!pin) throw Error('Спершу виберіть точку.');
    marker.animate([{ scale: 1 }, { scale: 2.5 }, { scale: 1 }], { duration: 800, iterations: 3 });
  }
  function preview() {
    // BakeClient wraps the API anew on every read; the preview function belongs to the editor.
    const prepare = debug.build?.treePreview;
    const tree = pin && prepare?.(pin.x, pin.z);
    if (!tree) throw Error('Виберіть точку в редакторі /build.');
    proposal.hidden = false;
    proposal.querySelector('strong')!.textContent =
      `Додати дерево (${treeSwatch(tree.kind)?.label ?? 'дерево'}) · ${tree.x}, ${tree.z} м`;
    button('.apply').onclick = () => {
      proposal.hidden = true;
      line(
        prepare === debug.build?.treePreview && tree.apply()
          ? 'Дерево додано. Скасувати — Ctrl+Z.'
          : 'Не вдалося додати дерево. Перевірте шар дерев і вибір.',
      );
    };
    highlight();
  }
  button('.reject').onclick = () => {
    proposal.hidden = true;
  };
  async function tool(name: string, args: { text: string }) {
    switch (name) {
      case 'city.get_state':
        return JSON.stringify({ ...state(), latestMessage: latest });
      case 'city.capture_screenshot':
        if (!shot.checked) throw Error('Гравець не дозволив знімки.');
        return screenshot(s);
      case 'city.highlight_selection':
        highlight();
        break;
      case 'city.propose_tree':
        preview();
        break;
      case 'city.reply':
        line(args.text);
        break;
      default:
        throw Error('Невідома команда.');
    }
    return 'OK';
  }
  function disconnect() {
    ws?.close();
    ws = undefined;
    busy = false;
    answer = undefined;
    latest = '';
    history.length = 0;
    proposal.hidden = true;
    shot.checked = false;
    log.replaceChildren();
  }
  function connect() {
    disconnect();
    const mcp = mode.value === 'mcp';
    line(
      mcp
        ? 'Локальні MCP-клієнти можуть читати стан і останнє повідомлення, поки панель відкрита. Попросіть агента викликати city.get_state.'
        : 'Надсилання передасть запит і стан сцени через ваш Claude Code. Доступу до файлів немає.',
    );
    const socket = (ws = new WebSocket(
      `ws://127.0.0.1:41067/${mode.value}`,
      import.meta.env.VITE_CITY_AGENT,
    ));
    refresh();
    socket.onopen = refresh;
    socket.onclose = () => {
      if (socket !== ws) return;
      ws = undefined;
      busy = false;
      refresh();
      line('Закрийте інші панелі агента й відкрийте цю знову.');
    };
    socket.onmessage = async event => {
      if (socket !== ws) return;
      const data = JSON.parse(event.data);
      if (mcp) {
        const id = data.id;
        try {
          socket.send(JSON.stringify({ id, result: await tool(data.name, data.args) }));
        } catch (e) {
          socket.send(JSON.stringify({ id, error: true, result: String(e) }));
        }
      } else if (data.delta) {
        answer ??= line('');
        answer.append(data.delta);
        log.scrollTop = log.scrollHeight;
      } else if (data.answer || data.error) {
        const text: string = data.answer ?? data.error;
        const clean = text.replace(/\[(tree|highlight)\]\s*$/, '').trim();
        (answer ?? line('')).textContent = clean || 'Перевірте позначку.';
        if (data.answer) history.push(`Agent: ${clean}`);
        answer = undefined;
        busy = false;
        refresh();
        log.scrollTop = log.scrollHeight;
        try {
          if (/\[tree\]\s*$/.test(text)) preview();
          else if (/\[highlight\]\s*$/.test(text)) highlight();
        } catch (e) {
          line(String(e));
        }
      }
    };
  }
  mode.onchange = connect;
  form.onsubmit = async event => {
    event.preventDefault();
    const socket = ws,
      text = input.value.trim();
    if (!text || busy || socket?.readyState !== WebSocket.OPEN) return;
    line(text, true);
    input.value = '';
    latest = text;
    if (mode.value === 'mcp') return;
    busy = true;
    refresh();
    try {
      const message = JSON.stringify({
        history: history.slice(-6).join('\n').slice(-6000),
        scene: state(),
        question: text,
      });
      const image = shot.checked ? await screenshot(s) : undefined;
      if (socket !== ws) return;
      socket.send(JSON.stringify({ message, image }));
      history.push(`Player: ${text}`);
    } catch (e) {
      if (socket === ws) {
        busy = false;
        refresh();
        line(String(e));
      }
    }
  };
  input.onkeydown = e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      form.requestSubmit();
    }
  };
  const picker = document.createElement('div');
  picker.className = 'city-agent-picker';
  picker.textContent = 'Натисніть на об’єкт · Esc — скасувати';
  pinButton.onclick = () => document.body.append(picker);
  picker.onclick = e => {
    picker.remove();
    pin = pick(s, e.clientX, e.clientY);
    proposal.hidden = true;
    refresh();
    if (!pin) line('Точка поза сценою. Спробуйте ще раз.');
    else highlight();
    input.focus();
  };
  function close() {
    picker.remove();
    release?.();
    release = undefined;
    panel.hidden = true;
    toggle.hidden = false;
    disconnect();
  }
  button('header button').onclick = close;
  function open() {
    document.exitPointerLock?.();
    toggle.hidden = true;
    panel.hidden = false;
    release = pushEscapeLayer(() => (picker.isConnected ? picker.remove() : close()), true);
    const r = s.canvas.getBoundingClientRect();
    pin = pick(s, r.left + r.width / 2, r.top + r.height / 2);
    connect();
    input.focus();
    if (!inventory)
      void fetch('/__map-inventory.json')
        .then(r => r.json())
        .then(data => {
          if (data?.version === 1) inventory = data;
        })
        .catch(() => {});
  }
  toggle.onclick = open;
  function key(e: KeyboardEvent) {
    if (!e.altKey || e.code !== 'KeyA' || e.repeat || (panel.hidden && isTextField(e.target)))
      return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (panel.hidden) open();
    else close();
  }
  window.addEventListener('keydown', key, true);
  return () => {
    close();
    stopTracking();
    window.removeEventListener('keydown', key, true);
    panel.remove();
    marker.remove();
    unmountHud(toggle);
  };
}
