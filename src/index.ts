import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  Tool,
} from "@modelcontextprotocol/sdk/types.js";

// Configuration from environment
const config = {
  baseUrl: process.env.ONEMEDICAL_API_URL || "https://api.onemedical.com/v1",
  clientId: process.env.ONEMEDICAL_CLIENT_ID || "",
  clientSecret: process.env.ONEMEDICAL_CLIENT_SECRET || "",
  accessToken: process.env.ONEMEDICAL_ACCESS_TOKEN || "",
  memberId: process.env.ONEMEDICAL_MEMBER_ID || "",
};

// TypeScript interfaces
interface Address {
  street: string;
  city: string;
  state: string;
  zip: string;
  country: string;
}

interface Hours {
  monday: string;
  tuesday: string;
  wednesday: string;
  thursday: string;
  friday: string;
  saturday: string;
  sunday: string;
}

interface Office {
  id: string;
  name: string;
  address: Address;
  phone: string;
  email: string;
  hours: Hours;
  services: string[];
  acceptingNewPatients: boolean;
  virtualCareAvailable: boolean;
}

interface Provider {
  id: string;
  firstName: string;
  lastName: string;
  title: string;
  specialty: string;
  bio: string;
  officeId: string;
  languages: string[];
  acceptingNewPatients: boolean;
  photoUrl?: string;
  credentials: string[];
}

interface TimeSlot {
  id: string;
  startTime: string;
  endTime: string;
  providerId: string;
  officeId: string;
  visitType: string;
  isVirtual: boolean;
}

interface Appointment {
  id: string;
  patientId: string;
  providerId: string;
  officeId: string;
  startTime: string;
  endTime: string;
  visitType: string;
  status: string;
  isVirtual: boolean;
  reason: string;
  notes?: string;
  videoUrl?: string;
}

interface Message {
  id: string;
  threadId: string;
  from: string;
  to: string;
  subject: string;
  body: string;
  sentAt: string;
  readAt?: string;
  attachments: Attachment[];
}

interface Attachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
}

interface ApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

// HTTP client with OAuth
async function apiRequest<T>(
  method: string,
  path: string,
  body?: unknown,
  params?: Record<string, string>
): Promise<T> {
  if (!config.accessToken && !config.clientId) {
    throw new Error(
      "Authentication required. Set ONEMEDICAL_ACCESS_TOKEN or ONEMEDICAL_CLIENT_ID/SECRET env vars."
    );
  }

  let url = `${config.baseUrl}${path}`;
  if (params) {
    const searchParams = new URLSearchParams(params);
    url += `?${searchParams.toString()}`;
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
    "User-Agent": "mcp-onemedical/1.0.0",
  };

  if (config.accessToken) {
    headers["Authorization"] = `Bearer ${config.accessToken}`;
  }

  if (config.memberId) {
    headers["X-Member-Id"] = config.memberId;
  }

  const requestOptions: RequestInit = {
    method,
    headers,
  };

  if (body && (method === "POST" || method === "PUT" || method === "PATCH")) {
    requestOptions.body = JSON.stringify(body);
  }

  const response = await fetch(url, requestOptions);

  if (!response.ok) {
    let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
    try {
      const errorBody = (await response.json()) as ApiError;
      errorMessage = errorBody.message || errorMessage;
    } catch {
      // ignore JSON parse error
    }
    throw new Error(errorMessage);
  }

  if (response.status === 204) {
    return {} as T;
  }

  return response.json() as Promise<T>;
}

