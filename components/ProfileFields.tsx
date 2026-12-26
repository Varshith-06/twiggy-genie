"use client";
import { useState } from "react";

export type ProfileValues = { diet: string; allergens: string[]; city: string; area: string; address: string; budget: number };
const DIETS = [["veg", "Veg"], ["jain", "Jain"], ["eggetarian", "Veg + egg"], ["nonveg", "Non-veg"]];

export function ProfileFields({ cities, allergens, start }: { cities: Record<string, string[]>; allergens: string[]; start: ProfileValues }) {
  const [city, setCity] = useState(start.city);
  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="mb-1.5 font-bold">What do you eat?</legend>
        <div className="flex flex-wrap gap-2">
          {DIETS.map(([v, label]) => (
            <label key={v} className="btn-soft has-checked:border-leaf has-checked:bg-leaf-soft">
              <input type="radio" name="diet" value={v} defaultChecked={v === start.diet} className="accent-leaf" />{label}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-1.5 font-bold">Any allergies?</legend>
        <p className="mb-2 text-sm text-cocoa">Genie can never add a dish containing these.</p>
        <div className="flex flex-wrap gap-2">
          {allergens.map((a) => (
            <label key={a} className="btn-soft capitalize has-checked:border-chilli has-checked:bg-chilli-soft">
              <input type="checkbox" name="allergens" value={a} defaultChecked={start.allergens.includes(a)} className="accent-chilli" />{a.replace("_", " ")}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="font-bold">City
          <select name="city" value={city} onChange={(e) => setCity(e.target.value)} className="field mt-1 font-normal">
            {Object.keys(cities).map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className="font-bold">Area
          <select name="area" key={city} defaultValue={city === start.city ? start.area : undefined} className="field mt-1 font-normal">
            {cities[city].map((a) => <option key={a}>{a}</option>)}
          </select>
        </label>
        <label className="font-bold">Flat and street
          <input name="address" required maxLength={200} defaultValue={start.address} autoComplete="street-address" className="field mt-1 font-normal" />
        </label>
        <label className="font-bold">Usual budget (₹)
          <input name="budget" type="number" min={50} max={100000} required defaultValue={start.budget} className="field mt-1 font-normal" />
        </label>
      </div>
    </div>
  );
}

export const readProfile = (f: FormData) => ({ ...Object.fromEntries(f), allergens: f.getAll("allergens") });
