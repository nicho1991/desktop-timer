const ACCENT_PATTERN = /^#[0-9a-f]{6}$/i;

function applyAccentColor(accentColor: string): void {
  if (ACCENT_PATTERN.test(accentColor)) {
    document.documentElement.style.setProperty('--accent', accentColor);
  }
}

async function initialise(): Promise<void> {
  try {
    const accentColor = await window.desktopTimer.getAccentColor();
    applyAccentColor(accentColor);
  } catch {
    // Keep the CSS fallback Accent from renderer.css.
  }
  window.desktopTimer.notifyReady();
}

void initialise();
