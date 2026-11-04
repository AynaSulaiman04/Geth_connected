"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requestPasswordResetEmail } from "@/app/actions/passwordReset";

const PROFILE_PHOTOS_BUCKET = "profile-photos";
const MAX_PROFILE_PHOTO_BYTES = 100 * 1024 * 1024;
const ALLOWED_PROFILE_PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/heic", "image/heif"]);

function getSafeReturnPath(value: FormDataEntryValue | null) {
  const path = String(value ?? "").trim();
  if (!path || !path.startsWith("/") || path.startsWith("//") || path.startsWith("/api") || path.startsWith("/auth")) {
    return "/dashboard";
  }

  return path;
}

function getProfilePhotoExtension(file: File) {
  const extension = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (extension && ["jpg", "jpeg", "png", "webp", "gif", "heic", "heif"].includes(extension)) {
    return extension === "jpeg" ? "jpg" : extension;
  }

  switch (file.type) {
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/gif":
      return "gif";
    case "image/heic":
      return "heic";
    case "image/heif":
      return "heif";
    default:
      return "jpg";
  }
}

async function ensureProfilePhotosBucket() {
  const admin = createSupabaseAdminClient();
  const { error } = await admin.storage.createBucket(PROFILE_PHOTOS_BUCKET, {
    public: true,
    fileSizeLimit: MAX_PROFILE_PHOTO_BYTES,
    allowedMimeTypes: Array.from(ALLOWED_PROFILE_PHOTO_TYPES)
  });

  if (error && !/already exists/i.test(error.message)) {
    throw error;
  }

  return admin;
}

/** Any authenticated user updates their own first/last name via the `update_own_profile_name` RPC. */
export async function updateOwnProfileNameAction(formData: FormData) {
  const firstName = String(formData.get("firstName") ?? "").trim();
  const lastName = String(formData.get("lastName") ?? "").trim();
  const returnTo = getSafeReturnPath(formData.get("returnTo"));

  if (!firstName) {
    redirect(`${returnTo}?settings=first-name-required`);
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: userError
  } = await supabase.auth.getUser();

  if (userError || !user) {
    redirect("/login");
  }

  const { error } = await supabase.rpc("update_own_profile_name", {
    first_name_input: firstName,
    last_name_input: lastName
  });

  if (error) {
    redirect(`${returnTo}?settings=profile-update-failed`);
  }

  revalidatePath(returnTo);
  redirect(`${returnTo}?settings=profile-updated`);
}

/**
 * Any authenticated user uploads a new profile photo to the `profile-photos` Storage bucket and
 * saves its public URL via the `update_own_profile_photo` RPC (falls back to the admin client if
 * the RPC or the RLS-scoped upload fails, e.g. before the bucket exists).
 */
export async function updateOwnProfilePhotoAction(formData: FormData) {
  const returnTo = getSafeReturnPath(formData.get("returnTo"));
  const photo = formData.get("profilePhoto");

  if (!(photo instanceof File) || photo.size === 0) {
    redirect(`${returnTo}?settings=profile-photo-required`);
  }

  if (photo.size > MAX_PROFILE_PHOTO_BYTES) {
    redirect(`${returnTo}?settings=profile-photo-too-large`);
  }

  if (!ALLOWED_PROFILE_PHOTO_TYPES.has(photo.type)) {
    redirect(`${returnTo}?settings=profile-photo-invalid`);
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: userError
  } = await supabase.auth.getUser();

  if (userError || !user) {
    redirect("/login");
  }

  try {
    const extension = getProfilePhotoExtension(photo);
    const objectPath = `profiles/${user.id}/${Date.now()}-${randomUUID()}.${extension}`;
    const buffer = Buffer.from(await photo.arrayBuffer());

    let publicUrl = "";
    let uploadResult = await supabase.storage.from(PROFILE_PHOTOS_BUCKET).upload(objectPath, buffer, {
      contentType: photo.type,
      cacheControl: "3600",
      upsert: false
    });

    if (uploadResult.error) {
      const admin = await ensureProfilePhotosBucket();
      const adminUploadResult = await admin.storage.from(PROFILE_PHOTOS_BUCKET).upload(objectPath, buffer, {
        contentType: photo.type,
        cacheControl: "3600",
        upsert: true
      });

      if (adminUploadResult.error) {
        throw adminUploadResult.error;
      }

      publicUrl = admin.storage.from(PROFILE_PHOTOS_BUCKET).getPublicUrl(objectPath).data.publicUrl;
    } else {
      publicUrl = supabase.storage.from(PROFILE_PHOTOS_BUCKET).getPublicUrl(objectPath).data.publicUrl;
    }

    const { error: updateError } = await supabase.rpc("update_own_profile_photo", {
      profile_image_input: publicUrl
    });

    if (updateError) {
      const admin = createSupabaseAdminClient();
      const { error: adminUpdateError } = await admin
        .from("profiles")
        .update({ profile_image: publicUrl })
        .eq("id", user.id);

      if (adminUpdateError) {
        throw adminUpdateError;
      }
    }
  } catch {
    redirect(`${returnTo}?settings=profile-photo-failed`);
  }

  revalidatePath(returnTo);
  redirect(`${returnTo}?settings=profile-photo-updated`);
}

