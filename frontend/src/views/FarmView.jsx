// Farm Map: field outlines on satellite imagery, then the farm at a glance: water system with
// buffer autonomy, livestock and flocks, and the block layout. Cached for
// offline viewing like every other reference screen.
import React, { useEffect, useState } from "react";
import { apiJson } from "../lib/api.js";
import { metaGet, metaSet } from "../lib/db.js";
import PlanSection from "../components/PlanSection.jsx";
import FieldsSection from "../components/FieldsSection.jsx";
import { tr } from "../lib/i18n.js";

const STATUS_CHIP = { active: "state-verified_closed", planted: "P2", fallow: "P3", planned: "state-released", reserve: "P3",
  "to clear": "state-released", lost: "P1" };
const STATUS_LABEL = { active: "in use" };
const SPECIES_LABEL = { cattle: "Cattle", goats: "Goats", pigs: "Pigs" };

// One screen, five tabs, instead of one very long page.
const TABS = [["map", "Map"], ["plan", "Plan"], ["water", "Water"], ["stock", "Stock"], ["land", "Land"]];

export default function FarmView({ isConsole }) {
  const [data, setData] = useState(null);
  const [stale, setStale] = useState(false);
  const [tab, setTab] = useState("map");

  useEffect(() => {
    (async () => {
      const cached = await metaGet("farm_cache");
      if (cached) { setData(cached); setStale(true); }
      try {
        const fresh = await apiJson("/api/owner/farm");
        setData(fresh); setStale(false);
        await metaSet("farm_cache", fresh);
      } catch { /* offline: cached view stands */ }
    })();
  }, []);

  if (!data) return <div className="wrap"><div className="empty">{tr("Loading farm profile…")}</div></div>;
  const { farm, water, livestock, blocks } = data;
  const maxHa = Math.max(...blocks.map((b) => b.hectares));

  return (
    <div className="wrap">
      <div className="daytitle">{farm.name}</div>
      <p className="farm-sub">{farm.subdivision} · {farm.location}</p>
      {stale && <p className="evidence-note" style={{ marginBottom: 8 }}>{tr("Offline: showing the last synced data")}</p>}
      <div className="tabs-inline" role="tablist">
        {TABS.map(([k, l]) => <button type="button" role="tab" aria-selected={tab === k} key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{tr(l)}</button>)}
      </div>
      {tab === "map" && <>
      <FieldsSection isConsole={isConsole} center={farm.coordinates} />
      <div className="stat-row">
        <div className="stat"><div className="v">{farm.total_ha}</div><div className="l">{tr("hectares")}</div></div>
        <div className="stat"><div className="v">{farm.cropped_ha}</div><div className="l">{tr("cropped ha")}</div></div>
        <div className="stat"><div className="v">{livestock.totals.cattle + livestock.totals.goats + livestock.totals.pigs}</div><div className="l">{tr("head of stock")}</div></div>
      </div>

      </>}
      {tab === "plan" && <PlanSection />}
      {tab === "water" && <>
      <div className="section-title">{tr("Water system")}</div>
      <div className="card">
        {water.stored_pct !== null && (
          <div className="wb-gauge" style={{ marginTop: 2, marginBottom: 10 }}>
            <div className="track" style={{ background: "var(--b1)" }}>
              <div className="fill" style={{ width: `${Math.min(100, water.stored_pct)}%` }} />
              <div className="mad" style={{ left: `${water.low_water_trigger_pct}%` }} title={tr("Low-water line")} />
            </div>
            <div className="wb-gauge-labels">
              <span><b>{(water.stored_l / 1000).toFixed(1)} kL</b> {tr("stored")} ({water.stored_pct}%)</span>
              <span>{tr("Low-water alert at {n}%", { n: water.low_water_trigger_pct })}</span>
            </div>
          </div>
        )}
        <div className="kv"><span>{tr("Borehole delivery")}</span><b>{water.borehole_lph.toLocaleString()} L/h</b></div>
        <div className="kv"><span>{tr("Daily pumping capacity")}</span><b>{(water.daily_pump_capacity_l / 1000).toFixed(0)} kL · ~{water.pumping_hours_per_day} h</b></div>
        <div className="kv"><span>{tr("Storage pool")}</span><b>{(water.pool_volume / 1000).toFixed(0)} kL</b></div>
        <div className="kv">
          <span>{tr("Main tank (usable)")}</span>
          <b>{water.tank_usable_measured
            ? `${(water.tank_usable / 1000).toFixed(0)} kL ${tr("measured")}`
            : `${water.tank_usable_range[0] / 1000}–${water.tank_usable_range[1] / 1000} kL ${tr("estimated")}`}</b>
        </div>
        <div className="kv"><span>{tr("Peak demand")}</span><b>{(water.peak_crop_demand_l_per_day / 1000).toFixed(1)} kL {tr("crops")} + {(water.stock_water_l_per_day / 1000).toFixed(1)} kL {tr("stock")}</b></div>
        <div className="kv"><span>{tr("Pumping headroom")}</span><b>{water.pumping_headroom_pct}%</b></div>
        <div className="kv">
          <span>{tr("Days of water if the borehole stops")}</span>
          <b>{water.autonomy_days !== null ? tr("{n} days now", { n: water.autonomy_days }) : tr("{n} days when full", { n: water.full_buffer_autonomy_days })}</b>
        </div>
        {!water.tank_usable_measured && (
          <p className="evidence-note" style={{ textAlign: "left", marginTop: 8 }}>
            {tr("Tank volume is an estimate until the tank repair measures it. The low end is used for the low-water alert, so alerts come early, not late.")}
          </p>
        )}
      </div>

      </>}
      {tab === "stock" && <>
      <div className="section-title">{tr("Livestock")}</div>
      {livestock.herds.map((h) => (
        <div className="card" key={h.name}>
          <div className="row">
            <h3>{tr(SPECIES_LABEL[h.species] || h.species)} · {h.breed}</h3>
            <span className="farm-count">{h.head_count}</span>
          </div>
          <div className="meta"><span>{h.location}</span></div>
          {h.notes && <p className="farm-notes">{h.notes}</p>}
        </div>
      ))}
      {livestock.flocks.map((f) => (
        <div className="card" key={f.name}>
          <div className="row">
            <h3>{tr("Poultry")} · {f.name}</h3>
            <span className="farm-count">{f.current_count}</span>
          </div>
          <div className="meta">
            <span>{f.house}</span>
            <span>{tr(f.purpose)}</span>
            {f.age_days !== null && <span>{tr("{n} weeks old", { n: Math.floor(f.age_days / 7) })}</span>}
            <span className="chip state-released">{tr(f.stage)}</span>
          </div>
        </div>
      ))}

      </>}
      {tab === "land" && <>
      <div className="section-title">{tr("Land · {n} of {total} ha in use", { n: farm.cropped_ha, total: farm.total_ha })}</div>
      <div className="card">
        {blocks.map((b) => (
          <div className="farm-block" key={b.code}>
            <div className="farm-block-head">
              <span className="nm">{b.name}</span>
              <span className={`chip ${STATUS_CHIP[b.status] || "P3"}`}>{tr(STATUS_LABEL[b.status] || b.status)}</span>
            </div>
            <div className="farm-bar"><div style={{ width: `${(b.hectares / maxHa) * 100}%` }} data-irrigated={b.irrigated} /></div>
            <div className="farm-block-meta">
              <span><b>{b.hectares} ha</b></span>
              {b.crop && <span>{b.crop}</span>}
              {b.soil && <span>{b.soil}</span>}
              {b.plant_count && <span>{tr("{n} plants", { n: b.plant_count.toLocaleString() })}</span>}
              {b.irrigated && <span>{tr("irrigated")}</span>}
            </div>
          </div>
        ))}
      </div>
      </>}
    </div>
  );
}
