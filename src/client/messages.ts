// User-facing Chinese messages. Never show raw errors (screen map §5).
import { RESET_CONFIRM_TEXT } from '../domain/access.ts';

const OFFLINE = '无法连接本地服务，请确认演示服务已启动';

export function canConfirmReset(typed: string): boolean {
  return typed.trim() === RESET_CONFIRM_TEXT;
}

export function loginErrorMessage(status: number): string {
  switch (status) {
    case 401:
      return '口令不正确';
    case 429:
      return '尝试次数过多，已锁定 15 分钟';
    case 503:
      return '本机未配置操作员口令（见 .env.local）';
    case 404:
      return '演示模式未开启（DEMO_MODE=1）';
    case 0:
      return OFFLINE;
    default:
      return '暂时无法登录，请稍后再试';
  }
}

export function resetErrorMessage(status: number): string {
  switch (status) {
    case 409:
      return '重置已提交，请勿重复操作';
    case 400:
      return '确认已过期，请重试';
    case 403:
      return '仅限演示操作员，请重新登录';
    case 0:
      return OFFLINE;
    default:
      return '重置失败，数据未改变';
  }
}
