// 관리자 한 명을 담는 admins 표. 가입 화면 없이 등록 링크 명령이 만든다
import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('admins')
export class Admin {
  @PrimaryGeneratedColumn({ unsigned: true })
  id!: number;

  // 패스키를 고르는 창에 보이는 이름
  @Column({ type: 'varchar', length: 64, unique: true })
  name!: string;

  // 패스키에 담기는 사용자 핸들(base64url). WebAuthn 명세는 이름·주소를 넣지 말고 무작위 64바이트로 하라고 한다
  @Column({
    name: 'webauthn_user_id',
    type: 'char',
    length: 86,
    charset: 'ascii',
    collation: 'ascii_bin',
  })
  webauthnUserId!: string;

  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;
}
