import { getLevel, LEVELS, SUBJECTS, type LevelId, type Subject } from '../config/difficulty';
import { effectiveLevel, PASS_PERCENT, PASSES_NEEDED, unlockedIndex } from '../missions/rules';
import type { AudioManager } from '../core/audio';
import type { QualitySetting } from '../core/quality';
import { SaveSystem, type BackupId } from '../core/save';
import { describe } from './profiles';
import type { Speech, SpeechResult, SpeechSource } from '../core/speech';
import type { SpeechLang } from '../core/speechText';

export interface SettingsHooks {
  onGraphics: (q: QualitySetting) => void;
  onGps: () => void;
  onTraffic: () => void;
  onChange: () => void;
  /** eksport / import / kopia / PIN zapisu */
  onSaveAction: (action: SaveAction) => void;
}

export type SaveAction = 'export' | 'import' | 'pin' | { restore: BackupId };

/** Ekran ustawień: dźwięk, grafika, GPS, poziomy trudności, głosy lektora. */
export class SettingsUI {
  private root = document.getElementById('settings')!;
  private body = document.getElementById('settingsBody')!;
  open = false;
  onClose: (() => void) | null = null;
  /** wyniki testów dźwięku (zostają po odświeżeniu widoku) */
  private tests: Partial<Record<SpeechLang, { text: string; bad: boolean }>> = {};

  constructor(private save: SaveSystem, private speech: Speech, private audio: AudioManager, private hooks: SettingsHooks) {
    document.getElementById('settingsClose')!.onclick = () => this.toggle(false);
    this.speech.onVoices(() => this.open && this.render());
  }

  toggle(v?: boolean): void {
    this.open = v ?? !this.open;
    this.root.classList.toggle('hidden', !this.open);
    if (this.open) this.render();
    else {
      this.speech.stop('settings');
      this.tests = {};
      this.onClose?.();
    }
  }

  /** odświeża widok (np. po ustawieniu PIN-u) */
  refresh(): void {
    if (this.open) this.render();
  }

  private get st() {
    return this.save.data.settings;
  }

  private voiceRows(lang: SpeechLang, flag: string, name: string, key: 'voiceEn' | 'voiceEs' | 'voicePl'): string {
    const all = this.speech.voicesFor(lang);
    const cur = this.st.speech[key];
    // najlepsze na górze; bardzo długie listy (Linux z eSpeak) przycinamy, ale wybrany głos zostaje
    const list = all.filter((v, i) => i < 30 || v.voiceURI === cur);
    const select = list.length
      ? `<select data-voice="${key}" aria-label="Głos urządzenia: ${name}"><option value="">Głos urządzenia: automatycznie (${this.speech.voiceFor(lang)?.name ?? '—'})</option>${list.map((v) => `<option value="${v.voiceURI}" ${cur === v.voiceURI ? 'selected' : ''}>${v.name} (${v.lang})</option>`).join('')}</select>`
      : `<span class="small">To urządzenie nie ma głosu w tym języku – czytają nagrania z gry.</span>`;
    const t = this.tests[lang];
    return `
      <div class="set-row snd-test"><b>${flag} ${name}</b>
        <button class="btn small" data-sample="${lang}">▶ Test</button>
        <button class="btn small" data-sample="${lang}" data-slow="1">🐢 Wolno</button>
        <span class="snd-result${t?.bad ? ' bad' : ''}" data-result="${lang}">${t?.text ?? `czyta: ${this.speech.describe(lang)}`}</span>
      </div>
      <div class="set-row">${select}</div>`;
  }

  private async test(lang: SpeechLang, slow: boolean): Promise<void> {
    this.setResult(lang, '⏳ Odtwarzam…');
    const r: SpeechResult = await this.speech.sample(lang, slow);
    if (r.reason === 'cancelled') return;
    const why: Record<string, string> = {
      volume: 'głośność lektora jest na 0% (suwak niżej)',
      'no-source': 'brak nagrania i głosu w urządzeniu',
      blocked: 'przeglądarka zablokowała dźwięk – dotknij przycisku jeszcze raz',
      error: 'błąd odtwarzania',
    };
    if (r.ok) this.setResult(lang, `✔ Odtworzono (${r.source === 'recording' ? 'nagranie z gry' : `głos urządzenia: ${r.voice}`}). Nie słychać? Sprawdź głośność i wyciszenie telefonu.`);
    else this.setResult(lang, `❌ Nie działa: ${why[r.reason ?? 'error'] ?? 'błąd odtwarzania'}.`, true);
  }

  private setResult(lang: SpeechLang, text: string, bad = false): void {
    this.tests[lang] = { text, bad };
    const el = this.body.querySelector(`[data-result="${lang}"]`);
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('bad', bad);
  }

