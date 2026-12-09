import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';

import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import {
  Attendance,
  AttendanceDocument,
  AttendanceStatus,
} from './schemas/attendance.schema.js';
import { CompaniesService } from '../companies/companies.service.js';
import { buildPagination } from '../common/query.util.js';
import {
  addDays,
  formatDuration,
  getDateInTimezone,
  getMonthRange,
  getWeekRange,
  getWorkingSeconds,
  isValidDate,
} from '../common/time.util.js';

@Injectable()
export class AttendanceService {
  constructor(
    @InjectModel(Attendance.name)
    private attendanceModel: Model<AttendanceDocument>,
    private companiesService: CompaniesService,
  ) {}

  // COMPANY TIMEZONE (decides which work date a clock-in belongs to)
  async getTimezone(companyId: string): Promise<string> {
    const company = await this.companiesService.findById(companyId);

    if (!company) {
      throw new NotFoundException('Company not found');
    }

    return company.timezone;
  }

  // MongoDB expression: seconds worked by one session.
  // Active sessions count up to "now".
  private secondsExpression(now: Date) {
    return {
      $cond: [
        { $eq: ['$status', AttendanceStatus.WORKING] },
        {
          $max: [
            0,
            {
              $floor: {
                $divide: [{ $subtract: [now, '$clockIn'] }, 1000],
              },
            },
          ],
        },
        '$totalWorkSeconds',
      ],
    };
  }

  // Same calculation for records already loaded in memory
  private addLiveDuration(record: any, now: Date) {
    const totalWorkSeconds =
      record.status === AttendanceStatus.WORKING
        ? getWorkingSeconds(new Date(record.clockIn), now)
        : record.totalWorkSeconds;

    return {
      ...record,
      totalWorkSeconds,
      totalWorkHours: formatDuration(totalWorkSeconds),
    };
  }

  // CLOCK IN
  async clockIn(employeeId: string, companyId: string) {
    const employeeObjectId = new Types.ObjectId(employeeId);
    const timezone = await this.getTimezone(companyId);

    const activeSession = await this.attendanceModel.findOne({
      employeeId: employeeObjectId,
      status: AttendanceStatus.WORKING,
    });

    if (activeSession) {
      throw new ConflictException('You are already clocked in');
    }

    // Server time only. The client never sends a timestamp.
    const now = new Date();

    try {
      const attendance = await this.attendanceModel.create({
        companyId: new Types.ObjectId(companyId),
        employeeId: employeeObjectId,
        date: getDateInTimezone(now, timezone),
        clockIn: now,
        totalWorkSeconds: 0,
        status: AttendanceStatus.WORKING,
      });

      return {
        message: 'Clock-in successful',
        attendance,
      };
    } catch (error: any) {
      // Unique index: two clock-in requests at the same moment
      if (error.code === 11000) {
        throw new ConflictException('You are already clocked in');
      }

      throw error;
    }
  }

  // CLOCK OUT
  async clockOut(employeeId: string, companyId: string) {
    const employeeObjectId = new Types.ObjectId(employeeId);
    const companyObjectId = new Types.ObjectId(companyId);

    const activeSession = await this.attendanceModel.findOne({
      employeeId: employeeObjectId,
      companyId: companyObjectId,
      status: AttendanceStatus.WORKING,
    });

    if (!activeSession) {
      throw new BadRequestException('You are not currently clocked in');
    }

    const now = new Date();
    const totalWorkSeconds = getWorkingSeconds(activeSession.clockIn, now);

    // Only closes the session if it is still working (safe for double clicks)
    const attendance = await this.attendanceModel.findOneAndUpdate(
      {
        _id: activeSession._id,
        employeeId: employeeObjectId,
        companyId: companyObjectId,
        status: AttendanceStatus.WORKING,
      },
      {
        $set: {
          clockOut: now,
          totalWorkSeconds,
          status: AttendanceStatus.COMPLETED,
        },
      },
      { new: true },
    );

    if (!attendance) {
      throw new ConflictException('Attendance session was already closed');
    }

    return {
      message: 'Clock-out successful',
      attendance,
      totalWorkSeconds,
      totalWorkHours: formatDuration(totalWorkSeconds),
    };
  }

