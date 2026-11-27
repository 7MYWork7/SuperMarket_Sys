import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import { join } from "path";
import { requireAuth } from "@/lib/rbac";

export async function GET() {
  try {
    const { error } = await requireAuth();
    if (error) return error;

    const filePath = join(process.cwd(), "docs", "USAGE_GUIDE.md");
    const content = await readFile(filePath, "utf-8");
    return new NextResponse(content, {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  } catch {
    return NextResponse.json(
      { error: "فشل في تحميل دليل الاستخدام" },
      { status: 500 }
    );
  }
}
