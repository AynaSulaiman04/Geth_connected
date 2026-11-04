"use client";

import { KeyRound, Save, UploadCloud } from "lucide-react";
import { useTranslations } from "next-intl";
import { sendPasswordResetFromSettingsAction, updateOwnPersonalDetailsAction, updateOwnProfileNameAction, updateOwnProfilePhotoAction } from "@/app/actions/accountSettings";
import { ProfilePhotoUploadField } from "@/components/ProfilePhotoUploadField";
import { Alert } from "@/components/ui/Alert";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Field, FieldGrid, Input, Select } from "@/components/ui/Fields";
import { Panel } from "@/components/ui/Panel";

function getSettingsMessage(t: (key: string) => string, code?: string) {
  switch (code) {
    case "profile-updated":
      return { tone: "success", copy: t("profileUpdated") };
    case "profile-photo-updated":
      return { tone: "success", copy: t("profilePhotoUpdated") };
    case "personal-details-updated":
      return { tone: "success", copy: t("personalDetailsUpdated") };
    case "personal-details-invalid":
      return { tone: "error", copy: t("personalDetailsInvalid") };
    case "personal-details-failed":
      return { tone: "error", copy: t("personalDetailsFailed") };
    case "reset-email-sent":
      return { tone: "success", copy: t("resetEmailSent") };
    case "first-name-required":
      return { tone: "error", copy: t("firstNameRequired") };
    case "profile-photo-required":
      return { tone: "error", copy: t("profilePhotoRequired") };
    case "profile-photo-invalid":
      return { tone: "error", copy: t("profilePhotoInvalid") };
    case "profile-photo-too-large":
      return { tone: "error", copy: t("profilePhotoTooLarge") };
    case "profile-photo-failed":
      return { tone: "error", copy: t("profilePhotoFailed") };
    case "profile-update-failed":
      return { tone: "error", copy: t("profileUpdateFailed") };
    case "reset-email-failed":
      return { tone: "error", copy: t("resetEmailFailed") };
    default:
      return null;
  }
}

export type PersonalDetails = {
  gender: string | null;
  birthdate: string | null;
  mobileNumber: string | null;
  nationality: string | null;
  street: string | null;
  postalCode: string | null;
  city: string | null;
  country: string | null;
};

