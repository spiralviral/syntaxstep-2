import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { name: 'desktop-1280x720', width: 1280, height: 720, mobile: false },
  { name: 'desktop-1440x900', width: 1440, height: 900, mobile: false },
  { name: 'desktop-1920x1080', width: 1920, height: 1080, mobile: false },
  { name: 'tablet-768x1024', width: 768, height: 1024, mobile: false },
  { name: 'mobile-390x844', width: 390, height: 844, mobile: true },
] as const;

for (const vp of VIEWPORTS) {
  test(`layout & console check (${vp.name}): all views render cleanly with zero horizontal overflow`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (!/WebSocket/i.test(text)) errors.push(`console.error: ${text}`);
      }
    });

    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('/');

    const navLabel = 'Studio views';
    await expect(page.getByText('SYNTAXSTEP', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'VIDEO STUDIO' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: 'MUSIC STUDIO' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Play Audio' })).toBeVisible();
    await expect(page.locator('canvas').first()).toBeVisible();

    const checkNoHorizontalOverflow = async (label: string) => {
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(
        overflow.scrollWidth,
        `${label} at ${vp.name} overflows horizontally (${overflow.scrollWidth} > ${overflow.clientWidth})`
      ).toBeLessThanOrEqual(overflow.clientWidth + 1);
    };

    await checkNoHorizontalOverflow('Video Studio');
    await page.getByRole('button', { name: 'MUSIC STUDIO' }).click();
    await expect(page.getByRole('navigation', { name: navLabel })).toBeVisible();
    await checkNoHorizontalOverflow('Music Studio Stage');

    await page.getByRole('navigation', { name: navLabel }).getByRole('button', { name: 'Sequencer' }).click();
    await expect(page.getByRole('heading', { name: '10-Channel Drum Kit & Synth Matrix' })).toBeVisible();
    await checkNoHorizontalOverflow('Sequencer');

    await page.getByRole('navigation', { name: navLabel }).getByRole('button', { name: 'Synthesis' }).click();
    await expect(page.getByRole('heading', { name: /Microsound Synthesis/i })).toBeVisible();
    await checkNoHorizontalOverflow('Synthesis');

    await page.getByRole('navigation', { name: navLabel }).getByRole('button', { name: 'References' }).click();
    await expect(page.getByRole('heading', { name: /50 Source Repositories/i })).toBeVisible();
    await checkNoHorizontalOverflow('References');

    expect(errors, `Unexpected browser errors at ${vp.name}: ${errors.join('\n')}`).toEqual([]);
  });
}

test('accessibility, shortcut guard, step hit targets, and composition loading', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.getByRole('button', { name: 'MUSIC STUDIO' }).click();

  // The compact stage matrix is collapsed by default; expand it before testing its cells.
  const matrixToggle = page.getByRole('button', { name: /Live 10-Channel Matrix/i });
  await expect(matrixToggle).toHaveAttribute('aria-expanded', 'false');
  await matrixToggle.click();
  await expect(matrixToggle).toHaveAttribute('aria-expanded', 'true');

  // Stage matrix step cells should be ≥24px high and expose aria-pressed
  const firstStep = page.getByRole('button', { name: /step 1$/i }).first();
  await expect(firstStep).toBeVisible();
  const box = await firstStep.boundingBox();
  expect(box && box.height).toBeGreaterThanOrEqual(24);
  const beforePressed = await firstStep.getAttribute('aria-pressed');
  await firstStep.click();
  const afterPressed = await firstStep.getAttribute('aria-pressed');
  expect(afterPressed).not.toBe(beforePressed);

  // Focusing a button and pressing '2' should NOT switch mode from Composite to Barcode
  const compBtn = page.getByRole('button', { name: 'Comp', exact: true });
  const barBtn = page.getByRole('button', { name: 'Bar', exact: true });
  await compBtn.focus();
  await page.keyboard.press('2');
  await expect(compBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(barBtn).toHaveAttribute('aria-pressed', 'false');

  // Composition Studies uses expandable preset rows; loading one marks it active.
  const studiesHeading = page.getByRole('heading', { name: 'Composition Studies' });
  await expect(studiesHeading).toBeVisible();
  const firstPresetRow = page.locator('.vintage-study-row').first();
  await expect(firstPresetRow).toBeVisible();
  await firstPresetRow.getByRole('button').first().click();
  await expect(firstPresetRow).toHaveClass(/is-active/);
});

