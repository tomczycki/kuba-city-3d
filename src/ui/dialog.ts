import { LEVELS, getLevel } from '../config/difficulty';
import type { MissionDef } from '../config/missions';
import type { AudioManager } from '../core/audio';
import type { Speech } from '../core/speech';
import type { Question } from '../missions/generators';
import type { MissionManager } from '../missions/missionManager';

/** Okno rozmowy z nauczycielem, wybór poziomu i quiz (DOM). */
export class DialogUI {
  private root = document.getElementById('dialog')!;
  private card = document.getElementById('dialogCard')!;
  open = false;
  private busy = false;
  private keyHandler = (e: KeyboardEvent) => this.onKey(e);
  private currentQ: Question | null = null;
  private placed: number[] = []; // indeksy słów wybranych w zadaniu „ułóż zdanie”
  onClose: (() => void) | null = null;
  onFinished: ((def: MissionDef, stars: number) => void) | null = null;

  constructor(private audio: AudioManager, private missions: MissionManager, private speech: Speech) {
    window.addEventListener('keydown', this.keyHandler);
  }

  private show(html: string): void {
    this.open = true;
    this.root.classList.remove('hidden');
    this.card.innerHTML = html;
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.root.classList.add('hidden');
    this.missions.cancel();
    this.speech.stop();
    this.onClose?.();
  }

  // ------------------------------------------------------------ wprowadzenie + wybór poziomu
  openIntro(def: MissionDef): void {
    const p = this.missions.progress(def.id);
    const stars = p.bestStars ? '⭐'.repeat(p.bestStars) : '';
    const again = p.done > 0;
    const cur = this.missions.level(def);
    const chips = LEVELS.map(
      (l) => `<button class="lvl ${l.id === cur ? 'on' : ''}" data-l="${l.id}" style="--c:${l.color}"><span>${l.icon}</span><b>${l.name}</b><small>${l.base} 🪙</small></button>`,
    ).join('');
    const lv = getLevel(cur);
    this.show(`
      <div class="npc-head"><div class="npc-face">${def.npc.emoji}</div><div><div class="npc-name">${def.npc.name}</div><div>${def.icon} ${def.title} ${stars}</div></div></div>
      <div class="bubble">${again ? `Znowu ty! Zagramy jeszcze raz? (Ukończono: ${p.done}×)` : def.intro}</div>
      <div class="lvl-title">Wybierz poziom trudności:</div>
      <div class="lvl-row">${chips}</div>
      <div class="lvl-desc" id="lvlDesc">${lv.icon} ${lv.name}: ${lv.short}. ${def.workshop ? 'Nagroda: <b>tańsza lub darmowa naprawa 🔧</b>' : `Nagroda do <b>${this.missions.maxReward(def)} 🪙</b>`}</div>
      <div class="menu-buttons">
        <button class="btn green" id="dgStart">▶ Zaczynamy!</button>
        <button class="btn blue" id="dgLater">Później</button>
      </div>`);
    this.card.querySelectorAll<HTMLButtonElement>('.lvl').forEach((b) => {
      b.onclick = () => {
        this.missions.setLevel(def, b.dataset.l as never);
        this.audio.click();
        this.openIntro(def);
      };
    });
    document.getElementById('dgStart')!.onclick = () => this.startQuiz(def);
    document.getElementById('dgLater')!.onclick = () => this.close();
    this.audio.click();
  }

  private startQuiz(def: MissionDef): void {
    this.missions.start(def);
    this.audio.click();
    this.renderQuestion();
  }

  // ------------------------------------------------------------ pytanie
  private speechButtons(q: Question): string {
    if (!q.speak) return '<span></span>';
    return `<div class="speech-btns">
      <button class="speak" id="dgSpeak" title="Posłuchaj">🔊 <span>Posłuchaj</span></button>
      <button class="speak" id="dgSlow" title="Powiedz wolniej">🐢 <span>Wolniej</span></button>
      <button class="speak" id="dgAgain" title="Powtórz">🔁 <span>Powtórz</span></button>
      ${q.speak.sentence ? '<button class="speak" id="dgSent" title="Słówko w zdaniu">💬 <span>W zdaniu</span></button>' : ''}
    </div>`;
  }

