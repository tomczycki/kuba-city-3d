import { LEVELS, LEVEL_SHORT, getLevel, type LevelDef } from '../config/difficulty';
import { roadSignDataUrl } from '../gfx/roadSigns';
import type { MissionDef } from '../config/missions';
import type { AudioManager } from '../core/audio';
import type { Speech, SpeechResult } from '../core/speech';
import type { SpeechLang } from '../core/speechText';
import type { Question } from '../missions/generators';
import type { MissionManager } from '../missions/missionManager';

interface Answer {
  correct: boolean;
  finished: boolean;
  wrongs: number;
}

/** źródło pytań dla okna quizu: misja u nauczyciela albo pojedyncze pytanie w zadaniu */
interface Quiz {
  /** nagłówek (ikona i tytuł) */
  title: string;
  level: LevelDef | null;
  /** przedmiot matematyka – pytań nie czytamy automatycznie */
  math: boolean;
  questions: Question[];
  index(): number;
  current(): Question | null;
  answer(i: number): Answer;
  submit(ok: boolean): Answer;
  done(): void;
}

export interface CardButton {
  label: string;
  cls: 'green' | 'blue' | 'orange' | 'red' | 'teal' | 'yellow' | 'purple';
  run: () => void;
}

/** Okno rozmowy z nauczycielem, wybór poziomu i quiz (DOM). */
export class DialogUI {
  private root = document.getElementById('dialog')!;
  private card_ = document.getElementById('dialogCard')!;
  open = false;
  private busy = false;
  private keyHandler = (e: KeyboardEvent) => this.onKey(e);
  private currentQ: Question | null = null;
  private quiz: Quiz | null = null;
  private closeHook: (() => void) | null = null;
  private placed: number[] = []; // indeksy słów wybranych w zadaniu „ułóż zdanie”
  /** pytanie ze słuchu pokazane jako tekst (brak dźwięku) */
  private textMode = false;
  /** języki, w których dźwięk zawiódł – kolejne zadania ze słuchu od razu z tekstem */
  private audioFailed = new Set<SpeechLang>();
  private lastSaid: { slow: boolean; text: string } | null = null;
  private playSeq = 0;
  onClose: (() => void) | null = null;
  onFinished: ((def: MissionDef, stars: number) => void) | null = null;
  /** każda odpowiedź (do wyzwań dnia) */
  onAnswer: ((correct: boolean, wrongs: number) => void) | null = null;
  /** wstawia imię gracza w powitaniu (ustawiane przez grę) */
  personalize: (text: string) => string = (text) => text;

  constructor(private audio: AudioManager, private missions: MissionManager, private speech: Speech) {
    window.addEventListener('keydown', this.keyHandler);
  }

  private show(html: string): void {
    this.open = true;
    this.root.classList.remove('hidden');
    this.card_.innerHTML = html;
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.root.classList.add('hidden');
    this.missions.cancel();
    this.quiz = null;
    this.speech.stop('dialog'); // poleceń zadania w mieście nie przerywamy
    const hook = this.closeHook;
    this.closeHook = null;
    hook?.();
    this.onClose?.();
  }

  /** wizytówka osoby z tekstem i przyciskami (pierwszy = domyślny dla Enter) */
  card(o: { emoji: string; name: string; sub: string; text: string; extra?: string; buttons: CardButton[] }): void {
    this.quiz = null;
    this.show(`
      <div class="npc-head"><div class="npc-face">${o.emoji}</div><div><div class="npc-name">${o.name}</div><div>${o.sub}</div></div></div>
      <div class="bubble">${o.text}</div>
      ${o.extra ?? ''}
      <div class="menu-buttons">${o.buttons.map((b, i) => `<button class="btn ${b.cls}" data-b="${i}" ${i === 0 ? 'id="dgPrimary"' : ''}>${b.label}</button>`).join('')}</div>`);
    this.card_.querySelectorAll<HTMLButtonElement>('[data-b]').forEach((el) => (el.onclick = () => {
      this.audio.click();
      o.buttons[Number(el.dataset.b)].run();
    }));
  }

