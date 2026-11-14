// 관리자 접속기록 한 줄을 담는 starlit_audit.admin_access_logs 표
import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

// 운영 api 계정은 이 데이터베이스에 SELECT·INSERT만 받아서 기록을 고치거나 지우지 못한다
// (infra/scripts/create-db-users.sh). 기록은 서비스를 끝낼 때 RDS와 함께 지운다
export const AUDIT_DATABASE = 'starlit_audit';

// 값은 TypeORM이 DB에서 읽어 채우므로 필드 초기값 검사를 ! 로 넘긴다
@Entity({ name: 'admin_access_logs', database: AUDIT_DATABASE })
export class AdminAccessLog {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true })
  id!: string;

  // 접속일시. 관리자 화면이 기간으로 찾는다
  @Index()
  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;

  // 식별자. 관리자를 지워도 기록은 남아야 해서 외래 키를 두지 않고 그때의 이름도 남긴다
  @Column({ name: 'admin_id', type: 'int', unsigned: true })
  adminId!: number;

  @Column({ name: 'admin_name', type: 'varchar', length: 64 })
  adminName!: string;

  // 접속지 정보. IPv6도 담는다
  @Column({ type: 'varchar', length: 45 })
  ip!: string;

  // 수행업무(access-logs.ts의 AccessAction)
  @Column({ type: 'varchar', length: 40 })
  action!: string;

  // 기간이나 쪽처럼 업무를 알아볼 덧붙임. 이메일 주소는 넣지 않는다
  @Column({ type: 'varchar', length: 100, nullable: true })
  detail!: string | null;

  // 처리한 정보주체 정보. 신청 번호(signups.id)만 남긴다
  @Column({ name: 'signup_ids', type: 'json' })
  signupIds!: number[];

  // 처리한 앱 회원 번호(users.id). 이 칸을 더하기 전의 기록은 마이그레이션이 빈 배열로 채웠다
  @Column({ name: 'user_ids', type: 'json' })
  userIds!: number[];
}
