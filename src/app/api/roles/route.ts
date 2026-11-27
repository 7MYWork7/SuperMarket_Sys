import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, sanitizeAuditData } from "@/lib/rbac";
import { z } from "zod";

const roleSchema = z.object({
  name: z.string().optional(),
  nameAr: z.string().min(1),
  description: z.string().optional(),
  permissionIds: z.array(z.string()).optional(),
});

export async function GET() {
  try {
    const { error } = await requirePermission("roles", "read");
    if (error) return error;

    const roles = await prisma.role.findMany({
      include: {
        permissions: {
          select: {
            permission: { select: { id: true, resource: true, action: true } },
          },
        },
        _count: { select: { users: true } },
      },
      orderBy: { name: "asc" },
    });

    return NextResponse.json({ roles });
  } catch (error) {
    console.error("Error fetching roles:", error);
    return NextResponse.json({ error: "فشل في جلب الأدوار" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, error } = await requirePermission("roles", "create");
    if (error) return error;

    const body = await request.json();
    const validatedData = roleSchema.parse(body);

    const uniqueName =
      validatedData.name?.trim() ||
      `role-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    const existing = await prisma.role.findUnique({
      where: { name: uniqueName },
    });
    if (existing) {
      return NextResponse.json(
        { error: "اسم الدور مستخدم بالفعل" },
        { status: 400 }
      );
    }

    const role = await prisma.role.create({
      data: {
        name: uniqueName,
        nameAr: validatedData.nameAr.trim(),
        description: validatedData.description,
        permissions: validatedData.permissionIds?.length
          ? {
              create: validatedData.permissionIds.map((permissionId) => ({
                permissionId,
              })),
            }
          : undefined,
      },
      include: {
        permissions: {
          select: { permission: { select: { resource: true, action: true } } },
        },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "create",
        resource: "role",
        resourceId: role.id,
        newData: sanitizeAuditData(role),
      },
    });

    return NextResponse.json(role, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "بيانات غير صالحة", details: error.errors }, { status: 400 });
    }
    console.error("Error creating role:", error);
    return NextResponse.json({ error: "فشل في إنشاء الدور" }, { status: 500 });
  }
}
