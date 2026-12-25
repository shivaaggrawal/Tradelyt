import { NextRequest, NextResponse } from "next/server";
import { loadPortfolio } from "@/lib/paperPortfolio";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get("sessionId")?.trim();

    if (!sessionId) {
      return NextResponse.json({ error: "Missing 'sessionId' query parameter." }, { status: 400 });
    }

    const portfolio = await loadPortfolio(sessionId);
    return NextResponse.json(portfolio);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load portfolio";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
