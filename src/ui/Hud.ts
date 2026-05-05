export type CubeStatus = 'SOLVED' | 'SCRAMBLED' | 'SCRAMBLING';

export class Hud {
  private statusEl = document.getElementById('hud-status') as HTMLElement;
  private movesEl = document.getElementById('hud-moves') as HTMLElement;
  private timerEl = document.getElementById('hud-timer') as HTMLElement;
  private moves = 0;
  private startTime: number | null = null;
  private intervalId: number | null = null;

  setStatus(status: CubeStatus): void {
    this.statusEl.textContent = status;
  }

  setMoves(n: number): void {
    this.moves = n;
    this.movesEl.textContent = `${n} moves`;
  }

  incMove(): void {
    this.setMoves(this.moves + 1);
  }

  startTimer(): void {
    if (this.startTime !== null) return;
    this.startTime = performance.now();
    this.intervalId = window.setInterval(() => this.tick(), 100);
    this.tick();
  }

  stopTimer(): void {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  resetTimer(): void {
    this.stopTimer();
    this.startTime = null;
    this.timerEl.textContent = '00:00';
  }

  reset(): void {
    this.setMoves(0);
    this.resetTimer();
    this.setStatus('SOLVED');
  }

  private tick(): void {
    if (this.startTime === null) return;
    const total = Math.floor((performance.now() - this.startTime) / 1000);
    const m = Math.floor(total / 60).toString().padStart(2, '0');
    const s = (total % 60).toString().padStart(2, '0');
    this.timerEl.textContent = `${m}:${s}`;
  }
}
