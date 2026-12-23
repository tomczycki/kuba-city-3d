import { LEVELS, LEVEL_SHORT, getLevel, type LevelDef } from '../config/difficulty';
import { buildOk, inputOk } from '../missions/answers';
import { LESSON_ROUNDS, lessonCoins, neededFor, PASS_PERCENT, PASSES_NEEDED, tierOf } from '../missions/rules';
import { roadSignDataUrl } from '../gfx/roadSigns';
import type { MissionDef } from '../config/missions';
import type { AudioManager } from '../core/audio';
import type { Speech, SpeechPriority, SpeechResult } from '../core/speech';
import type { SpeechLang } from '../core/speechText';
import type { Question } from '../missions/generators';
import type { LearnItem } from '../missions/language';
import { plural } from '../missions/townGenerators';
import { lessonLang, type FinishResult, type MissionManager, type Session } from '../missions/missionManager';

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
  private placed: number[] = []; // indeksy słów (liter) wybranych w układance
  /** liczba wpisywana na klawiaturze ekranowej */
  private typed = '';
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
  onFinished: ((def: MissionDef, result: FinishResult) => void) | null = null;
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
    const open = this.missions.unlocked(def.subject);
    const chips = LEVELS.map((l, i) =>
      i > open
        ? `<button class="lvl locked" data-l="${l.id}" aria-label="${l.name} – zamknięty"><span>🔒</span><b>${l.name}</b><small>zamknięty</small></button>`
        : `<button class="lvl ${l.id === cur ? 'on' : ''}" data-l="${l.id}" style="--c:${l.color}"><span>${l.icon}</span><b>${l.name}</b><small>do ${lessonCoins(l.base, def.rounds, def.rounds)} 🪙</small></button>`,
    ).join('');
    const lv = getLevel(cur);
    const next = open + 1 < LEVELS.length ? `<div class="lvl-lock" id="lvlLock">🔒 ${this.unlockHint(def, open + 1)}</div>` : '';
    this.show(`
      <div class="npc-head"><div class="npc-face">${def.npc.emoji}</div><div><div class="npc-name">${def.npc.name}</div><div>${def.icon} ${def.title} ${stars}</div></div></div>
      <div class="bubble">${again ? `Znowu ty! Zagramy jeszcze raz? (Ukończono: ${p.done}×)` : this.personalize(def.intro)}</div>
      <div class="lvl-title">Wybierz poziom trudności:</div>
      <div class="lvl-row">${chips}</div>
      <div class="lvl-desc" id="lvlDesc">${lv.icon} ${lv.name}: ${LEVEL_SHORT[def.generator]?.[lv.index] ?? lv.short}. ${this.rewardTable(def)}</div>
      ${!def.workshop && this.missions.hasMastered(def) ? '<div class="lvl-desc lvl-half">🔁 Za to, co już dobrze umiesz, jest połowa monet. Nowe i trudne – całość.</div>' : ''}
      ${next}
      ${sum.seen ? `<div class="learn-sum">📚 Poznane słówka i zwroty: <b>${sum.seen}</b>${sum.weak ? ` · 🔁 Do powtórki: <b>${sum.weak}</b>` : ''}</div>` : ''}
      <div class="menu-buttons">
        ${lang ? '<button class="btn teal" id="dgLearn">📖 Poznaj słówka</button>' : ''}
        <button class="btn green" id="dgStart">${lang ? '🎯 Sprawdź się' : '▶ Zaczynamy!'}</button>
        <button class="btn blue" id="dgLater">Później</button>
      </div>`);
    this.card_.querySelectorAll<HTMLButtonElement>('.lvl').forEach((b) => {
      b.onclick = () => {
        this.audio.click();
        if (this.missions.setLevel(def, b.dataset.l as never)) return this.openIntro(def);
        // zamknięty poziom: tylko wyjaśniamy, jak go otworzyć
        const hint = document.getElementById('lvlLock') ?? document.getElementById('lvlDesc')!;
        hint.textContent = `🔒 ${this.unlockHint(def, getLevel(b.dataset.l as never).index)}`;
        hint.classList.remove('nudge');
        void hint.offsetWidth; // ponowne uruchomienie animacji
        hint.classList.add('nudge');
        hint.scrollIntoView({ block: 'nearest' });
      };
    });
    document.getElementById('dgStart')!.onclick = () => this.startQuiz(def);
    const learn = document.getElementById('dgLearn');
    if (learn) learn.onclick = () => this.startLearn(def);
    document.getElementById('dgLater')!.onclick = () => this.close();
    this.audio.click();
  }

  /** ile monet za ile dobrych odpowiedzi od razu (bieżący poziom) */
  private rewardTable(def: MissionDef): string {
    if (def.workshop) return `Nagroda: <b>tańsza lub darmowa naprawa 🔧</b> (co najmniej ${Math.ceil((def.rounds * 2) / 3)} z ${def.rounds} dobrze za pierwszym razem).`;
    const rows = [1, 2, 3, 4].map((t) => `<span>${neededFor(t, def.rounds)}/${def.rounds} → <b>${this.missions.coinsFor(def, neededFor(t, def.rounds))} 🪙</b></span>`).join('');
    return `<span class="lvl-table"><em>Dobrze od razu:</em>${rows}</span>`;
  }

  /** jak otworzyć zamknięty poziom `target` (1–3) – z postępem na poprzednim */
  private unlockHint(def: MissionDef, target: number): string {
    const open = this.missions.unlocked(def.subject);
    const prev = LEVELS[target - 1];
    // próg to procent; liczby pokazujemy dla lekcji w szkole (mechanik ma krótsze zadanie, które poziomów nie otwiera)
    const rounds = def.workshop ? LESSON_ROUNDS : def.rounds;
    const need = Math.ceil((PASS_PERCENT[target - 1] * rounds) / 100);
    const have = Math.min(PASSES_NEEDED, this.missions.passes(def.subject, target - 1));
    const lessons = `${PASSES_NEEDED} lekcje na poziomie ${prev.name} (co najmniej ${need} z ${rounds} dobrze od razu)`;
    if (def.workshop) return `Poziom ${LEVELS[target].name} otworzysz w szkole: zalicz ${lessons}.`;
    if (target - 1 > open) return `Poziom ${LEVELS[target].name}: najpierw otwórz poziom ${prev.name}, potem zalicz na nim ${PASSES_NEEDED} lekcje.`;
    return `Poziom ${LEVELS[target].name}: zalicz ${lessons}. Zaliczone: ${have}/${PASSES_NEEDED}.`;
  }

  private startQuiz(def: MissionDef): void {
    const s = this.missions.start(def);
    this.learn = null;
    this.openSession(def, s);
  }

  private openSession(def: MissionDef, s: Session): void {
    this.audio.click();
    this.quiz = {
      title: s.kind === 'learn' ? '🎯 Sprawdzian z kart' : `${def.icon} ${def.title}`,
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
        ${c.sentence ? `<div class="learn-sent">💬 ${c.sentence}${c.sentencePl ? `<span class="learn-sent-pl">${c.sentencePl}</span>` : ''}</div>` : ''}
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

  /** koniec porcji: sprawdzian z tych rzeczy (z premią) albo następna porcja – samo „Dalej” nie daje monet */
  private renderLearned(): void {
    const { def, cards } = this.learn!;
    const ids = cards.map((c) => c.id);
    const bonus = this.missions.learnBonus(def, ids);
    this.speech.stop('dialog');
    this.audio.fanfare();
    const prize = bonus.fresh
      ? `Zrób krótki sprawdzian – za każdą nową rzecz dobrze od razu dostaniesz <b>${bonus.each} 🪙</b> (do ${bonus.fresh * bonus.each} 🪙).`
      : 'Premia za te karty już była – zrób sprawdzian dla utrwalenia!';
    this.show(`
      <div class="npc-head"><div class="npc-face">${def.npc.emoji}</div><div><div class="npc-name">${def.npc.name}</div><div>📖 Nauka słówek</div></div></div>
      <div class="bubble">Super! Wszystkie karty za Tobą 🎉 ${prize}</div>
      <div class="learn-list">${cards.map((c) => `<span>${c.emoji} <b>${c.text}</b> – ${c.pl}</span>`).join('')}</div>
      <div class="menu-buttons">
        <button class="btn green" id="dgStart">🎯 Sprawdź się</button>
        <button class="btn teal" id="dgMore">📖 Kolejne słówka</button>
        <button class="btn blue" id="dgDone">Zamknij</button>
      </div>`);
    document.getElementById('dgStart')!.onclick = () => {
      this.learn = null;
      this.openSession(def, this.missions.startLearnTest(def, ids));
    };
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
    this.typed = '';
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
    const letters = q.build?.letters ? ' letters' : '';
    const answers = q.build
      ? `<div class="build-slots${letters}" id="bdSlots"></div><div class="build-words${letters}" id="bdWords">${q.build.words.map((w, i) => `<button class="chip" data-i="${i}">${w}</button>`).join('')}</div><div class="build-ctl"><button class="btn small" id="bdUndo">↩ Cofnij</button></div>`
      : q.input
        ? this.keypadHtml(q)
        : `<div class="opts${long ? ' long' : ''}">${opts}</div>`;
    this.show(`
      <div class="q-top"><span>${s.title}${lv ? ` <em class="lvl-badge" style="--c:${lv.color}">${lv.icon} ${lv.name}</em>` : ''}</span><div class="dots">${dots}</div>${q.speak || q.after ? this.speechBox(q.speak ?? null) : '<span></span>'}</div>
      ${q.context ? `<div class="q-ctx">${q.context.replace(/\n/g, '<br>')}</div>` : ''}
      <div class="q-big ${q.bigIsText ? 'txt' : ''}">${q.sign ? `<img class="q-sign" src="${roadSignDataUrl(q.sign, 256)}" alt="Znak drogowy">` : q.textAlt ? `<span class="q-icon" id="dgBig" title="Posłuchaj">${q.big}</span><button class="btn small read" id="dgRead">📖 Nie słyszysz?<br>Pokaż tekst</button>` : q.big}</div>
      <div class="q-prompt">${q.prompt}</div>
      ${q.speak || q.after ? '<div class="dg-audio" id="dgAudio" role="status" aria-live="polite"></div>' : ''}
      <div class="answers" id="dgAnswers">${answers}</div>
      <div class="feedback" id="dgFb"></div>`);
    this.card_.querySelectorAll<HTMLButtonElement>('.opt').forEach((b) => (b.onclick = () => this.pick(Number(b.dataset.i))));
    if (q.build) this.bindBuild(q);
    if (q.input) this.bindKeypad(q);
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
    big.textContent = q.textAlt.show ?? q.speak.text;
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
      if (b.slots) {
        // słowo litera po literze: widoczne litery stoją, a luki wypełnia dziecko
        let gap = 0;
        slots.innerHTML = b.slots
          .map((c) => {
            if (c !== null) return `<span class="slot">${c === ' ' ? '&nbsp;' : c}</span>`;
            const n = gap++;
            const wi = this.placed[n];
            return wi === undefined ? '<span class="slot empty">&nbsp;</span>' : `<button class="slot placed" data-n="${n}">${b.words[wi]}</button>`;
          })
          .join('');
      } else slots.innerHTML = this.placed.map((i, n) => `<button class="chip placed" data-n="${n}">${b.words[i]}</button>`).join('') || '<span class="ph">tu ułóż zdanie…</span>';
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
      if (this.placed.length === b.target.length) this.checkBuild(q, redraw);
    }));
    document.getElementById('bdUndo')!.onclick = () => {
      if (this.busy) return;
      this.placed.pop();
      redraw();
    };
    redraw();
  }

  private checkBuild(q: Question, redraw: () => void): void {
    const b = q.build!;
    const ok = buildOk(b, this.placed.map((i) => b.words[i]));
    this.resolve(ok, null, q);
    if (!ok)
      this.wait(q, () => {
        this.placed = [];
        redraw();
      });
  }

  private keypadHtml(q: Question): string {
    const key = (k: string, label = k, cls = '') => `<button class="key${cls}" data-k="${k}" aria-label="${k === 'del' ? 'Usuń' : k === 'ok' ? 'Sprawdź' : k}">${label}</button>`;
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => key(k)).join('');
    return `<div class="kp-val" id="kpVal" aria-live="polite"></div>
      <div class="keypad">${keys}${q.input === 'money' ? key(',') : '<span></span>'}${key('0')}${key('del', '⌫')}${key('ok', '✔ Sprawdź', ' ok')}</div>`;
  }

  private bindKeypad(q: Question): void {
    this.card_.querySelectorAll<HTMLButtonElement>('.key').forEach((b) => (b.onclick = () => this.key(b.dataset.k!)));
    this.showTyped(q);
  }

  private showTyped(q: Question): void {
    const val = document.getElementById('kpVal');
    if (val) val.innerHTML = `<b>${this.typed || '?'}</b>${q.unit ? ` ${q.unit}` : ''}`;
  }

  /** klawisz klawiatury liczbowej (ekranowej albo fizycznej) */
  private key(k: string): void {
    const q = this.currentQ;
    if (this.busy || this.solved || !q?.input) return;
    if (k === 'ok') {
      if (!this.typed || this.typed.endsWith(',')) return;
      const ok = inputOk(q, this.typed);
      this.resolve(ok, null, q);
      if (!ok)
        this.wait(q, () => {
          this.typed = '';
          this.showTyped(q);
        });
      return;
    }
    if (k === 'del') this.typed = this.typed.slice(0, -1);
    else if (k === ',') {
      if (q.input !== 'money' || !this.typed || this.typed.includes(',')) return;
      this.typed += ',';
    } else if (this.typed.length < 6) this.typed += k;
    this.audio.click();
    this.showTyped(q);
  }

  /** po błędzie chwila przerwy na przeczytanie – szybkie klikanie na chybił trafił nic nie daje */
  private wait(q: Question, then?: () => void): void {
    this.busy = true;
    const area = document.getElementById('dgAnswers');
    area?.classList.add('wait');
    const screen = this.screen;
    setTimeout(() => {
      if (!this.open || screen !== this.screen || this.currentQ !== q) return;
      this.busy = false;
      area?.classList.remove('wait');
      then?.();
    }, 1200);
  }

  private pick(i: number): void {
    const q = this.currentQ;
    if (this.busy || !q || q.build || q.input) return;
    this.resolve(i === q.answer, i, q);
    if (i !== q.answer) this.wait(q);
  }

  /** wspólna obsługa odpowiedzi (wybór, układanka albo wpisana liczba) */
  private resolve(ok: boolean, idx: number | null, q: Question): void {
    const s = this.quiz!;
    const fb = document.getElementById('dgFb')!;
    const btns = this.card_.querySelectorAll<HTMLButtonElement>('.opt');
    const r = idx === null ? s.submit(ok) : s.answer(idx);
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
    // drugi błąd: pokazujemy i czytamy poprawną odpowiedź; dziecko wskazuje (układa, wpisuje) ją samo
    if (idx !== null) btns[q.answer]?.classList.add('reveal');
    const answer = q.build ? q.build.answer ?? q.build.target.join(' ') : q.emojiOptions ? `${q.options[q.answer]} ${q.after?.pl ?? ''}` : q.options[q.answer];
    const next = q.build ? `👇 Ułóż ${q.build.letters ? 'to słowo' : 'to zdanie'}, żeby iść dalej.` : q.input ? '👇 Wpisz ją, żeby iść dalej.' : '👇 Dotknij jej, żeby iść dalej.';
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
    const head = r.stars === 3 ? 'Wspaniale, wszystko od razu! 🌟' : r.stars === 2 ? 'Super robota! 👏' : r.kind === 'learn' ? 'Brawo, sprawdzian zrobiony! 💪' : 'Brawo, cała lekcja zrobiona! 💪';
    // opisy sytuacji i streszczenia nie są tłumaczeniem, więc ich nie dopisujemy
    const again = r.missed.length
      ? `<div class="lvl-note">🔁 To przećwiczymy następnym razem: ${r.missed
          .slice(0, 6)
          .map((m) => `<b>${m.text}</b>${['situation', 'dialog', 'story'].includes(m.type) ? '' : ` (${m.pl})`}`)
          .join(', ')}</div>`
      : '';
    const workshopOk = r.firstTry >= Math.ceil((r.total * 2) / 3);
    this.audio.fanfare();
    this.show(`
      <div class="npc-head"><div class="npc-face">${def.npc.emoji}</div><div><div class="npc-name">${def.npc.name}</div><div>${lv.icon} ${lv.name}</div></div></div>
      <div class="stars">${stars}</div>
      <div class="bubble"><b>${head}</b><br>${def.outro}</div>
      <div>Od razu dobrze: <b>${r.firstTry} / ${r.total}</b> ⭐</div>
      ${def.workshop ? `<div class="reward">${workshopOk ? '🔧 Naprawa gotowa do startu!' : '🔧 Do tańszej naprawy potrzeba więcej dobrych odpowiedzi od razu.'}</div>` : this.rewardHtml(def, r)}
      ${note}
      ${again}
      <div class="menu-buttons">
        <button class="btn green" id="dgDone">Dziękuję!</button>
        ${def.workshop ? '' : r.kind === 'learn' ? '<button class="btn teal" id="dgMore">📖 Kolejne słówka</button>' : '<button class="btn orange" id="dgAgain2">↻ Jeszcze raz</button>'}
      </div>`);
    document.getElementById('dgDone')!.onclick = () => this.close();
    const again2 = document.getElementById('dgAgain2');
    if (again2) again2.onclick = () => this.openIntro(def);
    const more = document.getElementById('dgMore');
    if (more) more.onclick = () => this.startLearn(def);
    this.onFinished?.(def, r);
  }

  /** monety i postęp po lekcji albo sprawdzianie – zawsze z dobrym słowem i podpowiedzią, co dalej */
  private rewardHtml(def: MissionDef, r: FinishResult): string {
    const coins = (n: number) => `<div class="reward">+${n} <span class="coin-ico" style="vertical-align:-6px"></span> monet!</div>`;
    if (r.learn) {
      if (!r.learn.passed) return `<div class="lvl-note">📖 Premia od 4 dobrych od razu na ${r.total}. Obejrzyj karty jeszcze raz i spróbuj – dasz radę!</div>`;
      if (!r.reward) return '<div class="lvl-note">🏅 Te słówka już znasz – premia za nie była już wcześniej. Brawo za utrwalanie!</div>';
      return `${coins(r.reward)}<div class="lvl-note">🎓 Premia za ${r.learn.paid} ${plural(r.learn.paid, ['nową rzecz', 'nowe rzeczy', 'nowych rzeczy'])} dobrze od razu.</div>`;
    }
    const tier = tierOf(r.firstTry, r.total);
    const base = getLevel(r.level).base;
    const main = r.reward ? coins(r.reward) : '<div class="lvl-note">💡 Monety dostaniesz, gdy co najmniej połowę odpowiesz dobrze za pierwszym razem. Już dużo wiesz – spróbuj jeszcze raz!</div>';
    const higher = !r.unlocked && this.missions.unlocked(def.subject) > getLevel(r.level).index;
    const known = r.reward && r.mastered ? `<div class="lvl-note">🔁 Pytania, które już dobrze znasz (${r.mastered} z ${r.total}), dają połowę monet.${higher ? ' Na wyższym poziomie czekają nowe rzeczy 💪' : ''}</div>` : '';
    const tip = tier < 4 ? `<div class="lvl-desc">🎯 Przy ${neededFor(tier + 1, r.total)}/${r.total} od razu byłoby <b>${lessonCoins(base, neededFor(tier + 1, r.total), r.total, r.share)} 🪙</b>.</div>` : '';
    let pass = '';
    if (r.unlocked) pass = `<div class="lvl-note">🔓 Nowy poziom w przedmiocie ${def.title}: ${getLevel(r.unlocked).icon} <b>${getLevel(r.unlocked).name}</b>!</div>`;
    else if (r.pass) {
      const nextLv = LEVELS[getLevel(r.level).index + 1];
      pass = r.pass.passed
        ? `<div class="lvl-note">✅ Lekcja zaliczona (${r.pass.have}/${r.pass.need}). ${r.pass.need - r.pass.have === 1 ? `Jeszcze jedna i otworzysz poziom ${nextLv.name}!` : ''}</div>`
        : `<div class="lvl-desc">🔓 Do zaliczenia poziomu potrzeba ${r.pass.needCorrect}/${r.total} od razu (zaliczone: ${r.pass.have}/${r.pass.need}).</div>`;
    }
    return `${main}${known}${tip}${pass}`;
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
    const q = this.quiz ? this.currentQ : null;
    if (q && !this.solved) {
      if (q.input) {
        const d = /^(Digit|Numpad)([0-9])$/.exec(e.code);
        const k = d ? d[2] : e.key === ',' || e.key === '.' ? ',' : e.code === 'Backspace' ? 'del' : e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space' ? 'ok' : null;
        if (k) {
          this.key(k);
          e.preventDefault();
        }
        return;
      }
      if (q.build) {
        if (e.code === 'Backspace') {
          document.getElementById('bdUndo')?.click();
          e.preventDefault();
        } else if (q.build.letters && e.key.length === 1) {
          const chip = [...this.card_.querySelectorAll<HTMLButtonElement>('#bdWords .chip:not(.used)')].find((c) => c.textContent!.toLocaleLowerCase('pl') === e.key.toLocaleLowerCase('pl'));
          chip?.click();
        }
      } else {
        const m = /^(Digit|Numpad)([1-4])$/.exec(e.code);
        if (m) this.pick(Number(m[2]) - 1);
      }
    }
    if (e.code === 'Enter' || e.code === 'Space') {
      const b = document.getElementById('dgStart') ?? document.getElementById('dgNext') ?? document.getElementById('dgDone') ?? document.getElementById('dgPrimary');
      if (b) (b as HTMLButtonElement).click();
      e.preventDefault();
    }
  }
}
