import {
  Controller,
  Post,
  Get,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import { AttendanceService } from './attendance.service.js';
import { AttendanceQueryDto } from './dto/attendance-query.dto.js';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';

import { Roles } from '../auth/decorators/roles.decorator.js';
import { UserRole } from '../users/schemas/user.schema.js';
import type { AuthRequest } from '../auth/interfaces/auth-user.interface.js';

// Employees record and view their OWN attendance.
// Admins view employee attendance through GET /employees/:id.
@Controller('attendance')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.EMPLOYEE)
export class AttendanceController {
  constructor(private attendanceService: AttendanceService) {}

  // EMPLOYEE: CLOCK IN
  @Post('clock-in')
  clockIn(@Req() req: AuthRequest) {
    return this.attendanceService.clockIn(
      req.user.id,
      req.user.companyId,
    );
  }

  // EMPLOYEE: CLOCK OUT
  @Post('clock-out')
  clockOut(@Req() req: AuthRequest) {
    return this.attendanceService.clockOut(
      req.user.id,
      req.user.companyId,
    );
  }

  // EMPLOYEE: ATTENDANCE HISTORY
  @Get('history')
  getHistory(
    @Req() req: AuthRequest,
    @Query() query: AttendanceQueryDto,
  ) {
    return this.attendanceService.getEmployeeHistory(
      req.user.id,
      req.user.companyId,
      query.from,
      query.to,
      query.page,
      query.limit,
    );
  }
}
