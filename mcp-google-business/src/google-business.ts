import { google } from "googleapis";
import type { OAuth2Client } from "google-auth-library";

// Google Business Profile REST API base URLs
const ACCOUNT_MGMT = "https://mybusinessaccountmanagement.googleapis.com/v1";
const BIZ_INFO = "https://mybusinessbusinessinformation.googleapis.com/v1";
const REVIEWS = "https://mybusinessreviews.googleapis.com/v1";
const LEGACY = "https://mybusiness.googleapis.com/v4";

async function request<T>(
  auth: OAuth2Client,
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  url: string,
  body?: unknown,
  params?: Record<string, string | number | undefined>
): Promise<T> {
  const token = await auth.getAccessToken();
  if (!token.token) throw new Error("Could not get access token");

  const urlObj = new URL(url);
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined) urlObj.searchParams.set(k, String(v));
    }
  }

  const res = await fetch(urlObj.toString(), {
    method,
    headers: {
      Authorization: `Bearer ${token.token}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Google API error ${res.status}: ${err}`);
  }

  if (res.status === 204) return {} as T;
  return res.json() as Promise<T>;
}

// ── Accounts ─────────────────────────────────────────────────────────────────

export async function listAccounts(auth: OAuth2Client) {
  const data = await request<{ accounts?: unknown[] }>(
    auth, "GET", `${ACCOUNT_MGMT}/accounts`
  );
  return data.accounts ?? [];
}

// ── Locations ─────────────────────────────────────────────────────────────────

export async function listLocations(auth: OAuth2Client, accountName: string) {
  const data = await request<{ locations?: unknown[] }>(
    auth,
    "GET",
    `${BIZ_INFO}/${accountName}/locations`,
    undefined,
    {
      readMask: "name,title,storeCode,phoneNumbers,categories,websiteUri,regularHours,address",
    }
  );
  return data.locations ?? [];
}

export async function getLocation(auth: OAuth2Client, locationName: string) {
  return request<unknown>(
    auth,
    "GET",
    `${BIZ_INFO}/${locationName}`,
    undefined,
    {
      readMask:
        "name,title,storeCode,phoneNumbers,categories,websiteUri,regularHours,address,profile,openInfo",
    }
  );
}

export async function updateLocation(
  auth: OAuth2Client,
  locationName: string,
  updateData: Record<string, unknown>,
  updateMask: string
) {
  return request<unknown>(
    auth,
    "PATCH",
    `${BIZ_INFO}/${locationName}`,
    updateData,
    { updateMask }
  );
}

// ── Reviews ───────────────────────────────────────────────────────────────────

export async function listReviews(
  auth: OAuth2Client,
  locationName: string,
  pageSize = 20
) {
  return request<unknown>(
    auth,
    "GET",
    `${REVIEWS}/${locationName}/reviews`,
    undefined,
    { pageSize, orderBy: "updateTime desc" }
  );
}

export async function replyToReview(
  auth: OAuth2Client,
  reviewName: string,
  comment: string
) {
  return request<unknown>(auth, "PUT", `${REVIEWS}/${reviewName}/reply`, { comment });
}

export async function deleteReviewReply(auth: OAuth2Client, reviewName: string) {
  await request<unknown>(auth, "DELETE", `${REVIEWS}/${reviewName}/reply`);
  return { success: true };
}

// ── Posts ─────────────────────────────────────────────────────────────────────

export async function listPosts(
  auth: OAuth2Client,
  locationName: string,
  pageSize = 20
) {
  return request<unknown>(
    auth,
    "GET",
    `${LEGACY}/${locationName}/localPosts`,
    undefined,
    { pageSize }
  );
}

export async function createPost(
  auth: OAuth2Client,
  locationName: string,
  post: {
    topicType: string;
    summary: string;
    callToAction?: { actionType: string; url: string };
  }
) {
  return request<unknown>(auth, "POST", `${LEGACY}/${locationName}/localPosts`, post);
}

export async function updatePost(
  auth: OAuth2Client,
  postName: string,
  post: Record<string, unknown>,
  updateMask: string
) {
  return request<unknown>(auth, "PATCH", `${LEGACY}/${postName}`, post, { updateMask });
}

export async function deletePost(auth: OAuth2Client, postName: string) {
  await request<unknown>(auth, "DELETE", `${LEGACY}/${postName}`);
  return { success: true };
}

// ── Insights ──────────────────────────────────────────────────────────────────

export async function getInsights(
  auth: OAuth2Client,
  locationName: string,
  startDate: { year: number; month: number; day: number },
  endDate: { year: number; month: number; day: number }
) {
  const accountName = locationName.replace(/\/locations\/.*/, "");
  return request<unknown>(
    auth,
    "POST",
    `${LEGACY}/${accountName}/locations:reportInsights`,
    {
      locationNames: [locationName],
      basicRequest: {
        metricRequests: [
          { metric: "QUERIES_DIRECT" },
          { metric: "QUERIES_INDIRECT" },
          { metric: "QUERIES_CHAIN" },
          { metric: "VIEWS_MAPS" },
          { metric: "VIEWS_SEARCH" },
          { metric: "ACTIONS_WEBSITE" },
          { metric: "ACTIONS_PHONE" },
          { metric: "ACTIONS_DRIVING_DIRECTIONS" },
          { metric: "PHOTOS_VIEWS_MERCHANT" },
          { metric: "PHOTOS_COUNT_MERCHANT" },
        ],
        timeRange: {
          startTime: formatDate(startDate),
          endTime: formatDate(endDate),
        },
      },
    }
  );
}

function formatDate(d: { year: number; month: number; day: number }): string {
  return `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}T00:00:00Z`;
}

// Keep google import to avoid unused warning — used for auth via google-auth-library
void google;
