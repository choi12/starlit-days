// 웹 체험판에서 방문자마다 만드는 체험 마을을 담는 demo_villages 표. 방문자와 시연 이웃이 이 마을의 회원이다
import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

// 체험 마을을 두는 기간. 만든 때부터 이만큼 지나면 마을과 그 회원을 지운다
export const DEMO_VILLAGE_MS = 7 * 24 * 60 * 60 * 1000;

@Entity('demo_villages')
export class DemoVillage {
  @PrimaryGeneratedColumn({ unsigned: true })
  id!: number;

  // 만든 때. 지난 마을 지우기와 24시간 동안 만든 마을 수 세기에 쓴다
  @Index()
  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;
}

// 마을이 지워지는 때
export function villageExpiresAt(village: DemoVillage): Date {
  return new Date(village.createdAt.getTime() + DEMO_VILLAGE_MS);
}
