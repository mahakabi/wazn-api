import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/prisma/prisma.service';
import { type StaffAccessReader } from '../domain/ports/staff-access-reader';
import { type StaffAccess } from '../domain/staff-access';

@Injectable()
export class PrismaStaffAccessReader implements StaffAccessReader {
  constructor(private readonly prisma: PrismaService) {}

  async accessesOf(userId: string): Promise<StaffAccess[]> {
    const rows = await this.prisma.staff.findMany({
      where: { userId },
      include: {
        gym: { select: { nameEn: true, nameAr: true } },
        branch: { select: { district: true } },
      },
    });
    return rows.map((row) => ({
      staffId: row.id,
      role: row.role,
      gymId: row.gymId,
      gymNameEn: row.gym.nameEn,
      gymNameAr: row.gym.nameAr,
      branchId: row.branchId,
      branchDistrict: row.branch?.district ?? null,
    }));
  }
}
