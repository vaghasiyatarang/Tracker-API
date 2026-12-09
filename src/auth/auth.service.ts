import {
  Injectable,
  ConflictException,
  ForbiddenException,
  BadRequestException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';

import { InjectConnection } from '@nestjs/mongoose';
import { JwtService } from '@nestjs/jwt';
import type { Connection } from 'mongoose';
import * as bcrypt from 'bcrypt';

import { UsersService } from '../users/users.service.js';
import { CompaniesService } from '../companies/companies.service.js';
import { InvitationsService } from '../invitations/invitations.service.js';
import { SignupDto } from './dto/signup.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterCompanyDto } from './dto/register-company.dto.js';
import { UserRole } from '../users/schemas/user.schema.js';
import { isValidTimezone } from '../common/time.util.js';

export const NO_WORKSPACE_MESSAGE =
  'Your account has not been added to any workspace. Please contact your company administrator and ask them to add your email address to the workspace.';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private usersService: UsersService,
    private companiesService: CompaniesService,
    private invitationsService: InvitationsService,
    private jwtService: JwtService,
    @InjectConnection() private connection: Connection,
  ) {}

  // COMPANY + ADMIN REGISTRATION
  // Company and admin are created in ONE transaction:
  // if the admin cannot be created, the company is rolled back too.
  async registerCompany(registerCompanyDto: RegisterCompanyDto) {
    const {
      companyName,
      companyEmail,
      timezone,
      adminName,
      adminEmail,
      password,
    } = registerCompanyDto;

    if (timezone && !isValidTimezone(timezone)) {
      throw new BadRequestException('Invalid timezone');
    }

    const [existingCompany, existingUser] = await Promise.all([
      this.companiesService.findByEmail(companyEmail),
      this.usersService.findByEmail(adminEmail),
    ]);

    if (existingCompany) {
      throw new ConflictException('Company email already exists');
    }

    if (existingUser) {
      throw new ConflictException('Email already exists');
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    let company: any;
    let admin: any;

    const session = await this.connection.startSession();

    try {
      await session.withTransaction(async () => {
        company = await this.companiesService.create(
          {
            name: companyName,
            email: companyEmail.toLowerCase(),
            timezone: timezone || 'UTC',
          },
          session,
        );

        admin = await this.usersService.create(
          {
            name: adminName,
            email: adminEmail.toLowerCase(),
            password: hashedPassword,
            role: UserRole.ADMIN,
            companyId: company._id,
          },
          session,
        );
      });
    } catch (error: any) {
      // Two requests with the same email at the same moment
      if (error.code === 11000) {
        throw new ConflictException('Company or admin email already exists');
      }

      throw error;
    } finally {
      await session.endSession();
    }

    this.logger.log(`Company registered: ${company._id}`);

    const accessToken = await this.createToken(admin);

    return {
      message: 'Company registered successfully',
      accessToken,
      user: this.formatUser(admin),
      company: this.formatCompany(company),
    };
  }

  // EMPLOYEE SIGNUP
  // Company and role always come from the invitation, never from the request.
  async signup(signupDto: SignupDto) {
    const { name, email, password } = signupDto;

    const existingUser = await this.usersService.findByEmail(email);

    if (existingUser) {
      throw new ConflictException('Email already exists');
    }

    const invitation =
      await this.invitationsService.findPendingByEmail(email);

    if (!invitation) {
      const wasRevoked =
        await this.invitationsService.hasRevokedInvitation(email);

      if (wasRevoked) {
        throw new ForbiddenException(
          'Your invitation has been revoked. Please contact your company administrator.',
        );
      }

      throw new ForbiddenException(NO_WORKSPACE_MESSAGE);
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    let user: any;

    const session = await this.connection.startSession();

    try {
      await session.withTransaction(async () => {
        user = await this.usersService.create(
          {
            name,
            email: email.toLowerCase(),
            password: hashedPassword,
            role: UserRole.EMPLOYEE,
            companyId: invitation.companyId,
          },
          session,
        );

        const accepted = await this.invitationsService.markAccepted(
          invitation._id.toString(),
          user._id.toString(),
          session,
        );

        // Someone else used this invitation first: undo the user creation
        if (!accepted) {
          throw new ConflictException('Invitation is no longer valid');
        }
      });
    } catch (error: any) {
      if (error.code === 11000) {
        throw new ConflictException('Email already exists');
      }

      throw error;
    } finally {
      await session.endSession();
    }

    return {
      message: 'Employee registered successfully',
      user: this.formatUser(user),
    };
  }

  // LOGIN FOR ADMIN AND EMPLOYEE
  async login(loginDto: LoginDto) {
    const { email, password } = loginDto;

    const user = await this.usersService.findByEmail(email);

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Account is inactive');
    }

    const company = user.companyId
      ? await this.companiesService.findById(user.companyId.toString())
      : null;

    if (!company) {
      throw new UnauthorizedException(
        'Account is not linked to a company',
      );
    }

    const accessToken = await this.createToken(user);

    return {
      message: 'Login successful',
      accessToken,
      user: this.formatUser(user),
      company: this.formatCompany(company),
    };
  }

  private createToken(user: any) {
    return this.jwtService.signAsync({
      sub: user._id.toString(),
      email: user.email,
      role: user.role,
      companyId: user.companyId.toString(),
    });
  }

  private formatUser(user: any) {
    return {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      companyId: user.companyId,
    };
  }

  private formatCompany(company: any) {
    return {
      id: company._id,
      name: company.name,
      email: company.email,
      timezone: company.timezone,
    };
  }
}
