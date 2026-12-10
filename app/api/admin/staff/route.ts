import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { revalidatePath } from "next/cache";
import { requireStaff, type StaffRole } from "@/lib/auth/requireStaff";
import { validateImageFile } from "@/lib/upload";

const STAFF_SELECT = `
  id,
  auth_user_id,
  name,
  email,
  phone,
  role,
  designation,
  status,
  artist_id,
  avatar_url,
  notes,
  created_at,
  updated_at,
  is_archived,
  archived_at,
  artists:artist_id (
    id,
    name,
    slug,
    specialty,
    avatar_url
  )
`;

const VALID_ROLES: readonly StaffRole[] = ["admin", "artist", "manager"];
const VALID_STATUSES = ["active", "on_leave", "inactive"] as const;
type StaffStatus = (typeof VALID_STATUSES)[number];

interface RawStaffRow {
  artists?: unknown;
  [key: string]: unknown;
}

function formatStaffRow(row: RawStaffRow) {
  return {
    ...row,
    artist: row.artists || null,
  };
}

/**
 * Paginated fallback lookup for legacy staff rows created before `auth_user_id` existed.
 */
async function findAuthUserIdByEmail(email: string): Promise<string | null> {
  const target = email.trim().toLowerCase();
  const perPage = 200;
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({
      page,
      perPage,
    });
    if (error || !data?.users?.length) return null;
    const match = data.users.find((u) => u.email?.toLowerCase() === target);
    if (match) return match.id;
    if (data.users.length < perPage) return null;
  }
  return null;
}

async function countActiveAdminsExcluding(excludeStaffId: string): Promise<number> {
  const { count } = await supabaseAdmin
    .from("staff")
    .select("id", { count: "exact", head: true })
    .eq("role", "admin")
    .eq("is_archived", false)
    .neq("id", excludeStaffId);
  return count ?? 0;
}

