#!/usr/bin/env node
/**
 * Art Heals — Supabase Project Migration Script (DB Rows + Storage Buckets + URL Rewrite)
 *
 * Transfers all application data and uploaded images from a source Supabase project
 * (e.g. developer personal account) to a target Supabase project (studio owner's account)
 * after migrations have been pushed to the target project (`supabase db push`).
 *
 * Usage:
 *   SOURCE_SUPABASE_URL=https://old-ref.supabase.co \
 *   SOURCE_SUPABASE_SERVICE_ROLE_KEY=eyJ... \
 *   TARGET_SUPABASE_URL=https://new-ref.supabase.co \
 *   TARGET_SUPABASE_SERVICE_ROLE_KEY=eyJ... \
 *   node scripts/migrate-supabase.mjs
 *
 * Optional flags:
 *   DRY_RUN=true              Preview counts without writing to target
 *   SEED_ADMIN_EMAIL=...      Create/ensure an initial owner Admin Auth user on target
 *   SEED_ADMIN_PASSWORD=...   Password for initial owner Admin Auth user (min 8 chars)
 */

import { createClient } from "@supabase/supabase-js";

const SOURCE_URL = (process.env.SOURCE_SUPABASE_URL || "").replace(/\/$/, "");
const SOURCE_KEY = process.env.SOURCE_SUPABASE_SERVICE_ROLE_KEY || "";
const TARGET_URL = (process.env.TARGET_SUPABASE_URL || "").replace(/\/$/, "");
const TARGET_KEY = process.env.TARGET_SUPABASE_SERVICE_ROLE_KEY || "";
const DRY_RUN = process.env.DRY_RUN === "true";

if (!SOURCE_URL || !SOURCE_KEY || !TARGET_URL || !TARGET_KEY) {
  console.error(
    "ERROR: Set SOURCE_SUPABASE_URL, SOURCE_SUPABASE_SERVICE_ROLE_KEY, TARGET_SUPABASE_URL, and TARGET_SUPABASE_SERVICE_ROLE_KEY."
  );
  process.exit(1);
}

if (SOURCE_URL === TARGET_URL) {
  console.error("ERROR: SOURCE_SUPABASE_URL and TARGET_SUPABASE_URL must be different projects.");
  process.exit(1);
}

const source = createClient(SOURCE_URL, SOURCE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const target = createClient(TARGET_URL, TARGET_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const BUCKETS = ["artworks", "avatars", "reference-images", "site-assets"];

// FK-safe table order
const TABLES = [
  "site_settings",
  "categories",
  "artists",
  "artworks",
  "staff",
  "bookings",
  "aftercare",
  "healing_projects",
];

function rewriteUrlsDeep(value) {
  if (typeof value === "string") {
    return value.split(SOURCE_URL).join(TARGET_URL);
  }
  if (Array.isArray(value)) {
    return value.map(rewriteUrlsDeep);
  }
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = rewriteUrlsDeep(v);
    }
    return out;
  }
  return value;
}

async function listAllFilesInBucket(client, bucket, prefix = "") {
  const results = [];
  let offset = 0;
  const pageSize = 1000;

  while (true) {
    const { data, error } = await client.storage.from(bucket).list(prefix, {
      limit: pageSize,
      offset,
    });
    if (error) {
      console.warn(`  [warn] list(${bucket}/${prefix}): ${error.message}`);
      return results;
    }
    const entries = data || [];
    for (const entry of entries) {
      const fullPath = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.id === null) {
        // Folder
        const nested = await listAllFilesInBucket(client, bucket, fullPath);
        results.push(...nested);
      } else {
        results.push({ path: fullPath, metadata: entry.metadata || {} });
      }
    }
    if (entries.length < pageSize) break;
    offset += pageSize;
  }

  return results;
}

async function migrateStorage() {
  console.log("\n=== 1. Migrating Storage Buckets ===");
  for (const bucket of BUCKETS) {
    const files = await listAllFilesInBucket(source, bucket);
    console.log(`Bucket "${bucket}": ${files.length} file(s)`);
    if (DRY_RUN) continue;

    // Ensure bucket exists on target
    await target.storage.createBucket(bucket, { public: true }).catch(() => undefined);

    let copied = 0;
    for (const file of files) {
      const { data: blob, error: dlErr } = await source.storage
        .from(bucket)
        .download(file.path);
      if (dlErr || !blob) {
        console.warn(`  [skip] download failed ${bucket}/${file.path}: ${dlErr?.message}`);
        continue;
      }
      const buffer = Buffer.from(await blob.arrayBuffer());
      const contentType = file.metadata?.mimetype || blob.type || "application/octet-stream";
      const { error: upErr } = await target.storage.from(bucket).upload(file.path, buffer, {
        contentType,
        upsert: true,
      });
      if (upErr) {
        console.warn(`  [skip] upload failed ${bucket}/${file.path}: ${upErr.message}`);
      } else {
        copied++;
      }
    }
    console.log(`  Copied ${copied}/${files.length} files to target "${bucket}"`);
  }
}

async function fetchAllRows(client, table) {
  const all = [];
  const pageSize = 1000;
  let from = 0;

  while (true) {
    const { data, error } = await client
      .from(table)
      .select("*")
      .range(from, from + pageSize - 1);
    if (error) {
      throw new Error(`reading ${table}: ${error.message}`);
    }
    const batch = data || [];
    all.push(...batch);
    if (batch.length < pageSize) break;
    from += pageSize;
  }

  return all;
}

