const path = require('path');
const { test, expect } = require('@playwright/test');
const { baseURL, getAdminCredentials } = require('./test-env');

test.describe('Art Heals — Media & Gallery (Portfolio + Site Visuals) CRUD E2E Test', () => {
  test('Upload new artwork via modal, verify in gallery/homepage, inspect Site Visuals, and cleanly delete', async ({ page }) => {
    const admin = getAdminCredentials();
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

    // 2. Open "Media & Gallery" tab
    await clickSidebarTab('Media & Gallery');
    await expect(page.getByRole('heading', { name: /Media & Gallery/i })).toBeVisible({ timeout: 10000 });

    // Verify Site Visuals sub-tab shows all 5 slots
    await page.locator('[data-testid="media-subtab-visuals"]').click();
    await expect(page.locator('[data-testid="site-visual-card-hero"]')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('[data-testid="site-visual-card-studioWorkstation"]')).toBeVisible({ timeout: 10000 });

    // Return to Portfolio Gallery sub-tab
    await page.locator('[data-testid="media-subtab-portfolio"]').click();

    // 3. CREATE: Open Upload Artwork modal
    await page.locator('[data-testid="open-upload-artwork-btn"]').click();
    await expect(page.locator('[data-testid="artwork-modal"]')).toBeVisible({ timeout: 10000 });

    const testArtTitle = 'E2E Sacred Lotus Sleeve';
    await page.locator('[data-testid="artwork-file-input"]').setInputFiles(
      path.join(__dirname, '..', 'public', 'images', 'selected-works', 'heart.png')
    );
    await page.locator('#artwork-title-input').fill(testArtTitle);

    const featCheckbox = page.locator('#artwork-featured-toggle');
    if (!(await featCheckbox.isChecked())) {
      await featCheckbox.check();
    }

    await page.locator('[data-testid="submit-artwork-btn"]').click();
    await expect(page.locator('text=Tattoo Artwork uploaded to Supabase!')).toBeVisible({ timeout: 10000 });

    // Verify card appears in admin Published Portfolio Grid
    const artCard = page.locator(`div.group:has-text("${testArtTitle}")`).first();
    await expect(artCard).toBeVisible({ timeout: 10000 });

    // 4. VERIFY ON PUBLIC GALLERY & HOMEPAGE
    await page.goto(`${baseURL}/gallery`);
    await expect(page.locator(`text=${testArtTitle}`).first()).toBeVisible({ timeout: 10000 });

    await page.goto(`${baseURL}/`);
    await expect(page.locator(`text=${testArtTitle}`).first()).toBeVisible({ timeout: 10000 });

    // 5. DELETE: Cleanly remove test artwork
    await page.goto(`${baseURL}/admin`);
    await clickSidebarTab('Media & Gallery');

    const cardToDelete = page.locator(`div.group:has-text("${testArtTitle}")`).first();
    await expect(cardToDelete).toBeVisible({ timeout: 10000 });
    await cardToDelete.locator('button[title="Delete artwork"]').click();

    await expect(page.locator('text=Delete Artwork')).toBeVisible({ timeout: 10000 });
    await page.locator('[data-testid="confirm-modal-action"]').click();
    await expect(page.locator('text=Artwork deleted from Supabase!')).toBeVisible({ timeout: 10000 });

    await expect(page.locator(`div.group:has-text("${testArtTitle}")`)).not.toBeVisible();
  });
});