export function AccountSettingsPanel({
  personalDetails,
  email,
  firstName,
  lastName,
  profileImageUrl,
  returnTo,
  statusCode
}: {
  /** When provided, shows the optional personal-details form (gender, birthdate, mobile, city). */
  personalDetails?: PersonalDetails | null;
  email: string;
  firstName: string;
  lastName: string;
  profileImageUrl?: string | null;
  returnTo: string;
  statusCode?: string;
}) {
  const t = useTranslations("accountSettings");
  const message = getSettingsMessage(t, statusCode);
  const initials = `${firstName[0] ?? ""}${lastName[0] ?? ""}`.toUpperCase() || "GU";

  return (
    <Panel title={t("title")} description={t("subtitle")} className="lp-settings">
      {message ? (
        <div className="lp-mb">
          <Alert tone={message.tone === "success" ? "success" : "error"}>{message.copy}</Alert>
        </div>
      ) : null}

      <form action={updateOwnProfilePhotoAction} className="lp-settings-block">
        <input type="hidden" name="returnTo" value={returnTo} />
        <div className="lp-profile-head" style={{ marginBottom: 18 }}>
          <Avatar size="xl" name={`${firstName} ${lastName}`} initials={initials} imageUrl={profileImageUrl} />
          <div>
            <b style={{ fontWeight: 500 }}>{t("profilePhoto")}</b>
            <p className="lp-hint" style={{ fontSize: 14.5, marginTop: 4 }}>{t("profilePhotoCopy")}</p>
          </div>
        </div>
        <ProfilePhotoUploadField />
        <div style={{ marginTop: 16 }}>
          <Button type="submit" variant="ghost" size="sm" icon={<UploadCloud />}>
            {t("uploadPhoto")}
          </Button>
        </div>
      </form>

      <form action={updateOwnProfileNameAction} className="lp-settings-block">
        <input type="hidden" name="returnTo" value={returnTo} />
        <FieldGrid>
          <Field label={t("firstName")} htmlFor="settings-first-name">
            <Input id="settings-first-name" name="firstName" defaultValue={firstName} required />
          </Field>
          <Field label={t("lastName")} htmlFor="settings-last-name">
            <Input id="settings-last-name" name="lastName" defaultValue={lastName} required />
          </Field>
        </FieldGrid>
        <div style={{ marginTop: 18 }}>
          <Button type="submit" size="sm" icon={<Save />}>
            {t("saveName")}
          </Button>
        </div>
      </form>

      {personalDetails !== undefined ? (
        <form action={updateOwnPersonalDetailsAction} className="lp-settings-block">
          <input type="hidden" name="returnTo" value={returnTo} />
          <b style={{ fontWeight: 500 }}>{t("personalDetails")}</b>
          <p className="lp-hint" style={{ fontSize: 14.5, margin: "4px 0 16px" }}>{t("personalDetailsCopy")}</p>
          <FieldGrid>
            <Field label={t("gender")} htmlFor="settings-gender">
              <Select id="settings-gender" name="gender" defaultValue={personalDetails?.gender ?? ""}>
                <option value="">{t("genderUnset")}</option>
                <option value="female">{t("genderFemale")}</option>
                <option value="male">{t("genderMale")}</option>
                <option value="non_binary">{t("genderNonBinary")}</option>
                <option value="prefer_not_to_say">{t("genderPreferNot")}</option>
              </Select>
            </Field>
            <Field label={t("birthdate")} htmlFor="settings-birthdate">
              <Input id="settings-birthdate" name="birthdate" type="date" defaultValue={personalDetails?.birthdate ?? ""} />
            </Field>
            <Field label={t("mobileNumber")} htmlFor="settings-mobile">
              <Input id="settings-mobile" name="mobileNumber" type="tel" autoComplete="tel" placeholder="+31 6 12345678" defaultValue={personalDetails?.mobileNumber ?? ""} />
            </Field>
            <Field label={t("nationality")} htmlFor="settings-nationality">
              <Input id="settings-nationality" name="nationality" maxLength={80} defaultValue={personalDetails?.nationality ?? ""} />
            </Field>
            <Field label={t("street")} htmlFor="settings-street">
              <Input id="settings-street" name="street" autoComplete="street-address" maxLength={120} defaultValue={personalDetails?.street ?? ""} />
            </Field>
            <Field label={t("postalCode")} htmlFor="settings-postal">
              <Input id="settings-postal" name="postalCode" autoComplete="postal-code" maxLength={16} defaultValue={personalDetails?.postalCode ?? ""} />
            </Field>
            <Field label={t("city")} htmlFor="settings-city">
              <Input id="settings-city" name="city" autoComplete="address-level2" maxLength={80} defaultValue={personalDetails?.city ?? ""} />
            </Field>
            <Field label={t("country")} htmlFor="settings-country">
              <Input id="settings-country" name="country" autoComplete="country-name" maxLength={80} defaultValue={personalDetails?.country ?? ""} />
            </Field>
          </FieldGrid>
          <div style={{ marginTop: 18 }}>
            <Button type="submit" size="sm" icon={<Save />}>
              {t("savePersonalDetails")}
            </Button>
          </div>
        </form>
      ) : null}

      <form action={sendPasswordResetFromSettingsAction} className="lp-settings-block">
        <input type="hidden" name="returnTo" value={returnTo} />
        <input type="hidden" name="email" value={email} />
        <b style={{ fontWeight: 500 }}>{t("passwordReset")}</b>
        <p className="lp-hint" style={{ fontSize: 14.5, margin: "4px 0 16px" }}>{t("passwordResetCopy")}</p>
        <Button type="submit" variant="ghost" size="sm" icon={<KeyRound />}>
          {t("sendResetEmail")}
        </Button>
      </form>
    </Panel>
  );
}
