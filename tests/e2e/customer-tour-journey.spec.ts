import { test, expect, type Page } from '@playwright/test';

async function openSpotlightTourFromGuide(page: Page) {
  const spotlightLink = page.locator(
    'button:has-text("Point at each item on screen instead"), button:has-text("स्क्रीन पर हर चीज़ दिखाएं")'
  );
  if (await spotlightLink.isVisible().catch(() => false)) {
    await spotlightLink.click();
    await page.waitForTimeout(250);
  }
}

test.describe('Customer Guided Tour Full Journey Verification', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.clear();
    });
  });

  test('Desktop (1280x800): Quick Guide opens cleanly and launches Step 0 spotlight tour', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/wizard');

    const dialog = page.locator('div[role="dialog"]');
    await expect(dialog).toBeVisible({ timeout: 15000 });

    // Either the 3-slide Quick Guide opens first (default) or spotlight tour directly
    const spotlightLink = page.locator(
      'button:has-text("Point at each item on screen instead"), button:has-text("स्क्रीन पर हर चीज़ दिखाएं")'
    );
    if (await spotlightLink.isVisible().catch(() => false)) {
      await expect(dialog.locator('button:has-text("Next"), button:has-text("आगे")')).toBeVisible();
      await openSpotlightTourFromGuide(page);
    }

    await expect(page.locator('text=Step 1 of 2')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('[data-tour="setup-choice"]')).toBeVisible();

    const nextBtn = page
      .locator('div[role="dialog"]')
      .locator('button:has-text("Next"), button:has-text("कस्टम बिल्ड"), button:has-text("आगे")');
    await nextBtn.click();

    await expect(page.locator('text=Step 2 of 2')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('[data-tour="setup-custom-choice"]')).toBeVisible();
  });

  test('Mobile (390x844 - iPhone): Quick Guide & Step 0 spotlight tour stay responsive', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/wizard');

    const dialog = page.locator('div[role="dialog"]');
    await expect(dialog).toBeVisible({ timeout: 15000 });
    await openSpotlightTourFromGuide(page);

    await expect(page.locator('text=Step 1 of 2')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('[data-tour="setup-choice"]')).toBeVisible();

    const nextBtn = page
      .locator('div[role="dialog"]')
      .locator('button:has-text("Next"), button:has-text("कस्टम बिल्ड"), button:has-text("आगे")');
    await nextBtn.click();

    await expect(page.locator('text=Step 2 of 2')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('[data-tour="setup-custom-choice"]')).toBeVisible();
  });

  test('Full Journey: Quick Guide + on-demand spotlight tour advance across wizard steps', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/wizard');

    const dialog = page.locator('div[role="dialog"]');
    await expect(dialog).toBeVisible({ timeout: 15000 });
    await openSpotlightTourFromGuide(page);

    // Step 0: Advance through both choices
    await expect(page.locator('text=Step 1 of 2')).toBeVisible({ timeout: 10000 });
    await page
      .locator('div[role="dialog"]')
      .locator('button:has-text("Next"), button:has-text("कस्टम बिल्ड"), button:has-text("आगे")')
      .click();
    await expect(page.locator('text=Step 2 of 2')).toBeVisible({ timeout: 10000 });
    await page
      .locator('div[role="dialog"]')
      .locator('button:has-text("Got It"), button:has-text("हो गया")')
      .click();

    // Proceed to Step 1 (Wiring Architecture)
    await page.locator('[data-tour="setup-choice"]').click();
    await expect(page.locator('[data-tour="installation-type"]').first()).toBeVisible({ timeout: 10000 });

    // Launch Step 1 guide on demand if not auto-shown
    if (!(await page.locator('div[role="dialog"]').isVisible().catch(() => false))) {
      await page.locator('button:has-text("Guide"), button:has-text("गाइड")').first().click();
      await expect(page.locator('div[role="dialog"]')).toBeVisible({ timeout: 10000 });
      await openSpotlightTourFromGuide(page);
    }
    await expect(page.locator('div[role="dialog"]')).toBeVisible({ timeout: 10000 });

    // Dismiss Step 1 tour and pick Wired
    const skipOrClose = page
      .locator('div[role="dialog"]')
      .locator('button:has-text("Skip"), button:has-text("छोड़ें"), button:has-text("Got It"), button:has-text("हो गया")')
      .first();
    await skipOrClose.click();
    await page.locator('[data-tour="installation-type"]').first().click();

    // Step 2: Cameras
    await expect(page.locator('[data-tour="outdoor-cameras"]').first()).toBeVisible({ timeout: 10000 });
    if (!(await page.locator('div[role="dialog"]').isVisible().catch(() => false))) {
      await page.locator('button:has-text("Guide"), button:has-text("गाइड")').first().click();
      await expect(page.locator('div[role="dialog"]')).toBeVisible({ timeout: 10000 });
      await openSpotlightTourFromGuide(page);
    }
    await expect(page.locator('div[role="dialog"]')).toBeVisible({ timeout: 10000 });
  });
});
