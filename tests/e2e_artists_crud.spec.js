const { test, expect } = require('@playwright/test');
const { baseURL, getAdminCredentials } = require('./test-env');

test.describe('Art Heals — The Masters (Artists) CRUD E2E Test', () => {
  test('Add new artist, verify on public page, update artist via modal, verify update, and delete cleanly', async ({ page }) => {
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

    // 2. Open "The Masters" tab
    await clickSidebarTab('The Masters');
    await expect(page.getByRole('heading', { name: /The Resident Masters/i })).toBeVisible({ timeout: 10000 });

    // 3. CREATE: Fill "Add Resident Artist" form
    const testArtistName = 'Master Kenji E2E';
    const testSpecialty = 'Japanese Irezumi & Calligraphy';
    const testInstagram = '@kenji_irezumi';
    const testBio = 'Kenji specializes in traditional Japanese bodysuit composition and fluid calligraphy.';

    await page.locator('input[placeholder*="Master Valentina"]').fill(testArtistName);
    await page.locator('input[placeholder*="High-Contrast Blackwork"]').fill(testSpecialty);
    await page.locator('input[placeholder*="@valentina_ink"]').fill(testInstagram);
    await page.locator('textarea[placeholder*="artist statement"]').fill(testBio);

    // Submit form
    const addBtn = page.locator('button:has-text("Add Resident Artist")');
    await expect(addBtn).toBeEnabled();
    await addBtn.click();

    // Verify confirmation toast
    await expect(page.locator('text=Artist added successfully to Supabase!')).toBeVisible({ timeout: 10000 });

    // Verify card appears in admin roster
    const artistCard = page.locator(`div:has(span:text-is("${testArtistName}"))`).first();
    await expect(artistCard).toBeVisible({ timeout: 10000 });
    await expect(artistCard).toContainText(testSpecialty);

    // 4. VERIFY ON PUBLIC WEBSITE
    await page.goto(`${process.env.BASE_URL || "http://localhost:3000"}/artists`);
    await expect(page.getByRole('heading', { name: testArtistName })).toBeVisible({ timeout: 10000 });
    await expect(page.locator(`text=${testSpecialty}`)).toBeVisible({ timeout: 10000 });

    // 5. UPDATE: Edit artist details via modal in Admin
    await page.goto(`${process.env.BASE_URL || "http://localhost:3000"}/admin`);
    await clickSidebarTab('The Masters');

    const cardToEdit = page.locator(`div.group:has(span:text-is("${testArtistName}"))`).first();
    await expect(cardToEdit).toBeVisible({ timeout: 10000 });

    // Click edit button inside the card
    const editBtn = cardToEdit.locator('button[title="Edit Artist"]');
    await editBtn.click();

    // Modal should be open
    await expect(page.locator('text=Edit Master Artist')).toBeVisible({ timeout: 10000 });

    const updatedSpecialty = 'Neo-Japanese & Dragon Shading';
    const updatedBio = 'Updated bio with sacred geometry fusion.';

    // In modal, find specialty and bio inputs
    const modalSpecialtyInput = page.locator('[data-testid="edit-artist-specialty"]');
    await modalSpecialtyInput.fill(updatedSpecialty);

    const modalBioInput = page.locator('[data-testid="edit-artist-bio"]');
    await modalBioInput.fill(updatedBio);

    // Click save in modal
    const updateSaveBtn = page.locator('button:has-text("Save Changes")').first();
    await updateSaveBtn.click();

    // Verify confirmation toast
    await expect(page.locator('text=Artist updated successfully in Supabase!')).toBeVisible({ timeout: 10000 });

    // Verify card in admin displays updated specialty
    await expect(cardToEdit).toContainText(updatedSpecialty);

    // 6. VERIFY UPDATE ON PUBLIC WEBSITE
    await page.goto(`${process.env.BASE_URL || "http://localhost:3000"}/artists`);
    await expect(page.getByRole('heading', { name: testArtistName })).toBeVisible({ timeout: 10000 });
    await expect(page.locator(`text=${updatedSpecialty}`)).toBeVisible({ timeout: 10000 });

    // 7. DELETE: Cleanly remove the test artist
    await page.goto(`${process.env.BASE_URL || "http://localhost:3000"}/admin`);
    await clickSidebarTab('The Masters');

    const cardToDelete = page.locator(`div.group:has(span:text-is("${testArtistName}"))`).first();
    await expect(cardToDelete).toBeVisible({ timeout: 10000 });

    // Click delete button inside the card
    const deleteBtn = cardToDelete.locator('button[title="Delete Artist"]');
    await deleteBtn.click();

    // Confirm in deletion modal
    await expect(page.locator('text=Remove Artist')).toBeVisible({ timeout: 10000 });
    const confirmDeleteBtn = page.locator('button:has-text("Delete Permanently"), button:has-text("Delete")').first();
    await confirmDeleteBtn.click();

    // Verify confirmation toast
    await expect(page.locator('text=Artist removed from Supabase!')).toBeVisible({ timeout: 10000 });

    // Verify artist is gone from admin roster
    await expect(page.locator(`span:text-is("${testArtistName}")`)).not.toBeVisible();

    // 8. VERIFY REMOVAL FROM PUBLIC WEBSITE
    await page.goto(`${process.env.BASE_URL || "http://localhost:3000"}/artists`);
    await expect(page.getByRole('heading', { name: testArtistName })).not.toBeVisible();
    console.log('Successfully completed full CRUD cycle for The Masters (Artists)!');
  });
});
