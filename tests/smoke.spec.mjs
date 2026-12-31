import fs from 'node:fs';
import { test, expect } from '@playwright/test';

function parseRgb(rgb) {
  const m = String(rgb).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (!m) return [0, 0, 0];
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function relativeLuminance([r, g, b]) {
  const [rs, gs, bs] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

function contrastRatio(rgbA, rgbB) {
  const l1 = relativeLuminance(parseRgb(rgbA));
  const l2 = relativeLuminance(parseRgb(rgbB));
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

test.describe('CHECKMATE PROTOCOL — Full Release Smoke Suite', () => {
  test('fast <2s load, Campaign, Openings, Master Plan, Sparring, Radar/Rank Card, Blitz 3m, Autopsy, Contrast, Backup & Offline PWA', async ({
    page,
    context,
  }, testInfo) => {
    const consoleErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });

    // 1. First-move load under 2 seconds
    const t0 = Date.now();
    await page.goto('./', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-square="f3"]')).toBeVisible();
    await expect(page.locator('[data-square="e5"]')).toBeVisible();
    expect(Date.now() - t0).toBeLessThan(2000);
    await expect(page.locator('[data-square]')).toHaveCount(64);

    // 2. Hint & X-Ray toggles + keyboard shortcuts (h / x / r)
    await page.getByRole('button', { name: 'Hint' }).click();
    await expect(page.getByText(/Nudge\s*·/i)).toBeVisible();
    await page.keyboard.press('h');
    await expect(page.getByText(/Question\s*·/i)).toBeVisible();
    await page.keyboard.press('x');
    await expect(page.getByRole('button', { name: /X-Ray ON/i })).toBeVisible();
    await page.keyboard.press('x');
    await expect(page.getByRole('button', { name: /X-Ray$/i })).toBeVisible();
    await page.keyboard.press('r');
    await expect(page.getByText(/Nudge\s*·/i)).toHaveCount(0);

    // 3. Legal move execution + spring glide animation on Mission 1 (Nxe5)
    await page.locator('[data-square="f3"]').click();
    await page.locator('[data-square="e5"]').click();
    await expect(page.locator('[data-square="e5"] .animate-piece-glide')).toHaveCount(1);
    await expect(page.getByRole('button', { name: /Next Mission:/i })).toBeVisible();
    await page.getByRole('button', { name: /Next Mission:/i }).click();
    await expect(page.getByRole('heading', { name: /The Opening Compass/i })).toBeVisible();

    // 4. Opening Survival Lab (trap punishment + solid plan)
    await page.getByRole('button', { name: 'Openings' }).click();
    await expect(page.getByRole('heading', { name: /Italian Game/i })).toBeVisible();
    await page.locator('[data-square="f3"]').click();
    await page.locator('[data-square="g5"]').click();
    await expect(page.getByText(/Premature attack/i)).toBeVisible();
    await expect(page.getByRole('heading', { name: /Italian Game/i })).toBeVisible();
    // Wait briefly for rewind before playing c3
    await page.locator('[data-square="c2"]').click();
    await expect(page.locator('[data-square="c3"]')).toBeVisible();
    await page.waitForTimeout(1600);
    await page.locator('[data-square="c2"]').click();
    await page.locator('[data-square="c3"]').click();
    await expect(page.getByText(/✓ c3/)).toBeVisible();

    // 5. Master Plan Mode (Morphy 1858 Nxb5 + Reasoning + Comparison Arrows)
    await page.getByRole('button', { name: 'Master Plan' }).click();
    await page.locator('[data-square="c3"]').click();
    await page.locator('[data-square="b5"]').click();
    await expect(page.getByText(/Strategic Reasoning Check/i)).toBeVisible();
    await page.getByRole('button', { name: /Rip open the b\/d-files/i }).click();
    await expect(page.getByText(/STRATEGIC REASONING SCORE: 100\/100/i)).toBeVisible();

    // 6. Sparring Mode (Paced bot thinking + clear last-move marking + Rivals & Move Log Inspector)
    await page.getByRole('button', { name: 'Sparring' }).click();
    const botT0 = Date.now();
    await page.locator('[data-square="e2"]').click();
    await page.locator('[data-square="e4"]').click();
    await expect(page.locator('[data-last-move="to"]')).toHaveCount(1);
    await expect(page.locator('[data-last-move="from"]')).toHaveCount(1);
    await expect(page.getByText(/Blaze thinking/i)).toBeVisible();
    // Wait for Blaze's paced reply (>=820ms min think time)
    await expect(page.getByText(/Blaze thinking/i)).toHaveCount(0, { timeout: 6000 });
    expect(Date.now() - botT0).toBeGreaterThanOrEqual(700);
    await expect(page.getByText(/Last:\s+\S+\s+\([a-h][1-8]→[a-h][1-8]\)/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Rivals & Log/i })).toBeVisible();
    await page.getByRole('button', { name: /Rivals & Log/i }).click();
    await expect(page.getByText(/1\. e4/)).toBeVisible();
    await page.keyboard.press('Escape');

    // 7. Radar & PNG Rank Card Generation
    await page.getByRole('button', { name: 'Radar' }).click();
    await expect(page.getByText(/Strategy & DNA Lab/i)).toBeVisible();
    await page.getByRole('button', { name: /Generate Rank Card/i }).click();
    const canvasDataLen = await page.evaluate(() => {
      const c = document.querySelector('canvas');
      return c ? c.toDataURL('image/png').length : 0;
    });
    expect(canvasDataLen).toBeGreaterThan(5000);
    await page.getByRole('button', { name: 'Close Rank Card modal' }).click();

    // 8. Blitz 3m Mode (Start Gauntlet & Solve Wave 1)
    await page.getByRole('button', { name: 'Blitz 3m' }).click();
    await page.getByRole('button', { name: /Start 3-Minute Gauntlet/i }).click();
    await expect(page.getByText(/Wave 1\/5/i)).toBeVisible();

    // 9. PGN Autopsy parsing & Boss encounters
    await page.getByRole('button', { name: 'Autopsy' }).click();
    await page.getByRole('button', { name: /Scan Game & Extract Top 3 Blunders/i }).click();
    await expect(page.getByText(/Detected Boss Encounters \(3\)/i)).toBeVisible();
    await page.getByRole('button', { name: 'Close PGN Autopsy' }).click();

    // 10. Light & Dark Mode WCAG >= 4.5:1 Contrast Check
    await page.getByRole('button', { name: 'Campaign' }).click();
    const checkContrast = () =>
      page.evaluate(() => {
        const card = document.querySelector('.matte-card');
        const heading = card?.querySelector('h2');
        const body = card?.querySelector('p');
        return {
          theme: document.documentElement.dataset.theme,
          bg: getComputedStyle(card).backgroundColor,
          hColor: getComputedStyle(heading).color,
          bColor: getComputedStyle(body).color,
        };
      });

    const darkPalette = await checkContrast();
    expect(darkPalette.theme).toBe('dark');
    expect(contrastRatio(darkPalette.hColor, darkPalette.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkPalette.bColor, darkPalette.bg)).toBeGreaterThanOrEqual(4.5);

    await page.getByRole('button', { name: /Switch to Light Mode/i }).click();
    const lightPalette = await checkContrast();
    expect(lightPalette.theme).toBe('light');
    expect(contrastRatio(lightPalette.hColor, lightPalette.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightPalette.bColor, lightPalette.bg)).toBeGreaterThanOrEqual(4.5);
    await page.getByRole('button', { name: /Switch to Dark Mode/i }).click();

    // 11. Settings Sheet Export / Import Progress JSON Backup
    await page.getByRole('button', { name: 'Settings and Backup' }).click();
    await expect(page.getByText(/Keyboard Shortcuts/i)).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Export JSON/i }).click(),
    ]);
    const backupPath = testInfo.outputPath('backup.json');
    await download.saveAs(backupPath);
    const exported = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
    expect(exported.app).toBe('checkmate-protocol');
    expect(exported.state.xp).toBeGreaterThan(0);

    exported.state.xp = 1337;
    const modifiedPath = testInfo.outputPath('backup-restore.json');
    fs.writeFileSync(modifiedPath, JSON.stringify(exported), 'utf8');
    await page.setInputFiles('input[aria-label="Import progress backup JSON file"]', modifiedPath);
    await expect(page.getByText(/Backup restored: 1337 XP/i)).toBeVisible();
    await page.getByRole('button', { name: /Close Settings & Data Safety/i }).click();

    // 12. PWA Manifest, Cache-First Service Worker, and Offline Execution
    const manifestRes = await page.evaluate(async () => {
      const r = await fetch('./manifest.json');
      return { ok: r.ok, json: await r.json() };
    });
    expect(manifestRes.ok).toBe(true);
    expect(manifestRes.json.display).toBe('standalone');
    expect(manifestRes.json.icons.some((i) => i.purpose === 'maskable')).toBe(true);

    const cacheCheck = await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      const keys = await caches.keys();
      const cache = keys.length ? await caches.open(keys[0]) : null;
      const cachedRequests = cache ? (await cache.keys()).map((r) => r.url) : [];
      return { keys, cachedRequests };
    });
    expect(cacheCheck.keys.length).toBeGreaterThan(0);
    expect(cacheCheck.cachedRequests.some((u) => u.includes('stockfish-19-lite-single.wasm'))).toBe(true);

    await context.setOffline(true);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-square]')).toHaveCount(64);
    await expect(page.getByText(/Offline · Saved Locally/i)).toBeVisible();
    await expect(page.getByText(/1337 XP/i)).toBeVisible();
    await context.setOffline(false);

    expect(consoleErrors).toEqual([]);
  });

  test('mobile 390x844 ergonomics across all modes: 0px horizontal overflow & 44x44px tap targets', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('./', { waitUntil: 'domcontentloaded' });

    const modeButtons = ['Campaign', 'Openings', 'Master Plan', 'Sparring', 'Radar', 'Blitz 3m'];
    for (const label of modeButtons) {
      await page.getByRole('button', { name: label, exact: true }).click();
      await page.waitForTimeout(60);

      const audit = await page.evaluate(() => {
        const overflowPx = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
        const smallButtons = [];
        for (const btn of document.querySelectorAll('button')) {
          const rect = btn.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) continue;
          if (rect.width < 43.5 || rect.height < 43.5) {
            smallButtons.push({
              label: btn.getAttribute('aria-label') || btn.textContent?.trim() || 'button',
              width: Math.round(rect.width),
              height: Math.round(rect.height),
            });
          }
        }
        return { overflowPx, smallButtons };
      });

      expect(audit.overflowPx, `${label} horizontal overflow`).toBe(0);
      expect(audit.smallButtons, `${label} buttons < 44px`).toEqual([]);
    }
  });
});
