const { test, expect } = require('@playwright/test');
const { baseURL, getAdminCredentials } = require('./test-env');

test.describe('Art Heals — Healing Projects CRUD E2E Test', () => {
  test('Publish new healing project story, verify on public page, update story via modal, verify update, and cleanly delete', async ({ page }) => {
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

    // 2. Open "Healing Projects" tab
    await clickSidebarTab('Healing Projects');
    await expect(page.getByRole('heading', { name: /Healing Projects/i })).toBeVisible({ timeout: 10000 });

    // 3. CREATE: Fill "Publish Story" form
    const initialTitle = 'E2E Story: Art as Sacred Metamorphosis';
    const initialSubtitle = 'September 17 • 6 minutes • Sacred Transformation';
    const initialExcerpt = 'A visual narrative exploring skin-level healing through geometric and intentional line work.';

    await page.locator('input[placeholder*="Sacred Geometry & Anatomical Alignment"]').fill(initialTitle);
    await page.locator('input[placeholder*="February 04 • 5 minutes"]').fill(initialSubtitle);
    await page.locator('textarea[placeholder*="Exploring how geometric precision"]').fill(initialExcerpt);

    // Submit form
    const publishBtn = page.locator('button:has-text("Publish Story")');
    await expect(publishBtn).toBeEnabled();
    await publishBtn.click();

    // Verify confirmation toast
    await expect(page.locator('text=Healing project published to Supabase!')).toBeVisible({ timeout: 10000 });

    // Verify card appears in admin roster
    const projectCard = page.locator(`div.group:has-text("${initialTitle}")`).first();
    await expect(projectCard).toBeVisible({ timeout: 10000 });

    // 4. VERIFY ON PUBLIC WEBSITE
    await page.goto(`${process.env.BASE_URL || "http://localhost:3000"}/healing-projects`);
    await expect(page.locator(`text=${initialTitle}`)).toBeVisible({ timeout: 10000 });
    await expect(page.locator(`text=${initialSubtitle}`)).toBeVisible({ timeout: 10000 });

    // 5. UPDATE: Edit healing project in Admin
    await page.goto(`${process.env.BASE_URL || "http://localhost:3000"}/admin`);
    await clickSidebarTab('Healing Projects');

    const cardToEdit = page.locator(`div.group:has-text("${initialTitle}")`).first();
    await expect(cardToEdit).toBeVisible({ timeout: 10000 });

    // Click edit button inside the card
    const editBtn = cardToEdit.locator('button[title="Edit Story"]');
    await editBtn.click();

    // Modal should be open
    await expect(page.getByRole('heading', { name: /Edit Healing Project Story/i })).toBeVisible({ timeout: 10000 });

    const updatedTitle = 'E2E Story: Transformed Body & Mind';

    // Update title input inside the modal
    const modalTitleInput = page.locator('.fixed input[placeholder*="Sacred Geometry & Anatomical Alignment"]');
    await modalTitleInput.fill(updatedTitle);

    // Save changes
    const updateSaveBtn = page.locator('.fixed button:has-text("Save Changes")');
    await updateSaveBtn.click();

    // Verify confirmation toast
    await expect(page.locator('text=Healing project updated!')).toBeVisible({ timeout: 10000 });

    // Verify card in admin reflects updated title
    await expect(page.locator(`div.group:has-text("${updatedTitle}")`).first()).toBeVisible({ timeout: 10000 });

    // 6. VERIFY UPDATE ON PUBLIC WEBSITE
    await page.goto(`${process.env.BASE_URL || "http://localhost:3000"}/healing-projects`);
    await expect(page.locator(`text=${updatedTitle}`)).toBeVisible({ timeout: 10000 });

    // 7. DELETE: Cleanly remove the test story
    await page.goto(`${process.env.BASE_URL || "http://localhost:3000"}/admin`);
    await clickSidebarTab('Healing Projects');

    const cardToDelete = page.locator(`div.group:has-text("${updatedTitle}")`).first();
    await expect(cardToDelete).toBeVisible({ timeout: 10000 });

    // Click delete button inside the card
    const deleteBtn = cardToDelete.locator('button[title="Delete Story"]');
    await deleteBtn.click();

    // Confirm in deletion modal
    await expect(page.locator('text=Delete Healing Project')).toBeVisible({ timeout: 10000 });
    const confirmDeleteBtn = page.locator('button:has-text("Delete Permanently"), button:has-text("Delete")').first();
    await confirmDeleteBtn.click();

    // Verify confirmation toast
    await expect(page.locator('text=Healing project deleted!')).toBeVisible({ timeout: 10000 });

    // Verify card is gone from admin
    await expect(page.locator(`div.group:has-text("${updatedTitle}")`)).not.toBeVisible();

    // 8. VERIFY REMOVAL FROM PUBLIC WEBSITE
    await page.goto(`${process.env.BASE_URL || "http://localhost:3000"}/healing-projects`);
    await expect(page.locator(`text=${updatedTitle}`)).not.toBeVisible();

    console.log('Successfully completed full CRUD cycle for Healing Projects!');
  });
});
