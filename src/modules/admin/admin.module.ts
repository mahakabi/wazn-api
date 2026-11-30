import { Module } from '@nestjs/common';
import { AdminService } from './application/admin.use-cases';
import { ADMIN_STORE } from './domain/ports/admin-store';
import { PrismaAdminStore } from './infrastructure/prisma-admin.store';
import { AdminController } from './presentation/admin.controller';

@Module({
  controllers: [AdminController],
  providers: [AdminService, { provide: ADMIN_STORE, useClass: PrismaAdminStore }],
})
export class AdminModule {}