  // EMPLOYEE: TODAY (used by the employee dashboard)
  async getTodayAttendance(employeeId: string, companyId: string) {
    const timezone = await this.getTimezone(companyId);
    const today = getDateInTimezone(new Date(), timezone);

    // Also load an active session that started on an earlier day
    const sessions = await this.attendanceModel
      .find({
        employeeId: new Types.ObjectId(employeeId),
        companyId: new Types.ObjectId(companyId),
        $or: [{ date: today }, { status: AttendanceStatus.WORKING }],
      })
      .sort({ clockIn: 1 })
      .lean();

    const now = new Date();
    const records = sessions.map((session) =>
      this.addLiveDuration(session, now),
    );

    const totalWorkSeconds = records.reduce(
      (total, record) => total + record.totalWorkSeconds,
      0,
    );

    const active = records.find(
      (record) => record.status === AttendanceStatus.WORKING,
    );
    const last = records[records.length - 1];

    return {
      date: today,
      status: active
        ? 'working'
        : records.length > 0
          ? 'completed'
          : 'not_started',
      isClockedIn: !!active,
      clockIn: records[0]?.clockIn ?? null,
      clockOut: active ? null : (last?.clockOut ?? null),
      totalWorkSeconds,
      totalWorkHours: formatDuration(totalWorkSeconds),
      sessions: records,
    };
  }

