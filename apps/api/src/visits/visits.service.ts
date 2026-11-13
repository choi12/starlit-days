// 방문 한 번을 visits 표에 저장한다
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Utm } from '@starlit-days/shared';
import { Repository } from 'typeorm';
import { Visit } from './visit.entity.js';

@Injectable()
export class VisitsService {
  constructor(
    @InjectRepository(Visit) private readonly visits: Repository<Visit>,
  ) {}

  async create(utm: Utm): Promise<void> {
    await this.visits.insert({
      utmSource: utm.utm_source,
      utmMedium: utm.utm_medium,
      utmCampaign: utm.utm_campaign,
      utmContent: utm.utm_content,
      createdAt: new Date(),
    });
  }
}