  private renderQuestion(): void {
    const s = this.missions.session!;
    const q = this.missions.current()!;
    this.currentQ = q;
    this.busy = false;
    this.placed = [];
    const lv = getLevel(s.level);
    const dots = s.questions.map((_, i) => `<i class="${i < s.index ? 'ok' : i === s.index ? 'on' : ''}"></i>`).join('');
    const opts = q.options.map((o, i) => `<button class="opt" data-i="${i}" ${q.emojiOptions ? 'style="font-size:54px"' : ''}><span class="k">${i + 1}</span>${o}</button>`).join('');
    const build = q.build
      ? `<div class="build-slots" id="bdSlots"></div><div class="build-words" id="bdWords">${q.build.words.map((w, i) => `<button class="chip" data-i="${i}">${w}</button>`).join('')}</div><div class="build-ctl"><button class="btn small" id="bdUndo">↩ Cofnij</button></div>`
      : `<div class="opts">${opts}</div>`;
    this.show(`
      <div class="q-top"><span>${s.def.icon} ${s.def.title} <em class="lvl-badge" style="--c:${lv.color}">${lv.icon} ${lv.name}</em></span><div class="dots">${dots}</div>${this.speechButtons(q)}</div>
      ${q.context ? `<div class="q-ctx">${q.context.replace(/\n/g, '<br>')}</div>` : ''}
      <div class="q-big ${q.bigIsText ? 'txt' : ''}">${q.big}</div>
      <div class="q-prompt">${q.prompt}</div>
      ${build}
      <div class="feedback" id="dgFb"></div>`);
    this.card.querySelectorAll<HTMLButtonElement>('.opt').forEach((b) => (b.onclick = () => this.pick(Number(b.dataset.i))));
    if (q.build) this.bindBuild(q);
    if (q.speak) {
      const sp = q.speak;
      const play = (slow: boolean, text = sp.text) => this.speech.speak(text, sp.lang, { slow, force: true });
      document.getElementById('dgSpeak')!.onclick = () => play(false);
      document.getElementById('dgSlow')!.onclick = () => play(true);
      document.getElementById('dgAgain')!.onclick = () => (this.speech.repeat() ? 0 : play(false));
      const sb = document.getElementById('dgSent');
      if (sb) sb.onclick = () => play(false, sp.sentence);
      const autoPlay = sp.auto || (!q.context && !q.build && s.def.subject !== 'math');
      if (autoPlay) setTimeout(() => this.open && this.currentQ === q && play(false), 300);
    }
  }

  private bindBuild(q: Question): void {
    const b = q.build!;
    const slots = document.getElementById('bdSlots')!;
    const words = document.getElementById('bdWords')!;
    const chips = Array.from(words.querySelectorAll<HTMLButtonElement>('.chip'));
    const redraw = () => {
      slots.innerHTML = this.placed.map((i, n) => `<button class="chip placed" data-n="${n}">${b.words[i]}</button>`).join('') || '<span class="ph">tu ułóż zdanie…</span>';
      chips.forEach((c, i) => c.classList.toggle('used', this.placed.includes(i)));
      slots.querySelectorAll<HTMLButtonElement>('.placed').forEach((p) => (p.onclick = () => {
        if (this.busy) return;
        this.placed.splice(Number(p.dataset.n), 1);
        redraw();
      }));
    };
    chips.forEach((c, i) => (c.onclick = () => {
      if (this.busy || this.placed.includes(i)) return;
      this.audio.click();
      this.placed.push(i);
      redraw();
      if (this.placed.length === b.target.length) this.checkBuild(q);
    }));
    document.getElementById('bdUndo')!.onclick = () => {
      if (this.busy) return;
      this.placed.pop();
      redraw();
    };
    redraw();
  }

  private checkBuild(q: Question): void {
    const b = q.build!;
    const ok = this.placed.every((wi, n) => b.words[wi] === b.target[n]);
    this.resolve(ok, null, q);
    if (!ok) {
      this.busy = true;
      setTimeout(() => {
        this.placed = [];
        this.busy = false;
        if (this.open && this.currentQ === q) this.bindBuild(q);
      }, 900);
    }
  }

