import { PushThemaSchalter } from "@/components/mobil/push-thema";
import { mailPushSchalten } from "@/lib/aktionen/mail";

/** Push für neue Mails an diese Person an/aus (die Geräte selbst schaltet der allgemeine Push-Schalter). */
export function MailPushSchalter({ an }: { an: boolean }) {
  return <PushThemaSchalter titel="Push bei neuen Mails" an={an} aktion={mailPushSchalten} />;
}
