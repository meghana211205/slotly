// mcp.js — the Model Context Protocol server.
// These are the tools the BUSINESS OWNER's own Claude calls to set up and manage
// their booking page. There is no AI model here — Slotly only stores and serves.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import * as db from "./store.js";

export function buildMcpServer(baseUrl) {
  const server = new McpServer(
    { name: "slotly", version: "1.0.0" },
    { capabilities: { tools: {} } }
  );

  const links = (b) => ({
    booking_page: `${baseUrl}/b/${b.id}`,
    admin_page: `${baseUrl}/admin/${b.id}`,
  });

  // 1 — Create a business. Returns ids, admin token, and the live links.
  server.registerTool(
    "create_business",
    {
      title: "Create a booking page",
      description:
        "Create a new live booking page for a service business (salon, clinic, tutor, coach, etc). " +
        "Returns a business_id, an admin_token, and the public booking link. " +
        "Call set_services next. Not for shops or selling physical products.",
      inputSchema: {
        name: z.string().describe("Business name, e.g. 'Glow Hair Studio'"),
        type: z.string().describe("What kind of business, e.g. 'Hair salon'"),
        location: z.string().optional().describe("City or address (optional)"),
        phone: z.string().optional().describe("Contact phone (optional)"),
      },
    },
    async ({ name, type, location, phone }) => {
      const b = db.createBusiness({ name, type, location, phone });
      const l = links(b);
      return {
        content: [
          {
            type: "text",
            text:
              `Created "${b.name}".\n\n` +
              `business_id: ${b.id}\n` +
              `admin_token: ${b.adminToken}  (keep this — needed to edit the admin page)\n\n` +
              `Public booking link: ${l.booking_page}\n` +
              `Admin page: ${l.admin_page}\n\n` +
              `Next: call set_services with business_id "${b.id}" to add what you offer, ` +
              `then set_hours for your opening times.`,
          },
        ],
      };
    }
  );

  // 2 — Set the list of services.
  server.registerTool(
    "set_services",
    {
      title: "Set services",
      description:
        "Replace the list of services shown on the booking page. Each service has a name, " +
        "a duration in minutes, and a price (use 0 for free).",
      inputSchema: {
        business_id: z.string(),
        services: z
          .array(
            z.object({
              name: z.string(),
              minutes: z.number().int().positive(),
              price: z.number().nonnegative(),
            })
          )
          .describe("The full list of services (replaces any existing list)."),
      },
    },
    async ({ business_id, services }) => {
      const b = db.setServices(business_id, services);
      if (!b) return notFound(business_id);
      return {
        content: [
          {
            type: "text",
            text:
              `Saved ${b.services.length} service(s) for "${b.name}":\n` +
              b.services
                .map((s) => `• ${s.name} — ${s.minutes} min — ${s.price ? "₹" + s.price : "Free"}`)
                .join("\n") +
              `\n\nYour page is live: ${links(b).booking_page}`,
          },
        ],
      };
    }
  );

  // 3 — Set weekly opening hours.
  server.registerTool(
    "set_hours",
    {
      title: "Set opening hours",
      description:
        "Set weekly opening hours. For each day give { open, close } in 24h 'HH:MM', " +
        "or null if closed that day. Days: mon,tue,wed,thu,fri,sat,sun.",
      inputSchema: {
        business_id: z.string(),
        hours: z
          .object({
            mon: dayHours(), tue: dayHours(), wed: dayHours(),
            thu: dayHours(), fri: dayHours(), sat: dayHours(), sun: dayHours(),
          })
          .partial(),
      },
    },
    async ({ business_id, hours }) => {
      const current = db.getBusiness(business_id);
      if (!current) return notFound(business_id);
      const merged = { ...current.hours, ...hours };
      const b = db.setHours(business_id, merged);
      return {
        content: [
          {
            type: "text",
            text:
              `Updated opening hours for "${b.name}":\n` +
              ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
                .map((d) => `${d}: ${b.hours[d] ? b.hours[d].open + "–" + b.hours[d].close : "closed"}`)
                .join("\n"),
          },
        ],
      };
    }
  );

  // 4 — Read current configuration.
  server.registerTool(
    "get_business",
    {
      title: "Get business details",
      description: "Return the current services, hours and links for a business_id.",
      inputSchema: { business_id: z.string() },
    },
    async ({ business_id }) => {
      const b = db.getBusiness(business_id);
      if (!b) return notFound(business_id);
      const l = links(b);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                name: b.name, type: b.type, location: b.location,
                services: b.services, hours: b.hours,
                booking_page: l.booking_page, admin_page: l.admin_page,
                total_bookings: b.bookings.length,
              },
              null, 2
            ),
          },
        ],
      };
    }
  );

  // 5 — List bookings the business has received.
  server.registerTool(
    "list_bookings",
    {
      title: "List bookings",
      description: "List all appointments customers have booked for a business_id.",
      inputSchema: { business_id: z.string() },
    },
    async ({ business_id }) => {
      const list = db.listBookings(business_id);
      if (list === null) return notFound(business_id);
      if (!list.length)
        return { content: [{ type: "text", text: "No bookings yet." }] };
      return {
        content: [
          {
            type: "text",
            text:
              `${list.length} booking(s):\n` +
              list
                .map((x) => `• ${x.date} ${x.time} — ${x.service} — ${x.customer}${x.phone ? " (" + x.phone + ")" : ""}`)
                .join("\n"),
          },
        ],
      };
    }
  );

  return server;
}

function dayHours() {
  return z
    .union([z.object({ open: z.string(), close: z.string() }), z.null()])
    .optional();
}
function notFound(id) {
  return {
    isError: true,
    content: [{ type: "text", text: `No business found with id "${id}". Call create_business first.` }],
  };
}
