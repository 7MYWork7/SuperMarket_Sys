import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const roleSchema = z.object({
  name: z.string().optional(),
  nameAr: z.string().min(1),
  description: z.string().optional(),
  permissionIds: z.array(z.string()).optional(),
});

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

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
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const body = await request.json();
    const validatedData = roleSchema.parse(body);

    const role = await prisma.role.create({
      data: {
        name: validatedData.name || "",
        nameAr: validatedData.nameAr,
        description: validatedData.description,
        permissions: validatedData.permissionIds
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
        newData: role as any,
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
