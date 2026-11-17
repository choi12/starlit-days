// 회원이 동의한 이용 규칙 판을 담는 user_rule_agreements 표. 판이 오르면 새 줄이 생기고 옛 줄은 남는다
import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { User } from './user.entity.js';

@Entity('user_rule_agreements')
export class UserRuleAgreement {
  @PrimaryColumn({ name: 'user_id', type: 'int', unsigned: true })
  userId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  // shared의 RULES_VERSION(YYYY-MM-DD)
  @PrimaryColumn({
    type: 'varchar',
    length: 10,
    charset: 'ascii',
    collation: 'ascii_bin',
  })
  version!: string;

  // 그 판에 처음 동의한 때
  @Column({ name: 'agreed_at', type: 'datetime', precision: 3 })
  agreedAt!: Date;
}
