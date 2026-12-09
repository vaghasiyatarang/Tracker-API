import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model } from 'mongoose';

import { Company, CompanyDocument } from './schemas/company.schema.js';

@Injectable()
export class CompaniesService {
  constructor(
    @InjectModel(Company.name)
    private companyModel: Model<CompanyDocument>,
  ) {}

  async create(companyData: Partial<Company>, session?: ClientSession) {
    const [company] = await this.companyModel.create(
      [companyData as any],
      { session },
    );

    return company;
  }

  async findById(id: string) {
    return this.companyModel.findById(id).exec();
  }

  async findByEmail(email: string) {
    return this.companyModel
      .findOne({ email: email.toLowerCase() })
      .exec();
  }
}
