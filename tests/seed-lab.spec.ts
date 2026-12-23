import { expect, test } from '@playwright/test';

test('Seed Lab plays, pauses, resumes and automatically ends a real eight-bar preview', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/seed-lab.html');
  await expect(page.getByRole('heading', { name: 'Eight-bar groove preview' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'PLAY 8 BARS' })).toBeEnabled();

  await page.getByRole('button', { name: 'PLAY 8 BARS' }).click();
  await expect(page.getByText('PLAYING', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'PAUSE' }).click();
  await expect(page.getByText('PAUSED', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'RESUME' }).click();
  await expect(page.getByText('PREVIEW COMPLETE', { exact: true })).toBeVisible({ timeout: 25_000 });
  await expect(page.getByRole('progressbar', { name: 'Eight-bar preview progress' })).toHaveAttribute('aria-valuenow', '100');
  expect(errors).toEqual([]);
});
