const { test, expect } = require('@playwright/test');
const { baseURL, getAdminCredentials } = require('./test-env');

test.describe('Art Heals — Staff Management CRUD E2E Test', () => {
  test('Onboard new staff member, verify in roster, update role & designation, test filtering, and cleanly delete', async ({ page }) => {
    test.setTimeout(60000);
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

    const testStaffName = 'E2E Test Master';
    const testStaffEmail = `e2e.staff.${Date.now()}@example.com`;
    const testStaffPhone = '+977 9800008888';
    const initialDesignation = 'Guest Resident Tattooist';
    const updatedDesignation = 'Promoted Atelier Director';

    // ─── 1. Navigate to Admin and Login ───────────────────────────
    await page.goto(`${baseURL}/admin`);

    const emailInput = page.locator('input[type="email"]');
    await expect(emailInput).toBeVisible({ timeout: 10000 });
    await emailInput.fill(admin.email);

    const passInput = page.locator('input[placeholder*="password"]');
    await expect(passInput).toBeVisible({ timeout: 10000 });
    await passInput.fill(admin.password);

    await page.locator('button:has-text("Sign In to Atelier")').click();
    await expect(page.getByRole('heading', { name: /Master Atelier/i })).toBeVisible({ timeout: 15000 });

    // ─── 2. Navigate to "Staff & Team" Tab ────────────────────────
    await clickSidebarTab('Staff & Team');
    await expect(page.getByRole('heading', { name: /Atelier Staff/i })).toBeVisible({ timeout: 10000 });

    // Verify existing staff roster is displayed
    await expect(page.locator('[data-testid^="staff-card-"]').first()).toBeVisible({ timeout: 10000 });

    // ─── 3. CREATE: Open Onboard Modal & Add Staff Member ─────────
    const onboardBtn = page.locator('[data-testid="open-add-staff-modal"]');
    await expect(onboardBtn).toBeVisible({ timeout: 10000 });
    await onboardBtn.click();

    await expect(page.locator('[data-testid="add-staff-modal"]')).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('heading', { name: /Onboard Atelier Staff/i })).toBeVisible({ timeout: 10000 });

    // Select Artist Role
    await page.locator('[data-testid="role-select-artist"]').click();

    // Fill details
    await page.locator('[data-testid="input-staff-name"]').fill(testStaffName);
    await page.locator('[data-testid="input-staff-email"]').fill(testStaffEmail);
    await page.locator('[data-testid="input-staff-phone"]').fill(testStaffPhone);
    await page.locator('[data-testid="input-staff-designation"]').fill(initialDesignation);
    await page.locator('[data-testid="select-staff-status"]').selectOption('active');

    // Submit
    const submitAddBtn = page.locator('[data-testid="submit-add-staff"]');
    await expect(submitAddBtn).toBeEnabled();
    await submitAddBtn.click();

    // Verify toast
    await expect(page.locator(`text=Staff member "${testStaffName}" onboarded successfully!`)).toBeVisible({ timeout: 10000 });

    // ─── 4. VERIFY: Roster Card ──────────────────────────────────
    const staffCard = page.locator(`[data-staff-name="${testStaffName}"]`);
    await expect(staffCard).toBeVisible({ timeout: 10000 });
    await expect(staffCard.locator(`text=${initialDesignation}`)).toBeVisible();
    await expect(staffCard.locator('text=🎨 Tattoo Master')).toBeVisible();

    // ─── 5. UPDATE: Edit Staff Member (Promote to Admin) ──────────
    const editBtn = staffCard.locator('[data-testid^="edit-staff-btn-"]');
    await editBtn.click();

    await expect(page.locator('[data-testid="edit-staff-modal"]')).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('heading', { name: /Edit Staff Member/i })).toBeVisible({ timeout: 10000 });

    // Switch Role to Admin
    await page.locator('[data-testid="edit-role-select-admin"]').click();
    // Update Designation
    await page.locator('[data-testid="edit-input-staff-designation"]').fill(updatedDesignation);

    // Save
    const submitEditBtn = page.locator('[data-testid="submit-edit-staff"]');
    await expect(submitEditBtn).toBeEnabled();
    await submitEditBtn.click();

    // Verify update toast
    await expect(page.locator(`text=Staff member "${testStaffName}" updated successfully!`)).toBeVisible({ timeout: 10000 });

    // Verify card reflected new role and designation
    await expect(staffCard.locator(`text=${updatedDesignation}`)).toBeVisible();
    await expect(staffCard.locator('text=🛡️ Atelier Admin')).toBeVisible();

    // ─── 6. FILTER: Test Role Filter Tabs ─────────────────────────
    // Click "Admins & Directors" filter
    await page.locator('[data-testid="staff-filter-admin"]').click();
    await expect(staffCard).toBeVisible();

    // Click "Tattoo Masters" filter - promoted admin should not be visible here
    await page.locator('[data-testid="staff-filter-artist"]').click();
    await expect(staffCard).not.toBeVisible();

    // Reset to "All Staff"
    await page.locator('[data-testid="staff-filter-all"]').click();
    await expect(staffCard).toBeVisible();

    // ─── 7. ARCHIVE: Move to Archives ────────────────────────────
    const archiveBtn = staffCard.locator('[data-testid^="archive-staff-btn-"]');
    await expect(archiveBtn).toBeVisible({ timeout: 10000 });
    await archiveBtn.click();

    // Confirm in ConfirmationModal (Archive variant)
    await expect(page.getByRole('heading', { name: /Archive Staff Member/i })).toBeVisible({ timeout: 10000 });
    await page.locator('[data-testid="confirm-modal-action"]').click();

    // Verify archive toast
    await expect(page.locator(`text=Staff member "${testStaffName}" moved to archive`)).toBeVisible({ timeout: 10000 });

    // Verify staff member is removed from active roster
    await expect(page.locator(`[data-staff-name="${testStaffName}"]`)).not.toBeVisible();

    // ─── 8. VERIFY: Archived View ─────────────────────────────────
    const archivedViewBtn = page.locator('[data-testid="staff-view-archived"]');
    await expect(archivedViewBtn).toBeVisible({ timeout: 10000 });
    await archivedViewBtn.click();

    // Verify notice banner and archived card
    await expect(page.locator('text=Archived Atelier Team Directory')).toBeVisible({ timeout: 10000 });
    const archivedCard = page.locator(`[data-staff-name="${testStaffName}"]`);
    await expect(archivedCard).toBeVisible({ timeout: 10000 });
    await expect(archivedCard.getByText('Archived', { exact: true })).toBeVisible();

    // ─── 9. RESTORE: Return to Active Roster ──────────────────────
    const restoreBtn = archivedCard.locator('[data-testid^="restore-staff-btn-"]');
    await expect(restoreBtn).toBeVisible({ timeout: 10000 });
    await restoreBtn.click();

    // Confirm Restore in ConfirmationModal
    await expect(page.getByRole('heading', { name: /Restore Staff Member/i })).toBeVisible({ timeout: 10000 });
    await page.locator('[data-testid="confirm-modal-action"]').click();

    // Verify restore toast
    await expect(page.locator(`text=Staff member "${testStaffName}" restored to active roster`)).toBeVisible({ timeout: 10000 });

    // Switch back to Active Team view
    await page.locator('[data-testid="staff-view-active"]').click();
    await expect(page.locator(`[data-staff-name="${testStaffName}"]`)).toBeVisible({ timeout: 10000 });

    // ─── 10. DELETE: Permanent Clean Removal ──────────────────────
    const restoredCard = page.locator(`[data-staff-name="${testStaffName}"]`);
    const deleteBtn = restoredCard.locator('[data-testid^="delete-staff-btn-"]');
    await deleteBtn.click();

    // Confirm in ConfirmationModal (Danger variant)
    await expect(page.getByRole('heading', { name: /Permanently Delete Staff Member/i })).toBeVisible({ timeout: 10000 });
    const confirmActionBtn = page.locator('[data-testid="confirm-modal-action"]');
    await expect(confirmActionBtn).toBeVisible();
    await confirmActionBtn.click();

    // Verify deletion toast
    await expect(page.locator('text=Staff member permanently removed from atelier roster')).toBeVisible({ timeout: 10000 });

    // Verify clean deletion from roster
    await expect(page.locator(`[data-staff-name="${testStaffName}"]`)).not.toBeVisible();

    console.log('Successfully completed full CRUD + Archive/Restore cycle for Staff Management!');
  });
});
