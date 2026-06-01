export type SupabaseAuthUser = {
  id: string;
  email: string | null;
};

export type SupabaseAuthSession = {
  access_token: string;
  token_type: string;
  expires_in: number;
  expires_at: number;
  refresh_token: string;
  user: SupabaseAuthUser;
};
