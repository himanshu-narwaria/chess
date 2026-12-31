import fs from 'node:fs';
import { test, expect } from '@playwright/test';

const STORAGE_KEY = 'checkmate_protocol_state_v1';
const square = (page, sq) => page.locator(`[data-square="${sq}"]`);
// A plain string must match the whole name, so "Back" never finds "Take back"
const button = (page, name) => page.getByRole('button', { name, exact: true });

async function move(page, from, to) {
  await square(page, from).click();
  await square(page, to).click();
}

/** Opens the app with a rival game already saved. */
async function openGame(page, { moves = [], color = 'w', botId = 'blaze', result = null }) {
  await page.addInitScript(
    ([key, game]) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ game }));
    },
    [STORAGE_KEY, { id: 'g1', botId, color, moves, result }]
  );
  await page.goto('./#/play');
  await expect(page.locator('[data-square]')).toHaveCount(64);
}

const savedState = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);

function luminance(rgb) {
  const [r, g, b] = rgb.match(/[\d.]+/g).slice(0, 3).map((v) => {
    const s = Number(v) / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// Every test fails on a console error or uncaught exception
test.beforeEach(({ page }, testInfo) => {
  testInfo.pageErrors = [];
  page.on('console', (msg) => msg.type() === 'error' && testInfo.pageErrors.push(msg.text()));
  page.on('pageerror', (err) => testInfo.pageErrors.push(err.message));
});
test.afterEach(({}, testInfo) => {
  expect(testInfo.pageErrors).toEqual([]);
});

test.describe('Start screen', () => {
  test('loads in under 2s and asks how to play before showing a game', async ({ page }) => {
    const t0 = Date.now();
    await page.goto('./', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Choose how to play' })).toBeVisible();
    expect(Date.now() - t0).toBeLessThan(2000);
    await expect(page.locator('[data-square]')).toHaveCount(0);
  });

  test('every mode opens, and the browser back button returns home', async ({ page }) => {
    await page.goto('./');
    const modes = [
      ['Choose a rival', 'Choose your rival'],
      [/^Campaign/, 'Free Lunch'],
      [/^Blitz/, 'Five puzzles, three minutes'],
      [/^Openings/, 'Choose an opening'],
      [/^Master games/, 'Choose a game'],
      [/^Review a game/, 'Find where it turned'],
      [/^Progress/, 'Pawn'],
    ];
    for (const [entry, heading] of modes) {
      await button(page, entry).click();
      await expect(page.getByRole('heading', { name: heading })).toBeVisible();
      await page.goBack();
      await expect(page.getByRole('heading', { name: 'Choose how to play' })).toBeVisible();
    }
  });

  test('back steps from an opening to the list, then home', async ({ page }) => {
    await page.goto('./');
    await button(page, /^Openings/).click();
    await button(page, /^London System/).click();
    await expect(page.locator('[data-square]')).toHaveCount(64);
    await button(page, 'Back').click();
    await expect(page.getByRole('heading', { name: 'Choose an opening' })).toBeVisible();
    await button(page, 'Back').click();
    await expect(page.getByRole('heading', { name: 'Choose how to play' })).toBeVisible();
  });
});

test.describe('Playing a rival', () => {
  test('pick a rival, play, get a paced reply, and resume after a reload', async ({ page }) => {
    await page.goto('./#/new');
    await page.getByRole('radio', { name: /Bastion/ }).click();
    await button(page, 'Play Bastion').click();
    const t0 = Date.now();
    await move(page, 'e2', 'e4');
    await expect(page.getByText('Thinking…')).toBeVisible();
    await expect(page.getByText(/^Bastion played/)).toBeVisible({ timeout: 8000 });
    expect(Date.now() - t0).toBeGreaterThanOrEqual(700);
    await expect(page.locator('[data-last-move="to"]')).toHaveCount(1);
    await expect(page.locator('[data-last-move="from"]')).toHaveCount(1);

    await page.reload();
    await expect(page.getByText(/^Bastion played/)).toBeVisible();
    await button(page, 'Back').click();
    await expect(page.getByRole('heading', { name: 'Your game against Bastion' })).toBeVisible();
    await button(page, 'Continue').click();
    await expect(square(page, 'e4')).toHaveAccessibleName(/white pawn/);
  });

  test('taking back works while the rival is thinking and cancels its reply', async ({ page }) => {
    await openGame(page, {});
    await move(page, 'e2', 'e4');
    await expect(page.getByText('Thinking…')).toBeVisible();
    await button(page, 'Take back').click();
    await expect(square(page, 'e2')).toHaveAccessibleName(/white pawn/);
    await page.waitForTimeout(1800);
    expect((await savedState(page)).game.moves).toEqual([]);
    await expect(button(page, 'Take back')).toBeDisabled();
  });

  test('playing Black, the rival opens and the board is turned around', async ({ page }) => {
    await openGame(page, { color: 'b' });
    await expect(page.getByText(/^Blaze played/)).toBeVisible({ timeout: 8000 });
    const [a1, h8] = await Promise.all([square(page, 'a1').boundingBox(), square(page, 'h8').boundingBox()]);
    expect(a1.y).toBeLessThan(h8.y);
  });

  test('a blunder is called out with a way back, and stays quiet otherwise', async ({ page }) => {
    await openGame(page, { moves: ['e4', 'e5', 'Nf3', 'Nc6'] });
    await move(page, 'f3', 'g5');
    await expect(page.locator('.play-message').getByRole('button', { name: 'Take back' })).toBeVisible({ timeout: 6000 });
    await page.locator('.play-message').getByRole('button', { name: 'Take back' }).click();
    await expect(square(page, 'f3')).toHaveAccessibleName(/white knight/);
    await move(page, 'f1', 'b5');
    await expect(page.getByText(/^Blaze played/)).toBeVisible({ timeout: 8000 });
    await expect(page.locator('.play-message').getByRole('button')).toHaveCount(0);
  });

  test('checkmate ends the game, counts the win once, and offers a review', async ({ page }) => {
    await openGame(page, { moves: ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6'] });
    await move(page, 'h5', 'f7');
    await expect(page.getByText('You won')).toBeVisible();
    await expect(page.getByText('by checkmate, move 4')).toBeVisible();
    await page.reload();
    await expect(page.getByText('You won')).toBeVisible();
    const { sparringStats, xp } = await savedState(page);
    expect(sparringStats).toMatchObject({ gamesPlayed: 1, wins: 1, losses: 0, beaten: ['blaze'] });
    expect(xp).toBe(150);
    await button(page, 'Rematch').click();
    await expect(square(page, 'h5')).toHaveAccessibleName(/empty/);
  });

  test('repeating the position three times is a draw', async ({ page }) => {
    await openGame(page, { moves: ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8'] });
    await expect(page.getByText('by repetition, move 4')).toBeVisible();
    expect((await savedState(page)).sparringStats).toMatchObject({ draws: 1, wins: 0, losses: 0 });
  });

  test('resigning takes two taps and records the loss', async ({ page }) => {
    await openGame(page, { moves: ['e4', 'e5'] });
    await button(page, 'Menu').click();
    await button(page, 'Resign').click();
    await button(page, /Resign this game/).click();
    await expect(page.getByText('You lost')).toBeVisible();
    expect((await savedState(page)).sparringStats).toMatchObject({ losses: 1, gamesPlayed: 1 });
  });

  test('hints ask first, then show the move', async ({ page }) => {
    await openGame(page, { moves: ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6'] });
    await button(page, 'Hint').click();
    await expect(page.getByText(/pawn on f7 properly defended/)).toBeVisible();
    await button(page, 'Show move').click();
    await expect(page.getByText('Play Qxf7#.')).toBeVisible();
  });

  test('the board never moves while the rival talks or a warning appears', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openGame(page, { moves: ['e4', 'e5', 'Nf3', 'Nc6'] });
    const board = page.locator('.play-board');
    const before = await board.boundingBox();
    await move(page, 'f3', 'g5');
    await expect(page.locator('.play-message').getByRole('button')).toBeVisible({ timeout: 6000 });
    await expect(page.getByText(/^Blaze played (?!Nc6)/)).toBeVisible({ timeout: 8000 });
    expect(await board.boundingBox()).toEqual(before);
  });

  test('can be played with the keyboard alone', async ({ page }) => {
    await openGame(page, {});
    await square(page, 'e2').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await expect(square(page, 'e4')).toBeFocused();
    await expect(square(page, 'e4')).toHaveAccessibleName(/legal move/);
    await page.keyboard.press('Enter');
    await expect(square(page, 'e4')).toHaveAccessibleName(/white pawn/);
  });

  test('a dragged piece stays where it was dropped; a clicked move glides', async ({ page }) => {
    await openGame(page, {});
    const [from, to] = await Promise.all([square(page, 'd2').boundingBox(), square(page, 'd4').boundingBox()]);
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 4 });
    await page.mouse.up();
    await expect(square(page, 'd4')).toHaveAccessibleName(/white pawn/);
    await expect(square(page, 'd4').locator('.animate-piece-glide')).toHaveCount(0);
    await button(page, 'Take back').click();
    await move(page, 'e2', 'e4');
    await expect(square(page, 'e4').locator('.animate-piece-glide')).toHaveCount(1);
  });
});

test.describe('Review', () => {
  test('a finished game opens straight into review, and mistakes can be replayed', async ({ page }) => {
    await openGame(page, {
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Ng5', 'Qxg5', 'd4', 'Qg6'],
      result: { outcome: 'loss', reason: 'by resignation' },
    });
    await button(page, 'Review game').click();
    await expect(page.getByRole('heading', { name: /^Accuracy \d+%/ })).toBeVisible({ timeout: 15000 });
    await button(page, 'First mistake').click();
    // The answer stays hidden until they've had a go
    await expect(page.getByText('Blunder. Can you find better?')).toBeVisible();
    await expect(page.getByText(/was better/)).toHaveCount(0);
    await button(page, 'Try again').click();
    await expect(page.getByText(/You played Ng5\. What was stronger/)).toBeVisible();

    await move(page, 'f3', 'g5');
    await expect(page.getByText(/Ng5 isn’t the best move/)).toBeVisible();
    await expect(square(page, 'f3')).toHaveAccessibleName(/white knight/);
    await button(page, 'Show answer').click();
    await expect(page.getByText(/^The move is/)).toBeVisible();
    await button(page, 'Back').click();
    await expect(page.getByRole('heading', { name: /^Accuracy/ })).toBeVisible();
    await expect(page.getByText(/^Blunder\. .+ was better\./)).toBeVisible();
  });

  test('pasted games: explains bad input, accepts PGN and FEN', async ({ page }) => {
    await page.goto('./#/review');
    const input = page.getByRole('textbox');
    await input.fill('not a game');
    await button(page, 'Review').click();
    await expect(page.getByRole('alert')).toContainText('doesn’t look like a PGN');
    await input.fill('6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1');
    await button(page, 'Review').click();
    await expect(page.getByText('What would you play here?')).toBeVisible({ timeout: 8000 });
    await move(page, 'a1', 'a8');
    await expect(page.getByText('Ra8# it is')).toBeVisible();
  });
});

test.describe('Training modes', () => {
  test('campaign: hints, a wrong move rewinds, solving leads to the next mission', async ({ page }) => {
    await page.goto('./#/campaign');
    await button(page, 'Hint').click();
    await page.keyboard.press('h');
    await expect(button(page, 'Show answer')).toBeVisible();
    await move(page, 'd1', 'd2');
    await expect(square(page, 'd1')).toHaveAccessibleName(/white queen/, { timeout: 6000 });
    await move(page, 'f3', 'e5');
    await button(page, 'Next mission').click();
    await expect(page.getByRole('heading', { name: /The Opening Compass/ })).toBeVisible();
  });

  test('openings: a trap is explained and undone, a plan move is ticked off', async ({ page }) => {
    await page.goto('./#/openings/italian');
    await move(page, 'f3', 'g5');
    await expect(page.getByText(/Premature attack/)).toBeVisible();
    await expect(square(page, 'f3')).toHaveAccessibleName(/white knight/, { timeout: 4000 });
    await move(page, 'c2', 'c3');
    await expect(page.getByLabel('played')).toBeVisible({ timeout: 6000 });
  });

  test('master games: find the move, give the reason, see the score', async ({ page }) => {
    await page.goto('./#/master/morphy-1858');
    await move(page, 'c3', 'b5');
    await button(page, /Rip open the b\/d-files/i).click();
    await expect(page.getByText('100 out of 100')).toBeVisible();
  });

  test('blitz: the clock starts on demand', async ({ page }) => {
    await page.goto('./#/blitz');
    await expect(page.locator('[data-square]')).toHaveCount(0);
    await button(page, 'Start the clock').click();
    await expect(page.getByRole('heading', { name: /Puzzle 1 of 5/ })).toBeVisible();
    await expect(page.getByRole('timer')).toHaveText(/^2:5\d$/, { timeout: 3000 });
  });

  test('progress: practice a theme, share a rank card', async ({ page }) => {
    await page.goto('./#/progress');
    await button(page, 'Share your rank card').click();
    const size = await page.locator('canvas').evaluate((c) => c.toDataURL('image/png').length);
    expect(size).toBeGreaterThan(5000);
    await button(page, 'Close rank card').click();
    await button(page, /^Endgame Technique/).click();
    await expect(page.getByRole('heading', { name: /Endgame Technique/ })).toBeVisible();
    await expect(page.locator('[data-square]')).toHaveCount(64);
    await button(page, 'Back').click();
    await expect(page.getByRole('heading', { name: 'Skills' })).toBeVisible();
  });
});

test.describe('App', () => {
  test('text meets WCAG AA contrast in dark and light', async ({ page }) => {
    await page.goto('./');
    for (const theme of ['dark', 'light']) {
      if (theme === 'light') {
        await button(page, 'Settings').click();
        await page.getByRole('switch', { name: 'Dark appearance' }).click();
        await page.keyboard.press('Escape');
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
        await page.waitForTimeout(400);
      }
      const pairs = await page.evaluate(() => {
        const color = (sel, prop = 'color') => getComputedStyle(document.querySelector(sel))[prop];
        const row = color('.menu-group', 'backgroundColor');
        return [
          [color('h1'), getComputedStyle(document.body).backgroundColor],
          [color('.home-row span span:first-child'), row],
          [color('.home-row span span:last-child'), row],
          [color('.primary-button'), color('.primary-button', 'backgroundColor')],
        ];
      });
      for (const [fg, bg] of pairs) expect(contrast(fg, bg), `${theme}: ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  test('backup and restore round-trip', async ({ page }, testInfo) => {
    await page.goto('./');
    await button(page, 'Settings').click();
    const [download] = await Promise.all([page.waitForEvent('download'), button(page, 'Save backup').click()]);
    const file = testInfo.outputPath('backup.json');
    await download.saveAs(file);
    const backup = JSON.parse(fs.readFileSync(file, 'utf8'));
    expect(backup.app).toBe('checkmate-protocol');
    fs.writeFileSync(file, JSON.stringify({ ...backup, state: { ...backup.state, xp: 1337 } }));
    await page.setInputFiles('input[type="file"]', file);
    await expect(page.getByText('Restored 1337 XP')).toBeVisible();
  });

  test('installs, caches the engine, and plays offline', async ({ page, context }) => {
    await page.goto('./');
    const manifest = await page.evaluate(async () => (await fetch('./manifest.json')).json());
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.some((i) => i.purpose === 'maskable')).toBe(true);
    const cached = await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      const [key] = await caches.keys();
      return (await (await caches.open(key)).keys()).map((r) => r.url);
    });
    expect(cached.some((url) => url.includes('stockfish-19-lite-single.wasm'))).toBe(true);

    await context.setOffline(true);
    await page.goto('./#/new');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/You’re offline/)).toBeVisible();
    await button(page, 'Play Blaze').click();
    await move(page, 'e2', 'e4');
    await expect(page.getByText(/^Blaze played/)).toBeVisible({ timeout: 10000 });
    await context.setOffline(false);
  });
});

test.describe('Play screens stay minimal', () => {
  const screens = ['play', 'campaign', 'openings/italian', 'master/morphy-1858', 'blitz'];
  const sizes = {
    laptop: { width: 1366, height: 768 },
    phone: { width: 390, height: 844 },
    'small phone': { width: 360, height: 640 },
    'phone on its side': { width: 844, height: 390 },
  };
  for (const [name, viewport] of Object.entries(sizes)) {
    test(`${name}: whole board visible, no scrolling, at most 4 buttons, 44px targets`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await openGame(page, { moves: ['e4', 'e5'] });
      for (const screen of screens) {
        await page.goto(`./#/${screen}`);
        if (screen === 'blitz') await button(page, 'Start the clock').click();
        await expect(page.locator('[data-square]')).toHaveCount(64);
        const audit = await page.evaluate(() => {
          const board = document.querySelector('.play-board').getBoundingClientRect();
          const buttons = [...document.querySelectorAll('button')].map((b) => b.getBoundingClientRect());
          return {
            boardVisible: board.top >= 0 && board.bottom <= innerHeight && board.right <= innerWidth,
            scroll: document.documentElement.scrollHeight - innerHeight,
            sideways: document.documentElement.scrollWidth - innerWidth,
            buttons: buttons.length,
            small: buttons.filter((r) => r.width < 43.5 || r.height < 43.5).length,
          };
        });
        expect(audit.buttons, `${screen} buttons`).toBeLessThanOrEqual(4);
        expect(audit, screen).toMatchObject({ boardVisible: true, scroll: 0, sideways: 0, small: 0 });
      }
    });
  }
});
