// 관리자 명단 화면의 가린 목록, 주소로 찾기, 소식 수신 끊기, 삭제. 모든 일을 접속기록에 남긴다
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { normalizeEmail } from '@starlit-days/shared';
import { DataSource, Repository } from 'typeorm';
import {
  type AccessEntry,
  AccessLogsService,
} from '../access-logs/access-logs.service.js';
import { Signup } from '../signups/signup.entity.js';
import { maskEmail } from './mask-email.js';

export const SIGNUP_PAGE_SIZE = 50;

// 접속기록의 누가·어디서
export type Actor = Pick<AccessEntry, 'admin' | 'ip'>;

// 목록 한 줄. 신청이 들어오는지 보는 데 필요한 것만 담는다
export type SignupListRow = {
  id: number;
  maskedEmail: string;
  createdAt: string;
  utmSource: string | null;
  consentVersion: string;
  newsletterOptIn: boolean;
};

// 찾은 한 건. 정보주체의 열람 요구에 답할 수 있게 저장한 값을 모두 담는다
export type SignupDetail = {
  id: number;
  email: string;
  goal: string | null;
  newsletterOptIn: boolean;
  newsletterConsentAt: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmContent: string | null;
  consentVersion: string;
  createdAt: string;
};

@Injectable()
export class AdminSignupsService {
  constructor(
    @InjectRepository(Signup) private readonly signups: Repository<Signup>,
    private readonly dataSource: DataSource,
    private readonly accessLogs: AccessLogsService,
  ) {}

  // 최근 신청부터 한 쪽씩. 화면에 보낸 신청 번호를 남긴다
  async list(
    page: number,
    actor: Actor,
  ): Promise<{ rows: SignupListRow[]; total: number }> {
    const [signups, total] = await this.signups.findAndCount({
      order: { id: 'DESC' },
      skip: (page - 1) * SIGNUP_PAGE_SIZE,
      take: SIGNUP_PAGE_SIZE,
    });
    await this.accessLogs.record({
      ...actor,
      action: 'signups.list',
      detail: `${page}쪽`,
      signupIds: signups.map(({ id }) => id),
    });
    return {
      rows: signups.map((signup) => ({
        id: signup.id,
        maskedEmail: maskEmail(signup.email),
        createdAt: signup.createdAt.toISOString(),
        utmSource: signup.utmSource,
        consentVersion: signup.consentVersion,
        newsletterOptIn: signup.newsletterOptIn,
      })),
      total,
    };
  }

  // 신청할 때와 같은 규칙으로 주소를 맞춰 찾는다. 입력한 주소는 기록에 남기지 않고 찾은 번호만 남긴다
  async findByEmail(email: string, actor: Actor): Promise<SignupDetail | null> {
    const signup = await this.signups.findOneBy({
      email: normalizeEmail(email),
    });
    await this.accessLogs.record({
      ...actor,
      action: 'signups.search',
      ...(signup ? { signupIds: [signup.id] } : { detail: '없음' }),
    });
    return signup && toDetail(signup);
  }

  // 소식 동의와 동의 시각을 지운다(처리방침 4번: 수신을 거부하면 지체 없이 파기). 없는 번호면 null
  async unsubscribe(id: number, actor: Actor): Promise<SignupDetail | null> {
    return this.dataSource.transaction(async (manager) => {
      const signup = await manager.findOneBy(Signup, { id });
      if (!signup) return null;
      signup.newsletterOptIn = false;
      signup.newsletterConsentAt = null;
      await manager.update(
        Signup,
        { id },
        { newsletterOptIn: false, newsletterConsentAt: null },
      );
      await this.accessLogs.record(
        { ...actor, action: 'signups.unsubscribe', signupIds: [id] },
        manager,
      );
      return toDetail(signup);
    });
  }

  // 신청을 지운다. 없는 번호면 false
  async remove(id: number, actor: Actor): Promise<boolean> {
    return this.dataSource.transaction(async (manager) => {
      const { affected } = await manager.delete(Signup, { id });
      if (affected !== 1) return false;
      await this.accessLogs.record(
        { ...actor, action: 'signups.delete', signupIds: [id] },
        manager,
      );
      return true;
    });
  }
}

function toDetail(signup: Signup): SignupDetail {
  return {
    id: signup.id,
    email: signup.email,
    goal: signup.goal,
    newsletterOptIn: signup.newsletterOptIn,
    newsletterConsentAt: signup.newsletterConsentAt?.toISOString() ?? null,
    utmSource: signup.utmSource,
    utmMedium: signup.utmMedium,
    utmCampaign: signup.utmCampaign,
    utmContent: signup.utmContent,
    consentVersion: signup.consentVersion,
    createdAt: signup.createdAt.toISOString(),
  };
}
