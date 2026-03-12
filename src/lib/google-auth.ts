import { google } from 'googleapis';

/** 認証済みOAuth2クライアントを作成（共通ユーティリティ） */
export function createOAuth2Client(accessToken: string) {
  const oauth2Client = new google.auth.OAuth2();
  oauth2Client.setCredentials({ access_token: accessToken });
  return oauth2Client;
}
