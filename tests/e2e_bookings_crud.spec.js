const { test, expect } = require('@playwright/test');
const { baseURL, getAdminCredentials } = require('./test-env');

test.describe('Art Heals — Bookings Engine CRUD E2E Test', () => {
  test('Create manual front-desk booking, verify in roster, test archive, test restore, and cleanly delete', async ({ page }) => {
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

    // Helper: locate the single booking card by client name attribute
    const getBookingCard = () =>
      page.locator(`[data-booking-client="${clientName}"]`);

    // Helper: click the confirm button inside the ConfirmationModal
    const clickModalConfirm = async () => {
      const btn = page.locator('[data-testid="confirm-modal-action"]');
      await expect(btn).toBeVisible({ timeout: 10000 });
      await btn.click();
    };

    const clientName = 'E2E Walkin Champion';
    const clientPhone = '+977 9800001111';
    const clientEmail = 'champion@artheals-test.com';

    // ─── 1. Navigate to Admin and Login ───────────────────────────
    await page.goto(`${baseURL}/admin`);

    const emailInput = page.locator('input[type="email"]');
    await expect(emailInput).toBeVisible({ timeout: 10000 });
    await emailInput.fill(admin.email);

    const passInput = page.locator('input[placeholder*="password"]');
    await expect(passInput).toBeVisible({ timeout: 10000 });
    await passInput.fill(admin.password);

    await page.locator('button:has-text("Sign In to Studio")').click();
    await expect(page.getByRole('heading', { name: /Studio Admin/i })).toBeVisible({ timeout: 15000 });

    // ─── 2. CREATE: Open Manual Entry Modal ───────────────────────
    const manualEntryBtn = page.locator('[data-testid="header-manual-booking-btn"], button:has-text("Manual Entry")').first();
    await expect(manualEntryBtn).toBeVisible({ timeout: 10000 });
    await manualEntryBtn.click();

    await expect(page.getByRole('heading', { name: /Manual Booking Entry/i })).toBeVisible({ timeout: 10000 });

    await page.locator('input[placeholder*="Liam Walker"]').fill(clientName);
    await page.locator('input[placeholder*="+977 9800000000"]').fill(clientPhone);
    await page.locator('input[placeholder*="client@example.com"]').fill(clientEmail);

    // Click Confirm & Block Slot
    const confirmSlotBtn = page.locator('button:has-text("Confirm & Block Slot")');
    await expect(confirmSlotBtn).toBeEnabled();
    await confirmSlotBtn.click();

    // Verify confirmation toast
    await expect(page.locator(`text=Reservation confirmed for ${clientName}`)).toBeVisible({ timeout: 10000 });

    // ─── 3. Open "Bookings Engine" tab ────────────────────────────
    await clickSidebarTab('Bookings Engine');
    await expect(page.getByRole('heading', { name: /Studio Bookings/i })).toBeVisible({ timeout: 10000 });
    await page.locator('[data-testid="booking-view-list"]').click();

    // Verify booking card appears in active schedule
    const card = getBookingCard();
    await expect(card).toBeVisible({ timeout: 10000 });

    // ─── 4. ARCHIVE BOOKING ──────────────────────────────────────
    // Click the archive button scoped to this specific card
    const archiveBtn = card.locator('button[title*="Archive booking"]');
    await archiveBtn.click();

    // Confirm Archive in confirmation modal
    await expect(page.getByRole('heading', { name: 'Archive Booking' })).toBeVisible({ timeout: 10000 });
    await clickModalConfirm();

    // Verify confirmation toast
    await expect(page.locator('text=Booking moved to archives')).toBeVisible({ timeout: 10000 });

    // Switch to "Archived" filter tab
    const archivedFilterBtn = page.locator('[data-testid="booking-filter-archived"], button:has-text("Archived")').first();
    await archivedFilterBtn.click();

    // ─── 5. RESTORE BOOKING ──────────────────────────────────────
    const archivedCard = getBookingCard();
    await expect(archivedCard).toBeVisible({ timeout: 10000 });

    // Click Restore (scoped within the archived card)
    const restoreBtn = archivedCard.locator('button:has-text("Restore (Redo)")');
    await restoreBtn.click();

    // Confirm Restore in modal
    await expect(page.getByRole('heading', { name: /Restore Booking/i })).toBeVisible({ timeout: 10000 });
    await clickModalConfirm();

    // Verify confirmation toast
    await expect(page.locator('text=Booking restored to active schedule')).toBeVisible({ timeout: 10000 });

    // Switch back to "All Active" filter
    await page.locator('button:has-text("All Active")').first().click();

    // ─── 6. DELETE BOOKING PERMANENTLY ───────────────────────────
    const activeCard = getBookingCard();
    await expect(activeCard).toBeVisible({ timeout: 10000 });

    // Click delete button scoped to this card
    const deleteBtn = activeCard.locator('button[title*="Permanently delete"]');
    await deleteBtn.click();

    // Confirm Deletion in modal
    await expect(page.getByRole('heading', { name: /Permanently Delete Booking/i })).toBeVisible({ timeout: 10000 });
    await clickModalConfirm();

    // Verify confirmation toast
    await expect(page.locator('text=Booking permanently deleted')).toBeVisible({ timeout: 10000 });

    // Verify booking is completely gone
    await expect(getBookingCard()).not.toBeVisible();

    console.log('Successfully completed full CRUD cycle for Bookings Engine!');
  });
});