  private pick(i: number): void {
    if (this.busy || !this.currentQ || this.currentQ.build) return;
    this.resolve(i === this.currentQ.answer, i, this.currentQ);
  }

  /** wspólna obsługa odpowiedzi (wybór lub układanka) */
  private resolve(ok: boolean, idx: number | null, q: Question): void {
    const s = this.missions.session!;
    const fb = document.getElementById('dgFb')!;
    const btns = this.card.querySelectorAll<HTMLButtonElement>('.opt');
    const r = q.build ? this.missions.submit(ok) : this.missions.answer(idx!);
    if (r.correct) {
      this.busy = true;
      if (idx !== null) btns[idx].classList.add('right');
      const praise = ['Brawo! 🎉', 'Super! ⭐', 'Świetnie! 👏', 'Tak jest! 🚀'][Math.floor(Math.random() * 4)];
      const learn = r.wrongs > 0 && q.explain ? `<div class="explain">📘 ${q.explain}</div>` : '';
      fb.innerHTML = praise + learn;
      this.audio.correct();
      setTimeout(() => {
        if (!this.open) return;
        if (r.finished) this.renderResult();
        else this.renderQuestion();
      }, learn ? 2600 : 1100);
    } else {
      if (idx !== null) btns[idx].classList.add('wrong');
      this.audio.wrong();
      const hint = q.hint ? `<div class="hint">💡 ${q.hint}</div>` : '';
      if (r.wrongs >= 2) {
        // drugi błąd: wyjaśnienie prostym językiem i wskazanie poprawnej opcji
        if (!q.build) btns[q.answer]?.classList.add('reveal');
        fb.innerHTML = `Spróbuj jeszcze raz! 💪${hint}${q.explain ? `<div class="explain">📘 ${q.explain}</div>` : ''}`;
      } else fb.innerHTML = `Spróbuj jeszcze raz! 💪${hint}`;
    }
    void s;
  }

  // ------------------------------------------------------------ wynik
  private renderResult(): void {
    const def = this.missions.session!.def;
    const r = this.missions.finish();
    const stars = [1, 2, 3].map((n) => `<span class="${n <= r.stars ? '' : 'off'}">⭐</span>`).join('');
    const lv = getLevel(r.level);
    const note = r.levelChange ? `<div class="lvl-note">${r.levelChange === 'up' ? '📈 Idzie Ci świetnie! Następnym razem poziom:' : '📉 Spróbujemy łatwiej. Następnym razem poziom:'} ${getLevel(r.newLevel).icon} ${getLevel(r.newLevel).name}</div>` : '';
    this.audio.fanfare();
    this.show(`
      <div class="npc-head"><div class="npc-face">${def.npc.emoji}</div><div><div class="npc-name">${def.npc.name}</div><div>${lv.icon} ${lv.name}</div></div></div>
      <div class="stars">${stars}</div>
      <div class="bubble">${def.outro}</div>
      <div>Poprawnie od razu: <b>${r.firstTry} / ${r.total}</b></div>
      ${def.workshop ? '<div class="reward">🔧 Naprawa gotowa do startu!</div>' : `<div class="reward">+${r.reward} <span class="coin-ico" style="vertical-align:-6px"></span> monet!</div>`}
      ${note}
      <div class="menu-buttons">
        <button class="btn green" id="dgDone">Dziękuję!</button>
        ${def.workshop ? '' : '<button class="btn orange" id="dgAgain2">↻ Jeszcze raz</button>'}
      </div>`);
    document.getElementById('dgDone')!.onclick = () => this.close();
    const again2 = document.getElementById('dgAgain2');
    if (again2) again2.onclick = () => this.openIntro(def);
    this.onFinished?.(def, r.stars);
  }

  private onKey(e: KeyboardEvent): void {
    if (!this.open) return;
    if (e.code === 'Escape') {
      this.close();
      e.preventDefault();
      return;
    }
    const m = /^(Digit|Numpad)([1-4])$/.exec(e.code);
    if (m && this.currentQ && this.missions.session) this.pick(Number(m[2]) - 1);
    if (e.code === 'Enter' || e.code === 'Space') {
      const b = document.getElementById('dgStart') ?? document.getElementById('dgDone');
      if (b) (b as HTMLButtonElement).click();
      e.preventDefault();
    }
  }
}
