// server.js — the whole Slotly app in one process.
//  • /mcp            → MCP server (the owner's Claude connects here)
//  • /api/...        → REST APIs used by the booking & admin pages
//  • /b/:id          → public booking page
//  • /admin/:id      → owner admin page
//  • /               → landing page
// No AI/model code anywhere in this app — that lives in the customer's Claude.
import express from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { buildMcpServer } from "./mcp.js";
import * as db from "./store.js";
import { availableSlots } from "./slots.js";
import { landingPage, bookingPage, adminPage } from "./pages.js";

const app = express();
app.use(express.json());

// Public base URL (set on the host, e.g. Render) so links in Claude are correct.
function baseUrl(req) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, "");
  const proto = req.headers["x-forwarded-proto"] || req.protocol;
  return `${proto}://${req.get("host")}`;
}

/* ---------------- MCP endpoint (stateless streamable HTTP) ---------------- */
app.post("/mcp", async (req, res) => {
  const server = buildMcpServer(baseUrl(req));
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on("close", () => { transport.close(); server.close(); });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (e) {
    if (!res.headersSent)
      res.status(500).json({ jsonrpc: "2.0", error: { code: -32603, message: "Internal error" }, id: null });
  }
});
// Stateless server: no server-initiated streaming or session teardown.
const mcpMethodNotAllowed = (_req, res) =>
  res.status(405).json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed." }, id: null });
app.get("/mcp", mcpMethodNotAllowed);
app.delete("/mcp", mcpMethodNotAllowed);

/* ---------------- Public REST API (used by booking page) ---------------- */
// Business info without the admin token.
app.get("/api/b/:id", (req, res) => {
  const b = db.getBusiness(req.params.id);
  if (!b) return res.status(404).json({ error: "not_found" });
  res.json({ id: b.id, name: b.name, type: b.type, location: b.location, services: b.services, hours: b.hours });
});

// Available slots for a date + service length.
app.get("/api/b/:id/slots", (req, res) => {
  const b = db.getBusiness(req.params.id);
  if (!b) return res.status(404).json({ error: "not_found" });
  const slots = availableSlots(b, String(req.query.date || ""), Number(req.query.minutes) || 30);
  res.json({ slots });
});

// Create a booking (what a real customer does).
app.post("/api/b/:id/book", (req, res) => {
  const { service, date, time, customer, phone } = req.body || {};
  if (!service || !date || !time || !customer)
    return res.status(400).json({ error: "missing_fields" });
  const r = db.addBooking(req.params.id, { service, date, time, customer, phone });
  if (r.error) return res.status(409).json(r);
  res.json(r);
});

/* ---------------- Admin REST API (token-protected) ---------------- */
function requireToken(req, res) {
  const b = db.getBusiness(req.params.id);
  if (!b) { res.status(404).json({ error: "not_found" }); return null; }
  const token = req.query.token || req.headers["x-admin-token"];
  if (token !== b.adminToken) { res.status(401).json({ error: "bad_token" }); return null; }
  return b;
}

app.get("/api/b/:id/admin", (req, res) => {
  const b = requireToken(req, res); if (!b) return;
  res.json(b);
});

app.post("/api/b/:id/services", (req, res) => {
  const b = requireToken(req, res); if (!b) return;
  const out = db.setServices(b.id, req.body.services || []);
  res.json(out);
});

app.post("/api/b/:id/hours", (req, res) => {
  const b = requireToken(req, res); if (!b) return;
  res.json(db.setHours(b.id, req.body.hours || b.hours));
});

app.delete("/api/b/:id/booking/:bid", (req, res) => {
  const b = requireToken(req, res); if (!b) return;
  res.json(db.deleteBooking(b.id, req.params.bid));
});

/* ---------------- Pages ---------------- */
app.get("/", (req, res) => res.type("html").send(landingPage(baseUrl(req))));
app.get("/b/:id", (req, res) => {
  const b = db.getBusiness(req.params.id);
  if (!b) return res.status(404).type("html").send("<h1>Booking page not found</h1>");
  res.type("html").send(bookingPage(b, baseUrl(req)));
});
app.get("/admin/:id", (req, res) => {
  const b = db.getBusiness(req.params.id);
  if (!b) return res.status(404).type("html").send("<h1>Business not found</h1>");
  res.type("html").send(adminPage(b, baseUrl(req)));
});

app.get("/health", (_req, res) => res.json({ ok: true }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Slotly running on :${PORT}`));
