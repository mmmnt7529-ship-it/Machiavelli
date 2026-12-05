"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "@/components/ui/Link";
import { refreshAccount } from "@/lib/client/account";
import { localizePath } from "@/lib/i18n/paths";
import { usePrefs } from "./providers";

/** Second step of the email link: a deliberate button press, so link scanners can't use up the token. */
export function SignInConfirm() {
  const { t, prefs } = usePrefs();
  const router = useRouter();
  const [state, setState] = useState<"idle" | "working" | "done" | "expired">("idle");

  const confirm = async () => {
    const q = new URLSearchParams(location.search);
    setState("working");
    const r = await fetch("/api/auth/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: q.get("token") ?? "" }) }).catch(() => null);
    if (!r?.ok) { setState("expired"); return; }
    setState("done");
    await refreshAccount();
    const next = q.get("next");
    router.replace(localizePath(next && /^\/(?!\/)/.test(next) ? next : "/account", prefs.locale));
  };

  return (
    <div className="card p-4 flex flex-col gap-3">
      {state === "expired" ? (
        <>
          <p role="alert" className="text-down">{t("signin.expired")}</p>
          <Link href="/account" className="btn self-start min-h-11">{t("signin.toAccount")}</Link>
        </>
      ) : state === "done" ? (
        <p role="status" className="text-up">{t("signin.done")}</p>
      ) : (
        <>
          <p className="text-text-2">{t("signin.body")}</p>
          <button className="btn btn-brand self-start min-h-11" onClick={confirm} disabled={state === "working"}>
            {state === "working" ? t("signin.working") : t("signin.confirm")}
          </button>
        </>
      )}
    </div>
  );
}
