export const fullscreenButton = `
  <button type="button" class="secondary fullscreen-button" data-fullscreen hidden>
    <span class="fullscreen-icon" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
    <span data-fullscreen-label>Tela cheia</span>
  </button>`;

export function syncFullscreen(): void {
  const active = !!document.fullscreenElement;
  const available = document.fullscreenEnabled && typeof document.documentElement.requestFullscreen === 'function'
    && typeof document.exitFullscreen === 'function';
  const label = active ? 'Sair da tela cheia' : 'Tela cheia';
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-fullscreen]')) {
    button.hidden = !available && !active;
    button.dataset.active = String(active);
    button.setAttribute('aria-label', label);
    button.title = label;
    button.querySelector('[data-fullscreen-label]')!.textContent = label;
  }
}

async function toggleFullscreen(button: HTMLButtonElement): Promise<void> {
  const container = button.closest('#modal') ?? document.querySelector('.topbar');
  const status = container?.querySelector('[data-fullscreen-status]');
  if (status) status.textContent = '';
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    if (status) status.textContent = 'Tela cheia indisponível nesta janela.';
  } finally {
    syncFullscreen();
  }
}

export function bindFullscreen(): void {
  document.querySelector('.topbar nav')!.insertAdjacentHTML('beforeend', fullscreenButton);
  syncFullscreen();
  document.addEventListener('fullscreenchange', syncFullscreen);
  document.addEventListener('click', event => {
    const button = (event.target as Element).closest<HTMLButtonElement>('[data-fullscreen]');
    if (button) void toggleFullscreen(button);
  });
}
