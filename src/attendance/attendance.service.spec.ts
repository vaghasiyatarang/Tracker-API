import { BadRequestException, ConflictException } from '@nestjs/common';
import { Types } from 'mongoose';

import { AttendanceService } from './attendance.service.js';
import { AttendanceStatus } from './schemas/attendance.schema.js';

const employeeId = new Types.ObjectId().toString();
const companyId = new Types.ObjectId().toString();

function createService() {
  const attendanceModel: any = {
    findOne: vi.fn().mockResolvedValue(null),
    create: vi.fn().mockImplementation(async (data: any) => ({ _id: new Types.ObjectId(), ...data })),
    findOneAndUpdate: vi.fn(),
  };
  const companiesService: any = {
    findById: vi.fn().mockResolvedValue({ timezone: 'UTC' }),
  };

  return { service: new AttendanceService(attendanceModel, companiesService), attendanceModel };
}

describe('AttendanceService', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  describe('clockIn', () => {
    it('creates a working session with server time and the company id', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-12-07T09:00:00Z'));
      const { service, attendanceModel } = createService();

      await service.clockIn(employeeId, companyId);

      const data = attendanceModel.create.mock.calls[0][0];
      expect(data.clockIn.toISOString()).toBe('2026-12-07T09:00:00.000Z');
      expect(data.date).toBe('2026-12-07');
      expect(data.status).toBe(AttendanceStatus.WORKING);
      expect(data.companyId.toString()).toBe(companyId);
    });

    it('rejects a second clock-in', async () => {
      const { service, attendanceModel } = createService();
      attendanceModel.findOne.mockResolvedValue({ _id: new Types.ObjectId() });

      await expect(service.clockIn(employeeId, companyId)).rejects.toBeInstanceOf(ConflictException);
      expect(attendanceModel.create).not.toHaveBeenCalled();
    });

    it('handles two requests at the same moment (duplicate key)', async () => {
      const { service, attendanceModel } = createService();
      attendanceModel.create.mockRejectedValue({ code: 11000 });

      await expect(service.clockIn(employeeId, companyId)).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('clockOut', () => {
    it('rejects clock-out without an active clock-in', async () => {
      const { service } = createService();

      await expect(service.clockOut(employeeId, companyId)).rejects.toBeInstanceOf(BadRequestException);
    });

    it('calculates working seconds from server time', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-12-07T11:00:30Z'));
      const { service, attendanceModel } = createService();
      attendanceModel.findOne.mockResolvedValue({
        _id: new Types.ObjectId(),
        clockIn: new Date('2026-12-07T09:00:00Z'),
      });
      attendanceModel.findOneAndUpdate.mockResolvedValue({ status: AttendanceStatus.COMPLETED });

      const result = await service.clockOut(employeeId, companyId);

      expect(result.totalWorkSeconds).toBe(7230);
      expect(result.totalWorkHours).toBe('2h 0m');
      const update = attendanceModel.findOneAndUpdate.mock.calls[0][1];
      expect(update.$set.status).toBe(AttendanceStatus.COMPLETED);
      expect(update.$set.totalWorkSeconds).toBe(7230);
    });

    it('rejects when the session was closed by another request first', async () => {
      const { service, attendanceModel } = createService();
      attendanceModel.findOne.mockResolvedValue({ _id: new Types.ObjectId(), clockIn: new Date() });
      attendanceModel.findOneAndUpdate.mockResolvedValue(null);

      await expect(service.clockOut(employeeId, companyId)).rejects.toBeInstanceOf(ConflictException);
    });
  });
});
