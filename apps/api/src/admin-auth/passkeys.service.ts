// 등록 링크로 패스키를 등록하고, 패스키로 로그인한 관리자를 확인한다(WebAuthn 검증은 SimpleWebAuthn)
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import {
  type AuthenticationResponseJSON,
  generateAuthenticationOptions,
  generateRegistrationOptions,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import { DataSource, LessThanOrEqual, MoreThan, Repository } from 'typeorm';
import { AccessLogsService } from '../access-logs/access-logs.service.js';
import type { Env } from '../config/env.js';
import { AdminEnrollment } from './admin-enrollment.entity.js';
import { AdminLoginChallenge } from './admin-login-challenge.entity.js';
import { AdminPasskey } from './admin-passkey.entity.js';
import { AdminSession } from './admin-session.entity.js';
import { hashToken, newToken } from '../common/tokens.js';

const RP_NAME = 'Starlit Days 관리자';
// WebAuthn 명세의 권장 기본값(5분). 챌린지는 권장 범위의 위 끝(10분)만큼 받아 준다
const CEREMONY_TIMEOUT_MS = 5 * 60_000;
export const LOGIN_CHALLENGE_TTL_MS = 10 * 60_000;

@Injectable()
export class PasskeysService {
  private readonly logger = new Logger(PasskeysService.name);
  private readonly origin: string;
  // 패스키가 묶이는 도메인. 관리자 출처의 호스트 이름이라 다른 하위 도메인에서는 쓸 수 없다
  private readonly rpID: string;

  constructor(
    config: ConfigService<Env, true>,
    private readonly dataSource: DataSource,
    @InjectRepository(AdminEnrollment)
    private readonly enrollments: Repository<AdminEnrollment>,
    @InjectRepository(AdminPasskey)
    private readonly passkeys: Repository<AdminPasskey>,
    @InjectRepository(AdminLoginChallenge)
    private readonly challenges: Repository<AdminLoginChallenge>,
    private readonly accessLogs: AccessLogsService,
  ) {
    this.origin = config.get('ADMIN_ORIGIN', { infer: true });
    this.rpID = new URL(this.origin).hostname;
  }

  // 링크가 살아 있으면 등록 옵션을 만들고 그 챌린지를 링크에 적어 둔다. 링크가 없거나 지났으면 null
  async enrollmentOptions(
    token: string,
  ): Promise<PublicKeyCredentialCreationOptionsJSON | null> {
    const enrollment = await this.enrollments.findOne({
      where: { tokenHash: hashToken(token), expiresAt: MoreThan(new Date()) },
      relations: { admin: true },
    });
    if (!enrollment?.admin) return null;
    const existing = enrollment.replacePasskeys
      ? []
      : await this.passkeys.findBy({ adminId: enrollment.adminId });
    const options = await generateRegistrationOptions({
      rpName: RP_NAME,
      rpID: this.rpID,
      userName: enrollment.admin.name,
      userID: new Uint8Array(
        Buffer.from(enrollment.admin.webauthnUserId, 'base64url'),
      ),
      timeout: CEREMONY_TIMEOUT_MS,
      // 이미 등록한 인증기를 다시 등록하지 않게 한다
      excludeCredentials: existing.map(({ id, transports }) => ({
        id,
        transports,
      })),
      // 이름 없이 로그인하므로 인증기에 남는 패스키여야 하고, 생체 인식·PIN 확인을 요구해 패스키 하나로 MFA가 된다
      authenticatorSelection: {
        residentKey: 'required',
        userVerification: 'required',
      },
    });
    await this.enrollments.update(
      { tokenHash: enrollment.tokenHash },
      { challenge: options.challenge },
    );
    return options;
  }

  // 등록 응답을 검증해 패스키를 저장하고 링크를 지운다. 접속기록도 같은 트랜잭션에 남긴다. 실패하면 false
  async enroll(
    token: string,
    response: RegistrationResponseJSON,
    ip: string | undefined,
  ): Promise<boolean> {
    const tokenHash = hashToken(token);
    const enrollment = await this.enrollments.findOne({
      where: { tokenHash, expiresAt: MoreThan(new Date()) },
      relations: { admin: true },
    });
    if (!enrollment?.challenge || !enrollment.admin) return false;
    const { admin } = enrollment;
    let verification;
    try {
      verification = await verifyRegistrationResponse({
        response,
        expectedChallenge: enrollment.challenge,
        expectedOrigin: this.origin,
        expectedRPID: this.rpID,
        requireUserVerification: true,
      });
    } catch (error) {
      this.logger.warn(
        `패스키 등록 검증 실패(관리자 ${enrollment.adminId}): ${(error as Error).message}`,
      );
      return false;
    }
    if (!verification.verified) return false;
    const { credential } = verification.registrationInfo;
    const enrolled = await this.dataSource.transaction(async (manager) => {
      // 같은 링크로 두 요청이 겹쳐도 링크를 지운 쪽만 등록한다
      const { affected } = await manager.delete(AdminEnrollment, {
        tokenHash,
        challenge: enrollment.challenge,
        expiresAt: MoreThan(new Date()),
      });
      if (affected !== 1) return false;
      if (enrollment.replacePasskeys) {
        await manager.delete(AdminPasskey, { adminId: enrollment.adminId });
        await manager.delete(AdminSession, { adminId: enrollment.adminId });
      }
      await manager.insert(AdminPasskey, {
        id: credential.id,
        adminId: enrollment.adminId,
        publicKey: Buffer.from(credential.publicKey),
        counter: credential.counter,
        transports: credential.transports ?? [],
        createdAt: new Date(),
        lastUsedAt: null,
      });
      await this.accessLogs.record(
        {
          admin: { id: admin.id, name: admin.name },
          ip,
          action: 'enroll',
          ...(enrollment.replacePasskeys && {
            detail: '다른 패스키와 세션 지움',
          }),
        },
        manager,
      );
      return true;
    });
    if (enrolled) {
      this.logger.log(
        `패스키 등록(관리자 ${enrollment.adminId}${enrollment.replacePasskeys ? ', 다른 패스키와 세션 지움' : ''})`,
      );
    }
    return enrolled;
  }

  // 로그인 옵션과, 이 브라우저의 쿠키에 줄 토큰을 만든다. 챌린지는 토큰의 해시로 찾는다
  async loginOptions(): Promise<{
    options: PublicKeyCredentialRequestOptionsJSON;
    token: string;
  }> {
    // allowCredentials를 비워 두면 브라우저가 이 사이트의 패스키를 보여 주고 고르게 한다(이름 입력 없음)
    const options = await generateAuthenticationOptions({
      rpID: this.rpID,
      timeout: CEREMONY_TIMEOUT_MS,
      userVerification: 'required',
    });
    const token = newToken();
    const now = Date.now();
    await this.challenges.insert({
      tokenHash: hashToken(token),
      challenge: options.challenge,
      expiresAt: new Date(now + LOGIN_CHALLENGE_TTL_MS),
    });
    await this.challenges.delete({
      expiresAt: LessThanOrEqual(new Date(now)),
    });
    return { options, token };
  }

  // 로그인 응답을 검증하고 그 패스키의 관리자 id를 돌려준다. 실패하면 null
  async login(
    challengeToken: string | undefined,
    response: AuthenticationResponseJSON,
  ): Promise<number | null> {
    if (!challengeToken) return null;
    const tokenHash = hashToken(challengeToken);
    const challenge = await this.challenges.findOneBy({ tokenHash });
    if (!challenge) return null;
    // 챌린지는 한 번만 쓴다. 같은 챌린지로 두 요청이 겹치면 지운 쪽만 이어 간다
    const { affected } = await this.challenges.delete({ tokenHash });
    if (affected !== 1 || challenge.expiresAt.getTime() <= Date.now()) {
      return null;
    }
    const passkey = await this.passkeys.findOneBy({ id: response.id });
    if (!passkey) {
      this.logger.warn('관리자 로그인 실패: 등록되지 않은 패스키');
      return null;
    }
    let verification;
    try {
      verification = await verifyAuthenticationResponse({
        response,
        expectedChallenge: challenge.challenge,
        expectedOrigin: this.origin,
        expectedRPID: this.rpID,
        credential: {
          id: passkey.id,
          publicKey: new Uint8Array(passkey.publicKey),
          counter: passkey.counter,
          transports: passkey.transports,
        },
        requireUserVerification: true,
      });
    } catch (error) {
      this.logger.warn(
        `관리자 로그인 실패(관리자 ${passkey.adminId}): ${(error as Error).message}`,
      );
      return null;
    }
    if (!verification.verified) return null;
    await this.passkeys.update(
      { id: passkey.id },
      {
        counter: verification.authenticationInfo.newCounter,
        lastUsedAt: new Date(),
      },
    );
    this.logger.log(`관리자 로그인(관리자 ${passkey.adminId})`);
    return passkey.adminId;
  }
}
