import { LEVELS, LEVEL_SHORT, getLevel, type LevelDef } from '../config/difficulty';
import { roadSignDataUrl } from '../gfx/roadSigns';
import type { MissionDef } from '../config/missions';
import type { AudioManager } from '../core/audio';
import type { Speech, SpeechPriority, SpeechResult } from '../core/speech';
import type { SpeechLang } from '../core/speechText';
import type { Question } from '../missions/generators';
import type { LearnItem } from '../missions/language';
import { lessonLang, type MissionManager } from '../missions/missionManager';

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

/** co czytają przyciski 🔊 🐢 🔁 (i 💬 „w zdaniu”) */
interface Say {
  text: string;
  lang: SpeechLang;
  sentence?: string;
}

const PRAISE = ['Brawo! 🎉', 'Super! ⭐', 'Świetnie! 👏', 'Tak jest! 🚀'];
const TRY_AGAIN = ['Spróbuj jeszcze raz! 💪', 'Dobra próba! Spróbuj jeszcze raz 💪', 'Prawie! Spróbuj jeszcze raz 💪'];
const one = (list: string[]) => list[Math.floor(Math.random() * list.length)];
/** zamiast lektora, dopóki nie ma odpowiedzi (wymowa byłaby podpowiedzią) */
const LOCKED = '<span class="speak locked" title="Lektor przeczyta po Twojej odpowiedzi" aria-label="Lektor przeczyta po odpowiedzi">🔒 <span>po odpowiedzi</span></span>';

export interface CardButton {
  label: string;
  cls: 'green' | 'blue' | 'orange' | 'red' | 'teal' | 'yellow' | 'purple';
  run: () => void;
}

