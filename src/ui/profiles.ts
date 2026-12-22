/**
 * Profile graczy: wybór na ekranie startowym, klawiatura PIN oraz eksport / import zapisu do pliku.
 */
import { levelOf } from '../core/progress';
import { PROFILES, SaveSystem, type ProfileId, type SaveData } from '../core/save';

const $ = (id: string) => document.getElementById(id)!;
const info = (id: ProfileId) => PROFILES.find((p) => p.id === id)!;

export function describe(d: { money: number; xp: number; savedAt: number }): string {
  const when = d.savedAt ? new Date(d.savedAt).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
  return `🪙 ${d.money} · ⭐ ${levelOf(d.xp).level}${when ? ` · ${when}` : ''}`;
}

/** duże przyciski „Kto gra?” na ekranie startowym */
export function renderProfiles(box: HTMLElement, current: ProfileId, onPick: (id: ProfileId) => void): void {
  box.innerHTML = PROFILES.map((p) => {
    const s = SaveSystem.summary(p.id);
    return `<button type="button" class="prof ${p.id === current ? 'on' : ''}" data-prof="${p.id}" aria-pressed="${p.id === current}">
      <span class="prof-ico">${p.icon}</span><b>${p.name}${SaveSystem.hasPin(p.id) ? ' 🔒' : ''}</b>
      <small>${s ? `🪙 ${s.money} · ⭐ ${levelOf(s.xp).level}` : 'nowa gra'}</small></button>`;
  }).join('');
  box.querySelectorAll<HTMLButtonElement>('[data-prof]').forEach((b) => (b.onclick = () => onPick(b.dataset.prof as ProfileId)));
}

interface PadOptions {
  title: string;
  digits?: number;
  extra?: string;
  /** np. „Zły PIN” */
  error?: string;
}

/** klawiatura numeryczna (dotyk, mysz i cyfry z klawiatury); null = anulowano */
function pad(o: PadOptions): Promise<{ value: string } | { extra: true } | null> {
  const root = $('pinDialog');
  const card = root.firstElementChild as HTMLElement;
  const max = o.digits ?? 4;
  let v = '';
  return new Promise((resolve) => {
    const draw = () => {
      card.querySelector('.pin-dots')!.textContent = max <= 4 ? '●'.repeat(v.length) + '○'.repeat(max - v.length) : v || '…';
    };
    const done = (r: { value: string } | { extra: true } | null) => {
      root.classList.add('hidden');
      window.removeEventListener('keydown', key, true);
      resolve(r);
    };
    const push = (c: string) => {
      if (v.length >= max) return;
      v += c;
      draw();
      if (max <= 4 && v.length === max) setTimeout(() => done({ value: v }), 120);
    };
    const key = (e: KeyboardEvent) => {
      e.stopPropagation();
      e.preventDefault();
      if (/^[0-9]$/.test(e.key)) push(e.key);
      else if (e.key === 'Backspace') ((v = v.slice(0, -1)), draw());
      else if (e.key === 'Enter' && v) done({ value: v });
      else if (e.key === 'Escape') done(null);
    };
    card.innerHTML = `<h2>${o.title}</h2>${o.error ? `<p class="pin-err">${o.error}</p>` : ''}<div class="pin-dots"></div>
      <div class="pin-keys">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'OK'].map((k) => `<button type="button" data-k="${k}">${k}</button>`).join('')}</div>
      <div class="menu-buttons">${o.extra ? `<button type="button" class="btn small" data-x>${o.extra}</button>` : ''}<button type="button" class="btn small red" data-c>Anuluj</button></div>`;
    card.querySelectorAll<HTMLButtonElement>('[data-k]').forEach((b) => (b.onclick = () => {
      const k = b.dataset.k!;
      if (k === '⌫') ((v = v.slice(0, -1)), draw());
      else if (k === 'OK') v && done({ value: v });
      else push(k);
    }));
    card.querySelector<HTMLButtonElement>('[data-c]')!.onclick = () => done(null);
    const x = card.querySelector<HTMLButtonElement>('[data-x]');
    if (x) x.onclick = () => done({ extra: true });
    window.addEventListener('keydown', key, true);
    // inaczej Enter „kliknąłby” jeszcze raz przycisk, który otworzył klawiaturę
    (document.activeElement as HTMLElement | null)?.blur();
    draw();
    root.classList.remove('hidden');
  });
}

