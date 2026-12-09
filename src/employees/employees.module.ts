import { Module } from '@nestjs/common';

import { EmployeesController } from './employees.controller.js';
import { EmployeesService } from './employees.service.js';

import { UsersModule } from '../users/users.module.js';
import { InvitationsModule } from '../invitations/invitations.module.js';
import { AttendanceModule } from '../attendance/attendance.module.js';

@Module({
  imports: [UsersModule, InvitationsModule, AttendanceModule],
  controllers: [EmployeesController],
  providers: [EmployeesService],
})
export class EmployeesModule {}
