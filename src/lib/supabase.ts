import { createClient } from '@supabase/supabase-js';
import { SUPABASE_CONFIG } from '../config.js';

export const supabase = createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.publishableKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});
