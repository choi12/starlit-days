// 사전 신청 한 건을 담는 signups 표
import type { Goal } from '@starlit-days/shared';
import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

// 값은 TypeORM이 DB에서 읽어 채우므로 필드 초기값 검사를 ! 로 넘긴다
@Entity('signups')
export class Signup {
  @PrimaryGeneratedColumn({ unsigned: true })
  id!: number;

  // 소문자로 바꿔 저장한다. 기본 정렬 규칙(utf8mb4_0900_ai_ci)은 악센트를 무시해서
  // josé@와 jose@를 같은 주소로 보고 뒤의 신청을 버리므로, 글자 그대로 비교한다
  @Column({
    type: 'varchar',
    length: 254,
    unique: true,
    collation: 'utf8mb4_bin',
  })
  email!: string;

  // 고를 수 있는 값은 shared의 GOALS가 정한다. 값이 늘어도 표를 바꾸지 않게 글자로 둔다
  @Column({ type: 'varchar', length: 20, nullable: true })
  goal!: Goal | null;

  @Column({ name: 'newsletter_opt_in', type: 'boolean' })
  newsletterOptIn!: boolean;

  // 소식 받기에 동의한 때. 동의하지 않았으면 비운다
  @Column({
    name: 'newsletter_consent_at',
    type: 'datetime',
    precision: 3,
    nullable: true,
  })
  newsletterConsentAt!: Date | null;

  @Column({ name: 'utm_source', type: 'varchar', length: 100, nullable: true })
  utmSource!: string | null;

  @Column({ name: 'utm_medium', type: 'varchar', length: 100, nullable: true })
  utmMedium!: string | null;

  @Column({
    name: 'utm_campaign',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  utmCampaign!: string | null;

  @Column({ name: 'utm_content', type: 'varchar', length: 100, nullable: true })
  utmContent!: string | null;

  // 신청할 때 화면에 있던 동의문 판(shared의 CONSENT_VERSION)
  @Column({ name: 'consent_version', type: 'varchar', length: 20 })
  consentVersion!: string;

  // 관리자 지표가 기간으로 찾는다
  @Index()
  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;
}
