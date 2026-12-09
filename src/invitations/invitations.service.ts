import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';

import { escapeRegex } from '../common/query.util.js';
import {
  Invitation,
  InvitationDocument,
  InvitationStatus,
} from './schemas/invitation.schema.js';

export type InviteResult = 'invited' | 'already_invited';

@Injectable()
export class InvitationsService {
  constructor(
    @InjectModel(Invitation.name)
    private invitationModel: Model<InvitationDocument>,
  ) {}

  // Add an email to a company. Revoked invitations are re-opened.
  async invite(
    companyId: string,
    email: string,
    invitedBy: string,
  ): Promise<InviteResult> {
    const companyObjectId = new Types.ObjectId(companyId);
    const normalizedEmail = email.toLowerCase();

    const existing = await this.invitationModel.findOne({
      companyId: companyObjectId,
      email: normalizedEmail,
    });

    if (existing) {
      if (existing.status === InvitationStatus.PENDING) {
        return 'already_invited';
      }

      existing.status = InvitationStatus.PENDING;
      existing.invitedBy = new Types.ObjectId(invitedBy);
      existing.userId = null;
      existing.acceptedAt = null;
      await existing.save();

      return 'invited';
    }

    try {
      await this.invitationModel.create({
        companyId: companyObjectId,
        email: normalizedEmail,
        invitedBy: new Types.ObjectId(invitedBy),
      });

      return 'invited';
    } catch (error: any) {
      // Two admins added the same email at the same moment
      if (error.code === 11000) {
        return 'already_invited';
      }

      throw error;
    }
  }

  // Oldest pending invitation for this email (used at employee signup)
  async findPendingByEmail(email: string) {
    return this.invitationModel
      .findOne({
        email: email.toLowerCase(),
        status: InvitationStatus.PENDING,
      })
      .sort({ createdAt: 1 })
      .exec();
  }

  async hasRevokedInvitation(email: string) {
    const count = await this.invitationModel.countDocuments({
      email: email.toLowerCase(),
      status: InvitationStatus.REVOKED,
    });

    return count > 0;
  }

  // Only succeeds if the invitation is still pending (safe against double signup)
  async markAccepted(
    id: string,
    userId: string,
    session?: ClientSession,
  ) {
    return this.invitationModel.findOneAndUpdate(
      { _id: id, status: InvitationStatus.PENDING },
      {
        $set: {
          status: InvitationStatus.ACCEPTED,
          userId: new Types.ObjectId(userId),
          acceptedAt: new Date(),
        },
      },
      { new: true, session },
    );
  }

  async findInCompany(id: string, companyId: string) {
    return this.invitationModel
      .findOne({ _id: id, companyId: new Types.ObjectId(companyId) })
      .lean();
  }

  async revoke(id: string, companyId: string) {
    const invitation = await this.invitationModel.findOneAndUpdate(
      {
        _id: id,
        companyId: new Types.ObjectId(companyId),
        status: InvitationStatus.PENDING,
      },
      { $set: { status: InvitationStatus.REVOKED } },
      { new: true },
    );

    if (!invitation) {
      throw new BadRequestException(
        'Only pending invitations can be revoked',
      );
    }

    return invitation;
  }

  async countPending(companyId: string) {
    return this.invitationModel.countDocuments({
      companyId: new Types.ObjectId(companyId),
      status: InvitationStatus.PENDING,
    });
  }

  async list(
    companyId: string,
    options: {
      status: InvitationStatus;
      search?: string;
      sortBy: string;
      order: 'asc' | 'desc';
      page: number;
      limit: number;
    },
  ) {
    const filter: any = {
      companyId: new Types.ObjectId(companyId),
      status: options.status,
    };

    if (options.search) {
      filter.email = new RegExp(escapeRegex(options.search), 'i');
    }

    // Invitations have no name, so sort by email or date only
    const sortField = options.sortBy === 'email' ? 'email' : 'createdAt';
    const direction = options.order === 'asc' ? 1 : -1;

    const [items, total] = await Promise.all([
      this.invitationModel
        .find(filter)
        .sort({ [sortField]: direction, _id: direction })
        .skip((options.page - 1) * options.limit)
        .limit(options.limit)
        .lean(),
      this.invitationModel.countDocuments(filter),
    ]);

    return { items, total };
  }
}
