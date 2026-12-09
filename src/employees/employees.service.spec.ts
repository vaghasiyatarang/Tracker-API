import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';

import { EmployeesService } from './employees.service.js';

const companyId = new Types.ObjectId().toString();
const adminId = new Types.ObjectId().toString();

function createService() {
  const usersService: any = {
    findByEmail: vi.fn().mockResolvedValue(null),
    findEmployeeInCompany: vi.fn().mockResolvedValue(null),
    updateEmployee: vi.fn(),
  };
  const invitationsService: any = {
    invite: vi.fn().mockResolvedValue('invited'),
    findInCompany: vi.fn().mockResolvedValue(null),
    revoke: vi.fn(),
  };
  const attendanceService: any = {};

  return {
    service: new EmployeesService(usersService, invitationsService, attendanceService),
    usersService,
    invitationsService,
  };
}

describe('EmployeesService', () => {
  it('adds emails once each, lower-cased', async () => {
    const { service, invitationsService } = createService();

    const result = await service.addEmployees(companyId, adminId, {
      emails: ['A@x.com', 'a@x.com', 'b@x.com'],
    });

    expect(invitationsService.invite).toHaveBeenCalledTimes(2);
    expect(result.results.map((item) => item.email)).toEqual(['a@x.com', 'b@x.com']);
  });

  it('does not invite an email that already has an account', async () => {
    const { service, usersService, invitationsService } = createService();
    usersService.findByEmail.mockResolvedValue({ _id: new Types.ObjectId() });

    const result = await service.addEmployees(companyId, adminId, { emails: ['a@x.com'] });

    expect(result.results[0].result).toBe('already_registered');
    expect(invitationsService.invite).not.toHaveBeenCalled();
  });

  it('rejects an invalid id', async () => {
    const { service } = createService();

    await expect(service.updateEmployee(companyId, 'bad-id', { name: 'x' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('returns not found for an employee of another company', async () => {
    const { service } = createService();
    const id = new Types.ObjectId().toString();

    await expect(service.updateEmployee(companyId, id, { name: 'x' })).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.getEmployeeDetails(companyId, id, { page: 1, limit: 10 })).rejects.toBeInstanceOf(NotFoundException);
  });

  it('deactivates a registered employee', async () => {
    const { service, usersService } = createService();
    const id = new Types.ObjectId().toString();
    usersService.findEmployeeInCompany.mockResolvedValue({ _id: id });
    usersService.updateEmployee.mockResolvedValue({ _id: id, name: 'A', email: 'a@x.com', isActive: false });

    const result = await service.updateEmployee(companyId, id, { status: 'inactive' });

    expect(usersService.updateEmployee).toHaveBeenCalledWith(id, companyId, { isActive: false });
    expect(result.employee.status).toBe('inactive');
  });

  it('revokes a pending invitation', async () => {
    const { service, invitationsService } = createService();
    const id = new Types.ObjectId().toString();
    invitationsService.findInCompany.mockResolvedValue({ _id: id });
    invitationsService.revoke.mockResolvedValue({ _id: id, email: 'a@x.com', status: 'revoked' });

    const result = await service.updateEmployee(companyId, id, { status: 'revoked' });

    expect(invitationsService.revoke).toHaveBeenCalledWith(id, companyId);
    expect(result.employee.status).toBe('revoked');
  });
});
