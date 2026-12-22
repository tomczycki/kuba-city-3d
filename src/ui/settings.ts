import { LEVELS, SUBJECTS } from '../config/difficulty';
import type { AudioManager } from '../core/audio';
import type { QualitySetting } from '../core/quality';
import { SaveSystem, type BackupId } from '../core/save';
import { describe } from './profiles';
import { LANG_NAMES, type Speech, type SpeechLang } from '../core/speech';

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

  constructor(private save: SaveSystem, private speech: Speech, private audio: AudioManager, private hooks: SettingsHooks) {
    document.getElementById('settingsClose')!.onclick = () => this.toggle(false);
    this.speech.onVoices(() => this.open && this.render());
  }

  toggle(v?: boolean): void {
    this.open = v ?? !this.open;
    this.root.classList.toggle('hidden', !this.open);
    if (this.open) this.render();
    else {
      this.speech.stop();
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

  private voiceSelect(lang: SpeechLang, key: 'voiceEn' | 'voiceEs' | 'voicePl'): string {
    const list = this.speech.voicesFor(lang);
    if (!list.length) return `<div class="warn">⚠️ Na tym urządzeniu nie ma głosu (${LANG_NAMES[lang]}). Zainstaluj głos w ustawieniach systemu albo użyj Chrome/Edge.</div>`;
    const cur = this.st.speech[key];
    const best = this.speech.voiceFor(lang);
    const opts = [`<option value="">Automatycznie (najlepszy: ${best?.name ?? '—'})</option>`, ...list.map((v) => `<option value="${v.voiceURI}" ${cur === v.voiceURI ? 'selected' : ''}>${v.name} (${v.lang})</option>`)].join('');
    return `<select data-voice="${key}">${opts}</select> <button class="btn small" data-sample="${lang}">▶ Próbka</button>`;
  }

  private render(): void {
    const s = this.st;
    const levelRows = SUBJECTS.map((sub) => {
      const cur = this.save.data.levels[sub.id];
      return `<div class="set-row"><b>${sub.icon} ${sub.name}</b><div class="seg">${LEVELS.map((l) => `<button class="${l.id === cur ? 'on' : ''}" data-subj="${sub.id}" data-lv="${l.id}" style="--c:${l.color}">${l.icon} ${l.name}</button>`).join('')}</div></div>`;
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
      <div class="set-row">${tog('autoLevel', '🤖 Automatycznie dostosuj trudność (po misji)', s.autoLevel)}</div>
      <h3>🗣️ Wymowa i głos lektora</h3>
      <div class="set-row"><b>🇬🇧 Angielski</b>${this.voiceSelect('en', 'voiceEn')}</div>
      <div class="set-row"><b>🇪🇸 Hiszpański</b>${this.voiceSelect('es', 'voiceEs')}</div>
      <div class="set-row"><b>🇵🇱 Polski</b>${this.voiceSelect('pl', 'voicePl')}</div>
      <div class="set-row"><b>🔈 Głośność</b><input type="range" min="0" max="1" step="0.05" value="${s.speech.volume}" data-range="volume"><span id="volVal">${Math.round(s.speech.volume * 100)}%</span></div>
      <div class="set-row"><b>⏱️ Szybkość mówienia</b><input type="range" min="0.5" max="1.1" step="0.05" value="${s.speech.rate}" data-range="rate"><span id="rateVal">${s.speech.rate.toFixed(2)}</span></div>
      <div class="set-row">${tog('mp3', '🎧 Używaj nagrań MP3 native speakera (jeśli są w grze)', s.speech.mp3)}</div>
      <p class="small">Normalna prędkość wymowy ok. 0,85, wolna ok. 0,65. Nagrania MP3 umieszcza się w katalogu <code>audio/</code> (opis w README).</p>`;
    this.bind();
  }

  private bind(): void {
    const s = this.st;
    this.body.querySelectorAll<HTMLInputElement>('[data-tog]').forEach((el) => {
      el.onchange = () => {
        const k = el.dataset.tog!;
        if (k === 'mp3') s.speech.mp3 = el.checked;
        else (s as unknown as Record<string, boolean>)[k] = el.checked;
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
    this.body.querySelectorAll<HTMLButtonElement>('[data-lv]').forEach((b) => (b.onclick = () => {
      this.save.data.levels[b.dataset.subj as never] = b.dataset.lv as never;
      this.save.markDirty();
      this.audio.click();
      this.render();
    }));
    this.body.querySelectorAll<HTMLSelectElement>('[data-voice]').forEach((el) => (el.onchange = () => {
      s.speech[el.dataset.voice as 'voiceEn'] = el.value;
      this.save.markDirty();
    }));
    this.body.querySelectorAll<HTMLButtonElement>('[data-sample]').forEach((b) => (b.onclick = () => this.speech.sample(b.dataset.sample as SpeechLang)));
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
