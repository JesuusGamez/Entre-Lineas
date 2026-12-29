"use client";

import { useState } from "react";

export function DeliveryTime({ initialDays = 0, initiallyAvailable = true }: { initialDays?: number; initiallyAvailable?: boolean }) {
  const [mode, setMode] = useState(!initiallyAvailable ? "unavailable" : initialDays > 0 ? "scheduled" : "immediate");
  return <>
    <label>Disponibilidad y entrega<select name="delivery_mode" value={mode} onChange={(event) => setMode(event.target.value)}>
      <option value="immediate">Entrega inmediata</option><option value="scheduled">Entrega por días</option><option value="unavailable">No disponible</option>
    </select></label>
    {mode === "scheduled" ? <label>Días de entrega<input type="number" name="lead_business_days" min="1" max="365" step="1" defaultValue={initialDays || 1} required/></label> : <input type="hidden" name="lead_business_days" value="0"/>}
  </>;
}
