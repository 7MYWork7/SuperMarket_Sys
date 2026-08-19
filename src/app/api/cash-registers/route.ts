import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const cashRegisterSchema = z.object({
  registerNumber: z.string().min(1),
  name: z.string().optional(),
  nameAr: z.string().min(1),
  openingBalance: z.number().min(0),
  notes: z.string().optional(),
});

const closeCashRegisterSchema = z.object({
  cashRegisterId: z.string(),
  closingBalance: z.number().min(0),
  notes: z.string().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");

    const where: Record<string, unknown> = {};
    if (status === "open") where.closedAt = null;
    if (status === "closed") where.closedAt = { not: null };

    const cashRegisters = await prisma.cashRegister.findMany({
      where,
      include: {
        user: { select: { id: true, fullName: true } },
      },
      orderBy: { openedAt: "desc" },
      take: 50,
    });

    return NextResponse.json({ cashRegisters });
  } catch (error) {
    console.error("Error fetching cash registers:", error);
    return NextResponse.json({ error: "فشل في جلب الصناديق" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const body = await request.json();

    // Close cash register
    if (body.cashRegisterId) {
      const validatedData = closeCashRegisterSchema.parse(body);

      const cashRegister = await prisma.cashRegister.findUnique({
        where: { id: validatedData.cashRegisterId },
      });

      if (!cashRegister) {
        return NextResponse.json({ error: "الصندوق غير موجود" }, { status: 404 });
      }

      if (cashRegister.closedAt) {
        return NextResponse.json({ error: "الصندوق مغلق بالفعل" }, { status: 400 });
      }

      const closed = await prisma.cashRegister.update({
        where: { id: validatedData.cashRegisterId },
        data: {
          closingBalance: validatedData.closingBalance,
          closedAt: new Date(),
          notes: validatedData.notes
            ? `${cashRegister.notes || ""}\n${validatedData.notes}`
            : cashRegister.notes,
        },
      });

      return NextResponse.json(closed);
    }

    // Open new cash register
    const validatedData = cashRegisterSchema.parse(body);

    // Check for open register with the same number
    const existingOpen = await prisma.cashRegister.findFirst({
      where: {
        registerNumber: validatedData.registerNumber,
        closedAt: null,
      },
    });

    if (existingOpen) {
      return NextResponse.json(
        { error: "يوجد صندوق مفتوح بالفعل بهذا الرقم" },
        { status: 400 }
      );
    }

    const cashRegister = await prisma.cashRegister.create({
      data: {
        registerNumber: validatedData.registerNumber,
        name: validatedData.name || "",
        nameAr: validatedData.nameAr,
        openingBalance: validatedData.openingBalance,
        userId: session.user.id,
        notes: validatedData.notes,
      },
    });

    return NextResponse.json(cashRegister, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "بيانات غير صالحة", details: error.errors }, { status: 400 });
    }
    console.error("Error with cash register:", error);
    return NextResponse.json({ error: "فشل في العملية" }, { status: 500 });
  }
}
