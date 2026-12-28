import { NextResponse } from "next/server";
import { getAuthenticatedUser, loadPortfolio } from "@/lib/paperPortfolio";

export async function GET() {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required. Guest mode runs locally in your browser." },
        { status: 401 }
      );
    }

    const portfolio = await loadPortfolio(user.id);
    return NextResponse.json(portfolio);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load portfolio";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
