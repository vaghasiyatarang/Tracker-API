import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import { EmployeesService } from './employees.service.js';
import { AddEmployeesDto } from './dto/add-employees.dto.js';
import { ListEmployeesDto } from './dto/list-employees.dto.js';
import { UpdateEmployeeDto } from './dto/update-employee.dto.js';
import { AttendanceQueryDto } from '../attendance/dto/attendance-query.dto.js';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { UserRole } from '../users/schemas/user.schema.js';
import type { AuthRequest } from '../auth/interfaces/auth-user.interface.js';

// ADMIN ONLY. Every call is limited to the admin's own company.
@Controller('employees')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class EmployeesController {
  constructor(private employeesService: EmployeesService) {}

  // ADD EMPLOYEES BY EMAIL
  @Post()
  addEmployees(
    @Req() req: AuthRequest,
    @Body() addEmployeesDto: AddEmployeesDto,
  ) {
    return this.employeesService.addEmployees(
      req.user.companyId,
      req.user.id,
      addEmployeesDto,
    );
  }

  // LIST, SEARCH, FILTER, SORT, PAGINATE
  @Get()
  getEmployees(
    @Req() req: AuthRequest,
    @Query() query: ListEmployeesDto,
  ) {
    return this.employeesService.getEmployees(req.user.companyId, query);
  }

  // DETAILS + WORKING HOURS + ATTENDANCE
  @Get(':id')
  getEmployee(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Query() query: AttendanceQueryDto,
  ) {
    return this.employeesService.getEmployeeDetails(
      req.user.companyId,
      id,
      query,
    );
  }

  // UPDATE, ACTIVATE / DEACTIVATE, REVOKE INVITATION
  @Patch(':id')
  updateEmployee(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Body() updateEmployeeDto: UpdateEmployeeDto,
  ) {
    return this.employeesService.updateEmployee(
      req.user.companyId,
      id,
      updateEmployeeDto,
    );
  }
}
