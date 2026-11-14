// 소개 사이트가 탭에서 처음 열린 한 번(세션)을 담는 visits 표
import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

// 누구의 방문인지 알 수 없게 유입 경로 값과 시각만 둔다. 채널은 관리자 집계 때 utm_source로 정한다.
// 값은 TypeORM이 DB에서 읽어 채우므로 필드 초기값 검사를 ! 로 넘긴다
@Entity('visits')
export class Visit {
  @PrimaryGeneratedColumn({ unsigned: true })
  id!: number;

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

  // 관리자 지표가 기간으로 찾는다
  @Index()
  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;
}
