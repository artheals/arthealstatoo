const { test, expect } = require('@playwright/test');
const { baseURL, getAdminCredentials } = require('./test-env');

test.describe('Art Heals — Aftercare Guide CRUD E2E Test', () => {
  test('Add new aftercare phase, verify on public page, update via modal, verify update, and cleanly delete', async ({ page }) => {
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

    // 2. Open "Aftercare" tab
    await clickSidebarTab('Aftercare');
    await expect(page.getByRole('heading', { name: /Add New Recovery Phase/i })).toBeVisible({ timeout: 10000 });

    // 3. CREATE: Fill "Add New Recovery Phase" form
    const initialTitle = 'Phase E2E: Sacred Ointment Protocol';
    const initialStage = 'Day 4-7 (Healing)';
    const instructions = 'Wash gently with fragrance-free cleanser.\nApply specialized balm twice daily.\nDo not pick flaking skin.';
    const warning = 'Do not soak in hot tubs or pools.';

    await page.locator('input[placeholder*="Phase 1: Initial Settlement"]').fill(initialTitle);
    await page.locator('input[placeholder*="Day 1-3"]').fill(initialStage);
    await page.locator('textarea[placeholder*="Keep original dressing"]').fill(instructions);
    await page.locator('textarea[placeholder*="delicate architectural state"]').fill(warning);

    // Submit form
    const saveBtn = page.locator('button:has-text("Save Recovery Phase")');
    await expect(saveBtn).toBeEnabled();
    await saveBtn.click();

    // Verify confirmation toast
    await expect(page.locator('text=Aftercare phase added to Supabase!')).toBeVisible({ timeout: 10000 });

    // Verify card appears in admin roster
    const aftercareCard = page.locator(`div.group:has-text("${initialTitle}")`).first();
    await expect(aftercareCard).toBeVisible({ timeout: 10000 });

    // 4. VERIFY ON PUBLIC WEBSITE
    await page.goto(`${process.env.BASE_URL || "http://localhost:3000"}/aftercare`);
    await expect(page.locator(`text=${initialTitle}`)).toBeVisible({ timeout: 10000 });
    await expect(page.locator(`text=${initialStage}`)).toBeVisible({ timeout: 10000 });

    // 5. UPDATE: Edit aftercare phase in Admin
    await page.goto(`${process.env.BASE_URL || "http://localhost:3000"}/admin`);
    await clickSidebarTab('Aftercare');

    const cardToEdit = page.locator(`div.group:has-text("${initialTitle}")`).first();
    await expect(cardToEdit).toBeVisible({ timeout: 10000 });

    // Click edit button inside the card
    const editBtn = cardToEdit.locator('button[title="Edit Aftercare Phase"]');
    await editBtn.click();

    // Modal should be open
    await expect(page.getByRole('heading', { name: /Edit Aftercare Phase/i })).toBeVisible({ timeout: 10000 });

    const updatedTitle = 'Phase E2E: Updated Sacred Protocol';

    // Update title input inside the modal
    const modalTitleInput = page.locator('.fixed input[placeholder*="Phase 1: Initial Settlement"]');
    await modalTitleInput.fill(updatedTitle);

    // Save changes
    const updateSaveBtn = page.locator('.fixed button:has-text("Save Changes")');
    await updateSaveBtn.click();

    // Verify confirmation toast
    await expect(page.locator('text=Aftercare phase updated!')).toBeVisible({ timeout: 10000 });

    // Verify card in admin reflects updated title
    await expect(page.locator(`div.group:has-text("${updatedTitle}")`).first()).toBeVisible({ timeout: 10000 });

    // 6. VERIFY UPDATE ON PUBLIC WEBSITE
    await page.goto(`${process.env.BASE_URL || "http://localhost:3000"}/aftercare`);
    await expect(page.locator(`text=${updatedTitle}`)).toBeVisible({ timeout: 10000 });

    // 7. DELETE: Cleanly remove the test aftercare phase
    await page.goto(`${process.env.BASE_URL || "http://localhost:3000"}/admin`);
    await clickSidebarTab('Aftercare');

    const cardToDelete = page.locator(`div.group:has-text("${updatedTitle}")`).first();
    await expect(cardToDelete).toBeVisible({ timeout: 10000 });

    // Click delete button inside the card
    const deleteBtn = cardToDelete.locator('button[title="Delete Phase"]');
    await deleteBtn.click();

    // Confirm in deletion modal
    await expect(page.locator('text=Delete Aftercare Phase')).toBeVisible({ timeout: 10000 });
    const confirmDeleteBtn = page.locator('button:has-text("Delete Permanently"), button:has-text("Delete")').first();
    await confirmDeleteBtn.click();

    // Verify confirmation toast
    await expect(page.locator('text=Aftercare phase deleted!')).toBeVisible({ timeout: 10000 });

    // Verify card is gone from admin
    await expect(page.locator(`div.group:has-text("${updatedTitle}")`)).not.toBeVisible();

    // 8. VERIFY REMOVAL FROM PUBLIC WEBSITE
    await page.goto(`${process.env.BASE_URL || "http://localhost:3000"}/aftercare`);
    await expect(page.locator(`text=${updatedTitle}`)).not.toBeVisible();

    console.log('Successfully completed full CRUD cycle for Aftercare Guide!');
  });
});
