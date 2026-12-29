"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import type { DeliveryZone } from "./actions";
import styles from "./shop.module.css";

const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es").trim();
const money = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });
const feeLabel = (fee: number) => Number(fee) === 0 ? "Envío gratis" : money.format(Number(fee));

export function DeliveryZonePicker({ zones, onSelectionChange }: { zones: DeliveryZone[]; onSelectionChange?: (zone: DeliveryZone | null) => void }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const selected = zones.find(zone => zone.id === selectedId);
  const matching = zones.filter(zone => normalize(zone.name).includes(normalize(query)));

  function select(zone: DeliveryZone) {
    setSelectedId(zone.id);
    onSelectionChange?.(zone);
    setQuery(zone.name);
    setOpen(false);
    setActive(-1);
    input.current?.setCustomValidity("");
  }

  function handleKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") { setOpen(false); setActive(-1); return; }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!matching.length) return;
      event.preventDefault();
      setOpen(true);
      const next = event.key === "ArrowDown" ? Math.min(active + 1, matching.length - 1) : Math.max(active - 1, 0);
      setActive(next);
      document.getElementById(id + "-option-" + next)?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter" && open && active >= 0 && matching[active]) {
      event.preventDefault();
      select(matching[active]);
    }
  }

  return <fieldset className={styles.zonePicker}>
    <legend>Zona de entrega</legend>
    <div className={styles.zoneCombobox}>
      <label htmlFor={id}>Busca y selecciona tu barrio</label>
      <input id={id} ref={input} type="text" role="combobox" autoComplete="off" required
        aria-autocomplete="list" aria-expanded={open && matching.length > 0}
        aria-controls={id + "-list"} aria-activedescendant={open && active >= 0 ? id + "-option-" + active : undefined}
        placeholder="Escribe tu barrio o zona" value={query}
        onFocus={() => { setOpen(true); setActive(-1); }}
        onBlur={() => { setOpen(false); setActive(-1); }}
        onKeyDown={handleKey}
        onChange={event => {
          const value = event.target.value;
          const exact = zones.find(zone => normalize(zone.name) === normalize(value));
          setQuery(value); setSelectedId(exact?.id ?? ""); onSelectionChange?.(exact ?? null); setOpen(true); setActive(-1);
          event.target.setCustomValidity(value && !exact ? "Selecciona una zona de las sugerencias." : "");
        }}/>
      {open && matching.length > 0 && <ul id={id + "-list"} role="listbox" className={styles.zoneOptions}>
        {matching.map((zone, index) => <li id={id + "-option-" + index} key={zone.id} role="option"
          aria-selected={index === active} className={index === active ? styles.zoneOptionActive : ""}
          onMouseDown={event => event.preventDefault()} onClick={() => select(zone)}>
          <span>{zone.name}</span><small>{feeLabel(zone.fee)}</small>
        </li>)}
      </ul>}
      <input type="hidden" name="zoneId" value={selectedId}/>
    </div>
    <small aria-live="polite">{selected ? `Domicilio para ${selected.name} · ${feeLabel(selected.fee)}` : query && !matching.length ? "No encontramos esa zona. Prueba con otro nombre." : "Escribe y selecciona una sugerencia."}</small>
  </fieldset>;
}