  private render(): void {
    const s = this.st;
    const levelRows = SUBJECTS.map((sub) => {
      const cur = effectiveLevel(this.save.data, sub.id);
      const open = unlockedIndex(this.save.data.passes, sub.id);
      return `<div class="set-row"><b>${sub.icon} ${sub.name}</b><div class="seg">${LEVELS.map((l, i) => (i > open ? `<button class="locked" data-subj="${sub.id}" data-lv="${l.id}" disabled title="Zamknięty – zalicz lekcje na niższym poziomie">🔒 ${l.name}</button>` : `<button class="${l.id === cur ? 'on' : ''}" data-subj="${sub.id}" data-lv="${l.id}" style="--c:${l.color}">${l.icon} ${l.name}</button>`)).join('')}</div></div>`;
    }).join('');
    const tog = (id: string, label: string, on: boolean) => `<label class="tog"><input type="checkbox" data-tog="${id}" ${on ? 'checked' : ''}><span>${label}</span></label>`;
    this.body.innerHTML = `
      <h3>🎮 Gra</h3>
      <div class="set-row">${tog('sound', '🔊 Dźwięk', s.sound)}${tog('music', '🎵 Muzyka', s.music)}</div>
      <div class="set-row">${tog('showFps', '📈 Pokaż licznik FPS', s.showFps)}</div>
      <div class="set-row"><b>🖥️ Grafika</b><div class="seg">${(['auto', 'low', 'medium', 'high'] as const).map((q) => `<button class="${s.graphics === q ? 'on' : ''}" data-gfx="${q}">${{ auto: '✨ Automatyczna', low: 'Niska', medium: 'Średnia', high: 'Wysoka' }[q]}</button>`).join('')}</div></div>
      <div class="set-row"><b>🌗 Pora dnia</b><div class="seg">${(['auto', 'day'] as const).map((q) => `<button class="${s.dayCycle === q ? 'on' : ''}" data-cycle="${q}">${q === 'auto' ? '🌅 Zmienia się' : '☀️ Zawsze dzień'}</button>`).join('')}</div></div>
      <div class="set-row"><b>🚗 Ruch uliczny</b><div class="seg">${(['off', 'low', 'medium', 'high'] as const).map((q) => `<button class="${s.traffic === q ? 'on' : ''}" data-traffic="${q}">${{ off: 'Wyłączony', low: 'Mały', medium: 'Średni', high: 'Duży' }[q]}</button>`).join('')}</div></div>
      <p class="small">Auta i przechodnie w mieście. Na słabszym telefonie przy niskiej grafice będzie ich mniej.</p>
      <h3>📍 GPS</h3>
      <div class="set-row">${tog('gpsLights', '🟣 Linia GPS na jezdni', s.gpsLights)}${tog('gpsVoice', '🗣️ Głos nawigacji po polsku', s.gpsVoice)}</div>
      <h3>💾 Zapis gry – ${this.save.info.icon} ${this.save.info.name}</h3>
      <div class="set-row"><button class="btn small" data-act="export">⬇️ Eksport do pliku</button><button class="btn small" data-act="import">⬆️ Import z pliku</button><button class="btn small" data-act="pin">🔒 ${SaveSystem.hasPin(this.save.profile) ? 'Zmień lub usuń PIN' : 'Ustaw PIN'}</button></div>
      <div class="set-row"><b>↩️ Przywróć kopię</b>${this.save.backups().map((b) => `<button class="btn small" data-restore="${b.id}">${b.label}: ${describe(b.data)}</button>`).join('') || '<span class="small">jeszcze nie ma kopii</span>'}</div>
      <p class="small">Zapisy są tylko w tej przeglądarce. Żeby przenieść grę na inne urządzenie, zrób eksport i wczytaj plik tam. PIN chroni przed przypadkową zmianą na wspólnym urządzeniu.</p>
      <h3>🧠 Poziom trudności</h3>
      ${levelRows}
      <p class="small">Zamknięty poziom 🔒 otworzy się po zaliczeniu ${PASSES_NEEDED} lekcji na poprzednim (co najmniej ${PASS_PERCENT[0]}% dobrze od razu, na Mistrza ${PASS_PERCENT[2]}%).</p>
      <div class="set-row">${tog('autoLevel', '🤖 Automatycznie dostosuj trudność (po misji)', s.autoLevel)}</div>
      <h3>🗣️ Wymowa i głos lektora</h3>
      <div class="set-row"><b>🎙️ Kto czyta</b><div class="seg">${(['auto', 'recorded', 'device'] as const).map((q) => `<button class="${this.speech.source === q ? 'on' : ''}" data-source="${q}">${{ auto: '✨ Automatycznie', recorded: '🎧 Nagrania z gry', device: '📱 Głos urządzenia' }[q]}</button>`).join('')}</div></div>
      <p class="small">Automatycznie: naturalny głos urządzenia, a jeśli go nie ma – nagrania dołączone do gry. Słychać je bez głosów systemowych i bez opłat.</p>
      ${this.voiceRows('en', '🇬🇧', 'Angielski', 'voiceEn')}
      ${this.voiceRows('es', '🇪🇸', 'Hiszpański', 'voiceEs')}
      ${this.voiceRows('pl', '🇵🇱', 'Polski', 'voicePl')}
      <div class="set-row"><b>🔈 Głośność lektora</b><input type="range" min="0" max="1" step="0.05" value="${s.speech.volume}" data-range="volume" aria-label="Głośność lektora"><span id="volVal">${Math.round(s.speech.volume * 100)}%</span></div>
      <div class="set-row"><b>⏱️ Szybkość mówienia</b><input type="range" min="0.5" max="1.1" step="0.05" value="${s.speech.rate}" data-range="rate" aria-label="Szybkość mówienia"><span id="rateVal">${s.speech.rate.toFixed(2)}</span></div>
      <p class="small">Zwykła prędkość: 0,85. Przycisk 🐢 czyta wolniej. Nic nie słychać? Zwiększ głośność urządzenia; na iPhonie i iPadzie sprawdź też wyłącznik dźwięku i tryb cichy.</p>`;
    this.bind();
  }

