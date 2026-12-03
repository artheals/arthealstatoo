require("dotenv").config({ path: ".env.local" });
const { createClient } = require("@supabase/supabase-js");

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function runTests() {
  console.log("=== Testing Supabase Live Database & Storage ===");

  // 1. Test Site Settings
  console.log("1. Testing Site Settings...");
  const { data: settings, error: sErr } = await supabase
    .from("site_settings")
    .select("*")
    .single();
  if (sErr || !settings) throw new Error("Site settings test failed: " + sErr?.message);
  console.log("   ✓ Studio Name:", settings.studio_name);

  // 2. Test Categories
  console.log("2. Testing Categories...");
  const { data: categories, error: cErr } = await supabase
    .from("categories")
    .select("*")
    .order("sort_order", { ascending: true });
  if (cErr) throw new Error("Categories test failed: " + cErr?.message);
  console.log("   ✓ Categories found:", categories.map((c) => c.title).join(", "));

  // 3. Test Artists
  console.log("3. Testing Artists...");
  const { data: artists, error: aErr } = await supabase.from("artists").select("*");
  if (aErr) throw new Error("Artists test failed: " + aErr?.message);
  console.log("   ✓ Artists found:", artists.map((a) => a.name).join(", "));

  // 4. Test Bookings CRUD
  console.log("4. Testing Bookings (Insert, Select, Archive, Delete)...");
  const testRef = `AH-TEST-${Date.now().toString().slice(-4)}`;
  const { data: newBooking, error: bErr } = await supabase
    .from("bookings")
    .insert({
      booking_ref: testRef,
      client_name: "Test Client Automated",
      client_email: "test.automated@artheals.com",
      client_phone: "+977 9800000000",
      requested_date: "2026-10-01",
      requested_time_slot: "10:00 AM – 12:30 PM",
      status: "pending",
    })
    .select()
    .single();

  if (bErr || !newBooking) throw new Error("Booking insert failed: " + bErr?.message);
  console.log("   ✓ Booking created with ID:", newBooking.id, "Ref:", newBooking.booking_ref);

  // Update Status
  const { error: upErr } = await supabase
    .from("bookings")
    .update({ status: "confirmed", confirmed_at: new Date().toISOString() })
    .eq("id", newBooking.id);
  if (upErr) throw new Error("Booking update failed: " + upErr.message);
  console.log("   ✓ Booking confirmed successfully");

  // Archive
  const { error: archErr } = await supabase
    .from("bookings")
    .update({ is_archived: true, archived_at: new Date().toISOString() })
    .eq("id", newBooking.id);
  if (archErr) throw new Error("Booking archive failed: " + archErr.message);
  console.log("   ✓ Booking archived successfully");

  // Delete test booking
  const { error: delErr } = await supabase.from("bookings").delete().eq("id", newBooking.id);
  if (delErr) throw new Error("Booking delete failed: " + delErr.message);
  console.log("   ✓ Test booking cleaned up successfully");

  // 5. Test Storage Buckets
  console.log("5. Testing Storage Buckets...");
  const { data: buckets, error: bucketErr } = await supabase.storage.listBuckets();
  if (bucketErr) throw new Error("Storage list failed: " + bucketErr.message);
  const bucketNames = buckets.map((b) => b.name);
  console.log("   ✓ Available buckets:", bucketNames.join(", "));

  // Test File Upload to avatars bucket (valid 1x1 transparent PNG)
  console.log("6. Testing Storage Upload & Public URL...");
  const tinyPngBase64 =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  const testFileName = `test-avatar-${Date.now()}.png`;
  const { error: uploadErr } = await supabase.storage
    .from("avatars")
    .upload(testFileName, Buffer.from(tinyPngBase64, "base64"), {
      contentType: "image/png",
      upsert: true,
    });
  if (uploadErr) throw new Error("Storage upload failed: " + uploadErr.message);

  const { data: publicUrlData } = supabase.storage.from("avatars").getPublicUrl(testFileName);
  console.log("   ✓ Uploaded avatar public URL:", publicUrlData.publicUrl);

  // Clean up uploaded test file
  await supabase.storage.from("avatars").remove([testFileName]);
  console.log("   ✓ Test file cleaned up from avatars bucket");

  console.log("\n=== ALL SUPABASE LIVE DATABASE & STORAGE TESTS PASSED ===");
}

runTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
