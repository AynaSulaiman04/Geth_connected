/**
 * Notification and email copy for recognition events, in the recipient's language.
 * Dutch is the default (`profiles.locale` defaults to 'nl'); English is used only when the
 * recipient has chosen it. Card titles come from `title_nl` / `title` in the same language.
 */
export type NotificationLocale = "nl" | "en";

export function toNotificationLocale(value: string | null | undefined): NotificationLocale {
  return value === "en" ? "en" : "nl";
}

export function localizedCardTitle(
  card: { title: string; title_nl?: string | null },
  locale: NotificationLocale
) {
  return locale === "nl" ? card.title_nl?.trim() || card.title : card.title;
}

type Copy = { title: string; body: string };

export function claimSentCopy(locale: NotificationLocale, card: string, giverName: string): Copy {
  return locale === "nl"
    ? {
        title: "Waardering geclaimd",
        body: `Je ${card}-waardering is verzonden naar ${giverName} ter verificatie.`
      }
    : {
        title: "Recognition claimed",
        body: `Your ${card} recognition was sent to ${giverName} for verification.`
      };
}

export function approvalRequestedCopy(locale: NotificationLocale, card: string, claimerName: string): Copy {
  return locale === "nl"
    ? {
        title: "Keur een waardering goed",
        body: `${claimerName} heeft jou als gever gekozen voor een ${card}-kaart. Keur deze goed of wijs af.`
      }
    : {
        title: "Approve a recognition",
        body: `${claimerName} selected you as the giver for a ${card} card. Please approve or reject it.`
      };
}

export function receivedCopy(
  locale: NotificationLocale,
  card: string,
  giverName: string,
  acknowledgementPending: boolean
): Copy {
  if (locale === "nl") {
    return {
      title: "Waardering ontvangen",
      body: acknowledgementPending
        ? `${giverName} gaf je een ${card}-kaart. Bevestig dat je deze hebt ontvangen.`
        : `${giverName} gaf je een ${card}-kaart.`
    };
  }
  return {
    title: "Recognition received",
    body: acknowledgementPending
      ? `${giverName} gave you a ${card} card. Please acknowledge that you received it.`
      : `${giverName} gave you a ${card} card.`
  };
}

export function sentCopy(
  locale: NotificationLocale,
  card: string,
  receiverName: string,
  acknowledgementPending: boolean
): Copy {
  if (locale === "nl") {
    return {
      title: "Waardering verzonden",
      body: acknowledgementPending
        ? `Je ${card}-kaart is naar ${receiverName} gestuurd ter bevestiging.`
        : `Je ${card}-kaart is naar ${receiverName} gestuurd.`
    };
  }
  return {
    title: "Recognition sent",
    body: acknowledgementPending
      ? `Your ${card} card was sent to ${receiverName} for acknowledgement.`
      : `Your ${card} card was sent to ${receiverName}.`
  };
}

export function verifiedCopy(locale: NotificationLocale, card: string): Copy {
  return locale === "nl"
    ? { title: "Waardering goedgekeurd", body: `Je ${card}-waardering is goedgekeurd door de gever.` }
    : { title: "Recognition verified", body: `Your ${card} recognition was approved by the giver.` };
}

export function rejectedCopy(locale: NotificationLocale, card: string): Copy {
  return locale === "nl"
    ? {
        title: "Waardering afgewezen",
        body: `De gever heeft aangegeven dat hij of zij deze ${card}-kaart niet heeft verstuurd. Controleer wie je de kaart heeft gegeven en probeer het opnieuw.`
      }
    : {
        title: "Recognition rejected",
        body: `The giver said they didn't send you this ${card} card. Double-check who gave it to you and try again.`
      };
}

export function acknowledgedCopy(locale: NotificationLocale, card: string): Copy {
  return locale === "nl"
    ? { title: "Waardering bevestigd", body: `Je ${card}-kaart is bevestigd door de ontvanger.` }
    : { title: "Recognition acknowledged", body: `Your ${card} card was acknowledged by the receiver.` };
}

export function managerNoteTitle(locale: NotificationLocale, managerName: string | null) {
  if (locale === "nl") return `Notitie van ${managerName ?? "je manager"}`;
  return `Note from ${managerName ?? "your manager"}`;
}

export function recognitionEmailCopy(locale: NotificationLocale) {
  return locale === "nl"
    ? {
        subject: (giverName: string) => `${giverName} heeft je erkend op GETH®`,
        greeting: "Hoi,",
        gave: (giverName: string, card: string) => `${giverName} gaf je een ${card}-waarderingskaart op GETH®.`,
        ackHint: "Open GETH® om te bevestigen dat je deze kaart hebt ontvangen.",
        noteLabel: "Persoonlijke notitie:",
        dashboardLink: "Open je dashboard:",
        sentTo: (email: string) => `Dit bericht is verzonden naar ${email}.`,
        subtitle: "Waardering die energie geeft",
        kicker: "Waardering ontvangen",
        heading: (giverName: string, card: string) => `${giverName} gaf je ${card}`,
        lead: {
          ack: "Open GETH® om deze kaart te bevestigen en je waarderingsmomentum vast te houden.",
          done: "Een teamgenoot deelde waardering met je op GETH®."
        },
        button: "Open je dashboard",
        footerSentTo: "Verzonden naar"
      }
    : {
        subject: (giverName: string) => `${giverName} recognized you on GETH®`,
        greeting: "Hi,",
        gave: (giverName: string, card: string) => `${giverName} gave you a ${card} recognition card on GETH®.`,
        ackHint: "Please open GETH® to acknowledge that you received it.",
        noteLabel: "Personal note:",
        dashboardLink: "Open your dashboard:",
        sentTo: (email: string) => `This message was sent to ${email}.`,
        subtitle: "Recognize to energize",
        kicker: "Recognition received",
        heading: (giverName: string, card: string) => `${giverName} gave you ${card}`,
        lead: {
          ack: "Open GETH® to acknowledge this card and keep your recognition momentum going.",
          done: "Your teammate shared recognition with you on GETH®."
        },
        button: "Open your dashboard",
        footerSentTo: "Sent to"
      };
}
