// English / Shona. The globe button switches the language for the whole app:
// screens call tr("English text") and get the Shona when it is chosen (or the
// English when no translation exists yet). Task titles and steps come from the
// server in English and are translated here by task code.
import { SN, SN_TASKS } from "./sn.js";

let lang = (() => { try { return localStorage.getItem("lang") || "en"; } catch { return "en"; } })();

export const getLang = () => lang;
export function setLang(next) {
  lang = next;
  try { localStorage.setItem("lang", next); } catch { /* private mode */ }
}

// tr("{n} of {total} done", { n: 2, total: 5 })
export function tr(en, vars) {
  const s = (lang === "sn" && SN[en]) || en;
  return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m)) : s;
}

// Task title: the template's name in Shona, keeping any detail the server
// added after it (the bed, the batch), e.g. "Irrigation shift: Homestead garden".
export function taskTitle(inst) {
  const t = lang === "sn" && SN_TASKS[inst.template_code];
  if (!t) return inst.title;
  const i = inst.title.indexOf(": ");
  const detail = i > 0 && !t.whole ? inst.title.slice(i) : "";
  return t.title + detail;
}
// Step i of a task's instructions.
export function taskStep(inst, i, en) {
  return (lang === "sn" && SN_TASKS[inst.template_code]?.steps?.[i]) || en;
}
// A task's field label (by key), e.g. "Rainfall since yesterday (mm)".
export function fieldLabel(code, key, en) {
  return (lang === "sn" && SN_TASKS[code]?.fields?.[key]) || tr(en);
}

const SN_DAYS = ["Svondo", "Muvhuro", "Chipiri", "Chitatu", "China", "Chishanu", "Mugovera"];
const SN_MONTHS = ["Ndira", "Kukadzi", "Kurume", "Kubvumbi", "Chivabvu", "Chikumi", "Chikunguru", "Nyamavhuvhu", "Gunyana", "Gumiguru", "Mbudzi", "Zvita"];

// Farm-time date text. style: "long" (Friday 13 November), "short" (13 Nov),
// "weekday" (Fri), "month" (Nov).
export function fmtDate(d, style = "short") {
  const date = typeof d === "string" && d.length === 10 ? new Date(`${d}T12:00:00+02:00`) : new Date(d);
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Harare", weekday: "long", day: "numeric", month: "long", year: "numeric" })
    .formatToParts(date).map((x) => [x.type, x.value]));
  const local = new Date(date.getTime() + 2 * 3_600_000); // Africa/Harare, UTC+2 all year
  const wd = local.getUTCDay(), mo = local.getUTCMonth();
  if (lang === "sn") {
    if (style === "long") return `${SN_DAYS[wd]} ${p.day} ${SN_MONTHS[mo]}`;
    if (style === "weekday") return SN_DAYS[wd].slice(0, 3);
    if (style === "month") return SN_MONTHS[mo].slice(0, 3);
    return `${p.day} ${SN_MONTHS[mo].slice(0, 3)}`;
  }
  if (style === "long") return `${p.weekday} ${p.day} ${p.month}`;
  if (style === "weekday") return p.weekday.slice(0, 3);
  if (style === "month") return p.month.slice(0, 3);
  return `${p.day} ${p.month.slice(0, 3)}`;
}

// "06:30" in farm time, and "13 Nov, 06:30".
export const fmtTime = (d) => new Date(d).toLocaleTimeString("en-GB", { timeZone: "Africa/Harare", hour: "2-digit", minute: "2-digit" });
export const fmtDateTime = (d, style = "short") => `${fmtDate(d, style)}, ${fmtTime(d)}`;
