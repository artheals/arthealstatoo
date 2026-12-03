const { test, expect } = require('@playwright/test');
const { baseURL, getAdminCredentials } = require('./test-env');

test.describe('Art Heals — Tattoo Portfolio (Artwork) CRUD E2E Test', () => {
  test('Add new artwork, verify in public gallery and homepage, then cleanly delete', async ({ page }) => {
    const admin = getAdminCredentials();
    // Helper to click sidebar tab on desktop
    const clickSidebarTab = async (name) => {
      await page.locator('aside').hover();
      const tabBtn = page.locator(`aside button[title*="${name}"], aside button:has-text("${name}")`).first();
      await tabBtn.click();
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

    // 2. Open "Tattoo Portfolio" tab
    await clickSidebarTab('Tattoo Portfolio');
    await expect(page.getByRole('heading', { name: /Upload New Tattoo Artwork/i })).toBeVisible({ timeout: 10000 });

    // 3. CREATE: Fill "Upload New Tattoo Artwork" form
    const testArtTitle = 'E2E Sacred Lotus Sleeve';

    await page.locator('input[placeholder*="Dragon Realism Sleeve"]').fill(testArtTitle);

    // Check "Feature on Homepage?" checkbox
    const featCheckbox = page.locator('input#feat');
    if (!(await featCheckbox.isChecked())) {
      await page.locator('label[for="feat"]').click();
    }

    // Submit form
    const uploadBtn = page.locator('button:has-text("Upload Tattoo Photo")');
    await expect(uploadBtn).toBeEnabled();
    await uploadBtn.click();

    // Verify confirmation toast
    await expect(page.locator('text=Tattoo Artwork uploaded to Supabase!')).toBeVisible({ timeout: 10000 });

    // Verify card appears in admin Published Portfolio Grid
    const artCard = page.locator(`div.group:has-text("${testArtTitle}")`).first();
    await expect(artCard).toBeVisible({ timeout: 10000 });

    // 4. VERIFY ON PUBLIC GALLERY
    await page.goto(`${process.env.BASE_URL || "http://localhost:3000"}/gallery`);
    await expect(page.locator(`text=${testArtTitle}`).first()).toBeVisible({ timeout: 10000 });

    // 5. VERIFY ON HOMEPAGE (FEATURED WORKS)
    await page.goto(`${process.env.BASE_URL || "http://localhost:3000"}/`);
    await expect(page.locator(`text=${testArtTitle}`).first()).toBeVisible({ timeout: 10000 });

    // 6. DELETE: Cleanly remove the test artwork from Admin
    await page.goto(`${process.env.BASE_URL || "http://localhost:3000"}/admin`);
    await clickSidebarTab('Tattoo Portfolio');

    const cardToDelete = page.locator(`div.group:has-text("${testArtTitle}")`).first();
    await expect(cardToDelete).toBeVisible({ timeout: 10000 });

    // Click delete button inside the card
    const deleteBtn = cardToDelete.locator('button[title="Delete artwork"]');
    await deleteBtn.click();

    // Confirm in deletion modal
    await expect(page.locator('text=Delete Artwork')).toBeVisible({ timeout: 10000 });
    const confirmDeleteBtn = page.locator('button:has-text("Delete Permanently"), button:has-text("Delete")').first();
    await confirmDeleteBtn.click();

    // Verify confirmation toast
    await expect(page.locator('text=Artwork deleted from Supabase!')).toBeVisible({ timeout: 10000 });

    // Verify card is gone from admin
    await expect(page.locator(`div.group:has-text("${testArtTitle}")`)).not.toBeVisible();

    // 7. VERIFY REMOVAL FROM PUBLIC GALLERY
    await page.goto(`${process.env.BASE_URL || "http://localhost:3000"}/gallery`);
    await expect(page.locator(`text=${testArtTitle}`)).not.toBeVisible();

    // 8. VERIFY REMOVAL FROM HOMEPAGE
    await page.goto(`${process.env.BASE_URL || "http://localhost:3000"}/`);
    await expect(page.locator(`text=${testArtTitle}`)).not.toBeVisible();

    console.log('Successfully completed full CRUD cycle for Tattoo Portfolio (Artwork)!');
  });
});
