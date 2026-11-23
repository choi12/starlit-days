// 로그인한 회원의 내 정보, 나·펫 모습과 펫 이름·닉네임·이용 규칙 동의·핸들·하루 시각 저장, 계정 삭제 엔드포인트. 공개 api 주소의 /me로 들어온다.
// 정지 중인 회원은 내 정보와 계정 삭제만 부를 수 있다
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Put,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { parseAvatar } from '@starlit-days/pixel-art';
import { type Me, RULES_VERSION } from '@starlit-days/shared';
import { parseBody } from '../common/parse-body.js';
import { hasBannedWord } from '../moderation/banned-words.js';
import { daySettingsBody } from './day-settings.js';
import { handleBody, nicknameBody, rulesAgreementBody } from './names.js';
import { isPetKind, petNameBody } from './pet-names.js';
import {
  AllowSuspended,
  CurrentUserId,
  UserSessionGuard,
} from './user-session.guard.js';
import { UsersService } from './users.service.js';

@Controller('me')
@UseGuards(UserSessionGuard)
export class MeController {
  constructor(private readonly users: UsersService) {}

  // 정지 중이어도 준다. 앱은 suspension이 있으면 정지 화면을 보인다
  @Get()
  @AllowSuspended()
  async me(@CurrentUserId() userId: number): Promise<Me> {
    const me = await this.users.findMe(userId);
    if (!me) throw new UnauthorizedException({ error: 'unauthenticated' });
    return me;
  }

  // 꾸미기 화면에서 고른 모습. 처음 고를 때와 바꿀 때 같은 요청이다
  @Put('avatar')
  @HttpCode(HttpStatus.NO_CONTENT)
  async saveAvatar(
    @CurrentUserId() userId: number,
    @Body() body: unknown,
  ): Promise<void> {
    const avatar = parseAvatar(body);
    if (!avatar) throw new BadRequestException({ error: 'invalid-body' });
    await this.users.saveAvatar(userId, avatar);
  }

  // 방에서 펫이 물은 이름에 답하거나 꾸미기에서 바꾼다. 처음 답할 때와 바꿀 때 같은 요청이다
  @Put('pet-names/:pet')
  @HttpCode(HttpStatus.NO_CONTENT)
  async savePetName(
    @CurrentUserId() userId: number,
    @Param('pet') pet: string,
    @Body() body: unknown,
  ): Promise<void> {
    if (!isPetKind(pet))
      throw new BadRequestException({ error: 'invalid-pet' });
    const { name } = parseBody(petNameBody, body);
    await this.users.savePetName(userId, pet, name);
  }

  // 닉네임 화면에서 이용 규칙에 동의한다. 앱이 보여 준 판이 지금 판이 아니면(옛 앱) 409다
  @Put('rules-agreement')
  @HttpCode(HttpStatus.NO_CONTENT)
  async agreeToRules(
    @CurrentUserId() userId: number,
    @Body() body: unknown,
  ): Promise<void> {
    const { version } = parseBody(rulesAgreementBody, body);
    if (version !== RULES_VERSION)
      throw new ConflictException({ error: 'rules-outdated' });
    await this.users.agreeToRules(userId);
  }

  // 가입 흐름의 닉네임 화면과 설정에서 바꿀 때 같은 요청이다. 금칙어가 있으면 400 banned-word다
  @Put('nickname')
  @HttpCode(HttpStatus.NO_CONTENT)
  async saveNickname(
    @CurrentUserId() userId: number,
    @Body() body: unknown,
  ): Promise<void> {
    const { nickname } = parseBody(nicknameBody, body);
    if (hasBannedWord(nickname))
      throw new BadRequestException({ error: 'banned-word' });
    await this.users.saveNickname(userId, nickname);
  }

  // 설정에서 핸들을 바꾼다. 금칙어는 밑줄을 띄어쓰기처럼 지우고 닉네임과 같이 본다(star_lit, ad_min).
  // 다른 회원에게 보이지 않아 이용 규칙 동의는 묻지 않는다. 다른 회원이 쓰고 있으면 409 handle-taken, 체험 회원이면 403 demo다
  @Put('handle')
  @HttpCode(HttpStatus.NO_CONTENT)
  async saveHandle(
    @CurrentUserId() userId: number,
    @Body() body: unknown,
  ): Promise<void> {
    const { handle } = parseBody(handleBody, body);
    if (hasBannedWord(handle.replaceAll('_', ' ')))
      throw new BadRequestException({ error: 'banned-word' });
    await this.users.saveHandle(userId, handle);
  }

  // 하루가 바뀌는 시각과 그 시각을 세는 기기 시간대를 함께 바꾼다
  @Put('day-settings')
  @HttpCode(HttpStatus.NO_CONTENT)
  async saveDaySettings(
    @CurrentUserId() userId: number,
    @Body() body: unknown,
  ): Promise<void> {
    await this.users.saveDaySettings(userId, parseBody(daySettingsBody, body));
  }

  // 확인 창은 앱이 띄운다. 지운 뒤에는 이 토큰도 쓸 수 없다. 정지 중에도 지울 수 있다(정지가 끝날 때까지 다시 가입은 막는다)
  @Delete()
  @AllowSuspended()
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@CurrentUserId() userId: number): Promise<void> {
    await this.users.remove(userId);
  }
}
