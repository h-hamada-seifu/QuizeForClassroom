'use client';

import { useSession, signIn, signOut } from 'next-auth/react';

export function AuthButton() {
  const { data: session, status } = useSession();

  if (status === 'loading') {
    return <div className="auth-area"><span className="auth-user">読み込み中...</span></div>;
  }

  if (session?.user) {
    return (
      <div className="auth-area">
        <span className="auth-user">{session.user.name}</span>
        <button className="auth-btn" onClick={() => signOut()}>
          ログアウト
        </button>
      </div>
    );
  }

  return (
    <div className="auth-area">
      <button className="auth-btn auth-btn-login" onClick={() => signIn('google')}>
        Googleでログイン
      </button>
    </div>
  );
}