  // ATTENDANCE HISTORY (employee: own records, admin: any employee of the company)
  async getEmployeeHistory(
    employeeId: string,
    companyId: string,
    from?: string,
    to?: string,
    page = 1,
    limit = 10,
  ) {
    this.validateRange(from, to);

    const filter: any = {
      employeeId: new Types.ObjectId(employeeId),
      companyId: new Types.ObjectId(companyId),
    };

    if (from || to) {
      filter.date = {};

      if (from) filter.date.$gte = from;
      if (to) filter.date.$lte = to;
    }

    const [records, total] = await Promise.all([
      this.attendanceModel
        .find(filter)
        .sort({ date: -1, clockIn: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      this.attendanceModel.countDocuments(filter),
    ]);

    const now = new Date();

    return {
      records: records.map((record) => this.addLiveDuration(record, now)),
      pagination: buildPagination(total, page, limit),
    };
  }

  // Total seconds per work date. Pass employeeId for one employee,
  // or leave it out for the whole company.
  async getDailyTotals(
    companyId: string,
    from: string,
    to: string,
    employeeId?: string,
  ) {
    const match: any = {
      companyId: new Types.ObjectId(companyId),
      date: { $gte: from, $lte: to },
    };

    if (employeeId) {
      match.employeeId = new Types.ObjectId(employeeId);
    }

    const rows = await this.attendanceModel.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$date',
          totalWorkSeconds: { $sum: this.secondsExpression(new Date()) },
          sessions: { $sum: 1 },
          employees: { $addToSet: '$employeeId' },
        },
      },
      {
        $project: {
          _id: 0,
          date: '$_id',
          totalWorkSeconds: 1,
          sessions: 1,
          employeeCount: { $size: '$employees' },
        },
      },
      { $sort: { date: 1 } },
    ]);

    return rows as {
      date: string;
      totalWorkSeconds: number;
      sessions: number;
      employeeCount: number;
    }[];
  }

  // Daily, weekly and monthly working hours around one date.
  // Used by both dashboards and by the admin's employee details.
  async getWorkSummary(
    companyId: string,
    employeeId?: string,
    date?: string,
  ) {
    const timezone = await this.getTimezone(companyId);
    const today = getDateInTimezone(new Date(), timezone);
    const day = date ?? today;

    if (!isValidDate(day)) {
      throw new BadRequestException('Date must be in YYYY-MM-DD format');
    }

    const week = getWeekRange(day);
    const month = getMonthRange(day);

    // One query covers both the week and the month
    const from = week.from < month.from ? week.from : month.from;
    const to = week.to > month.to ? week.to : month.to;

    const daily = await this.getDailyTotals(
      companyId,
      from,
      to,
      employeeId,
    );

    const sumRange = (range: { from: string; to: string }) => {
      const rows = daily.filter(
        (row) => row.date >= range.from && row.date <= range.to,
      );
      const totalWorkSeconds = rows.reduce(
        (total, row) => total + row.totalWorkSeconds,
        0,
      );

      return {
        from: range.from,
        to: range.to,
        totalWorkSeconds,
        totalWorkHours: formatDuration(totalWorkSeconds),
        workingDays: rows.length,
      };
    };

    const dayRow = daily.find((row) => row.date === day);
    const dayTotal = dayRow?.totalWorkSeconds ?? 0;

    // Every day of the week, including days with no work
    const weekDays: {
      date: string;
      totalWorkSeconds: number;
      totalWorkHours: string;
    }[] = [];

    for (let index = 0; index < 7; index++) {
      const weekDate = addDays(week.from, index);
      const seconds =
        daily.find((row) => row.date === weekDate)?.totalWorkSeconds ?? 0;

      weekDays.push({
        date: weekDate,
        totalWorkSeconds: seconds,
        totalWorkHours: formatDuration(seconds),
      });
    }

    return {
      timezone,
      today,
      date: day,
      day: {
        date: day,
        totalWorkSeconds: dayTotal,
        totalWorkHours: formatDuration(dayTotal),
      },
      week: { ...sumRange(week), days: weekDays },
      month: sumRange(month),
    };
  }

  // ADMIN DASHBOARD: one summary per employee for one date
  async getDaySummaryByEmployee(companyId: string, date: string) {
    const rows = await this.attendanceModel.aggregate([
      {
        $match: {
          companyId: new Types.ObjectId(companyId),
          date,
        },
      },
      {
        $group: {
          _id: '$employeeId',
          sessions: { $sum: 1 },
          totalWorkSeconds: { $sum: this.secondsExpression(new Date()) },
          firstClockIn: { $min: '$clockIn' },
          lastClockOut: { $max: '$clockOut' },
          isWorking: {
            $max: {
              $cond: [
                { $eq: ['$status', AttendanceStatus.WORKING] },
                1,
                0,
              ],
            },
          },
        },
      },
    ]);

    return rows as {
      _id: Types.ObjectId;
      sessions: number;
      totalWorkSeconds: number;
      firstClockIn: Date;
      lastClockOut: Date | null;
      isWorking: number;
    }[];
  }

  // Everyone in the company who is clocked in right now
  async countCurrentlyWorking(companyId: string) {
    const employees = await this.attendanceModel.distinct('employeeId', {
      companyId: new Types.ObjectId(companyId),
      status: AttendanceStatus.WORKING,
    });

    return employees.length;
  }

  // Latest attendance records (whole company, or one employee)
  async getRecentAttendance(
    companyId: string,
    limit = 10,
    employeeId?: string,
  ) {
    const filter: any = { companyId: new Types.ObjectId(companyId) };

    if (employeeId) {
      filter.employeeId = new Types.ObjectId(employeeId);
    }

    const query = this.attendanceModel
      .find(filter)
      .sort({ clockIn: -1 })
      .limit(limit);

    if (!employeeId) {
      query.populate('employeeId', 'name email');
    }

    const records = await query.lean();
    const now = new Date();

    return records.map((record) => this.addLiveDuration(record, now));
  }

  private validateRange(from?: string, to?: string) {
    for (const date of [from, to]) {
      if (date && !isValidDate(date)) {
        throw new BadRequestException('Invalid date');
      }
    }

    if (from && to && from > to) {
      throw new BadRequestException('from must be before to');
    }
  }
}
