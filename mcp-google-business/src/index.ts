#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { getAuthenticatedClient } from "./auth.js";
import * as gb from "./google-business.js";

const server = new Server(
  { name: "mcp-google-business", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    // ── Accounts & Locations ──────────────────────────────────────────────────
    {
      name: "list_accounts",
      description: "List all Google Business Profile accounts the user manages",
      inputSchema: { type: "object", properties: {}, required: [] },
    },
    {
      name: "list_locations",
      description: "List all business locations under a given account",
      inputSchema: {
        type: "object",
        properties: {
          account_name: {
            type: "string",
            description: "Account resource name, e.g. accounts/123456789",
          },
        },
        required: ["account_name"],
      },
    },
    {
      name: "get_location",
      description: "Get detailed info for a specific business location",
      inputSchema: {
        type: "object",
        properties: {
          location_name: {
            type: "string",
            description: "Location resource name, e.g. accounts/123/locations/456",
          },
        },
        required: ["location_name"],
      },
    },
    {
      name: "update_location",
      description: "Update fields on a business location (hours, phone, website, etc.)",
      inputSchema: {
        type: "object",
        properties: {
          location_name: {
            type: "string",
            description: "Location resource name",
          },
          update_data: {
            type: "object",
            description: "Fields to update (e.g. { websiteUri: 'https://...' })",
          },
          update_mask: {
            type: "string",
            description: "Comma-separated field mask, e.g. 'websiteUri,regularHours'",
          },
        },
        required: ["location_name", "update_data", "update_mask"],
      },
    },

    // ── Reviews ───────────────────────────────────────────────────────────────
    {
      name: "list_reviews",
      description: "List customer reviews for a business location, newest first",
      inputSchema: {
        type: "object",
        properties: {
          location_name: {
            type: "string",
            description: "Location resource name",
          },
          page_size: {
            type: "number",
            description: "Max number of reviews to return (default 20, max 50)",
          },
        },
        required: ["location_name"],
      },
    },
    {
      name: "reply_to_review",
      description: "Post or update a public reply to a customer review",
      inputSchema: {
        type: "object",
        properties: {
          review_name: {
            type: "string",
            description: "Review resource name, e.g. accounts/123/locations/456/reviews/789",
          },
          comment: {
            type: "string",
            description: "Reply text (max 4096 chars)",
          },
        },
        required: ["review_name", "comment"],
      },
    },
    {
      name: "delete_review_reply",
      description: "Delete the owner's reply to a review",
      inputSchema: {
        type: "object",
        properties: {
          review_name: {
            type: "string",
            description: "Review resource name",
          },
        },
        required: ["review_name"],
      },
    },

    // ── Posts ─────────────────────────────────────────────────────────────────
    {
      name: "list_posts",
      description: "List local posts (updates) published on a business location",
      inputSchema: {
        type: "object",
        properties: {
          location_name: { type: "string", description: "Location resource name" },
          page_size: { type: "number", description: "Max posts to return (default 20)" },
        },
        required: ["location_name"],
      },
    },
    {
      name: "create_post",
      description: "Create a new local post on a business location",
      inputSchema: {
        type: "object",
        properties: {
          location_name: { type: "string", description: "Location resource name" },
          topic_type: {
            type: "string",
            enum: ["STANDARD", "EVENT", "OFFER", "PRODUCT"],
            description: "Type of post",
          },
          summary: { type: "string", description: "Post body text (max 1500 chars)" },
          call_to_action_type: {
            type: "string",
            enum: ["BOOK", "ORDER", "SHOP", "LEARN_MORE", "SIGN_UP", "CALL"],
            description: "Optional CTA button type",
          },
          call_to_action_url: { type: "string", description: "URL for CTA button" },
        },
        required: ["location_name", "topic_type", "summary"],
      },
    },
    {
      name: "delete_post",
      description: "Delete a local post from a business location",
      inputSchema: {
        type: "object",
        properties: {
          post_name: {
            type: "string",
            description: "Post resource name, e.g. accounts/123/locations/456/localPosts/789",
          },
        },
        required: ["post_name"],
      },
    },

    // ── Insights ──────────────────────────────────────────────────────────────
    {
      name: "get_insights",
      description: "Get performance metrics (views, searches, clicks, calls) for a location",
      inputSchema: {
        type: "object",
        properties: {
          location_name: { type: "string", description: "Location resource name" },
          start_date: {
            type: "object",
            description: "Start date { year, month, day }",
            properties: {
              year: { type: "number" },
              month: { type: "number" },
              day: { type: "number" },
            },
            required: ["year", "month", "day"],
          },
          end_date: {
            type: "object",
            description: "End date { year, month, day }",
            properties: {
              year: { type: "number" },
              month: { type: "number" },
              day: { type: "number" },
            },
            required: ["year", "month", "day"],
          },
        },
        required: ["location_name", "start_date", "end_date"],
      },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    const auth = await getAuthenticatedClient();

    switch (name) {
      case "list_accounts": {
        const accounts = await gb.listAccounts(auth);
        return { content: [{ type: "text", text: JSON.stringify(accounts, null, 2) }] };
      }

      case "list_locations": {
        const { account_name } = args as { account_name: string };
        const locations = await gb.listLocations(auth, account_name);
        return { content: [{ type: "text", text: JSON.stringify(locations, null, 2) }] };
      }

      case "get_location": {
        const { location_name } = args as { location_name: string };
        const location = await gb.getLocation(auth, location_name);
        return { content: [{ type: "text", text: JSON.stringify(location, null, 2) }] };
      }

      case "update_location": {
        const { location_name, update_data, update_mask } = args as {
          location_name: string;
          update_data: Record<string, unknown>;
          update_mask: string;
        };
        const result = await gb.updateLocation(auth, location_name, update_data, update_mask);
        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
      }

      case "list_reviews": {
        const { location_name, page_size } = args as {
          location_name: string;
          page_size?: number;
        };
        const reviews = await gb.listReviews(auth, location_name, page_size ?? 20);
        return { content: [{ type: "text", text: JSON.stringify(reviews, null, 2) }] };
      }

      case "reply_to_review": {
        const { review_name, comment } = args as {
          review_name: string;
          comment: string;
        };
        const result = await gb.replyToReview(auth, review_name, comment);
        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
      }

      case "delete_review_reply": {
        const { review_name } = args as { review_name: string };
        const result = await gb.deleteReviewReply(auth, review_name);
        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
      }

      case "list_posts": {
        const { location_name, page_size } = args as {
          location_name: string;
          page_size?: number;
        };
        const posts = await gb.listPosts(auth, location_name, page_size ?? 20);
        return { content: [{ type: "text", text: JSON.stringify(posts, null, 2) }] };
      }

      case "create_post": {
        const { location_name, topic_type, summary, call_to_action_type, call_to_action_url } =
          args as {
            location_name: string;
            topic_type: "STANDARD" | "EVENT" | "OFFER" | "PRODUCT";
            summary: string;
            call_to_action_type?: string;
            call_to_action_url?: string;
          };
        const post = await gb.createPost(auth, location_name, {
          topicType: topic_type,
          summary,
          ...(call_to_action_type && call_to_action_url
            ? { callToAction: { actionType: call_to_action_type, url: call_to_action_url } }
            : {}),
        });
        return { content: [{ type: "text", text: JSON.stringify(post, null, 2) }] };
      }

      case "delete_post": {
        const { post_name } = args as { post_name: string };
        const result = await gb.deletePost(auth, post_name);
        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
      }

      case "get_insights": {
        const { location_name, start_date, end_date } = args as {
          location_name: string;
          start_date: { year: number; month: number; day: number };
          end_date: { year: number; month: number; day: number };
        };
        const insights = await gb.getInsights(auth, location_name, start_date, end_date);
        return { content: [{ type: "text", text: JSON.stringify(insights, null, 2) }] };
      }

      default:
        return {
          content: [{ type: "text", text: `Unknown tool: ${name}` }],
          isError: true,
        };
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { content: [{ type: "text", text: `Error: ${message}` }], isError: true };
  }
});

async function main() {
  if (process.argv[2] === "auth") {
    await import("./auth.js");
    return;
  }

  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Google Business MCP server running on stdio");
}

main().catch(console.error);
