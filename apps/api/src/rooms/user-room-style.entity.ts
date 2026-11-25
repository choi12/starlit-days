// 회원이 꾸민 방(벽 색·벽지 무늬·바닥·러그·커튼)을 담는 user_room_styles 표. 행이 없으면 꾸미지 않은 방(DEFAULT_ROOM_STYLE)이다
import type {
  RoomCurtainName,
  RoomFloorName,
  RoomPatternName,
  RoomRugName,
  RoomWallName,
} from '@starlit-days/pixel-art';
import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { User } from '../users/user.entity.js';

// 값은 그림 패키지의 아이템·무늬 이름이다. 저장하기 전에 parseRoomStyle로 검사한다
const name = {
  type: 'varchar',
  length: 20,
  charset: 'ascii',
  collation: 'ascii_bin',
} as const;

@Entity('user_room_styles')
export class UserRoomStyle {
  // 회원마다 하나라 회원 번호가 기본 키다
  @PrimaryColumn({ name: 'user_id', type: 'int', unsigned: true })
  userId!: number;

  // OneToOne은 기본 키와 겹치는 고유 인덱스를 하나 더 만들어서 ManyToOne으로 외래 키만 건다
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @Column(name)
  wall!: RoomWallName;

  @Column(name)
  pattern!: RoomPatternName;

  @Column(name)
  floor!: RoomFloorName;

  @Column(name)
  rug!: RoomRugName;

  @Column(name)
  curtain!: RoomCurtainName;

  // 처음 꾸민 때
  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;

  // 마지막으로 바꾼 때
  @Column({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt!: Date;
}
