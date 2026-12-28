import { NextResponse } from "next/server";
import { getAuthenticatedUser, resetPortfolio } from "@/lib/paperPortfolio";

export async function POST() {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required to reset portfolio." },
        { status: 401 }
      );
    }

    const portfolio = await resetPortfolio(user.id);
    return NextResponse.json(portfolio);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to reset portfolio";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
