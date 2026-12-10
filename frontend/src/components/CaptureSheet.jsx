// The capture sheet implements the sub-minute flows of spec 5.2: number pad
// pre-focused, camera pre-set, Done disabled until the evidence policy is
// satisfiable, Skip and Problem always one tap away and always cheaper than
// silence (spec 4.3).
import React, { useEffect, useMemo, useState } from "react";
import { reportDone, requestSkip, flagProblem, evidenceReady, attachToTask, SKIP_REASONS } from "../lib/capture.js";
import Attachments from "./Attachments.jsx";
import SheetClose from "./SheetClose.jsx";
import { metaGet } from "../lib/db.js";
import { today, sprayProblem, windowText } from "../lib/weather.js";
import { tr, taskTitle, taskStep, fieldLabel, fmtDateTime } from "../lib/i18n.js";

export default function CaptureSheet({ instance, onClose, showCodes }) {
  const policy = useMemo(
    () => instance.params?.evidence_policy_resolved || instance.template_evidence_policy || { classes: ["E0"] },
    [instance]);
  const [fields, setFields] = useState({});
  const [mediaItems, setMediaItems] = useState([]);
  const [mode, setMode] = useState("capture"); // capture | skip | problem
  const [skipReason, setSkipReason] = useState(SKIP_REASONS[0]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [lastValues, setLastValues] = useState(null);
  const [rainAhead, setRainAhead] = useState(null);
  const [sprayNote, setSprayNote] = useState(null);

  const isSpray = policy.vim_profile === "spray_scene" || policy.inventory_out;

  useEffect(() => {
    (async () => {
      // AgriWebb pattern: show the previous entry beside each field.
      const lv = (await metaGet("last_values")) || {};
      setLastValues(lv[instance.template_code] || null);
      // Agworld pattern: warn before spraying in the wrong conditions (wind,
      // heat, rain before it dries) or into forecast rain.
      if (isSpray) {
        const w = await metaGet("weather");
        const t = today(w);
        const problem = t && sprayProblem(t.at, t.hours);
        if (problem) setSprayNote(`${tr("Not a good time to spray: {why}.", { why: tr(problem) })}${t.windows.length ? ` ${tr("Better {times}.", { times: t.windows.map(windowText).join(tr(" or ")) })}` : ""}`);
        const wet = (w?.daily || []).slice(0, 2).find((d) => d.rain_mm >= 5 && d.prob_pct >= 50);
        if (wet) setRainAhead(wet);
      }
    })();
  }, [instance.template_code, isSpray]);

  const photos = mediaItems.filter((m) => m.kind === "photo").length;
  const videos = mediaItems.filter((m) => m.kind === "video").length;
  const voices = mediaItems.filter((m) => m.kind === "audio").length;
  const ready = evidenceReady(policy, { fields, photos, videos, voices });
  const isOpen = ["released", "acknowledged", "in_progress"].includes(instance.state);

  async function submitDone() {
    setBusy(true);
    await reportDone(instance, { fields, mediaItems });
    onClose();
  }
  async function submitSkip() {
    setBusy(true);
    await requestSkip(instance, skipReason, note);
    onClose();
  }
  async function submitProblem() {
    setBusy(true);
    const voice = mediaItems.find((m) => m.kind === "audio");
    await flagProblem(instance, "other", note, voice);
    const rest = mediaItems.filter((m) => m !== voice);
    if (rest.length) await attachToTask(instance, rest);
    onClose();
  }
  async function submitExtra() {
    setBusy(true);
    await attachToTask(instance, mediaItems);
    onClose();
  }

  const needsPhoto = policy.classes?.includes("E2") || policy.classes?.includes("E3") || policy.any_of?.includes("E2");
  const needsVideo = policy.classes?.includes("E4");
  const needsVoice = policy.classes?.includes("E5");
  const photoMin = policy.photo_min ?? (policy.classes?.includes("E3") ? 2 : needsPhoto ? 1 : 0);

  // What still stands between the person and Done, in plain words.
  const missing = [
    photos < photoMin && tr(photoMin - photos > 1 ? "add {n} photos" : "add a photo", { n: photoMin - photos }),
    needsVideo && !videos && tr("add a video"),
    needsVoice && !voices && tr("add a voice note"),
  ].filter(Boolean).join(", ") || tr("fill in the numbers");
  // − / + start from the last recorded value when the field is empty.
  const step = (f, d) => {
    const cur = fields[f.key] !== undefined && fields[f.key] !== "" ? Number(fields[f.key]) : Number(lastValues?.fields?.[f.key] ?? 0);
    setFields({ ...fields, [f.key]: String(Math.max(0, (Number.isNaN(cur) ? 0 : cur) + d)) });
  };

  return (
    <div className="sheet" onClick={onClose}>
      <div className="panel" onClick={(e) => e.stopPropagation()}>
        <SheetClose onClose={onClose} />
        <h2>{taskTitle(instance)}</h2>
        {(showCodes || instance.params?.litres) && (
          <div className="code">
            {showCodes && `${instance.template_code} · ${instance.priority}`}
            {instance.params?.litres ? `${showCodes ? " · " : ""}${instance.params.minutes} min · ${instance.params.litres} L` : ""}
          </div>
        )}

        {instance.params?.basis?.method === "water_balance" && (
          <div className="instructions">
            {tr("Replacing {mm} mm of a {deficit} mm soil-water deficit (worked out from the weather and rain).",
              { mm: instance.params.basis.replacing_mm, deficit: instance.params.basis.deficit_mm })}
          </div>
        )}

        {instance.retake_reason && <div className="retake">{tr("Sent back:")} {instance.retake_reason}</div>}

        {instance.params?.rotation?.last_product && isOpen && (
          <div className="retake">
            {tr("Last fall armyworm spray:")} {instance.params.rotation.last_product}
            {instance.params.rotation.last_irac_group ? ` (${tr("group {g}", { g: instance.params.rotation.last_irac_group })})` : ""}.
            {" "}{tr("Use a different group")}
            {instance.params.rotation.use_instead?.length
              ? `: ${instance.params.rotation.use_instead.filter((o) => o.in_stock).map((o) => `${o.product} (${tr("group {g}", { g: o.irac_group })})`).join(tr(" or ")) || tr("none in stock, ask the owner")}`
              : ""}.
          </div>
        )}

        {sprayNote && isOpen && <div className="retake">{sprayNote}</div>}
        {rainAhead && isOpen && (
          <div className="retake">
            {tr("Rain forecast ({mm} mm, {pct}%) within 24–48 h: the spray may wash off. Consider waiting.",
              { mm: rainAhead.rain_mm, pct: rainAhead.prob_pct })}
          </div>
        )}

        {(instance.instructions || []).length > 0 && (
          <div className="instructions">
            {(instance.instructions || []).map((s, i) => <div key={i}>{taskStep(instance, i, s.text)}</div>)}
          </div>
        )}

        {!isOpen && <TaskRecord instance={instance} policy={policy} />}
        {["done_reported", "needs_review", "blocked", "skip_pending"].includes(instance.state) && (
          <>
            <div className="section-title">{tr("Add more evidence")}</div>
            <Attachments items={mediaItems} setItems={setMediaItems} taskCode={instance.template_code} />
            {mediaItems.length > 0 && (
              <button className="btn primary block" disabled={busy} onClick={submitExtra}>
                {busy ? tr("Saving…") : tr("Add {n} to this task", { n: mediaItems.length })}
              </button>
            )}
          </>
        )}

        {isOpen && mode === "capture" && (
          <>
            {(policy.fields || []).map((f) => (
              <div className="field" key={f.key}>
                <label>
                  {fieldLabel(instance.template_code, f.key, f.label || f.key)}{f.unit ? ` (${f.unit})` : ""}
                  {lastValues?.fields?.[f.key] !== undefined && (
                    <span className="last-hint"> · {tr("last:")} {String(lastValues.fields[f.key])}</span>
                  )}
                </label>
                {f.type === "choice" ? (
                  <select value={fields[f.key] || ""} onChange={(e) => setFields({ ...fields, [f.key]: e.target.value })}>
                    <option value="">—</option>
                    {f.options.map((o) => <option key={o} value={o}>{tr(o)}</option>)}
                  </select>
                ) : f.type === "number" ? (
                  // Big − / + for gloved hands; the last value is the starting hint.
                  <div className="stepper">
                    <button type="button" aria-label={`${tr("Less")} ${f.label || f.key}`} onClick={() => step(f, -1)}>−</button>
                    <input type="number" inputMode="decimal" value={fields[f.key] ?? ""}
                      placeholder={lastValues?.fields?.[f.key] !== undefined ? `${tr("last:")} ${lastValues.fields[f.key]}` : f.unit || ""}
                      onChange={(e) => setFields({ ...fields, [f.key]: e.target.value })} />
                    <button type="button" aria-label={`${tr("More")} ${f.label || f.key}`} onClick={() => step(f, 1)}>+</button>
                  </div>
                ) : (
                  <input type="text" value={fields[f.key] ?? ""} onChange={(e) => setFields({ ...fields, [f.key]: e.target.value })} />
                )}
              </div>
            ))}

            <div className="field">
              <label>
                {tr("Evidence")}
                {photoMin > 0 && ` · ${tr("photo")} ${photos}/${photoMin}${policy.pair ? ` (${tr("before and after")})` : ""}`}
                {needsVideo && ` · ${tr("video")} ${videos}/1`}
                {needsVoice && ` · ${tr("voice note")} ${voices}/1`}
                {!photoMin && !needsVideo && !needsVoice && ` (${tr("optional")})`}
              </label>
              <Attachments items={mediaItems} setItems={setMediaItems} taskCode={instance.template_code}
                need={{ photo: photos < photoMin, video: needsVideo && !videos, voice: needsVoice && !voices }} />
            </div>

            <button className="btn primary block" disabled={!ready || busy} onClick={submitDone}>
              {busy ? tr("Saving…") : ready ? tr("Done") : `${tr("To finish:")} ${missing}`}
            </button>

            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <button className="btn warn" style={{ flex: 1 }} onClick={() => setMode("skip")}>{tr("Skip…")}</button>
              <button className="btn danger" style={{ flex: 1 }} onClick={() => setMode("problem")}>{tr("Problem…")}</button>
            </div>
          </>
        )}

        {isOpen && mode === "skip" && (
          <>
            <div className="field">
              <label>{tr("Why is it skipped?")}</label>
              <select value={skipReason} onChange={(e) => setSkipReason(e.target.value)}>
                {SKIP_REASONS.map((r) => <option key={r} value={r}>{tr(r)}</option>)}
              </select>
            </div>
            <div className="field">
              <label>{tr("Note (optional)")}</label>
              <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
            <button className="btn warn block" disabled={busy} onClick={submitSkip}>{tr("Request skip")}</button>
            <button className="btn ghost block" onClick={() => setMode("capture")}>{tr("Back")}</button>
          </>
        )}

        {isOpen && mode === "problem" && (
          <>
            <div className="field">
              <label>{tr("What is wrong?")}</label>
              <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)}
                placeholder={tr("Describe the problem, or record a voice note…")} />
            </div>
            <Attachments items={mediaItems} setItems={setMediaItems} taskCode={instance.template_code} />
            <button className="btn danger block" disabled={busy} onClick={submitProblem}>{tr("Flag problem")}</button>
            <button className="btn ghost block" onClick={() => setMode("capture")}>{tr("Back")}</button>
          </>
        )}
      </div>
    </div>
  );
}

