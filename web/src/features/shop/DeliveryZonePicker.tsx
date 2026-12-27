"use client";

import { useState } from "react";
import type { DeliveryZone } from "./actions";
import styles from "./shop.module.css";

const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es").trim();
const money = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });

export function DeliveryZonePicker({ zones }: { zones: DeliveryZone[] }) {
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const selected = zones.find((zone) => zone.id === selectedId);
  const matching = zones.filter((zone) => normalize(zone.name).includes(normalize(query)));
  const options = selected && !matching.some((zone) => zone.id === selected.id) ? [selected, ...matching] : matching;

  return <fieldset className={styles.zonePicker}>
    <legend>Zona de entrega</legend>
    <label>Buscar zona<input type="search" value={query} placeholder="Escribe el nombre de tu barrio o zona" onChange={(event) => {
      const value = event.target.value;
      setQuery(value);
      const exact = zones.find((zone) => normalize(zone.name) === normalize(value));
      setSelectedId(exact?.id ?? "");
    }}/></label>
    <label>Seleccionar zona<select name="zoneId" required value={selectedId} onChange={(event) => {
      const zone = zones.find((item) => item.id === event.target.value);
      setSelectedId(zone?.id ?? "");
      setQuery(zone?.name ?? "");
    }}>
      <option value="" disabled>{zones.length ? "Elige una zona de la lista" : "Zonas aún no configuradas"}</option>
      {options.map((zone) => <option key={zone.id} value={zone.id}>{zone.name} · {money.format(zone.fee)}</option>)}
    </select></label>
    <small>{selected ? `Domicilio para ${selected.name} · ${money.format(selected.fee)}` : matching.length ? "Escribe para filtrar o elige directamente de la lista." : "No encontramos esa zona. Prueba con otro nombre."}</small>
    {query && <button type="button" onClick={() => { setQuery(""); setSelectedId(""); }}>Limpiar búsqueda</button>}
  </fieldset>;
}
