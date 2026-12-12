// slots.js — compute available time slots for a business on a given date.
const DOW = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

function toMin(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}
function toHHMM(min) {
  const h = String(Math.floor(min / 60)).padStart(2, "0");
  const m = String(min % 60).padStart(2, "0");
  return `${h}:${m}`;
}

// Returns array of "HH:MM" slots that are free for a service of `minutes` length.
export function availableSlots(business, dateStr, minutes) {
  const d = new Date(dateStr + "T00:00:00");
  if (isNaN(d)) return [];
  const day = DOW[d.getDay()];
  const window = business.hours?.[day];
  if (!window) return []; // closed that day

  const step = Math.max(15, Number(minutes) || 30);
  const open = toMin(window.open);
  const close = toMin(window.close);
  const taken = new Set(
    business.bookings.filter((b) => b.date === dateStr).map((b) => b.time)
  );

  const out = [];
  for (let t = open; t + step <= close; t += step) {
    const label = toHHMM(t);
    if (!taken.has(label)) out.push(label);
  }
  return out;
}
