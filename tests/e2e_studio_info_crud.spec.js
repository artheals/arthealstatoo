const { test, expect } = require('@playwright/test');
const { baseURL, getAdminCredentials } = require('./test-env');

test.describe('Art Heals — Studio Information CRUD E2E Test', () => {
  test('Update studio information, verify live changes, and cleanly restore to original', async ({ page }) => {
    const admin = getAdminCredentials();
    // Helper to open an admin section via Card Hub or Switch Section menu
    const clickSidebarTab = async (name) => {
      const hubCard = page.locator(`button[data-testid^="hub-card-"]:has-text("${name}")`).first();
      if (await hubCard.isVisible()) {
        await hubCard.click();
        return;
      }
      const switcherBtn = page.locator('[data-testid="section-switcher-btn"]');
      if (await switcherBtn.isVisible()) {
        await switcherBtn.click();
        await page.locator(`[data-testid^="switcher-item-"]:has-text("${name}")`).first().click();
        return;
      }
      await page.locator('[data-testid="back-to-hub-btn"]').click();
      await page.locator(`button[data-testid^="hub-card-"]:has-text("${name}")`).first().click();
    };

    // 1. Navigate to Admin and Login
    await page.goto(`${baseURL}/admin`);

    const emailInput = page.locator('input[type="email"]');
    await expect(emailInput).toBeVisible({ timeout: 10000 });
    await emailInput.fill(admin.email);

    const passInput = page.locator('input[placeholder*="password"]');
    await expect(passInput).toBeVisible({ timeout: 10000 });
    await passInput.fill(admin.password);

    await page.locator('button:has-text("Sign In to Atelier")').click();
    await expect(page.getByRole('heading', { name: /Master Atelier/i })).toBeVisible({ timeout: 15000 });

    // 2. Open "Studio Info" tab
    await clickSidebarTab('Studio Info');
    await expect(page.getByRole('heading', { name: /Studio Information/i })).toBeVisible({ timeout: 10000 });

    // 3. Read original values so we can restore them later
    const taglineLocator = page.locator('input[value*="Tattoo Studio"]').first();
    const phoneLocator = page.locator('input[value*="+977"]').first();
    const addressLocator = page.locator('input[value*="Thamel"]').first();

    const originalTagline = await taglineLocator.inputValue();
    const originalPhone = await phoneLocator.inputValue();
    const originalAddress = await addressLocator.inputValue();

    console.log('Original Tagline:', originalTagline);
    console.log('Original Phone:', originalPhone);
    console.log('Original Address:', originalAddress);

    // 4. Update with Test Values
    const testTagline = 'Playwright Test Tagline — Sacred Geometry & Tattoo Art.';
    const testPhone = '+977 9899988877';
    const testAddress = 'Thamel Marg, Kathmandu 44600, Nepal';

    await taglineLocator.fill(testTagline);
    await phoneLocator.fill(testPhone);
    await addressLocator.fill(testAddress);

    // 5. Submit Save
    const saveButton = page.locator('button:has-text("Save Studio Info")');
    await saveButton.click();

    // 6. Verify save confirmation flash
    await expect(page.locator('text=Saved to Supabase!')).toBeVisible({ timeout: 10000 });

    // 7. Reload Admin and verify persisted in database
    await page.goto(`${process.env.BASE_URL || "http://localhost:3000"}/admin`);
    await clickSidebarTab('Studio Info');
    await expect(page.locator(`input[value="${testTagline}"]`)).toBeVisible({ timeout: 10000 });
    await expect(page.locator(`input[value="${testPhone}"]`)).toBeVisible({ timeout: 10000 });

    // 8. Verify public homepage footer reflects updated info
    await page.goto(`${process.env.BASE_URL || "http://localhost:3000"}/`);
    const footer = page.locator('footer');
    await expect(footer).toContainText(testTagline);

    // 9. CLEAN RESTORE: Update back to original values
    await page.goto(`${process.env.BASE_URL || "http://localhost:3000"}/admin`);
    await clickSidebarTab('Studio Info');

    await page.locator(`input[value="${testTagline}"]`).fill(originalTagline);
    await page.locator(`input[value="${testPhone}"]`).fill(originalPhone);
    await page.locator(`input[value="${testAddress}"]`).fill(originalAddress);

    await page.locator('button:has-text("Save Studio Info")').click();
    await expect(page.locator('text=Saved to Supabase!')).toBeVisible({ timeout: 10000 });

    // 10. Final check that original values are restored
    await page.goto(`${process.env.BASE_URL || "http://localhost:3000"}/admin`);
    await clickSidebarTab('Studio Info');
    await expect(page.locator(`input[value="${originalTagline}"]`)).toBeVisible({ timeout: 10000 });
    console.log('Successfully restored original studio info!');
  });
});
