import { Module } from '@nestjs/common';

import { DashboardController } from './dashboard.controller.js';
import { DashboardService } from './dashboard.service.js';

import { UsersModule } from '../users/users.module.js';
import { AttendanceModule } from '../attendance/attendance.module.js';
import { CompaniesModule } from '../companies/companies.module.js';
import { InvitationsModule } from '../invitations/invitations.module.js';

@Module({
  imports: [
    UsersModule,
    AttendanceModule,
    CompaniesModule,
    InvitationsModule,
  ],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