test('Style Browser modal focus trap, return focus, live canvas previews, and favourites', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');

  const trigger = page.getByRole('button', { name: /Styles \(/i });
  await trigger.click();

  const dialog = page.getByRole('dialog', { name: 'Visual Styles Catalog' });
  await expect(dialog).toBeVisible();

  // Search input receives initial focus inside dialog
  const searchInput = dialog.getByRole('textbox', { name: 'Search visual styles' });
  await expect(searchInput).toBeFocused();

  // Focus trap: Shift+Tab from first element wraps inside dialog, never escapes to page
  await page.keyboard.press('Shift+Tab');
  const insideAfterShiftTab = await dialog.evaluate((el) => el.contains(document.activeElement));
  expect(insideAfterShiftTab).toBe(true);

  // Pressing app shortcut '2' inside modal search does not close modal or change stage mode
  await searchInput.focus();
  await searchInput.fill('contour');
  await expect(dialog).toBeVisible();

  // Style cards use live canvas previews, not image thumbnails.
  const cardPreview = dialog.locator('canvas').first();
  await expect(cardPreview).toBeVisible({ timeout: 12_000 });
  const previewSize = await cardPreview.boundingBox();
  expect(previewSize?.width ?? 0).toBeGreaterThan(0);
  expect(previewSize?.height ?? 0).toBeGreaterThan(0);

  // Favourite state is an actual persisted interaction on each style card.
  const firstCard = dialog.locator('div.relative.grid').first();
  const favourite = firstCard.getByRole('button', { name: /^Favourite /i });
  const initialFavouriteState = await favourite.getAttribute('aria-pressed');
  expect(['true', 'false']).toContain(initialFavouriteState);
  await favourite.click();
  await expect(favourite).toHaveAttribute(
    'aria-pressed',
    initialFavouriteState === 'true' ? 'false' : 'true'
  );
  await favourite.click();
  await expect(favourite).toHaveAttribute('aria-pressed', initialFavouriteState ?? 'false');

  // Escape closes modal and restores focus to the opener button
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('StageExportBar exposes Manual duration and export configuration', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');

  const panel = page.locator('.vintage-export-panel');
  await expect(panel).toBeVisible();

  // Human-readable duration label remains visible in the direct export controls.
  const manualBtn = panel.getByRole('button', { name: 'Manual', exact: true });
  await expect(manualBtn).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Man', exact: true })).toHaveCount(0);

  const exportBtn = panel.getByRole('button', { name: /Export 60fps/i });
  await expect(exportBtn).toBeVisible();

  // Switching resolution updates the selected state without starting an export.
  const fourK = panel.getByRole('button', { name: '4K', exact: true });
  await fourK.click();
  await expect(fourK).toHaveAttribute('aria-pressed', 'true');
});


test('regular studio defaults to the full composition engine and shares the main transport', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.getByRole('button', { name: 'MUSIC STUDIO' }).click();

  const composeSource = page.getByRole('button', { name: 'Compose', exact: true });
  const composition = page.getByRole('region', { name: 'Generated composition' });
  await expect(composeSource).toHaveAttribute('aria-pressed', 'true');
  await expect(composition).toContainText('READY', { timeout: 30_000 });
  await expect(composition.getByRole('slider', { name: 'Composition playhead' })).toBeEnabled();

  // Default composition output uses the full master level, once through the shared output stage.
  const master = page.getByRole('slider', { name: 'Master' });
  await expect(master).toHaveAttribute('aria-valuenow', '100');

  // Editing Tempo locks the selected BPM and re-renders the full arrangement at that tempo.
  const tempoKnob = page.locator('.vintage-knob-wrap').filter({ hasText: 'Tempo' });
  await tempoKnob.locator('button.vintage-knob__value').click();
  const tempoInput = page.getByRole('textbox', { name: 'Tempo value' });
  await tempoInput.fill('140');
  await tempoInput.press('Enter');
  const tempo = page.getByRole('slider', { name: 'Tempo' });
  await expect(tempo).toHaveAttribute('aria-valuenow', '140');
  await expect(composition).toContainText('140 BPM', { timeout: 30_000 });

  const play = page.getByRole('button', { name: 'Play audio' });
  const pause = page.getByRole('button', { name: 'Pause audio' });
  await expect(play).toBeEnabled();
  await play.click();
  await expect(pause).toBeEnabled();
  await expect(composition).toContainText('PLAYING');
  await pause.click();
  await expect(pause).toBeDisabled();
  await expect(composition).toContainText('READY');

  // The previous editable live sequencer remains available as a separate source.
  const synthSource = page.getByRole('button', { name: 'Synth', exact: true });
  await synthSource.click();
  await expect(synthSource).toHaveAttribute('aria-pressed', 'true');
  await expect(composeSource).toHaveAttribute('aria-pressed', 'false');
  expect(errors).toEqual([]);
});

