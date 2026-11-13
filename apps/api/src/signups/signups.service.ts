// 검증한 사전 신청을 signups 표에 저장한다
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  CONSENT_VERSION,
  type Signup as ValidSignup,
} from '@starlit-days/shared';
import { QueryFailedError, Repository } from 'typeorm';
import { Signup } from './signup.entity.js';

@Injectable()
export class SignupsService {
  constructor(
    @InjectRepository(Signup) private readonly signups: Repository<Signup>,
  ) {}

  // 이미 신청한 주소면 처음 신청을 그대로 두고 조용히 끝낸다
  async create(signup: ValidSignup): Promise<void> {
    const now = new Date();
    try {
      await this.signups.insert({
        email: signup.email,
        goal: signup.goal,
        newsletterOptIn: signup.newsletter,
        newsletterConsentAt: signup.newsletter ? now : null,
        utmSource: signup.utm_source,
        utmMedium: signup.utm_medium,
        utmCampaign: signup.utm_campaign,
        utmContent: signup.utm_content,
        consentVersion: CONSENT_VERSION,
        createdAt: now,
      });
    } catch (error) {
      // INSERT IGNORE는 길이 초과 같은 다른 오류까지 경고로 바꿔서 쓰지 않는다
      if (isDuplicateEntry(error)) return;
      throw error;
    }
  }
}

// 고유 키(email)가 겹친 MySQL 오류(1062)인지 본다
function isDuplicateEntry(error: unknown): boolean {
  return (
    error instanceof QueryFailedError &&
    (error.driverError as { code?: unknown }).code === 'ER_DUP_ENTRY'
  );
}
