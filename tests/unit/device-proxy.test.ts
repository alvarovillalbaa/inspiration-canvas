import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";

import { proxy } from "@/proxy";
import { updateSupabaseSession } from "@/lib/supabase/proxy";

vi.mock("@/lib/supabase/proxy", () => ({ updateSupabaseSession: vi.fn() }));
beforeEach(() => { vi.clearAllMocks(); });

it.each(["/", "/?canvas=123", "/?mode=previous&canvas=", "/?mode=previous&canvas=123"])(
  "opens %s without touching an existing account session", async path => {
    const request = new NextRequest("https://canvas.test" + path, { headers: { cookie: "old=fixture" } });
    const response = await proxy(request);
    expect(updateSupabaseSession).not.toHaveBeenCalled();
    expect(response.headers.has("set-cookie")).toBe(false);
  },
);

it.each(["/?mode=previous", "/auth/confirm", "/api/canvas", "/api/media/123"])(
  "retains the existing session checks for %s", async path => {
    const request = new NextRequest("https://canvas.test" + path);
    await proxy(request);
    expect(updateSupabaseSession).toHaveBeenCalledTimes(1);
    expect(updateSupabaseSession).toHaveBeenCalledWith(request);
  },
);
