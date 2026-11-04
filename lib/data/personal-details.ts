import type { SupabaseClient } from "@supabase/supabase-js";
import type { PersonalDetails } from "@/components/AccountSettingsPanel";

type PersonalDetailsRow = {
  gender: string | null;
  birthdate: string | null;
  mobile_number: string | null;
  nationality: string | null;
  street: string | null;
  postal_code: string | null;
  city: string | null;
  country: string | null;
};

/** The signed-in user's optional personal details; empty values if none saved yet (or the table is unavailable). */
export async function loadOwnPersonalDetails(supabase: SupabaseClient, userId: string): Promise<PersonalDetails> {
  const { data, error } = await supabase
    .from("profile_personal_details")
    .select("gender, birthdate, mobile_number, nationality, street, postal_code, city, country")
    .eq("user_id", userId)
    .maybeSingle<PersonalDetailsRow>();

  if (error) {
    console.warn("loadOwnPersonalDetails failed:", error.message);
  }

  return {
    gender: data?.gender ?? null,
    birthdate: data?.birthdate ?? null,
    mobileNumber: data?.mobile_number ?? null,
    nationality: data?.nationality ?? null,
    street: data?.street ?? null,
    postalCode: data?.postal_code ?? null,
    city: data?.city ?? null,
    country: data?.country ?? null
  };
}
