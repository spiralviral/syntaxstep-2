import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('Seed Lab plays, pauses, resumes and automatically ends a real eight-bar preview', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/seed-lab.html');
  await expect(page.getByRole('heading', { name: 'Eight-bar groove preview' })).toBeVisible();
  const preview = page.locator('section').filter({
    has: page.getByRole('heading', { name: 'Eight-bar groove preview' }),
  });
  await expect(preview.getByRole('button', { name: 'PLAY 8 BARS' })).toBeEnabled();

  await preview.getByRole('button', { name: 'PLAY 8 BARS' }).click();
  await expect(preview.getByText('PLAYING', { exact: true })).toBeVisible();

  await preview.getByRole('button', { name: 'PAUSE' }).click();
  await expect(preview.getByText('PAUSED', { exact: true })).toBeVisible();

  await preview.getByRole('button', { name: 'RESUME' }).click();
  await expect(preview.getByText('PREVIEW COMPLETE', { exact: true })).toBeVisible({ timeout: 25_000 });
  await expect(preview.getByRole('progressbar', { name: 'Eight-bar preview progress' })).toHaveAttribute('aria-valuenow', '100');
  expect(errors).toEqual([]);
});


test('Seed Lab compares two real patch snapshots through one audio engine', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/seed-lab.html');
  await expect(page.getByRole('heading', { name: 'Seed A/B audition' })).toBeVisible();

  const candidateA = page.locator('section[aria-label="Candidate A"]');
  const candidateB = page.locator('section[aria-label="Candidate B"]');
  await expect(candidateA.getByText('Current working copy')).toBeVisible();
  await expect(candidateB.getByText('NO PATCH LOADED')).toBeVisible();

  await candidateB.getByRole('button', { name: /USE GENERATED/i }).click();
  await expect(page.getByText('MATCHED INPUTS', { exact: true })).toBeVisible();

  await candidateA.getByRole('button', { name: 'PLAY A' }).click();
  await expect(candidateA.getByText('PLAYING', { exact: true })).toBeVisible();

  // Selecting B stops A before starting the second candidate; no overlap is permitted.
  await candidateB.getByRole('button', { name: 'PLAY B' }).click();
  await expect(candidateB.getByText('PLAYING', { exact: true })).toBeVisible();
  await expect(candidateA.getByText('PLAYING', { exact: true })).toHaveCount(0);

  await page.getByRole('button', { name: 'PAUSE ACTIVE' }).click();
  await expect(candidateB.getByText('PAUSED', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'STOP', exact: true }).last().click();
  await expect(candidateB.getByText('PREVIEW COMPLETE', { exact: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Seed Lab rejects an unsupported comparison file instead of treating it as audio', async ({ page }) => {
  await page.goto('/seed-lab.html');
  const input = page.getByLabel('Load candidate A patch snapshot');
  await input.setInputFiles({
    name: 'not-a-patch.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'OTHER', version: 1, patch: {} })),
  });
  await expect(page.getByRole('alert')).toContainText('Unsupported file');
});

test('Seed Lab exports a rendered eight-bar stereo PCM WAV', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/seed-lab.html');
  const exportButton = page.getByRole('button', { name: 'RENDER 8-BAR WAV' });
  await expect(exportButton).toBeEnabled();
  const downloadPromise = page.waitForEvent('download');
  await exportButton.click();
  const download = await downloadPromise;

  expect(download.suggestedFilename()).toMatch(/-8bar\.wav$/);
  const filePath = await download.path();
  expect(filePath).not.toBeNull();
  const bytes = await readFile(filePath!);
  expect(bytes.subarray(0, 4).toString('ascii')).toBe('RIFF');
  expect(bytes.subarray(8, 12).toString('ascii')).toBe('WAVE');
  expect(bytes.readUInt16LE(22)).toBe(2);
  expect(bytes.readUInt32LE(24)).toBe(48_000);
  expect(bytes.readUInt16LE(34)).toBe(16);
  expect(bytes.length).toBeGreaterThan(44);

  let peak = 0;
  for (let offset = 44; offset + 1 < bytes.length; offset += 2) {
    peak = Math.max(peak, Math.abs(bytes.readInt16LE(offset)));
  }
  expect(peak).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
