import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/prisma/prisma.service';
import { BookingStatus, Prisma } from '../../../generated/prisma/client';
import {
  type BookingRecord,
  type Confirmation,
  type CouponChange,
  type NewBooking,
  type PaymentCapture,
  type StaffBookingRecord,
  amountDue,
} from '../domain/booking-record';
import {
  type BookingRepository,
  type CreateBookingResult,
  type ExpiryResult,
} from '../domain/ports/booking-repository';
import {
  bookingInclude,
  staffBookingInclude,
  toBookingRecord,
  toStaffBookingRecord,
} from './prisma-booking.mapper';

const UNIQUE_VIOLATION = 'P2002';
const OPEN = [BookingStatus.PENDING_PAYMENT, BookingStatus.ISSUED];

@Injectable()
export class PrismaBookingRepository implements BookingRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(booking: NewBooking): Promise<CreateBookingResult> {
    try {
      const row = await this.prisma.booking.create({
        data: { ...booking, status: BookingStatus.PENDING_PAYMENT },
        include: bookingInclude,
      });
      return { created: toBookingRecord(row) };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === UNIQUE_VIOLATION
      ) {
        return { codeTaken: true };
      }
      throw error;
    }
  }

  async findActive(userId: string, planId: string, now: Date): Promise<BookingRecord | null> {
    const row = await this.prisma.booking.findFirst({
      where: { userId, planId, status: { in: OPEN }, expiresAt: { gt: now } },
      include: bookingInclude,
    });
    return row ? toBookingRecord(row) : null;
  }

  async listForUser(userId: string): Promise<BookingRecord[]> {
    const rows = await this.prisma.booking.findMany({
      where: { userId },
      include: bookingInclude,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(toBookingRecord);
  }

  async findForUser(bookingId: string, userId: string): Promise<BookingRecord | null> {
    const row = await this.prisma.booking.findFirst({
      where: { id: bookingId, userId },
      include: bookingInclude,
    });
    return row ? toBookingRecord(row) : null;
  }

  async findByCode(code: string): Promise<StaffBookingRecord | null> {
    const row = await this.prisma.booking.findUnique({
      where: { code },
      include: staffBookingInclude,
    });
    return row ? toStaffBookingRecord(row) : null;
  }

  async findPaidByPhone(phone: string, now: Date): Promise<StaffBookingRecord[]> {
    const rows = await this.prisma.booking.findMany({
      where: { user: { phone }, status: BookingStatus.ISSUED, expiresAt: { gt: now } },
      include: staffBookingInclude,
      orderBy: { createdAt: 'desc' },
      take: 10,
    });
    return rows.map(toStaffBookingRecord);
  }

  async markPaid(capture: PaymentCapture): Promise<boolean> {
    const { count } = await this.prisma.booking.updateMany({
      where: {
        id: capture.bookingId,
        status: BookingStatus.PENDING_PAYMENT,
        expiresAt: { gt: capture.at },
      },
      data: {
        status: BookingStatus.ISSUED,
        paidAt: capture.at,
        paymentMethod: capture.method,
        paymentRef: capture.reference,
        expiresAt: capture.validUntil,
      },
    });
    return count === 1;
  }

  async setCoupon(change: CouponChange): Promise<boolean> {
    const { count } = await this.prisma.booking.updateMany({
      where: {
        id: change.bookingId,
        status: BookingStatus.PENDING_PAYMENT,
        expiresAt: { gt: change.at },
      },
      data: { couponId: change.couponId, discount: change.discount },
    });
    return count === 1;
  }

  async cancel(bookingId: string, now: Date, refundedAt: Date | null): Promise<boolean> {
    const { count } = await this.prisma.booking.updateMany({
      where: { id: bookingId, status: { in: OPEN }, expiresAt: { gt: now } },
      data: { status: BookingStatus.CANCELLED, refundedAt },
    });
    return count === 1;
  }

  async confirm(confirmation: Confirmation): Promise<boolean> {
    // Conditional update = the "one transaction" of the confirm rule: status check and
    // change happen atomically, so two desks can't both confirm the same code.
    const { count } = await this.prisma.booking.updateMany({
      where: {
        id: confirmation.bookingId,
        status: BookingStatus.ISSUED,
        expiresAt: { gt: confirmation.at },
      },
      data: {
        status: BookingStatus.CONFIRMED,
        confirmedAt: confirmation.at,
        confirmedBy: confirmation.staffId,
        commission: new Prisma.Decimal(confirmation.commission),
      },
    });
    return count === 1;
  }

  async expireOverdue(now: Date): Promise<ExpiryResult> {
    return this.prisma.$transaction(async (tx) => {
      const paid = await tx.booking.findMany({
        where: { status: BookingStatus.ISSUED, expiresAt: { lte: now }, paymentRef: { not: null } },
        select: {
          id: true,
          paymentRef: true,
          lockedPrice: true,
          joiningFee: true,
          discount: true,
        },
      });
      const { count } = await tx.booking.updateMany({
        where: { status: { in: OPEN }, expiresAt: { lte: now } },
        data: { status: BookingStatus.EXPIRED },
      });
      if (paid.length > 0) {
        await tx.booking.updateMany({
          where: { id: { in: paid.map((row) => row.id) } },
          data: { refundedAt: now },
        });
      }
      return {
        expired: count,
        refunds: paid.map((row) => ({
          bookingId: row.id,
          paymentRef: row.paymentRef ?? '',
          amount: amountDue(row),
        })),
      };
    });
  }
}