async function migrateTables() {
  console.log("\n=== 2. Migrating Database Tables (with URL rewrite) ===");
  for (const table of TABLES) {
    const rows = await fetchAllRows(source, table);

    const sanitized = rows.map((row) => {
      const rewritten = rewriteUrlsDeep(row);
      // Clear source-project auth_user_id on staff because auth.users UUIDs differ on target
      if (table === "staff" && "auth_user_id" in rewritten) {
        rewritten.auth_user_id = null;
      }
      return rewritten;
    });

    console.log(`Table "${table}": ${sanitized.length} row(s)`);
    if (DRY_RUN || sanitized.length === 0) continue;

    // Replace default migration-seeded site_settings row on target so only migrated row exists
    if (table === "site_settings") {
      await target.from("site_settings").delete().neq("id", "00000000-0000-0000-0000-000000000000");
    }

    // Remove migration-seeded placeholder staff rows whose email collides with a migrated row having a different UUID
    if (table === "staff") {
      const targetStaff = await fetchAllRows(target, "staff");
      const sourceIdsByEmail = new Map(
        sanitized
          .filter((r) => typeof r.email === "string")
          .map((r) => [r.email.toLowerCase(), r.id])
      );
      for (const existing of targetStaff) {
        const emailKey = typeof existing.email === "string" ? existing.email.toLowerCase() : "";
        const sourceId = sourceIdsByEmail.get(emailKey);
        if (sourceId && sourceId !== existing.id) {
          await target.from("staff").delete().eq("id", existing.id);
        }
      }
    }

    // Batch upsert in chunks of 100
    for (let i = 0; i < sanitized.length; i += 100) {
      const chunk = sanitized.slice(i, i + 100);
      const { error: upErr } = await target
        .from(table)
        .upsert(chunk, { onConflict: "id" });
      if (upErr) {
        console.error(`  [error] upserting ${table}: ${upErr.message}`);
        process.exit(1);
      }
    }
    console.log(`  Migrated ${sanitized.length} row(s) into target "${table}"`);
  }
}

async function findTargetAuthUserByEmail(email) {
  let page = 1;
  const perPage = 200;
  while (true) {
    const { data, error } = await target.auth.admin.listUsers({ page, perPage });
    if (error || !data?.users?.length) return null;
    const match = data.users.find((u) => u.email?.toLowerCase() === email);
    if (match) return match;
    if (data.users.length < perPage) return null;
    page += 1;
  }
}

async function provisionTargetAdmin() {
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || "").trim().toLowerCase();
  const adminPassword = (process.env.SEED_ADMIN_PASSWORD || "").trim();
  if (!adminEmail || !adminPassword) {
    console.log(
      "\n=== 3. Auth Users ===\nSkipped automatic Auth user creation (set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD to create the owner's Master Admin login automatically)."
    );
    return;
  }
  if (adminPassword.length < 8) {
    console.error("ERROR: SEED_ADMIN_PASSWORD must be at least 8 characters.");
    process.exit(1);
  }
  if (DRY_RUN) {
    console.log(`\n=== 3. Auth Users (DRY RUN) ===\nWould provision admin login for ${adminEmail}`);
    return;
  }

  console.log(`\n=== 3. Provisioning Target Master Admin (${adminEmail}) ===`);
  let authUserId = (await findTargetAuthUserByEmail(adminEmail))?.id ?? null;

  if (authUserId) {
    const { error: updateErr } = await target.auth.admin.updateUserById(authUserId, {
      password: adminPassword,
      email_confirm: true,
      ban_duration: "none",
      app_metadata: { role: "admin" },
    });
    if (updateErr) {
      console.error(`  [error] updateUserById failed: ${updateErr.message}`);
      process.exit(1);
    }
  } else {
    const { data: createdAuth, error: authErr } = await target.auth.admin.createUser({
      email: adminEmail,
      password: adminPassword,
      email_confirm: true,
      app_metadata: { role: "admin" },
      user_metadata: { name: "Master Atelier Admin" },
    });
    if (authErr || !createdAuth.user) {
      console.error(`  [error] createUser failed: ${authErr?.message}`);
      process.exit(1);
    }
    authUserId = createdAuth.user.id;
  }

  const { data: staffRow, error: staffErr } = await target
    .from("staff")
    .upsert(
      {
        name: "Master Atelier Admin",
        email: adminEmail,
        role: "admin",
        designation: "Atelier Director & Studio Lead",
        status: "active",
        is_archived: false,
        auth_user_id: authUserId,
        avatar_url: "/images/branding/logo.svg",
      },
      { onConflict: "email" }
    )
    .select("id")
    .single();

  if (staffErr || !staffRow) {
    console.error(`  [error] staff upsert failed: ${staffErr?.message}`);
    process.exit(1);
  }

  await target.auth.admin.updateUserById(authUserId, {
    app_metadata: { role: "admin", staff_id: staffRow.id },
  });

  console.log(`  Admin Auth user & staff record ready (staff_id=${staffRow.id})`);
}

async function main() {
  console.log(`Mode: ${DRY_RUN ? "DRY RUN" : "LIVE MIGRATION"}`);
  console.log(`Source: ${SOURCE_URL}`);
  console.log(`Target: ${TARGET_URL}`);

  await migrateStorage();
  await migrateTables();
  await provisionTargetAdmin();

  console.log("\nMigration complete. Next steps:");
  console.log("  1. Disable public email signups in Target Supabase Dashboard -> Authentication -> Providers -> Email.");
  console.log("  2. Set passwords for migrated artists in Admin Dashboard -> Staff & Team -> Edit Profile.");
  console.log("  3. Point Vercel env vars to the Target Supabase project and redeploy.");
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