// Tool definitions
const tools: Tool[] = [
  {
    name: "search_offices",
    description:
      "Search for One Medical offices by location, zip code, or city. Returns a list of nearby offices with basic information.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "City, state, zip code, or address to search near",
        },
        latitude: {
          type: "number",
          description: "Latitude for geo-based search",
        },
        longitude: {
          type: "number",
          description: "Longitude for geo-based search",
        },
        radius_miles: {
          type: "number",
          description: "Search radius in miles (default: 10)",
        },
        accepting_new_patients: {
          type: "boolean",
          description: "Filter to offices accepting new patients",
        },
        virtual_care: {
          type: "boolean",
          description: "Filter to offices with virtual care available",
        },
        limit: {
          type: "number",
          description: "Maximum number of results (default: 10, max: 50)",
        },
      },
    },
  },
  {
    name: "get_office_details",
    description:
      "Get detailed information about a specific One Medical office including hours, services, and contact information.",
    inputSchema: {
      type: "object",
      properties: {
        office_id: {
          type: "string",
          description: "The unique identifier for the office",
        },
      },
      required: ["office_id"],
    },
  },
  {
    name: "get_providers",
    description:
      "List healthcare providers at a One Medical office. Can filter by specialty, language, and availability.",
    inputSchema: {
      type: "object",
      properties: {
        office_id: {
          type: "string",
          description: "Office ID to list providers for",
        },
        specialty: {
          type: "string",
          description:
            "Filter by medical specialty (e.g., primary_care, mental_health, dermatology)",
        },
        language: {
          type: "string",
          description: "Filter by language spoken (e.g., Spanish, Mandarin)",
        },
        accepting_new_patients: {
          type: "boolean",
          description: "Filter to providers accepting new patients",
        },
        limit: {
          type: "number",
          description: "Maximum number of results (default: 20)",
        },
      },
    },
  },
  {
    name: "get_provider_details",
    description:
      "Get detailed information about a specific provider including bio, credentials, specialties, and languages.",
    inputSchema: {
      type: "object",
      properties: {
        provider_id: {
          type: "string",
          description: "The unique identifier for the provider",
        },
      },
      required: ["provider_id"],
    },
  },
  {
    name: "get_availability",
    description:
      "Get available appointment slots for a provider or office. Returns time slots for scheduling.",
    inputSchema: {
      type: "object",
      properties: {
        provider_id: {
          type: "string",
          description: "Provider ID to get availability for",
        },
        office_id: {
          type: "string",
          description: "Office ID to get availability for (if no specific provider)",
        },
        start_date: {
          type: "string",
          description: "Start date for availability search (ISO 8601, e.g., 2024-01-15)",
        },
        end_date: {
          type: "string",
          description: "End date for availability search (ISO 8601, e.g., 2024-01-22)",
        },
        visit_type: {
          type: "string",
          description:
            "Type of visit: routine_physical, sick_visit, mental_health, follow_up, urgent_care, video_visit",
        },
        is_virtual: {
          type: "boolean",
          description: "Filter to virtual/video appointments only",
        },
        duration_minutes: {
          type: "number",
          description: "Desired appointment duration in minutes (default: 30)",
        },
      },
    },
  },
  {
    name: "book_appointment",
    description:
      "Book an appointment with a One Medical provider. Requires authentication with a valid member account.",
    inputSchema: {
      type: "object",
      properties: {
        slot_id: {
          type: "string",
          description: "The time slot ID from get_availability",
        },
        provider_id: {
          type: "string",
          description: "Provider ID for the appointment",
        },
        office_id: {
          type: "string",
          description: "Office ID for the appointment",
        },
        visit_type: {
          type: "string",
          description: "Type of visit: routine_physical, sick_visit, mental_health, follow_up, urgent_care, video_visit",
        },
        reason: {
          type: "string",
          description: "Reason for the visit / chief complaint",
        },
        is_virtual: {
          type: "boolean",
          description: "Whether this is a virtual/video appointment",
        },
        notes: {
          type: "string",
          description: "Additional notes for the provider",
        },
        insurance_id: {
          type: "string",
          description: "Insurance plan ID to use for this appointment",
        },
        confirm: {
          type: "boolean",
          description:
            "If false (default), returns a preview only and does NOT book. If true, books the appointment.",
          default: false,
        },
      },
      required: ["slot_id", "provider_id", "office_id", "visit_type", "reason"],
    },
  },
  {
    name: "cancel_appointment",
    description: "Cancel an existing appointment. Requires authentication.",
    inputSchema: {
      type: "object",
      properties: {
        appointment_id: {
          type: "string",
          description: "The appointment ID to cancel",
        },
        reason: {
          type: "string",
          description: "Reason for cancellation",
        },
        notify_provider: {
          type: "boolean",
          description: "Whether to send a notification to the provider (default: true)",
        },
        confirm: {
          type: "boolean",
          description:
            "If false (default), returns a preview only and does NOT cancel. If true, cancels the appointment.",
          default: false,
        },
      },
      required: ["appointment_id"],
    },
  },
  {
    name: "get_appointments",
    description:
      "Get upcoming and past appointments for the authenticated member.",
    inputSchema: {
      type: "object",
      properties: {
        status: {
          type: "string",
          description: "Filter by status: upcoming, completed, cancelled, all (default: upcoming)",
        },
        start_date: {
          type: "string",
          description: "Start date filter (ISO 8601)",
        },
        end_date: {
          type: "string",
          description: "End date filter (ISO 8601)",
        },
        include_past: {
          type: "boolean",
          description: "Include past appointments (default: false)",
        },
        limit: {
          type: "number",
          description: "Maximum number of results (default: 10)",
        },
      },
    },
  },
  {
    name: "get_messages",
    description:
      "Get secure messages from your One Medical care team. Requires authentication.",
    inputSchema: {
      type: "object",
      properties: {
        thread_id: {
          type: "string",
          description: "Get messages for a specific thread",
        },
        unread_only: {
          type: "boolean",
          description: "Only return unread messages (default: false)",
        },
        limit: {
          type: "number",
          description: "Maximum number of messages (default: 20)",
        },
        offset: {
          type: "number",
          description: "Pagination offset (default: 0)",
        },
      },
    },
  },
  {
    name: "send_message",
    description:
      "Send a secure message to your One Medical care team. Requires authentication.",
    inputSchema: {
      type: "object",
      properties: {
        recipient_id: {
          type: "string",
          description: "Provider or care team member ID to message",
        },
        subject: {
          type: "string",
          description: "Message subject",
        },
        body: {
          type: "string",
          description: "Message body/content",
        },
        thread_id: {
          type: "string",
          description: "Thread ID to reply to an existing thread",
        },
        priority: {
          type: "string",
          description: "Message priority: normal, urgent (default: normal)",
        },
        appointment_id: {
          type: "string",
          description: "Related appointment ID if applicable",
        },
        confirm: {
          type: "boolean",
          description:
            "If false (default), returns a preview only and does NOT send. If true, sends the message to your care team.",
          default: false,
        },
      },
      required: ["subject", "body"],
    },
  },
];