  private bind(): void {
    const s = this.st;
    this.body.querySelectorAll<HTMLInputElement>('[data-tog]').forEach((el) => {
      el.onchange = () => {
        const k = el.dataset.tog!;
        (s as unknown as Record<string, boolean>)[k] = el.checked;
        if (k === 'sound' || k === 'music') {
          this.audio.sound = s.sound;
          this.audio.music = s.music;
          this.audio.apply();
        }
        if (k === 'gpsLights' || k === 'gpsVoice') this.hooks.onGps();
        this.save.markDirty();
        this.hooks.onChange();
      };
    });
    this.body.querySelectorAll<HTMLButtonElement>('[data-act]').forEach((b) => (b.onclick = () => this.hooks.onSaveAction(b.dataset.act as SaveAction)));
    this.body.querySelectorAll<HTMLButtonElement>('[data-restore]').forEach((b) => (b.onclick = () => this.hooks.onSaveAction({ restore: b.dataset.restore as BackupId })));
    this.body.querySelectorAll<HTMLButtonElement>('[data-gfx]').forEach((b) => (b.onclick = () => {
      s.graphics = b.dataset.gfx as never;
      this.hooks.onGraphics(s.graphics);
      this.save.markDirty();
      this.render();
    }));
    this.body.querySelectorAll<HTMLButtonElement>('[data-traffic]').forEach((b) => (b.onclick = () => {
      s.traffic = b.dataset.traffic as typeof s.traffic;
      this.save.markDirty();
      this.hooks.onTraffic();
      this.render();
    }));
    this.body.querySelectorAll<HTMLButtonElement>('[data-cycle]').forEach((b) => (b.onclick = () => {
      s.dayCycle = b.dataset.cycle as 'auto' | 'day';
      this.save.markDirty();
      this.render();
    }));
    this.body.querySelectorAll<HTMLButtonElement>('[data-lv]:not(:disabled)').forEach((b) => (b.onclick = () => {
      const subject = b.dataset.subj as Subject;
      if (getLevel(b.dataset.lv as LevelId).index > unlockedIndex(this.save.data.passes, subject)) return; // zamkniętego nie włączymy
      this.save.data.levels[subject] = b.dataset.lv as LevelId;
      this.save.markDirty();
      this.audio.click();
      this.render();
    }));
    this.body.querySelectorAll<HTMLSelectElement>('[data-voice]').forEach((el) => (el.onchange = () => {
      s.speech[el.dataset.voice as 'voiceEn'] = el.value;
      this.speech.resetFailures();
      this.tests = {};
      this.save.markDirty();
      this.render();
    }));
    this.body.querySelectorAll<HTMLButtonElement>('[data-source]').forEach((b) => (b.onclick = () => {
      s.speech.source = b.dataset.source as SpeechSource;
      s.speech.mp3 = true; // dawne „bez MP3” zastępuje teraz wybór źródła
      this.speech.resetFailures();
      this.tests = {};
      this.save.markDirty();
      this.render();
    }));
    this.body.querySelectorAll<HTMLButtonElement>('[data-sample]').forEach((b) => (b.onclick = () => void this.test(b.dataset.sample as SpeechLang, !!b.dataset.slow)));
    this.body.querySelectorAll<HTMLInputElement>('[data-range]').forEach((el) => (el.oninput = () => {
      const v = Number(el.value);
      if (el.dataset.range === 'volume') {
        s.speech.volume = v;
        document.getElementById('volVal')!.textContent = `${Math.round(v * 100)}%`;
      } else {
        s.speech.rate = v;
        document.getElementById('rateVal')!.textContent = v.toFixed(2);
      }
      this.save.markDirty();
    }));
  }
}
