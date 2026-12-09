import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';

import { DashboardService } from './dashboard.service.js';
import { DashboardQueryDto } from './dto/dashboard-query.dto.js';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';

import { Roles } from '../auth/decorators/roles.decorator.js';
import { UserRole } from '../users/schemas/user.schema.js';
import type { AuthRequest } from '../auth/interfaces/auth-user.interface.js';

@Controller('dashboard')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DashboardController {
  constructor(private dashboardService: DashboardService) {}

  // EMPLOYEE DASHBOARD
  @Roles(UserRole.EMPLOYEE)
  @Get('me')
  getEmployeeDashboard(
    @Req() req: AuthRequest,
    @Query() query: DashboardQueryDto,
  ) {
    return this.dashboardService.getEmployeeDashboard(
      req.user.id,
      req.user.companyId,
      query.date,
    );
  }

  // ADMIN DASHBOARD
  @Roles(UserRole.ADMIN)
  @Get('admin')
  getAdminDashboard(
    @Req() req: AuthRequest,
    @Query() query: DashboardQueryDto,
  ) {
    return this.dashboardService.getAdminDashboard(
      req.user.companyId,
      query.date,
    );
  }
}
