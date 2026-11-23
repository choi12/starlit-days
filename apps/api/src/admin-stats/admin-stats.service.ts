// 기간 안의 방문·신청을 utm_source별로 세어 채널별 지표로 만든다
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { ObjectLiteral, Repository } from 'typeorm';
import { Signup } from '../signups/signup.entity.js';
import { Visit } from '../visits/visit.entity.js';
import {
  type ChannelCounts,
  type SourceCount,
  tallyChannels,
} from './channel-stats.js';
import type { TimeRange } from '../common/date-range.js';

@Injectable()
export class AdminStatsService {
  constructor(
    @InjectRepository(Visit) private readonly visits: Repository<Visit>,
    @InjectRepository(Signup) private readonly signups: Repository<Signup>,
  ) {}

  async channelStats(range: TimeRange): Promise<ChannelCounts> {
    const [visits, signups] = await Promise.all([
      countBySource(this.visits, range),
      countBySource(this.signups, range),
    ]);
    return tallyChannels(visits, signups);
  }
}

// 두 표 모두 utm_source와 created_at 칸이 있다
async function countBySource<T extends ObjectLiteral>(
  repository: Repository<T>,
  { start, end }: TimeRange,
): Promise<SourceCount[]> {
  const query = repository
    .createQueryBuilder('row')
    .select('row.utmSource', 'source')
    .addSelect('COUNT(*)', 'count')
    .groupBy('row.utmSource');
  if (start) query.andWhere('row.createdAt >= :start', { start });
  if (end) query.andWhere('row.createdAt < :end', { end });
  // MySQL 드라이버는 COUNT 결과(BIGINT)를 글자로 준다
  const rows = await query.getRawMany<{
    source: string | null;
    count: string;
  }>();
  return rows.map(({ source, count }) => ({ source, count: Number(count) }));
}
