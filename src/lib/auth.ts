import NextAuth from 'next-auth';
import Google from 'next-auth/providers/google';
import { decode } from 'next-auth/jwt';
import { cookies } from 'next/headers';

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      authorization: {
        params: {
          scope: [
            'openid',
            'email',
            'profile',
            'https://www.googleapis.com/auth/drive.readonly',
            'https://www.googleapis.com/auth/forms.body',
            'https://www.googleapis.com/auth/classroom.courses.readonly',
            'https://www.googleapis.com/auth/classroom.coursework.students',
          ].join(' '),
          access_type: 'offline',
          prompt: 'consent',
        },
      },
    }),
  ],
  callbacks: {
    async jwt({ token, account }) {
      // 初回ログイン時にトークンを保存
      if (account) {
        token.accessToken = account.access_token;
        token.refreshToken = account.refresh_token;
        token.expiresAt = account.expires_at;
      }

      // トークンの有効期限チェック
      if (typeof token.expiresAt === 'number' && Date.now() < token.expiresAt * 1000) {
        return token;
      }

      // リフレッシュトークンでアクセストークンを更新
      if (token.refreshToken) {
        try {
          const response = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
              client_id: process.env.GOOGLE_CLIENT_ID!,
              client_secret: process.env.GOOGLE_CLIENT_SECRET!,
              grant_type: 'refresh_token',
              refresh_token: token.refreshToken as string,
            }),
          });

          if (!response.ok) {
            throw new Error('トークンのリフレッシュに失敗しました');
          }

          const refreshed = await response.json();
          if (!refreshed.access_token || !refreshed.expires_in) {
            throw new Error('リフレッシュレスポンスが不正です');
          }

          token.accessToken = refreshed.access_token;
          token.expiresAt = Math.floor(Date.now() / 1000) + refreshed.expires_in;
        } catch (error) {
          console.error('トークンリフレッシュエラー:', error);
          token.error = 'RefreshTokenError';
        }
      }

      return token;
    },
    async session({ session, token }) {
      // accessTokenはクライアントに露出させない
      session.error = token.error as string | undefined;
      return session;
    },
  },
});

/**
 * サーバーサイド専用：JWTを直接デコードしてアクセストークンを取得する。
 * sessionコールバックではaccessTokenを除外しているため、
 * API RoutesではJWTクッキーから直接取得する。
 */
export async function getAccessToken(): Promise<string | null> {
  const cookieStore = await cookies();
  const sessionToken =
    cookieStore.get('__Secure-authjs.session-token')?.value ||
    cookieStore.get('authjs.session-token')?.value;

  if (!sessionToken) return null;

  const secret = process.env.AUTH_SECRET;
  if (!secret) return null;

  try {
    const token = await decode({
      token: sessionToken,
      secret,
      salt: cookieStore.get('__Secure-authjs.session-token')
        ? '__Secure-authjs.session-token'
        : 'authjs.session-token',
    });
    return (token?.accessToken as string) || null;
  } catch (error) {
    console.error('JWTデコードエラー:', error);
    return null;
  }
}
