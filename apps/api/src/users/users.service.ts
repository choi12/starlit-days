// 구글 계정으로 회원을 찾거나 만들어 세션을 주고(지운 계정의 다시 가입은 막는다), 내 정보·나와 펫 모습·펫 이름·닉네임과 이용 규칙 동의·핸들·하루 시각·계정 삭제를 맡는다
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Avatar, PetKind } from '@starlit-days/pixel-art';
import { RULES_VERSION, type ReportReason } from '@starlit-days/shared';
import { DataSource, Repository } from 'typeorm';
import { isDuplicateEntry } from '../common/mysql-errors.js';
import { DemoVillage, villageExpiresAt } from '../demo/demo-village.entity.js';
import { hasNewFriends } from '../friends/friend-news.js';
import {
  activeSuspension,
  purgeExpiredRecords,
  removeMember,
  signupBlockedUntil,
} from './account-records.js';
import type { DaySettings } from './day-settings.js';
import { UserAvatar } from './user-avatar.entity.js';
import { UserPetName } from './user-pet-name.entity.js';
import { UserRuleAgreement } from './user-rule-agreement.entity.js';
import { newHandle, newRoomKey, User } from './user.entity.js';
import { UserIdentity } from './user-identity.entity.js';
import { UserSessionsService } from './user-sessions.service.js';

// avatar가 null이면 아직 나·펫 모습을 고르지 않았다. 앱은 꾸미기 화면으로 보낸다.
// nickname이 null이거나 rulesVersion(가장 최근에 동의한 이용 규칙 판)이 지금 판이 아니면 앱은 모습 다음에 닉네임 화면으로 보낸다.
// nicknameRemoved는 관리자가 신고를 처리하며 닉네임을 지웠고 회원이 아직 새로 짓지 않았다는 뜻이다. 앱은 닉네임 화면에 까닭을 띄운다.
// dayStartHour가 null이면 아직 하루가 바뀌는 시각을 고르지 않았다. 앱은 닉네임 다음에 그 화면으로 보낸다.
// petNames에 없는 펫은 아직 이름을 묻지 않았고, 값이 null이면 「그대로 둘래」라 기본 이름을 쓴다.
// suspension은 관리자가 정지한 회원의 끝나는 때와 사유(어긴 이용 규칙 금지 행동)다. 있으면 앱은 정지 화면만 보인다.
// friends는 본 적 없는 친구 소식(받은 신청, 내 신청을 받아 준 친구)이 있는지다. 앱을 켤 때 「이웃」 탭 아이콘에 점을 띄운다.
// handle은 친구가 나를 찾는 핸들(@ 없이)이다. 가입할 때 서버가 만들어 늘 있다.
// demo는 웹 체험판의 체험 회원이면 그 마을이 지워지는 때다. 앱은 설정에 보인다
export type Me = {
  id: number;
  createdAt: string;
  suspension: { endsAt: string; reason: ReportReason } | null;
  avatar: Avatar | null;
  nickname: string | null;
  nicknameRemoved: boolean;
  rulesVersion: string | null;
  handle: string;
  petNames: Partial<Record<PetKind, string | null>>;
  dayStartHour: number | null;
  timeZone: string | null;
  friends: boolean;
  demo: { expiresAt: string } | null;
};

