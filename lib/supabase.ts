import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

function getClientConfig() {
  if (!supabaseUrl || !supabaseAnonKey) {
    return null;
  }

  if (
    supabaseUrl.includes('your-project-id') ||
    supabaseAnonKey.includes('your-supabase')
  ) {
    return null;
  }

  try {
    new URL(supabaseUrl);
    return { url: supabaseUrl, key: supabaseAnonKey };
  } catch {
    return null;
  }
}

const clientConfig = getClientConfig();

export const supabase = clientConfig
  ? createClient(clientConfig.url, clientConfig.key, {
      auth: {
        ...(Platform.OS === 'web' ? {} : { storage: AsyncStorage }),
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;
