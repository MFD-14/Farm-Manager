// Android app only: when a newer build is on the download page, offer it.
// Checks GitHub (public, no key) when the app opens or signal returns; the
// build number is in the release title, "Woodlands for Android (build N)".
// Tapping Update downloads the APK; Android then asks to install it over this
// version, keeping everything on the phone.
import React, { useEffect, useState } from "react";
import { isNativeShell } from "../lib/api.js";
import { tr } from "../lib/i18n.js";

const RELEASE = "https://api.github.com/repos/MFD-14/Farm-Manager/releases/tags/android-latest";
const APK = "https://github.com/MFD-14/Farm-Manager/releases/download/android-latest/woodlands.apk";
const thisBuild = Number(String(__APP_VERSION__).split(".")[2]) || 0;

export default function UpdateBanner() {
  const [latest, setLatest] = useState(0);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (!isNativeShell() || !thisBuild) return undefined;
    const check = () => fetch(RELEASE, { headers: { Accept: "application/vnd.github+json" } })
      .then((r) => (r.ok ? r.json() : null))
      .then((rel) => setLatest(Number(rel?.name?.match(/build (\d+)/)?.[1]) || 0))
      .catch(() => { /* offline: try again when signal returns */ });
    check();
    window.addEventListener("online", check);
    return () => window.removeEventListener("online", check);
  }, []);

  if (hidden || latest <= thisBuild) return null;
  return (
    <div className="update-banner" role="status">
      <span>{tr("A new version of Woodlands is ready.")}</span>
      <button type="button" className="btn primary" onClick={() => { window.location.href = APK; }}>{tr("Update")}</button>
      <button type="button" className="link-btn" onClick={() => setHidden(true)}>{tr("Later")}</button>
    </div>
  );
}
