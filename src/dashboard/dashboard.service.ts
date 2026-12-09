import { Injectable, NotFoundException } from '@nestjs/common';

import { UsersService } from '../users/users.service.js';
import { AttendanceService } from '../attendance/attendance.service.js';
import { CompaniesService } from '../companies/companies.service.js';
import { InvitationsService } from '../invitations/invitations.service.js';
import { formatDuration } from '../common/time.util.js';

@Injectable()
export class DashboardService {
  constructor(
    private usersService: UsersService,
    private attendanceService: AttendanceService,
    private companiesService: CompaniesService,
    private invitationsService: InvitationsService,
  ) {}

  // EMPLOYEE DASHBOARD
  async getEmployeeDashboard(
    employeeId: string,
    companyId: string,
    date?: string,
  ) {
    const [employee, company, today, summary, recentAttendance] =
      await Promise.all([
        this.usersService.findById(employeeId),
        this.companiesService.findById(companyId),
        this.attendanceService.getTodayAttendance(employeeId, companyId),
        this.attendanceService.getWorkSummary(companyId, employeeId, date),
        this.attendanceService.getRecentAttendance(
          companyId,
          10,
          employeeId,
        ),
      ]);

    if (!employee || !company) {
      throw new NotFoundException('Employee not found');
    }

    return {
      employee: {
        id: employee._id,
        name: employee.name,
        email: employee.email,
        role: employee.role,
      },
      company: {
        id: company._id,
        name: company.name,
        timezone: company.timezone,
      },
      today,
      week: summary.week,
      month: summary.month,
      recentAttendance,
    };
  }

  // ADMIN DASHBOARD (everything belongs to the admin's company)
  async getAdminDashboard(companyId: string, date?: string) {
    const [
      summary,
      totalEmployees,
      activeEmployees,
      pendingInvitations,
      employees,
      recentAttendance,
    ] = await Promise.all([
      this.attendanceService.getWorkSummary(companyId, undefined, date),
      this.usersService.countEmployees(companyId),
      this.usersService.countEmployees(companyId, true),
      this.invitationsService.countPending(companyId),
      this.usersService.findActiveEmployees(companyId),
      this.attendanceService.getRecentAttendance(companyId, 10),
    ]);

    const daySummary = await this.attendanceService.getDaySummaryByEmployee(
      companyId,
      summary.date,
    );

    const summaryMap = new Map(
      daySummary.map((row) => [row._id.toString(), row]),
    );

    // Daily attendance summary: one row per active employee
    let completedEmployees = 0;
    let workingEmployees = 0;

    const dailyAttendance = employees.map((employee: any) => {
      const row = summaryMap.get(employee._id.toString());

      let status = 'not_started';

      if (row) {
        status = row.isWorking ? 'working' : 'completed';
      }

      if (status === 'working') workingEmployees++;
      if (status === 'completed') completedEmployees++;

      const totalWorkSeconds = row?.totalWorkSeconds ?? 0;

      return {
        employee: {
          id: employee._id,
          name: employee.name,
          email: employee.email,
        },
        status,
        sessions: row?.sessions ?? 0,
        firstClockIn: row?.firstClockIn ?? null,
        lastClockOut: status === 'completed' ? row?.lastClockOut : null,
        totalWorkSeconds,
        totalWorkHours: formatDuration(totalWorkSeconds),
      };
    });

    // For today, "working now" also includes sessions started on an earlier day
    const currentlyWorking =
      summary.date === summary.today
        ? await this.attendanceService.countCurrentlyWorking(companyId)
        : workingEmployees;

    return {
      date: summary.date,
      timezone: summary.timezone,

      statistics: {
        totalEmployees,
        activeEmployees,
        pendingInvitations,
        currentlyWorking,
        completedWorkday: completedEmployees,
        totalWorkSeconds: summary.day.totalWorkSeconds,
        totalWorkHours: summary.day.totalWorkHours,
      },

      week: summary.week,
      month: summary.month,

      dailyAttendance,
      recentAttendance,
    };
  }
}
