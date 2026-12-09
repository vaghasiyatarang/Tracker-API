import { IsOptional, Matches } from 'class-validator';

export class DashboardQueryDto {
  // Show the dashboard for this day (and the week/month around it).
  // Defaults to today in the company's timezone.
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'date must be in YYYY-MM-DD format',
  })
  date?: string;
}
