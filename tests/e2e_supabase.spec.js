const { test, expect } = require('@playwright/test');
const { baseURL, getAdminCredentials } = require('./test-env');

test.describe('Art Heals — Supabase Backend E2E Test Suite', () => {
  const testClientName = `Playwright Test Client ${Date.now()}`;

  test('1. Homepage loads correctly with Supabase data', async ({ page }) => {
    await page.goto(`${baseURL}/`);
    await expect(page).toHaveTitle(/Art Heals/i);

    // Check main heading
    const mainHeading = page.locator('h1').first();
    await expect(mainHeading).toBeVisible();

    // Check footer contains studio settings from Supabase
    await expect(page.locator('footer')).toContainText('Kathmandu');
  });

  test('2. Gallery page loads with categories and works', async ({ page }) => {
    await page.goto(`${baseURL}/gallery`);
    await expect(page.locator('h1')).toContainText(/Gallery/i);

    // Check category filter buttons loaded
    await expect(page.locator('button:has-text("All")')).toBeVisible();
    await expect(page.locator('button:has-text("Fine-Art Realism")')).toBeVisible();
  });

  test('3. Artists page loads artists from Supabase', async ({ page }) => {
    await page.goto(`${baseURL}/artists`);
    await expect(page.locator('h1')).toContainText(/The Artists/i);

    // Verify artist names from database using headings
    await expect(page.getByRole('heading', { name: 'Erik' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Valentina' })).toBeVisible();
  });

  test('4. Studio page loads studio information', async ({ page }) => {
    await page.goto(`${baseURL}/studio`);
    await expect(page.locator('h1')).toContainText(/The Studio/i);
    await expect(page.locator('text=Studio Standards')).toBeVisible();
  });

  test('5. Aftercare page loads instructions from Supabase', async ({ page }) => {
    await page.goto(`${baseURL}/aftercare`);
    await expect(page.locator('h1')).toContainText(/Healing Guide/i);
    await expect(page.locator('text=Days 1–3').first()).toBeVisible();
  });

  test('6. Inquire / Booking page loads slots and submits booking to Supabase', async ({ page }) => {
    await page.goto(`${baseURL}/inquire`);
    await expect(page.locator('h1')).toContainText(/Reserve Your Session/i);

    // Step 1: Concept & Artist
    await page.locator('textarea[placeholder*="Describe what you\'d like tattooed"]').fill('Playwright Test: Sacred geometric mandala with fine line shading.');

    // Step 2: Session date & time window
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 10);
    const dateStr = futureDate.toISOString().split('T')[0];

    const dateInput = page.locator('input[type="date"]');
    await dateInput.fill(dateStr);

    // Wait for available slots to load from /api/booking/available-slots and pick an open slot
    const slotButton = page.locator('button:has-text("Open")').first();
    await expect(slotButton).toBeVisible({ timeout: 10000 });
    await slotButton.click();

    // Step 3: Contact details
    await page.locator('input[placeholder="Your full name"]').fill(testClientName);
    await page.locator('input[placeholder="name@example.com"]').fill('playwright.test@example.com');
    await page.locator('input[placeholder="+977 9800000000"]').fill('+977 9811111111');

    // Submit booking request
    const submitBtn = page.locator('button:has-text("Submit Booking Request")');
    await submitBtn.click();

    // Verify confirmation with reference code AH-
    await expect(page.locator('text=Request Received')).toBeVisible({ timeout: 15000 });
    await expect(page.locator('text=AH-')).toBeVisible();
  });

  test('7. Admin Dashboard authenticates, displays test booking, and cleans it up', async ({ page }) => {
    const admin = getAdminCredentials();
    await page.goto(`${baseURL}/admin`);

    // Login with Email & Password via Supabase Auth
    const emailInput = page.locator('input[type="email"]');
    await expect(emailInput).toBeVisible({ timeout: 10000 });
    await emailInput.fill(admin.email);

    const passInput = page.locator('input[placeholder*="password"]');
    await expect(passInput).toBeVisible({ timeout: 10000 });
    await passInput.fill(admin.password);

    await page.locator('button:has-text("Sign In to Studio")').click();

    // Verify authenticated dashboard view
    await expect(page.getByRole('heading', { name: /Studio Admin/i })).toBeVisible({ timeout: 15000 });

    // Navigate to Bookings tab using overview action button
    const openBookingsBtn = page.locator('button:has-text("Open Bookings Engine")');
    await expect(openBookingsBtn).toBeVisible({ timeout: 10000 });
    await openBookingsBtn.click();
    await page.locator('[data-testid="booking-view-list"]').click();

    // Verify the booking submitted by Playwright appears in the schedule and clean it up
    const bookingCard = page.locator(`[data-booking-client="${testClientName}"]`).first();
    await expect(bookingCard).toBeVisible({ timeout: 10000 });

    const deleteBtn = bookingCard.locator('button[title*="Permanently delete"]');
    await deleteBtn.click();
    await page.locator('[data-testid="confirm-modal-action"]').click();
    await expect(page.locator(`[data-booking-client="${testClientName}"]`)).toHaveCount(0, { timeout: 10000 });
  });
});
