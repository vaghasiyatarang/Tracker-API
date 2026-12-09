import { Injectable } from '@nestjs/common';

import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';

import { escapeRegex } from '../common/query.util.js';
import {
  User,
  UserDocument,
  UserRole,
} from './schemas/user.schema.js';

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name)
    private userModel: Model<UserDocument>,
  ) {}

  // COMMON USER CREATION (used for both admin and employee).
  // Pass a session to create the user inside a transaction.
  async create(userData: Partial<User>, session?: ClientSession) {
    if (session) {
      const [user] = await this.userModel.create([userData as any], {
        session,
      });

      return user;
    }

    return this.userModel.create(userData);
  }

  async findByEmail(email: string) {
    return this.userModel
      .findOne({ email: email.toLowerCase() })
      .select('+password')
      .exec();
  }

  async findById(id: string) {
    return this.userModel.findById(id).exec();
  }

  // Employee of one company only (never returns admins or other companies)
  async findEmployeeInCompany(id: string, companyId: string) {
    return this.userModel
      .findOne({
        _id: id,
        companyId: new Types.ObjectId(companyId),
        role: UserRole.EMPLOYEE,
      })
      .lean();
  }

  async countEmployees(companyId: string, isActive?: boolean) {
    const filter: any = {
      companyId: new Types.ObjectId(companyId),
      role: UserRole.EMPLOYEE,
    };

    if (isActive !== undefined) {
      filter.isActive = isActive;
    }

    return this.userModel.countDocuments(filter);
  }

  async findActiveEmployees(companyId: string) {
    return this.userModel
      .find({
        companyId: new Types.ObjectId(companyId),
        role: UserRole.EMPLOYEE,
        isActive: true,
      })
      .sort({ name: 1 })
      .lean();
  }

  async listEmployees(
    companyId: string,
    options: {
      search?: string;
      isActive?: boolean;
      sortBy: string;
      order: 'asc' | 'desc';
      page: number;
      limit: number;
    },
  ) {
    const filter: any = {
      companyId: new Types.ObjectId(companyId),
      role: UserRole.EMPLOYEE,
    };

    if (options.isActive !== undefined) {
      filter.isActive = options.isActive;
    }

    if (options.search) {
      const pattern = new RegExp(escapeRegex(options.search), 'i');
      filter.$or = [{ name: pattern }, { email: pattern }];
    }

    const direction = options.order === 'asc' ? 1 : -1;

    const [items, total] = await Promise.all([
      this.userModel
        .find(filter)
        .sort({ [options.sortBy]: direction, _id: direction })
        .skip((options.page - 1) * options.limit)
        .limit(options.limit)
        .lean(),
      this.userModel.countDocuments(filter),
    ]);

    return { items, total };
  }

  async updateEmployee(
    id: string,
    companyId: string,
    data: { name?: string; isActive?: boolean },
  ) {
    return this.userModel
      .findOneAndUpdate(
        {
          _id: id,
          companyId: new Types.ObjectId(companyId),
          role: UserRole.EMPLOYEE,
        },
        { $set: data },
        { new: true },
      )
      .lean();
  }
}
