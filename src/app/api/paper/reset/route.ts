import { NextResponse } from "next/server";
import { clearOrderHistory, getAuthenticatedUser } from "@/lib/paperPortfolio";

export async function POST() {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required to delete order history." },
        { status: 401 }
      );
    }

    const portfolio = await clearOrderHistory(user.id);
    return NextResponse.json(portfolio);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to delete order history";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
