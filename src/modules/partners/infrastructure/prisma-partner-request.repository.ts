import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/prisma/prisma.service';
import { type NewPartnerRequest, type PartnerRequestRepository } from '../domain/partner-request';

@Injectable()
export class PrismaPartnerRequestRepository implements PartnerRequestRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(request: NewPartnerRequest): Promise<string> {
    const row = await this.prisma.partnerRequest.create({ data: request, select: { id: true } });
    return row.id;
  }
}
