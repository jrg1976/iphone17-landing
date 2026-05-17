#!/usr/bin/env ts-node
import { OAuth2Client } from "google-auth-library";
import * as fs from "fs";
import * as path from "path";
import * as readline from "readline";

const TOKEN_PATH = path.join(
  process.env.HOME || process.env.USERPROFILE || ".",
  ".mcp-google-business-token.json"
);

export const SCOPES = [
  "https://www.googleapis.com/auth/business.manage",
];

export function getCredentials(): { client_id: string; client_secret: string; redirect_uri: string } {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error(
      "Missing GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET env vars.\n" +
      "Set them in your environment or in a .env file."
    );
  }

  return {
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: "urn:ietf:wg:oauth:2.0:oob",
  };
}

export function createOAuthClient(): OAuth2Client {
  const { client_id, client_secret, redirect_uri } = getCredentials();
  return new OAuth2Client(client_id, client_secret, redirect_uri);
}

export async function getAuthenticatedClient(): Promise<OAuth2Client> {
  const client = createOAuthClient();

  if (fs.existsSync(TOKEN_PATH)) {
    const token = JSON.parse(fs.readFileSync(TOKEN_PATH, "utf-8"));
    client.setCredentials(token);
    return client;
  }

  throw new Error(
    `No token found at ${TOKEN_PATH}.\n` +
    "Run: npx mcp-google-business auth"
  );
}

export async function saveToken(client: OAuth2Client): Promise<void> {
  const token = client.credentials;
  fs.writeFileSync(TOKEN_PATH, JSON.stringify(token, null, 2));
  console.log(`Token saved to ${TOKEN_PATH}`);
}

async function runAuthFlow(): Promise<void> {
  const client = createOAuthClient();

  const authUrl = client.generateAuthUrl({
    access_type: "offline",
    scope: SCOPES,
    prompt: "consent",
  });

  console.log("\n=== Google Business Profile MCP Auth ===\n");
  console.log("1. Open this URL in your browser:\n");
  console.log(authUrl);
  console.log("\n2. After authorizing, paste the code below:\n");

  try {
    const open = (await import("open")).default;
    await open(authUrl);
  } catch {
    // Browser open not available, user opens manually
  }

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const code = await new Promise<string>((resolve) => {
    rl.question("Authorization code: ", (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });

  const { tokens } = await client.getToken(code);
  client.setCredentials(tokens);
  await saveToken(client);

  console.log("\nAuthentication successful! You can now run the MCP server.");
}

if (require.main === module) {
  runAuthFlow().catch(console.error);
}
