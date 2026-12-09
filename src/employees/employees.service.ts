import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';

import { UsersService } from '../users/users.service.js';
import { InvitationsService } from '../invitations/invitations.service.js';
import { AttendanceService } from '../attendance/attendance.service.js';
import { InvitationStatus } from '../invitations/schemas/invitation.schema.js';
import { buildPagination } from '../common/query.util.js';
import { AddEmployeesDto } from './dto/add-employees.dto.js';
import { ListEmployeesDto } from './dto/list-employees.dto.js';
import { UpdateEmployeeDto } from './dto/update-employee.dto.js';
import { AttendanceQueryDto } from '../attendance/dto/attendance-query.dto.js';

@Injectable()
export class EmployeesService {
  constructor(
    private usersService: UsersService,
    private invitationsService: InvitationsService,
    private attendanceService: AttendanceService,
  ) {}

  // ADD EMPLOYEES BY EMAIL (creates pending invitations for the admin's company)
  async addEmployees(
    companyId: string,
    adminId: string,
    addEmployeesDto: AddEmployeesDto,
  ) {

    console.log('companyId', companyId)
    console.log('addEmployeesDto', addEmployeesDto)
    const emails = [
      ...new Set(
        addEmployeesDto.emails.map((email) => email.trim().toLowerCase()),
      ),
    ];

    const results: { email: string; result: string }[] = [];

    for (const email of emails) {
      const existingUser = await this.usersService.findByEmail(email);

      if (existingUser) {
        results.push({ email, result: 'already_registered' });
        continue;
      }

      const result = await this.invitationsService.invite(
        companyId,
        email,
        adminId,
      );

      results.push({ email, result });
    }

    return {
      message: 'Employees processed',
      results,
    };
  }

  // LIST / SEARCH / FILTER EMPLOYEES
  async getEmployees(companyId: string, query: ListEmployeesDto) {
    const { page, limit, search, status, sortBy, order } = query;

    if (status === 'pending' || status === 'revoked') {
      const { items, total } = await this.invitationsService.list(
        companyId,
        {
          status:
            status === 'pending'
              ? InvitationStatus.PENDING
              : InvitationStatus.REVOKED,
          search,
          sortBy,
          order,
          page,
          limit,
        },
      );

      return {
        items: items.map((invitation: any) => ({
          id: invitation._id,
          name: null,
          email: invitation.email,
          status: invitation.status,
          createdAt: invitation.createdAt,
        })),
        pagination: buildPagination(total, page, limit),
      };
    }

    const { items, total } = await this.usersService.listEmployees(
      companyId,
      {
        search,
        isActive: status ? status === 'active' : undefined,
        sortBy,
        order,
        page,
        limit,
      },
    );

    return {
      items: items.map((user: any) => this.formatEmployee(user)),
      pagination: buildPagination(total, page, limit),
    };
  }

  // EMPLOYEE DETAILS + WORKING HOURS + ATTENDANCE RECORDS
  async getEmployeeDetails(
    companyId: string,
    id: string,
    query: AttendanceQueryDto,
  ) {
    this.checkId(id);

    const employee = await this.usersService.findEmployeeInCompany(
      id,
      companyId,
    );

    if (!employee) {
      // It may be a pending invitation instead
      const invitation = await this.invitationsService.findInCompany(
        id,
        companyId,
      );

      if (!invitation) {
        throw new NotFoundException('Employee not found');
      }

      return {
        employee: {
          id: invitation._id,
          name: null,
          email: invitation.email,
          status: invitation.status,
          createdAt: (invitation as any).createdAt,
        },
        summary: null,
        attendance: null,
      };
    }

    const [summary, attendance] = await Promise.all([
      this.attendanceService.getWorkSummary(companyId, id),
      this.attendanceService.getEmployeeHistory(
        id,
        companyId,
        query.from,
        query.to,
        query.page,
        query.limit,
      ),
    ]);

    return {
      employee: this.formatEmployee(employee),
      summary: {
        timezone: summary.timezone,
        today: summary.day,
        week: summary.week,
        month: summary.month,
      },
      attendance,
    };
  }

  // UPDATE NAME / ACTIVATE / DEACTIVATE / REVOKE INVITATION
  async updateEmployee(
    companyId: string,
    id: string,
    updateEmployeeDto: UpdateEmployeeDto,
  ) {
    this.checkId(id);

    const { name, status } = updateEmployeeDto;

    if (name === undefined && status === undefined) {
      throw new BadRequestException('Nothing to update');
    }

    const employee = await this.usersService.findEmployeeInCompany(
      id,
      companyId,
    );

    if (employee) {
      if (status === 'revoked') {
        throw new BadRequestException(
          'Only pending invitations can be revoked',
        );
      }

      const data: { name?: string; isActive?: boolean } = {};

      if (name !== undefined) data.name = name;
      if (status !== undefined) data.isActive = status === 'active';

      const updated = await this.usersService.updateEmployee(
        id,
        companyId,
        data,
      );

      return {
        message: 'Employee updated',
        employee: this.formatEmployee(updated),
      };
    }

    const invitation = await this.invitationsService.findInCompany(
      id,
      companyId,
    );

    if (!invitation) {
      throw new NotFoundException('Employee not found');
    }

    if (name !== undefined || status !== 'revoked') {
      throw new BadRequestException(
        'A pending invitation can only be revoked (status: "revoked")',
      );
    }

    const revoked = await this.invitationsService.revoke(id, companyId);

    return {
      message: 'Invitation revoked',
      employee: {
        id: revoked._id,
        name: null,
        email: revoked.email,
        status: revoked.status,
      },
    };
  }

  private formatEmployee(user: any) {
    return {
      id: user._id,
      name: user.name,
      email: user.email,
      status: user.isActive ? 'active' : 'inactive',
      createdAt: user.createdAt,
    };
  }

  private checkId(id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid employee ID');
    }
  }
}