/**
 * Okno rozmowy z nauczycielem: wybór poziomu, tryb nauki słówek i sprawdzian (quiz). W sprawdzianie
 * lektor czyta przed odpowiedzią tylko to, co jest w pytaniu; poprawną wymowę dopiero po odpowiedzi.
 */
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
  /** numer widoku – opóźnione akcje nie dotyczą już nowego */
  private screen = 0;
  /** dziecko samo słucha po odpowiedzi – nie przeskakujemy dalej */
  private held = false;
  /** bieżące pytanie już rozwiązane */
  private solved = false;
  private learn: { def: MissionDef; cards: LearnItem[]; i: number } | null = null;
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
    this.screen++;
    this.card_.scrollTop = 0; // nowy widok od góry, nawet po przewinięciu poprzedniego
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
    this.learn = null;
    this.speech.stop('dialog'); // poleceń zadania w mieście nie przerywamy
    const hook = this.closeHook;
    this.closeHook = null;
    hook?.();
    this.onClose?.();
  }

  /** wizytówka osoby z tekstem i przyciskami (pierwszy = domyślny dla Enter) */
  card(o: { emoji: string; name: string; sub: string; text: string; extra?: string; buttons: CardButton[] }): void {
    this.quiz = null;
    this.learn = null;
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
    this.quiz = null;
    this.learn = null;
    this.speech.stop('dialog');
    const lang = lessonLang(def);
    const sum = this.missions.learnSummary(def);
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
      ${sum.seen ? `<div class="learn-sum">📚 Poznane słówka i zwroty: <b>${sum.seen}</b>${sum.weak ? ` · 🔁 Do powtórki: <b>${sum.weak}</b>` : ''}</div>` : ''}
      <div class="menu-buttons">
        ${lang ? '<button class="btn teal" id="dgLearn">📖 Poznaj słówka</button>' : ''}
        <button class="btn green" id="dgStart">${lang ? '🎯 Sprawdź się' : '▶ Zaczynamy!'}</button>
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
    const learn = document.getElementById('dgLearn');
    if (learn) learn.onclick = () => this.startLearn(def);
    document.getElementById('dgLater')!.onclick = () => this.close();
    this.audio.click();
  }

  private startQuiz(def: MissionDef, focus: string[] = []): void {
    const s = this.missions.start(def, focus);
    this.learn = null;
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

  // ------------------------------------------------------------ tryb nauki słówek
  private startLearn(def: MissionDef): void {
    const cards = this.missions.learningCards(def);
    if (!cards.length) return this.startQuiz(def);
    this.quiz = null;
    this.learn = { def, cards, i: 0 };
    this.audio.click();
    this.renderCard();
  }

  /** karta: obrazek, słowo w obu językach i wymowa – tu lektor czyta od razu, bo to nauka */
  private renderCard(): void {
    const { def, cards, i } = this.learn!;
    const c = cards[i];
    const say: Say = { text: c.text, lang: lessonLang(def)!, sentence: c.sentence };
    this.currentQ = null;
    this.textMode = false;
    this.solved = false;
    this.lastSaid = null;
    this.speech.stop('dialog');
    this.missions.noteLearned(c.id);
    const lv = getLevel(this.missions.level(def));
    const dots = cards.map((_, k) => `<i class="${k < i ? 'ok' : k === i ? 'on' : ''}"></i>`).join('');
    this.show(`
      <div class="q-top"><span>📖 Nauka słówek <em class="lvl-badge" style="--c:${lv.color}">${lv.icon} ${lv.name}</em></span><div class="dots">${dots}</div>${this.speechBox(say)}</div>
      <div class="learn-card">
        <div class="learn-emoji">${c.emoji}</div>
        <div class="learn-word">${c.text}</div>
        <div class="learn-pl">${c.pl}</div>
        ${c.sentence ? `<div class="learn-sent">💬 ${c.sentence}</div>` : ''}
      </div>
      <div class="dg-audio" id="dgAudio" role="status" aria-live="polite"></div>
      <div class="menu-buttons">
        <button class="btn blue" id="dgBack" ${i ? '' : 'disabled'}>◀ Wstecz</button>
        <button class="btn green" id="dgNext">${i + 1 < cards.length ? 'Dalej ▶' : 'Gotowe 🎉'}</button>
        <button class="btn small blue" id="dgQuit" title="Zamknij naukę" aria-label="Zamknij naukę">✖</button>
      </div>`);
    this.bindSpeech(say);
    document.getElementById('dgQuit')!.onclick = () => this.close(); // na telefonie nie ma klawisza Esc
    document.getElementById('dgBack')!.onclick = () => {
      this.learn!.i--;
      this.audio.click();
      this.renderCard();
    };
    document.getElementById('dgNext')!.onclick = () => {
      this.audio.click();
      if (++this.learn!.i < cards.length) this.renderCard();
      else this.renderLearned();
    };
    this.later(300, () => void this.play(say, false, say.text, 'dgSpeak', 'lesson'));
  }

  /** koniec porcji: sprawdzian z tych rzeczy albo następna porcja */
  private renderLearned(): void {
    const { def, cards } = this.learn!;
    this.speech.stop('dialog');
    this.audio.fanfare();
    this.show(`
      <div class="npc-head"><div class="npc-face">${def.npc.emoji}</div><div><div class="npc-name">${def.npc.name}</div><div>📖 Nauka słówek</div></div></div>
      <div class="bubble">Super! Wszystkie karty za Tobą 🎉 Chcesz się z nich sprawdzić?</div>
      <div class="learn-list">${cards.map((c) => `<span>${c.emoji} <b>${c.text}</b> – ${c.pl}</span>`).join('')}</div>
      <div class="menu-buttons">
        <button class="btn green" id="dgStart">🎯 Sprawdź się</button>
        <button class="btn teal" id="dgMore">📖 Kolejne słówka</button>
        <button class="btn blue" id="dgDone">Zamknij</button>
      </div>`);
    document.getElementById('dgStart')!.onclick = () => this.startQuiz(def, cards.map((c) => c.id));
    document.getElementById('dgMore')!.onclick = () => this.startLearn(def);
    document.getElementById('dgDone')!.onclick = () => this.close();
  }

  // ------------------------------------------------------------ lektor w oknie
  private speechButtons(say: Say): string {
    return `<button class="speak" id="dgSpeak" title="Posłuchaj">🔊 <span>Posłuchaj</span></button>
      <button class="speak" id="dgSlow" title="Powiedz wolniej">🐢 <span>Wolniej</span></button>
      <button class="speak" id="dgAgain" title="Powtórz">🔁 <span>Powtórz</span></button>
      ${say.sentence ? '<button class="speak" id="dgSent" title="Słówko w zdaniu">💬 <span>W zdaniu</span></button>' : ''}`;
  }

  private speechBox(say: Say | null): string {
    return `<div class="speech-btns" id="dgSpeech">${say ? this.speechButtons(say) : LOCKED}</div>`;
  }

  /** słuchać można dowolnie wiele razy, normalnie i wolno */
  private bindSpeech(say: Say): void {
    const on = (id: string, fn: () => void) => {
      const b = document.getElementById(id);
      if (b)
        b.onclick = () => {
          this.held = true;
          fn();
        };
    };
    on('dgSpeak', () => void this.play(say, false, say.text, 'dgSpeak', 'user'));
    on('dgSlow', () => void this.play(say, true, say.text, 'dgSlow', 'user'));
    on('dgAgain', () => void this.play(say, this.lastSaid?.slow ?? false, this.lastSaid?.text ?? say.text, 'dgAgain', 'user'));
    on('dgSent', () => void this.play(say, false, say.sentence!, 'dgSent', 'user'));
  }

  /** po odpowiedzi przyciski czytają poprawną wymowę */
  private unlockSpeech(say: Say): void {
    const box = document.getElementById('dgSpeech');
    if (!box) return;
    box.innerHTML = this.speechButtons(say);
    this.lastSaid = null;
    this.bindSpeech(say);
  }

  private play(say: Say, slow: boolean, text: string, id: string, priority: SpeechPriority): Promise<void> {
    this.lastSaid = { slow, text };
    const btn = document.getElementById(id);
    this.card_.querySelectorAll('.speak.playing').forEach((b) => b.classList.remove('playing'));
    btn?.classList.add('playing');
    this.speech.drop('dialog'); // np. polska odpowiedź czekająca w kolejce po drugim błędzie
    const n = ++this.playSeq;
    const screen = this.screen;
    return this.speech.speak(text, say.lang, { slow, force: true, priority, owner: 'dialog' }).then((r) => {
      if (n === this.playSeq) btn?.classList.remove('playing');
      if (this.open && screen === this.screen) this.spoken(say.lang, r);
    });
  }

  private later(ms: number, fn: () => void): void {
    const screen = this.screen;
    setTimeout(() => this.open && screen === this.screen && fn(), ms);
  }

  // ------------------------------------------------------------ pytanie
  private renderQuestion(): void {
    const s = this.quiz!;
    const q = s.current()!;
    this.currentQ = q;
    this.busy = false;
    this.placed = [];
    this.textMode = false;
    this.solved = false;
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
      <div class="q-top"><span>${s.title}${lv ? ` <em class="lvl-badge" style="--c:${lv.color}">${lv.icon} ${lv.name}</em>` : ''}</span><div class="dots">${dots}</div>${q.speak || q.after ? this.speechBox(q.speak ?? null) : '<span></span>'}</div>
      ${q.context ? `<div class="q-ctx">${q.context.replace(/\n/g, '<br>')}</div>` : ''}
      <div class="q-big ${q.bigIsText ? 'txt' : ''}">${q.sign ? `<img class="q-sign" src="${roadSignDataUrl(q.sign, 256)}" alt="Znak drogowy">` : q.textAlt ? `<span class="q-icon" id="dgBig" title="Posłuchaj">${q.big}</span><button class="btn small read" id="dgRead">📖 Nie słyszysz?<br>Pokaż tekst</button>` : q.big}</div>
      <div class="q-prompt">${q.prompt}</div>
      ${q.speak || q.after ? '<div class="dg-audio" id="dgAudio" role="status" aria-live="polite"></div>' : ''}
      ${build}
      <div class="feedback" id="dgFb"></div>`);
    this.card_.querySelectorAll<HTMLButtonElement>('.opt').forEach((b) => (b.onclick = () => this.pick(Number(b.dataset.i))));
    if (q.build) this.bindBuild(q);
    if (q.speak) {
      const sp = q.speak;
      this.bindSpeech(sp);
      if (q.textAlt) {
        document.getElementById('dgBig')!.onclick = () => void this.play(sp, false, sp.text, 'dgSpeak', 'user');
        document.getElementById('dgRead')!.onclick = () => this.showText(q);
        // wcześniej w tym języku nie było dźwięku albo nie ma czym go odtworzyć → od razu tekst
        if (this.audioFailed.has(sp.lang) || !this.speech.canSpeak(sp.lang, sp.text)) {
          this.showText(q);
          this.audioNote('📖 Zadanie tekstowe – punkty takie same.');
        }
      }
      const autoPlay = sp.auto || (!q.context && !q.build && !s.math);
      if (autoPlay) this.later(300, () => !this.solved && void this.play(sp, false, sp.text, 'dgSpeak', 'lesson'));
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
  private spoken(lang: SpeechLang, r: SpeechResult): void {
    const q = this.currentQ;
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
    // zadanie ze słuchu przed odpowiedzią dostaje tekst na ekranie
    const listening = !!q?.textAlt && !this.solved;
    if (listening) this.showText(q!);
    this.audioNote(`${why} ${listening ? 'Masz tekst na ekranie – punkty bez zmian.' : 'Możesz grać dalej.'}`, true);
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
      this.solved = true;
      if (idx !== null) btns[idx].classList.add('right');
      const learn = r.wrongs > 0 && q.explain ? `<div class="explain">📘 ${q.explain}</div>` : '';
      const said = q.after ? `<div class="said">🔊 <b>${q.after.text}</b>${q.after.pl ? ` = ${q.after.pl}` : ''}</div>` : '';
      fb.innerHTML = `<span>${one(PRAISE)}</span>${said}${learn}<button class="btn small next" id="dgNext">Dalej ▶</button>`;
      document.getElementById('dgNext')!.scrollIntoView({ block: 'nearest' });
      this.audio.correct();
      this.moveOn(s, q, r.finished, learn ? 2600 : 1100);
      return;
    }
    if (idx !== null) btns[idx].classList.add('wrong');
    this.audio.wrong();
    const tip = this.textMode && q.textAlt ? q.textAlt.hint : q.hint;
    const hint = tip ? `<div class="hint">💡 ${tip}</div>` : '';
    if (r.wrongs < 2) {
      fb.innerHTML = `<span>${one(TRY_AGAIN)}</span>${hint}`;
      fb.scrollIntoView({ block: 'nearest' });
      return;
    }
    // drugi błąd: pokazujemy i czytamy poprawną odpowiedź; dziecko wskazuje ją samo
    if (!q.build) btns[q.answer]?.classList.add('reveal');
    const answer = q.build ? q.build.target.join(' ') : q.emojiOptions ? `${q.options[q.answer]} ${q.after?.pl ?? ''}` : q.options[q.answer];
    const next = q.build ? '👇 Ułóż to zdanie, żeby iść dalej.' : '👇 Dotknij jej, żeby iść dalej.';
    fb.innerHTML = `<span>Nic nie szkodzi! 🙂 Dobra odpowiedź: <b class="answer">${answer}</b></span>${q.explain ? `<div class="explain">📘 ${q.explain}</div>` : ''}<div class="hint">${next}</div>`;
    fb.scrollIntoView({ block: 'nearest' });
    if (r.wrongs === 2) this.readAnswer(q);
  }

  /** po dobrej odpowiedzi: poprawna wymowa, potem następne pytanie (albo od razu „Dalej”) */
  private moveOn(s: Quiz, q: Question, finished: boolean, pause: number): void {
    const screen = this.screen;
    const t0 = Date.now();
    let moved = false;
    this.held = false;
    const go = () => {
      if (moved || !this.open || screen !== this.screen || this.quiz !== s) return;
      moved = true;
      if (finished) s.done();
      else this.renderQuestion();
    };
    document.getElementById('dgNext')!.onclick = () => {
      this.audio.click();
      go();
    };
    // gdy dziecko samo słucha jeszcze raz, czekamy na „Dalej”
    const auto = (min: number) => () => {
      if (!this.held) setTimeout(() => !this.held && go(), Math.max(min, pause - (Date.now() - t0)));
    };
    if (!q.after) return auto(0)();
    this.unlockSpeech(q.after);
    void this.play(q.after, false, q.after.text, 'dgSpeak', 'user').then(auto(600));
    // koniec odtwarzania bywa niezgłoszony – nie czekamy bez końca
    setTimeout(() => !this.held && go(), 12000);
  }

  /** drugi błąd: najpierw w nauczanym języku, potem po polsku (gdy odpowiedź jest po polsku) */
  private readAnswer(q: Question): void {
    // zadanie bez lektora przed odpowiedzią – odpowiedź już widać, więc można słuchać
    if (q.after && !q.speak) this.unlockSpeech(q.after);
    const first = !!q.after;
    if (q.after) void this.play(q.after, false, q.after.text, 'dgSpeak', 'user');
    if (!q.sayPl) return;
    const screen = this.screen;
    void this.speech.speak(q.sayPl, 'pl', { force: true, priority: 'user', owner: 'dialog', queue: first }).then((r) => {
      if (this.open && screen === this.screen) this.spoken('pl', r);
    });
  }

  // ------------------------------------------------------------ wynik
  private renderResult(): void {
    this.quiz = null;
    this.currentQ = null;
    const def = this.missions.session!.def;
    const r = this.missions.finish();
    const stars = [1, 2, 3].map((n) => `<span class="${n <= r.stars ? '' : 'off'}">⭐</span>`).join('');
    const lv = getLevel(r.level);
    const note = r.levelChange ? `<div class="lvl-note">${r.levelChange === 'up' ? '📈 Idzie Ci świetnie! Następnym razem poziom:' : '🌱 Następnym razem zagramy spokojniej. Poziom:'} ${getLevel(r.newLevel).icon} ${getLevel(r.newLevel).name}</div>` : '';
    const head = r.stars === 3 ? 'Wspaniale, wszystko od razu! 🌟' : r.stars === 2 ? 'Super robota! 👏' : 'Brawo, cała lekcja zrobiona! 💪';
    // opisy sytuacji i streszczenia nie są tłumaczeniem, więc ich nie dopisujemy
    const again = r.missed.length
      ? `<div class="lvl-note">🔁 To przećwiczymy następnym razem: ${r.missed
          .slice(0, 6)
          .map((m) => `<b>${m.text}</b>${['situation', 'dialog', 'story'].includes(m.type) ? '' : ` (${m.pl})`}`)
          .join(', ')}</div>`
      : '';
    this.audio.fanfare();
    this.show(`
      <div class="npc-head"><div class="npc-face">${def.npc.emoji}</div><div><div class="npc-name">${def.npc.name}</div><div>${lv.icon} ${lv.name}</div></div></div>
      <div class="stars">${stars}</div>
      <div class="bubble"><b>${head}</b><br>${def.outro}</div>
      <div>Od razu dobrze: <b>${r.firstTry} / ${r.total}</b> ⭐</div>
      ${def.workshop ? '<div class="reward">🔧 Naprawa gotowa do startu!</div>' : `<div class="reward">+${r.reward} <span class="coin-ico" style="vertical-align:-6px"></span> monet!</div>`}
      ${note}
      ${again}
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
      const b = document.getElementById('dgStart') ?? document.getElementById('dgNext') ?? document.getElementById('dgDone') ?? document.getElementById('dgPrimary');
      if (b) (b as HTMLButtonElement).click();
      e.preventDefault();
    }
  }
}
