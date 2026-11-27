import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, sanitizeAuditData } from "@/lib/rbac";
import { z } from "zod";

const unitUpdateSchema = z.object({
  name: z.string().optional(),
  nameAr: z.string().min(1).optional(),
  abbreviation: z.string().optional(),
  abbreviationAr: z.string().optional(),
  conversionRate: z.number().positive().optional(),
  isDecimal: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { error } = await requirePermission("units", "read");
    if (error) return error;

    const unit = await prisma.unit.findUnique({
      where: { id: params.id },
      include: { _count: { select: { products: true } } },
    });

    if (!unit) {
      return NextResponse.json(
        { error: "وحدة القياس غير موجودة" },
        { status: 404 }
      );
    }

    return NextResponse.json(unit);
  } catch (error) {
    console.error("Error fetching unit:", error);
    return NextResponse.json(
      { error: "فشل في جلب وحدة القياس" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error } = await requirePermission("units", "update");
    if (error) return error;

    const body = await request.json();
    const validatedData = unitUpdateSchema.parse(body);

    const oldUnit = await prisma.unit.findUnique({
      where: { id: params.id },
    });
    if (!oldUnit) {
      return NextResponse.json(
        { error: "وحدة القياس غير موجودة" },
        { status: 404 }
      );
    }

    const updateData: Record<string, unknown> = { ...validatedData };
    if (typeof updateData.name === "string" && !updateData.name.trim()) {
      delete updateData.name;
    } else if (typeof updateData.name === "string") {
      updateData.name = updateData.name.trim();
      if (updateData.name !== oldUnit.name) {
        const dup = await prisma.unit.findUnique({
          where: { name: updateData.name as string },
        });
        if (dup) {
          return NextResponse.json(
            { error: "اسم الوحدة الإنجليزي مستخدم بالفعل" },
            { status: 400 }
          );
        }
      }
    }
    if (typeof updateData.abbreviation === "string" && !updateData.abbreviation.trim()) {
      delete updateData.abbreviation;
    }
    if (
      typeof updateData.abbreviationAr === "string" &&
      !updateData.abbreviationAr.trim()
    ) {
      delete updateData.abbreviationAr;
    }

    const unit = await prisma.unit.update({
      where: { id: params.id },
      data: updateData,
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "update",
        resource: "unit",
        resourceId: unit.id,
        oldData: sanitizeAuditData(oldUnit),
        newData: sanitizeAuditData(unit),
      },
    });

    return NextResponse.json(unit);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "بيانات غير صالحة", details: error.errors },
        { status: 400 }
      );
    }
    console.error("Error updating unit:", error);
    return NextResponse.json(
      { error: "فشل في تحديث وحدة القياس" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, error } = await requirePermission("units", "delete");
    if (error) return error;

    const unit = await prisma.unit.findUnique({
      where: { id: params.id },
      include: { _count: { select: { products: true } } },
    });

    if (!unit) {
      return NextResponse.json(
        { error: "وحدة القياس غير موجودة" },
        { status: 404 }
      );
    }

    if (unit._count.products > 0) {
      return NextResponse.json(
        { error: "لا يمكن حذف وحدة القياس لوجود منتجات مرتبطة بها" },
        { status: 400 }
      );
    }

    await prisma.unit.delete({ where: { id: params.id } });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "delete",
        resource: "unit",
        resourceId: params.id,
        oldData: sanitizeAuditData(unit),
      },
    });

    return NextResponse.json({ message: "تم حذف وحدة القياس بنجاح" });
  } catch (error) {
    console.error("Error deleting unit:", error);
    return NextResponse.json(
      { error: "فشل في حذف وحدة القياس" },
      { status: 500 }
    );
  }
}
