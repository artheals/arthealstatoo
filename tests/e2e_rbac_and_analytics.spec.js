const { test, expect } = require('@playwright/test');
const { baseURL, getAdminCredentials, getArtistCredentials } = require('./test-env');

test.describe('Art Heals — Role-Based Access Control (RBAC) & Artist Analytics E2E', () => {
  const testClientName = `RBAC Test Client ${Date.now()}`;

  test('Unauthenticated and forged-cookie requests to admin APIs fail closed with 401', async ({ request }) => {
    const unauthBookings = await request.get(`${baseURL}/api/admin/bookings`);
    expect(unauthBookings.status()).toBe(401);

    const forgedCookieBookings = await request.get(`${baseURL}/api/admin/bookings`, {
      headers: { Cookie: 'sb-fake-auth-token=1; artheals_admin_token=forged' },
    });
    expect(forgedCookieBookings.status()).toBe(401);

    const unauthStaff = await request.get(`${baseURL}/api/admin/staff`);
    expect(unauthStaff.status()).toBe(401);

    const unauthAnalytics = await request.get(`${baseURL}/api/admin/analytics`);
    expect(unauthAnalytics.status()).toBe(401);
  });

  test('Artist Workstation isolation, auto-attribution on manual booking, API RBAC enforcement, and Admin Analytics Leaderboard', async ({ page }) => {
    test.setTimeout(90000);
    const admin = getAdminCredentials();
    const artist = getArtistCredentials();
    const artistSlug = artist.name.toLowerCase().replace(/\s+/g, '-');

    // ─── STEP 1: ARTIST LOGIN & WORKSTATION ISOLATION ─────────────
    await page.goto(`${baseURL}/admin`);

    // Log in as resident artist
    const emailInput = page.locator('input[type="email"]');
    await expect(emailInput).toBeVisible({ timeout: 10000 });
    await emailInput.fill(artist.email);

    const passInput = page.locator('input[placeholder*="password"]');
    await expect(passInput).toBeVisible({ timeout: 10000 });
    await passInput.fill(artist.password);

    await page.locator('button:has-text("Sign In to Atelier")').click();

    // Verify Artist Workstation Header
    await expect(page.locator(`text=Artist Workstation — ${artist.name}`)).toBeVisible({ timeout: 15000 });
    await expect(page.locator(`text=Resident Artist (${artist.email})`)).toBeVisible({ timeout: 10000 });

    // Verify Artist API-level RBAC enforcement (cannot access staff, analytics, or delete bookings)
    const artistStaffStatus = await page.evaluate(async () => {
      const res = await fetch('/api/admin/staff');
      return res.status;
    });
    expect(artistStaffStatus).toBe(403);

    const artistAnalyticsStatus = await page.evaluate(async () => {
      const res = await fetch('/api/admin/analytics');
      return res.status;
    });
    expect(artistAnalyticsStatus).toBe(403);

    // Verify Artist Tab Navigation isolation:
    // Hover over sidebar to expand labels
    await page.locator('aside').hover();
    await expect(page.locator('aside button[title*="Workstation"], aside button:has-text("Workstation")').first()).toBeVisible();
    await expect(page.locator('aside button[title*="My Bookings"], aside button:has-text("My Bookings")').first()).toBeVisible();
    await expect(page.locator('aside button:has-text("Studio Info"), aside button[title*="Studio Info"]')).toHaveCount(0);
    await expect(page.locator('aside button:has-text("Staff & Team"), aside button[title*="Staff & Team"]')).toHaveCount(0);
    await expect(page.locator('aside button:has-text("Healing Projects"), aside button[title*="Healing Projects"]')).toHaveCount(0);
    await expect(page.locator('aside button:has-text("Aftercare"), aside button[title*="Aftercare"]')).toHaveCount(0);

    // Verify Artist Personal Bento Stats
    await expect(page.locator('text=My Total Clients')).toBeVisible();
    await expect(page.locator('text=Confirmed Sessions')).toBeVisible();
    await expect(page.locator('text=Conversion Rate')).toBeVisible();

    // ─── STEP 2: ARTIST BOOKS DIRECT CLIENT WITH AUTO-ATTRIBUTION ────────
    const artistBookBtn = page.locator('[data-testid="artist-workstation-book-btn"]');
    await expect(artistBookBtn).toBeVisible({ timeout: 10000 });
    await artistBookBtn.click();

    // Verify Manual Booking Modal opened with auto-attribution banner
    await expect(page.getByRole('heading', { name: /Manual Booking Entry|Book Client/i })).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=Auto-Attributed to Your Artist Profile')).toBeVisible({ timeout: 10000 });
    await expect(page.locator(`text=${artist.name} (${artist.email})`)).toBeVisible();

    // Fill client reservation
    await page.locator('input[placeholder*="Liam Walker"]').fill(testClientName);
    await page.locator('input[placeholder*="+977 9800000000"]').fill('+977 9800112233');
    await page.locator('input[placeholder*="Left Inner Forearm"]').fill('Inner Bicep');
    await page.locator('textarea[placeholder*="Brief description"]').fill('Fine-line floral sacred geometry');

    // Submit booking request (artists submit as pending for studio approval)
    const submitBookingBtn = page.locator('button:has-text("Submit Booking Request")');
    await expect(submitBookingBtn).toBeEnabled();
    await submitBookingBtn.click();

    // Wait for success toast
    await expect(page.locator(`text=Booking request submitted for ${testClientName}`)).toBeVisible({ timeout: 12000 });

    // Verify client appears in Artist Client Ledger
    await expect(page.locator(`td:has-text("${testClientName}")`)).toBeVisible({ timeout: 10000 });

    // ─── STEP 2.1: ARTIST WORKSTATION EDIT ACTION ──────────────────
    const editWorkstationBtn = page.locator(`tr:has-text("${testClientName}") button[data-testid*="workstation-edit-booking-"]`);
    await expect(editWorkstationBtn).toBeVisible({ timeout: 10000 });

    // ─── STEP 2.2: ARTIST BOOKINGS TAB ISOLATION (NO APPROVE/DECLINE) ─
    await page.locator('aside').hover();
    const artistBookingsTab = page.locator('aside button[title*="My Bookings"], aside button:has-text("My Bookings")').first();
    await artistBookingsTab.click();

    await expect(page.getByRole('heading', { name: /Studio Bookings/i })).toBeVisible({ timeout: 10000 });

    // Locate the card for testClientName
    const artistCard = page.locator(`[data-booking-client="${testClientName}"]`);
    await expect(artistCard).toBeVisible({ timeout: 10000 });

    const bookingTestId = await artistCard.getAttribute('data-testid');
    const bookingId = bookingTestId ? bookingTestId.replace('booking-card-', '') : '';

    // Verify artist CANNOT escalate status or delete via API directly
    if (bookingId) {
      const confirmStatus = await page.evaluate(async (id) => {
        const res = await fetch('/api/admin/bookings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, status: 'confirmed' }),
        });
        return res.status;
      }, bookingId);
      expect(confirmStatus).toBe(403);

      const deleteStatus = await page.evaluate(async (id) => {
        const res = await fetch('/api/admin/bookings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'delete', id }),
        });
        return res.status;
      }, bookingId);
      expect(deleteStatus).toBe(403);
    }

    // Verify artist CANNOT approve, decline, archive, or delete in UI
    await expect(artistCard.locator('button:has-text("Approve & Confirm")')).toHaveCount(0);
    await expect(artistCard.locator('button:has-text("Decline")')).toHaveCount(0);
    await expect(artistCard.locator('button[data-testid*="archive-booking-"]')).toHaveCount(0);
    await expect(artistCard.locator('button[data-testid*="delete-booking-"]')).toHaveCount(0);

    // Verify artist CAN click "Edit Details"
    const editDetailsBtn = artistCard.locator('button[data-testid*="artist-edit-booking-"]');
    await expect(editDetailsBtn).toBeVisible({ timeout: 10000 });
    await editDetailsBtn.click();

    // Verify Edit Booking Details modal opened
    await expect(page.getByRole('heading', { name: /Edit Booking Details/i })).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=Approvals and declines are managed by studio admin')).toBeVisible({ timeout: 10000 });

    // Update concept notes
    const conceptTextarea = page.locator('textarea[placeholder*="Description of the tattoo design"]');
    await conceptTextarea.fill('Updated sacred lotus with geometric mandala');

    // Save changes
    const saveBtn = page.locator('button:has-text("Save Changes")');
    await expect(saveBtn).toBeEnabled();
    await saveBtn.click();

    // Verify toast & updated concept on card
    await expect(page.locator(`text=Booking details updated for ${testClientName}`)).toBeVisible({ timeout: 12000 });
    await expect(artistCard.locator('text=Updated sacred lotus with geometric mandala')).toBeVisible({ timeout: 10000 });

    // ─── STEP 3: LOGOUT ARTIST ─────────────────────────────────────
    const lockStudioBtn = page.locator('button:has-text("Lock Studio")');
    await expect(lockStudioBtn).toBeVisible();
    await lockStudioBtn.click();

    await expect(page.locator('input[placeholder*="password"]')).toBeVisible({ timeout: 10000 });

    // ─── STEP 4: ADMIN LOGIN & ATTRIBUTION VERIFICATION ────────────
    await page.locator('input[type="email"]').fill(admin.email);
    await page.locator('input[placeholder*="password"]').fill(admin.password);
    await page.locator('button:has-text("Sign In to Atelier")').click();

    await expect(page.getByRole('heading', { name: /Master Atelier/i })).toBeVisible({ timeout: 15000 });

    // ─── STEP 5: VERIFY ANALYTICS & ARTIST LEADERBOARD ────────────
    await page.locator('aside').hover();
    const analyticsTabBtn = page.locator('aside button[title*="Analytics"], aside button:has-text("Analytics")').first();
    await analyticsTabBtn.click();

    await expect(page.getByRole('heading', { name: /Artist Analytics/i })).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=Resident Artist Leaderboard')).toBeVisible();

    // Verify artist row in leaderboard
    const artistRow = page.locator(`[data-testid="leaderboard-row-${artistSlug}"]`);
    await expect(artistRow).toBeVisible({ timeout: 10000 });
    await expect(artistRow).toContainText(artist.name);
    await expect(artistRow).toContainText(artist.email);

    // ─── STEP 6: VERIFY BOOKINGS ENGINE & REFERRED-BY BADGE ────────
    await page.locator('aside').hover();
    const bookingsTabBtn = page.locator('aside button[title*="Bookings"], aside button:has-text("Bookings Engine")').first();
    await bookingsTabBtn.click();

    await expect(page.getByRole('heading', { name: /Studio Bookings/i })).toBeVisible({ timeout: 10000 });

    // Locate the newly created card for testClientName
    const card = page.locator(`[data-booking-client="${testClientName}"]`);
    await expect(card).toBeVisible({ timeout: 10000 });

    // Verify Referred By badge
    const refBadge = card.locator('[data-testid="referred-by-badge"]');
    await expect(refBadge).toBeVisible();
    await expect(refBadge).toContainText(`Ref: ${artist.name}`);

    // Also verify attribution text in session info grid
    await expect(card.locator('text=Attributed Staff Referrer:')).toBeVisible();
    await expect(card.locator(`text=${artist.email}`)).toBeVisible();

    // ─── STEP 7: CLEANUP TEST BOOKING ──────────────────────────────
    const deleteBtn = card.locator('button[title*="Permanently delete"], button[data-testid*="delete-booking"]').first();
    await expect(deleteBtn).toBeVisible({ timeout: 10000 });
    await deleteBtn.click();

    const modalConfirmBtn = page.locator('[data-testid="confirm-modal-action"]');
    await expect(modalConfirmBtn).toBeVisible({ timeout: 10000 });
    await modalConfirmBtn.click();

    // Verify booking is removed
    await expect(page.locator(`[data-booking-client="${testClientName}"]`)).toHaveCount(0, { timeout: 10000 });
  });
});
