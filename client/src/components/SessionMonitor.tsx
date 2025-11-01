'use client';

import { useEffect, useRef } from 'react';
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs';
import { useRouter } from 'next/navigation';

export function SessionMonitor() {
  const supabase = createClientComponentClient();
  const router = useRouter();
  const timeoutRef = useRef<NodeJS.Timeout>();

  useEffect(() => {
    // Check session on visibility change
    const handleVisibilityChange = async () => {
      if (document.visibilityState === 'visible') {
        const { data: { session } } = await supabase.auth.getSession();
        
        if (!session) {
          console.log('⚠️ [SessionMonitor] No valid session on tab focus');
          // Give a grace period before redirecting
          timeoutRef.current = setTimeout(() => {
            router.push('/login');
          }, 2000);
        } else {
          console.log('✅ [SessionMonitor] Valid session on tab focus');
          if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
          }
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [router, supabase]);

  return null;
}