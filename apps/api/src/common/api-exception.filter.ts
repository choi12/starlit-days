// 모든 오류 응답을 { error } 모양으로 맞추고, 알 수 없는 오류를 로그에 남긴다. DB 오류는 값이 든 SQL·매개변수·메시지 대신 코드와 번호만 남긴다
import { STATUS_CODES } from 'node:http';
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  IntrinsicException,
  Logger,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { describeError } from './mysql-errors.js';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  // Nest 기본 예외 처리기와 같은 이름으로 남긴다
  private readonly logger = new Logger('ExceptionsHandler');

  constructor(private readonly adapterHost: HttpAdapterHost) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const { httpAdapter } = this.adapterHost;
    const response: unknown = host.getArgByIndex(1);
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;
    if (
      !(exception instanceof HttpException) &&
      !(exception instanceof IntrinsicException)
    )
      this.logger.error(describeError(exception));
    if (httpAdapter.isHeadersSent(response)) {
      httpAdapter.end(response);
      return;
    }
    httpAdapter.reply(response, errorBody(exception, status), status);
  }
}

// 코드가 던진 오류는 { error: 'not-found' }처럼 그대로 준다. Nest가 만든 오류(없는 주소, 요청 제한, 잘못된 JSON,
// 알 수 없는 오류)는 statusCode·message 모양이라 상태 이름을 줄인 코드(not-found, too-many-requests)로 바꾼다
function errorBody(exception: unknown, status: number): object {
  const own = exception instanceof HttpException && exception.getResponse();
  if (typeof own === 'object' && own !== null && !('statusCode' in own))
    return own;
  const name = STATUS_CODES[status] ?? 'Error';
  return { error: name.toLowerCase().replaceAll(' ', '-') };
}
