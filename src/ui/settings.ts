import { LEVELS, SUBJECTS } from '../config/difficulty';
import type { AudioManager } from '../core/audio';
import type { SaveSystem } from '../core/save';
import { LANG_NAMES, type Speech, type SpeechLang } from '../core/speech';

export interface SettingsHooks {
  onGraphics: (q: 'low' | 'medium' | 'high') => void;
  onGps: () => void;
  onChange: () => void;
}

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
      <div class="set-row"><b>🖥️ Grafika</b><div class="seg">${(['low', 'medium', 'high'] as const).map((q) => `<button class="${s.graphics === q ? 'on' : ''}" data-gfx="${q}">${q === 'low' ? 'Niska' : q === 'medium' ? 'Średnia' : 'Wysoka'}</button>`).join('')}</div></div>
      <h3>📍 GPS</h3>
      <div class="set-row">${tog('gpsLights', '💡 Światła trasy na jezdni', s.gpsLights)}${tog('gpsVoice', '🗣️ Głos nawigacji po polsku', s.gpsVoice)}</div>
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
    this.body.querySelectorAll<HTMLButtonElement>('[data-gfx]').forEach((b) => (b.onclick = () => {
      s.graphics = b.dataset.gfx as never;
      this.hooks.onGraphics(s.graphics);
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