// 구글 로그인의 결과. signup-blocked는 지운 계정이라 until까지 다시 가입할 수 없다는 뜻이다
export type LoginResult =
  | { status: 'signed-in'; token: string }
  | { status: 'signup-required' }
  | { status: 'signup-blocked'; until: string };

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

  // 이 구글 계정의 회원이면 새 세션 토큰을 준다(정지 중이어도 준다. 앱이 정지 화면을 보인다).
  // 회원이 아니면 아무것도 저장하지 않고, 지운 계정이라 다시 가입을 막고 있으면 그 끝을 준다.
  // 로그인할 때 끝난 세션과 기한이 지난 신고·정지 기록·다시 가입 막기를 지운다
  async loginWithGoogle(subject: string): Promise<LoginResult> {
    const now = new Date();
    const identity = await this.identities.findOneBy({
      provider: 'google',
      subject,
    });
    if (!identity) {
      const until = await signupBlockedUntil(
        this.dataSource.manager,
        'google',
        subject,
        now,
      );
      return until
        ? { status: 'signup-blocked', until: until.toISOString() }
        : { status: 'signup-required' };
    }
    await this.users.update({ id: identity.userId }, { lastLoginAt: now });
    const token = await this.sessions.create(identity.userId, now);
    await this.sessions.deleteExpired(now);
    await purgeExpiredRecords(this.dataSource.manager, now);
    return { status: 'signed-in', token };
  }

  // 만 14세 이상을 확인한 사람의 회원·로그인 수단·세션을 한 트랜잭션에서 만든다.
  // 이미 회원이면(두 번 누르기, 동시 요청) 로그인으로 처리하고, 다시 가입을 막는 계정이면 403이다
  async signupWithGoogle(subject: string): Promise<string> {
    const existing = await this.loginWithGoogle(subject);
    if (existing.status === 'signed-in') return existing.token;
    if (existing.status === 'signup-blocked')
      throw new ForbiddenException({
        error: 'signup-blocked',
        until: existing.until,
      });
    const now = new Date();
    try {
      const { userId, token } = await this.dataSource.transaction(
        async (manager) => {
          const { identifiers } = await manager.insert(User, {
            createdAt: now,
            ageConfirmedAt: now,
            lastLoginAt: now,
            roomKey: newRoomKey(),
            handle: newHandle(),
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
      const login = await this.loginWithGoogle(subject);
      if (login.status !== 'signed-in') throw error;
      return login.token;
    }
  }

  // 지운 직후의 요청처럼 회원이 없으면 null
  async findMe(userId: number): Promise<Me | null> {
    const [user, avatar, petNames, agreement, suspension, friends] =
      await Promise.all([
        this.users.findOneBy({ id: userId }),
        this.avatars.findOneBy({ userId }),
        this.petNames.findBy({ userId }),
        this.agreements.findOne({
          where: { userId },
          order: { agreedAt: 'DESC', version: 'DESC' },
        }),
        activeSuspension(this.dataSource.manager, userId, new Date()),
        hasNewFriends(this.dataSource.manager, userId),
      ]);
    if (!user) return null;
    const demo =
      user.villageId === null ? null : await this.villageOf(user.villageId);
    if (demo === undefined) return null;
    return {
      id: user.id,
      createdAt: user.createdAt.toISOString(),
      suspension: suspension && {
        endsAt: suspension.endsAt.toISOString(),
        reason: suspension.reason,
      },
      avatar: avatar && toAvatar(avatar),
      nickname: user.nickname,
      nicknameRemoved: user.nicknameRemoved,
      rulesVersion: agreement?.version ?? null,
      handle: user.handle,
      petNames: Object.fromEntries(
        petNames.map(({ pet, name }) => [pet, name]),
      ),
      dayStartHour: user.dayStartHour,
      timeZone: user.timeZone,
      friends,
      demo,
    };
  }

  // 체험 회원의 마을이 지워지는 때. 마을이 지났으면 그 마을을 지우고(회원도 같이 지워진다) undefined라 앱이 로그인 화면으로 간다.
  // 지난 마을은 새 마을을 만들 때도 지우지만, 그 사이 다시 연 방문자가 지난 마을을 보지 않게 여기서도 본다
  private async villageOf(
    villageId: number,
  ): Promise<{ expiresAt: string } | undefined> {
    const { manager } = this.dataSource;
    const village = await manager.findOneBy(DemoVillage, { id: villageId });
    const expiresAt = village && villageExpiresAt(village);
    if (!expiresAt || expiresAt <= new Date()) {
      await manager.delete(DemoVillage, { id: villageId });
      return undefined;
    }
    return { expiresAt: expiresAt.toISOString() };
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

  // 지금 핸들과 같으면 그대로다. 옛 핸들은 바로 다른 회원이 쓸 수 있다
  async saveHandle(userId: number, handle: string): Promise<void> {
    try {
      await this.users.update({ id: userId }, { handle });
    } catch (error) {
      if (isDuplicateEntry(error))
        throw new ConflictException({ error: 'handle-taken' });
      throw error;
    }
  }

  // 회원을 지우면 외래 키(ON DELETE CASCADE)로 로그인 수단·세션이 같은 문장 안에서 지워진다.
  // 뒤에 회원에 딸린 표를 더할 때도 같은 방식으로 묶는다. 신고(reports)·정지 기록(user_suspensions)만
  // ON DELETE SET NULL이라 회원 번호만 비고 1년 뒤 지운다. 정지 중에 탈퇴하면 정지가 끝날 때까지 다시 가입을 막는다.
  // 회원 행을 잠가 관리자의 정지와 엇갈리지 않게 한다
  async remove(userId: number): Promise<void> {
    const removed = await this.dataSource.transaction(
      'READ COMMITTED',
      async (manager) => {
        const user = await manager.findOne(User, {
          where: { id: userId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!user) return false;
        const now = new Date();
        const suspension = await activeSuspension(manager, userId, now);
        await removeMember(
          manager,
          userId,
          now,
          suspension && { until: suspension.endsAt, cause: 'suspended' },
        );
        return true;
      },
    );
    if (removed) this.logger.log(`회원 삭제(회원 ${userId})`);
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
