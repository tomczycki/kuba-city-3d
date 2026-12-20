import type { MissionDef } from '../config/missions';
import type { AudioManager } from '../core/audio';
import type { MissionManager } from '../missions/missionManager';
import type { Question } from '../missions/generators';

/** Okno rozmowy z nauczycielem i quiz (DOM). */
export class DialogUI {
  private root = document.getElementById('dialog')!;
  private card = document.getElementById('dialogCard')!;
  open = false;
  private busy = false;
  private keyHandler = (e: KeyboardEvent) => this.onKey(e);
  private currentQ: Question | null = null;
  private lang = '';
  onClose: (() => void) | null = null;

  constructor(private audio: AudioManager, private missions: MissionManager) {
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
    window.speechSynthesis?.cancel();
    this.onClose?.();
  }

  openIntro(def: MissionDef): void {
    const p = this.missions.progress(def.id);
    const stars = p.bestStars ? '⭐'.repeat(p.bestStars) : '';
    const again = p.done > 0;
    this.lang = def.lang ?? '';
    this.show(`
      <div class="npc-head"><div class="npc-face">${def.npc.emoji}</div><div><div class="npc-name">${def.npc.name}</div><div>${def.icon} ${def.title} ${stars}</div></div></div>
      <div class="bubble">${again ? `Znowu ty! Chcesz zagrać jeszcze raz? Pytania będą trochę trudniejsze. (Ukończono: ${p.done}×)` : def.intro}</div>
      <div class="menu-buttons">
        <button class="btn green" id="dgStart">▶ Zaczynamy!</button>
        <button class="btn blue" id="dgLater">Później</button>
      </div>`);
    document.getElementById('dgStart')!.onclick = () => this.startQuiz(def);
    document.getElementById('dgLater')!.onclick = () => this.close();
    this.audio.click();
  }

  private startQuiz(def: MissionDef): void {
    this.missions.start(def);
    this.audio.click();
    this.renderQuestion();
  }

  private renderQuestion(): void {
    const s = this.missions.session!;
    const q = this.missions.current()!;
    this.currentQ = q;
    this.busy = false;
    const dots = s.questions.map((_, i) => `<i class="${i < s.index ? 'ok' : i === s.index ? 'on' : ''}"></i>`).join('');
    const opts = q.options.map((o, i) => `<button class="opt" data-i="${i}" ${q.emojiOptions ? 'style="font-size:54px"' : ''}><span class="k">${i + 1}</span>${o}</button>`).join('');
    this.show(`
      <div class="q-top"><span>${s.def.icon} ${s.def.title}</span><div class="dots">${dots}</div>${q.speak ? '<button class="speak" id="dgSpeak" title="Posłuchaj">🔊</button>' : '<span></span>'}</div>
      <div class="q-big ${q.bigIsText ? 'txt' : ''}">${q.big}</div>
      <div class="q-prompt">${q.prompt}</div>
      <div class="opts">${opts}</div>
      <div class="feedback" id="dgFb"></div>`);
    this.card.querySelectorAll<HTMLButtonElement>('.opt').forEach((b) => (b.onclick = () => this.pick(Number(b.dataset.i))));
    const sp = document.getElementById('dgSpeak');
    if (sp) sp.onclick = () => this.say();
    if (q.speak && s.def.subject !== 'math') setTimeout(() => this.say(), 250);
  }

  private say(): void {
    const q = this.currentQ;
    if (q?.speak) this.audio.speak(q.speak.text, q.speak.lang);
  }

  private pick(i: number): void {
    if (this.busy || !this.currentQ) return;
    const s = this.missions.session!;
    const btns = this.card.querySelectorAll<HTMLButtonElement>('.opt');
    const fb = document.getElementById('dgFb')!;
    const q = this.currentQ;
    const r = this.missions.answer(i);
    if (r.correct) {
      this.busy = true;
      btns[i].classList.add('right');
      fb.textContent = ['Brawo! 🎉', 'Super! ⭐', 'Świetnie! 👏', 'Tak jest! 🚀'][Math.floor(Math.random() * 4)];
      this.audio.correct();
      setTimeout(() => {
        if (!this.open) return;
        if (r.finished) this.renderResult();
        else this.renderQuestion();
      }, 1100);
    } else {
      btns[i].classList.add('wrong');
      this.audio.wrong();
      fb.textContent = s.wrongOnThis >= 2 && q.hint ? `💡 ${q.hint}` : 'Spróbuj jeszcze raz! 💪';
    }
  }

  private renderResult(): void {
    const def = this.missions.session!.def;
    const r = this.missions.finish();
    const stars = [1, 2, 3].map((n) => `<span class="${n <= r.stars ? '' : 'off'}">⭐</span>`).join('');
    this.audio.fanfare();
    this.show(`
      <div class="npc-head"><div class="npc-face">${def.npc.emoji}</div><div><div class="npc-name">${def.npc.name}</div></div></div>
      <div class="stars">${stars}</div>
      <div class="bubble">${def.outro}</div>
      <div>Poprawnie od razu: <b>${r.firstTry} / ${r.total}</b></div>
      <div class="reward">+${r.reward} <span class="coin-ico" style="vertical-align:-6px"></span> monet!</div>
      <div class="menu-buttons">
        <button class="btn green" id="dgDone">Dziękuję!</button>
        <button class="btn orange" id="dgAgain">↻ Jeszcze raz</button>
      </div>`);
    document.getElementById('dgDone')!.onclick = () => this.close();
    document.getElementById('dgAgain')!.onclick = () => this.openIntro(def);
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
