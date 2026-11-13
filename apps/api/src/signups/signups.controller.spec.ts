// SIGNUP_DEMO_ONLY에 따라 실제 주소를 받거나 거절하는지 DB 없이 확인하는 단위 테스트
import { BadRequestException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import type { Env } from '../config/env.js';
import { SignupsController } from './signups.controller.js';
import type { SignupsService } from './signups.service.js';

const body = {
  email: 'someone@gmail.com',
  ageConfirmed: true,
  privacyConsent: true,
};

function createController(demoOnly: boolean) {
  const create = vi.fn<SignupsService['create']>(async () => {});
  const config = { get: () => demoOnly } as unknown as ConfigService<Env, true>;
  const controller = new SignupsController(
    { create } as unknown as SignupsService,
    config,
  );
  return { controller, create };
}

describe('SignupsController', () => {
  it('시연 모드가 꺼져 있으면 실제 주소도 저장한다', async () => {
    const { controller, create } = createController(false);

    await expect(controller.create(body)).resolves.toEqual({ ok: true });
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'someone@gmail.com' }),
    );
  });

  it('시연 모드가 켜져 있으면 실제 주소를 demo 오류로 거절하고 저장하지 않는다', async () => {
    const { controller, create } = createController(true);

    const error = await controller.create(body).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as BadRequestException).getResponse()).toEqual({
      ok: false,
      error: 'demo',
    });
    expect(create).not.toHaveBeenCalled();
  });
});
