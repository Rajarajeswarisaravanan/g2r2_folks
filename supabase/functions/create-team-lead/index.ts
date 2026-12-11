import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function getInitials(name: string) {
  const parts = String(name || 'L').trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || 'TL';
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return json(405, { error: 'Method not allowed' });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
    return json(500, { error: 'Supabase Edge Function environment is not configured.' });
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return json(401, { error: 'Missing Authorization header.' });
  }

  // 1. Verify caller identity with their JWT
  const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const {
    data: { user: caller },
    error: callerErr,
  } = await callerClient.auth.getUser();

  if (callerErr || !caller) {
    return json(401, { error: 'Invalid or expired session token.' });
  }

  // 2. Service-role client for privileged user creation & role assignment
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // 3. Enforce server-side Admin authorization
  const { data: callerProfile, error: profileErr } = await adminClient
    .from('profiles')
    .select('role')
    .eq('user_id', caller.id)
    .maybeSingle();

  if (profileErr || callerProfile?.role !== 'admin') {
    return json(403, { error: 'Forbidden: Only administrators can create Team Lead accounts.' });
  }

  let payload: {
    email?: string;
    fullName?: string;
    temporaryPassword?: string;
    groupId?: string;
    groupName?: string;
    groupDescription?: string;
  };

  try {
    payload = await req.json();
  } catch {
    return json(400, { error: 'Invalid JSON request body.' });
  }

  const email = String(payload.email || '').trim().toLowerCase();
  const fullName = String(payload.fullName || '').trim();
  const temporaryPassword = String(payload.temporaryPassword || '');
  const groupId = payload.groupId ? String(payload.groupId).trim() : '';
  const groupName = payload.groupName ? String(payload.groupName).trim() : '';
  const groupDescription = payload.groupDescription ? String(payload.groupDescription).trim() : '';

  if (!email || !email.includes('@')) {
    return json(400, { error: 'A valid Team Lead email is required.' });
  }
  if (!fullName) {
    return json(400, { error: 'Team Lead full name is required.' });
  }

  // 4. Find existing profile/user by email or create a new Auth user
  const { data: existingProfile } = await adminClient
    .from('profiles')
    .select('user_id, role')
    .ilike('email', email)
    .maybeSingle();

  let leadUserId = existingProfile?.user_id || '';

  if (existingProfile?.role === 'admin') {
    return json(400, { error: 'Cannot reassign an Administrator account as a Team Lead.' });
  }

  if (!leadUserId) {
    if (temporaryPassword.length < 6) {
      return json(400, {
        error: 'Temporary password must be at least 6 characters for new Team Lead accounts.',
      });
    }

    const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
      email,
      password: temporaryPassword,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
      },
    });

    if (createErr || !created?.user) {
      return json(400, {
        error: createErr?.message || 'Could not create Team Lead Auth user.',
      });
    }

    leadUserId = created.user.id;
  } else if (temporaryPassword) {
    if (temporaryPassword.length < 6) {
      return json(400, {
        error: 'Temporary password must be at least 6 characters.',
      });
    }

    const { error: updateAuthErr } = await adminClient.auth.admin.updateUserById(leadUserId, {
      password: temporaryPassword,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });

    if (updateAuthErr) {
      return json(400, { error: updateAuthErr.message });
    }
  }

  // 5. Upsert profile as role='lead' and require password change on first login
  const shouldRequireReset = Boolean(temporaryPassword) || !existingProfile;
  const { error: upsertProfileErr } = await adminClient.from('profiles').upsert(
    {
      user_id: leadUserId,
      role: 'lead',
      must_change_password: shouldRequireReset,
      full_name: fullName,
      email,
      initials: getInitials(fullName),
      college: 'Team Lead',
    },
    { onConflict: 'user_id' }
  );

  if (upsertProfileErr) {
    return json(500, { error: upsertProfileErr.message });
  }

  // 6. Optionally create/update group and enforce single active lead per team
  if (groupId) {
    const { error: groupErr } = await adminClient.from('groups').upsert(
      {
        group_id: groupId,
        group_name: groupName || 'Untitled Team',
        group_description: groupDescription,
        lead_user_id: leadUserId,
        created_by: caller.id,
      },
      { onConflict: 'group_id' }
    );

    if (groupErr) {
      return json(500, { error: groupErr.message });
    }

    // Demote any previous active lead on this group so the partial unique index holds
    const { error: demoteErr } = await adminClient
      .from('group_members')
      .update({ membership_role: 'member' })
      .eq('group_id', groupId)
      .eq('membership_role', 'lead')
      .eq('status', 'active')
      .neq('user_id', leadUserId);

    if (demoteErr) {
      return json(500, { error: demoteErr.message });
    }

    const { error: memberErr } = await adminClient.from('group_members').upsert(
      {
        group_id: groupId,
        user_id: leadUserId,
        membership_role: 'lead',
        status: 'active',
        reviewed_by: caller.id,
        reviewed_at: new Date().toISOString(),
      },
      { onConflict: 'group_id,user_id' }
    );

    if (memberErr) {
      return json(500, { error: memberErr.message });
    }
  }

  return json(200, {
    ok: true,
    leadUserId,
    email,
    fullName,
    groupId: groupId || null,
    mustChangePassword: shouldRequireReset,
  });
});