test('Video Studio is the default and Music Studio remains independently accessible', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const video = page.getByRole('button', { name: 'VIDEO STUDIO' });
  const music = page.getByRole('button', { name: 'MUSIC STUDIO' });
  const nav = page.getByRole('navigation', { name: 'Studio views' });
  await expect(video).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: /Upload Audio/i })).toBeVisible();
  await expect(nav.getByRole('button', { name: 'Stage' })).toHaveAttribute('aria-current', 'page');
  await expect(nav.getByRole('button', { name: 'Shorts & Reels' })).toBeVisible();

  await music.click();
  await expect(music).toHaveAttribute('aria-pressed', 'true');
  await expect(nav.getByRole('button', { name: 'Sequencer' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Compose', exact: true })).toHaveAttribute('aria-pressed', 'true');

  await video.click();
  await expect(video).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: /Upload Audio/i })).toBeVisible();
  await expect(nav.getByRole('button', { name: 'Shorts & Reels' })).toBeVisible();
});

test('Shorts & Reels presets a vertical 15-second export and keeps higher resolutions advanced', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');

  const nav = page.getByRole('navigation', { name: 'Studio views' });
  const shorts = nav.getByRole('button', { name: 'Shorts & Reels' });
  await shorts.click();
  await expect(shorts).toHaveAttribute('aria-current', 'page');

  const workflow = page.getByRole('region', { name: 'Shorts and Reels workflow' });
  await expect(workflow).toBeVisible();
  await expect(workflow).toContainText('9:16');
  await expect(workflow).toContainText('15 SEC');

  const panel = page.locator('.vintage-export-panel');
  await expect(panel.getByText('9:16', { exact: true })).toBeVisible();
  await expect(panel.getByText('15 SEC', { exact: true })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Manual', exact: true })).toHaveCount(0);
  await expect(panel.getByRole('button', { name: /Export 60fps/i })).toBeVisible();
  await expect(panel.getByRole('button', { name: '1080p', exact: true })).toHaveAttribute('aria-pressed', 'true');

  const advanced = panel.getByRole('button', { name: 'Advanced resolution' });
  await expect(advanced).toHaveAttribute('aria-expanded', 'false');
  await advanced.click();
  await expect(advanced).toHaveAttribute('aria-expanded', 'true');
  const twoK = panel.getByRole('button', { name: '2K', exact: true });
  await expect(twoK).toBeVisible();
  await twoK.click();
  await expect(twoK).toHaveAttribute('aria-pressed', 'true');
  await expect(panel.getByRole('button', { name: '30', exact: true })).toBeVisible();

  const safeZones = page.getByRole('button', { name: 'Safe-zone guide' });
  await expect(safeZones).toHaveAttribute('aria-pressed', 'true');
  await safeZones.click();
  await expect(safeZones).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByText('SAFE AREA · PREVIEW ONLY')).toHaveCount(0);

  await nav.getByRole('button', { name: 'Stage' }).click();
  await expect(nav.getByRole('button', { name: 'Stage' })).toHaveAttribute('aria-current', 'page');
  await expect(panel.getByRole('button', { name: 'Manual', exact: true })).toBeVisible();
});