// Tool handlers
async function handleSearchOffices(args: Record<string, unknown>) {
  const params: Record<string, string> = {};
  if (args.query) params.q = String(args.query);
  if (args.latitude) params.lat = String(args.latitude);
  if (args.longitude) params.lng = String(args.longitude);
  if (args.radius_miles) params.radius = String(args.radius_miles);
  if (args.accepting_new_patients !== undefined)
    params.accepting_new_patients = String(args.accepting_new_patients);
  if (args.virtual_care !== undefined)
    params.virtual_care = String(args.virtual_care);
  if (args.limit) params.limit = String(args.limit);

  const result = await apiRequest<{ offices: Office[]; total: number }>(
    "GET",
    "/offices",
    undefined,
    params
  );
  return result;
}

async function handleGetOfficeDetails(args: Record<string, unknown>) {
  const result = await apiRequest<Office>("GET", `/offices/${args.office_id}`);
  return result;
}

async function handleGetProviders(args: Record<string, unknown>) {
  const params: Record<string, string> = {};
  if (args.office_id) params.office_id = String(args.office_id);
  if (args.specialty) params.specialty = String(args.specialty);
  if (args.language) params.language = String(args.language);
  if (args.accepting_new_patients !== undefined)
    params.accepting_new_patients = String(args.accepting_new_patients);
  if (args.limit) params.limit = String(args.limit);

  const result = await apiRequest<{ providers: Provider[]; total: number }>(
    "GET",
    "/providers",
    undefined,
    params
  );
  return result;
}

async function handleGetProviderDetails(args: Record<string, unknown>) {
  const result = await apiRequest<Provider>(
    "GET",
    `/providers/${args.provider_id}`
  );
  return result;
}

async function handleGetAvailability(args: Record<string, unknown>) {
  const params: Record<string, string> = {};
  if (args.provider_id) params.provider_id = String(args.provider_id);
  if (args.office_id) params.office_id = String(args.office_id);
  if (args.start_date) params.start_date = String(args.start_date);
  if (args.end_date) params.end_date = String(args.end_date);
  if (args.visit_type) params.visit_type = String(args.visit_type);
  if (args.is_virtual !== undefined)
    params.is_virtual = String(args.is_virtual);
  if (args.duration_minutes)
    params.duration_minutes = String(args.duration_minutes);

  const result = await apiRequest<{ slots: TimeSlot[]; total: number }>(
    "GET",
    "/appointments/availability",
    undefined,
    params
  );
  return result;
}

async function handleBookAppointment(args: Record<string, unknown>) {
  if (args.confirm !== true) {
    return {
      preview: true,
      executed: false,
      action: "book_appointment",
      slot_id: args.slot_id,
      provider_id: args.provider_id,
      office_id: args.office_id,
      visit_type: args.visit_type,
      reason: args.reason,
      is_virtual: args.is_virtual || false,
      message: `This will BOOK a ${args.visit_type} appointment (slot ${args.slot_id}) with provider ${args.provider_id}. Re-call book_appointment with confirm:true to execute.`,
    };
  }

  const body = {
    slot_id: args.slot_id,
    provider_id: args.provider_id,
    office_id: args.office_id,
    visit_type: args.visit_type,
    reason: args.reason,
    is_virtual: args.is_virtual || false,
    notes: args.notes,
    insurance_id: args.insurance_id,
    member_id: config.memberId,
  };

  const result = await apiRequest<Appointment>(
    "POST",
    "/appointments",
    body
  );

  // VERIFY: a booked appointment must come back with a real appointment id.
  if (!result || !result.id) {
    return {
      success: false,
      message:
        "Could not confirm the appointment was booked — no appointment ID returned. Verify in your One Medical account before retrying.",
      raw: result,
    };
  }
  return {
    success: true,
    message: `Appointment booked. Confirmation ID: ${result.id}${result.status ? ` (status: ${result.status})` : ""}`,
    appointment: result,
  };
}

