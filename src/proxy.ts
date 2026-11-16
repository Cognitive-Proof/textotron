import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

/**
 * Sends signed-out visitors to the sign-in page before the dashboard renders.
 * The dashboard layout checks the session too, but Next renders pages
 * alongside their layout, so without this a page's protected tRPC calls run
 * first and log UNAUTHORIZED errors. This only checks that a session cookie
 * exists; the layout validates it.
 */
export function proxy(request: NextRequest) {
	if (!getSessionCookie(request)) {
		return NextResponse.redirect(new URL("/sign-in", request.url));
	}
	return NextResponse.next();
}

export const config = {
	matcher: ["/dashboard/:path*"],
};