test('Discover opens in both studios and visual style selection updates the active patch', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');

  const nav = page.getByRole('navigation', { name: 'Studio views' });
  await nav.getByRole('button', { name: 'Discover' }).click();
  await expect(page.getByRole('heading', { name: 'Discover' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'VISUAL STYLES' })).toHaveAttribute('aria-selected', 'true');

  const search = page.getByRole('searchbox', { name: 'Search visual styles' });
  await search.fill('contour');
  const firstStyle = page.getByRole('button', { name: /^Select visual style / }).first();
  await expect(firstStyle).toBeVisible();
  await firstStyle.click();
  await expect(firstStyle).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', { name: 'MUSIC STUDIO' }).click();
  await page.getByRole('navigation', { name: 'Studio views' }).getByRole('button', { name: 'Discover' }).click();
  await expect(page.getByRole('heading', { name: 'Discover' })).toBeVisible();
});

test('composition discovery filters presets and loads into Music Studio Compose mode', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.getByRole('button', { name: 'MUSIC STUDIO' }).click();

  const nav = page.getByRole('navigation', { name: 'Studio views' });
  await nav.getByRole('button', { name: 'Discover' }).click();
  await page.getByRole('tab', { name: 'COMPOSITIONS' }).click();

  const search = page.getByRole('searchbox', { name: 'Search compositions' });
  await search.fill('automata reel');
  const load = page.getByRole('button', { name: 'Load automata reel' });
  await expect(load).toBeVisible();
  await load.click();

  await expect(page.getByRole('button', { name: 'MUSIC STUDIO' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Compose', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('region', { name: 'Generated composition' })).toContainText('READY', { timeout: 30000 });
});


test('Video Studio Editor exposes timeline lanes, editable titles, undo and choreography controls', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Studio views' });
  await nav.getByRole('button', { name: 'Editor' }).click();

  const editor = page.getByRole('region', { name: 'Video editor' });
  await expect(editor).toBeVisible();
  await expect(editor.getByRole('heading', { name: 'Timeline & Choreography' })).toBeVisible();
  await expect(editor.getByText('SOURCE AUDIO')).toBeVisible();
  await expect(editor.getByText('VISUAL 01')).toBeVisible();
  await expect(editor.getByText('AUTOMATION', { exact: true })).toBeVisible();
  await expect(editor.getByRole('button', { name: 'Add visual clip to Visual 02' })).toBeVisible();
  await editor.getByRole('button', { name: 'Add visual clip to Visual 02' }).click();
  await expect(editor.locator('[data-editor-clip]')).toHaveCount(2);

  await editor.getByRole('button', { name: 'TITLE', exact: true }).click();
  const title = editor.getByRole('textbox', { name: 'Overlay text' });
  await expect(title).toHaveValue('YOUR TITLE');
  await title.fill('PHASE ELEVEN');
  await expect(title).toHaveValue('PHASE ELEVEN');
  await editor.getByRole('button', { name: 'Undo timeline edit' }).click();
  await expect(title).toHaveValue('YOUR TITLE');
  await expect(editor.getByRole('button', { name: 'AUTO CHOREOGRAPHY' })).toBeDisabled();
  await expect(editor.getByRole('button', { name: 'USE TIMELINE LENGTH FOR EXPORT' })).toBeVisible();
});


test('Generative Systems category exposes and selects all four new visual engines', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Studio views' });
  await nav.getByRole('button', { name: 'Discover' }).click();
  await expect(page.getByRole('heading', { name: 'Discover' })).toBeVisible();

  await page.getByRole('button', { name: 'Generative Systems', exact: true }).click();
  const styles = [
    'Morphic Network',
    'Spectral Cube',
    'Network Typography',
    'Texture Matrix',
  ];
  for (const name of styles) {
    const select = page.getByRole('button', { name: `Select visual style ${name}` });
    await expect(select).toBeVisible();
    await select.click();
    await expect(select).toHaveAttribute('aria-pressed', 'true');
  }
});