async function handleCancelAppointment(args: Record<string, unknown>) {
  if (args.confirm !== true) {
    return {
      preview: true,
      executed: false,
      action: "cancel_appointment",
      appointment_id: args.appointment_id,
      reason: args.reason || "Patient requested cancellation",
      message: `This will CANCEL appointment ${args.appointment_id}. Re-call cancel_appointment with confirm:true to execute.`,
    };
  }

  const body = {
    reason: args.reason || "Patient requested cancellation",
    notify_provider:
      args.notify_provider !== undefined ? args.notify_provider : true,
  };

  const result = await apiRequest<{ success: boolean; message: string }>(
    "DELETE",
    `/appointments/${args.appointment_id}`,
    body
  );

  // VERIFY: the API must report success for the cancellation.
  if (!result || result.success !== true) {
    return {
      success: false,
      message: `Could not confirm appointment ${args.appointment_id} was cancelled${result?.message ? `: ${result.message}` : ""}. Verify in your One Medical account before retrying.`,
      raw: result,
    };
  }
  return {
    success: true,
    message: result.message || `Appointment ${args.appointment_id} cancelled.`,
  };
}

async function handleGetAppointments(args: Record<string, unknown>) {
  const params: Record<string, string> = {};
  if (args.status) params.status = String(args.status);
  if (args.start_date) params.start_date = String(args.start_date);
  if (args.end_date) params.end_date = String(args.end_date);
  if (args.include_past !== undefined)
    params.include_past = String(args.include_past);
  if (args.limit) params.limit = String(args.limit);
  params.member_id = config.memberId;

  const result = await apiRequest<{
    appointments: Appointment[];
    total: number;
  }>("GET", "/appointments", undefined, params);
  return result;
}

async function handleGetMessages(args: Record<string, unknown>) {
  const params: Record<string, string> = {};
  if (args.thread_id) params.thread_id = String(args.thread_id);
  if (args.unread_only !== undefined)
    params.unread_only = String(args.unread_only);
  if (args.limit) params.limit = String(args.limit);
  if (args.offset) params.offset = String(args.offset);
  params.member_id = config.memberId;

  const result = await apiRequest<{ messages: Message[]; total: number }>(
    "GET",
    "/messages",
    undefined,
    params
  );
  return result;
}

async function handleSendMessage(args: Record<string, unknown>) {
  if (args.confirm !== true) {
    return {
      preview: true,
      executed: false,
      action: "send_message",
      recipient_id: args.recipient_id,
      subject: args.subject,
      priority: args.priority || "normal",
      message: `This will SEND a secure message ("${args.subject}") to your care team. Re-call send_message with confirm:true to execute.`,
    };
  }

  const body = {
    recipient_id: args.recipient_id,
    subject: args.subject,
    body: args.body,
    thread_id: args.thread_id,
    priority: args.priority || "normal",
    appointment_id: args.appointment_id,
    member_id: config.memberId,
  };

  const result = await apiRequest<Message>("POST", "/messages", body);

  // VERIFY: a sent message must come back with a real message id.
  if (!result || !result.id) {
    return {
      success: false,
      message:
        "Could not confirm the message was sent — no message ID returned. Verify in your One Medical account before retrying.",
      raw: result,
    };
  }
  return {
    success: true,
    message: `Message sent. Message ID: ${result.id}`,
    sentMessage: result,
  };
}

// Main server
async function main() {
  const server = new Server(
    {
      name: "mcp-onemedical",
      version: "1.0.0",
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return { tools };
  });

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    const toolArgs = (args || {}) as Record<string, unknown>;

    try {
      let result: unknown;

      switch (name) {
        case "search_offices":
          result = await handleSearchOffices(toolArgs);
          break;
        case "get_office_details":
          result = await handleGetOfficeDetails(toolArgs);
          break;
        case "get_providers":
          result = await handleGetProviders(toolArgs);
          break;
        case "get_provider_details":
          result = await handleGetProviderDetails(toolArgs);
          break;
        case "get_availability":
          result = await handleGetAvailability(toolArgs);
          break;
        case "book_appointment":
          result = await handleBookAppointment(toolArgs);
          break;
        case "cancel_appointment":
          result = await handleCancelAppointment(toolArgs);
          break;
        case "get_appointments":
          result = await handleGetAppointments(toolArgs);
          break;
        case "get_messages":
          result = await handleGetMessages(toolArgs);
          break;
        case "send_message":
          result = await handleSendMessage(toolArgs);
          break;
        default:
          throw new Error(`Unknown tool: ${name}`);
      }

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error occurred";
      return {
        content: [
          {
            type: "text",
            text: `Error: ${errorMessage}`,
          },
        ],
        isError: true,
      };
    }
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("One Medical MCP server running on stdio");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
