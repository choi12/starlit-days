// 구글 계정으로 회원을 찾거나 만들어 세션을 주고, 내 정보·나와 펫 모습·펫 이름·닉네임과 이용 규칙 동의·하루 시각·계정 삭제를 맡는다
import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Avatar, PetKind } from '@starlit-days/pixel-art';
import { RULES_VERSION } from '@starlit-days/shared';
import { DataSource, Repository } from 'typeorm';
import { isDuplicateEntry } from '../common/mysql-errors.js';
import type { DaySettings } from './day-settings.js';
import { UserAvatar } from './user-avatar.entity.js';
import { UserPetName } from './user-pet-name.entity.js';
import { UserRuleAgreement } from './user-rule-agreement.entity.js';
import { User } from './user.entity.js';
import { UserIdentity } from './user-identity.entity.js';
import { UserSessionsService } from './user-sessions.service.js';

// avatar가 null이면 아직 나·펫 모습을 고르지 않았다. 앱은 꾸미기 화면으로 보낸다.
// nickname이 null이거나 rulesVersion(가장 최근에 동의한 이용 규칙 판)이 지금 판이 아니면 앱은 모습 다음에 닉네임 화면으로 보낸다.
// nicknameRemoved는 관리자가 신고를 처리하며 닉네임을 지웠고 회원이 아직 새로 짓지 않았다는 뜻이다. 앱은 닉네임 화면에 까닭을 띄운다.
// dayStartHour가 null이면 아직 하루가 바뀌는 시각을 고르지 않았다. 앱은 닉네임 다음에 그 화면으로 보낸다.
// petNames에 없는 펫은 아직 이름을 묻지 않았고, 값이 null이면 「그대로 둘래」라 기본 이름을 쓴다
export type Me = {
  id: number;
  createdAt: string;
  avatar: Avatar | null;
  nickname: string | null;
  nicknameRemoved: boolean;
  rulesVersion: string | null;
  petNames: Partial<Record<PetKind, string | null>>;
  dayStartHour: number | null;
  timeZone: string | null;
};

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(UserIdentity)
    private readonly identities: Repository<UserIdentity>,
    @InjectRepository(UserAvatar)
    private readonly avatars: Repository<UserAvatar>,
    @InjectRepository(UserPetName)
    private readonly petNames: Repository<UserPetName>,
    @InjectRepository(UserRuleAgreement)
    private readonly agreements: Repository<UserRuleAgreement>,
    private readonly sessions: UserSessionsService,
    private readonly dataSource: DataSource,
  ) {}

  // 이 구글 계정의 회원이면 새 세션 토큰, 아니면 아무것도 저장하지 않고 null
  async loginWithGoogle(subject: string): Promise<string | null> {
    const identity = await this.identities.findOneBy({
      provider: 'google',
      subject,
    });
    if (!identity) return null;
    const now = new Date();
    await this.users.update({ id: identity.userId }, { lastLoginAt: now });
    const token = await this.sessions.create(identity.userId, now);
    await this.sessions.deleteExpired(now);
    return token;
  }

  // 만 14세 이상을 확인한 사람의 회원·로그인 수단·세션을 한 트랜잭션에서 만든다.
  // 이미 회원이면(두 번 누르기, 동시 요청) 로그인으로 처리한다
  async signupWithGoogle(subject: string): Promise<string> {
    const existing = await this.loginWithGoogle(subject);
    if (existing) return existing;
    const now = new Date();
    try {
      const { userId, token } = await this.dataSource.transaction(
        async (manager) => {
          const { identifiers } = await manager.insert(User, {
            createdAt: now,
            ageConfirmedAt: now,
            lastLoginAt: now,
          });
          const userId = identifiers[0].id as number;
          await manager.insert(UserIdentity, {
            provider: 'google',
            subject,
            userId,
            createdAt: now,
          });
          return {
            userId,
            token: await this.sessions.create(userId, now, manager),
          };
        },
      );
      this.logger.log(`회원 가입(회원 ${userId})`);
      return token;
    } catch (error) {
      if (!isDuplicateEntry(error)) throw error;
      const token = await this.loginWithGoogle(subject);
      if (!token) throw error;
      return token;
    }
  }

  // 지운 직후의 요청처럼 회원이 없으면 null
  async findMe(userId: number): Promise<Me | null> {
    const [user, avatar, petNames, agreement] = await Promise.all([
      this.users.findOneBy({ id: userId }),
      this.avatars.findOneBy({ userId }),
      this.petNames.findBy({ userId }),
      this.agreements.findOne({
        where: { userId },
        order: { agreedAt: 'DESC', version: 'DESC' },
      }),
    ]);
    return (
      user && {
        id: user.id,
        createdAt: user.createdAt.toISOString(),
        avatar: avatar && toAvatar(avatar),
        nickname: user.nickname,
        nicknameRemoved: user.nicknameRemoved,
        rulesVersion: agreement?.version ?? null,
        petNames: Object.fromEntries(
          petNames.map(({ pet, name }) => [pet, name]),
        ),
        dayStartHour: user.dayStartHour,
        timeZone: user.timeZone,
      }
    );
  }

  // 처음 고를 때, 설정에서 바꿀 때, 앱이 기기 시간대가 바뀐 것을 알릴 때 같은 요청이다
  async saveDaySettings(userId: number, settings: DaySettings): Promise<void> {
    await this.users.update({ id: userId }, settings);
  }

  // 처음 고르면 만들고, 다시 고르면 처음 고른 때는 두고 바꾼다
  async saveAvatar(userId: number, avatar: Avatar): Promise<void> {
    const now = new Date();
    await this.avatars
      .createQueryBuilder()
      .insert()
      .values({ userId, ...avatar, createdAt: now, updatedAt: now })
      .orUpdate([...AVATAR_COLUMNS, 'updated_at'], ['user_id'])
      .execute();
  }

  // 처음 답하면 만들고, 다시 지으면 처음 답한 때는 두고 바꾼다. name이 null이면 기본 이름을 쓴다
  async savePetName(
    userId: number,
    pet: PetKind,
    name: string | null,
  ): Promise<void> {
    const now = new Date();
    await this.petNames
      .createQueryBuilder()
      .insert()
      .values({ userId, pet, name, createdAt: now, updatedAt: now })
      .orUpdate(['name', 'updated_at'], ['user_id', 'pet'])
      .execute();
  }

  // 지금 판의 이용 규칙에 동의한다. 같은 판에 다시 동의하면 처음 동의한 때 그대로다
  async agreeToRules(userId: number): Promise<void> {
    await this.dataSource.query(
      'INSERT INTO `user_rule_agreements` (`user_id`, `version`, `agreed_at`) VALUES (?, ?, ?) ' +
        'ON DUPLICATE KEY UPDATE `agreed_at` = `agreed_at`',
      [userId, RULES_VERSION, new Date()],
    );
  }

  // 처음 지을 때와 바꿀 때 같은 요청이다. 지금 판의 이용 규칙에 동의하지 않았으면 409이고 저장하지 않는다.
  // 관리자가 지운 닉네임 대신 새로 지으면 지운 표시를 끈다
  async saveNickname(userId: number, nickname: string): Promise<void> {
    const agreed = await this.agreements.existsBy({
      userId,
      version: RULES_VERSION,
    });
    if (!agreed) throw new ConflictException({ error: 'rules-required' });
    await this.users.update(
      { id: userId },
      { nickname, nicknameRemoved: false },
    );
  }

  // 회원을 지우면 외래 키(ON DELETE CASCADE)로 로그인 수단·세션이 같은 문장 안에서 지워진다.
  // 뒤에 회원에 딸린 표를 더할 때도 같은 방식으로 묶는다. 신고(reports)만 ON DELETE SET NULL이라 회원 번호만 빈다
  async remove(userId: number): Promise<void> {
    const { affected } = await this.users.delete({ id: userId });
    if (affected) this.logger.log(`회원 삭제(회원 ${userId})`);
  }
}

// 모습 칸의 DB 이름. 다시 고를 때 이 칸들과 updated_at을 바꾼다
const AVATAR_COLUMNS = [
  'sex',
  'skin',
  'hair',
  'hair_color',
  'top',
  'top_color',
  'bottom',
  'bottom_color',
  'shoes',
  'shoes_color',
  'pet',
];

// 이웃 방 구경도 같은 모양으로 준다
export const toAvatar = (row: UserAvatar): Avatar => ({
  sex: row.sex,
  skin: row.skin,
  hair: row.hair,
  hairColor: row.hairColor,
  top: row.top,
  topColor: row.topColor,
  bottom: row.bottom,
  bottomColor: row.bottomColor,
  shoes: row.shoes,
  shoesColor: row.shoesColor,
  pet: row.pet,
});
