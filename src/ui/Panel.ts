export interface PanelHandlers {
  onScramble: () => void;
  onReset: () => void;
  onHint?: () => void;
}

export interface PanelHandle {
  setHintEnabled(enabled: boolean): void;
}

export function bindPanel(handlers: PanelHandlers): PanelHandle {
  const scrambleBtn = document.getElementById('btn-scramble') as HTMLButtonElement;
  const resetBtn = document.getElementById('btn-reset') as HTMLButtonElement;
  const hintBtn = document.getElementById('btn-hint') as HTMLButtonElement;

  scrambleBtn.addEventListener('click', handlers.onScramble);
  resetBtn.addEventListener('click', handlers.onReset);
  if (handlers.onHint) {
    hintBtn.addEventListener('click', handlers.onHint);
    hintBtn.disabled = true; // enabled once solver is ready
  } else {
    hintBtn.disabled = true;
  }

  return {
    setHintEnabled(enabled: boolean) {
      hintBtn.disabled = !enabled;
    },
  };
}
