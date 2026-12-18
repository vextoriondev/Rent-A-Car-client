"use client";
import { useState, useEffect } from 'react';
import { fetchConnectionStatus } from './api';

export interface BackendStatus {
  connected: boolean;
  system?: string;
  organization_id?: number;
  organization_name?: string;
  company_profile?: {
    name: string;
    phone: string;
    email: string;
    address: string;
    currency: string;
    timezone: string;
  };
  total_modules?: number;
}

export function useBackendStatus() {
  const [status, setStatus] = useState<BackendStatus | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    let pending = false;
    function offline() {
      setStatus({connected: false});
      setLoading(false);
    }
    async function check() {
      if (!navigator.onLine) return offline();
      if (pending || document.hidden) return;
      pending = true;
      try {
        const res = await fetchConnectionStatus();
        if (mounted) {
          setStatus(navigator.onLine ? res : {connected: false});
          setError(null);
        }
      } catch (err: any) {
        if (mounted) {
          setStatus({ connected: false });
          setError(err?.message || 'Backend offline');
        }
      } finally {
        pending = false;
        if (mounted) setLoading(false);
      }
    }
    function reconnect() {
      if (!pending && !document.hidden) setLoading(true);
      void check();
    }
    window.addEventListener('offline', offline);
    window.addEventListener('online', reconnect);
    document.addEventListener('visibilitychange', check);
    check();
    const interval = setInterval(check, 30000); // 30s heartbeat
    return () => {
      mounted = false;
      clearInterval(interval);
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', reconnect);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);

  return { status, isConnected: !!status?.connected, loading, error };
}

