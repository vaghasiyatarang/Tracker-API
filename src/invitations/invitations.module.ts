import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { InvitationsService } from './invitations.service.js';
import {
  Invitation,
  InvitationSchema,
} from './schemas/invitation.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Invitation.name, schema: InvitationSchema },
    ]),
  ],
  providers: [InvitationsService],
  exports: [InvitationsService],
})
export class InvitationsModule {}