// Any task can be opened, finished or not: closed ones show their status in
// plain words and what was recorded.
const STATUS = {
  done_reported: "Reported done. An owner or task manager will check it.",
  needs_review: "Reported done, waiting for a check.",
  skip_pending: "Skip asked, waiting for an owner or task manager.",
  blocked: "Problem reported.",
  verified_closed: "Done and checked.",
  skipped: "Skipped.",
  missed: "Missed: nothing was reported in time.",
  expired: "No longer needed (cancelled by a rule, e.g. rain).",
  cancelled: "Cancelled.",
  superseded: "Replaced by a newer task.",
  rejected_reopened: "Sent back to be done again.",
};

function TaskRecord({ instance, policy }) {
  const s = instance.evidence_summary || {};
  const labels = Object.fromEntries((policy.fields || []).map((f) => [f.key, `${fieldLabel(instance.template_code, f.key, f.label || f.key)}${f.unit ? ` (${f.unit})` : ""}`]));
  const fields = Object.entries(s.fields || {}).filter(([, v]) => v !== "" && v !== null && v !== undefined);
  const media = [[s.photo_count, "photo", "photos"], [s.video_count, "video", "videos"], [s.voice_count, "voice note", "voice notes"]]
    .filter(([n]) => n).map(([n, one, many]) => `${n} ${tr(n > 1 ? many : one)}`);
  const when = fmtDateTime;
  return (
    <div className="card">
      <div className="kv"><span>{tr("Status")}</span><b>{STATUS[instance.state] ? tr(STATUS[instance.state]) : instance.state.replaceAll("_", " ")}</b></div>
      {instance.due_at && <div className="kv"><span>{tr("Due")}</span><b>{when(instance.due_at)}</b></div>}
      {instance.closed_at && <div className="kv"><span>{tr("Closed")}</span><b>{when(instance.closed_at)}</b></div>}
      {fields.map(([k, v]) => <div className="kv" key={k}><span>{labels[k] || k.replaceAll("_", " ")}</span><b>{String(v)}</b></div>)}
      {media.length > 0 && <div className="kv"><span>{tr("Evidence")}</span><b>{media.join(", ")}</b></div>}
      {!fields.length && !media.length && <p className="evidence-note" style={{ textAlign: "left" }}>{tr("Nothing was recorded on this task.")}</p>}
    </div>
  );
}
