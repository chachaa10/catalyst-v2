export interface AccountSessionView {
  createdAt: string;
  expiresAt: string;
  id: string;
  ipAddress: string | null;
  isCurrent: boolean;
  userAgent: string | null;
}

export interface AccountSecurityView {
  email: string;
  emailVerified: boolean;
  sessions: readonly AccountSessionView[];
  status: string;
  twoFactorEnabled: boolean;
}

export interface RevokedSessionSummary {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
}

export interface RevokeOthersSummary {
  revoked: number;
}
