// store.js — tiny zero-dependency JSON persistence.
// One file on disk; the whole dataset lives in memory and is flushed on every write.
// Good enough for a prototype/demo; swap for Postgres/SQLite in production.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { randomUUID } from "node:crypto";

const DATA_FILE = process.env.DATA_FILE || "./data/db.json";

let db = { businesses: {} };

function load() {
  if (existsSync(DATA_FILE)) {
    try { db = JSON.parse(readFileSync(DATA_FILE, "utf8")); }
    catch { db = { businesses: {} }; }
  }
}
function flush() {
  mkdirSync(dirname(DATA_FILE), { recursive: true });
  writeFileSync(DATA_FILE, JSON.stringify(db, null, 2));
}
load();

// Short, human-friendly id (e.g. "bzk4t9")
function shortId() {
  return Math.random().toString(36).slice(2, 8);
}

export function createBusiness({ name, type, location = "", phone = "" }) {
  let id = shortId();
  while (db.businesses[id]) id = shortId();
  const adminToken = randomUUID().replace(/-/g, "").slice(0, 16);
  db.businesses[id] = {
    id,
    name,
    type,
    location,
    phone,
    adminToken,
    services: [],          // [{id, name, minutes, price}]
    hours: defaultHours(),  // { mon:{open,close}, ... } or null for closed
    bookings: [],           // [{id, service, date, time, customer, phone, createdAt}]
    createdAt: new Date().toISOString(),
  };
  flush();
  return db.businesses[id];
}

function defaultHours() {
  const h = { open: "10:00", close: "18:00" };
  return { mon: h, tue: h, wed: h, thu: h, fri: h, sat: h, sun: null };
}

export function getBusiness(id) { return db.businesses[id] || null; }

export function setServices(id, services) {
  const b = db.businesses[id];
  if (!b) return null;
  b.services = services.map((s) => ({
    id: s.id || shortId(),
    name: String(s.name),
    minutes: Number(s.minutes) || 30,
    price: Number(s.price) || 0,
  }));
  flush();
  return b;
}

export function setHours(id, hours) {
  const b = db.businesses[id];
  if (!b) return null;
  b.hours = hours;
  flush();
  return b;
}

export function updateBusiness(id, fields) {
  const b = db.businesses[id];
  if (!b) return null;
  for (const k of ["name", "type", "location", "phone"]) {
    if (fields[k] !== undefined) b[k] = fields[k];
  }
  flush();
  return b;
}

export function addBooking(id, { service, date, time, customer, phone }) {
  const b = db.businesses[id];
  if (!b) return { error: "business_not_found" };
  // prevent double-booking the same slot
  const clash = b.bookings.find((x) => x.date === date && x.time === time);
  if (clash) return { error: "slot_taken" };
  const booking = {
    id: shortId(),
    service, date, time,
    customer, phone: phone || "",
    createdAt: new Date().toISOString(),
  };
  b.bookings.push(booking);
  flush();
  return { booking };
}

export function listBookings(id) {
  const b = db.businesses[id];
  if (!b) return null;
  return [...b.bookings].sort((a, z) =>
    (a.date + a.time).localeCompare(z.date + z.time));
}

export function deleteBooking(id, bookingId) {
  const b = db.businesses[id];
  if (!b) return null;
  b.bookings = b.bookings.filter((x) => x.id !== bookingId);
  flush();
  return b;
}