export async function GET() {
  const auth = await requireStaff(["admin"]);
  if (!auth.ok) return auth.response;

  try {
    const { data: staff, error } = await supabaseAdmin
      .from("staff")
      .select(STAFF_SELECT)
      .order("created_at", { ascending: false });

    if (error) {
      throw new Error(error.message);
    }

    const formattedStaff = ((staff as unknown as RawStaffRow[]) || []).map(formatStaffRow);
    return NextResponse.json({ staff: formattedStaff });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load staff members";
    console.error("Error fetching staff:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const auth = await requireStaff(["admin"]);
  if (!auth.ok) return auth.response;

  try {
    const formData = await req.formData();
    const action = ((formData.get("action") as string) || "create").trim();

    // ─── 1. DELETE STAFF MEMBER ────────────────────────────────────────────
    if (action === "delete") {
      const id = ((formData.get("id") as string) || "").trim();
      if (!id) {
        return NextResponse.json({ error: "Missing staff ID" }, { status: 400 });
      }
      if (id === auth.staff.id) {
        return NextResponse.json(
          { error: "You cannot delete your own active administrator account." },
          { status: 400 }
        );
      }

      const { data: targetStaff, error: lookupErr } = await supabaseAdmin
        .from("staff")
        .select("id, email, role, is_archived, auth_user_id")
        .eq("id", id)
        .maybeSingle();

      if (lookupErr || !targetStaff) {
        return NextResponse.json({ error: "Staff member not found" }, { status: 404 });
      }

      if (targetStaff.role === "admin" && !targetStaff.is_archived) {
        const remainingAdmins = await countActiveAdminsExcluding(id);
        if (remainingAdmins < 1) {
          return NextResponse.json(
            { error: "Cannot delete the last active Atelier Admin." },
            { status: 400 }
          );
        }
      }

      const authUserId =
        targetStaff.auth_user_id || (await findAuthUserIdByEmail(targetStaff.email));
      if (authUserId) {
        const { error: authDelErr } = await supabaseAdmin.auth.admin.deleteUser(authUserId);
        if (authDelErr) {
          return NextResponse.json(
            { error: `Failed to delete Supabase Auth account: ${authDelErr.message}` },
            { status: 500 }
          );
        }
      }

      const { error } = await supabaseAdmin.from("staff").delete().eq("id", id);
      if (error) throw new Error(error.message);

      revalidatePath("/admin");
      return NextResponse.json({
        success: true,
        message: "Staff member deleted successfully",
      });
    }

    // ─── 2. ARCHIVE STAFF MEMBER ───────────────────────────────────────────
    if (action === "archive") {
      const id = ((formData.get("id") as string) || "").trim();
      if (!id) {
        return NextResponse.json({ error: "Missing staff ID" }, { status: 400 });
      }
      if (id === auth.staff.id) {
        return NextResponse.json(
          { error: "You cannot archive your own active administrator account." },
          { status: 400 }
        );
      }

      const { data: targetStaff, error: lookupErr } = await supabaseAdmin
        .from("staff")
        .select("id, email, role, auth_user_id")
        .eq("id", id)
        .maybeSingle();

      if (lookupErr || !targetStaff) {
        return NextResponse.json({ error: "Staff member not found" }, { status: 404 });
      }

      if (targetStaff.role === "admin") {
        const remainingAdmins = await countActiveAdminsExcluding(id);
        if (remainingAdmins < 1) {
          return NextResponse.json(
            { error: "Cannot archive the last active Atelier Admin." },
            { status: 400 }
          );
        }
      }

      // Ban the Supabase Auth account so active refresh tokens and future logins are blocked
      const authUserId =
        targetStaff.auth_user_id || (await findAuthUserIdByEmail(targetStaff.email));
      if (authUserId) {
        const { error: banErr } = await supabaseAdmin.auth.admin.updateUserById(authUserId, {
          ban_duration: "876000h", // ~100 years
        });
        if (banErr) {
          return NextResponse.json(
            { error: `Failed to suspend staff login: ${banErr.message}` },
            { status: 500 }
          );
        }
      }

      const now = new Date().toISOString();
      const { data: updated, error } = await supabaseAdmin
        .from("staff")
        .update({
          is_archived: true,
          archived_at: now,
          updated_at: now,
        })
        .eq("id", id)
        .select(STAFF_SELECT)
        .single();

      if (error || !updated) throw new Error(error?.message || "Failed to archive staff");

      revalidatePath("/admin");
      return NextResponse.json({
        success: true,
        message: "Staff member moved to archive",
        staff: formatStaffRow(updated as unknown as RawStaffRow),
      });
    }

    // ─── 3. RESTORE STAFF MEMBER ───────────────────────────────────────────
    if (action === "restore") {
      const id = ((formData.get("id") as string) || "").trim();
      if (!id) {
        return NextResponse.json({ error: "Missing staff ID" }, { status: 400 });
      }

      const { data: targetStaff, error: lookupErr } = await supabaseAdmin
        .from("staff")
        .select("id, email, auth_user_id")
        .eq("id", id)
        .maybeSingle();

      if (lookupErr || !targetStaff) {
        return NextResponse.json({ error: "Staff member not found" }, { status: 404 });
      }

      const authUserId =
        targetStaff.auth_user_id || (await findAuthUserIdByEmail(targetStaff.email));
      if (authUserId) {
        const { error: unbanErr } = await supabaseAdmin.auth.admin.updateUserById(authUserId, {
          ban_duration: "none",
        });
        if (unbanErr) {
          return NextResponse.json(
            { error: `Failed to restore staff login: ${unbanErr.message}` },
            { status: 500 }
          );
        }
      }

      const { data: updated, error } = await supabaseAdmin
        .from("staff")
        .update({
          is_archived: false,
          archived_at: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)
        .select(STAFF_SELECT)
        .single();

      if (error || !updated) throw new Error(error?.message || "Failed to restore staff");

      revalidatePath("/admin");
      return NextResponse.json({
        success: true,
        message: "Staff member restored to active roster",
        staff: formatStaffRow(updated as unknown as RawStaffRow),
      });
    }

    // ─── EXTRACT & VALIDATE COMMON FIELDS ──────────────────────────────────
    const name = ((formData.get("name") as string) || "").trim();
    const email = ((formData.get("email") as string) || "").trim().toLowerCase();
    const phone = ((formData.get("phone") as string) || "").trim();
    const rawRole = ((formData.get("role") as string) || "artist").trim();
    const designation = ((formData.get("designation") as string) || "").trim();
    const rawStatus = ((formData.get("status") as string) || "active").trim();
    const rawArtistId = ((formData.get("artist_id") as string) || "").trim();
    const artist_id = rawArtistId && rawArtistId !== "none" ? rawArtistId : null;
    const notes = ((formData.get("notes") as string) || "").trim();
    const file = formData.get("avatar") as File | null;

    if (!name || !email) {
      return NextResponse.json(
        { error: "Staff name and email address are required." },
        { status: 400 }
      );
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return NextResponse.json(
        { error: "Please provide a valid email address." },
        { status: 400 }
      );
    }

    if (!(VALID_ROLES as readonly string[]).includes(rawRole)) {
      return NextResponse.json({ error: "Invalid staff role." }, { status: 400 });
    }
    const role = rawRole as StaffRole;

    if (!(VALID_STATUSES as readonly string[]).includes(rawStatus)) {
      return NextResponse.json({ error: "Invalid staff status." }, { status: 400 });
    }
    const status = rawStatus as StaffStatus;

    // Validate & upload avatar if provided
    let avatarUrl: string | undefined;
    if (file && file.size > 0) {
      const validated = await validateImageFile(file);
      if (!validated.ok) {
        return NextResponse.json({ error: validated.error }, { status: 400 });
      }
      const fileName = `staff-${Date.now()}-${Math.random().toString(36).substring(2, 7)}.${validated.data.extension}`;
      const { error: uploadError } = await supabaseAdmin.storage
        .from("avatars")
        .upload(fileName, validated.data.buffer, {
          contentType: validated.data.contentType,
          upsert: true,
        });

      if (uploadError) {
        return NextResponse.json(
          { error: `Avatar upload failed: ${uploadError.message}` },
          { status: 500 }
        );
      }

      const { data: urlData } = supabaseAdmin.storage
        .from("avatars")
        .getPublicUrl(fileName);
      avatarUrl = urlData.publicUrl;
    }

    // ─── 4. UPDATE STAFF MEMBER ────────────────────────────────────────────
    if (action === "update") {
      const id = ((formData.get("id") as string) || "").trim();
      if (!id) {
        return NextResponse.json({ error: "Missing staff ID" }, { status: 400 });
      }

      const { data: existingStaff, error: existingErr } = await supabaseAdmin
        .from("staff")
        .select("id, email, role, auth_user_id")
        .eq("id", id)
        .maybeSingle();

      if (existingErr || !existingStaff) {
        return NextResponse.json({ error: "Staff member not found" }, { status: 404 });
      }

      // Prevent demoting or deactivating the last active admin
      if (
        existingStaff.role === "admin" &&
        (role !== "admin" || status === "inactive")
      ) {
        const remainingAdmins = await countActiveAdminsExcluding(id);
        if (remainingAdmins < 1) {
          return NextResponse.json(
            { error: "Cannot demote or deactivate the last active Atelier Admin." },
            { status: 400 }
          );
        }
      }

      // Check email uniqueness against other staff members
      const { data: existingEmail } = await supabaseAdmin
        .from("staff")
        .select("id")
        .ilike("email", email)
        .neq("id", id)
        .maybeSingle();

      if (existingEmail) {
        return NextResponse.json(
          { error: `Another staff member with email "${email}" already exists.` },
          { status: 409 }
        );
      }

      const password = ((formData.get("password") as string) || "").trim();
      if (password && password.length < 8) {
        return NextResponse.json(
          { error: "Password must be at least 8 characters long." },
          { status: 400 }
        );
      }

      // Resolve Auth user by durable auth_user_id or PREVIOUS email (never new email!)
      let authUserId =
        existingStaff.auth_user_id || (await findAuthUserIdByEmail(existingStaff.email));

      if (authUserId) {
        const authPatch: {
          email?: string;
          email_confirm?: boolean;
          password?: string;
          app_metadata: { role: StaffRole; staff_id: string };
          user_metadata: { name: string };
        } = {
          app_metadata: { role, staff_id: id },
          user_metadata: { name },
        };

        if (email !== existingStaff.email.toLowerCase()) {
          authPatch.email = email;
          authPatch.email_confirm = true;
        }
        if (password) {
          authPatch.password = password;
        }

        const { error: authUpErr } = await supabaseAdmin.auth.admin.updateUserById(
          authUserId,
          authPatch
        );
        if (authUpErr) {
          return NextResponse.json(
            { error: `Failed to sync login credentials: ${authUpErr.message}` },
            { status: 500 }
          );
        }
      } else if (password) {
        const { data: createdAuth, error: createErr } =
          await supabaseAdmin.auth.admin.createUser({
            email,
            password,
            email_confirm: true,
            app_metadata: { role, staff_id: id },
            user_metadata: { name },
          });
        if (createErr || !createdAuth.user) {
          return NextResponse.json(
            { error: `Failed to create staff login: ${createErr?.message || "Unknown error"}` },
            { status: 500 }
          );
        }
        authUserId = createdAuth.user.id;
      }

      const { data: updated, error } = await supabaseAdmin
        .from("staff")
        .update({
          name,
          email,
          phone,
          role,
          designation,
          status,
          artist_id,
          notes,
          auth_user_id: authUserId,
          ...(avatarUrl ? { avatar_url: avatarUrl } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)
        .select(STAFF_SELECT)
        .single();

      if (error || !updated) throw new Error(error?.message || "Failed to update staff");

      revalidatePath("/admin");
      return NextResponse.json({
        success: true,
        staff: formatStaffRow(updated as unknown as RawStaffRow),
      });
    }

    // ─── 5. CREATE NEW STAFF MEMBER ────────────────────────────────────────
    const { data: existingEmail } = await supabaseAdmin
      .from("staff")
      .select("id")
      .ilike("email", email)
      .maybeSingle();

    if (existingEmail) {
      return NextResponse.json(
        { error: `Staff member with email "${email}" already exists.` },
        { status: 409 }
      );
    }

    const password = ((formData.get("password") as string) || "").trim();
    if (password.length < 8) {
      return NextResponse.json(
        { error: "A login password of at least 8 characters is required for new staff." },
        { status: 400 }
      );
    }

    let authUserId = await findAuthUserIdByEmail(email);
    if (authUserId) {
      const { error: authUpErr } = await supabaseAdmin.auth.admin.updateUserById(authUserId, {
        password,
        email_confirm: true,
        ban_duration: "none",
        app_metadata: { role },
        user_metadata: { name },
      });
      if (authUpErr) {
        return NextResponse.json(
          { error: `Failed to configure staff login: ${authUpErr.message}` },
          { status: 500 }
        );
      }
    } else {
      const { data: createdAuth, error: createErr } =
        await supabaseAdmin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          app_metadata: { role },
          user_metadata: { name },
        });
      if (createErr || !createdAuth.user) {
        return NextResponse.json(
          { error: `Failed to create staff login: ${createErr?.message || "Unknown error"}` },
          { status: 500 }
        );
      }
      authUserId = createdAuth.user.id;
    }

    const { data: created, error } = await supabaseAdmin
      .from("staff")
      .insert({
        name,
        email,
        phone,
        role,
        designation,
        status,
        artist_id,
        notes,
        auth_user_id: authUserId,
        avatar_url:
          avatarUrl ||
          (role === "admin"
            ? "/images/branding/logo-mark.png"
            : "/images/artists/artist-1.png"),
      })
      .select(STAFF_SELECT)
      .single();

    if (error || !created) {
      throw new Error(error?.message || "Failed to insert staff record");
    }

    // Stamp staff_id into app_metadata now that the row ID exists
    await supabaseAdmin.auth.admin
      .updateUserById(authUserId, {
        app_metadata: { role, staff_id: created.id },
      })
      .catch(() => undefined);

    revalidatePath("/admin");
    return NextResponse.json({
      success: true,
      staff: formatStaffRow(created as unknown as RawStaffRow),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to process staff member";
    console.error("Error managing staff member:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
