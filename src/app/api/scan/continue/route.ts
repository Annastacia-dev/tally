import { NextResponse } from "next/server";
import { continueScan, validScanToken } from "@/lib/scan";

// Next batch of a background Gmail scan. Only this app calls it, signing the
// scan id (see lib/scan.ts). It answers at once and reads after the response.
export const maxDuration = 300;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { scanId?: unknown } | null;
  const scanId = typeof body?.scanId === "string" ? body.scanId : "";
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!scanId || !validScanToken(scanId, token)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  continueScan(scanId);
  return NextResponse.json({ ok: true }, { status: 202 });
}
