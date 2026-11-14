// 앱 회원 한 명을 담는 users 표. 이름·이메일은 받지 않는다
import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

// 값은 TypeORM이 DB에서 읽어 채우므로 필드 초기값 검사를 ! 로 넘긴다
@Entity('users')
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
}
