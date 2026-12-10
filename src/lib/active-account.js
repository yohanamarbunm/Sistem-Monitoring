// UI sign-in validation complements, never replaces, server checks and RLS.
export async function getActiveAccount(client) {
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) return null;
  const { data: profile, error: profileError } = await client
    .from('profiles').select('status').eq('id', data.user.id).single();
  if (profileError) throw new Error('Unable to verify your account. Please try again.');
  if (profile?.status !== 'Active') {
    await client.auth.signOut();
    throw new Error('Your account is inactive. Contact your administrator.');
  }
  return data.user;
}