/** Any authenticated user triggers a password-reset email to their own address (delegates to `requestPasswordResetEmail`). */
export async function sendPasswordResetFromSettingsAction(formData: FormData) {
  const returnTo = getSafeReturnPath(formData.get("returnTo"));
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: userError
  } = await supabase.auth.getUser();

  if (userError || !user?.email) {
    redirect(`${returnTo}?settings=reset-email-failed`);
  }

  const result = await requestPasswordResetEmail(user.email);

  if (!result.ok) {
    redirect(`${returnTo}?settings=reset-email-failed`);
  }

  redirect(`${returnTo}?settings=reset-email-sent`);
}

const GENDER_VALUES = ["female", "male", "non_binary", "prefer_not_to_say"];

/**
 * Any authenticated user saves their own optional personal details (gender, birthdate, mobile
 * number, city) into `profile_personal_details`. RLS limits the row to the signed-in user.
 */
export async function updateOwnPersonalDetailsAction(formData: FormData) {
  const returnTo = getSafeReturnPath(formData.get("returnTo"));
  const gender = String(formData.get("gender") ?? "").trim();
  const birthdate = String(formData.get("birthdate") ?? "").trim();
  const mobileNumber = String(formData.get("mobileNumber") ?? "").trim();
  const nationality = String(formData.get("nationality") ?? "").trim();
  const street = String(formData.get("street") ?? "").trim();
  const postalCode = String(formData.get("postalCode") ?? "").trim();
  const city = String(formData.get("city") ?? "").trim();
  const country = String(formData.get("country") ?? "").trim();

  if (gender && !GENDER_VALUES.includes(gender)) {
    redirect(`${returnTo}?settings=personal-details-invalid`);
  }
  if (nationality.length > 80 || street.length > 120 || postalCode.length > 16 || country.length > 80) {
    redirect(`${returnTo}?settings=personal-details-invalid`);
  }
  if (birthdate && (!/^\d{4}-\d{2}-\d{2}$/.test(birthdate) || new Date(birthdate) > new Date())) {
    redirect(`${returnTo}?settings=personal-details-invalid`);
  }
  if (mobileNumber && !/^\+?[0-9 ()-]{6,24}$/.test(mobileNumber)) {
    redirect(`${returnTo}?settings=personal-details-invalid`);
  }
  if (city.length > 80) {
    redirect(`${returnTo}?settings=personal-details-invalid`);
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: userError
  } = await supabase.auth.getUser();

  if (userError || !user) {
    redirect("/login");
  }

  const { error } = await supabase.from("profile_personal_details").upsert(
    {
      user_id: user.id,
      gender: gender || null,
      birthdate: birthdate || null,
      mobile_number: mobileNumber || null,
      nationality: nationality || null,
      street: street || null,
      postal_code: postalCode || null,
      city: city || null,
      country: country || null,
      updated_at: new Date().toISOString()
    },
    { onConflict: "user_id" }
  );

  if (error) {
    console.error("[updateOwnPersonalDetailsAction] upsert failed", error.message);
    redirect(`${returnTo}?settings=personal-details-failed`);
  }

  revalidatePath(returnTo);
  redirect(`${returnTo}?settings=personal-details-updated`);
}
