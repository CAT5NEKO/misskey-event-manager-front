export const APP_NAME_MAX_LENGTH = 100;

export function validateAppName(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    return 'アプリ名を入力してください';
  }
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) {
    return 'アプリ名に制御文字は使用できません';
  }
  if (Array.from(trimmed).length > APP_NAME_MAX_LENGTH) {
    return 'アプリ名は100文字以内で入力してください';
  }
  return '';
}
