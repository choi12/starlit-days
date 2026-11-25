// 회원이 고른 나·펫 모습을 담는 user_avatars 표. 행이 없으면 아직 고르지 않은 회원이다
import type {
  BottomColorName,
  BottomName,
  ColorName,
  HairName,
  PetKind,
  Sex,
  ShoesName,
  SkinTone,
  TopName,
} from '@starlit-days/pixel-art';
import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { User } from './user.entity.js';

// 값은 그림 패키지의 이름(머리 모양, 색 견본 등)이다. 저장하기 전에 parseAvatar로 검사한다
const name = {
  type: 'varchar',
  length: 20,
  charset: 'ascii',
  collation: 'ascii_bin',
} as const;

@Entity('user_avatars')
export class UserAvatar {
  // 회원마다 하나라 회원 번호가 기본 키다
  @PrimaryColumn({ name: 'user_id', type: 'int', unsigned: true })
  userId!: number;

  // OneToOne은 기본 키와 겹치는 고유 인덱스를 하나 더 만들어서 ManyToOne으로 외래 키만 건다
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @Column(name)
  sex!: Sex;

  @Column(name)
  skin!: SkinTone;

  @Column(name)
  hair!: HairName;

  @Column({ ...name, name: 'hair_color' })
  hairColor!: ColorName;

  @Column(name)
  top!: TopName;

  @Column({ ...name, name: 'top_color' })
  topColor!: ColorName;

  @Column(name)
  bottom!: BottomName;

  @Column({ ...name, name: 'bottom_color' })
  bottomColor!: BottomColorName;

  @Column(name)
  shoes!: ShoesName;

  @Column({ ...name, name: 'shoes_color' })
  shoesColor!: ColorName;

  @Column(name)
  pet!: PetKind;

  // 처음 고른 때
  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;

  // 마지막으로 바꾼 때
  @Column({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt!: Date;
}
