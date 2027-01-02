import { NextResponse, type NextRequest } from "next/server";

import { updateSupabaseSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  // Match selectedDeviceCanvas: even an invalid explicit bookmark must stay
  // in the device flow, never fall back to another workspace or its cookies.
  if (pathname === "/" && (searchParams.has("canvas") || searchParams.get("mode") !== "previous")) {
    return NextResponse.next();
  }
  return updateSupabaseSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
