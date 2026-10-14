import { env } from "cloudflare:workers";
import { handleCloudRequest } from "@/lib/cloud";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handleCloudRequest(request, env);
}

export async function HEAD(request: Request) {
  return handleCloudRequest(request, env);
}

export async function POST(request: Request) {
  return handleCloudRequest(request, env);
}

export async function PUT(request: Request) {
  return handleCloudRequest(request, env);
}
