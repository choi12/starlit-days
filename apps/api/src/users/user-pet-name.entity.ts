// 회원이 펫(종류)마다 지은 이름을 담는 user_pet_names 표. 행이 있으면 그 펫이 이름을 물었고 회원이 답했다
import { PET_NAME_MAX_LENGTH, type PetKind } from '@starlit-days/pixel-art';
import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { User } from './user.entity.js';

@Entity('user_pet_names')
export class UserPetName {
  @PrimaryColumn({ name: 'user_id', type: 'int', unsigned: true })
  userId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  // 그림 패키지의 펫 종류 이름이다
  @PrimaryColumn({
    type: 'varchar',
    length: 20,
    charset: 'ascii',
    collation: 'ascii_bin',
  })
  pet!: PetKind;

  // normalizePetName으로 맞춘 이름. 비어 있으면 「그대로 둘래」를 골라 기본 이름을 쓴다
  @Column({ type: 'varchar', length: PET_NAME_MAX_LENGTH, nullable: true })
  name!: string | null;

  // 처음 답한 때
  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;

  // 마지막으로 바꾼 때
  @Column({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt!: Date;
}
