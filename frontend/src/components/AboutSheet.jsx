// Help and about: how to use the app, ownership, copyright, version, and the
// attributions the app's data sources require. Opened from Help in the menu
// and from the sign-in page.
import React from "react";
import { getServerUrl } from "../lib/api.js";
import SheetClose from "./SheetClose.jsx";
import { tr } from "../lib/i18n.js";

export const OWNER = "Musara Holdings LLC";
export const COPYRIGHT = `© 2026 ${OWNER}. All rights reserved.`;

export default function AboutSheet({ onClose, user }) {
  const native = !!window.Capacitor?.isNativePlatform?.();
  const server = getServerUrl() || window.location.origin;

  return (
    <div className="sheet" onClick={onClose}>
      <div className="panel about" onClick={(e) => e.stopPropagation()}>
        <SheetClose onClose={onClose} />
        <div className="about-mark">
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round">
            <path d="M11 20A7 7 0 019.8 6.9C15.5 4.9 17 3.5 19 2c1 2 2 4.5 2 8 0 5.5-4.8 10-10 10z" />
            <path d="M2 21c0-3 1.9-5.5 4.5-6.3" />
          </svg>
        </div>
        <h2>Woodlands Farm Manager</h2>
        <div className="code">Version {__APP_VERSION__}{native ? " · Android app" : " · Web app"}</div>

        <div className="section-title">{tr("Help")}</div>
        <ul className="about-text help-list">
          <li><b>{tr("Tasks")}</b>: {tr("tap a task, record the numbers and photos it asks for, then Done. It works with no signal.")}</li>
          <li><b>{tr("Notes")}</b>: {tr("anything worth recording that isn't a task, with photos, video or a voice note.")}</li>
          <li><b>{tr("Syncing")}</b>: {tr("the badge at the top shows what is waiting; tap it to see each upload and retry.")}</li>
          <li><b>Review</b> (owner and task manager): accept finished work, or send it back with a reason.</li>
          <li><b>{tr("Field Walk")}</b>: {tr("the walking and scouting tasks due today.")} <b>{tr("Logs")}</b>: {tr("everything recorded.")}</li>
        </ul>

        <div className="about-owner">
          <div className="about-owner-label">Owned by</div>
          <div className="about-owner-name">{OWNER}</div>
        </div>

        <p className="about-text">
          Woodlands Farm Manager, including its software, design, task templates and
          documentation, is the property of {OWNER} and is protected by copyright law.
          No part of it may be copied, modified or distributed without written
          permission from {OWNER}.
        </p>

        <div className="section-title">{tr("This device")}</div>
        <div className="card">
          <div className="kv"><span>Server</span><b className="about-wrap">{server}</b></div>
          {user && <div className="kv"><span>{tr("Signed in as")}</span><b className="about-wrap">{user.email}</b></div>}
          {user && <div className="kv"><span>{tr("Role")}</span><b style={{ textTransform: "capitalize" }}>{tr(user.role === "manager" ? "Task manager" : user.role === "owner" ? "Owner" : "Caretaker")}</b></div>}
        </div>

        <div className="section-title">Credits</div>
        <p className="about-text small">
          Weather forecasts by <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo.com</a>,
          licensed under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>.
          Older rainfall estimates from the <a href="https://power.larc.nasa.gov/" target="_blank" rel="noreferrer">NASA POWER</a> project.
          Typefaces DM Sans and Fraunces under the SIL Open Font License.
        </p>

        <p className="about-copyright">{COPYRIGHT}</p>
        <button type="button" className="btn ghost block" onClick={onClose}>{tr("Close")}</button>
      </div>
    </div>
  );
}