/** pytanie „dla rodzica” przy zapomnianym PIN-ie */
async function parentCheck(): Promise<boolean> {
  const a = 12 + Math.floor(Math.random() * 37);
  const b = 3 + Math.floor(Math.random() * 7);
  const r = await pad({ title: `Pytanie dla rodzica: ${a} × ${b} = ?`, digits: 5 });
  return !!r && 'value' in r && Number(r.value) === a * b;
}

/** pyta o PIN, jeśli profil go ma; true = można wejść */
export async function unlockProfile(id: ProfileId): Promise<boolean> {
  if (SaveSystem.isUnlocked(id)) return true;
  let error = '';
  for (;;) {
    const r = await pad({ title: `${info(id).icon} PIN gracza ${info(id).name}`, extra: 'Nie pamiętam PIN-u', error });
    if (!r) return false;
    if ('extra' in r) {
      if (await parentCheck()) {
        SaveSystem.setPin(id, null);
        return true;
      }
      error = 'To nie ta odpowiedź.';
    } else if (SaveSystem.checkPin(id, r.value)) {
      SaveSystem.unlock(id);
      return true;
    } else error = 'Zły PIN – spróbuj jeszcze raz.';
  }
}

/** ustawianie, zmiana i usuwanie PIN-u; zwraca komunikat do pokazania */
export async function managePin(id: ProfileId): Promise<string | null> {
  if (SaveSystem.hasPin(id)) {
    const cur = await pad({ title: 'Podaj obecny PIN' });
    if (!cur || !('value' in cur)) return null;
    if (!SaveSystem.checkPin(id, cur.value)) return 'Zły PIN.';
  }
  const first = await pad({ title: 'Nowy PIN (4 cyfry)', extra: SaveSystem.hasPin(id) ? 'Usuń PIN' : undefined });
  if (!first) return null;
  if ('extra' in first) {
    SaveSystem.setPin(id, null);
    return 'PIN usunięty.';
  }
  if (first.value.length !== 4) return 'PIN musi mieć 4 cyfry.';
  const again = await pad({ title: 'Powtórz PIN' });
  if (!again || !('value' in again)) return null;
  if (again.value !== first.value) return 'PIN-y się różnią – nic nie zmieniono.';
  SaveSystem.setPin(id, first.value);
  return 'PIN ustawiony. 🔒';
}

export function downloadSave(save: SaveSystem): void {
  const a = document.createElement('a');
  const url = URL.createObjectURL(new Blob([save.exportText()], { type: 'application/json' }));
  a.href = url;
  a.download = `kubacity-${save.profile}-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** wybór pliku i potwierdzenie; true = zapisano do profilu (trzeba przeładować grę) */
export function importSave(save: SaveSystem, onError: (msg: string) => void): Promise<boolean> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return resolve(false);
      const r = file.size > 2_000_000 ? null : SaveSystem.parseImport(await file.text());
      if (!r) {
        onError('To nie jest plik zapisu KUBA CITY.');
        return resolve(false);
      }
      const me = save.info;
      const from = r.profile ? ` gracza ${info(r.profile).name}` : '';
      if (!confirm(`Wczytać zapis${from} (${describe(r.data)}) do profilu ${me.name}?\nObecny zapis zostanie jako kopia.`)) return resolve(false);
      const ok = save.importData(r.data as SaveData);
      if (!ok) onError('Nie udało się wczytać zapisu (brak miejsca w przeglądarce). Nic nie zmieniono.');
      resolve(ok);
    };
    input.click();
  });
}
