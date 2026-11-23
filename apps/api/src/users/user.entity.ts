// 앱 회원 한 명을 담는 users 표. 실명·이메일은 받지 않는다
import { randomBytes } from 'node:crypto';
import { NAME_MAX_LENGTH } from '@starlit-days/pixel-art';
import { HANDLE_MAX_LENGTH } from '@starlit-days/shared';
import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { DemoVillage } from '../demo/demo-village.entity.js';

// 방 열쇠는 무작위 12바이트(96비트)를 base64url로 쓴 16자다. 차례로 넣어 볼 수 없다
export const ROOM_KEY_LENGTH = 16;
export const ROOM_KEY_PATTERN = /^[A-Za-z0-9_-]{16}$/;

export function newRoomKey(): string {
  return randomBytes(12).toString('base64url');
}

// 가입할 때 서버가 만드는 핸들. user_ 뒤에 무작위 5바이트(40비트)를 16진수 10글자로 붙인다. 넣어 보며 맞히기 어렵고,
// 0~9·a~f만 써서 금칙어가 우연히 생기지 않는다. 회원은 설정에서 바꾼다
export function newHandle(): string {
  return `user_${randomBytes(5).toString('hex')}`;
}

// 이웃 후보(마을마다 최근에 가입했거나 할 일을 끝낸 회원)를 고르는 색인. 이웃 고르기 쿼리가 이 이름으로 색인을 정해 준다
export const JOINED_INDEX = 'IDX_users_village_created';
export const COMPLETED_INDEX = 'IDX_users_village_completed';

// 값은 TypeORM이 DB에서 읽어 채우므로 필드 초기값 검사를 ! 로 넘긴다
@Entity('users')
@Index(JOINED_INDEX, ['villageId', 'createdAt'])
@Index(COMPLETED_INDEX, ['villageId', 'lastCompletedAt'])
export class User {
  @PrimaryGeneratedColumn({ unsigned: true })
  id!: number;

  // 가입한 때
  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;

  // 「만 14세 이상」을 확인한 때. 확인해야 가입되므로 비지 않는다
  @Column({ name: 'age_confirmed_at', type: 'datetime', precision: 3 })
  ageConfirmedAt!: Date;

  // 마지막으로 세션을 만든 때(가입, 로그인, 세션이 끝나 다시 로그인)
  @Column({ name: 'last_login_at', type: 'datetime', precision: 3 })
  lastLoginAt!: Date;

  // 끝낸 기록 가운데 가장 늦게 체크한 때(지운 할 일의 기록 포함). 체크·취소할 때마다 다시 센다.
  // 이웃 후보와 쉬는 이웃을 이 칸으로 가린다. 비어 있으면 끝낸 기록이 없다
  @Column({
    name: 'last_completed_at',
    type: 'datetime',
    precision: 3,
    nullable: true,
  })
  lastCompletedAt!: Date | null;

  // 할 일의 하루가 바뀌는 시각(0이면 자정, 6이면 새벽 6시). 비어 있으면 아직 고르지 않은 회원이다
  @Column({
    name: 'day_start_hour',
    type: 'tinyint',
    unsigned: true,
    nullable: true,
  })
  dayStartHour!: number | null;

  // 하루를 세는 기기 시간대(IANA 이름, 예: Asia/Seoul). 하루 시각과 같이 저장한다
  @Column({
    name: 'time_zone',
    type: 'varchar',
    length: 64,
    charset: 'ascii',
    collation: 'ascii_bin',
    nullable: true,
  })
  timeZone!: string | null;

  // 소식 화면에서 마지막으로 본 소식의 시각. 이보다 늦은 방문·응원이 있으면 내 방 위에 새 소식 점이 뜬다.
  // 비어 있으면 아직 소식을 본 적이 없다
  @Column({
    name: 'news_seen_at',
    type: 'datetime',
    precision: 3,
    nullable: true,
  })
  newsSeenAt!: Date | null;

  // 내 방명록에서 마지막으로 본 글의 쓴 시각. 이보다 늦게 쓴 글이 있으면 내 방 「방명록」 버튼에 새 글 점이 뜬다.
  // 비어 있으면 아직 내 방명록을 본 적이 없다
  @Column({
    name: 'guestbook_seen_at',
    type: 'datetime',
    precision: 3,
    nullable: true,
  })
  guestbookSeenAt!: Date | null;

  // 친구 화면에서 마지막으로 본 친구 소식(받은 신청, 내 신청을 받아 준 친구)의 시각. 이보다 늦은 소식이 있으면
  // 「친구」 버튼과 「이웃」 탭 아이콘에 점이 뜬다. 비어 있으면 아직 친구 화면을 본 적이 없다
  @Column({
    name: 'friends_seen_at',
    type: 'datetime',
    precision: 3,
    nullable: true,
  })
  friendsSeenAt!: Date | null;

  // 다른 회원에게 보이는 이름(그림 패키지 normalizeName으로 맞추고 금칙어를 거친 것). 겹쳐도 된다.
  // 비어 있으면 아직 짓지 않은 회원이라 남의 건물에 새로 들어가지 않는다
  @Column({ type: 'varchar', length: NAME_MAX_LENGTH, nullable: true })
  nickname!: string | null;

  // 관리자가 신고를 처리하며 닉네임을 지웠는지. 회원이 새 닉네임을 저장하면 꺼진다.
  // 켜져 있으면 앱이 닉네임 화면에 지운 까닭을 한 줄 띄운다
  @Column({ name: 'nickname_removed', type: 'boolean', default: false })
  nicknameRemoved!: boolean;

  // 다른 회원이 이 회원의 방을 회원 번호 없이 여는 무작위 값(newRoomKey). 바뀌지 않는다.
  // 방명록 글과 소식의 응원한 이웃에 담겨 앱이 그 방을 연다
  @Column({
    name: 'room_key',
    type: 'char',
    length: ROOM_KEY_LENGTH,
    charset: 'ascii',
    collation: 'ascii_bin',
    unique: true,
  })
  roomKey!: string;

  // 친구가 될 사람을 찾는 이름(@ 없이, shared normalizeHandle로 맞춘 소문자). 회원마다 하나뿐이고 회원이 바꾼다.
  // 다른 회원에게는 보이지 않고 정확히 넣어 검색한 사람만 그 회원을 찾는다
  @Column({
    type: 'varchar',
    length: HANDLE_MAX_LENGTH,
    charset: 'ascii',
    collation: 'ascii_bin',
    unique: true,
  })
  handle!: string;

  // 웹 체험판의 체험 마을. 비어 있으면 실제 회원이다. 다른 회원은 같은 마을의 회원끼리만(실제 회원은 실제 회원끼리만)
  // 만난다. 마을을 지우면 회원과 회원에 딸린 표가 같이 지워진다.
  // 색인은 관리자 회원 목록(실제 회원을 번호 순으로)이 쓴다. 마을로 시작하는 활동 색인을 더하면 MySQL이 외래 키용으로
  // 저절로 만든 색인을 지워서 따로 둔다
  @Index()
  @Column({ name: 'village_id', type: 'int', unsigned: true, nullable: true })
  villageId!: number | null;

  @ManyToOne(() => DemoVillage, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'village_id' })
  village?: DemoVillage;
}
