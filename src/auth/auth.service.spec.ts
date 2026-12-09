import { ConflictException, ForbiddenException } from '@nestjs/common';
import { Types } from 'mongoose';

import { AuthService, NO_WORKSPACE_MESSAGE } from './auth.service.js';
import { UserRole } from '../users/schemas/user.schema.js';

function createService() {
  const companyId = new Types.ObjectId();

  const usersService: any = {
    findByEmail: vi.fn().mockResolvedValue(null),
    create: vi.fn().mockImplementation(async (data: any) => ({
      _id: new Types.ObjectId(),
      ...data,
    })),
  };

  const companiesService: any = {
    findByEmail: vi.fn().mockResolvedValue(null),
    create: vi.fn().mockImplementation(async (data: any) => ({
      _id: companyId,
      ...data,
    })),
  };

  const invitationsService: any = {
    findPendingByEmail: vi.fn().mockResolvedValue(null),
    hasRevokedInvitation: vi.fn().mockResolvedValue(false),
    markAccepted: vi.fn().mockResolvedValue({ status: 'accepted' }),
  };

  const jwtService: any = { signAsync: vi.fn().mockResolvedValue('token') };

  // Fake transaction: runs the callback and passes errors through
  const session = {
    withTransaction: async (callback: () => Promise<void>) => callback(),
    endSession: vi.fn(),
  };
  const connection: any = { startSession: vi.fn().mockResolvedValue(session) };

  const service = new AuthService(
    usersService,
    companiesService,
    invitationsService,
    jwtService,
    connection,
  );

  return { service, usersService, companiesService, invitationsService, jwtService, session, companyId };
}

const registerDto = {
  companyName: 'Acme',
  companyEmail: 'Info@Acme.com',
  adminName: 'Alice',
  adminEmail: 'Alice@Acme.com',
  password: 'password123',
};

describe('AuthService', () => {
  describe('registerCompany', () => {
    it('creates the company and an admin linked to it', async () => {
      const { service, usersService, companiesService, companyId } = createService();

      const result = await service.registerCompany(registerDto);

      expect(companiesService.create).toHaveBeenCalledTimes(1);
      const adminData = usersService.create.mock.calls[0][0];
      expect(adminData.role).toBe(UserRole.ADMIN);
      expect(adminData.companyId).toBe(companyId);
      expect(adminData.email).toBe('alice@acme.com');
      expect(adminData.password).not.toBe('password123');
      expect(result.accessToken).toBe('token');
      expect(JSON.stringify(result)).not.toContain('password');
    });

    it('rejects a duplicate admin email', async () => {
      const { service, usersService, companiesService } = createService();
      usersService.findByEmail.mockResolvedValue({ _id: new Types.ObjectId() });

      await expect(service.registerCompany(registerDto)).rejects.toBeInstanceOf(ConflictException);
      expect(companiesService.create).not.toHaveBeenCalled();
    });

    it('rejects a duplicate company email', async () => {
      const { service, companiesService } = createService();
      companiesService.findByEmail.mockResolvedValue({ _id: new Types.ObjectId() });

      await expect(service.registerCompany(registerDto)).rejects.toBeInstanceOf(ConflictException);
    });

    it('fails (so the transaction rolls back) when admin creation fails', async () => {
      const { service, usersService, jwtService, session } = createService();
      usersService.create.mockRejectedValue(new Error('db error'));

      await expect(service.registerCompany(registerDto)).rejects.toThrow('db error');
      expect(jwtService.signAsync).not.toHaveBeenCalled();
      expect(session.endSession).toHaveBeenCalled();
    });
  });

  describe('signup', () => {
    const signupDto = { name: 'Bob', email: 'bob@acme.com', password: 'password123' };

    it('rejects an email that was not added to any workspace', async () => {
      const { service } = createService();

      await expect(service.signup(signupDto)).rejects.toThrow(NO_WORKSPACE_MESSAGE);
      await expect(service.signup(signupDto)).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('rejects an already registered email', async () => {
      const { service, usersService } = createService();
      usersService.findByEmail.mockResolvedValue({ _id: new Types.ObjectId() });

      await expect(service.signup(signupDto)).rejects.toBeInstanceOf(ConflictException);
    });

    it('takes company and role from the invitation', async () => {
      const { service, usersService, invitationsService } = createService();
      const invitationCompanyId = new Types.ObjectId();
      invitationsService.findPendingByEmail.mockResolvedValue({
        _id: new Types.ObjectId(),
        companyId: invitationCompanyId,
      });

      await service.signup(signupDto);

      const userData = usersService.create.mock.calls[0][0];
      expect(userData.role).toBe(UserRole.EMPLOYEE);
      expect(userData.companyId).toBe(invitationCompanyId);
      expect(invitationsService.markAccepted).toHaveBeenCalledTimes(1);
    });

    it('fails when the invitation was already used by someone else', async () => {
      const { service, invitationsService } = createService();
      invitationsService.findPendingByEmail.mockResolvedValue({
        _id: new Types.ObjectId(),
        companyId: new Types.ObjectId(),
      });
      invitationsService.markAccepted.mockResolvedValue(null);

      await expect(service.signup(signupDto)).rejects.toBeInstanceOf(ConflictException);
    });
  });
});
