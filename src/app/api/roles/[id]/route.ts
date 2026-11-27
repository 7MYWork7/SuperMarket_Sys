import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, sanitizeAuditData } from "@/lib/rbac";
import { z } from "zod";

const roleUpdateSchema = z.object({
  name: z.string().optional(),
  nameAr: z.string().min(1).optional(),
  description: z.string().optional().nullable(),
  permissionIds: z.array(z.string()).optional(),
});

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { error } = await requirePermission("roles", "read");
    if (error) return error;

    const role = await prisma.role.findUnique({
      where: { id: params.id },
      include: {
        permissions: {
          select: {
            permission: { select: { id: true, resource: true, action: true, description: true } },
          },
        },
        _count: { select: { users: true } },
      },
    });

    if (!role) {
      return NextResponse.json({ error: "الدور غير موجود" }, { status: 404 });
    }

    return NextResponse.json(role);
  } catch (error) {
    console.error("Error fetching role:", error);
    return NextResponse.json({ error: "فشل في جلب الدور" }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error } = await requirePermission("roles", "update");
    if (error) return error;

    const role = await prisma.role.findUnique({ where: { id: params.id } });
    if (!role) {
      return NextResponse.json({ error: "الدور غير موجود" }, { status: 404 });
    }

    if (role.isSystem) {
      return NextResponse.json({ error: "لا يمكن تعديل الدور النظامي" }, { status: 400 });
    }

    const body = await request.json();
    const validatedData = roleUpdateSchema.parse(body);

    const { permissionIds, ...rawFields } = validatedData;
    const updateFields: Record<string, unknown> = { ...rawFields };
    if (typeof updateFields.name === "string" && !updateFields.name.trim()) {
      delete updateFields.name;
    } else if (typeof updateFields.name === "string") {
      updateFields.name = updateFields.name.trim();
      if (updateFields.name !== role.name) {
        const dup = await prisma.role.findUnique({
          where: { name: updateFields.name as string },
        });
        if (dup) {
          return NextResponse.json(
            { error: "اسم الدور مستخدم بالفعل" },
            { status: 400 }
          );
        }
      }
    }

    const updatedRole = await prisma.$transaction(async (tx) => {
      if (permissionIds !== undefined) {
        await tx.rolePermission.deleteMany({ where: { roleId: params.id } });
        if (permissionIds.length > 0) {
          await tx.rolePermission.createMany({
            data: permissionIds.map((permissionId) => ({
              roleId: params.id,
              permissionId,
            })),
          });
        }
      }

      return tx.role.update({
        where: { id: params.id },
        data: updateFields,
        include: {
          permissions: {
            select: {
              permission: { select: { id: true, resource: true, action: true } },
            },
          },
        },
      });
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "update",
        resource: "role",
        resourceId: params.id,
        oldData: sanitizeAuditData(role),
        newData: sanitizeAuditData(updatedRole),
      },
    });

    return NextResponse.json(updatedRole);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "بيانات غير صالحة", details: error.errors }, { status: 400 });
    }
    console.error("Error updating role:", error);
    return NextResponse.json({ error: "فشل في تحديث الدور" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error } = await requirePermission("roles", "delete");
    if (error) return error;

    const role = await prisma.role.findUnique({
      where: { id: params.id },
      include: { _count: { select: { users: true } } },
    });

    if (!role) {
      return NextResponse.json({ error: "الدور غير موجود" }, { status: 404 });
    }

    if (role.isSystem) {
      return NextResponse.json({ error: "لا يمكن حذف الدور النظامي" }, { status: 400 });
    }

    if (role._count.users > 0) {
      return NextResponse.json(
        { error: "لا يمكن حذف الدور لوجود مستخدمين مرتبطين به" },
        { status: 400 }
      );
    }

    await prisma.rolePermission.deleteMany({ where: { roleId: params.id } });
    await prisma.role.delete({ where: { id: params.id } });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "delete",
        resource: "role",
        resourceId: params.id,
        oldData: sanitizeAuditData(role),
      },
    });

    return NextResponse.json({ message: "تم حذف الدور بنجاح" });
  } catch (error) {
    console.error("Error deleting role:", error);
    return NextResponse.json({ error: "فشل في حذف الدور" }, { status: 500 });
  }
}