  /** pojedyncze pytanie w trakcie zadania; `done` po dobrej odpowiedzi, `cancel` po zamknięciu */
  ask(title: string, q: Question, done: (wrongs: number) => void, cancel?: () => void, level: LevelDef | null = null): void {
    let answered = false,
      wrongs = 0,
      index = 0;
    const judge = (ok: boolean): Answer => {
      if (!ok) return { correct: false, finished: false, wrongs: ++wrongs };
      index = 1;
      answered = true;
      return { correct: true, finished: true, wrongs };
    };
    this.closeHook = () => {
      // okno zamknięte po dobrej odpowiedzi (przed przejściem dalej) też ją zalicza
      if (answered) done(wrongs);
      else cancel?.();
    };
    this.quiz = {
      title,
      level,
      math: false,
      questions: [q],
      index: () => index,
      current: () => q,
      answer: (i) => judge(i === q.answer),
      submit: judge,
      done: () => {
        this.closeHook = null;
        this.close();
        done(wrongs);
      },
    };
    this.renderQuestion();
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
      <div class="bubble">${again ? `Znowu ty! Zagramy jeszcze raz? (Ukończono: ${p.done}×)` : this.personalize(def.intro)}</div>
      <div class="lvl-title">Wybierz poziom trudności:</div>
      <div class="lvl-row">${chips}</div>
      <div class="lvl-desc" id="lvlDesc">${lv.icon} ${lv.name}: ${LEVEL_SHORT[def.generator]?.[lv.index] ?? lv.short}. ${def.workshop ? 'Nagroda: <b>tańsza lub darmowa naprawa 🔧</b>' : `Nagroda do <b>${this.missions.maxReward(def)} 🪙</b>`}</div>
      <div class="menu-buttons">
        <button class="btn green" id="dgStart">▶ Zaczynamy!</button>
        <button class="btn blue" id="dgLater">Później</button>
      </div>`);
    this.card_.querySelectorAll<HTMLButtonElement>('.lvl').forEach((b) => {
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
    const s = this.missions.start(def);
    this.audio.click();
    this.quiz = {
      title: `${def.icon} ${def.title}`,
      level: getLevel(s.level),
      math: def.subject === 'math',
      questions: s.questions,
      index: () => this.missions.session?.index ?? s.questions.length,
      current: () => this.missions.current(),
      answer: (i) => this.missions.answer(i),
      submit: (ok) => this.missions.submit(ok),
      done: () => this.renderResult(),
    };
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
    const s = this.quiz!;
    const q = s.current()!;
    this.currentQ = q;
    this.busy = false;
    this.placed = [];
    this.textMode = false;
    this.lastSaid = null;
    this.speech.stop('dialog'); // nagranie z poprzedniego pytania nie ciągnie się dalej
    const lv = s.level;
    const at = s.index();
    const dots = s.questions.length > 1 ? s.questions.map((_, i) => `<i class="${i < at ? 'ok' : i === at ? 'on' : ''}"></i>`).join('') : '';
    const signs = q.optionSigns;
    const opts = q.options.map((o, i) => `<button class="opt" data-i="${i}" ${q.emojiOptions ? 'style="font-size:54px"' : ''}><span class="k">${i + 1}</span>${signs ? `<img class="opt-sign" src="${roadSignDataUrl(signs[i])}" alt="Znak ${i + 1}">` : o}</button>`).join('');
    // długie odpowiedzi (całe zdania) mniejszą czcionką, żeby mieściły się na telefonie
    const long = q.options.some((o) => !signs && o.length > 16);
    const build = q.build
      ? `<div class="build-slots" id="bdSlots"></div><div class="build-words" id="bdWords">${q.build.words.map((w, i) => `<button class="chip" data-i="${i}">${w}</button>`).join('')}</div><div class="build-ctl"><button class="btn small" id="bdUndo">↩ Cofnij</button></div>`
      : `<div class="opts${long ? ' long' : ''}">${opts}</div>`;
    this.show(`
      <div class="q-top"><span>${s.title}${lv ? ` <em class="lvl-badge" style="--c:${lv.color}">${lv.icon} ${lv.name}</em>` : ''}</span><div class="dots">${dots}</div>${this.speechButtons(q)}</div>
      ${q.context ? `<div class="q-ctx">${q.context.replace(/\n/g, '<br>')}</div>` : ''}
      <div class="q-big ${q.bigIsText ? 'txt' : ''}">${q.sign ? `<img class="q-sign" src="${roadSignDataUrl(q.sign, 256)}" alt="Znak drogowy">` : q.textAlt ? `<span class="q-icon" id="dgBig" title="Posłuchaj">${q.big}</span><button class="btn small read" id="dgRead">📖 Nie słyszysz?<br>Pokaż tekst</button>` : q.big}</div>
      <div class="q-prompt">${q.prompt}</div>
      ${q.speak ? '<div class="dg-audio" id="dgAudio" role="status" aria-live="polite"></div>' : ''}
      ${build}
      <div class="feedback" id="dgFb"></div>`);
    this.card_.querySelectorAll<HTMLButtonElement>('.opt').forEach((b) => (b.onclick = () => this.pick(Number(b.dataset.i))));
    if (q.build) this.bindBuild(q);
    if (q.speak) {
      const sp = q.speak;
      const play = (slow: boolean, text = sp.text, id = slow ? 'dgSlow' : 'dgSpeak', auto = false) => {
        this.lastSaid = { slow, text };
        const btn = document.getElementById(id);
        this.card_.querySelectorAll('.speak.playing').forEach((b) => b.classList.remove('playing'));
        btn?.classList.add('playing');
        const n = ++this.playSeq;
        void this.speech.speak(text, sp.lang, { slow, force: true, priority: auto ? 'lesson' : 'user', owner: 'dialog' }).then((r) => {
          if (n === this.playSeq) btn?.classList.remove('playing');
          if (this.open && this.currentQ === q) this.spoken(q, r);
        });
      };
      document.getElementById('dgSpeak')!.onclick = () => play(false);
      document.getElementById('dgSlow')!.onclick = () => play(true);
      document.getElementById('dgAgain')!.onclick = () => play(this.lastSaid?.slow ?? false, this.lastSaid?.text ?? sp.text, 'dgAgain');
      const sb = document.getElementById('dgSent');
      if (sb) sb.onclick = () => play(false, sp.sentence, 'dgSent');
      if (q.textAlt) {
        document.getElementById('dgBig')!.onclick = () => play(false);
        document.getElementById('dgRead')!.onclick = () => this.showText(q);
        // wcześniej w tym języku nie było dźwięku albo nie ma czym go odtworzyć → od razu tekst
        if (this.audioFailed.has(sp.lang) || !this.speech.canSpeak(sp.lang, sp.text)) {
          this.showText(q);
          this.audioNote('📖 Zadanie tekstowe – punkty takie same.');
        }
      }
      const autoPlay = sp.auto || (!q.context && !q.build && !s.math);
      if (autoPlay) setTimeout(() => this.open && this.currentQ === q && play(false, sp.text, 'dgSpeak', true), 300);
    }
  }

  private audioNote(text: string, warn = false): void {
    const el = document.getElementById('dgAudio');
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('warn', warn);
  }

  /** zadanie ze słuchu → to samo pytanie z tekstem na ekranie (ta sama odpowiedź i punkty) */
  private showText(q: Question): void {
    const big = this.card_.querySelector('.q-big');
    if (!q.textAlt || !q.speak || !big) return;
    this.textMode = true;
    big.classList.add('txt');
    big.textContent = q.speak.text;
    this.card_.querySelector('.q-prompt')!.textContent = q.textAlt.prompt;
  }

  /** reakcja na wynik odtwarzania: czytelny komunikat i ewentualnie tekst zamiast dźwięku */
  private spoken(q: Question, r: SpeechResult): void {
    const lang = q.speak!.lang;
    if (r.ok) {
      this.audioFailed.delete(lang);
      if (!this.textMode) this.audioNote('');
      return;
    }
    if (r.reason === 'cancelled') return;
    if (r.reason === 'blocked') {
      this.audioNote('👆 Dotknij 🔊 „Posłuchaj”, żeby usłyszeć.');
      return;
    }
    if (r.reason !== 'volume') this.audioFailed.add(lang);
    const why = r.reason === 'volume' ? '🔇 Głośność lektora jest na zero (Ustawienia → Lektor).' : '⚠️ Nie udało się odtworzyć dźwięku.';
    if (q.textAlt) this.showText(q);
    this.audioNote(`${why} ${q.textAlt ? 'Masz tekst na ekranie – punkty bez zmian.' : 'Możesz grać dalej.'}`, true);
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
    const s = this.quiz!;
    const fb = document.getElementById('dgFb')!;
    const btns = this.card_.querySelectorAll<HTMLButtonElement>('.opt');
    const r = q.build ? s.submit(ok) : s.answer(idx!);
    this.onAnswer?.(r.correct, r.wrongs);
    if (r.correct) {
      this.busy = true;
      if (idx !== null) btns[idx].classList.add('right');
      const praise = ['Brawo! 🎉', 'Super! ⭐', 'Świetnie! 👏', 'Tak jest! 🚀'][Math.floor(Math.random() * 4)];
      const learn = r.wrongs > 0 && q.explain ? `<div class="explain">📘 ${q.explain}</div>` : '';
      fb.innerHTML = praise + learn;
      this.audio.correct();
      setTimeout(() => {
        if (!this.open || this.quiz !== s) return;
        if (r.finished) s.done();
        else this.renderQuestion();
      }, learn ? 2600 : 1100);
    } else {
      if (idx !== null) btns[idx].classList.add('wrong');
      this.audio.wrong();
      const tip = this.textMode && q.textAlt ? q.textAlt.hint : q.hint;
      const hint = tip ? `<div class="hint">💡 ${tip}</div>` : '';
      if (r.wrongs >= 2) {
        // drugi błąd: wyjaśnienie prostym językiem i wskazanie poprawnej opcji
        if (!q.build) btns[q.answer]?.classList.add('reveal');
        fb.innerHTML = `Spróbuj jeszcze raz! 💪${hint}${q.explain ? `<div class="explain">📘 ${q.explain}</div>` : ''}`;
      } else fb.innerHTML = `Spróbuj jeszcze raz! 💪${hint}`;
    }
  }

  // ------------------------------------------------------------ wynik
  private renderResult(): void {
    this.quiz = null;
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
    // przytrzymany klawisz (np. hamulec ręczny) nie klika w oknie, które właśnie się pojawiło
    if (e.repeat) {
      if (e.code === 'Enter' || e.code === 'Space') e.preventDefault();
      return;
    }
    if (e.code === 'Escape') {
      this.close();
      e.preventDefault();
      return;
    }
    const m = /^(Digit|Numpad)([1-4])$/.exec(e.code);
    if (m && this.currentQ && this.quiz) this.pick(Number(m[2]) - 1);
    if (e.code === 'Enter' || e.code === 'Space') {
      const b = document.getElementById('dgStart') ?? document.getElementById('dgDone') ?? document.getElementById('dgPrimary');
      if (b) (b as HTMLButtonElement).click();
      e.preventDefault();
    }
  }
}
