/** Panel zadania w mieście: co teraz zrobić, odsłuch (🔊) i przerwanie (✖, z potwierdzeniem). */
const $ = (id: string) => document.getElementById(id)!;

export class TaskPanel {
  onCancel: (() => void) | null = null;
  onSay: ((slow: boolean) => void) | null = null;
  private html = '';
  private sureT = 0;

  constructor() {
    const cancel = $('taskCancel') as HTMLButtonElement;
    cancel.onclick = () => {
      // drugie dotknięcie w ciągu 3 s potwierdza – przypadkowy dotyk nie kasuje postępu
      if (this.sureT) {
        this.disarm();
        this.onCancel?.();
      } else {
        cancel.classList.add('sure');
        cancel.textContent = 'Przerwać?';
        this.sureT = window.setTimeout(() => this.disarm(), 3000);
      }
      ($('game') as HTMLCanvasElement).focus();
    };
    for (const [id, slow] of [['taskSay', false], ['taskSlow', true]] as const)
      $(id).onclick = () => {
        this.onSay?.(slow);
        ($('game') as HTMLCanvasElement).focus();
      };
  }

  private disarm(): void {
    if (this.sureT) clearTimeout(this.sureT);
    this.sureT = 0;
    const cancel = $('taskCancel');
    cancel.classList.remove('sure');
    cancel.textContent = '✖';
  }

  show(html: string, canSay: boolean): void {
    if (html !== this.html) {
      this.html = html;
      $('taskText').innerHTML = html;
    }
    for (const id of ['taskSay', 'taskSlow']) $(id).classList.toggle('hidden', !canSay);
    $('task').classList.remove('hidden');
    document.body.classList.add('task-on');
  }

  setVisible(v: boolean): void {
    $('task').classList.toggle('hidden', !v);
    document.body.classList.toggle('task-on', v);
  }

  hide(): void {
    this.disarm();
    this.html = '';
    this.setVisible(false);
  }
}
